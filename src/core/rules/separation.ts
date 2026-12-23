import type { ActiveDurableEffect } from "./durableEffects";
import { distance, type Point } from "./geometry";

/**
 * V4-195 — Lien de protection (SRD 5.2.1) : « le sort prend fin si vous et la cible êtes à plus de 18 m l'un de
 * l'autre ». Les effets dont le porteur et la source sont trop loin, lus sur le plan ; sans la position de l'un des
 * deux, l'effet tient (le moteur ne sait pas).
 */
export function effetsRompusParLaDistance(
  effets: readonly ActiveDurableEffect[],
  positionDe: (cle: string) => Point | null,
  /** V4-197 (Invocation de réplique) : un effet sur soi se mesure à son propre objet de sort, quand il en a un. */
  objetDe?: (e: ActiveDurableEffect) => Point | null,
): ActiveDurableEffect[] {
  return effets.filter((e) => {
    if (e.finAuDelaDe === undefined) return false;
    if (e.bearer === e.source && !objetDe) return false;
    const a = positionDe(e.bearer);
    const b = e.bearer === e.source ? objetDe!(e) : positionDe(e.source);
    return a !== null && b !== null && distance(a, b) > e.finAuDelaDe + 0.01;
  });
}

/** La phrase du journal. */
export function phraseDeLaSeparation(e: ActiveDurableEffect, porteur: string): string {
  if (e.bearer === e.source) return `${e.label} prend fin : son objet est à plus de ${e.finAuDelaDe} m de ${porteur}.`;
  return `${e.label} prend fin : ${porteur} et son lanceur sont à plus de ${e.finAuDelaDe} m l'un de l'autre.`;
}
