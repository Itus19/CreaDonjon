import type { DurableEffect, EffectPayload } from "../schemas/rule-blocks/effectVocabulary";
import type { EffectNode } from "./triggers";
import { ABILITIES, type Ability } from "./abilities";
import { normalizeForMatching } from "../linker/normalize";

/**
 * V4-195 (Glyphe de garde) — le glyphe à sort, en fonctions PURES. Le lanceur range dans le glyphe un sort préparé
 * du 3e niveau au plus (et pas au-dessus de l'emplacement du glyphe) en le lançant avec lui ; quand le glyphe se
 * déclenche, le sort rangé joue sur la créature qui l'a déclenché, avec les chiffres du lanceur figés à la pose (DD,
 * bonus d'attaque, niveau). Il ne demande pas de Concentration : il prend fin à la fin de sa durée.
 */

export const NIVEAU_MAX_DU_SORT_RANGE = 3;

/** Le sort rangé est-il admis ? Un sort (pas un sort mineur), du 3e niveau au plus, pas au-dessus de l'emplacement du glyphe. */
export function sortRangeAdmis(niveauDuSort: number, emplacementDuGlyphe: number): boolean {
  return niveauDuSort >= 1 && niveauDuSort <= NIVEAU_MAX_DU_SORT_RANGE && niveauDuSort <= emplacementDuGlyphe;
}

/** La charge du sort rangé pour le moteur du piège : ses effets sur la cible (qui déclenche), sans Concentration. */
export function chargeDuSortRange(payload: Pick<EffectPayload, "effects" | "durable_effects">): { effects: EffectNode[]; durableEffects: DurableEffect[]; carac: Ability | null } {
  const durableEffects = (payload.durable_effects ?? []).map((d) => ({ ...d, concentration: false }));
  let carac: Ability | null = null;
  const chercher = (noeuds: readonly EffectNode[]) => {
    for (const n of noeuds) {
      if (carac) return;
      if (n.action === "saving_throw" && (ABILITIES as readonly string[]).includes(n.ability)) carac = n.ability as Ability;
    }
  };
  chercher(payload.effects);
  return { effects: [...payload.effects], durableEffects, carac };
}

/** Le sort que la phrase range dans le glyphe, parmi ceux du lanceur (nom en toutes lettres) ; `null` : aucun. */
export function sortRangeDansLaPhrase<T extends { key: string; nom: string; niveau: number }>(texte: string, sorts: readonly T[]): T | null {
  const t = ` ${normalizeForMatching(texte)} `;
  const nommes = sorts.filter((s) => s.nom.trim().length > 2 && t.includes(` ${normalizeForMatching(s.nom)} `));
  return nommes.sort((a, b) => b.nom.length - a.nom.length)[0] ?? null;
}
