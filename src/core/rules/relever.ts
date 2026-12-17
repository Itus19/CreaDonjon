import { z } from "zod";
import { UNCONSCIOUS, type DeathState } from "./deathSaves";
import type { FormulaNode } from "../formula/ast";
import { evaluate } from "../formula/evaluate";
import type { Rng } from "../dice/rng";
// Le type seul : `scene.ts` lit `durableEffects.ts`, qui lit ce fichier (pas de cycle au chargement).
import type { GameTime } from "./scene";

/**
 * V4-112 (brique C17) — relever un mort. Fonctions pures : le service dit qui
 * est mort et depuis quand (il le sait ou ne le sait pas) ; ici, le moteur
 * tranche (règle 8). Accordé avec la fin de partie solo (ADR 0124) : un PJ
 * mort le reste, et sa partie finit, tant que personne ne le relève dans le
 * délai du sort.
 *
 * Ce que disent les sorts du SRD 5.2.1 : Retour à la vie (morte dans la
 * minute, 1 PV), Rappel à la vie (dix jours, 1 PV, pas un Mort-vivant, sans
 * anatomie manquante, malus de –4 aux Tests d20), Résurrection (un siècle,
 * tous ses PV, l'anatomie restituée), Résurrection suprême (deux cents ans,
 * même un Mort-vivant, un corps neuf au besoin). Aucun ne relève une créature
 * morte de vieillesse.
 */

export const RAISE_UNITS = ["minute", "day", "year"] as const;
export type RaiseUnit = (typeof RAISE_UNITS)[number];

/** L'effet résolu : délai, PV rendus (un nombre ou tous), et ce que le sort permet. */
export interface RaiseSpec {
  within: { amount: number; unit: RaiseUnit };
  hp: number | "max";
  /** Le malus aux Tests d20 au retour, qui baisse d'un point par repos long. */
  penalty?: number;
  /** « n'était pas un Mort-vivant quand elle est morte ». */
  not_undead?: true;
  /** Restitue l'anatomie manquante (Résurrection). */
  restores_body?: true;
  /** Fournit un corps neuf si l'ancien n'existe plus (Résurrection suprême). */
  no_body_needed?: true;
}

/** Ce que le service sait du défunt. */
export interface Defunt {
  dead: boolean;
  /** Depuis quand, en minutes de jeu ; `null` : le moteur ne le sait pas. */
  diedMinutesAgo: number | null;
  hpMax: number;
  oldAge?: boolean;
  undeadAtDeath?: boolean;
  /** Une partie de l'anatomie essentielle manque (la tête). */
  missingVitalPart?: boolean;
  /** Le corps n'existe plus. */
  noBody?: boolean;
}

export type RaiseRefusal = "not_dead" | "unknown_time" | "too_late" | "old_age" | "undead" | "missing_body";
export type RaiseVerdict = { ok: true; hp: number; penalty: number } | { ok: false; reason: RaiseRefusal };

const MINUTES: Record<RaiseUnit, number> = { minute: 1, day: 1440, year: 365 * 1440 };

export function delaiEnMinutes(within: RaiseSpec["within"]): number {
  return within.amount * MINUTES[within.unit];
}

export function verdictDeRelevee(spec: RaiseSpec, defunt: Defunt): RaiseVerdict {
  if (!defunt.dead) return { ok: false, reason: "not_dead" };
  if (defunt.oldAge) return { ok: false, reason: "old_age" };
  if (spec.not_undead && defunt.undeadAtDeath) return { ok: false, reason: "undead" };
  if (defunt.noBody && !spec.no_body_needed) return { ok: false, reason: "missing_body" };
  if (defunt.missingVitalPart && !spec.restores_body) return { ok: false, reason: "missing_body" };
  if (defunt.diedMinutesAgo === null) return { ok: false, reason: "unknown_time" };
  if (defunt.diedMinutesAgo > delaiEnMinutes(spec.within)) return { ok: false, reason: "too_late" };
  return { ok: true, hp: spec.hp === "max" ? defunt.hpMax : Math.max(1, Math.min(defunt.hpMax, spec.hp)), penalty: spec.penalty ?? 0 };
}

/** Le retour à la vie sur l'état du personnage : ses PV, plus de jets contre la mort, plus Inconscient. */
export function releverEtat(state: DeathState, hp: number): DeathState {
  return {
    hp: { ...state.hp, current: Math.max(1, Math.min(state.hp.max, hp)) },
    conditions: state.conditions.filter((c) => c !== UNCONSCIOUS),
    deathSaves: { success: 0, fail: 0 },
  };
}

/** « Chaque fois qu'elle termine un Repos long, ce malus diminue de 1, jusqu'à ce qu'il tombe à 0. » */
export function malusApresReposLong(malus: number): number {
  return Math.max(0, malus - 1);
}

const REFUS_FR: Record<RaiseRefusal, string> = {
  not_dead: "n'est pas morte : un soin la relève",
  unknown_time: "le moteur ne sait pas si sa mort tient dans le délai du sort",
  too_late: "sa mort remonte au-delà du délai du sort",
  old_age: "elle est morte de vieillesse",
  undead: "elle était Morte-vivante en mourant",
  missing_body: "il manque son corps, ou une partie vitale",
};

/** La phrase du moteur pour un retour à la vie, ou son refus. */
export function faitDeRelevee(sort: string, cible: string, v: RaiseVerdict): string {
  if (!v.ok) return `${sort} échoue sur ${cible} : ${REFUS_FR[v.reason]}.`;
  const malus = v.penalty > 0 ? ` Revenir d'entre les morts est une épreuve : malus de –${v.penalty} aux Tests d20, qui baisse d'un point à chaque repos long.` : "";
  return `${sort} : ${cible} revient à la vie avec ${v.hp} point${v.hp > 1 ? "s" : ""} de vie.${malus}`;
}

// --- V4-175 — la mort datée ----------------------------------------------------

/**
 * Le moment d'une mort (ou, pour une ligne de combat, de sa chute à 0 PV) :
 * un fait, pas un calcul (règle 16). Posé par la base, au passage (déclencheurs
 * de la migration `20261216120000_la_mort_datee`, ADR 0176) : le round du
 * combat en cours, et l'heure de jeu de la scène quand la partie en a une.
 * Vide (`{}`) : la mort est sûre, son moment inconnu.
 */
export const zDateDeMort = z.object({
  combat: z.object({ id: z.string().uuid(), round: z.number().int().min(0) }).optional(),
  time: z.object({ day: z.number().int().nonnegative(), hour: z.number().int().min(0).max(23), minute: z.number().int().min(0).max(59) }).optional(),
});
export type DateDeMort = z.infer<typeof zDateDeMort>;

/** Maintenant, pour le même calcul : le combat en cours (son round) et l'heure de la scène. */
export interface Maintenant {
  combat: { id: string; round: number } | null;
  time: GameTime | null;
}

const enMinutes = (t: GameTime) => t.day * 1440 + t.hour * 60 + t.minute;

/**
 * Depuis combien de minutes de jeu la créature est morte. Dans le même combat,
 * les rounds font foi (un round, six secondes : tombée au 11e, relevée au 12e,
 * 0,1 minute) ; sinon l'heure de la scène. `null` : le moteur ne le sait pas
 * (aucun repère commun), et `verdictDeRelevee` refuse plutôt que de deviner.
 */
export function minutesDepuisLaMort(date: DateDeMort | null | undefined, maintenant: Maintenant): number | null {
  if (!date) return null;
  if (date.combat && maintenant.combat && date.combat.id === maintenant.combat.id) {
    return Math.max(0, maintenant.combat.round - date.combat.round) / 10;
  }
  if (date.time && maintenant.time) return Math.max(0, enMinutes(maintenant.time) - enMinutes(date.time));
  return null;
}

/**
 * Le malus du retour (Rappel à la vie, Résurrection) : « –4 aux Tests d20 »,
 * c'est-à-dire aux jets d'attaque, de sauvegarde et aux tests de
 * caractéristique (compétences comprises). Les modificateurs se déduisent du
 * malus du moment, jamais stockés à part : un repos long baisse le nombre,
 * et la fiche suit.
 */
export function modificateursDuRetour(malus: number): { target: string; op: "add"; value: number }[] {
  if (malus <= 0) return [];
  return ["attack", "save", "check"].map((target) => ({ target, op: "add" as const, value: -malus }));
}

/**
 * V4-175 (limite comblée) — le malus du retour que porte un PNJ, au moment du jet. Un PNJ ne prend pas de repos
 * long qu'on joue : on lui en compte un par jour de jeu entier écoulé depuis son retour (`revenuA`, l'heure de la
 * scène quand il est revenu). Sans l'une des deux heures, le malus posé reste (le moteur ne devine pas le temps).
 */
export function malusDuRetourDUnPnj(malus: number, revenuA: GameTime | null | undefined, maintenant: GameTime | null | undefined): number {
  if (!revenuA || !maintenant) return Math.max(0, malus);
  const jours = Math.floor(Math.max(0, enMinutes(maintenant) - enMinutes(revenuA)) / 1440);
  return Math.max(0, malus - jours);
}

/** Le libellé de l'effet, avec sa valeur du moment. */
export function libelleDuRetour(malus: number): string {
  return `Revenu·e d'entre les morts (–${malus})`;
}

/**
 * V4-175 — l'effet de la fiche du sort résolu sans les nombres d'un personnage (un PNJ qui relève) : les PV rendus
 * se lisent dans la formule (un nombre au SRD : 1), lancée par le `Rng` du serveur si elle porte un dé (règle 8).
 */
export function releveeDuSort(
  node: { action: "raise_dead"; who: string; within: RaiseSpec["within"]; hp?: FormulaNode; full_hp?: true; penalty?: number; not_undead?: true; restores_body?: true; no_body_needed?: true },
  rng: Rng,
): { action: "raise_dead"; who: string; within: RaiseSpec["within"]; hp: number | "max"; penalty?: number; not_undead?: true; restores_body?: true; no_body_needed?: true } {
  const { action, who, within, hp, penalty, not_undead, restores_body, no_body_needed } = node;
  return {
    action,
    who,
    within,
    hp: hp === undefined ? "max" : Math.max(1, Math.trunc(evaluate(hp, {}, rng, "roll").value)),
    ...(penalty !== undefined ? { penalty } : {}),
    ...(not_undead ? { not_undead } : {}),
    ...(restores_body ? { restores_body } : {}),
    ...(no_body_needed ? { no_body_needed } : {}),
  };
}
