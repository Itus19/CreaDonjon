import type { Lot } from "@/src/core/plume/grammaire";
import type { SymboleDeLIntime } from "@/src/core/plume/symboles";

/**
 * V4-388, V4-389 — Le niveau le plus explicite du ton cru, que l'auteur fournit. Le fichier est vide tant qu'il n'a rien
 * remis : le réglage qui l'allume ne se montre pas, et la plume dit le cru direct (`intimeFr.ts`).
 *
 * Chaque lot porte la condition `explicite`, l'étape (`avance:…`) et `cran:raw` ; une étape sans lot ici se replie d'elle-même.
 */
export const INTIME_EXPLICITE: readonly Lot<SymboleDeLIntime>[] = [];
