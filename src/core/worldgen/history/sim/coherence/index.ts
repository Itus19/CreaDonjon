import type { Verification } from "./banc";
import { VERIFICATIONS_COUTUMES } from "./coutumes";
import { VERIFICATIONS_HISTOIRE } from "./histoire";

/**
 * V4-223 — toutes les vérifications du banc de cohérence, thème par thème.
 * Un ticket des thèmes 07, 08, 09 et 11 ajoute sa liste ici (un fichier
 * par thème dans ce dossier), sans toucher au script `apercu:coherence`.
 */
export const VERIFICATIONS: readonly { theme: string; verifications: readonly Verification[] }[] = [
  { theme: "histoire", verifications: VERIFICATIONS_HISTOIRE },
  { theme: "coutumes", verifications: VERIFICATIONS_COUTUMES },
];

export { evaluer, fourchetteDe, passer, type Fourchette, type Mesure, type Passage, type Releve, type Resultat, type Verification } from "./banc";
