/**
 * V4-195 — Passage sans trace (SRD 5.2.1) : tant que le sort dure, celle ou celui qui le porte « ne laisse aucune
 * trace ». Fonction PURE : un effet de ce sort parmi ceux d'une créature (le lanceur porte son Émanation).
 */
export const PASSAGE_SANS_TRACE = "pass-without-trace";

export function sansTraces(effets: readonly { ruleKey?: string | null }[]): boolean {
  return effets.some((e) => e.ruleKey === PASSAGE_SANS_TRACE);
}
