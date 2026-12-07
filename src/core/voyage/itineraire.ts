import type { AbstractWorld, WorldLink } from "../worldgen/world";
import { BIOME_TERRAIN, type Pace, type TravelTerrain } from "./terrain";
import { HEURES_DE_MARCHE, kmParHeure, kmParHeureEnMer, rythmeTenu, type Moyen, type Ship } from "./vitesse";

/**
 * V3.2-224 — Le chemin d'un voyage et sa durée, par les liens de la carte de
 * CETTE partie (ADR 0126, ADR 0139). Le moteur choisit le chemin le plus
 * rapide en temps écoulé : une journée de marche ne dure que 8 heures sur
 * 24, un navire vogue jour et nuit. Fonction pure : la carte arrive en
 * argument.
 */

export interface Troncon {
  from: string;
  to: string;
  kind: WorldLink["kind"];
  km: number;
  /** Le terrain dominant ; `null` en mer. */
  terrain: TravelTerrain | null;
  /** Le rythme tenu sur ce tronçon ; `null` en mer (on ne choisit pas son rythme sur un navire). */
  rythme: Pace | null;
  /** Heures de marche, ou heures de mer. */
  heures: number;
}

export type Itineraire =
  | { ok: true; troncons: Troncon[]; km: number; heuresDeMarche: number; heuresDeMer: number; heuresEcoulees: number }
  | { ok: false; raison: "meme_lieu" | "lieu_inconnu" | "hors_reseau" };

export interface OptionsDeVoyage {
  rythme: Pace;
  moyen: Moyen;
  /** Faux : pas de route maritime (pas d'argent pour un passage, par exemple). */
  mer: boolean;
  navire?: Ship;
}

/** Les liens à suivre : ceux du voyage (un par genre, avec terrain) quand la carte les a, sinon ceux de l'histoire. */
export function liensDeVoyage(world: AbstractWorld): WorldLink[] {
  return world.travelLinks ?? world.links;
}

/** Le terrain d'un lien : celui de la carte, sinon celui des biomes de ses deux bouts (le plus lent). */
export function terrainDuLien(world: AbstractWorld, link: WorldLink): TravelTerrain {
  if (link.terrain) return link.terrain;
  const biome = (id: string) => world.sites.find((s) => s.id === id)?.settlement.biome;
  const ta = BIOME_TERRAIN[biome(link.a) ?? "grassland"];
  const tb = BIOME_TERRAIN[biome(link.b) ?? "grassland"];
  const ordre: TravelTerrain[] = ["grassland", "coastal", "desert", "arctic", "forest", "hill", "swamp", "mountain"];
  return ordre.indexOf(ta) >= ordre.indexOf(tb) ? ta : tb;
}

function troncon(world: AbstractWorld, link: WorldLink, from: string, options: OptionsDeVoyage): Troncon {
  const to = link.a === from ? link.b : link.a;
  if (link.kind === "sea") {
    return { from, to, kind: "sea", km: link.distanceKm, terrain: null, rythme: null, heures: link.distanceKm / kmParHeureEnMer(options.navire) };
  }
  const terrain = terrainDuLien(world, link);
  const rythme = rythmeTenu(options.rythme, terrain, link.kind === "road");
  const vitesse = kmParHeure(rythme) * (options.moyen === "monture" ? (HEURES_DE_MARCHE + 1) / HEURES_DE_MARCHE : 1);
  return { from, to, kind: link.kind, km: link.distanceKm, terrain, rythme, heures: link.distanceKm / vitesse };
}

/** Le temps écoulé d'un tronçon : la marche ne prend que 8 heures sur 24. */
function ecoule(t: Troncon): number {
  return t.kind === "sea" ? t.heures : (t.heures * 24) / HEURES_DE_MARCHE;
}

export function itineraire(world: AbstractWorld, fromSiteId: string, toSiteId: string, options: OptionsDeVoyage): Itineraire {
  const ids = new Set(world.sites.map((s) => s.id));
  if (!ids.has(fromSiteId) || !ids.has(toSiteId)) return { ok: false, raison: "lieu_inconnu" };
  if (fromSiteId === toSiteId) return { ok: false, raison: "meme_lieu" };

  const voisins = new Map<string, WorldLink[]>();
  for (const link of liensDeVoyage(world)) {
    if (link.kind === "sea" && !options.mer) continue;
    voisins.set(link.a, [...(voisins.get(link.a) ?? []), link]);
    voisins.set(link.b, [...(voisins.get(link.b) ?? []), link]);
  }

  // Dijkstra en temps écoulé ; égalité départagée par l'id, pour un chemin stable.
  const best = new Map<string, number>([[fromSiteId, 0]]);
  const via = new Map<string, Troncon>();
  const done = new Set<string>();
  const queue: string[] = [fromSiteId];
  while (queue.length > 0) {
    queue.sort((x, y) => (best.get(x) ?? 0) - (best.get(y) ?? 0) || x.localeCompare(y));
    const current = queue.shift() as string;
    if (done.has(current)) continue;
    done.add(current);
    if (current === toSiteId) break;
    for (const link of voisins.get(current) ?? []) {
      const t = troncon(world, link, current, options);
      const d = (best.get(current) ?? 0) + ecoule(t);
      if (d >= (best.get(t.to) ?? Infinity)) continue;
      best.set(t.to, d);
      via.set(t.to, t);
      queue.push(t.to);
    }
  }
  if (!via.has(toSiteId)) return { ok: false, raison: "hors_reseau" };

  const troncons: Troncon[] = [];
  for (let at = toSiteId; at !== fromSiteId; ) {
    const t = via.get(at) as Troncon;
    troncons.unshift(t);
    at = t.from;
  }
  const somme = (f: (t: Troncon) => number) => troncons.reduce((n, t) => n + f(t), 0);
  return {
    ok: true,
    troncons,
    km: somme((t) => t.km),
    heuresDeMarche: somme((t) => (t.kind === "sea" ? 0 : t.heures)),
    heuresDeMer: somme((t) => (t.kind === "sea" ? t.heures : 0)),
    heuresEcoulees: somme(ecoule),
  };
}
