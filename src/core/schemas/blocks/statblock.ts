import { z } from "zod";
import { zAbility, zAbilityScores } from "./abilities";
import { zCreatureActionPlay, zCreatureEntryId, zCreatureUsage } from "../rule-blocks/creatureBlocks";

/**
 * V4-60 (ADR 0160) : la fiche allégée est une VUE de la fiche de créature
 * standard. Une entrée garde l'`id` et les briques (`play`, `usage`) de la
 * fiche de règle dont elle vient ; saisie à la main, elle n'a que son nom et
 * son texte, que le moteur lit comme avant (`jeuDe`).
 */
const zStatblockEntry = z.object({
  name: z.string().min(1),
  text: z.string(),
  id: zCreatureEntryId.optional(),
  play: zCreatureActionPlay.optional(),
  usage: zCreatureUsage.optional(),
});
export type StatblockEntry = z.infer<typeof zStatblockEntry>;

// V3.1-147 : listes de texte libre ("feu", "contondant non magique"). Aucune
// règle de dégâts ne les lit encore (V3.1-137) : ce sont des libellés.
const zDefenseList = z.array(z.string().trim().min(1));

/**
 * Bloc `statblock` (specs/wiki-blocs.md §4.1, §5) : une creature ou un PNJ
 * SANS build. Personne ne construira un gobelin niveau par niveau — les
 * valeurs sont plates, saisies directement, jamais derivees. La spec ne
 * fige pas de forme JSON exacte pour ce bloc (contrairement a `character`/
 * `inventory`/`spellcasting`/`resources`) ; la forme ci-dessous suit le
 * canevas standard d'une fiche de creature 5e, volontairement minimale.
 */
export const zStatblockBlockData = z.object({
  __v: z.literal(1),
  size: z.string(),
  creature_type: z.string(),
  alignment: z.string().optional(),
  ac: z.object({ value: z.number().int(), source: z.string().optional() }),
  hp: z.object({ value: z.number().int(), hit_dice: z.string().optional() }),
  // Texte libre plutot qu'un objet structure : les vitesses multiples
  // ("9 m, vol 18 m, nage 9 m") ne se pretent pas a un schema rigide.
  speed: z.string(),
  abilities: zAbilityScores,
  // partialRecord, pas record : seules les caracteristiques maitrisees sont
  // presentes, jamais les six (record exigerait une cle par valeur de l'enum).
  saving_throws: z.partialRecord(zAbility, z.number()).optional(),
  skills: z.record(z.string(), z.number()).optional(),
  senses: z.string().optional(),
  languages: z.string().optional(),
  challenge_rating: z.string().optional(),
  traits: z.array(zStatblockEntry),
  actions: z.array(zStatblockEntry),
  reactions: z.array(zStatblockEntry),
  legendary_actions: z.array(zStatblockEntry),
  // V3.1-147 : le repaire est une fiche du wiki (un lieu), jamais une règle.
  // Optionnel, comme les défenses : un bloc écrit avant reste valide.
  lair: z.object({ kind: z.literal("entity"), id: z.string().min(1) }).optional(),
  // V3.2-47 (ADR 0118) : la fiche du SRD dont part la fiche allégée d'un PNJ.
  // Optionnel, sans changer `__v` : un bloc écrit avant reste valide.
  based_on: z.object({ source: z.literal("srd-2024"), key: z.string().min(1).max(60) }).optional(),
  defenses: z
    .object({
      damage_immunities: zDefenseList.optional(),
      damage_resistances: zDefenseList.optional(),
      damage_vulnerabilities: zDefenseList.optional(),
      condition_immunities: zDefenseList.optional(),
    })
    .optional(),
});
export type StatblockBlockData = z.infer<typeof zStatblockBlockData>;
