import type { SpellcastingBlockData } from "../schemas/blocks/spellcasting";

/**
 * V3.2-219 — le grimoire du magicien (SRD 2024, Wizard > Spellcasting) :
 * six sorts de niveau 1 au grimoire au niveau 1, deux de plus par niveau ;
 * parmi eux, une liste de sorts préparés (le budget de la classe) qui change
 * après un repos long. Les sorts du grimoire portent `origin: "spellbook"`
 * dans le bloc `spellcasting` ; les sorts mineurs restent `origin: "class"`.
 * Pur.
 */

/** Les classes qui préparent leurs sorts depuis un grimoire. Une seule dans le SRD. */
export const SPELLBOOK_CLASSES: ReadonlySet<string> = new Set(["wizard"]);

/** La clé que le repos long met dans `choices_to_refresh` : la liste des préparés peut changer. */
export const PREPARED_SPELLS_REFRESH_KEY = "spellcasting:prepared";

/** Combien de sorts au grimoire à ce niveau de magicien : 6, puis 2 par niveau gagné. */
export function spellbookSize(wizardLevel: number): number {
  return wizardLevel < 1 ? 0 : 6 + 2 * (wizardLevel - 1);
}

function cleDe(k: SpellcastingBlockData["known"][number]): string | null {
  return k.ref.kind === "rule" ? k.ref.key : null;
}

/** Les clés des sorts du grimoire. */
export function spellbookKeys(sc: Pick<SpellcastingBlockData, "known"> | undefined): string[] {
  return (sc?.known ?? []).filter((k) => k.origin === "spellbook").map(cleDe).filter((k): k is string => k !== null);
}

export function hasSpellbook(sc: Pick<SpellcastingBlockData, "known"> | undefined): boolean {
  return spellbookKeys(sc).length > 0;
}

/** V4-129 — la clé que le repos court met dans `choices_to_refresh` pour la Mémorisation de sort : un seul échange. */
export const MEMORIZE_REFRESH_KEY = "spellcasting:memorize";

/**
 * V4-129 — Mémorisation de sort : après un repos court, un seul sort préparé
 * du grimoire est remplacé par un autre du grimoire (ou rien ne change). Le
 * reste (grimoire, doublons, budget) se vérifie par `checkPreparation`.
 */
export function checkMemorisation(p: { spellcasting: Pick<SpellcastingBlockData, "known" | "prepared">; prepared: readonly string[] }): boolean {
  const grimoire = new Set(spellbookKeys(p.spellcasting));
  const avant = new Set(p.spellcasting.prepared.filter((k) => grimoire.has(k)));
  const apres = new Set(p.prepared);
  const retires = [...avant].filter((k) => !apres.has(k)).length;
  const ajoutes = [...apres].filter((k) => !avant.has(k)).length;
  return retires <= 1 && ajoutes <= 1 && apres.size <= avant.size;
}

export type PreparationRefusal = "not_in_spellbook" | "too_many" | "duplicate" | "bad_cantrip";

/**
 * La nouvelle liste de préparés, contrôlée : chaque sort vient du grimoire,
 * sans doublon, au plus `budget`. Les autres préparés (sorts mineurs, sorts
 * d'une autre origine) restent tels quels.
 *
 * `cantripSwap` (« à la fin d'un repos long, vous pouvez remplacer un de vos
 * sorts mineurs par un autre sort mineur de magicien ») : `from` est un sort
 * mineur connu hors grimoire, `to` un sort mineur de la liste du magicien
 * pas encore connu. `meta` dit le niveau et les listes de ces deux sorts (lus
 * par le serveur, jamais envoyés par le client).
 */
export function checkPreparation(p: {
  spellcasting: Pick<SpellcastingBlockData, "known" | "prepared">;
  prepared: readonly string[];
  budget: number;
  cantripSwap?: { from: string; to: string } | null;
  meta?: Readonly<Record<string, { level: number; lists: readonly string[] }>>;
  spellList?: string;
}): { ok: true; known: SpellcastingBlockData["known"]; prepared: string[] } | { ok: false; reason: PreparationRefusal } {
  const grimoire = new Set(spellbookKeys(p.spellcasting));
  if (new Set(p.prepared).size !== p.prepared.length) return { ok: false, reason: "duplicate" };
  if (p.prepared.some((k) => !grimoire.has(k))) return { ok: false, reason: "not_in_spellbook" };
  if (p.prepared.length > p.budget) return { ok: false, reason: "too_many" };

  let known = [...p.spellcasting.known];
  let autres = p.spellcasting.prepared.filter((k) => !grimoire.has(k));
  const swap = p.cantripSwap;
  if (swap) {
    const de = p.meta?.[swap.from];
    const vers = p.meta?.[swap.to];
    const connu = known.find((k) => cleDe(k) === swap.from && k.origin !== "spellbook");
    const dejaConnu = known.some((k) => cleDe(k) === swap.to);
    const bonneListe = p.spellList !== undefined && (vers?.lists.includes(p.spellList) ?? false);
    if (!connu || de?.level !== 0 || vers?.level !== 0 || dejaConnu || !bonneListe) return { ok: false, reason: "bad_cantrip" };
    known = known.map((k) => (k === connu ? { ...k, ref: { kind: "rule" as const, key: swap.to } } : k));
    autres = autres.map((k) => (k === swap.from ? swap.to : k));
  }
  return { ok: true, known, prepared: [...autres, ...p.prepared] };
}
