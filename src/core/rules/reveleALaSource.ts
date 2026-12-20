import type { ActiveDurableEffect } from "./durableEffects";

/**
 * V4-195 — Épine mentale (SRD 5.2.1) : sur un échec, le lanceur sait où se trouve la cible jusqu'à la fin du sort ;
 * elle ne peut se cacher de lui, et l'état Invisible ne lui sert à rien contre lui. L'effet porte le lien à sa source
 * `revealed_to_source` (D10). Fonction PURE : l'appelant passe les effets déjà lus.
 */

/** Les états qui cachent une créature à qui la regarde. */
const ETATS_QUI_CACHENT = new Set(["invisible", "hidden"]);

const cle = (c: string) => c.toLowerCase().split(":")[0]!;

/**
 * Les états de `porteur` tels que les voit l'un des `observateur` (ses identifiants : entité, `participant:<id>`) :
 * Invisible et Caché tombent quand un effet qu'il porte le révèle à sa source et que cette source l'observe.
 */
export function etatsVusPar(
  conditions: readonly string[],
  effets: readonly Pick<ActiveDurableEffect, "bearer" | "source" | "sourceLink">[],
  porteur: string,
  observateur: readonly string[],
): string[] {
  const revele = effets.some((e) => e.bearer === porteur && e.sourceLink?.revealed_to_source === true && observateur.includes(e.source));
  return revele ? conditions.filter((c) => !ETATS_QUI_CACHENT.has(cle(c))) : [...conditions];
}
