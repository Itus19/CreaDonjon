import { VERIFICATIONS_ALLIANCES } from "./alliances";
import type { Verification } from "./banc";
import { VERIFICATIONS_COUTUMES } from "./coutumes";
import { VERIFICATIONS_HISTOIRE } from "./histoire";

/**
 * V4-223 — toutes les vérifications du banc de cohérence, thème par thème.
 * Un ticket des thèmes 07, 08, 09 et 11 ajoute sa liste ici (un fichier
 * par thème dans ce dossier), sans toucher au script `apercu:coherence`.
 * `alliances` (V4-279) : le thème se juge sur des mondes aux alliances vivantes.
 */
export const VERIFICATIONS: readonly { theme: string; alliances?: true; verifications: readonly Verification[] }[] = [
  { theme: "histoire", verifications: VERIFICATIONS_HISTOIRE },
  { theme: "coutumes", verifications: VERIFICATIONS_COUTUMES },
  { theme: "alliances", alliances: true, verifications: VERIFICATIONS_ALLIANCES },
];

export { evaluer, fourchetteDe, passer, type Fourchette, type Mesure, type Passage, type Releve, type Resultat, type Verification } from "./banc";
