import { DEFAULT_THREAT_STATE, zThreatState, type ThreatState } from "../../threats/threats";

/**
 * V4-240 — Le bloc « Menace » (specs/intrigues.md §17) : l'état d'une menace
 * née de l'histoire, sur une page réservée au MJ, comme une intrigue
 * (ADR 0127). Posé par le moteur seulement, jamais depuis la palette ;
 * toujours en visibilité MJ (`GM_ONLY_BLOCK_TYPES`).
 */
export const zThreatBlockData = zThreatState;
export type ThreatBlockData = ThreatState;

/** Une valeur qui passe le schéma, pour le registre : le moteur pose toujours le vrai contenu. */
export const DEFAULT_THREAT_BLOCK_DATA: ThreatBlockData = { ...DEFAULT_THREAT_STATE, status: "destroyed" };
