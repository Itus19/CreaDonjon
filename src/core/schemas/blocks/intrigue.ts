import { zIntrigueState, type IntrigueState } from "../../intrigues/progress";

/**
 * V3.2-109 — Le bloc « Intrigue » (ADR 0127) : l'état d'une intrigue née,
 * sur une fiche réservée au MJ. Posé par le moteur seulement, jamais depuis
 * la palette ; toujours en visibilité MJ (`GM_ONLY_BLOCK_TYPES`).
 */
export const zIntrigueBlockData = zIntrigueState;
export type IntrigueBlockData = IntrigueState;

/** Une valeur qui passe le schéma, pour le registre : le moteur pose toujours le vrai contenu. */
export const DEFAULT_INTRIGUE_BLOCK_DATA: IntrigueBlockData = {
  __v: 1,
  templateKey: "inconnu",
  siteId: "inconnu",
  roles: {},
  seed: 0,
  status: "fizzled",
  stage: 0,
  stageEndsWeek: 0,
  startedWeek: 0,
  endedWeek: 0,
};
