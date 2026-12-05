/**
 * Bloc `space_plan` (V3.2-124, ADR 0132) : les retouches des plans d'un lieu,
 * réservé au MJ. Le schéma et les calculs vivent avec le tirage des plans
 * (`worldgen/spacePlanEdits.ts`) ; ce fichier les rend au registre des blocs
 * comme les autres schémas.
 */
export { zSpacePlanBlockData, DEFAULT_SPACE_PLAN_BLOCK_DATA, type SpacePlanBlockData } from "../../worldgen/spacePlanEdits";
