import { SKILL_LABELS_FR } from "./fr";

/** V5-47 — ce que la fiche d'un PNJ sans classe écrit en français. */
export const LIBELLES_DE_FICHE_FR = { test: (s: keyof typeof SKILL_LABELS_FR): string => SKILL_LABELS_FR[s] };
export const donEnTraitFr = (kind: "gift" | "flaw"): string => (kind === "gift" ? "Un don de naissance." : "Une tare de naissance.");
