/**
 * V4-74 — Le catalogue de la nature (`specs/faune-et-flore.md` §3.3, ADR 0149) :
 * les plantes et les bêtes des treize biomes, et l'abondance de base que la
 * réserve d'une contrée lira (V4-75).
 *
 * La donnée vit dans `data/nature/`, transcrite des listes relues par l'auteur
 * (`docs/nature/flore.md`, `docs/nature/faune.md`) : aucune migration, comme le
 * SRD. Listes fermées en anglais (règle 15), libellés français dans la donnée.
 * Le nom propre à chaque monde n'est pas ici : il se tirera en jeu (spec §3.7).
 */
import { z } from "zod";
import flora from "@/data/nature/flore.json";
import fauna from "@/data/nature/faune.json";
import abundance from "@/data/nature/abondance.json";
import { BIOMES } from "../worldgen/biomes";
import { RESERVE_FAMILIES } from "./familles";

export { RESERVE_FAMILIES, type ReserveFamily } from "./familles";

/** `wet` et `dry` sont les saisons des climats tropicaux. */
export const PERIODS = ["spring", "summer", "autumn", "winter", "wet", "dry", "all_year"] as const;
export type Period = (typeof PERIODS)[number];

export const PLANT_USES = ["edible", "medicinal", "toxic", "timber", "fiber", "dye", "aromatic", "fodder", "magic", "drug"] as const;
export type PlantUse = (typeof PLANT_USES)[number];

export const RARITIES = ["common", "uncommon", "rare"] as const;
export const NATURE_RELIEFS = ["hill", "mountain", "coast", "river"] as const;
/** Restreint une espèce quand le biome ne suffit pas : un marais est tropical ou glacé. */
export const NATURE_CLIMATES = ["hot", "temperate", "cold"] as const;

/** `monster` : les créatures sauvages de la route, qu'on ne chasse pas. `domestic` : hors nature. */
export const ANIMAL_ROLES = ["small_game", "big_game", "predator", "fish", "mount", "vermin", "domestic", "monster"] as const;
export type AnimalRole = (typeof ANIMAL_ROLES)[number];

/** Les lieux qui ne sont pas des biomes. Une bête des `lost_lands` ne vit que là (spec §3.9). */
export const HABITATS = ["cave", "town", "farm", "ruins", "lost_lands"] as const;

/** Les dix-sept familles de denrées (`docs/economie/denrees.md` §1, `drugs` de V4-217). */
export const GOODS_FAMILIES = [
  "grain", "meat", "fish", "produce", "salt", "spices", "drink", "timber",
  "stone", "iron", "precious", "cloth", "craft", "luxury", "livestock", "remedies", "drugs",
] as const;
export type GoodsFamily = (typeof GOODS_FAMILIES)[number];

export const SOURCES = ["wikidata", "srd", "homebrew"] as const;

const biomeSchema = z.enum(BIOMES);
const climatesSchema = z.array(z.enum(NATURE_CLIMATES)).min(1);
const reliefSchema = z.array(z.enum(NATURE_RELIEFS)).min(1);
const periodsSchema = z.array(z.enum(PERIODS)).min(1);
const labelSchema = z.string().trim().min(1);

/** Ce qu'on cueille : présent sur toute plante qui pousse sans qu'on la sème. */
const wildSchema = z.strictObject({
  biomes: z.array(biomeSchema).min(1),
  family: z.enum(RESERVE_FAMILIES),
  relief: reliefSchema.optional(),
  climates: climatesSchema.optional(),
  periods: periodsSchema,
  rarity: z.enum(RARITIES),
  /** Ce qu'on récolte. Vide : un signe du paysage, sans rien à prendre. */
  parts: z.array(labelSchema),
  uses: z.array(z.enum(PLANT_USES)),
  /** Ce que voit quelqu'un qui ne la connaît pas, et ce que le récit peut dire. */
  signs: labelSchema,
  lookalike: z.string().optional(),
});

/** Ce que la campagne d'une ville cultive : les étals et les denrées (spec §3.6). */
const cultivatedSchema = z.strictObject({
  biomes: z.array(biomeSchema).min(1),
  relief: reliefSchema.optional(),
  goods: z.array(z.enum(GOODS_FAMILIES)).min(1),
  summary: labelSchema,
});

export const plantSchema = z
  .strictObject({
    /** Le nom latin en `snake_case` : une espèce, une clé. */
    key: z.string().regex(/^[a-z]+(_[a-z]+)*$/),
    name: labelSchema,
    latin: labelSchema,
    wikidata: z.string().regex(/^Q\d+$/).optional(),
    source: z.enum(SOURCES),
    wild: wildSchema.optional(),
    cultivated: cultivatedSchema.optional(),
  })
  .refine((p) => p.wild || p.cultivated, { message: "une plante est sauvage, cultivée, ou les deux" })
  .refine((p) => p.source !== "wikidata" || p.wikidata, { message: "identifiant Wikidata manquant" });
export type Plant = z.infer<typeof plantSchema>;

export const animalSchema = z
  .strictObject({
    /** La clé du SRD quand la bête y a une fiche, sinon une clé maison. */
    key: z.string().regex(/^[a-z]+([_-][a-z]+)*$/),
    name: labelSchema,
    role: z.enum(ANIMAL_ROLES),
    biomes: z.array(biomeSchema),
    habitats: z.array(z.enum(HABITATS)).min(1).optional(),
    relief: reliefSchema.optional(),
    climates: climatesSchema.optional(),
    /** Ce qui ne vaut que dans un biome donné (« marais chaud », « montagne au désert froid »). */
    restrictions: z
      .partialRecord(biomeSchema, z.strictObject({ climates: climatesSchema.optional(), relief: reliefSchema.optional(), periods: periodsSchema.optional() }))
      .optional(),
    /** Fiche du SRD de la bête elle-même. */
    srd: z.string().optional(),
    /** Gros gibier sans fiche : celle qui sert pour une traque (V4-78). */
    modelSrd: z.string().optional(),
    /** V4-78 : les PX de sa fiche (ou de sa fiche modèle), recopiés du SRD et vérifiés par un test ; la route y lit ce que le groupe peut affronter. */
    xp: z.int().min(0).optional(),
    /** Ce qu'une personne en tire ; 0 : ne se chasse pas pour sa viande. */
    meatKg: z.number().min(0).optional(),
    hide: z.strictObject({ sells: z.boolean(), note: labelSchema.optional() }).optional(),
    /** Poisson : où on le pêche, en clair. */
    where: labelSchema.optional(),
    source: z.enum(SOURCES),
    /** V4-217 : l'espèce réelle, quand la bête n'est ni du SRD ni maison. */
    wikidata: z.string().regex(/^Q\d+$/).optional(),
  })
  .refine((a) => a.source !== "wikidata" || a.wikidata, { message: "identifiant Wikidata manquant" })
  .refine((a) => a.role === "domestic" || a.biomes.length > 0 || a.habitats, { message: "ni biome ni habitat" });
export type Animal = z.infer<typeof animalSchema>;

const levelsSchema = z.record(z.enum(RESERVE_FAMILIES), z.int().min(0).max(4));
const shiftsSchema = z.partialRecord(z.enum(RESERVE_FAMILIES), z.int().min(-4).max(4));

/** Base par biome et par famille (0 rien, 4 foisonnant) et corrections du relief. */
export const abundanceSchema = z.strictObject({
  base: z.record(biomeSchema, levelsSchema),
  relief: z.record(
    z.enum(NATURE_RELIEFS),
    z.strictObject({ add: shiftsSchema.optional(), desertAdd: shiftsSchema.optional(), min: shiftsSchema.optional() }),
  ),
});

export const PLANTS: readonly Plant[] = z.array(plantSchema).parse(flora);
export const ANIMALS: readonly Animal[] = z.array(animalSchema).parse(fauna);
export const ABUNDANCE = abundanceSchema.parse(abundance);
