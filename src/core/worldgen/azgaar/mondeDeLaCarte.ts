import type { MapGeometryBlockData } from "../../schemas/blocks/mapGeometry";
import { avecSaTerre } from "../terreDeLaCarte";
import type { AbstractWorld } from "../world";
import { azgaarToMapGeometry } from "./geometry";
import { azgaarToAbstractWorld, type AzgaarExport } from "./import";

/**
 * V5-17 — le monde abstrait d'une carte, avec ce que sa géométrie dit de sa
 * terre (`land`), et cette géométrie : elle place aussi les emplacements libres.
 * `lue` : le même fichier, validé. Une carte qui ne se dessine pas n'a pas de terre.
 */
export function mondeDeLaCarte(json: unknown, lue: AzgaarExport): { world: AbstractWorld; geometrie: MapGeometryBlockData | null } {
  const world = azgaarToAbstractWorld(lue);
  const geometrie = azgaarToMapGeometry(json, world, [...world.sites, ...(world.freeSites ?? [])]);
  return { world: geometrie ? avecSaTerre(world, geometrie) : world, geometrie };
}
