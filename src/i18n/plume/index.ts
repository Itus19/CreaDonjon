import { grammaireDe } from "@/src/core/plume/grammaire";
import { ATTITUDES, REPLIQUES } from "./repliquesFr";
import { SCENE } from "./sceneFr";

/** Toutes les tournures de la plume (`specs/plume-du-moteur.md`), un fichier par famille. */
export const TOURNURES = [...SCENE, ...REPLIQUES, ...ATTITUDES];
export const PLUME = grammaireDe(TOURNURES);
