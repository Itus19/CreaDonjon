import type { SubclassSpellcastingBlockData } from "@/src/core/schemas/rule-blocks";

/**
 * V4-63, PR 3 — l'incantation d'une sous-classe (`subclass_spellcasting`,
 * V3.1-206 et V3.1-211) en brouillon d'écran : les nombres en texte, comme
 * on les tape. Repris de l'ancien formulaire de sous-classe (retiré) : la
 * caractéristique, le poids au multiclassage, la liste où choisir, et la
 * table d'emplacements par niveau de CLASSE, où seules les lignes qui
 * changent figurent (la dernière atteinte vaut).
 */

export type Carac = SubclassSpellcastingBlockData["ability"];
export type Fraction = SubclassSpellcastingBlockData["caster_weight"]["fraction"];

export interface LigneDIncantation {
  level: string;
  counts: string[];
  cantrips: string;
  prepared: string;
}

export interface IncantationDraft {
  ability: Carac;
  fraction: Fraction;
  colonnes: number;
  spellList: string;
  rows: LigneDIncantation[];
}

const COLONNES_MIN = 4;

export function incantationVersBrouillon(d: SubclassSpellcastingBlockData): IncantationDraft {
  const colonnes = Math.max(COLONNES_MIN, ...d.slots.map((r) => r.counts.length));
  return {
    ability: d.ability,
    fraction: d.caster_weight.fraction,
    colonnes,
    spellList: d.spell_list ?? "",
    rows: d.slots.map((r) => ({
      level: String(r.level),
      counts: Array.from({ length: colonnes }, (_, i) => (r.counts[i] === undefined ? "" : String(r.counts[i]))),
      cantrips: r.cantrips === undefined ? "" : String(r.cantrips),
      prepared: r.prepared === undefined ? "" : String(r.prepared),
    })),
  };
}

function entier(texte: string): number | undefined {
  if (texte.trim() === "") return undefined;
  const n = Number(texte);
  return Number.isInteger(n) && n >= 0 ? n : Number.NaN;
}

/**
 * Le bloc écrit d'après le brouillon, ou ce qui l'en empêche. Les zéros de fin
 * d'une ligne tombent ; une ligne qui ne change que le budget de sorts garde
 * les emplacements de la ligne d'avant ; le poids au multiclassage arrondit
 * comme en 2024 (le tiers à l'inférieur, la moitié au supérieur).
 */
export function incantationDuBrouillon(b: IncantationDraft): { data: SubclassSpellcastingBlockData | null; erreurs: string[] } {
  const erreurs: string[] = [];
  const lues = b.rows.map((r) => {
    const level = entier(r.level);
    if (level === undefined || Number.isNaN(level) || level < 1 || level > 20) erreurs.push(`Niveau de classe invalide : « ${r.level} » (de 1 à 20).`);
    const counts = r.counts.map((c) => entier(c) ?? 0);
    const cantrips = entier(r.cantrips);
    const prepared = entier(r.prepared);
    if (counts.some((c) => Number.isNaN(c) || c > 9) || [cantrips, prepared].some((n) => n !== undefined && Number.isNaN(n))) erreurs.push(`Nombre invalide au niveau ${r.level}.`);
    while (counts.length > 0 && counts[counts.length - 1] === 0) counts.pop();
    return { level: level ?? 0, counts, ...(cantrips !== undefined ? { cantrips } : {}), ...(prepared !== undefined ? { prepared } : {}) };
  });
  if (erreurs.length > 0) return { data: null, erreurs };
  const triees = lues.sort((x, y) => x.level - y.level);
  const slots: typeof triees = [];
  for (const r of triees) {
    const budget = r.cantrips !== undefined || r.prepared !== undefined;
    if (r.counts.length === 0 && !budget) continue;
    slots.push(r.counts.length === 0 ? { ...r, counts: [...(slots[slots.length - 1]?.counts ?? [])] } : r);
  }
  if (!slots.some((r) => r.counts.length > 0)) return { data: null, erreurs: ["Donne au moins un emplacement de sort."] };
  return {
    data: {
      ability: b.ability,
      caster_weight: { fraction: b.fraction, rounding: b.fraction === "half" ? "up" : "down" },
      ...(b.spellList ? { spell_list: b.spellList } : {}),
      slots,
    },
    erreurs: [],
  };
}
