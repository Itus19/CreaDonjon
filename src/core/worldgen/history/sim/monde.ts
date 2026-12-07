import type { Biome } from "../../biomes";
import type { AbstractWorld } from "../../world";

/**
 * V3.2-187 (spec §12.2) — Le monde indexé : ce que la simulation lit sans le
 * changer, calculé une fois au départ. Chaque ville, région et volcan a un
 * indice ; les voisinages sont des tableaux d'indices. Le pas annuel ne fait
 * ni recherche, ni tri, ni allocation : il parcourt ces tableaux.
 *
 * Ce n'est pas l'état (`etat.ts`) : rien ici ne bouge d'une année à l'autre,
 * et rien n'a besoin d'être sauvegardé, puisque tout se recalcule du monde.
 */

/**
 * Le climat moyen d'un biome, quand la carte ne donne pas celui de la ville :
 * température moyenne (°C) et précipitations (0 à 100, l'échelle de
 * `SettlementClimate`). Valeurs du ticket V3.2-187 ; celles qu'il ne donne
 * pas (marin, glacier, forêts humides) sont prises du biome le plus proche.
 */
export const CLIMAT_DU_BIOME: Readonly<Record<Biome, { T: number; P: number }>> = {
  marine: { T: 10, P: 60 },
  hot_desert: { T: 25, P: 8 },
  cold_desert: { T: 5, P: 15 },
  savanna: { T: 22, P: 35 },
  grassland: { T: 12, P: 40 },
  tropical_seasonal_forest: { T: 25, P: 65 },
  temperate_deciduous_forest: { T: 9, P: 60 },
  tropical_rainforest: { T: 25, P: 85 },
  temperate_rainforest: { T: 9, P: 80 },
  taiga: { T: 1, P: 45 },
  tundra: { T: -5, P: 25 },
  glacier: { T: -10, P: 20 },
  wetland: { T: 10, P: 80 },
};

/** La capacité d'une ville de la carte : ce que sa terre et ses routes nourrissent (spec §12.3). */
export const CAPACITE_PAR_HABITANT = 1.15;

export interface MondeSim {
  /** Identifiant de chaque ville, par indice (trié). */
  siteIds: readonly string[];
  /** Température moyenne (°C) et précipitations (0 à 100) de chaque ville. */
  T: Float64Array;
  P: Float64Array;
  /** 1 : la ville est au bord d'un fleuve. */
  riviere: Uint8Array;
  /** Indice de la région de chaque ville. */
  region: Int32Array;
  regionIds: readonly string[];
  /** Les villes de chaque région, par indice croissant. */
  regionVilles: readonly (readonly number[])[];
  /** Une région qui n'est pas une province : une ville seule (ses sécheresses ne s'écrivent pas). */
  regionSeule: readonly boolean[];
  /** Chaque volcan et les villes qu'il menace, la plus proche d'abord. */
  volcans: readonly { id: string; name: string; villes: readonly number[] }[];
  /** Les villes reliées à chaque ville, par indice croissant. */
  voisins: readonly (readonly number[])[];
  /** V3.2-188 — la distance de chaque lien de `voisins` (km), et 1 si c'est un lien de mer. */
  voisinsKm: readonly (readonly number[])[];
  voisinsMer: readonly (readonly number[])[];
  /** V3.2-188 — altitude (m), côte, port, et menace d'un volcan (dans son rayon), par ville. */
  altitude: Float64Array;
  cotiere: Uint8Array;
  port: Uint8Array;
  menaceVolcan: Uint8Array;
  /** Ce que mange chaque ville en un an (bouches-années) ; la population de la carte tant que V3.2-189 ne la fait pas bouger. */
  besoin: Float64Array;
  /** Ce que la ville récolte une année normale (bouches-années). */
  capacite: Float64Array;
}

/** Les identifiants des villes, triés : l'indice d'une ville est son rang (spec §12.2). */
export function siteIdsOf(world: AbstractWorld): string[] {
  return world.sites.map((s) => s.id).sort();
}

export function indexerMonde(world: AbstractWorld): MondeSim {
  const siteIds = siteIdsOf(world);
  const n = siteIds.length;
  const indice = new Map(siteIds.map((id, i) => [id, i]));
  const byId = new Map(world.sites.map((s) => [s.id, s]));
  const provinces = new Set((world.regions ?? []).map((r) => r.id));

  const T = new Float64Array(n);
  const P = new Float64Array(n);
  const riviere = new Uint8Array(n);
  const besoin = new Float64Array(n);
  const altitude = new Float64Array(n);
  const cotiere = new Uint8Array(n);
  const port = new Uint8Array(n);
  const capacite = new Float64Array(n);
  const regionOfSite: string[] = [];
  siteIds.forEach((id, i) => {
    const site = byId.get(id);
    if (!site) return;
    const repli = CLIMAT_DU_BIOME[site.settlement.biome];
    T[i] = site.settlement.climate?.mean_temp_c ?? repli.T;
    P[i] = site.settlement.climate?.precipitation ?? repli.P;
    riviere[i] = site.river ? 1 : 0;
    altitude[i] = site.settlement.climate?.elevation_m ?? 0;
    port[i] = site.settlement.townFeatures?.port ? 1 : 0;
    cotiere[i] = site.settlement.climate?.coastal || port[i] ? 1 : 0;
    const population = Math.max(1, site.settlement.population);
    besoin[i] = population;
    capacite[i] = CAPACITE_PAR_HABITANT * population;
    regionOfSite.push(site.regionId ?? site.id);
  });

  const regionIds = [...new Set(regionOfSite)].sort();
  const regionIndice = new Map(regionIds.map((id, r) => [id, r]));
  const region = new Int32Array(n);
  const regionVilles: number[][] = regionIds.map(() => []);
  regionOfSite.forEach((id, i) => {
    const r = regionIndice.get(id) ?? 0;
    region[i] = r;
    regionVilles[r].push(i);
  });

  // Les liens de chaque ville, triés par indice de la voisine : [voisine, km, mer].
  const liens: Array<Array<[number, number, number]>> = siteIds.map(() => []);
  for (const link of world.links) {
    const a = indice.get(link.a);
    const b = indice.get(link.b);
    if (a === undefined || b === undefined || a === b) continue;
    const mer = link.kind === "sea" ? 1 : 0;
    liens[a].push([b, link.distanceKm, mer]);
    liens[b].push([a, link.distanceKm, mer]);
  }
  for (const list of liens) list.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const voisins = liens.map((l) => l.map((x) => x[0]));
  const voisinsKm = liens.map((l) => l.map((x) => x[1]));
  const voisinsMer = liens.map((l) => l.map((x) => x[2]));

  const volcans = [...(world.volcanoes ?? [])]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((v) => ({ id: v.id, name: v.name, villes: v.siteIds.flatMap((id) => (indice.has(id) ? [indice.get(id) ?? 0] : [])) }));

  const menaceVolcan = new Uint8Array(n);
  for (const v of volcans) for (const i of v.villes) menaceVolcan[i] = 1;

  return {
    siteIds,
    T,
    P,
    riviere,
    region,
    regionIds,
    regionVilles,
    regionSeule: regionIds.map((id) => !provinces.has(id)),
    volcans,
    voisins,
    voisinsKm,
    voisinsMer,
    altitude,
    cotiere,
    port,
    menaceVolcan,
    besoin,
    capacite,
  };
}
