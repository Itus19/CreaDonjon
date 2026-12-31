import { z } from "zod";
import { horsDuTemps } from "./horsDuTemps";
import { soinsBloques } from "./soinsBloques";
import { ASSOMMER, MARQUE_ASSOMME, reveilDeLAssomme } from "./armesEtArmures";
import { grantToBudget, zActionBudget, type ActionBudget, type BudgetKind } from "./actionBudget";
import { moveToZone, sceneZoneOf, type SceneState } from "./scene";
import { sensDe, zoneDeLaPoussee } from "./deplacementForce";
import type { ResolvedEffect, TriggerZone } from "./triggers";
import { applyDamageToHp, grantTempHp } from "./tempHp";
import { applyDamageWithDeath, applyHealing, type DeathSaves } from "./deathSaves";
import { decisionDeChute, type OpResterA1 } from "./reactionsAuxEvenements";
import { marqueDeDegats, TYPES_FR } from "./legendaires";
import { MARQUE_PIEDS_BLESSES } from "./objetsJetes";
import type { Rng } from "../dice/rng";
import { rollDice } from "../dice/roll";

/**
 * V3-B2 — Appliquer ce que le moteur PROPOSE.
 *
 * Depuis V3-A1, les declencheurs rendent des `ResolvedEffect` : des faits
 * deja calcules, que personne n'appliquait. Le backlog le disait sans
 * detour — « une regle maison se saisit, se relit et part, sans rien
 * changer a la partie ». Ce module est ce qui manquait.
 *
 * Module PUR, et c'est ce qui le rend testable en millisecondes : il prend
 * un etat de tour, rend un NOUVEL etat plus la liste de ce qui a change.
 * Rien n'est mute sur place — annuler un tour (V3-F2) restaurera un etat
 * entier, et comparer avant/apres doit rester possible.
 *
 * Deux principes, tous deux issus de tickets precedents :
 *
 * 1. **Un effet impossible est CONSIGNE, jamais tu, jamais levé.** Une
 *    regle maison qui vise un absent, ou qui demande une capacite que le
 *    moteur n'a pas, ne doit ni figer une partie en cours ni se faire
 *    passer pour appliquee. Meme discipline que `runTriggers`, qui garde
 *    ses `failures` au lieu d'interrompre.
 * 2. **Signaler, ne pas interdire** (V3-A3) : un budget depasse descend en
 *    negatif et le dit. Aucun effet n'est refuse parce qu'il « ne devrait
 *    pas ».
 */

export interface ActorHp {
  current: number;
  max: number;
  temp: number;
}

export interface TurnActor {
  hp: ActorHp;
  conditions: string[];
  /** Compteurs nommes (emplacements, charges) — `spend_resource` les entame. */
  resources: Record<string, number>;
  budget: ActionBudget;
  /**
   * V3.1-24 (ADR 0036 §8) — present pour un personnage joueur seulement : ses
   * degats et soins suivent alors les regles des jets contre la mort
   * (Inconscient a 0 PV, mort directe, echecs). Absent (monstre, participant) :
   * les PV tombent a zero sans autre suite, comme avant.
   */
  deathSaves?: DeathSaves;
  /** V3.1-168 (ADR 0077) : résistances, vulnérabilités, immunités aux types de dégâts ; appliquées d'office à un dégât typé. */
  defenses?: {
    resist: readonly string[];
    vulnerable: readonly string[];
    immune: readonly string[];
    /** V4-195 (Résistance, le sort mineur) : des dégâts d'un type réduits d'un montant, le dé déjà lancé par le serveur. */
    reduction?: readonly { type: string; amount: number; label: string }[];
  };
  /** V4-130 (Rage aveugle, cibles `immune_condition.<état>`) : les états qui ne le prennent pas. */
  conditionImmunities?: readonly string[];
  /**
   * V4-109 (brique A10) : ce qui le fait rester à 1 PV quand il tombe à 0 sans être tué sur le coup
   * (Acharnement, Robustesse de mort-vivant), avec les dés déjà lancés par le serveur, un par sauvegarde
   * possible. Une ressource ne paie qu'une fois dans le même lot d'effets.
   */
  /**
   * V4-115 (F5) : une créature (ligne de combat qui n'est pas un PJ) se souvient des types de dégâts subis depuis
   * le début de son dernier tour : une marque `subi:<type>` dans ses états (`legendaires.ts`), qu'une Régénération lit.
   */
  memoireDesDegats?: boolean;
  /**
   * V4-195 (Lien de protection) : chaque fois qu'il subit des dégâts, l'acteur `vers` (le lanceur) en subit autant,
   * après les défenses du porteur ; ces dégâts-là ne sont ni typés ni réduits.
   */
  lienDeDegats?: { vers: string; label: string };
  /**
   * V4-197 (Égide arcanique) : un réservoir qui prend les dégâts à sa place, après ses défenses : la ressource `key`
   * dont il reste `restant` points ; chaque point pris est une dépense de la ressource (changement `absorbed`).
   */
  reservoir?: { key: string; restant: number; label: string };
  chuteAZero?: {
    label: string;
    /** Son nom, pour le fait. */ nom: string;
    op: OpResterA1;
    /** V4-130 : les PV gardés (Rage implacable) ; 1 par défaut. */ pv?: number;
    /** V4-138 : `entityId`, l'entité qui porte la ressource (Présent des sauveurs : l'occultiste) ; absente, celle qui tombe. */
    ressource?: { key: string; disponible: boolean; entityId?: string };
    sauvegarde?: { bonus: number; d20s: number[] };
  };
}

/**
 * V3.1-168 (ADR 0077) — un dégât TYPÉ face aux défenses de sa cible :
 * immunité 0 ; résistance ½ (arrondi à l'inférieur) ; vulnérabilité ×2 ;
 * résistance et vulnérabilité s'annulent. Un dégât sans type n'est jamais
 * modifié : on ne devine pas son type.
 */
/** V4-197 (Résistance aux sorts) : la « défense » `resist.spell` de la fiche, contre les dégâts des sorts, quel que soit leur type. */
export const RESISTANCE_AUX_SORTS = "spell";

export function adjustDamage(
  amount: number,
  type: string | undefined,
  defenses: TurnActor["defenses"] | undefined,
  /** V4-133 (Défenses surmontées) : les types dont la Résistance ne joue pas contre ces dégâts. */
  resistanceIgnoree: readonly string[] = [],
  /** V4-197 (Résistance aux sorts) : des dégâts d'un sort, que la défense `spell` réduit comme une Résistance (une seule moitié). */
  parUnSort = false
): { amount: number; reason: RaisonDeDefense | null } {
  if (!type || !defenses) return { amount, reason: null };
  const t = type.toLowerCase();
  if (defenses.immune.includes(t)) return { amount: 0, reason: "immune" };
  const resiste = (defenses.resist.includes(t) && !resistanceIgnoree.includes(t)) || (parUnSort && defenses.resist.includes(RESISTANCE_AUX_SORTS));
  const vulnerable = defenses.vulnerable.includes(t);
  const base = resiste && !vulnerable ? { amount: Math.floor(amount / 2), reason: "resist" as const } : vulnerable && !resiste ? { amount: amount * 2, reason: "vulnerable" as const } : { amount, reason: null };
  // V4-195 (Résistance, le sort mineur) : la réduction d'un dé vient après la Résistance et la Vulnérabilité.
  const reduit = (defenses.reduction ?? []).filter((r) => r.type === t).reduce((s, r) => s + r.amount, 0);
  if (reduit <= 0 || base.amount <= 0) return base;
  return { amount: Math.max(0, base.amount - reduit), reason: base.reason ?? "reduced" };
}

/**
 * V4-195 — les défenses d'un PJ avec ses réductions d'un dé (Résistance, le sort mineur), lancées ici par le
 * serveur, une fois pour le coup à venir. Sans réduction, les défenses reviennent telles quelles.
 */
export function defensesAvecReductions<D extends { resist: readonly string[]; vulnerable: readonly string[]; immune: readonly string[] }>(
  defenses: D | undefined,
  /** Absentes (une fiche lue d'avant, un double de test) : aucune réduction. */
  reductions: readonly { type: string; count: number; faces: number; label: string }[] | undefined,
  rng: Rng,
): (D & { reduction?: { type: string; amount: number; label: string }[] }) | undefined {
  if (!reductions || reductions.length === 0) return defenses;
  const base = defenses ?? ({ resist: [], vulnerable: [], immune: [] } as unknown as D);
  return { ...base, reduction: reductions.map((r) => ({ type: r.type, amount: rollDice(r.count, r.faces, rng).total, label: r.label })) };
}

/** Ce qui a changé un dégât typé : Résistance, Vulnérabilité, Immunité, ou V4-195 une réduction d'un dé. */
export type RaisonDeDefense = "resist" | "vulnerable" | "immune" | "reduced";

/**
 * V4-167 — des dégâts d'un seul total, peut-être de plusieurs types, contre les
 * défenses d'une cible. Un seul type : la règle (`adjustDamage`). Plusieurs :
 * le total n'est pas réparti par type, rien ne change (le MJ tranche) — sauf
 * une immunité à tous les types, qui ne laisse rien.
 */
export function degatsSelonLesDefenses(
  amount: number,
  types: readonly string[],
  defenses: TurnActor["defenses"] | undefined,
): { amount: number; reason: RaisonDeDefense | null } {
  const uniques = [...new Set(types.map((t) => t.toLowerCase()))];
  if (!defenses || uniques.length === 0) return { amount, reason: null };
  if (uniques.length === 1) return adjustDamage(amount, uniques[0], defenses);
  if (uniques.every((t) => defenses.immune.includes(t))) return { amount: 0, reason: "immune" };
  return { amount, reason: null };
}

/**
 * V4-167 — des dégâts en parts typées (une arme et du feu) contre les défenses
 * d'une cible : chaque part suit sa règle, puis on additionne. Quand une
 * réaction a changé le total (Mots cinglants), il se répartit sur les parts au
 * prorata, arrondi vers le bas, le reste à la plus grosse part.
 */
export function degatsParPartsSelonLesDefenses(
  total: number,
  parts: readonly { type: string; amount: number }[],
  defenses: TurnActor["defenses"] | undefined,
): { amount: number; reasons: { type: string; reason: RaisonDeDefense }[] } {
  const somme = parts.reduce((s, p) => s + p.amount, 0);
  if (!defenses || parts.length === 0 || somme <= 0 || total <= 0) return { amount: total, reasons: [] };
  let reparties = parts.map((p) => ({ type: p.type, amount: Math.floor((p.amount * total) / somme) }));
  const reste = total - reparties.reduce((s, p) => s + p.amount, 0);
  if (reste !== 0) {
    const plusGrosse = reparties.reduce((iMax, p, i) => (p.amount > reparties[iMax]!.amount ? i : iMax), 0);
    reparties = reparties.map((p, i) => (i === plusGrosse ? { ...p, amount: p.amount + reste } : p));
  }
  let amount = 0;
  const reasons: { type: string; reason: RaisonDeDefense }[] = [];
  for (const p of reparties) {
    const a = adjustDamage(p.amount, p.type || undefined, defenses);
    amount += a.amount;
    if (a.reason && !reasons.some((r) => r.type === p.type)) reasons.push({ type: p.type, reason: a.reason });
  }
  return { amount, reasons };
}

/** Le type de dégâts dit en français ; inconnu, tel quel. */
const typeFr = (type: string | null | undefined): string => (type ? (TYPES_FR[type.toLowerCase()] ?? type) : "");

/** Les treize types de dégâts, et leurs noms du SRD français. */
const TYPES_DE_DEGATS: Record<string, string> = {
  acid: "acid", acide: "acid",
  bludgeoning: "bludgeoning", contondant: "bludgeoning",
  cold: "cold", froid: "cold",
  fire: "fire", feu: "fire",
  force: "force",
  lightning: "lightning", foudre: "lightning",
  necrotic: "necrotic", "nécrotique": "necrotic", necrotique: "necrotic",
  piercing: "piercing", perforant: "piercing",
  poison: "poison",
  psychic: "psychic", psychique: "psychic",
  radiant: "radiant",
  slashing: "slashing", tranchant: "slashing",
  thunder: "thunder", tonnerre: "thunder",
};

/**
 * V3.1-169 (ADR 0077) — les défenses d'un bloc de stats (règle ou wiki), en
 * clés de types. Seul un type nommé seul compte : « contondant, perforant et
 * tranchant d'attaques non magiques » est conditionnel, le moteur ne le
 * devine pas (le MJ tranche).
 */
export function defensesFromStatBlock(lists: {
  damage_resistances?: readonly string[];
  damage_vulnerabilities?: readonly string[];
  damage_immunities?: readonly string[];
}): NonNullable<TurnActor["defenses"]> {
  const lire = (l: readonly string[] | undefined) =>
    [...new Set((l ?? []).map((v) => TYPES_DE_DEGATS[v.trim().toLowerCase()]).filter((t): t is string => t !== undefined))].sort();
  return { resist: lire(lists.damage_resistances), vulnerable: lire(lists.damage_vulnerabilities), immune: lire(lists.damage_immunities) };
}

const RAISON_FR: Readonly<Record<RaisonDeDefense, string>> = { resist: "résiste", vulnerable: "est vulnérable", immune: "est immunisé", reduced: "dégâts réduits" };

export interface TurnState {
  scene: SceneState;
  /** Indexe par identifiant d'acteur — les memes cles que `TriggerContext.actors`. */
  actors: Record<string, TurnActor>;
}

export const zActorHp = z.object({
  current: z.number().int(),
  max: z.number().int().nonnegative(),
  temp: z.number().int().nonnegative(),
});

export const zTurnActor = z.object({
  hp: zActorHp,
  conditions: z.array(z.string().min(1)),
  resources: z.record(z.string(), z.number()),
  budget: zActionBudget,
  deathSaves: z.object({ success: z.number().int().min(0).max(3), fail: z.number().int().min(0).max(3) }).optional(),
});

export type TurnChange =
  | { kind: "hp"; who: string; from: ActorHp; to: ActorHp; note: string }
  | { kind: "condition"; who: string; key: string; added: boolean }
  | { kind: "zone"; who: string; from: TriggerZone; to: TriggerZone }
  | { kind: "budget"; who: string; budget: BudgetKind; from: number; to: number; overBudget: boolean }
  | { kind: "resource"; who: string; key: string; from: number; to: number }
  /** V4-197 (Égide arcanique) : le réservoir de `who` a pris `amount` dégâts (à écrire : la ressource `key` dépensée d'autant). */
  | { kind: "absorbed"; who: string; key: string; amount: number; label: string; pour: string }
  | { kind: "roll"; label: string; value: number; note?: string }
  | { kind: "hint"; text: string }
  /** V4-109 (A10) : la chute à 0 PV tranchée par sa règle ; `depense` : la ressource à écrire. */
  | { kind: "drop_to_zero"; who: string; stayed: boolean; text: string | null; depense: string | null; /** V4-138 : l'entité qui paie `depense` ; absente, celle qui tombe. */ depensePar?: string }
  /** V4-248 : un soin qui ne prend pas (`soinsBloques.ts`). */
  | { kind: "heal_blocked"; who: string }
  | { kind: "ignored"; action: ResolvedEffect["action"]; who?: string; reason: string };

export interface ApplyResult {
  state: TurnState;
  /** Dans l'ordre d'application — c'est le recit mecanique du tour, et ce que le journal consigne. */
  changes: TurnChange[];
}

function withActor(state: TurnState, who: string, next: TurnActor): TurnState {
  return { ...state, actors: { ...state.actors, [who]: next } };
}

/** V4-197 : le réservoir pris est celui de la cible elle-même (son état vient d'être retouché avant le coup). */
function porteurDuReservoirEstLaCible(effect: ResolvedEffect): boolean {
  return effect.action === "deal_damage" && !effect.absorbed_by;
}

/**
 * Les degats entament les points de vie TEMPORAIRES en premier (regle
 * standard, `applyDamageToHp`), puis les courants, et s'arretent a zero. Pour
 * un acteur qui porte des `deathSaves` (un PJ), le passage a zero suit les
 * regles 2024 de `deathSaves.ts` ; sinon c'est tout ce que ce module simule.
 */
function damageActor(actor: TurnActor, amount: number, critical = false): TurnActor {
  if (actor.deathSaves) {
    const out = applyDamageWithDeath({ hp: actor.hp, conditions: actor.conditions, deathSaves: actor.deathSaves }, amount, { critical });
    return { ...actor, hp: out.hp, conditions: out.conditions, deathSaves: out.deathSaves };
  }
  return { ...actor, hp: applyDamageToHp(actor.hp, amount).hp };
}

function healActor(actor: TurnActor, amount: number): TurnActor {
  const soigne = sansPiedsBlesses(actor);
  if (soigne.deathSaves) {
    const out = applyHealing({ hp: soigne.hp, conditions: soigne.conditions, deathSaves: soigne.deathSaves }, amount);
    return { ...soigne, hp: out.hp, conditions: out.conditions, deathSaves: out.deathSaves };
  }
  // V4-189 : l'assommé se réveille dès qu'il regagne des PV.
  const reveil = amount > 0 ? reveilDeLAssomme(soigne.conditions) : null;
  return { ...soigne, hp: { ...soigne.hp, current: Math.min(soigne.hp.max, soigne.hp.current + amount) }, ...(reveil ? { conditions: reveil } : {}) };

  /** V4-132 (SRD 5.1) : regagner au moins un PV soigne les pieds blessés par des chausse-trappes. */
  function sansPiedsBlesses(a: TurnActor): TurnActor {
    const regagne = amount > 0 && a.hp.current < a.hp.max;
    return regagne && a.conditions.includes(MARQUE_PIEDS_BLESSES) ? { ...a, conditions: a.conditions.filter((c) => c !== MARQUE_PIEDS_BLESSES) } : a;
  }
}

export function applyEffects(state: TurnState, effects: readonly ResolvedEffect[]): ApplyResult {
  const changes: TurnChange[] = [];
  let next = state;

  const missing = (effect: ResolvedEffect, who: string): void => {
    changes.push({
      kind: "ignored",
      action: effect.action,
      who,
      reason: `Acteur "${who}" absent du tour : l'effet n'a pas ete applique.`,
    });
  };

  for (const effect of effects) {
    switch (effect.action) {
      case "deal_damage":
      case "heal": {
        const actor = next.actors[effect.who];
        if (!actor) {
          missing(effect, effect.who);
          break;
        }
        // V4-247 (Griffes du slaad) : une marque de soins bloqués, et le soin ne prend pas.
        if (effect.action === "heal" && soinsBloques(actor.conditions)) {
          changes.push({ kind: "heal_blocked", who: effect.who });
          break;
        }
        const from = actor.hp;
        // V3.1-168 : les défenses de la cible, d'office, sur un dégât typé.
        const ajuste = effect.action === "deal_damage" && horsDuTemps(actor.conditions) && !effect.lethal ? { amount: 0, reason: "immune" as const } : effect.action === "deal_damage" ? adjustDamage(effect.amount, effect.damage_type, actor.defenses, effect.ignore_resistance, effect.from_spell === true) : { amount: effect.amount, reason: null };
        // V4-197 (Égide arcanique, Égide projetée) : un réservoir prend d'abord les dégâts, après les défenses de la cible.
        let subis = ajuste.amount;
        if (effect.action === "deal_damage" && subis > 0) {
          const porteurDuReservoir = effect.absorbed_by ? effect.absorbed_by.who : effect.who;
          const lui = porteurDuReservoir === effect.who ? actor : next.actors[porteurDuReservoir];
          const r = lui?.reservoir && (!effect.absorbed_by || lui.reservoir.key === effect.absorbed_by.key) ? lui.reservoir : undefined;
          if (lui && r && r.restant > 0) {
            const pris = Math.min(r.restant, subis);
            subis -= pris;
            next = withActor(next, porteurDuReservoir, { ...lui, reservoir: { ...r, restant: r.restant - pris } });
            changes.push({ kind: "absorbed", who: porteurDuReservoir, key: r.key, amount: pris, label: r.label, pour: effect.who });
          }
        }
        const avantLesCoups = porteurDuReservoirEstLaCible(effect) ? next.actors[effect.who] ?? actor : actor;
        let updated =
          effect.action === "deal_damage" ? damageActor(avantLesCoups, subis, effect.critical === true) : healActor(actor, effect.amount);
        // V4-109 (A10) : tombé à 0 PV sans être tué sur le coup — sa règle tranche, une fois par coup.
        // V4-151 : une mort (Mot de pouvoir mortel) ne laisse aucune règle de chute à 0 PV la retenir.
        const tueSurLeCoup = (updated.deathSaves !== undefined && updated.deathSaves.fail >= 3) || (effect.action === "deal_damage" && effect.lethal === true);
        if (effect.action === "deal_damage" && effect.knock_out && from.current > 0 && updated.hp.current === 0 && !tueSurLeCoup) {
          // V4-93 (Assommer, SRD 5.2.1) : 1 PV et Inconsciente au lieu de tomber à 0 ; elle se réveille après un repos court ou des soins.
          updated = { ...actor, hp: { ...updated.hp, current: Math.min(ASSOMMER.pv, updated.hp.max) }, conditions: [...actor.conditions.filter((c) => c !== ASSOMMER.etat && c !== MARQUE_ASSOMME), ASSOMMER.etat, MARQUE_ASSOMME] };
        } else if (effect.action === "deal_damage" && effect.at_zero && from.current > 0 && updated.hp.current === 0 && !tueSurLeCoup) {
          const tranche = effect.at_zero;
          if (tranche.stays) updated = { ...actor, hp: { ...updated.hp, current: Math.min(tranche.pv ?? 1, updated.hp.max) } };
          changes.push({ kind: "drop_to_zero", who: effect.who, stayed: tranche.stays, text: tranche.text, depense: tranche.depense, ...(tranche.depensePar ? { depensePar: tranche.depensePar } : {}) });
        } else if (effect.action === "deal_damage" && actor.chuteAZero && from.current > 0 && updated.hp.current === 0 && !tueSurLeCoup) {
          const chute = actor.chuteAZero;
          const d20 = chute.sauvegarde?.d20s[0];
          const decision = decisionDeChute(chute.op, {
            label: chute.label,
            qui: chute.nom,
            degats: ajuste.amount,
            critique: effect.critical === true,
            types: effect.damage_type ? [effect.damage_type] : [],
            ...(chute.ressource ? { ressource: chute.ressource } : {}),
            ...(chute.sauvegarde && d20 !== undefined ? { sauvegarde: { d20, bonus: chute.sauvegarde.bonus } } : {}),
            ...(chute.pv !== undefined ? { pv: chute.pv } : {}),
          });
          const suite: TurnActor["chuteAZero"] = {
            ...chute,
            ...(chute.ressource && decision.depense ? { ressource: { ...chute.ressource, disponible: false } } : {}),
            ...(chute.sauvegarde && decision.jet ? { sauvegarde: { ...chute.sauvegarde, d20s: chute.sauvegarde.d20s.slice(1) } } : {}),
          };
          updated = decision.reste
            ? { ...actor, hp: { ...updated.hp, current: Math.min(chute.pv ?? 1, updated.hp.max) }, chuteAZero: suite }
            : { ...updated, chuteAZero: suite };
          changes.push({ kind: "drop_to_zero", who: effect.who, stayed: decision.reste, text: decision.fait, depense: decision.depense, ...(decision.depense && chute.ressource?.entityId ? { depensePar: chute.ressource.entityId } : {}) });
        }
        // V4-115 (F5) : le type des dégâts subis reste en mémoire jusqu'au début de son prochain tour.
        if (effect.action === "deal_damage" && actor.memoireDesDegats && effect.damage_type && ajuste.amount > 0) {
          const marque = marqueDeDegats(effect.damage_type);
          if (!updated.conditions.includes(marque)) updated = { ...updated, conditions: [...updated.conditions, marque] };
        }
        const to = updated.hp;
        const note =
          effect.action === "deal_damage" && effect.lethal
            ? "Mort (Mot de pouvoir)"
            : effect.action === "deal_damage"
            ? // V4-166 : le type en français dans le journal (« feu », pas « fire »).
              `Dégâts : ${ajuste.reason ? `${effect.amount} → ${ajuste.amount}, ${RAISON_FR[ajuste.reason]} (${typeFr(effect.damage_type)})` : `${effect.amount}${effect.damage_type ? ` (${typeFr(effect.damage_type)})` : ""}`}`
            : `Soins : ${effect.amount}`;
        next = withActor(next, effect.who, updated);
        changes.push({ kind: "hp", who: effect.who, from, to, note });
        for (const key of updated.conditions.filter((c) => !actor.conditions.includes(c))) {
          changes.push({ kind: "condition", who: effect.who, key, added: true });
        }
        for (const key of actor.conditions.filter((c) => !updated.conditions.includes(c))) {
          changes.push({ kind: "condition", who: effect.who, key, added: false });
        }
        // V4-195 (Lien de protection) : autant de dégâts pour le lanceur lié, s'il est du tour.
        const lien = effect.action === "deal_damage" && ajuste.amount > 0 ? actor.lienDeDegats : undefined;
        const lie = lien && lien.vers !== effect.who ? next.actors[lien.vers] : undefined;
        if (lien && lie) {
          const apresLien = damageActor(lie, ajuste.amount, false);
          next = withActor(next, lien.vers, apresLien);
          changes.push({ kind: "hp", who: lien.vers, from: lie.hp, to: apresLien.hp, note: `Dégâts : ${ajuste.amount} (${lien.label})` });
          for (const key of apresLien.conditions.filter((c) => !lie.conditions.includes(c))) changes.push({ kind: "condition", who: lien.vers, key, added: true });
        }
        break;
      }

      case "stabilize": {
        // V4-195 (Stabilisation) : à 0 PV, ni mort ni déjà Stable, la créature devient Stable. Sans jets contre la mort
        // (une créature sans fiche, morte à 0 PV), rien à stabiliser : le moteur le dit au lieu de l'inventer.
        const actor = next.actors[effect.who];
        if (!actor) {
          missing(effect, effect.who);
          break;
        }
        const raison = !actor.deathSaves
          ? "Sans jets contre la mort, rien à stabiliser."
          : actor.hp.current > 0
            ? "La cible a encore des points de vie."
            : actor.deathSaves.fail >= 3
              ? "La cible est morte."
              : actor.deathSaves.success >= 3
                ? "La cible est déjà stable."
                : null;
        if (raison || !actor.deathSaves) {
          changes.push({ kind: "ignored", action: effect.action, who: effect.who, reason: raison ?? "" });
          break;
        }
        // Persisté avec les jets contre la mort (`applyResolvedEffects`) ; la phrase est celle du sort, avec le nom de la cible.
        next = withActor(next, effect.who, { ...actor, deathSaves: { ...actor.deathSaves, success: 3 } });
        break;
      }

      case "temp_hp": {
        // ADR 0095 : les PV temporaires ne s'additionnent pas — on garde le plus grand des deux.
        const actor = next.actors[effect.who];
        if (!actor) {
          missing(effect, effect.who);
          break;
        }
        const from = actor.hp;
        const to = { ...from, temp: grantTempHp(from.temp, effect.amount) };
        next = withActor(next, effect.who, { ...actor, hp: to });
        changes.push({ kind: "hp", who: effect.who, from, to, note: `PV temporaires : ${effect.amount}` });
        break;
      }

      case "apply_condition":
      case "remove_condition": {
        const actor = next.actors[effect.who];
        if (!actor) {
          missing(effect, effect.who);
          break;
        }
        const has = actor.conditions.includes(effect.key);
        const adding = effect.action === "apply_condition";
        if (adding && actor.conditionImmunities?.includes(effect.key)) {
          changes.push({ kind: "ignored", action: effect.action, who: effect.who, reason: `Immunisé contre l'état "${effect.key}".` });
          break;
        }
        if (adding === has) {
          changes.push({
            kind: "ignored",
            action: effect.action,
            who: effect.who,
            reason: adding ? `Condition "${effect.key}" deja presente.` : `Condition "${effect.key}" absente.`,
          });
          break;
        }
        const conditions = adding
          ? [...actor.conditions, effect.key]
          : actor.conditions.filter((c) => c !== effect.key);
        next = withActor(next, effect.who, { ...actor, conditions });
        changes.push({ kind: "condition", who: effect.who, key: effect.key, added: adding });
        break;
      }

      case "move": {
        if ("forced" in effect) {
          // V4-113 (C11) : sans plan, les zones vis-à-vis du personnage (`zoneDeLaPoussee`) ; sur un plan, le service pose la place.
          const zones: Record<string, TriggerZone> = {};
          for (const x of next.scene.present) if (x.zone === "engaged" || x.zone === "near" || x.zone === "far") zones[x.entityId] = x.zone;
          const z = zoneDeLaPoussee(zones, { cible: effect.who, source: effect.forced.from, metres: effect.forced.metres, sens: sensDe(effect.forced.direction) });
          if (!z) {
            changes.push({ kind: "ignored", action: effect.action, who: effect.who, reason: `Déplacement forcé (${effect.forced.metres} m) sans changement de zone lisible : au récit.` });
            break;
          }
          changes.push({ kind: "zone", who: z.id, from: zones[z.id]!, to: z.zone });
          next = { ...next, scene: moveToZone(next.scene, z.id, z.zone) };
          break;
        }
        const from = sceneZoneOf(next.scene, effect.who);
        if (from === undefined) {
          missing(effect, effect.who);
          break;
        }
        if (from === effect.zone) break;
        next = { ...next, scene: moveToZone(next.scene, effect.who, effect.zone) };
        changes.push({ kind: "zone", who: effect.who, from, to: effect.zone });
        break;
      }

      case "grant_budget": {
        const actor = next.actors[effect.who];
        if (!actor) {
          missing(effect, effect.who);
          break;
        }
        const budget = grantToBudget(actor.budget, effect.kind, effect.amount);
        next = withActor(next, effect.who, { ...actor, budget });
        changes.push({
          kind: "budget",
          who: effect.who,
          budget: effect.kind,
          from: actor.budget[effect.kind],
          to: budget[effect.kind],
          overBudget: budget[effect.kind] < 0,
        });
        break;
      }

      case "spend_resource": {
        const actor = next.actors[effect.who];
        if (!actor) {
          missing(effect, effect.who);
          break;
        }
        const from = actor.resources[effect.key] ?? 0;
        const to = from - effect.amount;
        next = withActor(next, effect.who, { ...actor, resources: { ...actor.resources, [effect.key]: to } });
        changes.push({ kind: "resource", who: effect.who, key: effect.key, from, to });
        break;
      }

      case "roll":
        changes.push({ kind: "roll", label: effect.label, value: effect.value });
        break;

      case "saving_throw":
        // Deja resolu par le moteur (le de est tombe la-bas, jamais ici) :
        // il ne reste qu'a le RAPPORTER. Ses suites, `on_fail`/`on_pass`,
        // sont arrivees dans cette meme liste, resolues elles aussi.
        changes.push({
          kind: "roll",
          label: `Sauvegarde ${effect.ability.toUpperCase()} contre DD ${effect.dc}`,
          value: effect.total,
          note: effect.passed ? "réussie" : "échouée",
        });
        break;

      case "attack":
        // V4-104 : même discipline que la sauvegarde — le d20 est tombé dans le moteur, ses suites sont dans la liste.
        changes.push({
          kind: "roll",
          label: effect.ac === null ? "Attaque (CA inconnue)" : `Attaque contre CA ${effect.ac}`,
          value: effect.total,
          ...(effect.hit === null ? {} : { note: effect.hit ? (effect.critical ? "critique" : "touché") : "raté" }),
        });
        break;

      case "narrate_hint":
        changes.push({ kind: "hint", text: effect.text });
        break;

      case "roll_table":
        // V4-197 (Bouffée de Sorcellerie sauvage) : le dé de la table et l'entrée qu'il désigne, dits au journal ; ses effets suivent dans la liste.
        // V4-197 (Chaos maîtrisé) : deux dés, l'un à garder ; le journal dit les deux.
        if (effect.choice) {
          const [a, b] = effect.choice.rolls;
          const [ea, eb] = effect.choice.entries;
          changes.push({ kind: "roll", label: `${effect.label} (d${effect.die}, deux tirages)`, value: a, note: `${a} : ${ea ?? "rien"} ou ${b} : ${eb ?? "rien"}, à garder` });
        } else changes.push({ kind: "roll", label: `${effect.label} (d${effect.die})`, value: effect.roll, ...(effect.entry ? { note: effect.entry } : {}) });
        break;

      case "give_item":
        // V4-247 : le sac s'écrit par le service de l'activation (`featureActivation`), pas par l'état du tour.
        changes.push({ kind: "ignored", action: effect.action, who: effect.who, reason: "Objet donné : le sac s'écrit par l'activation, pas par le tour." });
        break;

      case "grant_inspiration":
        // ADR 0050 : l'etat du tour ne porte pas l'inspiration ; seul un
        // repos l'applique (`applyRestEffects`). Rapporte, jamais perdu.
        changes.push({
          kind: "ignored",
          action: effect.action,
          who: effect.who,
          reason: "Inspiration héroïque non appliquée dans le tour : seul un repos l'accorde aujourd'hui (ADR 0050).",
        });
        break;

      case "apply_effect":
        // V3.1-129 : un effet qui dure se pose par une activation, qui porte
        // sa description (`durable_effects`) ; le tour n'en a pas. Rapporté,
        // jamais perdu, jusqu'au branchement des effets actifs (V3.1-130).
        changes.push({
          kind: "ignored",
          action: effect.action,
          who: effect.who,
          reason: `Effet qui dure « ${effect.effect} » non posé par le tour : seule une activation le pose (ADR 0060).`,
        });
        break;

      case "teleport":
        // V4-113 (brique C12) : la place se vérifie et s'écrit par le service de l'activation (plan, vue, portée).
        changes.push({ kind: "ignored", action: effect.action, who: effect.who, reason: `Téléportation (${effect.range_m} m) non jouée par le tour : le service pose la place.` });
        break;

      case "transform":
      case "summon":
        // V3.1-182 (ADR 0078) : une forme se pose sur la ligne de combat, une invocation ajoute un participant : le service le fait.
        changes.push({
          kind: "ignored",
          action: effect.action,
          who: effect.who,
          reason: effect.action === "transform" ? `Forme « ${effect.form} » non prise par le tour : le service la pose (ADR 0078).` : `Invocation « ${effect.creature} » non faite par le tour : le service l'ajoute au combat (ADR 0078).`,
        });
        break;

      case "fill_reservoir":
        // V4-197 : le réservoir vit dans l'état de jeu ; le service d'activation l'écrit (il connaît les usages).
        changes.push({ kind: "ignored", action: effect.action, who: effect.who, reason: "Le réservoir se remplit par le service d'activation." });
        break;

      case "restore_resource": {
        const actor = next.actors[effect.who];
        if (!actor) {
          missing(effect, effect.who);
          break;
        }
        if (effect.all || effect.up_to !== undefined) {
          // Le maximum n'est pas connu du tour : c'est le service qui remet le compteur (V4-109 : « jusqu'à en avoir N » aussi).
          changes.push({ kind: "ignored", action: effect.action, who: effect.who, reason: `« ${effect.all ? "Tout regagner" : `Regagner jusqu'à ${effect.up_to}`} » (${effect.key}) se joue par le service, qui connaît le maximum.` });
          break;
        }
        const from = actor.resources[effect.key] ?? 0;
        const to = from + (effect.amount ?? 0);
        next = withActor(next, effect.who, { ...actor, resources: { ...actor.resources, [effect.key]: to } });
        changes.push({ kind: "resource", who: effect.who, key: effect.key, from, to });
        break;
      }

      case "cast_spell":
        // V3.1-164 (ADR 0076) : lancer un sort se fait par son activation, côté service ; le tour ne le joue pas.
        changes.push({
          kind: "ignored",
          action: effect.action,
          who: effect.who,
          reason: `Sort « ${effect.spell} » non lancé par le tour : seul le service de lancer le joue (ADR 0076).`,
        });
        break;

      case "apply_modifier":
        // V3-A6 a compte ce manque parmi les cinq : un effet QUI DURE n'a
        // aucune ecriture — `entity_active_effects` existe depuis la Phase 0
        // et n'est jamais ecrite. L'appliquer « pour ce tour » serait pire
        // que de ne rien faire : un bonus qui disparait sans raison.
        changes.push({
          kind: "ignored",
          action: effect.action,
          who: effect.who,
          reason: `Modificateur "${effect.modifier.label}" non applique : le moteur n'a pas encore d'effet qui dure (V3-A6).`,
        });
        break;
    }
  }

  return { state: next, changes };
}
