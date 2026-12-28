/**
 * V4-197 (Briseur de sorts, Abjurateur 10) — deux marques de fiche, par la clé du sort :
 * - `spell_check_proficiency.<sort>` : le bonus de maîtrise s'ajoute au test de caractéristique du sort (Dissipation
 *   de la magie : le test d'incantation contre 10 + le niveau du sort à finir) ;
 * - `spell_slot_kept_on_fail.<sort>` : lancé avec un emplacement, le sort qui ne parvient à contrer ou à finir aucun sort
 *   ne dépense pas cet emplacement.
 * Pur : l'appelant lit les modificateurs de la fiche et écrit l'emplacement rendu.
 */

export const TEST_DE_SORT_MAITRISE = "spell_check_proficiency.";
export const EMPLACEMENT_GARDE_SI_ECHEC = "spell_slot_kept_on_fail.";

type Marque = { target: string };

export function maitriseAuTestDuSort(modifiers: readonly Marque[], spellKey: string, maitrise: number): number {
  return modifiers.some((m) => m.target === `${TEST_DE_SORT_MAITRISE}${spellKey}`) ? maitrise : 0;
}

export function emplacementGardeSiEchec(modifiers: readonly Marque[], spellKey: string): boolean {
  return modifiers.some((m) => m.target === `${EMPLACEMENT_GARDE_SI_ECHEC}${spellKey}`);
}

/**
 * L'emplacement rendu : un ordinaire de ce niveau s'il en a été dépensé, sinon un de pacte à ce niveau ; `null` si rien
 * n'est à rendre (Mémoire magique l'a déjà épargné, ou le compte est à zéro).
 */
export function emplacementRendu(
  etat: { spell_slots_used: Readonly<Record<string, number>>; pact_slots_used: number },
  niveau: number,
  pacte: { slotLevel: number } | null,
): { spell_slots_used: Record<string, number> } | { pact_slots_used: number } | null {
  const ordinaires = etat.spell_slots_used[String(niveau)] ?? 0;
  if (ordinaires > 0) return { spell_slots_used: { ...etat.spell_slots_used, [String(niveau)]: ordinaires - 1 } };
  if (pacte && pacte.slotLevel === niveau && etat.pact_slots_used > 0) return { pact_slots_used: etat.pact_slots_used - 1 };
  return null;
}

/** Ce que la fin d'effets d'un sort doit savoir pour garder son emplacement (rien si le sort n'est pas marqué ou sans emplacement). */
export function emplacementGardePour(
  ctx: { sheet: { features: readonly { modifiers: readonly Marque[] }[]; spellcasting?: { pactSlots?: { slotLevel: number } } | null } },
  spellKey: string,
  slotLevel: number,
): { emplacementGarde?: { niveau: number; pacte: { slotLevel: number } | null } } {
  if (slotLevel <= 0 || !emplacementGardeSiEchec(ctx.sheet.features.flatMap((f) => f.modifiers), spellKey)) return {};
  return { emplacementGarde: { niveau: slotLevel, pacte: ctx.sheet.spellcasting?.pactSlots ?? null } };
}
