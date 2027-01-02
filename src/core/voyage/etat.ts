import { z } from "zod";
// Les genres de `WORLD_LINK_KINDS` (worldgen/world.ts), recopiés pour ne pas tirer le monde dans la scène.
const WORLD_LINK_KINDS = ["road", "trail", "sea"] as const;
import { CRANS_DU_TRAFIC } from "../worldgen/history/sim/crans";
import { GENRES_DE_BANDE } from "../worldgen/bandes";
import { GENRES_DE_PASSAGE } from "../worldgen/passages";
import { zSettlementClimate } from "../weather/climate";
import { BIOMES } from "../worldgen/biomes";
import { PACES, TRAVEL_TERRAINS } from "./terrain";

/**
 * V3.2-225 (ADR 0139) — Le voyage en cours, tel que la scène le garde
 * (`scene.voyage`, JSON de `scene_states`, aucune migration). À part du pas
 * de route (`route.ts`) pour que `rules/scene.ts` l'importe sans boucle.
 */

const zGameTimeLocal = z.object({ day: z.number().int().nonnegative(), hour: z.number().int().min(0).max(23), minute: z.number().int().min(0).max(59) });

/**
 * V4-215 — des gens passent sur ce tronçon : quelles semaines de l'année
 * (`null` : tant que le fléau dure), pour quelle ville, d'où ils viennent et
 * jusqu'où, avec le trafic de la route ces semaines-là.
 */
export const zPassageDuTroncon = z.object({
  genre: z.enum(GENRES_DE_PASSAGE),
  semaines: z.array(z.number().int().min(0).max(51)).max(4).nullable(),
  villeId: z.string().min(1).max(200),
  ville: z.string().min(1).max(120),
  vers: z.string().min(1).max(120),
  cran: z.enum(CRANS_DU_TRAFIC),
  foi: z.string().min(1).max(160).optional(),
  fleau: z.enum(["famine", "guerre", "epidemie"]).optional(),
  origines: z.array(z.object({ nom: z.string().min(1).max(120), foi: z.string().min(1).max(160).nullable(), peuples: z.array(z.object({ nom: z.string().min(1).max(160), part: z.number().positive() })).max(3) })).max(3),
});
export type PassageDuTroncon = z.infer<typeof zPassageDuTroncon>;

/** V4-216 — la bande qui tient ce tronçon, relue de l'histoire au départ : son chef et ses successeurs, son repaire, sa graine. */
export const zBandeDuTroncon = z.object({
  id: z.string().min(1).max(200),
  genre: z.enum(GENRES_DE_BANDE),
  graine: z.number().int(),
  effectif: z.number().int().min(0),
  chefs: z.array(z.string().min(1).max(120)).min(1).max(3),
  repaire: z.string().min(1).max(300),
  ville: z.string().min(1).max(200),
});
export type BandeDuTroncon = z.infer<typeof zBandeDuTroncon>;

/**
 * V5-18 — un col, un gué ou un pont du chemin : son identité vient de sa place.
 * `siteId` : celle des deux villes dont il est le plus proche. `fort` : l'État
 * de cette ville y tient une garde, face au pays d'à côté.
 */
export const GENRES_D_OUVRAGE = ["col", "gue", "pont"] as const;
export const zOuvrage = z.object({ id: z.string().min(1).max(64), genre: z.enum(GENRES_D_OUVRAGE), km: z.number().nonnegative(), siteId: z.string().min(1).max(64), fort: z.literal(true).optional() });
export type Ouvrage = z.infer<typeof zOuvrage>;

export const zTronconDeVoyage = z.object({
  from: z.string().min(1).max(64),
  to: z.string().min(1).max(64),
  toName: z.string().min(1).max(120),
  kind: z.enum(WORLD_LINK_KINDS),
  km: z.number().positive(),
  terrain: z.enum(TRAVEL_TERRAINS).nullable(),
  rythme: z.enum(PACES).nullable(),
  /** Vitesse tenue, en km/h (monture comprise) : figée au départ. */
  kmh: z.number().positive(),
  /**
   * V3.2-228 — le ciel des deux bouts (biome, climat importé, graine de la
   * ville) : la météo de la route est celle de la ville la plus proche.
   */
  ciel: z
    .object({
      from: z.object({ biome: z.string().min(1).max(64), climate: z.record(z.string(), z.unknown()).optional(), seed: z.number().int() }),
      to: z.object({ biome: z.string().min(1).max(64), climate: z.record(z.string(), z.unknown()).optional(), seed: z.number().int() }),
    })
    .optional(),
  /**
   * V5-9 — les pays traversés, lus de la carte au départ et figés pour le
   * trajet : à partir de `km`, le biome et le climat de l'endroit. Absent : une
   * carte sans climat par cellule, où le ciel reste celui de la ville proche.
   */
  etapes: z.array(z.object({ km: z.number().nonnegative(), biome: z.enum(BIOMES), climate: zSettlementClimate })).min(1).max(12).optional(),
  /** V5-15 — où un sentier passe une rivière à gué, en km ; une route a son pont. Figé au départ, comme les étapes. */
  gues: z.array(z.number().nonnegative()).max(8).optional(),
  /** V5-18 — les cols, les gués et les ponts du chemin, en km. Figés au départ, comme les étapes. */
  ouvrages: z.array(zOuvrage).max(9).optional(),
  /** La page de la route, une fois née (V3.2-225). */
  roadEntityId: z.string().min(1).optional(),
  /**
   * V4-214 — le passage et la garde de la route, relus de l'histoire au
   * départ et figés pour le trajet, comme le régime. Absent : un monde sans
   * histoire gardée, où le genre du lien et le régime suffisent.
   */
  trafic: z.object({ cran: z.enum(CRANS_DU_TRAFIC), garde: z.number().min(0).max(1) }).optional(),
  /** V4-215 — les gens qui passent là dans l'année, relus de l'histoire avec le trafic. */
  passages: z.array(zPassageDuTroncon).max(12).optional(),
  /** V4-216 — `null` : aucune bande ne tient cette route ; absent : l'histoire n'en sait rien. */
  bande: zBandeDuTroncon.nullable().optional(),
});
export type TronconDeVoyage = z.infer<typeof zTronconDeVoyage>;

/** V4-240 — une menace qui rôde sur un trajet : son bloc, son étape, les lieux de la carte qu'elle touche. */
export const zMenaceSurLeTrajet = z.object({ blockId: z.string().min(1).max(64), stage: z.number().int().min(0).max(3), siteIds: z.array(z.string().min(1).max(200)).max(4) });
export type MenaceSurLeTrajet = z.infer<typeof zMenaceSurLeTrajet>;

/** V4-315 — le temps qu'il a fait un jour de route, en gros ; du plus discret au plus marquant. */
export const TEMPS_DU_VOYAGE = ["beau", "gris", "pluie", "neige"] as const;
export type TempsDuVoyage = (typeof TEMPS_DU_VOYAGE)[number];
/** V4-315 — un jour de route au carnet : ce que l'arrivée en racontera. `terrain` : `null` en mer. `marque` : l'imprévu du jour (`TypeImprevu.key`). */
export const zJourneeDeRoute = z.object({
  jour: z.number().int().nonnegative(),
  minutes: z.number().int().nonnegative(),
  terrain: z.enum(TRAVEL_TERRAINS).nullable(),
  temps: z.enum(TEMPS_DU_VOYAGE).optional(),
  marque: z.string().min(1).max(64).optional(),
});
export type JourneeDeRoute = z.infer<typeof zJourneeDeRoute>;
/** Un voyage plus long garde ses derniers jours ; le premier dit toujours quand il a commencé. */
export const JOURNEES_AU_CARNET = 90;

/**
 * V5-11 — ce qu'un voyage emprunte à la campagne : le village ou le hameau d'où
 * l'on part, celui où l'on va, et les chemins qui y mènent, calculés sur la
 * contrée au départ et figés pour le trajet (la géométrie ne se relit jamais en
 * chemin). `siteId` : la ville dont c'est le pays. `trace` : les cases, à plat.
 */
export const zCampagneDuVoyage = z.object({
  lieux: z.array(z.object({ id: z.string().min(1).max(64), name: z.string().min(1).max(120), siteId: z.string().min(1).max(64), population: z.number().int().min(0) })).max(2),
  liens: z.array(z.object({ a: z.string().min(1).max(64), b: z.string().min(1).max(64), km: z.number().positive(), terrain: z.enum(TRAVEL_TERRAINS), trace: z.array(z.number().int()).max(240) })).max(3),
});
export type CampagneDuVoyage = z.infer<typeof zCampagneDuVoyage>;

export const zVoyage = z.object({
  originSiteId: z.string().min(1).max(64),
  destinationSiteId: z.string().min(1).max(64),
  destinationName: z.string().min(1).max(120),
  moyen: z.enum(["pied", "monture", "charrette"]),
  troncons: z.array(zTronconDeVoyage).min(1).max(200),
  /** Le tronçon en cours. */
  index: z.number().int().nonnegative(),
  /** Km faits sur le tronçon en cours. */
  kmFaits: z.number().nonnegative(),
  /** Minutes de marche de la journée en cours (8 heures, puis voyage prolongé). */
  minutesCeJour: z.number().int().nonnegative(),
  /** La dernière minute de marche : un arrêt de 8 heures ou plus remet la journée à zéro. */
  derniereMarche: zGameTimeLocal.nullable(),
  /** V3.2-229 — la graine des tirages de la route (celle de la partie, ou de la carte), pour les nuits dehors. */
  graine: z.number().int().optional(),
  /** V3.2-226 — l'ordre du régime au départ (agrégats de -100 à 100) : il règle le taux des imprévus en chemin. */
  regime: z.record(z.string(), z.number()).nullable().optional(),
  /** V3.2-226 — l'imprévu qui a arrêté la route au dernier tour, le temps qu'on le joue. */
  imprevu: z.object({ key: z.string().min(1).max(64), genre: z.string().min(1).max(32), seed: z.number().int() }).optional(),
  /** V3.2-234 — des brigands exigent la bourse : leur humeur et qui ils sont, jusqu'à la réponse du joueur. */
  racket: z
    .object({
      cruaute: z.number().int().min(0).max(100),
      determination: z.number().int().min(0).max(100),
      creatures: z.array(z.string().uuid()).max(16),
      noms: z.array(z.string().min(1).max(120)).max(16),
    })
    .optional(),
  /** V4-240 — les menaces qui rôdent sur ce trajet, relues à chaque tour de route ; la nuit au campement les relit d'ici. */
  menaces: z.array(zMenaceSurLeTrajet).max(20).optional(),
  /** V4-88 — le personnage a dit cacher ce qu'il porte : à la porte de la ville, il passe en douce. */
  enDouce: z.literal(true).optional(),
  /** V4-214 — le relais où l'on s'est arrêté, jusqu'à ce qu'on reprenne la route. */
  relais: z.object({ entityId: z.string().min(1), nom: z.string().min(1).max(120), km: z.number().nonnegative() }).optional(),
  /** V4-215 — où tombe l'année (`RepereDeLAnnee`), lu du calendrier au départ quand un passage a ses semaines. */
  annee: z.object({ longueur: z.number().positive(), decalage: z.number() }).optional(),
  /** V4-315 — le carnet de route, un jour par ligne. Absent : un voyage commencé avant lui. */
  carnet: z.array(zJourneeDeRoute).max(JOURNEES_AU_CARNET).optional(),
  /** V5-11 — les chemins de campagne que ce voyage emprunte ; absent, il ne suit que les routes de la carte. */
  campagne: zCampagneDuVoyage.optional(),
  /** Pourquoi la route s'est arrêtée au dernier tour. */
  arret: z.enum(["soir", "nuit", "imprevu", "relais", "depart", "ferme"]).nullable(),
});
export type Voyage = z.infer<typeof zVoyage>;

