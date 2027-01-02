import type { MapGeometryBlockData } from "../../schemas/blocks/mapGeometry";
import { CELL_WATER } from "../../schemas/blocks/mapGeometry";
import type { RetoucheDuMonde } from "../../schemas/blocks/mapEdits";
import { BIOMES } from "../biomes";
import { celluleDe, climatDe } from "../climatDeLaCarte";
import { lieuDe, metiersDe, ressourcesDe } from "../milieu";
import { richesseDeLaTaille } from "../history/sim/economie";
import { deriveSeed } from "../seed";
import { terreDeLaCarte } from "../terreDeLaCarte";
import type { AbstractWorld, WorldLink } from "../world";
import { enKm, idDeLaVilleAjoutee } from "./monde";

/**
 * V5-14 — ce que le serveur lit sur la carte au moment où le MJ pose une
 * retouche du monde, pour que la rejouer ne demande plus de la relire : le pays
 * d'une ville neuve, son chemin, la ville d'où l'on part vers un lieu. Pur.
 *
 * `geo` et `world` sont la carte **telle qu'elle est** (retouches comprises).
 */
type Valeur<O extends RetoucheDuMonde["op"]> = Extract<RetoucheDuMonde, { op: O }> extends { valeur: infer V } ? V : never;
type Point = { x: number; y: number };
type Carte = { geo: MapGeometryBlockData; world: AbstractWorld };

/** Un chemin de campagne est un peu plus long que la ligne droite. */
const DETOUR = 1.08;
/** À partir de tant d'habitants, un bourg devient une ville. */
const AMES_D_UNE_VILLE = 2_000;

const km = (geo: MapGeometryBlockData, a: Point, b: Point) => {
  const [p, q] = [enKm(geo, a), enKm(geo, b)];
  return Math.hypot(p.x - q.x, p.y - q.y);
};
const auDixieme = (n: number) => Math.max(0.1, Math.round(n * 10) / 10);

/** La cellule de ce point, si c'est de la terre. */
export function celluleDeTerre(geo: MapGeometryBlockData, p: Point): number | null {
  const c = celluleDe(geo, p);
  return c >= 0 && geo.cells.water[c] === CELL_WATER.land ? c : null;
}

/** Les cellules de la même terre que celle-ci : on n'y marche pas d'une île à l'autre. */
function memeTerre(geo: MapGeometryBlockData, depart: number): Set<number> {
  const chez = new Map<number, number[]>();
  geo.cells.vertices.forEach((boucle, c) => boucle.forEach((v) => chez.set(v, [...(chez.get(v) ?? []), c])));
  const vues = new Set([depart]);
  const file = [depart];
  for (let c = file.pop(); c !== undefined; c = file.pop()) {
    for (const v of geo.cells.vertices[c]!) for (const autre of chez.get(v)!) if (!vues.has(autre) && geo.cells.water[autre] === CELL_WATER.land) {
      vues.add(autre);
      file.push(autre);
    }
  }
  return vues;
}

/** La ville habitée la plus proche d'un point, sur la même terre, hors `sauf` ; `null` : aucune. */
export function villeLaPlusProche({ geo, world }: Carte, p: Point, sauf: ReadonlySet<string> = new Set()): { siteId: string; km: number } | null {
  const ici = celluleDeTerre(geo, p);
  if (ici === null) return null;
  const terre = memeTerre(geo, ici);
  const habitees = new Set(world.sites.filter((s) => s.settlement.population > 0).map((s) => s.id));
  const proche = geo.sites
    .filter((s) => habitees.has(s.id) && !sauf.has(s.id) && terre.has(celluleDe(geo, s)))
    .map((s) => ({ siteId: s.id, km: km(geo, s, p) }))
    .sort((a, b) => a.km - b.km || a.siteId.localeCompare(b.siteId))[0];
  return proche ? { siteId: proche.siteId, km: auDixieme(proche.km * DETOUR) } : null;
}

/** Une ville neuve : la terre et le climat de sa cellule, le peuple et l'État de sa voisine, un sentier jusqu'à elle. */
export function villeAjoutee(carte: Carte, p: Point, v: { retouche: string; nom: string; population: number }): Valeur<"ville-ajouter"> | null {
  const { geo, world } = carte;
  const c = celluleDeTerre(geo, p);
  if (c === null) return null;
  const id = idDeLaVilleAjoutee(v.retouche);
  const proche = villeLaPlusProche(carte, p);
  const voisine = world.sites.find((s) => s.id === proche?.siteId);
  const biome = BIOMES[geo.cells.biome[c]!]!;
  const lu = climatDe(geo, p);
  const river = geo.rivers.some((r) => r.cells.includes(c));
  // V5-17 : les champs de la cellule, si les autres villes du monde savent leur terre ; son terroir, non : elle vit au pays de ses voisines.
  const land = world.sites.some((s) => s.land) ? terreDeLaCarte(geo)?.lieux[c] : undefined;
  const lieu = lieuDe({ biome, ...(lu ? { climate: lu.climat } : {}), river, ...(land ? { land } : {}) });
  const resources = ressourcesDe(world.seed, id, lieu);
  const etats = new Set(world.states.map((s) => s.id));
  const etat = geo.cells.state[c];
  return {
    site: {
      id,
      name: v.nom,
      stateId: etat && etats.has(etat) ? etat : (voisine?.stateId ?? null),
      cultureId: voisine?.cultureId ?? null,
      notable: false,
      ...(voisine?.regionId ? { regionId: voisine.regionId } : {}),
      ...(voisine?.religionId ? { religionId: voisine.religionId } : {}),
      river,
      settlement: {
        __v: 1,
        seed: deriveSeed(world.seed, "retouche", id),
        population: v.population,
        zone: v.population >= AMES_D_UNE_VILLE ? "ville" : "bourg",
        wealth: richesseDeLaTaille(v.population),
        biome,
        ...(lu ? { climate: lu.climat } : {}),
        resources,
        peoples: voisine?.settlement.peoples ?? [],
        trades: metiersDe(lieu, resources, v.population, false),
      },
    },
    ...(proche ? { lien: { b: proche.siteId, distanceKm: proche.km, kind: "trail" as const } } : {}),
  };
}

/** Une ville retirée : la ruine qu'elle laisse, et la ville d'où l'on y va. */
export function villeRetiree(carte: Carte, siteId: string): Valeur<"ville-retirer"> | null {
  const place = carte.geo.sites.find((s) => s.id === siteId);
  if (!carte.world.sites.some((s) => s.id === siteId)) return null;
  const ancre = place && villeLaPlusProche(carte, place, new Set([siteId]));
  if (!place || !ancre) return {};
  const p = enKm(carte.geo, place);
  return { ruine: { ancre, place: { i: Math.floor(p.x), j: Math.floor(p.y) } } };
}

/** Une ville déplacée : chacun de ses chemins change de longueur comme la ligne droite. `null` : pas là, ou pas sur la carte. */
export function villeDeplacee({ geo, world }: Carte, siteId: string, p: Point): Valeur<"ville-deplacer"> | null {
  const avant = geo.sites.find((s) => s.id === siteId);
  if (!avant || celluleDeTerre(geo, p) === null) return null;
  const facteurs: Record<string, number> = {};
  for (const l of [...world.links, ...(world.travelLinks ?? [])]) {
    const autre = l.a === siteId ? l.b : l.b === siteId ? l.a : null;
    const la = autre === null ? undefined : geo.sites.find((s) => s.id === autre);
    if (autre === null || !la) continue;
    facteurs[autre] = Math.min(1_000, Math.max(0.01, km(geo, p, la) / Math.max(1, km(geo, avant, la))));
  }
  return { ...p, facteurs };
}

/** La longueur d'un chemin neuf entre deux villes ; `null` : l'une des deux n'est pas sur la carte. */
export function longueurDuLien({ geo }: Carte, a: string, b: string, kind: WorldLink["kind"]): number | null {
  const [pa, pb] = [geo.sites.find((s) => s.id === a), geo.sites.find((s) => s.id === b)];
  return pa && pb && a !== b ? auDixieme(km(geo, pa, pb) * (kind === "sea" ? 1 : DETOUR)) : null;
}
