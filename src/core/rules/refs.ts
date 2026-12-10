import type { ClassProgressionBlockData } from "../schemas/rule-blocks/blocks";

/**
 * Mêmes valeurs que la contrainte `ref_kind` de `ruleset_entry_refs`
 * (SCHEMA.md §9.3) — dupliquées ici plutôt qu'importées depuis une migration
 * SQL, qu'aucun module TypeScript ne peut lire.
 */
export const REF_KINDS = [
  "uses_rule",
  "applies_condition",
  "damage_type",
  "requires",
  "replaces",
  "see_also",
  "part_of",
  "grants",
] as const;
export type RefKind = (typeof REF_KINDS)[number];

export interface DerivedRef {
  target_key: string;
  ref_kind: RefKind;
  path: string;
}

/** Forme minimale d'un bloc necessaire a l'extraction — pas le type app complet (RuleEntryBlockView, EntryBlock), pour ne dependre d'aucun des deux. */
export interface RefExtractableBlock {
  block_type: string;
  data: unknown;
}

/**
 * Renvois déduits de la structure des blocs (SCHEMA.md §9.3) : jamais saisis
 * à la main, jamais reconstruits depuis du texte libre — un graphe entretenu
 * à la main diverge en trois semaines.
 *
 * Trois cas produisent un renvoi fiable, tous des champs structurés qui
 * portent une clé d'entrée stable : une colonne `grants` d'un
 * `class_progression` (une `feature` à un niveau donné) ; V4-57, les
 * aptitudes qu'une sous-classe cite (`subclass_features`) et les sorts qu'une
 * fiche donne d'office (`granted_spells`). Pas de renvoi vers une catégorie
 * qui n'a pas de fiche à elle (`Damage-Types`, `Magic-Schools`... voir
 * SKIPPED_CATEGORIES).
 */
export function extractDerivedRefs(blocks: RefExtractableBlock[]): DerivedRef[] {
  const refs: DerivedRef[] = [];

  for (const block of blocks) {
    // V4-57 (ADR 0155) : une sous-classe cite ses aptitudes ; une fiche cite les sorts qu'elle donne d'office.
    if (block.block_type === "subclass_features" || block.block_type === "granted_spells") {
      const champ = block.block_type === "subclass_features" ? "features" : "spells";
      const cle = block.block_type === "subclass_features" ? "feature" : "key";
      const liste = (block.data as Record<string, unknown> | null)?.[champ];
      if (!Array.isArray(liste)) continue;
      liste.forEach((item, i) => {
        const target = item && typeof item === "object" ? (item as Record<string, unknown>)[cle] : undefined;
        if (typeof target === "string") refs.push({ target_key: target, ref_kind: "grants", path: `blocks.${block.block_type}.${champ}[${i}]` });
      });
      continue;
    }
    if (block.block_type !== "class_progression") continue;
    const data = block.data as ClassProgressionBlockData;
    const grantsColumns = data.columns.filter((c) => c.kind === "grants");
    if (grantsColumns.length === 0) continue;

    for (const col of grantsColumns) {
      for (const row of data.rows) {
        const grants = row[col.key];
        if (!Array.isArray(grants)) continue;

        grants.forEach((grant, i) => {
          const feature =
            grant && typeof grant === "object" ? (grant as { feature?: unknown }).feature : undefined;
          if (typeof feature !== "string") return;
          refs.push({
            target_key: feature,
            ref_kind: "grants",
            path: `blocks.class_progression.rows[${String(row.level)}].${col.key}[${i}]`,
          });
        });
      }
    }
  }

  return refs;
}
