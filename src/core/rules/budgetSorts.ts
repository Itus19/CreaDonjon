import type { Ability } from "./abilities";
import type { AbilityScores } from "../schemas/blocks/abilities";
import type { ClassProgressionBlockData, SpellcastingProgressionBlockData } from "../schemas/rule-blocks";

/**
 * Le budget de sorts d'une classe à la création (V2-G1). Sorti de l'étape
 * Sorts de l'assistant (V3.2-206) : les personnages tirés au sort passent
 * par le même calcul que l'assistant, jamais un second.
 */

/** Un bloc brut d'une fiche de règle, tel que `listRuleEntryBlocksByKeys` le rend. */
export interface BlocDeRegle {
  blockType: string;
  data: unknown;
}

function findBlock<T>(blocks: readonly BlocDeRegle[] | undefined, blockType: string): T | null {
  const found = blocks?.find((b) => b.blockType === blockType);
  return found ? (found.data as T) : null;
}

export interface ClassSpellBudget {
  classKey: string;
  className: string;
  /** V3.1-211 : la liste de sorts où choisir — celle de la classe, ou celle que déclare sa sous-classe (Arnaqueur arcanique : Magicien). */
  spellList: string;
  /** V4-145 (Secrets magiques, Barde 10) : d'autres listes où choisir, en plus de `spellList`. Absent : aucune. */
  extraLists?: string[];
  ability: string;
  cantripsAllowed: number;
  spellsAllowed: number;
  maxSpellLevel: number;
}

const ABILITY_KEYS = new Set(["str", "dex", "con", "int", "wis", "cha"]);

function isAbility(value: string): value is Ability {
  return ABILITY_KEYS.has(value);
}

/**
 * Budget de sorts d'une classe a un niveau donne, lu directement dans son
 * `class_progression` (colonnes `spellcasting_cantrips_known`/
 * `spellcasting_prepared_spells`/`spellcasting_spells_known`/
 * `spellcasting_spell_slots_level_N` — noms exacts poses par
 * `scripts/ingest-srd.ts`, verifies contre le Magicien 2024). `null` si la
 * classe n'a pas de progression d'incantation a ce niveau (classe non
 * incantatrice, ou incantation qui commence plus tard).
 *
 * Bug reel corrige ici (retour utilisateur, V2-G1) : ni
 * `spellcasting_prepared_spells` ni `spellcasting_spells_known` n'existent
 * pour un lanceur "preparant" (Magicien, Clerc, Druide...) — le SRD ne
 * tabule jamais ce nombre par niveau, il depend du modificateur de
 * caracteristique du personnage, pas seulement de son niveau de classe.
 * Sans repli, l'etape Sorts n'affichait alors QUE les sorts mineurs pour
 * ces classes, jamais les sorts de niveau 1+. Repli : modificateur +
 * niveau de classe, minimum 1 — formule officielle (PHB/SRD), la meme pour
 * les cinq classes concernees.
 */
export function budgetDeSortsDeClasse(
  classKey: string,
  className: string,
  level: number,
  abilityScores: AbilityScores,
  blocks: readonly BlocDeRegle[] | undefined
): ClassSpellBudget | null {
  const progression = findBlock<ClassProgressionBlockData>(blocks, "class_progression");
  const spellInfo = findBlock<SpellcastingProgressionBlockData>(blocks, "spellcasting_progression");
  if (!progression || !spellInfo) return null;
  const row = progression.rows.find((r) => r.level === level);
  if (!row) return null;

  const cantripsAllowed = typeof row.spellcasting_cantrips_known === "number" ? row.spellcasting_cantrips_known : 0;

  let maxSpellLevel = 0;
  for (let n = 1; n <= 9; n++) {
    const value = row[`spellcasting_spell_slots_level_${n}`];
    if (typeof value === "number" && value > 0) maxSpellLevel = n;
  }

  let spellsAllowed: number;
  if (typeof row.spellcasting_prepared_spells === "number") {
    spellsAllowed = row.spellcasting_prepared_spells;
  } else if (typeof row.spellcasting_spells_known === "number") {
    spellsAllowed = row.spellcasting_spells_known;
  } else if (maxSpellLevel > 0 && isAbility(spellInfo.ability)) {
    const score = abilityScores[spellInfo.ability];
    spellsAllowed = Math.max(1, Math.floor((score - 10) / 2) + level);
  } else {
    spellsAllowed = 0;
  }

  if (cantripsAllowed === 0 && spellsAllowed === 0) return null;

  const extraLists = listesDesSecretsMagiques(classKey, level);
  return { classKey, className, spellList: classKey, ...(extraLists ? { extraLists } : {}), ability: spellInfo.ability, cantripsAllowed, spellsAllowed, maxSpellLevel };
}

/**
 * V4-145 — Secrets magiques (Barde 10) : « vous pouvez choisir l'un de vos nouveaux sorts préparés dans la liste
 * du Barde, du Clerc, du Druide ou du Magicien, sachant que ces sorts sont considérés pour vous comme des sorts de
 * Barde » ; et chaque remplacement aussi. Le moteur l'ouvre en entier dès le niveau 10 : à chaque montée, tout sort
 * préparé neuf ou remplacé peut en venir. Joué en code (`playedByEngineCode`).
 */
export const SECRETS_MAGIQUES = { classKey: "bard", level: 10, lists: ["cleric", "druid", "wizard"] } as const;

export function listesDesSecretsMagiques(classKey: string, level: number): string[] | null {
  return classKey === SECRETS_MAGIQUES.classKey && level >= SECRETS_MAGIQUES.level ? [...SECRETS_MAGIQUES.lists] : null;
}

/** Les listes où un budget choisit ses sorts : la sienne, puis celles qu'une aptitude ouvre (Secrets magiques). */
export function listesDuBudget(b: Pick<ClassSpellBudget, "spellList" | "extraLists">): string[] {
  return [b.spellList, ...(b.extraLists ?? [])];
}

