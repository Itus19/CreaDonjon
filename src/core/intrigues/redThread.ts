import { z } from "zod";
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

/**
 * Les faits utilisables d'une frise du monde : les entrées que la chronique y
 * a écrites (`history:war:…`, `history:ruler_death:…`,
 * `chronicleToTimelineEntries`), avec leur identifiant. Une entrée ajoutée à
 * la main n'en est pas une : le fil rouge ne vient que de la chronique.
 */
export function redThreadSourcesFromTimeline(
  entries: readonly { id: string; date: { year: number; end: { year: number } | null } }[],
): { id: string; source: RedThreadSource }[] {
  const out: { id: string; source: RedThreadSource }[] = [];
  for (const e of entries) {
    const war = /^history:war:-?\d+:(.+)$/.exec(e.id);
    if (war) {
      out.push({ id: e.id, source: { kind: "war", year: e.date.year, endYear: e.date.end?.year ?? e.date.year, sides: [war[1]!.split("+")], name: null } });
      continue;
    }
    const death = /^history:ruler_death:(.+):(\d+)$/.exec(e.id);
    if (death) out.push({ id: e.id, source: { kind: "ruler_death", year: e.date.year, stateId: death[1]!, rulerOrdinal: Number(death[2]) } });
  }
  return out;
}

/** Le fil rouge tel qu'il est enregistré dans la scène de la partie (secret du MJ), avec la frise d'où il vient. */
export const zStoredRedThread = z.object({
  seed: z.number().int().min(0).max(0xffffffff),
  origin: z.enum(RED_THREAD_ORIGINS),
  /** L'entrée de la frise d'où vient le fil : un fait de la chronique, jamais une invention. */
  sourceId: z.string().min(1),
  prophecy: z.boolean(),
  chapters: z.array(z.object({ level: z.number().int().min(1).max(20) })).min(1),
});
export type StoredRedThread = z.infer<typeof zStoredRedThread>;

/** Le fil tiré, prêt à enregistrer : l'indice de son fait devient l'identifiant de l'entrée de frise, stable. */
export function toStoredRedThread(thread: RedThread, sourceId: string): StoredRedThread {
  return { seed: thread.seed, origin: thread.origin, sourceId, prophecy: thread.prophecy, chapters: thread.chapters };
}
