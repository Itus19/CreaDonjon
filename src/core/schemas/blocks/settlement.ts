import { zSortsDeVille } from "../../worldgen/sortsDeLaVille";
import { zSocietePresente } from "../../worldgen/societe";
import { zLabourEcrit, zSecteurPresent } from "../../worldgen/travail";
import { zCoutumesEcrites } from "../../worldgen/coutumesEcrites";
import { zValues } from "../../worldgen/valeurs";
import { zServitudePresente } from "../../worldgen/servitude";
import { avecLaLoiDesDrogues, zPolitiquesDuLieu, type PolitiqueDuLieu } from "../../economie/politiques";
import { zPolitiquePresente } from "../../worldgen/politiqueEnVille";
import { zDiplomatiePresente } from "../../worldgen/diplomatieEnVille";
import { zTrone } from "../../worldgen/succession";
import { zSiteDeVille } from "../../worldgen/ville/site";
import { zPlacesNotees } from "../../worldgen/ville/placesNotees";
import { z } from "zod";
import { FACONS_DE_NAITRE } from "../../worldgen/longevite";
import { zFaitsDeParente, zParenteEcrite } from "../../worldgen/parente";
import { zBandeDeVille } from "../../worldgen/bandes";
import { FOIS_MAX, zFoiDeVille } from "../../worldgen/courants";
import { zFaitsDeFoi } from "../../worldgen/doctrineFaits";
import { MARQUES_MAX, zMarqueDeViolence } from "../../worldgen/violence";
import { zIntimates } from "../../worldgen/intime";
import { PLACES_DE_LA_MAGIE, zPuissancePresente, zTerreMarquee } from "../../worldgen/puissances";
import { zFinancesDeVille } from "../../worldgen/financesPresentes";
import { zMores } from "../../worldgen/moeurs";
import { GENRES_DE_PASSAGE, SEMAINES_PAR_AN } from "../../worldgen/passages";
import { zLangue } from "../../worldgen/langue";
import { zParler, zParlersDeVille } from "../../worldgen/parlers";
import { NATURES_DE_RUINE, zRessources } from "../../worldgen/milieu";
import { TRACES_MAX, zTracePresente } from "../../worldgen/reponses";
import { zIdDeFait } from "./historySummary";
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
const zSource = zIdDeFait;
export const zSettlementHistoryPresent = z.object({
  stability: z.number().min(0).max(1).nullable(),
  famine: z.object({ since: z.number().int(), end: z.number().int().nullable(), force: z.number().min(0).max(1), source: zSource }).nullable(),
  epidemic: z.object({ since: z.number().int(), end: z.number().int().nullable(), source: zSource }).nullable(),
  refugees: z.number().int().nonnegative(),
  war: zSource.nullable(),
  /** V4-35 : les mœurs de la ville, en dixièmes, jamais montrées en nombres. Facultatif : absentes d'une histoire plus ancienne. */
  mores: zMores.optional(),
  /** V4-49 : ses usages de l'intime, en dixièmes, dits en mots seulement (`usagesDeLIntime`). Facultatif, comme les mœurs. */
  intimates: zIntimates.optional(),
  /** V4-270 : les dix-huit valeurs nouvelles, en dixièmes (`specs/societes.md` §1.2). Facultatif, comme les mœurs. */
  values: zValues.optional(),
  /**
   * V4-32 : de quels peuples descendent ses gens, et la graine qui donne à
   * chacun son visage (`repartitionsDeLaVille`). `climate` : celui de leur
   * pays, en °C ; `species` : la clé de leur espèce, quand la carte en donne
   * une (V4-41). Facultatif : absent d'une histoire plus ancienne.
   */
  ancestry: z
    .object({
      seed: z.number().int().min(0).max(0xffffffff),
      peoples: z.array(z.object({ key: z.string().min(1).max(120), share: z.number().positive().max(100), climate: z.number().int().min(-100).max(100).nullable(), species: z.string().min(1).max(120).optional(), /** V4-420 : la langue que son jeu de règles donne à cette espèce. */ language: zParler.optional() })).min(1).max(40),
    })
    .optional(),
  /** V4-37 : la langue du peuple le plus nombreux, pour nommer qui l'on y croise. */
  tongue: zLangue.optional(),
  /** V4-36 : ses lois, ses coutumes et ses savoirs nés des crises, le plus vif d'abord. Facultatif, comme les mœurs. */
  traces: z.array(zTracePresente).max(TRACES_MAX).optional(),
  /** V4-40 : sa terre a cédé et ne s'est pas remise : comment, et depuis quand. */
  land: z.object({ nature: z.enum(NATURES_DE_RUINE), since: z.number().int() }).optional(),
  /** V4-44 : le trône dont elle dépend : sa loi, qui peut régner, la régence ou la crise en cours. */
  throne: zTrone.optional(),
  /** V4-277 : le régime de son État, et les lois qu'on conteste ici. Absent d'un monde au réglage « simple ». */
  politics: zPolitiquePresente.optional(),
  /** V4-279 : les pactes de son État, et les corps de plusieurs pays qu'on y trouve. Absent d'un monde au réglage « simple ». */
  diplomacy: zDiplomatiePresente.optional(),
  /** V4-87 : ce que son État règle du commerce. */
  edicts: zPolitiquesDuLieu.optional(),
  /** V4-50 : ce que la violence y a marqué depuis des générations, le plus vif d'abord. */
  scars: z.array(zMarqueDeViolence).max(MARQUES_MAX).optional(),
  /** V4-219 : ce que la loi de son État fait de la servitude, les gens qui y sont tenus, d'où ils viennent, et si l'on en vend. */
  bondage: zServitudePresente.optional(),
  /** V4-39 : les parts de ses classes, et ses institutions, la plus forte d'abord. */
  society: zSocietePresente.optional(),
  /** V4-52 : les courants qu'on y suit, le premier d'abord ; ceux que l'État persécute y sont cachés. */
  faiths: z.array(zFoiDeVille.extend({ doctrine: zFaitsDeFoi.optional() })).max(FOIS_MAX).optional(),
  /** V4-42 : la puissance qui la tient, la place qu'y a la magie, et sa terre maudite ou sacrée. */
  power: zPuissancePresente.optional(),
  magic: z.enum(PLACES_DE_LA_MAGIE).optional(),
  hallow: zTerreMarquee.optional(),
  /** V4-41 : l'espèce de ses peuples, pour ceux que la carte en a dotés : ce que vivent ses habitants. */
  species: z.array(z.object({ people: z.string().min(1).max(64), name: z.string().min(1).max(120), lifespan: z.number().int().min(20).max(20_000), adult: z.number().int().min(1).max(5_000), births: z.enum(FACONS_DE_NAITRE).optional() })).max(32).optional(),
  /** V4-41 : les faits de la ville qu'une personne en vie peut avoir vus, `[année, « une épidémie »]`, du plus ancien au plus récent. */
  memory: z.array(z.tuple([z.number().int(), z.string().min(1).max(200)])).max(12).optional(),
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
  /** V4-328 : ce que la page ne peut pas trouver seule pour en déduire la parenté (`parenteDeLaPage`). Absent d'un monde où elle est restée simple. */
  kinship: zFaitsDeParente.optional(),
  /** V4-349 : sa richesse, ses vivres et le prix du travail, rapportés à l'ordinaire (1) ; ses prix s'en déduisent (`economie/services.ts`). Absent au réglage « simple ». */
  services: z.object({ wealth: z.number().min(0).max(10), food: z.number().min(0).max(10), labour: z.number().min(0).max(10), skilled: z.number().min(0).max(10), /** V4-350 : à qui sont les murs, quand la page ne peut pas le déduire seule : la commune, ou un trône qui tient tout. */ walls: z.enum(["commons", "crown"]).optional() }).optional(),
  /** V4-344 : le réglage `savoirs` vit dans ce monde ; la magie courante y change la loi (`societes.md` §8.7). Absent au réglage « simple ». */
  knowledge: z.literal(1).optional(),
  /** V5-38 : les sorts qu'on y tient et ceux qu'on y a trouvés. Absent d'un monde sans catalogue de sorts, et d'une ville qui n'en sait aucun. */
  spells: zSortsDeVille.optional(),
  /** V4-346 : le réglage `parole` vit dans ce monde (`societes.md` §9.3). Absent au réglage « simple ». */
  speech: z.literal(1).optional(),
  /** V5-80 : le réglage `fois` vit dans ce monde : une foi s'y juge à ses rites (`histoire-du-monde.md` §25.8). Absent au réglage « simple ». */
  worship: z.literal(1).optional(),
  /** V4-271 : le réglage `coutumes` vit dans ce monde : on y voit et on y juge les usages (`societes.md` §1.12). Absent au réglage « discrètes ». */
  customs: z.literal(1).optional(),
  /** V4-375 : les langues qu'on entend ici (`societes.md` §1.10). Absent au réglage « simple » : tout le monde se comprend. */
  languages: zParlersDeVille.optional(),
  /** V4-342 : ce que son État prend, qui porte ses armes, ce qu'il paie ; jamais un trésor. Absent au réglage « simple », et d'une ville libre. */
  finances: zFinancesDeVille.optional(),
  /** V4-334 : comment on travaille ici, le secteur qui pèse le plus d'abord (`worldgen/travailEnVille.ts`). Absent au réglage « simple ». */
  labour: z.array(zSecteurPresent).max(5).optional(),
  /** V4-337 : la règle de l'envers (`envers.ts`) vaut dans ce monde. Absent au réglage « simple ». Jamais un envers : il se déduit. */
  shadow: z
    .object({
      /** V4-338 : ce que les trafics versent à la garde, de 0 à 10. */
      graft: z.number().int().min(0).max(10).optional(),
      /** V4-338 : les interdits qu'une rafle a visés depuis moins de dix ans (`cleDeLInterdit`) ; ils vivent un degré plus bas. */
      raided: z.array(z.string().max(200)).max(40).optional(),
    })
    .optional(),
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
  /** V5-13 : ce que la carte dit de son site (la mer, le fleuve, les voies). Absent : un monde d'avant, dont le plan ne change pas. */
  site: zSiteDeVille.optional(),
  /** V5-13 (ADR 0222, point 5) : la place de chaque lieu qui a une page, notée une fois, quand on y entre dans la ville. */
  places: zPlacesNotees.optional(),
  /** V4-40 : ce que donnent son sol et ses bois. Absent d'une ville écrite à la main ou importée avant : rien n'en dépend alors. */
  resources: zRessources.optional(),
  /**
   * V4-87 : les politiques de prix posées à la main par le MJ. Présente, même vide, cette liste remplace
   * celle de l'État dans cette ville ; absente, la ville suit son État.
   */
  policies: zPolitiquesDuLieu.optional(),
  /** V4-328 : les axes de la parenté écrits à la main par le MJ ; chacun l'emporte sur l'axe déduit. */
  kinship: zParenteEcrite.optional(),
  /** V4-332 : le régime de travail écrit à la main par le MJ, par secteur ; chaque axe écrit l'emporte, les autres se déduisent d'après lui. */
  labour: zLabourEcrit.optional(),
  /** V4-271 : les coutumes, les fêtes et le portrait écrits à la main par le MJ ; ils l'emportent partout sur le calcul. */
  customs: zCoutumesEcrites.optional(),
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

/** V4-87 — les politiques de prix de la ville : celles du MJ si la page en porte, sinon celles de son État ; et la loi sur les drogues (V4-217). */
export function politiquesDeLaVille(ville: Pick<SettlementBlockData, "policies" | "history_present">): readonly PolitiqueDuLieu[] {
  return avecLaLoiDesDrogues(ville.policies ?? ville.history_present?.edicts ?? [], ville.history_present?.vice?.laws);
}
