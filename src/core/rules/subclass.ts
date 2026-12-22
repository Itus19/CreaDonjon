import type { FeatureSpell } from "./sheet";
import type { GrantedSpellData } from "../schemas/rule-blocks/choices";
import type { SubclassFeatureRef, SubclassFeaturesBlockData } from "../schemas/rule-blocks/blocks";
import { slugify } from "../slug/slug";

/**
 * Les aptitudes d'une sous-classe (V4-57, ADR 0155). Le bloc
 * `subclass_features` ne porte que des renvois `{feature, level}` vers des
 * fiches `feature`, comme la colonne `features` d'une table de classe ; le
 * nom, le texte et la mécanique vivent sur la fiche de l'aptitude.
 * Avant V4-57 (V3.1-117, ADR 0046), les aptitudes y étaient écrites en
 * ligne : `subclassFeaturesV1ToV2` relit cette forme.
 */

/**
 * Identifiant stable d'une aptitude d'après son nom (« Elemental Affinity » →
 * `elemental-affinity`). V3.1-202 : les accents sont retirés avant le reste
 * (`slugify`), au lieu de couper le mot (« Magie envoûtante » →
 * `magie-envoutante`).
 */
export function subclassFeatureSlug(name: string): string {
  return slugify(name);
}

/**
 * La clé de la fiche d'une aptitude de sous-classe personnelle ou maison :
 * `<sous-classe>-<identifiant>` (V3.1-163, V3.1-202). Les aptitudes du SRD
 * gardent la clé de l'import (`life-preserve-life`).
 */
export function subclassFeatureEntryKey(subclassKey: string, featureName: string): string {
  return `${subclassKey}-${subclassFeatureSlug(featureName)}`;
}

/**
 * La clé des choix d'une aptitude de sous-classe, telle qu'elle est stockée
 * sur les personnages depuis V3.1-117 : `<sous-classe>.<identifiant du nom>`.
 * Les clés stockées ne changent jamais (`specs/editeur-de-fiche.md` §3) :
 * une aptitude de sous-classe garde donc cette clé, même devenue une fiche.
 * `baseName` est le nom de la fiche AVANT traduction.
 */
export function subclassChoiceKey(subclassKey: string, baseName: string): string {
  return `${subclassKey}.${subclassFeatureSlug(baseName)}`;
}

/** Les renvois atteints au niveau de classe `classLevel`. */
export function subclassFeatureRefsUpTo(block: SubclassFeaturesBlockData | undefined, classLevel: number): SubclassFeatureRef[] {
  return (block?.features ?? []).filter((f) => f.level <= classLevel);
}

/** Les colonnes propres de la sous-classe, par niveau de classe, prêtes à fusionner dans la progression de sa classe (`column.<clé>`). */
export function subclassProgression(block: SubclassFeaturesBlockData | undefined): Record<number, Record<string, number>> {
  const out: Record<number, Record<string, number>> = {};
  for (const row of block?.rows ?? []) out[row.level] = { ...(out[row.level] ?? {}), ...row.values };
  return out;
}

/** Fusionne deux progressions (classe, puis sous-classe) ; la sous-classe n'écrase jamais une colonne de la classe. */
export function mergeProgressions(
  classe: Record<number, Record<string, number>> | undefined,
  sousClasse: Record<number, Record<string, number>>
): Record<number, Record<string, number>> | undefined {
  if (Object.keys(sousClasse).length === 0) return classe;
  const out: Record<number, Record<string, number>> = {};
  for (const [lvl, cols] of Object.entries(classe ?? {})) out[Number(lvl)] = { ...cols };
  for (const [lvl, cols] of Object.entries(sousClasse)) out[Number(lvl)] = { ...cols, ...(out[Number(lvl)] ?? {}) };
  return out;
}

/** Les sorts d'un bloc `granted_spells`, pour une fiche accordée par `classKey` (niveau de classe) ou sans classe (niveau de personnage). */
export function grantedFeatureSpells(spells: readonly GrantedSpellData[], classKey: string | undefined): FeatureSpell[] {
  return spells.map((s) => ({
    key: s.key,
    atLevel: s.at_level ?? 1,
    ...(classKey ? { classKey } : {}),
    alwaysPrepared: s.always_prepared === true,
    ...(s.free_cast ? { freeCast: s.free_cast } : {}),
    ...(s.ability ? { ability: s.ability } : {}),
    ...(s.in_wild_shape ? { inWildShape: true as const } : {}),
    ...(s.ritual_only ? { ritualOnly: true as const } : {}),
    ...(s.while_holding ? { whileHolding: `${s.while_holding.rule}:${s.while_holding.effect}` } : {}),
  }));
}

/**
 * Relecture v1 → v2. La forme 1 écrivait chaque aptitude en ligne ; la forme
 * 2 la cite par la clé de sa fiche, `<sous-classe>-<identifiant du nom>`. La
 * clé de la sous-classe se lit dans son bloc brut (`custom_table`, champ
 * `index`), seul témoin disponible ici ; sans lui, refus nommé. Les données
 * déjà en forme 2 (l'import n'écrit pas `schema_version`) passent telles
 * quelles. La mécanique en ligne n'est pas reprise : le script de V4-57
 * l'a portée sur les fiches d'aptitude.
 */
export function subclassFeaturesV1ToV2(data: unknown, siblings: ReadonlyMap<string, unknown>): unknown {
  const features = (data as { features?: unknown } | null)?.features;
  if (!Array.isArray(features)) return data;
  if (features.every((f) => typeof (f as { feature?: unknown })?.feature === "string")) return data;
  const index = indexDuBlocBrut(siblings.get("custom_table"));
  if (!index) throw new Error("aptitudes en ligne sans clé de sous-classe pour les citer");
  return {
    features: features.map((f) => {
      const { name, level } = f as { name?: unknown; level?: unknown };
      if (typeof name !== "string" || typeof level !== "number") throw new Error("aptitude en ligne sans nom ni niveau");
      return { feature: subclassFeatureEntryKey(index, name), level };
    }),
  };
}

function indexDuBlocBrut(customTable: unknown): string | undefined {
  const rows = (customTable as { rows?: unknown } | null)?.rows;
  if (!Array.isArray(rows)) return undefined;
  const row = rows.find((r) => (r as { field?: unknown })?.field === "index") as { value?: unknown } | undefined;
  return typeof row?.value === "string" && row.value !== "" ? row.value : undefined;
}

/**
 * V3.1-199 — la table de progression d'une classe du SRD liste aussi les
 * aptitudes de sa sous-classe d'exemple (le Barde : `lore-cutting-words`,
 * Collège du Savoir). Une telle aptitude (`source_raw.subclass.index`) ne
 * revient qu'au personnage qui a choisi CETTE sous-classe.
 */
export function belongsToAnotherSubclass(sourceRaw: unknown, chosenSubclass: string | undefined): boolean {
  if (typeof sourceRaw !== "object" || sourceRaw === null) return false;
  const sub = (sourceRaw as { subclass?: unknown }).subclass;
  if (typeof sub !== "object" || sub === null) return false;
  const index = (sub as { index?: unknown }).index;
  return typeof index === "string" && index !== chosenSubclass;
}
