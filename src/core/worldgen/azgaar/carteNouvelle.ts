import type { CarteNouvelle } from "../retouches/reimport";
import { zAzgaarExport } from "./import";
import { mondeDeLaCarte } from "./mondeDeLaCarte";

/** V5-78 — un fichier d'Azgaar réduit à ce qu'un réimport lit : les villes, leurs chemins, le dessin. Tourne dans le navigateur (ADR 0109). `null` : illisible, ou sans de quoi dessiner. */
export function lireLaCarteNouvelle(json: unknown): CarteNouvelle | null {
  const lue = zAzgaarExport.safeParse(json);
  if (!lue.success) return null;
  const { world, geometrie } = mondeDeLaCarte(json, lue.data);
  return geometrie && { sites: world.sites, links: world.links, ...(world.travelLinks ? { travelLinks: world.travelLinks } : {}), geometrie };
}
