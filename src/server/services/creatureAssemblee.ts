import "server-only";
import { estUnAge, pieceDAge } from "@/src/core/rules/ageDeCreature";
import { assembler, lireLaCleDAssemblage, type CreatureEnBlocs, type FicheDAssemblage } from "@/src/core/rules/assemblerCreature";
import { blocDeLUnique, type RecetteUnique } from "@/src/core/rules/creatureUnique";
import { nomDeLUnique } from "@/src/i18n/creatureUniqueFr";
import { blocSansClasse } from "@/src/core/rules/creatureSansClasse";
import type { ActionsBlockData, BlockType, DescriptionBlockData, LegendaryActionsBlockData, StatBlockBlockData, TraitsBlockData } from "@/src/core/schemas/rule-blocks";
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
  // V5-46 : sa première phrase est ce qu'on en voit au premier regard.
  const vue = (fiche!.blocksByType.get("description") as DescriptionBlockData | undefined)?.segments[0]?.text;
  return { ...piece, key, name: fiche!.name ?? key, ...(vue ? { vue } : {}), ...(traits ? { traits } : {}), ...(actions ? { actions } : {}), ...(legendary ? { legendary } : {}) };
}

/** V5-45 — la fiche d'une créature unique, tirée tout entière de sa clé. Aucune lecture : elle ne vient d'aucun ruleset. */
export function ficheDeLUnique(cle: string, recette: RecetteUnique, p: { sansClasses: boolean; isOfficialBase: boolean }): RuleEntryDetail {
  const c = blocDeLUnique(recette);
  const blocs: [BlockType, unknown][] = [["stat_block", p.sansClasses ? blocSansClasse(c.bloc, c.actions) : c.bloc], ["traits", c.traits], ["actions", c.actions]];
  const nom = nomDeLUnique(recette);
  return {
    id: cle, entryKey: cle, entryType: "monster", name: nom[0]!.toUpperCase() + nom.slice(1), sourceAttribution: null,
    blocks: blocs.filter(([, data]) => data !== undefined).map(([type, data], i) => ({ id: `unique:${type}`, blockType: type, display: DEFAULT_BLOCK_DISPLAY[type], data, displayOrder: i })),
    missingBlocks: [], outgoingRefs: [], incomingRefs: [], modifiedBlockTypes: [], personalReference: false, isHomebrew: false, houseVersion: false, isOfficialBase: p.isOfficialBase, tableRule: false, coverage: null,
  };
}

/** Les blocs de combat d'une fiche de créature ; `null` sans ses statistiques. */
export function blocsDeLaCreature(fiche: Pick<RuleEntryDetail, "blocks">): CreatureEnBlocs | null {
  const bloc = <T>(type: BlockType) => fiche.blocks.find((b) => b.blockType === type)?.data as T | undefined;
  const stat = bloc<StatBlockBlockData>("stat_block");
  if (!stat) return null;
  const actions = bloc<ActionsBlockData>("actions");
  const traits = bloc<TraitsBlockData>("traits");
  const legendaires = bloc<LegendaryActionsBlockData>("legendary_actions");
  return { bloc: stat, ...(actions ? { actions } : {}), ...(traits ? { traits } : {}), ...(legendaires ? { legendaires } : {}) };
}

/** La fiche assemblée à partir de celle de sa base ; `null` quand une pièce n'existe pas (ou plus) dans ce ruleset. */
export function ficheAssemblee(cle: string, base: RuleEntryDetail, recette: { base: string; pieces: readonly string[] }, fiches: ReadonlyMap<string, ResolvedEntryBlocks>): RuleEntryDetail | null {
  const blocs = blocsDeLaCreature(base);
  if (!blocs) return null;
  // V5-46 : un âge n'est pas une fiche du ruleset, il se calcule de la base.
  const connues = recette.pieces.flatMap((k) => (estUnAge(k) ? pieceDAge(k, recette.base, blocs) : pieceDuRuleset(k, fiches.get(k))) ?? []);
  if (connues.length !== recette.pieces.length) return null;
  const c = assembler(blocs, connues);
  // V5-43 : dans un jeu sans classes, la base arrive déjà avec son danger ; l'assemblage recompte le sien.
  const lu = blocs.bloc.danger ? blocSansClasse(c.bloc, c.actions, c.legendaires) : c.bloc;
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
