import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Advantage } from "@/src/core/rules/weaponMastery";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { modsDeLaFiche, resolveDamageRoll, weaponAttackAbility, type DamageRollResult } from "@/src/core/rules/action";
import type { Ability } from "@/src/core/rules/abilities";
import {
  COUP_BRUTAL,
  FICHES_DE_COUP_BRUTAL,
  ONCE_COUP_BRUTAL,
  ONCE_COUP_BRUTAL_JOUE,
  ONCE_FRENESIE,
  ONCE_PREMIERE_ATTAQUE,
  RAGE,
  RAGE_EFFECT,
  TEMERITE,
  TEMERITE_EFFECT,
  coupBrutalALaTouche,
  coupBrutalAuMax,
  coupBrutalPermis,
  coupsBrutauxConnus,
  desDeFrenesie,
  frenesieSApplique,
  temeritePermise,
  type CoupBrutal,
  type RefusDeCoupBrutal,
} from "@/src/core/rules/barbare";
import { armeDuPersonnage, type CharacterActionContext } from "@/src/server/services/characterActions";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import { daterPourLeTour, lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-130 — le barbare autour du jet d'attaque, partagé par le solo
 * (`barbareSolo`) et la table (`targetedRoll`) : avant le d20 (Témérité, Coup
 * brutal qui renonce à l'avantage) et, à la table, aux dégâts qui suivent la
 * touche. Ce module n'importe pas `featureActivation` (qui importe
 * `targetedRoll`) : l'activation de la Témérité lui est passée par l'appelant.
 */

/** L'activation de la Témérité par la fiche, fournie par qui sait activer une aptitude. */
export type ActiverTemerite = () => Promise<{ ok: true } | { ok: false; reason: string }>;

const RAISON_FR: Record<RefusDeCoupBrutal, string> = {
  sans_aptitude: "sa fiche ne le permet pas",
  sans_temerite: "il faut la Témérité ce tour-ci",
  pas_la_force: "l'attaque doit être de Force",
  desavantage: "le jet a déjà un désavantage",
  deja_fait: "un seul par tour",
};

export const aptitudesDe = (ctx: CharacterActionContext) => ctx.sheet.features.map((f) => f.key);
export const temeraire = (ctx: CharacterActionContext) => ctx.activeEffects.some((e) => e.ruleKey === TEMERITE && e.effectId === TEMERITE_EFFECT);
export const enRage = (ctx: CharacterActionContext) => ctx.activeEffects.some((e) => e.ruleKey === RAGE && e.effectId === RAGE_EFFECT);

/** La caractéristique de l'attaque avec cet objet du sac (Force, ou Dextérité pour une arme à distance ou de finesse qui y gagne). */
export function caracteristiqueDeLArme(ctx: CharacterActionContext, itemId: string): Ability | null {
  const tenue = armeDuPersonnage(ctx, itemId);
  const arme = "error" in tenue ? null : tenue.weapon;
  return arme ? weaponAttackAbility(arme.properties, arme.isRanged, ctx.sheet.abilities.str.mod, ctx.sheet.abilities.dex.mod, ctx.sheet.abilities.cha.mod, modsDeLaFiche(ctx.sheet.abilities)) : null;
}

export interface BarbareALaPose {
  /** L'avantage à combiner (la Témérité prise maintenant), ou `forcer` : le Coup brutal renonce à tout avantage. */
  avantage: Advantage;
  forcerNormal: boolean;
  coups: CoupBrutal[];
  notes: string[];
}

/**
 * Le cœur partagé par le solo et la table, avant le d20 : la Témérité demandée
 * (jouée si c'est la première attaque du tour, de Force), puis le Coup brutal
 * demandé (`coupBrutal` : les effets déjà choisis, ou `[]` à la table où ils se
 * choisissent après la touche ; `null` : pas demandé). Renoncer à l'avantage
 * date l'usage du tour (`coup-brutal`).
 */
export async function barbareAvantLeJet(
  supabase: TypedClient,
  p: {
    ctx: CharacterActionContext;
    campaignId: string;
    callerIsGm: boolean;
    itemId: string;
    avantageActuel: Advantage;
    temerite: boolean;
    coupBrutal: CoupBrutal[] | null;
    /** Active la Témérité par la fiche ; absent, elle ne se joue pas (l'appelant n'a pas l'activation). */
    activerTemerite?: ActiverTemerite;
  }
): Promise<BarbareALaPose | null> {
  const aptitudes = aptitudesDe(p.ctx);
  if (!aptitudes.includes(TEMERITE)) return null;
  const tour = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  if (!tour) return null;
  const caracteristique = caracteristiqueDeLArme(p.ctx, p.itemId);
  const notes: string[] = [];
  let avantage: Advantage = "normal";
  let estTemeraire = temeraire(p.ctx);

  if (!estTemeraire && p.temerite) {
    const premiere = tour.usage.once[ONCE_PREMIERE_ATTAQUE] !== tour.stamp;
    if (!temeritePermise({ premiereAttaqueDuTour: premiere })) notes.push("Témérité écartée : seulement à la première attaque du tour");
    else if (caracteristique !== "str") notes.push("Témérité écartée : l'attaque doit être de Force");
    else {
      const r = p.activerTemerite ? await p.activerTemerite() : { ok: false as const, reason: "activation_absente" };
      if (r.ok) {
        estTemeraire = true;
        avantage = "advantage";
        notes.push("Témérité : avantage aux attaques de Force ce tour, et les attaques contre lui l'ont aussi jusqu'à son prochain tour");
      } else notes.push(`Témérité non jouée (${r.reason})`);
    }
  }

  let coups: CoupBrutal[] = [];
  let renonce = false;
  if (p.coupBrutal !== null && coupsBrutauxConnus(aptitudes).length > 0) {
    const refus = coupBrutalPermis({
      aptitudes,
      temeraire: estTemeraire,
      caracteristique,
      desavantageAilleurs: p.avantageActuel === "disadvantage",
      dejaCeTour: tour.usage.once[ONCE_COUP_BRUTAL] === tour.stamp,
    });
    if (refus) notes.push(`Coup brutal écarté : ${RAISON_FR[refus]}`);
    else {
      coups = p.coupBrutal;
      renonce = true;
      notes.push(
        coups.length > 0
          ? `Coup brutal (${coups.map((c) => FICHES_DE_COUP_BRUTAL[c].nom).join(", ")}) : l'avantage est renoncé, s'il touche`
          : "Coup brutal : l'avantage est renoncé ; s'il touche, +1d10 et un effet au choix"
      );
      await daterPourLeTour(supabase, { campaignId: p.campaignId, actor: { entityId: p.ctx.entityId }, cles: [ONCE_COUP_BRUTAL], callerIsGm: p.callerIsGm });
    }
  }
  if (notes.length === 0 && !renonce && avantage === "normal") return null;
  return { avantage, forcerNormal: renonce, coups, notes };
}

/**
 * À la table (esquisse B), aux dégâts qui suivent la touche : le Coup brutal
 * pris à ce tour (l'avantage renoncé au jet) joue ses d10 et l'effet choisi
 * dans l'outil des dégâts ; la Frénésie ses d6, une fois par tour. Les dés sont
 * lancés par le serveur (règle 8) et s'ajoutent au total ; les marques vont sur
 * la ligne de la cible ; Coup appuyé est dit au MJ (le déplacement se fait sur le
 * plan). Les usages du tour sont datés : rien ne joue deux fois.
 * Coût : le combat et ses lignes, une écriture de la ligne si quelque chose joue.
 */
export async function barbareAuxDegatsDeLaTable(
  supabase: TypedClient,
  p: {
    ctx: CharacterActionContext;
    campaignId: string;
    callerIsGm: boolean;
    itemId: string;
    effetsChoisis: readonly CoupBrutal[];
    critique: boolean;
    cible: { key: string; participantId: string; label: string; etats: readonly string[] };
    round: number;
  }
): Promise<{ bonus: number; jets: DamageRollResult[]; effects: ResolvedEffect[]; faits: string[] } | null> {
  const aptitudes = aptitudesDe(p.ctx);
  const frenetique = aptitudes.includes("berserker-frenzy");
  if (!aptitudes.includes(COUP_BRUTAL) && !frenetique) return null;
  const tour = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  if (!tour) return null;
  const ceTour = (cle: string) => tour.usage.once[cle] === tour.stamp;
  const jets: DamageRollResult[] = [];
  const effects: ResolvedEffect[] = [];
  const faits: string[] = [];
  const aDater: string[] = [];
  const lancer = (count: number, faces: number, label: string) => {
    const n = count * (p.critique ? 2 : 1);
    const jet = resolveDamageRoll({ formula: `${n}d${faces}`, critical: false }, serverRng);
    jets.push(jet);
    faits.push(`${label} : ${jet.total} de dégâts en plus (${n}d${faces}).`);
  };

  if (aptitudes.includes(COUP_BRUTAL) && ceTour(ONCE_COUP_BRUTAL) && !ceTour(ONCE_COUP_BRUTAL_JOUE)) {
    const connus = coupsBrutauxConnus(aptitudes);
    const coups = [...new Set(p.effetsChoisis)].filter((c) => connus.includes(c)).slice(0, coupBrutalAuMax(aptitudes).effets);
    const issue = coupBrutalALaTouche({ coups, aptitudes, targetKey: p.cible.key, sourceId: tour.ligne.id, round: p.round, etatsDeLaCible: p.cible.etats });
    lancer(issue.des.count, 10, "Coup brutal");
    effects.push(...issue.effects);
    faits.push(...issue.notes);
    if (issue.push) faits.push(`Coup appuyé : ${p.cible.label} est repoussé de 4,5 m en ligne droite ; le MJ le déplace sur le plan, ${tour.ligne.label} peut le suivre de la moitié de sa Vitesse.`);
    if (coups.length === 0) faits.push("Coup brutal : aucun effet choisi, seuls les dégâts comptent.");
    aDater.push(ONCE_COUP_BRUTAL_JOUE);
  }

  const caracteristique = caracteristiqueDeLArme(p.ctx, p.itemId);
  if (frenesieSApplique({ aptitudes, enRage: enRage(p.ctx), temeraire: temeraire(p.ctx), caracteristique, dejaCeTour: ceTour(ONCE_FRENESIE) })) {
    const frenesie = desDeFrenesie(actorNumbersFor(p.ctx, RAGE)["column.class_specific_rage_damage_bonus"] ?? 2);
    if (frenesie.count > 0) {
      lancer(frenesie.count, 6, "Frénésie");
      aDater.push(ONCE_FRENESIE);
    }
  }
  if (aDater.length === 0) return null;
  await daterPourLeTour(supabase, { campaignId: p.campaignId, actor: { entityId: p.ctx.entityId }, cles: aDater, callerIsGm: p.callerIsGm });
  return { bonus: jets.reduce((n, j) => n + j.total, 0), jets, effects, faits };
}
