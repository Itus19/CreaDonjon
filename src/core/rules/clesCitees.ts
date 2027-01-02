import { zGiftBlockData, zOriginBlockData } from "../schemas/rule-blocks/birthBlocks";
import { zSkillBlockData } from "../schemas/rule-blocks/blocks";
import { zSpellCastingBlockData } from "../schemas/rule-blocks/spellBlocks";

/**
 * V5-49 — Les fiches qu'une fiche des règles sans classes cite par leur clé :
 * de quoi les nommer et les ouvrir sur la page de règle. Module PUR.
 */
export function clesCitees(blocks: readonly { blockType: string; data: unknown }[]): string[] {
  const cles = blocks.flatMap(({ blockType, data }): string[] => {
    switch (blockType) {
      case "skill": {
        const s = zSkillBlockData.safeParse(data).data;
        return s ? [...(s.weapons ?? []), ...(s.tools ?? []), ...(s.techniques ?? []).map((t) => t.feature), ...sortsEtElements(s.magic)] : [];
      }
      case "gift": {
        const g = zGiftBlockData.safeParse(data).data;
        return g ? [...(g.excludes ?? []), ...(g.caps ?? []).map((c) => c.skill), ...(g.learning ?? []).flatMap((l) => l.skills ?? [])] : [];
      }
      case "origin":
        return (zOriginBlockData.safeParse(data).data?.skills ?? []).flatMap((s) => ("skill" in s ? [s.skill] : "choose" in s ? (s.choose.skills ?? []) : []));
      case "spell_casting":
        return zSpellCastingBlockData.safeParse(data).data?.recipe?.skills ?? [];
      default:
        return [];
    }
  });
  return [...new Set(cles)];
}

function sortsEtElements(magic: NonNullable<ReturnType<typeof zSkillBlockData.parse>["magic"]> | undefined): string[] {
  switch (magic?.kind) {
    case "element":
      return [...(magic.mixes ?? []).map((m) => m.with), ...(magic.spells ?? [])];
    case "intention":
      return magic.spells ?? [];
    case "well":
      return (magic.apart ?? []).map((a) => a.spell);
    case "faith":
      return [...magic.common, ...Object.values(magic.domains).flat()];
    case "pact":
      return [...magic.common, ...Object.values(magic.natures).flat()];
    default:
      return [];
  }
}

