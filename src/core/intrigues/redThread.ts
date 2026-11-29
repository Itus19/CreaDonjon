import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import { destinyHasThread, type Destiny } from "./settings";

/**
 * V3.2-114 (noyau) — Le fil rouge des destinées héroïque et élu·e
 * (specs/intrigues.md §7) : une intrigue longue, à chapitres, sur le modèle
 * des méchants de Wildermyth, tirée de la chronique au lancement.
 *
 * Il ne s'invente pas : son origine est un fait de la chronique (couche 1 :
 * guerres et fins de règne, en attendant les couches 2 et 3). Sans fait
 * utilisable, pas de fil rouge. Ses chapitres s'ouvrent avec les niveaux du
 * personnage ; entre deux, le monde vit ses intrigues ordinaires.
 *
 * La destinée ne touche jamais aux dés. Repasser en remarquable ou anonyme
 * met le fil en sommeil, sans l'effacer (le wiki l'emporte).
 *
 * Module PUR et déterministe : même graine, même chronique, même fil rouge.
 */

export const RED_THREAD_ORIGINS = ["ancient_enemy", "lineage", "artifact", "unfinished_war"] as const;
export type RedThreadOrigin = (typeof RED_THREAD_ORIGINS)[number];

/** Les niveaux où s'ouvre chaque chapitre : un par palier de jeu, et deux de plus au milieu. Valeurs de départ. */
export const RED_THREAD_CHAPTER_LEVELS = [1, 4, 8, 12, 16] as const;

/** Un fait de la chronique, tel que le stocke la frise du monde (couche 1). */
export type RedThreadSource =
  | { kind: "war"; year: number; endYear: number | null; sides: string[][]; name: string | null }
  | { kind: "ruler_death"; year: number; stateId: string; rulerOrdinal: number };

export interface RedThreadChapter {
  /** Le niveau du personnage qui ouvre ce chapitre. */
  level: number;
}

export interface RedThread {
  seed: number;
  origin: RedThreadOrigin;
  /** L'indice du fait de la chronique d'où vient le fil. */
  sourceIndex: number;
  /** Élu·e : une prophétie ou une marque que certains PNJ connaissent (savoir des PNJ, ADR 0122). */
  prophecy: boolean;
  chapters: RedThreadChapter[];
}

/** Une guerre finie depuis moins de 60 ans, ou toujours en cours, est « mal finie ». */
const UNFINISHED_WITHIN = 60;
/** Une guerre d'il y a un siècle ou plus a laissé un ennemi ancien. */
const ANCIENT_AFTER = 100;

/** Les origines qu'un fait permet. */
function originsOf(source: RedThreadSource, presentYear: number): RedThreadOrigin[] {
  if (source.kind === "ruler_death") return ["lineage"];
  const out: RedThreadOrigin[] = ["artifact"];
  if (source.endYear === null || presentYear - source.endYear <= UNFINISHED_WITHIN) out.push("unfinished_war");
  if (presentYear - source.year >= ANCIENT_AFTER) out.push("ancient_enemy");
  return out;
}

export function drawRedThread(p: { destiny: Destiny; seed: number; sources: readonly RedThreadSource[]; presentYear: number }): RedThread | null {
  if (!destinyHasThread(p.destiny)) return null;
  const candidates = p.sources.flatMap((source, sourceIndex) => originsOf(source, p.presentYear).map((origin) => ({ origin, sourceIndex })));
  if (candidates.length === 0) return null;
  const seed = deriveSeed(p.seed, "fil-rouge");
  const pick = candidates[new SeededRng(seed).nextInt(candidates.length)]!;
  return {
    seed,
    origin: pick.origin,
    sourceIndex: pick.sourceIndex,
    prophecy: p.destiny === "chosen",
    chapters: RED_THREAD_CHAPTER_LEVELS.map((level) => ({ level })),
  };
}

/** Combien de chapitres sont ouverts à ce niveau. */
export function openChapters(thread: RedThread, level: number): number {
  return thread.chapters.filter((c) => c.level <= level).length;
}

/** Le fil vit tant que la destinée en porte un ; sinon il dort, sans être effacé. */
export function redThreadStatus(destiny: Destiny): "active" | "dormant" {
  return destinyHasThread(destiny) ? "active" : "dormant";
}
