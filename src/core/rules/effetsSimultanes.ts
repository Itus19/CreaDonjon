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
 *
 * V4-183 (choix A de l'auteur) : la personne pose d'avance, pour son
 * personnage, une préférence lue à chaque fois, sans arrêter le combat :
 * soins d'abord (l'ordre fixe), dégâts d'abord, ou dans l'ordre d'arrivée.
 */

export const PREFERENCES_D_ORDRE = ["soins", "degats", "arrivee"] as const;
export type PreferenceDOrdre = (typeof PREFERENCES_D_ORDRE)[number];

export function ordreDesEffetsSimultanes<T>(
  effets: readonly T[],
  p: {
    /** La clé d'un effet, pour le choix. */
    cle: (e: T) => string;
    soigne: (e: T) => boolean;
    /** L'ordre choisi par qui contrôle la créature : ces clés d'abord, dans cet ordre ; le reste suit l'ordre fixe. */
    choix?: readonly string[];
    /** V4-183 : la préférence du personnage ; absente, soins d'abord. */
    preference?: PreferenceDOrdre;
  },
): T[] {
  const choisis = (p.choix ?? []).flatMap((c) => effets.filter((e) => p.cle(e) === c));
  const reste = effets.filter((e) => !choisis.includes(e));
  if (p.preference === "arrivee") return [...choisis, ...reste];
  if (p.preference === "degats") return [...choisis, ...reste.filter((e) => !p.soigne(e)), ...reste.filter((e) => p.soigne(e))];
  return [...choisis, ...reste.filter((e) => p.soigne(e)), ...reste.filter((e) => !p.soigne(e))];
}

/**
 * V4-185 — la préférence d'un monstre, posée par le MJ : un monstre n'a pas
 * d'état de jeu, elle vit sur sa ligne de combat, dans les usages du tour
 * (`turn_usage.once`, sous cette clé ; la valeur est la préférence).
 */
export const ONCE_ORDRE_DES_EFFETS = "ordre-des-effets";

export function preferenceDeLaLigne(once: Readonly<Record<string, string>> | undefined): PreferenceDOrdre | undefined {
  const v = once?.[ONCE_ORDRE_DES_EFFETS];
  return (PREFERENCES_D_ORDRE as readonly string[]).includes(v ?? "") ? (v as PreferenceDOrdre) : undefined;
}
