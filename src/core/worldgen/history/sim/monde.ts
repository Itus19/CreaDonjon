import { denreesAlterees } from "../../../economie/alterees";
import { DROGUES_DU_BIOME } from "../../../economie/familles";
import { BESOIN, CRAN_KM, FACTEUR_MER, PORTEE_DES_DROGUES } from "../../../economie/production";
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

/** V3.2-189 — la capacité d'une ville hors carte, petite et fragile, selon son biome (300 à 2 000). */
export const CAPACITE_HORS_CARTE: Readonly<Record<Biome, number>> = {
  marine: 300,
  hot_desert: 300,
  cold_desert: 400,
  savanna: 1_200,
  grassland: 2_000,
  tropical_seasonal_forest: 1_500,
  temperate_deciduous_forest: 1_800,
  tropical_rainforest: 900,
  temperate_rainforest: 1_500,
  taiga: 700,
  tundra: 300,
  glacier: 300,
  wetland: 800,
};

export interface MondeSim {
  /** Identifiant de chaque ville, par indice (trié) : celles de la carte et les emplacements libres (V3.2-189). */
  siteIds: readonly string[];
  /** V3.2-189 — 1 : un emplacement libre, une ville que la carte ne connaît pas. */
  horsCarte: Uint8Array;
  /** V3.2-189 — le peuple de chaque ville (indice dans `peupleIds`), `peupleIds.length` pour aucun. */
  peuple: Int32Array;
  peupleIds: readonly string[];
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
  /**
   * V4-214 — les liens de terre, une fois chacun (`liens.a[l] < liens.b[l]`),
   * dans l'ordre des villes puis de leurs voisines : l'indice `l` est celui des
   * tableaux de la couche « routes ». `demi[l]` : la place du lien, vu de `a`
   * puis de `b`, dans les tableaux à plat des demi-liens (`debutLiens[i] + v`) ;
   * `duDemi` : l'inverse (−1 pour la mer). `route` : 1 si la carte donne le lien
   * pour une route ; `carte` : 1 si les deux bouts sont des villes de la carte.
   */
  liens: { a: Int32Array; b: Int32Array; demi: readonly [Int32Array, Int32Array]; route: Uint8Array; carte: Uint8Array };
  debutLiens: Int32Array;
  duDemi: Int32Array;
  /** V3.2-188 — altitude (m), côte, port, et menace d'un volcan (dans son rayon), par ville. */
  altitude: Float64Array;
  cotiere: Uint8Array;
  port: Uint8Array;
  menaceVolcan: Uint8Array;
  /** La population de la carte (0 pour un emplacement libre) : ce que la ville atteint au présent. */
  popCarte: Float64Array;
  /** Ce que la ville récolte une année ordinaire (bouches-années), et la population qu'elle peut nourrir. */
  capacite: Float64Array;
  /** V4-103 — 1 : la ville produit une denrée altérée par la magie. */
  alteree: Uint8Array;
  /** V4-217 — l'abondance des drogues, de 0 à 1 : celles de sa terre, et celles que les routes ouvertes lui apportent. */
  drogueLocale: Float64Array;
  drogueVenue: Float64Array;
  /** V3.2-190 — ce que sa terre produit (1 = ordinaire) : les biens de la carte ou la table par biome, plus la côte et le fleuve. */
  productivite: Float64Array;
}

/**
 * V3.2-190 — la productivité d'une terre sans biens connus (lignes
 * directrices) : forêt tempérée et prairie 1, marais et taïga 0,8, savane
 * 0,7, déserts et toundra 0,5 ; les forêts tropicales comme la forêt
 * tempérée, la mer et le glacier au plus bas.
 */
export const PRODUCTIVITE_DU_BIOME: Readonly<Record<Biome, number>> = {
  marine: 0.5,
  hot_desert: 0.5,
  cold_desert: 0.5,
  savanna: 0.7,
  grassland: 1,
  tropical_seasonal_forest: 1,
  temperate_deciduous_forest: 1,
  tropical_rainforest: 1,
  temperate_rainforest: 1,
  taiga: 0.8,
  tundra: 0.5,
  glacier: 0.3,
  wetland: 0.8,
};
/** La côte et le fleuve ajoutent chacun 0,1. */
const BONUS_COTE = 0.1;
const BONUS_FLEUVE = 0.1;
/** V4-103 — une denrée que personne d'autre n'a : la ville en vit moitié mieux. */
const BONUS_ALTEREE = 0.5;

/** Les identifiants des villes et des emplacements libres, triés : l'indice d'une ville est son rang (spec §12.2). */
export function siteIdsOf(world: AbstractWorld): string[] {
  return [...world.sites.map((s) => s.id), ...(world.freeSites ?? []).map((f) => f.id)].sort();
}

/**
 * V4-217 — ce que les routes apportent de drogues à chaque ville, le même
 * calcul que l'abondance du présent (`calculerAbondance`) sans les guerres : le
 * meilleur de ses voisines, moins ce que la route en laisse. Sans cesse
 * repris jusqu'à ce que rien ne bouge : une file, donc sans ordre à fixer.
 */
function repandreLaDrogue(locale: Float64Array, voisins: readonly (readonly number[])[], km: readonly (readonly number[])[], mer: readonly (readonly number[])[]): Float64Array {
  const venue = Float64Array.from(locale);
  const file = [...locale.keys()].filter((i) => locale[i] > 0);
  for (let q = 0; q < file.length; q++) {
    const i = file[q];
    for (let k = 0; k < voisins[i].length; k++) {
      const j = voisins[i][k];
      const arrive = venue[i] - (km[i][k] * (mer[i][k] === 1 ? FACTEUR_MER : 1)) / (CRAN_KM * PORTEE_DES_DROGUES * BESOIN);
      if (arrive > venue[j] + 1e-9) {
        venue[j] = arrive;
        file.push(j);
      }
    }
  }
  return venue;
}

export function indexerMonde(world: AbstractWorld): MondeSim {
  const siteIds = siteIdsOf(world);
  const n = siteIds.length;
  const indice = new Map(siteIds.map((id, i) => [id, i]));
  const byId = new Map(world.sites.map((s) => [s.id, s]));
  const provinces = new Set((world.regions ?? []).map((r) => r.id));

  const free = new Map((world.freeSites ?? []).map((f) => [f.id, f]));
  const peupleIds = world.cultures.map((c) => c.id).sort();
  const peupleIndice = new Map(peupleIds.map((id, k) => [id, k]));

  const T = new Float64Array(n);
  const P = new Float64Array(n);
  const riviere = new Uint8Array(n);
  const popCarte = new Float64Array(n);
  const capacite = new Float64Array(n);
  const altitude = new Float64Array(n);
  const cotiere = new Uint8Array(n);
  const port = new Uint8Array(n);
  const horsCarte = new Uint8Array(n);
  const peuple = new Int32Array(n);
  const productivite = new Float64Array(n);
  const alteree = new Uint8Array(n);
  const drogueLocale = new Float64Array(n);
  for (const a of denreesAlterees(world)) alteree[indice.get(a.siteId)!] = 1;
  const regionOfSite: string[] = [];
  siteIds.forEach((id, i) => {
    const site = byId.get(id);
    const libre = free.get(id);
    const biome = site?.settlement.biome ?? libre?.biome ?? "grassland";
    const climate = site?.settlement.climate ?? libre?.climate;
    const repli = CLIMAT_DU_BIOME[biome];
    T[i] = climate?.mean_temp_c ?? repli.T;
    P[i] = climate?.precipitation ?? repli.P;
    drogueLocale[i] = Math.max(0, DROGUES_DU_BIOME[biome] - BESOIN) / BESOIN;
    riviere[i] = (site?.river ?? libre?.river) ? 1 : 0;
    altitude[i] = climate?.elevation_m ?? 0;
    port[i] = site?.settlement.townFeatures?.port ? 1 : 0;
    cotiere[i] = climate?.coastal || port[i] ? 1 : 0;
    horsCarte[i] = site ? 0 : 1;
    // V3.2-196 : la population de la carte, même quand une absence a changé celle de la ville.
    const habitants = site ? (site.mapPopulation ?? site.settlement.population) : 0;
    popCarte[i] = habitants;
    capacite[i] = site ? CAPACITE_PAR_HABITANT * Math.max(1, habitants) : CAPACITE_HORS_CARTE[biome];
    const cultureId = site?.cultureId ?? libre?.cultureId ?? null;
    peuple[i] = cultureId === null ? peupleIds.length : (peupleIndice.get(cultureId) ?? peupleIds.length);
    regionOfSite.push(site?.regionId ?? libre?.regionId ?? id);
    productivite[i] = (site?.productivity ?? libre?.productivity ?? PRODUCTIVITE_DU_BIOME[biome]) + BONUS_COTE * cotiere[i] + BONUS_FLEUVE * riviere[i] + BONUS_ALTEREE * alteree[i];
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

  // Les liens de chaque ville, triés par indice de la voisine : [voisine, km, mer, route de la carte].
  const liens: Array<Array<[number, number, number, number]>> = siteIds.map(() => []);
  const tousLesLiens = [...world.links, ...(world.freeSites ?? []).map((f) => ({ a: f.id, b: f.link.siteId, distanceKm: f.link.distanceKm, kind: "trail" as const }))];
  for (const link of tousLesLiens) {
    const a = indice.get(link.a);
    const b = indice.get(link.b);
    if (a === undefined || b === undefined || a === b) continue;
    const mer = link.kind === "sea" ? 1 : 0;
    const route = link.kind === "road" ? 1 : 0;
    liens[a].push([b, link.distanceKm, mer, route]);
    liens[b].push([a, link.distanceKm, mer, route]);
  }
  for (const list of liens) list.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const voisins = liens.map((l) => l.map((x) => x[0]));
  const voisinsKm = liens.map((l) => l.map((x) => x[1]));
  const voisinsMer = liens.map((l) => l.map((x) => x[2]));

  const debutLiens = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) debutLiens[i + 1] = debutLiens[i] + liens[i].length;
  const { liensDeTerre, duDemi } = indexerLesLiens(liens, debutLiens, horsCarte);

  const volcans = [...(world.volcanoes ?? [])]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((v) => ({ id: v.id, name: v.name, villes: v.siteIds.flatMap((id) => (indice.has(id) ? [indice.get(id) ?? 0] : [])) }));

  const menaceVolcan = new Uint8Array(n);
  for (const v of volcans) for (const i of v.villes) menaceVolcan[i] = 1;

  return {
    siteIds,
    horsCarte,
    peuple,
    peupleIds,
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
    liens: liensDeTerre,
    debutLiens,
    duDemi,
    altitude,
    cotiere,
    port,
    menaceVolcan,
    popCarte,
    capacite,
    alteree,
    drogueLocale,
    drogueVenue: repandreLaDrogue(drogueLocale, voisins, voisinsKm, voisinsMer),
    productivite,
  };
}

/** V4-214 — chaque lien de terre une seule fois, et sa place dans les tableaux des deux bouts. */
function indexerLesLiens(
  liens: ReadonlyArray<ReadonlyArray<readonly [number, number, number, number]>>,
  debut: Int32Array,
  horsCarte: Uint8Array,
): { liensDeTerre: MondeSim["liens"]; duDemi: Int32Array } {
  const duDemi = new Int32Array(debut[liens.length]).fill(-1);
  const trouves: Array<{ a: number; b: number; da: number; db: number; route: number }> = [];
  liens.forEach((voisines, a) => {
    voisines.forEach(([b, km, mer, route], v) => {
      if (mer === 1 || b < a) return;
      const retour = liens[b].findIndex((x, w) => x[0] === a && x[1] === km && x[2] === 0 && duDemi[debut[b] + w] < 0);
      if (retour < 0) return;
      const l = trouves.push({ a, b, da: debut[a] + v, db: debut[b] + retour, route }) - 1;
      duDemi[debut[a] + v] = l;
      duDemi[debut[b] + retour] = l;
    });
  });
  return {
    duDemi,
    liensDeTerre: {
      a: Int32Array.from(trouves, (l) => l.a),
      b: Int32Array.from(trouves, (l) => l.b),
      demi: [Int32Array.from(trouves, (l) => l.da), Int32Array.from(trouves, (l) => l.db)],
      route: Uint8Array.from(trouves, (l) => l.route),
      carte: Uint8Array.from(trouves, (l) => (horsCarte[l.a] || horsCarte[l.b] ? 0 : 1)),
    },
  };
}
