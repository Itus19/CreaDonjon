import type { Ability } from "./sheet";
import type { ClassBasicsBlockData, SpellcastingProgressionBlockData } from "../schemas/rule-blocks";
import type { ProficiencyEntry, SkillChoice } from "./srdMapping";

const CARACS: readonly string[] = ["str", "dex", "con", "int", "wis", "cha"];
const estCarac = (v: unknown): v is Ability => typeof v === "string" && CARACS.includes(v);

/**
 * V4-63, PR 7 — ce que le moteur tire d'une classe : ses blocs (`class_basics`,
 * `spellcasting_progression`) d'abord, pour qu'une classe créée dans
 * l'éditeur se joue à la création de personnage comme une classe du SRD.
 * Les données d'origine du SRD (`source_raw`) ne servent plus que de repli
 * à ce que les blocs ne disent pas (compétences à choisir d'une fiche
 * importée avant ce champ).
 */
export interface ClasseDuMoteur {
  hitDie: number;
  savingThrowProficiencies: Ability[];
  proficiencies: ProficiencyEntry[];
  /** `null` : la classe ne lance pas de sorts selon ses blocs. */
  spellAbility: Ability | null;
  /** `null` : les blocs ne disent rien du choix de compétences. */
  skillChoices: SkillChoice[] | null;
}

/** La clé du SRD d'une maîtrise écrite par son nom (« Light Armor » -> `light-armor`, « Tool: Thieves' Tools » -> `tool-thieves-tools`). */
export function cleDeMaitrise(nom: string): string {
  const outil = /^Tool:\s*/i.test(nom);
  const slug = nom
    .replace(/^Tool:\s*/i, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/'/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return outil ? `tool-${slug}` : slug;
}

export function classeDepuisSesBlocs(bases: ClassBasicsBlockData, incantation: Pick<SpellcastingProgressionBlockData, "ability"> | undefined): ClasseDuMoteur {
  const noms = [...(bases.armor_proficiencies ?? []), ...(bases.weapon_proficiencies ?? [])];
  // Un outil écrit à la main (« Thieves' Tools ») prend la clé d'outil du SRD, comme « Tool: Thieves' Tools ».
  const outils = (bases.tool_proficiencies ?? []).map((name) => ({ key: cleDeMaitrise(/^Tool:/i.test(name) ? name : `Tool: ${name}`), name }));
  return {
    hitDie: bases.hit_die,
    savingThrowProficiencies: bases.saving_throw_proficiencies.filter(estCarac),
    proficiencies: [...noms.map((name) => ({ key: cleDeMaitrise(name), name })), ...outils],
    spellAbility: estCarac(incantation?.ability) ? incantation.ability : null,
    skillChoices: bases.skill_choices ? [{ count: bases.skill_choices.count, options: [...bases.skill_choices.options] }] : null,
  };
}
