import { z } from "zod";
import gemmes from "@/data/butin/gemmes.json";
import matieres from "@/data/butin/matieres.json";
import traits from "@/data/butin/traits-de-facture.json";
import { FAMILLES_DE_DENREES } from "../economie/familles";
import { familleDeLObjet } from "../economie/objets";
import { zModifier } from "../schemas/rule-blocks/primitives";
import { objetDeMetal } from "../rules/metal";
import { BIOMES } from "../worldgen/biomes";
import { ELEMENTS } from "./elements";
import { DEFAUTS, PROPRIETES, type Defaut, type Propriete } from "./proprietes";

/** V4-401 (specs/butin-procedural.md §3 et §4.2) — les matières et les traits de facture, validés au chargement. */

/** Ce sur quoi une matière ou un trait se pose, déduit de la clé de la base. */
export const FAMILLES_DE_BASE = ["blade", "metal_armor", "wood", "leather", "cloth", "jewel", "ware"] as const;
export type FamilleDeBase = (typeof FAMILLES_DE_BASE)[number];

const zFamilles = z.array(z.enum(FAMILLES_DE_BASE)).min(1);

const zMatiere = z.strictObject({
  key: z.string(),
  name: z.string().min(1),
  /** V4-403 : son poids au tirage, à l'ordinaire du marché. */
  frequency: z.number().positive(),
  families: zFamilles,
  /** Seulement ces bases (le cristal : bâtons, bijoux, focaliseurs). */
  only: z.array(z.string()).min(1).optional(),
  capacity: z.number().int().min(0),
  /** Le plafond quand la capacité monte avec le danger de la bête d'où vient la matière. */
  capacity_max: z.number().int().optional(),
  affinity: z.array(z.enum(ELEMENTS)),
  craft_min: z.number().int().min(1),
  value_mult: z.number().positive(),
  goods: z.enum(FAMILLES_DE_DENREES).nullable(),
  fragile: z.literal(true).optional(),
  unbreakable: z.literal(true).optional(),
  rusts: z.literal(true).optional(),
  /** Léger : ni Force minimale ni désavantage en Discrétion (la règle de l'armure de mithral du SRD). */
  light: z.literal(true).optional(),
  craft_shift: z.number().int().min(1).max(2).optional(),
  modifiers: z.partialRecord(z.enum(FAMILLES_DE_BASE), z.array(zModifier)).optional(),
});
export type Matiere = z.infer<typeof zMatiere>;

const zTrait = z.strictObject({
  key: z.string(),
  name: z.string().min(1),
  text: z.string().min(1),
  families: zFamilles.optional(),
  only: z.array(z.string()).min(1).optional(),
  /** Une armure seulement. */
  armor: z.literal(true).optional(),
  /** Une arme de corps à corps seulement. */
  melee: z.literal(true).optional(),
  damage_types: z.array(z.enum(["slashing", "piercing", "bludgeoning"])).min(1).optional(),
  /** Une arme qui a cette propriété. */
  needs: z.string().optional(),
  drops: z.array(z.string()).optional(),
  throwable: z.strictObject({ normal: z.number(), long: z.number() }).optional(),
  unbreakable: z.literal(true).optional(),
  quiet: z.literal(true).optional(),
  don_mult: z.number().positive().optional(),
  conceal_bonus: z.number().int().positive().optional(),
  extra_shot: z.literal(true).optional(),
  weight_mult: z.number().positive().optional(),
  sockets: z.number().int().positive().optional(),
  value_mult: z.number().positive().optional(),
  modifiers: z.array(zModifier).optional(),
});
export type TraitDeFacture = z.infer<typeof zTrait>;

/** V4-430 (spec §17) — une sorte de gemme ; `value_cp` : une pierre taillée, au prix du SRD. */
const zSorteDeGemme = z.strictObject({
  key: z.string(),
  name: z.string().min(1),
  /** Le genre de son nom, pour l'accord (« perle taillée »). */
  feminine: z.literal(true).optional(),
  value_cp: z.number().int().positive(),
  capacity: z.number().int().positive(),
  element: z.enum(ELEMENTS),
  craft_min: z.number().int().min(1),
  frequency: z.number().positive(),
  /** Les contrées dont le sol en donne. */
  lands: z.array(z.enum(BIOMES)).min(1),
  text: z.string().min(1),
});
export type SorteDeGemme = z.infer<typeof zSorteDeGemme>;
export const SORTES_DE_GEMMES: readonly SorteDeGemme[] = z.array(zSorteDeGemme).parse(gemmes.gems);

export const MATIERES: readonly Matiere[] = z.array(zMatiere).parse(matieres.materials);
export const TRAITS_DE_FACTURE: readonly TraitDeFacture[] = z.array(zTrait).parse(traits.traits);

/** Les tables que lisent les fonctions du butin ; un ruleset personnel pourra en donner d'autres. */
export interface TablesDuButin {
  matieres: ReadonlyMap<string, Matiere>;
  traits: ReadonlyMap<string, TraitDeFacture>;
  /** V4-402 : le fonds de propriétés et de défauts. */
  proprietes: ReadonlyMap<string, Propriete>;
  defauts: ReadonlyMap<string, Defaut>;
  /** V4-430. */
  gemmes: ReadonlyMap<string, SorteDeGemme>;
}
const parCle = <T extends { key: string }>(l: readonly T[]): ReadonlyMap<string, T> => new Map(l.map((x) => [x.key, x]));
export const TABLES_DU_BUTIN: TablesDuButin = { matieres: parCle(MATIERES), traits: parCle(TRAITS_DE_FACTURE), proprietes: parCle(PROPRIETES), defauts: parCle(DEFAUTS), gemmes: parCle(SORTES_DE_GEMMES) };

/** Les étoffes parmi les objets de la denrée « étoffes et cuir » ; le reste est de cuir. */
const D_ETOFFE: ReadonlySet<string> = new Set(["padded-armor", "bedroll", "blanket", "clothes-travelers", "clothes-fine", "robe", "costume", "net", "sack", "rope", "string", "tent"]);

/** V4-411 : les bases sans fiche de règle (`made.base`) : ce qui se porte sur la tête ou au doigt. */
const BASES_SANS_FICHE: ReadonlySet<string> = new Set(["crown", "signet"]);

/** Les familles d'une base : un bouclier se fait de métal ou de bois. */
export function famillesDeBase(cle: string): FamilleDeBase[] {
  if (cle === "shield") return ["metal_armor", "wood"];
  if (cle === "hand-crossbow") return ["wood"];
  if (BASES_SANS_FICHE.has(cle)) return ["jewel"];
  const denree = familleDeLObjet(cle);
  if (denree === "timber") return ["wood"];
  if (denree === "cloth" || denree === "luxury") return [D_ETOFFE.has(cle) ? "cloth" : "leather"];
  if (denree === "precious") return ["jewel"];
  const metal = denree === "iron" ? objetDeMetal(cle) : null;
  return metal ? [metal.genre === "armure" ? "metal_armor" : "blade"] : ["ware"];
}

const COURANTE: Record<FamilleDeBase, string> = { blade: "iron", metal_armor: "iron", ware: "iron", wood: "wood", leather: "leather", cloth: "cloth", jewel: "silver" };

/** La matière d'une base ordinaire, celle à quoi se mesure la valeur des autres. */
export const matiereCourante = (cle: string): string => COURANTE[famillesDeBase(cle)[0]!];

/** Cette matière va-t-elle à cette base ? */
export function matiereConvient(m: Matiere, cle: string): boolean {
  return m.only ? m.only.includes(cle) : famillesDeBase(cle).some((f) => m.families.includes(f));
}
