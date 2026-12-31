import "server-only";
import { assembler, lireLaCleDAssemblage, type CreatureEnBlocs, type FicheDAssemblage } from "@/src/core/rules/assemblerCreature";
import { blocSansClasse } from "@/src/core/rules/creatureSansClasse";
import type { ActionsBlockData, BlockType, LegendaryActionsBlockData, StatBlockBlockData, TraitsBlockData } from "@/src/core/schemas/rule-blocks";
import { DEFAULT_BLOCK_DISPLAY } from "@/src/core/schemas/rule-blocks/blockDisplay";
import type { CreatureTemplateBlockData } from "@/src/core/schemas/rule-blocks/creatureTemplate";
import { nomDeLAssemblage } from "@/src/i18n/creatureAssembleeFr";
import type { ResolvedEntryBlocks, RuleEntryBlockView, RuleEntryDetail } from "@/src/server/services/rules";

/**
 * V5-44 (`specs/regles-sans-classes.md` §9) — la fiche d'une créature assemblée.
 * Sa clé est sa recette (`wolf--gabarit-ancien--elite-enflamme`) : rien n'est écrit en base, le bloc se
 * refait à chaque lecture de la fiche. Coût : la fiche de sa base, et une
 * lecture groupée des pièces.
 */
export { lireLaCleDAssemblage };

/** La pièce telle que le ruleset l'écrit ; `null` si sa fiche manque ou n'en est pas une. */
export function pieceDuRuleset(key: string, fiche: ResolvedEntryBlocks | undefined): FicheDAssemblage | null {
  const piece = fiche?.blocksByType.get("creature_template") as CreatureTemplateBlockData | undefined;
  if (!piece) return null;
  const actions = (fiche!.blocksByType.get("actions") as ActionsBlockData | undefined)?.actions;
  const traits = (fiche!.blocksByType.get("traits") as TraitsBlockData | undefined)?.traits;
  const legendary = fiche!.blocksByType.get("legendary_actions") as LegendaryActionsBlockData | undefined;
  return { ...piece, key, name: fiche!.name ?? key, ...(traits ? { traits } : {}), ...(actions ? { actions } : {}), ...(legendary ? { legendary } : {}) };
}

/** La fiche assemblée à partir de celle de sa base ; `null` quand une pièce n'existe pas (ou plus) dans ce ruleset. */
export function ficheAssemblee(cle: string, base: RuleEntryDetail, pieces: readonly (FicheDAssemblage | null)[]): RuleEntryDetail | null {
  const connues = pieces.filter((p): p is FicheDAssemblage => p !== null);
  const bloc = <T>(type: BlockType) => base.blocks.find((b) => b.blockType === type)?.data as T | undefined;
  const stat = bloc<StatBlockBlockData>("stat_block");
  if (!stat || connues.length !== pieces.length) return null;
  const actions = bloc<ActionsBlockData>("actions");
  const traits = bloc<TraitsBlockData>("traits");
  const legendaires = bloc<LegendaryActionsBlockData>("legendary_actions");
  const c: CreatureEnBlocs = assembler({ bloc: stat, ...(actions ? { actions } : {}), ...(traits ? { traits } : {}), ...(legendaires ? { legendaires } : {}) }, connues);
  // V5-43 : dans un jeu sans classes, la base arrive déjà avec son danger ; l'assemblage recompte le sien.
  const lu = stat.danger ? blocSansClasse(c.bloc, c.actions, c.legendaires) : c.bloc;
  const nouveaux: Partial<Record<BlockType, unknown>> = { stat_block: lu, traits: c.traits, actions: c.actions, legendary_actions: c.legendaires };
  const ajoutes = (Object.entries(nouveaux) as [BlockType, unknown][])
    .filter(([type, data]) => data !== undefined && !base.blocks.some((b) => b.blockType === type))
    .map(([type, data], i): RuleEntryBlockView => ({ id: `assemblage:${type}`, blockType: type, display: DEFAULT_BLOCK_DISPLAY[type], data, displayOrder: Math.max(0, ...base.blocks.map((b) => b.displayOrder)) + 1 + i }));
  return {
    ...base,
    id: cle,
    entryKey: cle,
    name: nomDeLAssemblage(base.name, connues.map((p) => p.epithet)),
    blocks: [...base.blocks.map((b) => (nouveaux[b.blockType] ? { ...b, data: nouveaux[b.blockType] } : b)), ...ajoutes],
    // Elle n'a ni version maison ni ligne à elle : rien ne s'y modifie, on modifie sa base ou ses pièces.
    isHomebrew: false,
    houseVersion: false,
    modifiedBlockTypes: [],
    incomingRefs: [],
  };
}
