import type { Point } from "@/lib/ui/planCombat";

/** V4-208 : ce que chaque calque du plan reçoit pour dessiner, des mètres aux pixels. */
export interface Dessin {
  /** Un point du plan (mètres) dans le cadre (pixels). */
  ecran: (p: Point) => Point;
  /** Pixels par mètre. */
  k: number;
  /** Le côté d'une case, en pixels. */
  casePx: number;
}

export const enPoints = (points: readonly Point[], ecran: Dessin["ecran"]) => points.map((p) => `${ecran(p).x},${ecran(p).y}`).join(" ");

export const RAYON_JETON = 16;

export const BOUTON_PETIT = "min-h-11 min-w-11 rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";
