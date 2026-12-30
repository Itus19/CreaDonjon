import { grammaireDe } from "@/src/core/plume/grammaire";
import { ENTENDU } from "./entenduFr";
import { GESTES_DU_PERSONNAGE, ISSUES_DU_GESTE } from "./gestesDuPersonnageFr";
import { NIVEAUX } from "./niveauxFr";
import { PREMIERE_VUE } from "./premiereVueFr";
import { ATTITUDES, REPLIQUES } from "./repliquesFr";
import { SCENE } from "./sceneFr";

/** Toutes les tournures de la plume (`specs/plume-du-moteur.md`), un fichier par famille. */
export const TOURNURES = [...SCENE, ...PREMIERE_VUE, ...ENTENDU, ...REPLIQUES, ...ATTITUDES, ...NIVEAUX];
export const PLUME = grammaireDe(TOURNURES);

/** Le geste du personnage (V4-319), écrit pour les trois personnes du récit : `gesteDuPersonnage.ts` en choisit une. */
export const TOURNURES_DU_PERSONNAGE = [...GESTES_DU_PERSONNAGE, ...ISSUES_DU_GESTE];
