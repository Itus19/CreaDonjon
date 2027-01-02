import { altitudeDeLaHauteur, pluieDAzgaar, temperatureDAzgaar } from "../climatDeLaCarte";
import { lieuDe, metiersDe, RESSOURCES, ressourcesDe, type Lieu, type Ressource } from "../milieu";
import { z } from "zod";
import { richesseDeLaTaille } from "../history/sim/economie";
import { BIOMES } from "../biomes";
import { FAMILLE_DES_BIENS_D_AZGAAR, type FamilleDeDenree } from "../../economie/familles";
import { dominantTerrain, terrainOfCell, type TravelTerrain } from "../../voyage/terrain";
import { deriveSeed } from "../seed";
import type { SettlementTownFeatures, SettlementWealth, SettlementZone } from "../../schemas/blocks/settlement";
import type { SettlementClimate } from "../../weather/climate";
import type { AbstractWorld, WorldFreeSite, WorldLink, WorldReligion, WorldSite, WorldState, WorldWarAnchor } from "../world";
import { composeFragmentName } from "../../generators/nameFragments";

/**
 * La lecture d'un export « Complet » d'Azgaar's Fantasy Map Generator (MIT)
 * vers un monde abstrait (specs/generation-du-monde.md §8, ticket G-7).
 *
 * Pur : le fichier arrive déjà lu, rien n'est écrit. Chaque partie importe sa
 * propre carte ; rien ici ne suppose une carte particulière. Seuls les champs
 * dont le monde abstrait a besoin sont validés, le reste du fichier (7 Mo pour
 * une carte moyenne) est ignoré.
 *
 * Lu et testé sur Azgaar 1.159.0 et 1.164.0 (V4-243 : noms de lieux, biens et unités y ont changé de forme). Une version plus ancienne que 1.100 n'a pas
 * le même format de routes : elle est refusée avec un message clair.
 */

const MIN_VERSION: readonly [number, number] = [1, 100];

const zAzgaarCell = z.object({
  biome: z.number().int().min(0),
  burg: z.number().int().min(0),
  /** V3.2-187 — la cellule de la grille (température, précipitations), l'altitude (20 = niveau de la mer), la distance à la côte (1 = côte), le fleuve, la province. */
  g: z.number().int().min(0).optional(),
  h: z.number().min(0).max(100).optional(),
  t: z.number().int().optional(),
  r: z.number().int().min(0).optional(),
  province: z.number().int().min(0).optional(),
  /** V3.2-189 — position, population (milliers, échelle d'Azgaar) et peuple de la cellule : pour les emplacements libres. */
  p: z.tuple([z.number(), z.number()]).optional(),
  pop: z.number().min(0).optional(),
  culture: z.number().int().min(0).optional(),
  /** V3.2-199 — la religion de la cellule. */
  religion: z.number().int().min(0).optional(),
  /** V4-40 — le bien dont la cellule porte un gisement (0 : aucun), et ses voisines ; une autre forme se lit comme absente, la carte reste lisible. */
  good: z.number().int().min(0).optional().catch(undefined),
  c: z.array(z.number().int().min(0)).optional().catch(undefined),
  /** V4-243 — son climat de Köppen (« Cfb »), depuis Azgaar 1.164 : les biens s'y produisent par climat. */
  koppen: z.string().nullish(),
});

/** V3.2-199 — une religion d'Azgaar ; la 0 (« sans religion ») est écartée. */
const zAzgaarReligion = z.object({
  i: z.number().int(),
  name: z.string(),
  type: z.string().nullish(),
  /** V4-384 — « Polytheism », et « Napsahaikaa, The Mother of the Word ». */
  form: z.string().nullish(),
  deity: z.string().nullish(),
  culture: z.number().int().nullish(),
  center: z.number().int().nullish(),
  removed: z.boolean().optional(),
});

const zAzgaarGridCell = z.object({ temp: z.number().optional(), prec: z.number().optional() });

const zAzgaarProvince = z.object({ i: z.number().int(), name: z.string(), removed: z.boolean().optional() });

const zAzgaarMarker = z.object({ i: z.number().int(), type: z.string(), name: z.string().optional(), x: z.number(), y: z.number() });

const zAzgaarBurg = z.object({
  i: z.number().int(),
  name: z.string(),
  cell: z.number().int().min(0),
  x: z.number(),
  y: z.number(),
  state: z.number().int().min(0),
  culture: z.number().int().min(0),
  capital: z.number().int().optional(),
  population: z.number().min(0),
  group: z.string().optional(),
  removed: z.boolean().optional(),
  /** Les traits du plan de ville (V3.2-130) : 1 ou 0 ; `port` est la cellule du port, 0 sans port. */
  citadel: z.number().optional(),
  walls: z.number().optional(),
  plaza: z.number().optional(),
  temple: z.number().optional(),
  shanty: z.number().optional(),
  port: z.number().optional(),
});

const zAzgaarState = z.object({
  i: z.number().int(),
  name: z.string(),
  capital: z.number().int().optional(),
  culture: z.number().int().optional(),
  removed: z.boolean().optional(),
});

const zAzgaarCulture = z.object({ i: z.number().int(), name: z.string(), removed: z.boolean().optional(), base: z.union([z.number().int().min(0), z.string()]).nullish(), origins: z.array(z.number().int().nullable()).nullish() });

/** V3.2-189 — une base de noms d'Azgaar : des noms de lieux réels, séparés par des virgules. */
const zAzgaarGood = z.object({ i: z.number().int().optional(), name: z.string().optional(), value: z.number().min(0).default(1), biomeOutput: z.record(z.string(), z.number().min(0)).optional(), koppenOutput: z.record(z.string(), z.number().min(0)).optional() });

const zAzgaarNameBase = z.object({
  name: z.string().optional().catch(undefined),
  /** Jusqu'à 1.163, un peuple nomme sa base par son rang ; depuis, par cet identifiant. */
  id: z.string().optional(),
  b: z.string().optional(),
  places: z.object({ names: z.array(z.string()).optional() }).optional(),
});

const zAzgaarRoute = z.object({
  group: z.string(),
  /** Chaque point : [x, y, cellule]. */
  points: z.array(z.tuple([z.number(), z.number(), z.number().int()]).rest(z.unknown())),
});

const zAzgaarEvent = z.object({
  i: z.number().int(),
  type: z.string(),
  name: z.string().optional(),
  start: z.union([z.string(), z.number()]).optional(),
  end: z.union([z.string(), z.number()]).optional(),
  attackers: z.array(z.number().int()).optional(),
  defenders: z.array(z.number().int()).optional(),
});

export const zAzgaarExport = z.object({
  info: z.object({
    version: z.string(),
    seed: z.union([z.string(), z.number()]),
    mapName: z.string().optional(),
    height: z.number().positive().optional(),
  }),
  /** V3.2-187 — latitude du bord nord et étendue nord-sud, en degrés. */
  mapCoordinates: z.object({ latN: z.number(), latT: z.number() }).optional(),
  grid: z.object({ cells: z.array(zAzgaarGridCell) }).optional(),
  nameBases: z.array(zAzgaarNameBase).optional(),
  settings: z.object({
    populationRate: z.number().positive(),
    distanceScale: z.number().positive(),
    /** L'unité de la carte : « km », ou « mi » pour un navigateur en anglais. */
    distanceUnit: z.string().optional(),
    heightExponent: z.union([z.number(), z.string()]).optional(),
    options: z
      .object({ map: z.object({ lore: z.object({ calendar: z.object({ year: z.number().int() }).optional() }).nullish() }).optional() })
      .optional(),
  }),
  pack: z.object({
    cells: z.array(zAzgaarCell).min(1),
    cultures: z.array(zAzgaarCulture),
    /** Azgaar met un `0` à la place de la ville 0. */
    burgs: z.array(z.union([z.literal(0), zAzgaarBurg])),
    states: z.array(zAzgaarState),
    routes: z.array(zAzgaarRoute).default([]),
    events: z.array(zAzgaarEvent).default([]),
    provinces: z.array(z.union([z.literal(0), zAzgaarProvince])).optional(),
    markers: z.array(zAzgaarMarker).optional(),
    /** V3.2-190 — les biens ; seuls leur valeur et leur rendement par biome (indice d'Azgaar) entrent dans le monde. */
    goods: z.array(zAzgaarGood).optional(),
    religions: z.array(zAzgaarReligion).optional(),
  }),
});
export type AzgaarExport = z.infer<typeof zAzgaarExport>;

/** Les unités de distance d'Azgaar, en kilomètres. Une unité inventée à la main compte comme un kilomètre. */
const KM_PAR_UNITE: Record<string, number> = { km: 1, mi: 1.609344, lg: 4.828032, vr: 1.0668, nmi: 1.852, nlg: 5.556 };

/** V4-243 — combien de kilomètres fait une unité de dessin de la carte. */
export const kmParUniteDeCarte = (settings: { distanceScale: number; distanceUnit?: string | undefined }): number => settings.distanceScale * (KM_PAR_UNITE[settings.distanceUnit ?? "km"] ?? 1);

/**
 * V4-243 — ce que chaque bien rend dans chaque biome (indice d'Azgaar). Depuis
 * 1.164, un bien se produit par climat de Köppen : le rendement d'un biome est
 * alors la moyenne de ses cellules.
 */
function rendementsParBiome(map: AzgaarExport): { name?: string | undefined; value: number; output: Record<string, number> }[] {
  const climats = new Map<number, Map<string, number>>();
  for (const c of map.pack.cells) {
    if (!c.koppen) continue;
    const duBiome = climats.get(c.biome) ?? new Map<string, number>();
    climats.set(c.biome, duBiome.set(c.koppen, (duBiome.get(c.koppen) ?? 0) + 1));
  }
  const parClimat = (koppen: Record<string, number>) =>
    Object.fromEntries(
      [...climats].map(([biome, cellules]) => {
        const total = [...cellules.values()].reduce((a, b) => a + b, 0);
        return [String(biome), [...cellules].reduce((s, [k, n]) => s + n * (koppen[k] ?? 0), 0) / total];
      })
    );
  return (map.pack.goods ?? []).flatMap((g) => {
    const output = g.biomeOutput ?? (g.koppenOutput && climats.size > 0 ? parClimat(g.koppenOutput) : undefined);
    return output ? [{ name: g.name, value: g.value, output }] : [];
  });
}

const RELIGION_KIND: Record<string, WorldReligion["kind"]> = { Folk: "folk", Organized: "organized", Cult: "cult", Heresy: "heresy" };

const LINK_KIND: Record<string, WorldLink["kind"]> = { roads: "road", trails: "trail", searoutes: "sea" };

function checkVersion(version: string): void {
  const [major, minor] = version.split(".").map(Number);
  const tooOld = !Number.isInteger(major) || !Number.isInteger(minor) || major < MIN_VERSION[0] || (major === MIN_VERSION[0] && minor < MIN_VERSION[1]);
  if (tooOld) throw new Error(`Cette carte vient d'Azgaar ${version} ; seules les versions ${MIN_VERSION.join(".")} et suivantes sont lues.`);
}

export function worldSeed(raw: string | number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 0xffffffff ? n : deriveSeed(0, String(raw));
}

/**
 * Le rang d'une ville : capitale si Azgaar le dit, sinon d'après son groupe
 * (city et town sont des villes, village et fort des bourgs), sinon d'après
 * sa population.
 */
export function zoneOf(capital: boolean, group: string | undefined, population: number): SettlementZone {
  if (capital) return "capitale";
  if (group === "city" || group === "town") return "ville";
  if (group === "village" || group === "fort") return "bourg";
  return population >= 2_000 ? "ville" : "bourg";
}

/**
 * La richesse, faute de mieux d'après la population : le repli d'un monde
 * sans histoire ; la simulation (V3.2-190) la remplace par celle qu'elle a vécue.
 */
function wealthOf(population: number): SettlementWealth {
  return richesseDeLaTaille(population);
}

/**
 * V3.2-190 — la productivité de la terre, par biome d'Azgaar : la somme des
 * rendements de ses biens (valeur × rendement), rapportée à celle de la terre
 * médiane des villes, bornée à [0,3 ; 2]. `undefined` sans biens.
 */
export function productivitesOf(map: AzgaarExport, burgBiomes: readonly number[]): ((biome: number) => number) | undefined {
  const goods = rendementsParBiome(map);
  if (goods.length === 0 || burgBiomes.length === 0) return undefined;
  const brut = (biome: number) => goods.reduce((sum, g) => sum + g.value * (g.output[String(biome)] ?? 0), 0);
  const tries = burgBiomes.map(brut).sort((a, b) => a - b);
  const mediane = tries[Math.floor(tries.length / 2)];
  if (!(mediane > 0)) return undefined;
  return (biome) => Math.round(100 * Math.min(2, Math.max(0.3, brut(biome) / mediane))) / 100;
}

/**
 * V4-84 — ce que chaque biome produit de chaque famille de denrées, d'après
 * les biens de la carte (`docs/economie/denrees.md` §7) : la somme des
 * rendements (valeur × rendement) des biens de la famille, rapportée au biome
 * qui en produit le plus, sur 0 à 4. Seuls les biomes et les familles que la
 * carte nomme y sont ; un bien inconnu de la table est ignoré. `undefined`
 * sans biens.
 */
export function biensParBiomeOf(map: AzgaarExport): AbstractWorld["goodsByBiome"] {
  const brut = new Map<FamilleDeDenree, Map<number, number>>();
  for (const g of rendementsParBiome(map)) {
    const famille = g.name === undefined ? undefined : FAMILLE_DES_BIENS_D_AZGAAR[g.name];
    if (famille === undefined) continue;
    const parBiome = brut.get(famille) ?? new Map<number, number>();
    for (const [cle, rendement] of Object.entries(g.output)) {
      const b = Number(cle);
      if (!Number.isInteger(b) || BIOMES[b] === undefined) continue;
      parBiome.set(b, (parBiome.get(b) ?? 0) + g.value * rendement);
    }
    brut.set(famille, parBiome);
  }
  const out: NonNullable<AbstractWorld["goodsByBiome"]> = {};
  for (const [famille, parBiome] of brut) {
    const max = Math.max(0, ...parBiome.values());
    if (!(max > 0)) continue;
    for (const [b, v] of parBiome) {
      const biome = BIOMES[b];
      const niveau = Math.round((4 * v) / max);
      if (niveau > 0) out[biome] = { ...out[biome], [famille]: niveau };
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** V4-40 — la ressource que révèle un gisement d'Azgaar (le bien de la cellule) ; les autres biens n'en sont pas. */
const RESSOURCE_DU_GISEMENT: Readonly<Record<string, Ressource>> = {
  Iron: "metal",
  Copper: "metal",
  Tin: "metal",
  Coal: "metal",
  Salt: "salt",
  Wood: "timber",
  Mahogany: "timber",
  Stone: "stone",
  Marble: "stone",
  Silver: "precious",
  Gold: "precious",
  Gemstones: "precious",
  Amber: "precious",
  Pearls: "precious",
};

/**
 * V4-40 — les ressources du lieu d'une ville : les gisements de la carte à
 * deux cellules à la ronde, et un tirage à graine fixe pour les ressources
 * dont la carte ne place aucun gisement. Le bois et la pierre se tirent
 * toujours en plus : la carte n'en marque que les plus beaux gisements.
 */
export function lecteurDeRessources(map: AzgaarExport, seed: number): (id: string, cell: number, lieu: Lieu) => Ressource[] {
  const { cells, goods } = map.pack;
  const parBien = new Map((goods ?? []).flatMap((g) => (g.i !== undefined && g.name !== undefined && RESSOURCE_DU_GISEMENT[g.name] ? [[g.i, RESSOURCE_DU_GISEMENT[g.name]] as const] : [])));
  const de = (c: number): Ressource | undefined => parBien.get(cells[c]?.good ?? 0);
  const placees = new Set(cells.flatMap((_, c) => de(c) ?? []));
  const muettes = RESSOURCES.filter((r) => r === "timber" || r === "stone" || !placees.has(r));
  return (id, cell, lieu) => {
    const autour = new Set([cell, ...(cells[cell]?.c ?? [])]);
    for (const c of [...autour]) for (const d of cells[c]?.c ?? []) autour.add(d);
    return ressourcesDe(seed, id, lieu, [...autour].flatMap((c) => de(c) ?? []), muettes);
  };
}

/** Les traits de la ville que donne Azgaar ; `undefined` si l'export n'en a aucun (ancienne version). */
function townFeaturesOf(b: z.infer<typeof zAzgaarBurg>): SettlementTownFeatures | undefined {
  const flag = (v: number | undefined): boolean | undefined => (v === undefined ? undefined : v > 0);
  const features: SettlementTownFeatures = {
    walls: flag(b.walls),
    citadel: flag(b.citadel),
    plaza: flag(b.plaza),
    temple: flag(b.temple),
    shanty: flag(b.shanty),
    port: flag(b.port),
  };
  const known = Object.fromEntries(Object.entries(features).filter(([, v]) => v !== undefined));
  return Object.keys(known).length === 0 ? undefined : known;
}

/** Un volcan menace les villes à moins de tant de kilomètres. */
export const VOLCANO_REACH_KM = 150;

/** L'exposant des hauteurs d'une carte, écrit en nombre ou en texte selon la version ; 2 à défaut, comme chez Azgaar. */
export function exposantDeHauteur(brut: unknown): number {
  const n = Number(brut ?? 2);
  return Number.isFinite(n) && n > 0 ? n : 2;
}

/**
 * V3.2-187 — le climat de la cellule d'une ville, tel que la carte le donne
 * (specs/meteo.md §3, ME-7) : faits de la carte, rien de calculé ensuite.
 * `undefined` quand la carte n'a pas de grille (export ancien ou réduit).
 */
export function climateOf(map: AzgaarExport, b: { cell: number; y: number }): SettlementClimate | undefined {
  const cell = map.pack.cells[b.cell];
  const grid = cell?.g === undefined ? undefined : map.grid?.cells[cell.g];
  if (!cell || !grid) return undefined;
  const climate: SettlementClimate = {};
  if (grid.temp !== undefined) climate.mean_temp_c = temperatureDAzgaar(grid.temp);
  if (grid.prec !== undefined) climate.precipitation = pluieDAzgaar(grid.prec);
  const coords = map.mapCoordinates;
  if (coords && map.info.height) climate.latitude = Math.round((coords.latN - (b.y / map.info.height) * coords.latT) * 10) / 10;
  if (cell.h !== undefined) {
    climate.elevation_m = altitudeDeLaHauteur(cell.h, exposantDeHauteur(map.settings.heightExponent));
  }
  if (cell.t !== undefined) climate.coastal = cell.t === 1;
  return Object.keys(climate).length === 0 ? undefined : climate;
}

/** V3.2-189 — un emplacement libre par trois villes, à 40 km au moins de toute ville et de tout autre emplacement. */
const FREE_SITE_SHARE = 3;
const FREE_SITE_SPACING_KM = 40;

/**
 * V3.2-189 — les emplacements libres : les cellules habitables sans ville, les
 * plus peuplées d'abord, loin les unes des autres ; chacune reliée à la ville
 * la plus proche et nommée d'après la base de noms du peuple de sa cellule
 * (tirage à graine fixe), à défaut par l'assemblage de deux noms de la carte.
 */
function freeSitesOf(
  map: AzgaarExport,
  burgs: readonly z.infer<typeof zAzgaarBurg>[],
  seed: number,
  cultureId: (i: number | undefined) => string | null,
  provinceIds: ReadonlyMap<number, string>,
): WorldFreeSite[] {
  const { pack, settings } = map;
  const target = Math.floor(burgs.length / FREE_SITE_SHARE);
  if (target === 0 || burgs.length === 0) return [];
  const candidates = pack.cells
    .map((cell, index) => ({ cell, index }))
    .filter(({ cell }) => cell.p !== undefined && (cell.h ?? 0) >= 20 && cell.burg === 0 && (cell.pop ?? 0) > 0 && BIOMES[cell.biome] !== "marine" && BIOMES[cell.biome] !== "glacier")
    .sort((a, b) => (b.cell.pop ?? 0) - (a.cell.pop ?? 0) || a.index - b.index);
  const spacing = FREE_SITE_SPACING_KM / kmParUniteDeCarte(settings);
  const taken: Array<[number, number]> = burgs.map((b) => [b.x, b.y]);
  const used = new Set(burgs.map((b) => b.name));
  const out: WorldFreeSite[] = [];
  for (const { cell, index } of candidates) {
    if (out.length >= target) break;
    const [x, y] = cell.p ?? [0, 0];
    if (taken.some(([tx, ty]) => Math.hypot(tx - x, ty - y) < spacing)) continue;
    taken.push([x, y]);
    let nearest = burgs[0];
    let best = Infinity;
    for (const b of burgs) {
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < best) [best, nearest] = [d, b];
    }
    const name = freeSiteName(map, cell.culture, index, seed, used, burgs);
    used.add(name);
    const climate = climateOf(map, { cell: index, y });
    const regionId = cell.province ? provinceIds.get(cell.province) : undefined;
    out.push({
      id: `h-${index}`,
      name,
      cultureId: cultureId(cell.culture),
      biome: BIOMES[cell.biome] ?? "grassland",
      ...(regionId ? { regionId } : {}),
      ...(cell.r !== undefined ? { river: cell.r > 0 } : {}),
      ...(climate ? { climate } : {}),
      link: { siteId: `b-${nearest.i}`, distanceKm: Math.max(1, Math.round(best * kmParUniteDeCarte(settings))) },
    });
  }
  return out;
}

/** La base de noms d'un peuple : par son rang jusqu'à Azgaar 1.163, par son identifiant depuis (V4-243). */
export function baseDeNoms(map: AzgaarExport, base: number | string | null | undefined): z.infer<typeof zAzgaarNameBase> | undefined {
  return typeof base === "number" ? map.nameBases?.[base] : map.nameBases?.find((n) => n.id !== undefined && n.id === base);
}

function freeSiteName(map: AzgaarExport, culture: number | undefined, cellIndex: number, seed: number, used: ReadonlySet<string>, burgs: readonly z.infer<typeof zAzgaarBurg>[]): string {
  const base = map.pack.cultures.find((c) => c.i === culture)?.base;
  const noms = baseDeNoms(map, base);
  const names = (noms?.places?.names ?? (noms?.b ?? "").split(",")).map((n) => n.trim()).filter((n) => n.length > 1 && n.length <= 120);
  const pick = deriveSeed(seed, "free-site-name", cellIndex);
  for (let k = 0; k < names.length; k++) {
    const name = names[(pick + k) % names.length];
    if (!used.has(name)) return name;
  }
  // À défaut : le début d'un nom de la carte et la fin d'un autre.
  const a = burgs[pick % burgs.length].name;
  const b = burgs[deriveSeed(pick, "fin") % burgs.length].name;
  const assembled = composeFragmentName(a.slice(0, Math.max(2, Math.ceil(a.length / 2))), null, b.slice(Math.floor(b.length / 2)).toLowerCase());
  return used.has(assembled) ? `${assembled} ${cellIndex}` : assembled;
}

function yearOf(raw: string | number | undefined): number | null {
  if (raw === undefined || raw === "") return null;
  const n = Number(raw);
  return Number.isInteger(n) ? n : null;
}

export function azgaarToAbstractWorld(map: AzgaarExport): AbstractWorld {
  checkVersion(map.info.version);
  const seed = worldSeed(map.info.seed);
  const { pack, settings } = map;

  const cultures = pack.cultures.filter((c) => c.i !== 0 && !c.removed).map((c) => {
    // V4-37 : le peuple dont il est issu, s'il est encore sur la carte (0 : les terres sauvages, personne).
    const parent = c.origins?.find((o) => typeof o === "number" && o > 0 && o !== c.i && pack.cultures.some((q) => q.i === o && !q.removed));
    return { id: `c-${c.i}`, name: c.name, ...(typeof parent === "number" ? { parentId: `c-${parent}` } : {}) };
  });
  const cultureIds = new Set(cultures.map((c) => c.id));
  const cultureId = (i: number | undefined) => (i !== undefined && cultureIds.has(`c-${i}`) ? `c-${i}` : null);

  const liveStates = pack.states.filter((s) => s.i !== 0 && !s.removed);
  const stateIds = new Set(liveStates.map((s) => `s-${s.i}`));
  const stateId = (i: number) => (stateIds.has(`s-${i}`) ? `s-${i}` : null);

  const provinces = (pack.provinces ?? []).filter((p): p is z.infer<typeof zAzgaarProvince> => p !== 0 && p.i !== 0 && !p.removed);
  const provinceIds = new Map(provinces.map((p) => [p.i, `p-${p.i}`]));

  const burgs = pack.burgs.filter((b): b is z.infer<typeof zAzgaarBurg> => b !== 0 && b.i !== 0 && !b.removed);
  // V3.2-199 — les religions de la carte, et celle de chaque ville (la religion de sa cellule).
  const religions = (pack.religions ?? [])
    .filter((r) => r.i !== 0 && !r.removed)
    .map((r) => ({
      id: `r-${r.i}`,
      name: r.name.trim() || `Religion ${r.i}`,
      kind: RELIGION_KIND[r.type ?? ""] ?? "folk",
      cultureId: cultureId(r.culture ?? undefined),
      centerSiteId: r.center != null && pack.cells[r.center]?.burg ? `b-${pack.cells[r.center]!.burg}` : null,
      ...(r.form?.trim() ? { form: r.form.trim().slice(0, 60) } : {}),
      ...(r.deity?.trim() ? { deity: r.deity.trim().slice(0, 200) } : {}),
    }));
  const religionIds = new Set(religions.map((r) => r.id));
  const religionDe = (i: number | undefined) => (i !== undefined && religionIds.has(`r-${i}`) ? `r-${i}` : undefined);
  const productivite = productivitesOf(map, burgs.map((b) => pack.cells[b.cell]?.biome ?? -1));
  const ressources = lecteurDeRessources(map, seed);
  const sites: WorldSite[] = burgs.map((b) => {
    const population = Math.round(b.population * settings.populationRate);
    const biome = BIOMES[pack.cells[b.cell]?.biome ?? -1] ?? "grassland";
    const townFeatures = townFeaturesOf(b);
    const climate = climateOf(map, b);
    const cell = pack.cells[b.cell];
    const regionId = cell?.province ? provinceIds.get(cell.province) : undefined;
    // V4-40 : ce que donne la terre du lieu, et les métiers qui en vivent.
    const lieu = lieuDe({ biome, climate, river: (cell?.r ?? 0) > 0, port: townFeatures?.port });
    const resources = ressources(`b-${b.i}`, b.cell, lieu);
    return {
      id: `b-${b.i}`,
      name: b.name,
      stateId: stateId(b.state),
      cultureId: cultureId(b.culture),
      notable: b.capital === 1 || b.group === "city",
      ...(regionId ? { regionId } : {}),
      ...(religionDe(cell?.religion) ? { religionId: religionDe(cell?.religion)! } : {}),
      ...(cell?.r !== undefined ? { river: cell.r > 0 } : {}),
      ...(productivite && cell ? { productivity: productivite(cell.biome) } : {}),
      settlement: {
        __v: 1,
        seed: deriveSeed(seed, "burg", b.i),
        population,
        zone: zoneOf(b.capital === 1, b.group, population),
        wealth: wealthOf(population),
        biome,
        ...(townFeatures ? { townFeatures } : {}),
        ...(climate ? { climate } : {}),
        resources,
        peoples: [],
        trades: metiersDe(lieu, resources, population, townFeatures?.port === true),
      },
    };
  });
  const siteIds = new Set(sites.map((s) => s.id));
  const burgById = new Map(burgs.map((b) => [b.i, b]));

  const states: WorldState[] = liveStates
    .filter((s) => s.capital !== undefined && burgById.get(s.capital)?.state === s.i)
    .map((s) => ({ id: `s-${s.i}`, name: s.name, cultureId: cultureId(s.culture), capitalSiteId: `b-${s.capital}` }));
  const keptStates = new Set(states.map((s) => s.id));
  for (const site of sites) if (site.stateId !== null && !keptStates.has(site.stateId)) site.stateId = null;

  // Les routes : deux villes qui se suivent sur un tracé sont reliées ; la distance suit le tracé.
  // V3.2-224 : les liens du voyage gardent chaque genre à part, avec le terrain dominant des cellules traversées.
  const links = new Map<string, WorldLink>();
  const travelLinks = new Map<string, WorldLink>();
  for (const route of pack.routes) {
    const kind = LINK_KIND[route.group];
    if (!kind) continue;
    let previous: string | null = null;
    let travelled = 0;
    let terrains: TravelTerrain[] = [];
    route.points.forEach((point, index) => {
      if (index > 0) {
        const before = route.points[index - 1];
        travelled += Math.hypot(point[0] - before[0], point[1] - before[1]);
      }
      const cell = pack.cells[point[2]];
      if (cell && kind !== "sea") terrains.push(terrainOfCell(BIOMES[cell.biome] ?? "grassland", cell.h));
      const burg = cell?.burg ?? 0;
      const here = burg !== 0 && siteIds.has(`b-${burg}`) ? `b-${burg}` : null;
      if (here === null) return;
      if (previous !== null && previous !== here) {
        const [a, b] = previous < here ? [previous, here] : [here, previous];
        const distanceKm = Math.round(travelled * kmParUniteDeCarte(settings) * 10) / 10;
        const key = `${a}|${b}`;
        const known = links.get(key);
        if (distanceKm > 0 && (!known || distanceKm < known.distanceKm)) links.set(key, { a, b, distanceKm, kind });
        const terrain = dominantTerrain(terrains);
        const travelKey = `${key}|${kind}`;
        const knownTravel = travelLinks.get(travelKey);
        if (distanceKm > 0 && (!knownTravel || distanceKm < knownTravel.distanceKm)) travelLinks.set(travelKey, { a, b, distanceKm, kind, ...(terrain ? { terrain } : {}) });
      }
      previous = here;
      travelled = 0;
      terrains = cell && kind !== "sea" ? [terrainOfCell(BIOMES[cell.biome] ?? "grassland", cell.h)] : [];
    });
  }

  const presentYear = settings.options?.map?.lore?.calendar?.year ?? Math.max(0, ...pack.events.map((e) => yearOf(e.start) ?? 0));

  const anchors: WorldWarAnchor[] = pack.events.flatMap((e) => {
    if (e.type !== "war") return [];
    const startYear = yearOf(e.start);
    const attackers = (e.attackers ?? []).map((i) => `s-${i}`).filter((id) => keptStates.has(id));
    const defenders = (e.defenders ?? []).map((i) => `s-${i}`).filter((id) => keptStates.has(id));
    if (startYear === null || startYear > presentYear || attackers.length === 0 || defenders.length === 0) return [];
    return [{ type: "war" as const, id: `e-${e.i}`, name: e.name ?? "Guerre", startYear, endYear: yearOf(e.end), attackers, defenders }];
  });

  const freeSites = freeSitesOf(map, burgs, seed, cultureId, provinceIds).map((f) => {
    const cell = pack.cells[Number(f.id.slice(2))];
    const religionId = religionDe(cell?.religion);
    const lieu = lieuDe({ biome: f.biome, climate: f.climate, river: f.river });
    return { ...f, resources: ressources(f.id, Number(f.id.slice(2)), lieu), ...(productivite && cell ? { productivity: productivite(cell.biome) } : {}), ...(religionId ? { religionId } : {}) };
  });
  const regionsUsed = new Set([...sites, ...freeSites].flatMap((s) => (s.regionId ? [s.regionId] : [])));
  const regions = provinces.filter((p) => regionsUsed.has(`p-${p.i}`)).map((p) => ({ id: `p-${p.i}`, name: p.name }));
  const volcanoes = (pack.markers ?? [])
    .filter((m) => m.type === "volcanoes")
    .map((m) => ({
      id: `m-${m.i}`,
      name: m.name?.trim() || "Volcan",
      // La plus proche d'abord : V3.2-188 ruine les premières, et la limite de 200 garde les plus menacées.
      siteIds: burgs
        .map((b) => ({ id: `b-${b.i}`, km: Math.hypot(b.x - m.x, b.y - m.y) * kmParUniteDeCarte(settings) }))
        .filter((b) => b.km <= VOLCANO_REACH_KM)
        .sort((a, b) => a.km - b.km || a.id.localeCompare(b.id))
        .slice(0, 200)
        .map((b) => b.id),
    }));

  const goodsByBiome = biensParBiomeOf(map);
  return {
    __v: 1,
    seed,
    ...(pack.provinces ? { regions } : {}),
    ...(pack.markers ? { volcanoes } : {}),
    ...(freeSites.length > 0 ? { freeSites } : {}),
    ...(religions.length > 0 ? { religions } : {}),
    ...(goodsByBiome ? { goodsByBiome } : {}),
    presentYear,
    cultures,
    states,
    sites,
    links: [...links.values()].sort((x, y) => x.a.localeCompare(y.a) || x.b.localeCompare(y.b)),
    travelLinks: [...travelLinks.values()].sort((x, y) => x.a.localeCompare(y.a) || x.b.localeCompare(y.b) || x.kind.localeCompare(y.kind)),
    anchors,
  };
}
