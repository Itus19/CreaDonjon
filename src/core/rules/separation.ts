import type { ActiveDurableEffect } from "./durableEffects";
import { distance, type Point } from "./geometry";

/**
 * V4-195 — Lien de protection (SRD 5.2.1) : « le sort prend fin si vous et la cible êtes à plus de 18 m l'un de
 * l'autre ». Les effets dont le porteur et la source sont trop loin, lus sur le plan ; sans la position de l'un des
 * deux, l'effet tient (le moteur ne sait pas).
 */
export function effetsRompusParLaDistance(effets: readonly ActiveDurableEffect[], positionDe: (cle: string) => Point | null): ActiveDurableEffect[] {
  return effets.filter((e) => {
    if (e.finAuDelaDe === undefined || e.bearer === e.source) return false;
    const a = positionDe(e.bearer);
    const b = positionDe(e.source);
    return a !== null && b !== null && distance(a, b) > e.finAuDelaDe + 0.01;
  });
}

/** La phrase du journal. */
export function phraseDeLaSeparation(e: ActiveDurableEffect, porteur: string): string {
  return `${e.label} prend fin : ${porteur} et son lanceur sont à plus de ${e.finAuDelaDe} m l'un de l'autre.`;
}
