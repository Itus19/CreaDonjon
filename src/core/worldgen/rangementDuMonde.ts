import type { GeneratedWorldBlockData } from "../schemas/blocks/generatedWorld";
import type { WorldPagesBlockData, WorldSeasonBlockData } from "../schemas/blocks/mondeRange";

/**
 * V4-285 (ADR 0215) — ranger le monde généré par rythme d'écriture, et le rassembler pour le lire. Pur.
 *
 * - la carte (`generated_world`) : le monde abstrait et le résumé de l'histoire sans son présent, écrits à l'import
 *   et au passage d'année ;
 * - les pages (`world_pages`) : ce qui a déjà sa page, écrit quand une page naît ;
 * - la saison (`world_season`) : le présent de l'histoire et l'instantané, écrits à chaque saison rattrapée.
 *
 * Les services lisent toujours le monde rassemblé (`GeneratedWorldBlockData`, la forme d'avant) : seul l'écrivain
 * sait où va chaque partie.
 */
type PartieDesPages = "places" | "factions" | "roads" | "ruinPages" | "fallenStates" | "figurePages" | "artefactPages" | "placePages" | "storyPages";

const PAGES: readonly PartieDesPages[] = ["places", "factions", "roads", "ruinPages", "fallenStates", "figurePages", "artefactPages", "placePages", "storyPages"];

export interface MondeRange {
  /** Garde `places: []` et `factions: []` : le bloc reste lisible par le schéma de toujours. */
  carte: GeneratedWorldBlockData;
  pages: WorldPagesBlockData;
  saison: WorldSeasonBlockData;
}

/** Les trois parties d'un monde rassemblé. */
export function rangerLeMonde(g: GeneratedWorldBlockData): MondeRange {
  return { carte: carteDe(g), pages: pagesDe(g), saison: saisonDe(g) };
}

/** La carte seule (monde et histoire sans présent). */
export function carteDe(g: GeneratedWorldBlockData): GeneratedWorldBlockData {
  const carte: Record<string, unknown> = { ...g };
  for (const k of PAGES) delete carte[k];
  carte.places = [];
  carte.factions = [];
  delete carte.simulation;
  if (g.history) {
    const history: Record<string, unknown> = { ...g.history };
    delete history.present;
    carte.history = history;
  }
  return carte as GeneratedWorldBlockData;
}

/** Les pages seules. */
export function pagesDe(g: GeneratedWorldBlockData): WorldPagesBlockData {
  const pages: Record<string, unknown> = { __v: 1 };
  for (const k of PAGES) if (g[k] !== undefined) pages[k] = g[k];
  return pages as WorldPagesBlockData;
}

/** La saison seule (présent et instantané). */
export function saisonDe(g: GeneratedWorldBlockData): WorldSeasonBlockData {
  return { __v: 1, ...(g.history?.present ? { present: g.history.present } : {}), ...(g.simulation ? { simulation: g.simulation } : {}) };
}

/**
 * Le monde rassemblé. Sans bloc des pages ni de la saison, la carte est un monde rangé à l'ancienne : elle porte
 * tout. Quand un bloc est là, c'est lui qui fait foi pour sa partie, même si la carte en garde une vieille copie.
 */
export function assemblerLeMonde(p: { carte: GeneratedWorldBlockData; pages: WorldPagesBlockData | null; saison: WorldSeasonBlockData | null }): GeneratedWorldBlockData {
  const g: Record<string, unknown> = { ...p.carte };
  if (p.pages) {
    for (const k of PAGES) delete g[k];
    for (const k of PAGES) if (p.pages[k] !== undefined) g[k] = p.pages[k];
  }
  g.places ??= [];
  g.factions ??= [];
  if (p.saison) {
    delete g.simulation;
    if (p.saison.simulation) g.simulation = p.saison.simulation;
    const history = g.history as GeneratedWorldBlockData["history"] | undefined;
    if (history) {
      const sansPresent: Record<string, unknown> = { ...history };
      delete sansPresent.present;
      g.history = p.saison.present ? { ...sansPresent, present: p.saison.present } : sansPresent;
    }
  }
  return g as GeneratedWorldBlockData;
}

const objet = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Le monde rassemblé d'après des lignes de blocs lues sans validation (ce qui lit quelques champs du monde sans le
 * valider en entier) : `undefined` sans carte. Une partie qui n'est pas un objet compte comme absente.
 */
export function mondeBrutDesBlocs(blocs: readonly { block_type: string; data: unknown }[]): unknown {
  const de = (type: string) => blocs.find((b) => b.block_type === type)?.data;
  const carte = de("generated_world");
  if (!objet(carte)) return carte;
  const pages = de("world_pages");
  const saison = de("world_season");
  return assemblerLeMonde({ carte: carte as GeneratedWorldBlockData, pages: objet(pages) ? (pages as WorldPagesBlockData) : null, saison: objet(saison) ? (saison as WorldSeasonBlockData) : null });
}
