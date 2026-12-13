/**
 * V4-90 — Les effets simultanés (SRD 5.2.1, « Effets simultanés ») : quand
 * plusieurs choses arrivent au même moment du tour d'une créature, la
 * personne qui la contrôle choisit l'ordre. Fonction PURE.
 *
 * Sans choix (le solo ne le demande pas, un PNJ ne choisit pas), un ordre
 * FIXE et documenté, celui qu'une personne prendrait le plus souvent pour sa
 * créature : d'abord ce qui soigne, puis le reste, chacun dans l'ordre où il
 * a été posé (le plus ancien d'abord). Les effets de chaque tour du porteur
 * passent avant les zones où il commence ou finit son tour (`zonesALaTable.ts`).
 */

export function ordreDesEffetsSimultanes<T>(
  effets: readonly T[],
  p: {
    /** La clé d'un effet, pour le choix. */
    cle: (e: T) => string;
    soigne: (e: T) => boolean;
    /** L'ordre choisi par qui contrôle la créature : ces clés d'abord, dans cet ordre ; le reste suit l'ordre fixe. */
    choix?: readonly string[];
  },
): T[] {
  const choisis = (p.choix ?? []).flatMap((c) => effets.filter((e) => p.cle(e) === c));
  const reste = effets.filter((e) => !choisis.includes(e));
  return [...choisis, ...reste.filter((e) => p.soigne(e)), ...reste.filter((e) => !p.soigne(e))];
}
