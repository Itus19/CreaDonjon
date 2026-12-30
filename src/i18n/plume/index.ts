import { grammaireDe } from "@/src/core/plume/grammaire";
import { COMBAT } from "./combatFr";
import { ENTENDU } from "./entenduFr";
import { GESTES_DU_PERSONNAGE, ISSUES_DU_GESTE } from "./gestesDuPersonnageFr";
import { NIVEAUX } from "./niveauxFr";
import { PREMIERE_VUE } from "./premiereVueFr";
import { RAPPELS } from "./rappelsFr";
import { ATTITUDES, REPLIQUES } from "./repliquesFr";
import { RECAPITULATIF } from "./recapitulatifFr";
import { ROUTE } from "./routeFr";
import { COMMERCE } from "./commerceFr";
import { REPOS } from "./reposFr";
import { SCENE } from "./sceneFr";

/** Toutes les tournures de la plume (`specs/plume-du-moteur.md`), un fichier par famille. */
export const TOURNURES = [...SCENE, ...PREMIERE_VUE, ...ENTENDU, ...RAPPELS, ...REPLIQUES, ...ATTITUDES, ...NIVEAUX];
export const PLUME = grammaireDe(TOURNURES);

/** Le geste du personnage (V4-319), écrit pour les trois personnes du récit : `gesteDuPersonnage.ts` en choisit une. */
export const TOURNURES_DU_PERSONNAGE = [...GESTES_DU_PERSONNAGE, ...ISSUES_DU_GESTE];

/** Le combat (V4-313), aux trois personnes lui aussi : `combat.ts`. */
export const TOURNURES_DU_COMBAT = COMBAT;

/** Le temps long (V4-315), aux trois personnes : la route, le repos, le commerce (`tempsLong.ts`). */
export const TOURNURES_DU_TEMPS_LONG = [...ROUTE, ...REPOS, ...COMMERCE];

/** Le récapitulatif (V4-322), aux trois personnes : `recapitulatif.ts`. */
export const TOURNURES_DU_RECAPITULATIF = RECAPITULATIF;
