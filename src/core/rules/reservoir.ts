/**
 * V4-197 (Égide arcanique) — un réservoir de points qui prend les dégâts à la place de son porteur.
 *
 * Ses points restants sont un état (comme les PV courants), jamais une valeur dérivée : ils vivent dans les usages de
 * l'état de jeu (`runtime_state.resources`) sous la clé `reservoir:<règle>`. Son maximum, lui, se calcule à chaque
 * fois qu'on le remplit (la formule de l'effet `fill_reservoir`, avec les nombres du porteur). Un repos long le vide.
 * Pur.
 */

export const PREFIXE_RESERVOIR = "reservoir:";

/** Le libellé générique de la table et du récit (pas de nom d'aptitude du manuel). */
export const LIBELLE_RESERVOIR = "Sa garde magique";

/** Le réservoir que portent ces usages (le premier qui a encore des points), ou `undefined` (aucun usage lu non plus). */
export function reservoirDesUsages(usages: Readonly<Record<string, number>> | undefined): { key: string; restant: number; label: string } | undefined {
  for (const [key, v] of Object.entries(usages ?? {})) if (key.startsWith(PREFIXE_RESERVOIR) && v > 0) return { key, restant: v, label: LIBELLE_RESERVOIR };
  return undefined;
}

/** Les usages après un repos long : les réservoirs tombent (le porteur devra le recréer). */
export function sansLesReservoirs(usages: Readonly<Record<string, number>>): Record<string, number> {
  return Object.fromEntries(Object.entries(usages).filter(([k]) => !k.startsWith(PREFIXE_RESERVOIR)));
}

/** Le remplir : `set` le pose à `montant`, `add` l'augmente ; jamais au-delà de `max`, jamais sous 0. */
export function remplirLeReservoir(actuel: number, p: { mode: "set" | "add"; montant: number; max: number }): number {
  const vise = p.mode === "set" ? p.montant : actuel + p.montant;
  return Math.max(0, Math.min(p.max, vise));
}
