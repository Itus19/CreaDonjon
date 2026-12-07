import { applyDelta, clamp, deltaToward } from "./apply";
import { bandTierFor, type BandTier } from "./bands";
import type { EtatAttitude } from "./attitudeFacade";
import type { RelationshipAxisKey } from "./keys";
import { ecartDeCrans } from "./perception";

/**
 * V3.2-157 — Ce que le personnage fait devant un PNJ change ce qu'il ressent.
 *
 * La narration propose (règle 9) : tel présent, sur tel axe, « plus » ou
 * « moins », avec une ampleur NOMMÉE (specs/psyche-pnj.md §1.5, « Poids des
 * événements ») et la cause en une phrase. Jamais un nombre : le moteur pose
 * le delta brut de l'ampleur (règle 8), l'amortit comme tout souvenir
 * (`applyDelta`) et juge le reste ici.
 *
 * Le « bouleversement » (40 et plus) n'est pas proposable : la spec exige une
 * confirmation explicite, qu'un tour solo ne demande pas.
 *
 * Module PUR.
 */

export const AMPLEURS_DU_GESTE = ["broutille", "notable", "marquant"] as const;
export type AmpleurDuGeste = (typeof AMPLEURS_DU_GESTE)[number];

/** Le delta brut que le moteur pose pour chaque ampleur : dans la fourchette de la spec (1–3, 5–10, 15–25). */
export const DELTA_D_AMPLEUR: Record<AmpleurDuGeste, number> = { broutille: 3, notable: 8, marquant: 25 };

export const SENS_DU_GESTE = ["more", "less"] as const;
export type SensDuGeste = (typeof SENS_DU_GESTE)[number];

/** Trois souvenirs par tour au plus : un geste touche ceux qui le voient, pas toute la ville. */
export const RESSENTIS_PAR_TOUR = 3;

export interface RessentiPropose {
  npcId: string;
  axis: RelationshipAxisKey;
  toward: SensDuGeste;
  weight: AmpleurDuGeste;
  /** Ce que le personnage a fait, en une phrase : c'est ce que le volet montrera. */
  cause: string;
}

export type RefusRessenti = "absent" | "doublon" | "trop" | "sans_cause";

export type VerdictRessenti =
  | {
      ok: true;
      npcId: string;
      axis: RelationshipAxisKey;
      delta: number;
      avant: number;
      apres: number;
      cause: string;
      /** Deux crans ou plus de changement PERÇU : la personne qui joue en est avertie. */
      signale: boolean;
      /** La bande que le personnage voit désormais sur cet axe. */
      bandeVue: BandTier;
    }
  | { ok: false; npcId: string; raison: RefusRessenti };

/**
 * Juge les ressentis proposés pour un tour, dans l'ordre : un PNJ réel de la
 * pièce (il a vu le geste), une cause écrite, un seul souvenir par PNJ et par
 * axe, trois au plus. Les états sont ceux d'avant le tour ; deux ressentis
 * acceptés ne touchent jamais la même paire et le même axe, donc chacun part
 * de sa propre valeur.
 *
 * Le signalement suit le PERÇU (la façade l'emporte axe par axe, ADR 0111) :
 * sous une façade, le personnage ne voit rien changer, et le lui dire
 * trahirait qu'on feint.
 */
export function jugerRessentis(
  propositions: readonly RessentiPropose[],
  contexte: { presentIds: readonly string[]; etats: ReadonlyMap<string, EtatAttitude> }
): VerdictRessenti[] {
  const vus = new Set<string>();
  let acceptes = 0;
  return propositions.map((p): VerdictRessenti => {
    if (!contexte.presentIds.includes(p.npcId)) return { ok: false, npcId: p.npcId, raison: "absent" };
    const cause = p.cause.trim();
    if (cause === "") return { ok: false, npcId: p.npcId, raison: "sans_cause" };
    const cle = `${p.npcId}:${p.axis}`;
    if (vus.has(cle)) return { ok: false, npcId: p.npcId, raison: "doublon" };
    if (acceptes >= RESSENTIS_PAR_TOUR) return { ok: false, npcId: p.npcId, raison: "trop" };
    vus.add(cle);
    acceptes += 1;

    const etat = contexte.etats.get(p.npcId) ?? { axes: {}, shown: null };
    const delta = (p.toward === "more" ? 1 : -1) * DELTA_D_AMPLEUR[p.weight];
    const avant = etat.axes[p.axis] ?? 0;
    const apres = applyDelta(avant, delta);
    const facade = etat.shown?.[p.axis];
    const vueAvant = bandTierFor(facade ?? avant);
    const vueApres = bandTierFor(facade ?? apres);
    return { ok: true, npcId: p.npcId, axis: p.axis, delta, avant, apres, cause, signale: ecartDeCrans(vueAvant, vueApres) >= 2, bandeVue: vueApres };
  });
}

/** Le début du résumé d'un souvenir compensatoire : `souvenirsVusParLui` s'en sert pour cacher le geste annulé. */
export const SOUVENIR_ANNULE_PREFIXE = "Tour annulé : ";

/**
 * « Annuler ce tour » : le delta brut d'un souvenir compensatoire (le journal
 * est en ajout seul) qui retire l'écart du tour (`apres − avant`) de la
 * valeur `courant`, d'autres souvenirs ayant pu suivre. `deltaToward` tient
 * compte de l'amortissement ; un arrondi peut le manquer d'un point, d'où la
 * recherche autour, pour que le rejeu retombe juste.
 */
export function compensationDuRessenti(p: { courant: number; avant: number; apres: number }): number {
  const cible = clamp(p.courant - (p.apres - p.avant), -100, 100);
  const base = deltaToward(p.courant, cible);
  for (const ecart of [0, 1, -1, 2, -2, 3, -3]) {
    if (applyDelta(p.courant, base + ecart) === cible) return base + ecart;
  }
  return base;
}
