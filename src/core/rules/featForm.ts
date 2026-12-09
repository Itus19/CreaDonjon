import { FEAT_CATEGORIES, prerequisitesV1ToV2 } from "../schemas/rule-blocks/featBlocks";
import { featAbilityIncrease } from "./personalRulesImport";

/**
 * V4-56 — remettre dans la forme de V4-56 une fiche de don écrite avant lui,
 * hors de l'import SRD (qui réécrit l'officiel lui-même) : fiches du ruleset
 * personnel, fiches maison, versions maison. Pure : le script
 * `scripts/convertir-fiches-de-don-v4-56.ts` lit la base et écrit ce qu'elle rend.
 *
 * - `prerequisites` v1 (textes) → v2 (conditions) ;
 * - un don qui n'a pas de bloc `feat` le reçoit, d'après `source_raw.type` ;
 * - un don du Manuel saisi (`source_raw.ability_increase`) sans bloc `choices`
 *   reçoit sa hausse de caractéristique en brique.
 */

export interface FeatRow {
  block_type: string;
  schema_version?: number;
  data: unknown;
}

export interface FeatUpgrade {
  /** Blocs existants à réécrire (par position dans la liste reçue). */
  updates: { index: number; data: unknown; schema_version: number }[];
  /** Blocs à ajouter à la fiche. */
  inserts: { block_type: string; label: string; layout: string; data: unknown; display_order: number }[];
  /** Ce qui n'a pas pu être converti, laissé intact. */
  errors: string[];
}

function categoryOf(sourceRaw: unknown): string | null {
  const type = sourceRaw && typeof sourceRaw === "object" ? (sourceRaw as { type?: unknown }).type : undefined;
  return typeof type === "string" && (FEAT_CATEGORIES as readonly string[]).includes(type) ? type : null;
}

export function upgradeFeatEntry(sourceRaw: unknown, rows: readonly FeatRow[]): FeatUpgrade {
  const out: FeatUpgrade = { updates: [], inserts: [], errors: [] };
  rows.forEach((row, index) => {
    if (row.block_type !== "prerequisites" || (row.schema_version ?? 1) >= 2) return;
    try {
      out.updates.push({ index, data: prerequisitesV1ToV2(row.data), schema_version: 2 });
    } catch (err) {
      out.errors.push(`prerequisites : ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  const category = categoryOf(sourceRaw);
  if (category === null) return out;
  const raw = sourceRaw as Record<string, unknown>;
  if (!rows.some((r) => r.block_type === "feat")) {
    out.inserts.push({ block_type: "feat", label: "Don", layout: "chips", data: { category, ...(raw.repeatable === true ? { repeatable: {} } : {}) }, display_order: 110 });
  }
  if (!rows.some((r) => r.block_type === "choices")) {
    const hausse = featAbilityIncrease(raw.ability_increase, category);
    if (hausse) out.inserts.push({ block_type: "choices", label: "Choix", layout: "key_values", data: { grants: [hausse] }, display_order: 160 });
  }
  return out;
}

/** La liste de blocs d'une surcharge (`add_entry`, `replace_entry`) remise en forme ; `null` : rien à changer. */
export function upgradeFeatBlockList(sourceRaw: unknown, blocks: readonly FeatRow[]): { blocks: FeatRow[] | null; errors: string[] } {
  const r = upgradeFeatEntry(sourceRaw, blocks);
  if (r.updates.length === 0 && r.inserts.length === 0) return { blocks: null, errors: r.errors };
  const next = blocks.map((b, i) => {
    const u = r.updates.find((x) => x.index === i);
    return u ? { ...b, data: u.data } : b;
  });
  for (const ins of r.inserts) next.push({ block_type: ins.block_type, data: ins.data });
  return { blocks: next, errors: r.errors };
}
