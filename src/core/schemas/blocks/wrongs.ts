/**
 * Bloc `wrongs` (V4-235, ADR 0184) : la mémoire des torts d'une ville,
 * toujours réservée au MJ. Le schéma et les calculs vivent avec les intrigues
 * (`intrigues/wrongs.ts`) ; ce fichier les rend au registre des blocs.
 */
export { zWrongsBlockData, DEFAULT_WRONGS_BLOCK_DATA, type WrongsBlockData } from "../../intrigues/wrongs";
