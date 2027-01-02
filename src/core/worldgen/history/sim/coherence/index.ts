import { VERIFICATIONS_ALLIANCES } from "./alliances";
import type { Verification } from "./banc";
import { VERIFICATIONS_COUTUMES } from "./coutumes";
import { VERIFICATIONS_HISTOIRE } from "./histoire";
import { VERIFICATIONS_PERSONNES } from "./personnes";
import { VERIFICATIONS_PRESENT } from "./present";
import { VERIFICATIONS_TERRE } from "./terre";

/**
 * V4-223 — toutes les vérifications du banc de cohérence, thème par thème.
 * Un ticket des thèmes 07, 08, 09 et 11 ajoute sa liste ici (un fichier
 * par thème dans ce dossier), sans toucher au script `apercu:coherence`.
 * `alliances` (V4-279) : le thème se juge sur des mondes aux alliances vivantes.
 * `libre` (V4-266) : sur des mondes dont le présent sort de l'histoire ; la terre y décide des tailles si la carte la dit (V5-17).
 * `decident` (V4-268) : sur des mondes où les personnes en place décident ; les fourchettes de l'histoire et du présent y sont les mêmes.
 */
export const VERIFICATIONS: readonly { theme: string; alliances?: true; libre?: true; decident?: true; verifications: readonly Verification[] }[] = [
  { theme: "histoire", verifications: VERIFICATIONS_HISTOIRE },
  { theme: "présent", verifications: VERIFICATIONS_PRESENT },
  { theme: "présent libre", libre: true, verifications: [...VERIFICATIONS_PRESENT.map((v) => ({ ...v, cle: `${v.cle}_libre` })), ...VERIFICATIONS_TERRE] },
  { theme: "personnes qui décident", decident: true, verifications: [...VERIFICATIONS_PERSONNES, ...[...VERIFICATIONS_HISTOIRE, ...VERIFICATIONS_PRESENT].map((v) => ({ ...v, cle: `${v.cle}_decident` }))] },
  { theme: "coutumes", verifications: VERIFICATIONS_COUTUMES },
  { theme: "alliances", alliances: true, verifications: VERIFICATIONS_ALLIANCES },
];

export { evaluer, fourchetteDe, passer, type Fourchette, type Mesure, type Passage, type Releve, type Resultat, type Verification } from "./banc";
