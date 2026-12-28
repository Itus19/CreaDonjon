/**
 * V3.1-170 (ADR 0077) — le plan du combat, sans écran : les conversions entre
 * l'écran (pixels) et le plan (mètres), le zoom, l'arrondi d'affichage, la
 * répartition des jetons, la mise à jour optimiste et l'aperçu de l'outil de
 * zone. La géométrie (distance, qui est dans une zone) n'est PAS réécrite ici :
 * elle vient de `src/core/rules/geometry.ts`, que le serveur emploie aussi.
 *
 * V4-208 : un fichier par sujet dans `lib/ui/plan/` ; celui-ci les réunit.
 */

export * from "./plan/vue";
export * from "./plan/jetons";
export * from "./plan/outilDeZone";
export * from "./plan/zonesDurables";
export * from "./plan/murs";
export * from "./plan/pansDeMur";
export * from "./plan/poses";
