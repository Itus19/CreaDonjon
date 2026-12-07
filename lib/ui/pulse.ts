/**
 * V3.2-176 — quel élément pulse quand on clique. Pur (aucun accès au DOM
 * global) : `PulseAuClic.tsx` lui passe la cible de l'événement.
 */

/** Ce qui pulse : un bouton, un élément qui joue le rôle de bouton, ou un lien dessiné en pilule (charte §3). */
export const SELECTEUR_PULSE = 'button, [role="button"], a.rounded-full';

/** Le strict nécessaire d'un élément du DOM, pour tester sans navigateur. */
export interface ElementPulsable {
  closest(selecteur: string): ElementPulsable | null;
  matches(selecteur: string): boolean;
}

/**
 * L'élément à animer pour un clic sur `cible`, ou `null` : rien quand le clic
 * ne tombe pas dans un bouton, ni quand ce bouton est désactivé (il ne fera
 * rien, le pulse mentirait).
 */
export function cibleDuPulse<T extends ElementPulsable>(cible: T | null): T | null {
  const bouton = cible?.closest(SELECTEUR_PULSE) as T | null | undefined;
  if (!bouton) return null;
  if (bouton.matches(':disabled, [aria-disabled="true"]')) return null;
  return bouton;
}
