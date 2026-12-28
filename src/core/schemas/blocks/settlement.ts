import { z } from "zod";
import { zBandeDeVille } from "../../worldgen/bandes";
import { zMores } from "../../worldgen/moeurs";
import { GENRES_DE_PASSAGE, SEMAINES_PAR_AN } from "../../worldgen/passages";
import { BIOMES } from "../../worldgen/biomes";
import { zSettlementClimate } from "../../weather/climate";

/**
 * Bloc `settlement` : une ville décrite par ses agrégats, pas par ses
 * habitants (ADR 0104 §3, ADR 0109 décision G1, specs/generation-du-monde.md
 * §4.1). Posé sur l'entité du lieu ; aucune table nouvelle.
 *
 * Pas encore dans le registre des blocs (`registry.ts`) : son éditeur et sa
 * vue publique viennent au ticket G-3. Le noyau (`materializeOccupants`)
 * s'en sert déjà.
 *
 * `zone` et `wealth` reprennent les clés des axes « Zone » et « Richesse »
 * des générateurs Taverne et Échoppe (`src/core/generators/tools.ts`) : une
 * ville et son auberge parlent la même langue. `zone` n'est pas dérivé de
 * `population` (une capitale est un fait politique, pas un seuil) : les deux
 * sont saisis, ce qui respecte la règle absolue 16.
 */
export const SETTLEMENT_ZONES = ["bourg", "ville", "capitale"] as const;
export type SettlementZone = (typeof SETTLEMENT_ZONES)[number];

export const SETTLEMENT_WEALTH = ["modeste", "correcte", "reputee"] as const;
export type SettlementWealth = (typeof SETTLEMENT_WEALTH)[number];

/** Un peuple ou un métier et son poids relatif dans la ville. */
export const zSettlementShare = z.object({
  key: z.string().trim().min(1).max(64),
  share: z.number().int().min(1).max(1000),
});
export type SettlementShare = z.infer<typeof zSettlementShare>;

function uniqueKeys(list: readonly SettlementShare[]): boolean {
  return new Set(list.map((s) => s.key)).size === list.length;
}

/**
 * V3.2-130 : ce qu'Azgaar dit de la ville (remparts, citadelle, place, temple,
 * bidonville, port), que le plan de ville respecte. Un trait absent est tiré
 * au sort par le plan, comme pour une ville importée avant ce ticket.
 */
export const zSettlementTownFeatures = z.object({
  walls: z.boolean().optional(),
  citadel: z.boolean().optional(),
  plaza: z.boolean().optional(),
  temple: z.boolean().optional(),
  shanty: z.boolean().optional(),
  port: z.boolean().optional(),
});
export type SettlementTownFeatures = z.infer<typeof zSettlementTownFeatures>;

/**
 * V3.2-195 — ce que l'histoire simulée laisse à la ville au présent, recopié
 * de `presentDe` à l'import (comme la richesse) : la stabilité de son État,
 * la famine et l'épidémie récentes ou en cours, les réfugiés arrivés depuis
 * dix ans, la guerre que mène son État. Chaque fléau garde l'identifiant de
 * l'événement de l'histoire (`source`), pour les rumeurs. Absent d'une ville
 * sans histoire : le régime, les événements et les rumeurs sont ceux d'avant.
 */
const zSource = z.string().min(1).max(400);
export const zSettlementHistoryPresent = z.object({
  stability: z.number().min(0).max(1).nullable(),
  famine: z.object({ since: z.number().int(), end: z.number().int().nullable(), force: z.number().min(0).max(1), source: zSource }).nullable(),
  epidemic: z.object({ since: z.number().int(), end: z.number().int().nullable(), source: zSource }).nullable(),
  refugees: z.number().int().nonnegative(),
  war: zSource.nullable(),
  /** V4-35 : les mœurs de la ville, en dixièmes, jamais montrées en nombres. Facultatif : absentes d'une histoire plus ancienne. */
  mores: zMores.optional(),
  /**
   * V4-215 : ceux qui viennent ici à date fixe (la foire, le pèlerinage) ou
   * tant qu'un fléau dure (les réfugiés). Facultatif : absents d'une histoire
   * plus ancienne, où la foire reste un tirage de la semaine.
   */
  passages: z
    .array(z.object({ genre: z.enum(GENRES_DE_PASSAGE), weeks: z.array(z.number().int().min(0).max(SEMAINES_PAR_AN - 1)).max(4).nullable(), from: z.string().min(1).max(200).nullable() }))
    .max(40)
    .optional(),
  /** V4-216 : les bandes qui tiennent une de ses routes. Facultatif : absentes d'une histoire plus ancienne. */
  bands: z.array(zBandeDeVille).max(16).optional(),
  /**
   * V4-217 : la part de ceux qui consomment une drogue, le poids des tripots,
   * maisons closes et combats, et la loi de l'État sur chacun des quatre
   * commerces (rangs de `STATUTS_LEGAUX`). Facultatif : absent d'une histoire
   * plus ancienne.
   */
  vice: z.object({ users: z.number().min(0).max(1), weight: z.number().min(0).max(1), laws: z.array(z.number().int().min(0).max(4)).length(4) }).optional(),
});
export type SettlementHistoryPresent = z.infer<typeof zSettlementHistoryPresent>;

export const zSettlementBlockData = z.object({
  __v: z.literal(1),
  seed: z.number().int().min(0).max(0xffffffff),
  population: z.number().int().min(0).max(10_000_000),
  zone: z.enum(SETTLEMENT_ZONES),
  wealth: z.enum(SETTLEMENT_WEALTH),
  biome: z.enum(BIOMES),
  /** ME-2 (specs/meteo.md §3.1) : le climat importé de la carte de CE monde ; ce qui manque vient du biome. Facultatif, donc sans changement de version. */
  climate: zSettlementClimate.optional(),
  /** V3.2-130 : les traits de la ville sur la carte. Facultatif, donc sans changement de version. */
  townFeatures: zSettlementTownFeatures.optional(),
  peoples: z.array(zSettlementShare).max(32).refine(uniqueKeys, "Un peuple apparaît deux fois").default([]),
  trades: z.array(zSettlementShare).max(64).refine(uniqueKeys, "Un métier apparaît deux fois").default([]),
  /**
   * G-7b : la ville de la carte dont cette page est née, pour un monde créé
   * depuis Azgaar (bloc `generated_world`). Absent pour une ville écrite à la main.
   */
  siteId: z.string().trim().min(1).max(64).optional(),
  /** V3.2-195 : le présent laissé par l'histoire. Facultatif, donc sans changement de version. */
  history_present: zSettlementHistoryPresent.optional(),
});
export type SettlementBlockData = z.infer<typeof zSettlementBlockData>;
