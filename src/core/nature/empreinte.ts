import { yearLength } from "../calendar/sortKey";
import type { CalendarConfig } from "../calendar/types";
import { SeededRng } from "../dice/rng";
import { reliefDe } from "../economie/familles";
import type { Biome } from "../worldgen/biomes";
import type { GenreDArtefact } from "../worldgen/history/artefacts";
import { artefactsMagiques, type HistoireDesArtefacts } from "../worldgen/history/natureDesArtefacts";
import { deriveSeed } from "../worldgen/seed";
import type { AbstractWorld, WorldSite } from "../worldgen/world";
import type { NiveauDEmpreinte, OrigineDEmpreinte, Teinte } from "./teintes";

/**
 * V4-98 (specs/faune-et-flore.md §3.8) — l'empreinte magique d'une contrée :
 * où la magie a marqué le monde, et de quelle teinte. Une contrée est le pays
 * d'une ville de la carte, comme pour la réserve (`reserve.ts`).
 *
 * Pur, à graine fixe, et recalculé à chaque lecture (règle 16) : des sources
 * naturelles tirées d'après le relief, et les faits de l'histoire. Rien
 * n'entre dans la simulation annuelle, donc rien ne pèse sur son budget.
 *
 * Une force va de 0 à 3. La marque la plus forte donne le niveau et la
 * teinte : deux marques faibles ne font pas une terre forte.
 */

export interface FaitMagique {
  siteId: string;
  teinte: Teinte;
  genre: Exclude<OrigineDEmpreinte, "source">;
  debut: number;
  /** `null` : toujours en place. */
  fin: number | null;
}

export interface SourceNaturelle {
  siteId: string;
  teinte: Teinte;
  force: number;
}

export type Empreinte = { niveau: "none"; teinte: null; origine: null } | { niveau: Exclude<NiveauDEmpreinte, "none">; teinte: Teinte; origine: OrigineDEmpreinte; /** La marque vient d'une contrée voisine. */ voisine: boolean };

export type MondeMarque = Pick<AbstractWorld, "seed" | "sites" | "links" | "volcanoes">;

// ——— Les réglages ———

const SEUILS: readonly (readonly [Exclude<NiveauDEmpreinte, "none">, number])[] = [["strong", 2.5], ["marked", 1.5], ["faint", 0.5]];

/** `montee` : la force gagnée par an d'exposition ; `null` : un choc, qui marque d'un coup. */
const MARQUES: Record<FaitMagique["genre"], { sommet: number; montee: number | null }> = {
  mage_war: { sommet: 2.2, montee: null },
  magic_disaster: { sommet: 3, montee: null },
  power: { sommet: 3, montee: 1 / 30 },
  marked_place: { sommet: 2.4, montee: 1 / 50 },
  artefact: { sommet: 1.2, montee: 1 / 100 },
};
/** Une marque perd un degré de force par siècle. */
const EFFACEMENT_PAR_AN = 1 / 100;
/** Ce qu'une voisine en reçoit, par la terre et à cette distance au plus. */
const DEBORDEMENT = 0.4;
const VOISINE_KM_MAX = 100;

/** Une source pour tant de contrées, entre une et huit par monde. */
const CONTREES_PAR_SOURCE = 60;
const SOURCES_MAX = 8;
const SOURCE_NETTE = 2;
const SOURCE_FORTE = 3;
/** Une source sur trois est forte, et jamais plus d'une contrée sur vingt. */
const CONTREES_PAR_SOURCE_FORTE = 20;

// ——— Les sources naturelles ———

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
    const exclues = new Set([choisie.id, ...voisinesDe(monde.links, choisie.id)]);
    restantes = restantes.filter((c) => !exclues.has(c.id));
  }
  return sources;
}

/** V4-103 — les sources qui font à elles seules une terre à forte empreinte. */
export function sourcesFortes(monde: MondeMarque): SourceNaturelle[] {
  return sourcesNaturelles(monde).filter((s) => s.force >= SEUILS[0]![1]);
}

// ——— Les faits de l'histoire ———

const TEINTES_D_ARTEFACT: Record<GenreDArtefact, readonly Teinte[]> = { epee: ["fire", "storm", "cold"], relique: ["life", "light"], couronne: ["mind", "shadow", "death"], baton: ["life", "storm"], armure: ["cold", "shadow"], livre: ["mind", "light"], instrument: ["storm", "mind"], sceau: ["mind", "shadow"] };

/** Ce que l'histoire du monde a laissé de magie : ses artefacts qui en portent vraiment (V4-51). V4-42 y ajoutera ses guerres de mages, ses puissances et ses lieux maudits. */
export function faitsMagiques(graine: number, histoire: HistoireDesArtefacts | undefined): FaitMagique[] {
  return artefactsMagiques(graine, histoire ?? {}).map((a) => {
    const teintes = TEINTES_D_ARTEFACT[a.genre];
    return { siteId: a.siteId, teinte: teintes[new SeededRng(deriveSeed(graine, "nature:teinte", a.id)).nextInt(teintes.length)]!, genre: "artefact", debut: a.year, fin: null };
  });
}

function forceDuFait(f: FaitMagique, annee: number): number {
  if (annee < f.debut) return 0;
  const { sommet, montee } = MARQUES[f.genre];
  const fin = f.fin === null ? annee : Math.min(annee, f.fin);
  const haut = montee === null ? sommet : Math.min(sommet, (fin - f.debut) * montee);
  return haut - (annee - fin) * EFFACEMENT_PAR_AN;
}

// ——— L'empreinte ———

const AUCUNE: Empreinte = { niveau: "none", teinte: null, origine: null };

/** L'empreinte d'une contrée une année donnée ; une contrée hors de la carte n'en a pas. */
export function empreinteMagique(monde: MondeMarque, faits: readonly FaitMagique[], siteId: string, annee: number): Empreinte {
  const voisines = new Set(voisinesDe(monde.links, siteId));
  const marques = [
    ...sourcesNaturelles(monde).map((s) => ({ ...s, origine: "source" as OrigineDEmpreinte })),
    ...faits.map((f) => ({ siteId: f.siteId, teinte: f.teinte, force: forceDuFait(f, annee), origine: f.genre as OrigineDEmpreinte })),
  ].flatMap((m) => (m.siteId === siteId ? [{ ...m, voisine: false }] : voisines.has(m.siteId) ? [{ ...m, force: m.force * DEBORDEMENT, voisine: true }] : []));
  // À force égale, la première gagne : la source, puis les faits dans leur ordre.
  const forte = marques.reduce<(typeof marques)[number] | null>((m, x) => (m === null || x.force > m.force ? x : m), null);
  const niveau = forte && SEUILS.find(([, seuil]) => forte.force >= seuil)?.[0];
  return forte && niveau ? { niveau, teinte: forte.teinte, origine: forte.origine, voisine: forte.voisine } : AUCUNE;
}

/** Ce que la magie a laissé dans cette contrée, ce jour de la partie : les années jouées s'ajoutent au présent de la carte. */
export function empreinteDuJour(monde: { world: MondeMarque & Pick<AbstractWorld, "presentYear">; history?: HistoireDesArtefacts }, contree: string, jour: number, calendrier: CalendarConfig): Empreinte {
  const longueur = yearLength(calendrier);
  const annee = monde.world.presentYear + (longueur > 0 ? Math.floor((jour - 1) / longueur) : 0);
  return empreinteMagique(monde.world, faitsMagiques(monde.world.seed, monde.history), contree, annee);
}
