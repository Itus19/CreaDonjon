import { SeededRng } from "../dice/rng";
import { reliefDe } from "../economie/familles";
import type { Biome } from "../worldgen/biomes";
import { deriveSeed } from "../worldgen/seed";
import { liensPossibles } from "../worldgen/liens";
import type { AbstractWorld, WorldSite } from "../worldgen/world";
import type { Teinte } from "./teintes";

/**
 * V4-98 (specs/faune-et-flore.md §3.8) — les sources naturelles de magie d'un
 * monde, tirées à graine fixe d'après le relief, et le voisinage par la terre.
 * À part de l'empreinte (`empreinte.ts`), qui lit aussi l'histoire : la
 * simulation, elle, ne lit que ces sources (V4-103).
 */

export interface SourceNaturelle {
  siteId: string;
  teinte: Teinte;
  force: number;
}

export type MondeMarque = Pick<AbstractWorld, "seed" | "sites" | "links" | "possibleLinks" | "volcanoes">;

/** Une contrée voisine : par la terre, à cette distance au plus. */
const VOISINE_KM_MAX = 100;

/** Une source pour tant de contrées, entre une et huit par monde. */
const CONTREES_PAR_SOURCE = 60;
const SOURCES_MAX = 8;
const SOURCE_NETTE = 2;
const SOURCE_FORTE = 3;
/** Une source sur trois est forte, et jamais plus d'une contrée sur vingt. */
const CONTREES_PAR_SOURCE_FORTE = 20;

const TEINTES_DU_BIOME: Record<Biome, readonly Teinte[]> = {
  marine: ["storm"],
  hot_desert: ["fire", "light"],
  cold_desert: ["cold", "light"],
  savanna: ["fire", "light"],
  grassland: ["storm", "light"],
  tropical_seasonal_forest: ["life", "storm"],
  temperate_deciduous_forest: ["life", "mind"],
  tropical_rainforest: ["life", "shadow"],
  temperate_rainforest: ["life", "shadow"],
  taiga: ["cold", "shadow"],
  tundra: ["cold", "mind"],
  glacier: ["cold", "light"],
  wetland: ["death", "shadow"],
};
/** La magie sourd plus volontiers là où peu de gens vivent et où la terre est rude. */
const ATTRAIT_DU_BIOME: Partial<Record<Biome, number>> = { glacier: 3, wetland: 3, tropical_rainforest: 3, temperate_rainforest: 3, taiga: 2, tundra: 2, hot_desert: 2, cold_desert: 2, temperate_deciduous_forest: 2, tropical_seasonal_forest: 2 };
const VILLE_PEUPLEE = 10_000;

interface Candidate {
  id: string;
  poids: number;
  teintes: readonly Teinte[];
}

function candidate(site: WorldSite, volcanique: boolean): Candidate {
  const { biome, climate, population } = site.settlement;
  const altitude = reliefDe(climate?.elevation_m);
  const attrait = (ATTRAIT_DU_BIOME[biome] ?? 1) + (altitude === "montagne" ? 3 : altitude === "collines" ? 1 : 0) + (volcanique ? 8 : 0);
  const teintes: Teinte[] = volcanique ? ["fire", "fire", "fire"] : [...TEINTES_DU_BIOME[biome]];
  if (altitude === "montagne") teintes.push("storm");
  if (climate?.coastal) teintes.push("storm");
  return { id: site.id, poids: population > VILLE_PEUPLEE ? 1 : 2 * attrait, teintes };
}

/** Les contrées à portée par la terre, avec ce qu'elles partagent de leurs marques. */
export function voisinesDe(links: MondeMarque["links"], siteId: string): string[] {
  return [...new Set(links.flatMap((l) => (l.kind === "sea" || l.distanceKm > VOISINE_KM_MAX ? [] : l.a === siteId ? [l.b] : l.b === siteId ? [l.a] : [])))];
}

/** Les sources naturelles de magie d'un monde : au moins une, jamais deux contrées voisines. */
export function sourcesNaturelles(monde: MondeMarque): SourceNaturelle[] {
  const volcaniques = new Set((monde.volcanoes ?? []).flatMap((v) => v.siteIds.slice(0, 1)));
  let restantes = [...monde.sites].sort((a, b) => a.id.localeCompare(b.id)).map((s) => candidate(s, volcaniques.has(s.id)));
  const rng = new SeededRng(deriveSeed(monde.seed, "nature:sources-magiques"));
  const voulues = Math.min(SOURCES_MAX, Math.max(1, Math.round(monde.sites.length / CONTREES_PAR_SOURCE)));
  const fortesMax = Math.floor(monde.sites.length / CONTREES_PAR_SOURCE_FORTE);
  const sources: SourceNaturelle[] = [];
  while (sources.length < voulues && restantes.length > 0) {
    let reste = rng.nextInt(restantes.reduce((s, c) => s + c.poids, 0));
    const choisie = restantes.find((c) => (reste -= c.poids) < 0)!;
    const forte = rng.nextInt(3) === 0 && sources.filter((s) => s.force === SOURCE_FORTE).length < fortesMax;
    sources.push({ siteId: choisie.id, teinte: choisie.teintes[rng.nextInt(choisie.teintes.length)]!, force: forte ? SOURCE_FORTE : SOURCE_NETTE });
    const exclues = new Set([choisie.id, ...voisinesDe(liensPossibles(monde), choisie.id)]);
    restantes = restantes.filter((c) => !exclues.has(c.id));
  }
  return sources;
}

/** V4-103 — les sources qui font à elles seules une terre à forte empreinte. */
export function sourcesFortes(monde: MondeMarque): SourceNaturelle[] {
  return sourcesNaturelles(monde).filter((s) => s.force === SOURCE_FORTE);
}
