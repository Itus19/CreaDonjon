import type { AttitudeDnd } from "./influence";

/**
 * V4-195 — Apaisement des émotions, l'autre option du sort (SRD 5.2.1) : la cible qui rate devient Indifférente
 * envers les créatures qu'elle tenait pour hostiles. Le moteur l'applique au personnage et à ses alliés : le sort
 * pose l'effet `calm-emotions-indifferent` (ni attaque, `no_attack` ; fin aux dégâts du camp du lanceur), et
 * l'attitude Hostile s'y lit Indifférente. Fonctions PURES.
 */
export const APAISEMENT_INDIFFERENT = "calm-emotions-indifferent";

/** Le porteur est-il apaisé (l'option « indifférence » du sort) ? */
export function apaiseeParLeSort(effets: readonly { ruleKey?: string | null; effectId?: string }[]): boolean {
  return effets.some((e) => e.effectId === APAISEMENT_INDIFFERENT);
}

/** L'attitude d'une créature apaisée : Hostile devient Indifférente ; Amicale et Indifférente restent. */
export function attitudeApaisee(attitude: AttitudeDnd, apaisee: boolean): AttitudeDnd {
  return apaisee && attitude === "hostile" ? "indifferente" : attitude;
}
