import { grammaireDe } from "@/src/core/plume/grammaire";
import { COMBAT } from "./combatFr";
import { ENTENDU } from "./entenduFr";
import { GESTES_DU_PERSONNAGE, ISSUES_DU_GESTE } from "./gestesDuPersonnageFr";
import { INTIME_EXPLICITE } from "./intimeCruFr";
import { INTIME } from "./intimeFr";
import { NIVEAUX } from "./niveauxFr";
import { PREMIERE_VUE } from "./premiereVueFr";
import { RAPPELS } from "./rappelsFr";
import { ATTITUDES, REPLIQUES } from "./repliquesFr";
import { RECAPITULATIF } from "./recapitulatifFr";
import { ROUTE } from "./routeFr";
import { COMMERCE } from "./commerceFr";
import { REPOS } from "./reposFr";
import { SCENE } from "./sceneFr";
import { REGISTRES_DU_COMBAT } from "./registres/combatFr";
import { REGISTRES_DE_L_INTIME } from "./registres/intimeFr";
import { REGISTRES_DU_PERSONNAGE } from "./registres/personnageFr";
import { REGISTRES_DE_LA_SCENE } from "./registres/sceneFr";
import { REGISTRES_DU_TEMPS_LONG } from "./registres/tempsLongFr";

/** Toutes les tournures de la plume (`specs/plume-du-moteur.md`), un fichier par famille. */
export const TOURNURES = [...SCENE, ...PREMIERE_VUE, ...ENTENDU, ...RAPPELS, ...REPLIQUES, ...ATTITUDES, ...NIVEAUX, ...REGISTRES_DE_LA_SCENE];
export const PLUME = grammaireDe(TOURNURES);

/** Le geste du personnage (V4-319), écrit pour les trois personnes du récit : `gesteDuPersonnage.ts` en choisit une. */
export const TOURNURES_DU_PERSONNAGE = [...GESTES_DU_PERSONNAGE, ...ISSUES_DU_GESTE, ...REGISTRES_DU_PERSONNAGE];

/** Le combat (V4-313), aux trois personnes lui aussi : `combat.ts`. */
export const TOURNURES_DU_COMBAT = [...COMBAT, ...REGISTRES_DU_COMBAT];

/** Le temps long (V4-315), aux trois personnes : la route, le repos, le commerce (`tempsLong.ts`). */
export const TOURNURES_DU_TEMPS_LONG = [...ROUTE, ...REPOS, ...COMMERCE, ...REGISTRES_DU_TEMPS_LONG];

/** L'intime (V4-388), entre adultes, aux trois personnes : `intime.ts`. */
export const TOURNURES_DE_L_INTIME = [...INTIME, ...REGISTRES_DE_L_INTIME, ...INTIME_EXPLICITE];

/** Le récapitulatif (V4-322), aux trois personnes, et dans un seul ton : c'est un mémo, pas une scène (V4-308) : `recapitulatif.ts`. */
export const TOURNURES_DU_RECAPITULATIF = RECAPITULATIF;
