import type { MomentDuJour } from "../../plume/conditions";
import type { SettlementZone } from "../../schemas/blocks/settlement";
import type { Season } from "../../weather/season";
import type { Precipitation, Sky, Wind } from "../../weather/weather";
import type { Biome } from "../../worldgen/biomes";
import type { GenreDeLieuConnu } from "../../worldgen/contree/lieux";
import type { GenreDeLieu } from "../../worldgen/history/lieuxAventure";
import type { OccupantPlaceType } from "../../worldgen/occupants";

/**
 * V5-56 — Le vocabulaire fermé des lieux, en anglais. Une clé par valeur des
 * listes du moteur : une valeur ajoutée sans ses mots ne compile pas. Module PUR.
 */
export type SorteDeLieu = OccupantPlaceType | GenreDeLieu | Exclude<GenreDeLieuConnu, "aventure"> | SettlementZone;

/** Vu du dehors, et vu du dedans ; `null` : on n'y entre pas. */
export const MOTS_DES_LIEUX: Record<SorteDeLieu, { dehors: string; dedans: string | null }> = {
  inn: { dehors: "old timber-framed inn with a hanging sign", dedans: "medieval tavern common room, rough wooden tables and benches, stone hearth, candles" },
  tavern: { dehors: "small tavern on a street corner", dedans: "smoky medieval tavern, long wooden tables, ale barrels, candles" },
  temple: { dehors: "stone temple with tall columns", dedans: "stone shrine with a carved altar, rows of burning candles, incense smoke" },
  market: { dehors: "market square with wooden stalls and awnings", dedans: "covered market hall, stalls of goods" },
  barracks: { dehors: "stone barracks with a training yard", dedans: "barracks room, bunk beds, weapon racks" },
  workshop: { dehors: "craft workshop with an open front", dedans: "craft workshop, workbench, hanging tools" },
  hermitage: { dehors: "lonely hermit hut", dedans: "bare hermit cell, straw bed, candle" },
  smoking_den: { dehors: "shabby house in a dark alley", dedans: "dim smoking den, low couches, haze of smoke" },
  gambling_house: { dehors: "gaudy gambling house with lanterns", dedans: "medieval gambling den, rough wooden tables, dice, candles" },
  brothel: { dehors: "townhouse with red lanterns", dedans: "parlor with red curtains, sofas, lanterns" },
  fighting_pit: { dehors: "sunken fighting pit ringed by wooden stands", dedans: "underground fighting pit, sand floor, benches" },
  embassy: { dehors: "stately mansion with banners", dedans: "grand reception hall, banners, polished floor" },
  bathhouse: { dehors: "domed stone bathhouse", dedans: "steamy bathhouse, tiled pool, arches" },
  burial_ground: { dehors: "old graveyard with leaning tombstones", dedans: "stone crypt, tombs, candles" },
  street: { dehors: "narrow cobbled street between old houses", dedans: null },
  ville_morte: { dehors: "ruins of an abandoned city, broken towers", dedans: "collapsed hall of a ruined city" },
  tombeau: { dehors: "entrance of an ancient stone tomb", dedans: "burial chamber, stone sarcophagus" },
  forteresse: { dehors: "ruined fortress on high ground", dedans: "vaulted hall of an old fortress" },
  lazaret: { dehors: "abandoned plague house behind a wall", dedans: "abandoned ward, rows of empty beds" },
  mine: { dehors: "mine entrance with timber supports", dedans: "mine tunnel, timber supports, cart rails" },
  village: { dehors: "small village of thatched houses", dedans: "humble village house, hearth, wooden table" },
  camp: { dehors: "camp of tents around a fire", dedans: "inside a large canvas tent, bedrolls" },
  antre: { dehors: "dark cave mouth among rocks, scattered bones", dedans: "cavern lair, scattered bones" },
  relais: { dehors: "roadside coaching station with stables", dedans: "roadside station room, benches, stove" },
  source: { dehors: "ancient standing stones with a faint glow", dedans: "cave with a glowing pool" },
  terre_perdue: { dehors: "blighted wasteland, dead trees", dedans: null },
  lieu: { dehors: "wild secluded place", dedans: "old stone room" },
  bourg: { dehors: "small walled town", dedans: "town house room, wooden furniture" },
  ville: { dehors: "walled medieval city with many roofs", dedans: "town house room, wooden furniture" },
  capitale: { dehors: "great capital city with towers and a castle", dedans: "grand city hall, tall windows" },
};

export const MOTS_DES_BIOMES: Record<Biome, string> = {
  marine: "sea coast",
  hot_desert: "sand dunes, hot desert",
  cold_desert: "cold rocky desert",
  savanna: "dry savanna, scattered trees",
  grassland: "wide green grassland",
  tropical_seasonal_forest: "dry tropical forest",
  temperate_deciduous_forest: "distant oak woods",
  tropical_rainforest: "dense jungle",
  temperate_rainforest: "mossy rainforest",
  taiga: "dark pine forest",
  tundra: "bare tundra, low shrubs",
  glacier: "glacier, ice fields",
  wetland: "marsh, reeds, still water",
};
export const MOTS_DES_SAISONS: Record<Season, string> = { winter: "in winter", spring: "in spring", summer: "in summer", autumn: "in autumn" };
export const MOTS_DU_CIEL: Record<Sky, string> = { clear: "clear sky", hazy: "hazy sky", cloudy: "cloudy sky", overcast: "overcast grey sky" };
export const MOTS_DES_PRECIPITATIONS: Record<Precipitation, string | null> = { none: null, drizzle: "light drizzle", rain: "rain", downpour: "heavy rain", thunderstorm: "thunderstorm, lightning", snow: "falling snow", sleet: "sleet", hail: "hail" };
export const MOTS_DU_VENT: Record<Wind, string | null> = { calm: null, breeze: null, wind: "windy", gale: "violent wind" };
export const MOTS_DU_MOMENT: Record<MomentDuJour, string> = { aube: "dawn light", matin: "morning light", midi: "bright midday light", apres_midi: "golden afternoon light", soir: "sunset light", nuit: "night, moonlight" };
/** Dedans, l'heure se lit à ce qui éclaire. */
export const MOTS_DU_MOMENT_DEDANS: Record<MomentDuJour, string> = { aube: "pale light from the windows", matin: "daylight from the windows", midi: "daylight from the windows", apres_midi: "warm light from the windows", soir: "candlelight", nuit: "candlelight, deep shadows" };
