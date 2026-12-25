import { z } from "zod";
import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import { castIntrigue, permisParLesReglages, type CastPool, type IntrigueCasting } from "./casting";
import { destinyHasThread, type Destiny } from "./settings";
import type { IntrigueTemplate } from "./template";
import type { QuestStakes } from "../rules/soloQuests";
import type { KnowledgeFact } from "../rules/npcKnowledge";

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
  entries: readonly { id: string; title?: string; date: { year: number; end: { year: number } | null } }[],
): { id: string; title: string | null; source: RedThreadSource }[] {
  const out: { id: string; title: string | null; source: RedThreadSource }[] = [];
  for (const e of entries) {
    const title = e.title ?? null;
    const war = /^history:war:-?\d+:(.+)$/.exec(e.id);
    if (war) {
      out.push({ id: e.id, title, source: { kind: "war", year: e.date.year, endYear: e.date.end?.year ?? e.date.year, sides: [war[1]!.split("+")], name: null } });
      continue;
    }
    const death = /^history:ruler_death:(.+):(\d+)$/.exec(e.id);
    if (death) out.push({ id: e.id, title, source: { kind: "ruler_death", year: e.date.year, stateId: death[1]!, rulerOrdinal: Number(death[2]) } });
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
  /** Le titre de l'entrée de frise, figé au tirage : ce que l'habillage et les PNJ en disent. */
  sourceTitle: z.string().min(1).max(200).optional(),
  /** L'ennemi du fil : l'instigateur du premier chapitre, qui revient mener les suivants quand il est là. */
  enemyId: z.string().min(1).optional(),
  /** Les chapitres déjà ouverts (le prochain est celui de cet indice). */
  chaptersOpened: z.number().int().min(0).max(20).optional(),
});
export type StoredRedThread = z.infer<typeof zStoredRedThread>;

/** Le fil tiré, prêt à enregistrer : l'indice de son fait devient l'identifiant de l'entrée de frise, stable. */
export function toStoredRedThread(thread: RedThread, sourceId: string, sourceTitle: string | null = null): StoredRedThread {
  return { seed: thread.seed, origin: thread.origin, sourceId, prophecy: thread.prophecy, chapters: thread.chapters, ...(sourceTitle ? { sourceTitle: sourceTitle.slice(0, 200) } : {}) };
}

/**
 * V3.2-114 — Les chapitres. Chacun ouvre une intrigue du catalogue où le
 * personnage tient un rôle, menée par l'ennemi du fil, avec des enjeux qui
 * montent : les gabarits sont rangés par gravité (morts, disparitions,
 * prisons, secousses du régime) en trois bandes, et les chapitres les
 * parcourent de la plus légère à la plus lourde.
 */

/** La gravité d'un gabarit : ce que ses étapes et sa réussite font aux gens et à la ville. */
export function templateSeverity(t: IntrigueTemplate): number {
  const effects = [...t.stages.flatMap((s) => s.effects), ...t.outcomes.success];
  let sum = 0;
  for (const e of effects) {
    if (e.kind === "state") sum += e.state === "dead" ? 3 : e.state === "missing" || e.state === "imprisoned" ? 2 : 1;
    else if (e.kind === "regime") sum += Math.abs(e.delta) / 10;
  }
  return sum;
}

/** La bande de gravité visée par un chapitre : 0 (légère) pour les premiers, 2 (lourde) pour le dernier. */
export function chapterBand(chapter: number, total: number): 0 | 1 | 2 {
  if (total <= 1) return 2;
  const r = chapter / (total - 1);
  return r < 0.34 ? 0 : r < 0.67 ? 1 : 2;
}

/** L'enjeu d'une quête née d'un chapitre : sérieux au début, grand ensuite. Les quêtes libres restent modestes. */
export function chapterStakes(chapter: number, total: number): QuestStakes {
  return chapterBand(chapter, total) === 0 ? "serieux" : "grand";
}

/** V3.2-144 — Le fil a-t-il encore un chapitre à ouvrir ? Assez pour qu'une arrivée dans une ville le cherche. */
export function hasChaptersLeft(thread: Pick<StoredRedThread, "chapters" | "chaptersOpened"> | undefined | null): boolean {
  return !!thread && (thread.chaptersOpened ?? 0) < thread.chapters.length;
}

/** Le prochain chapitre à ouvrir à ce niveau, ou `null` (tous ouverts, ou le niveau n'y est pas encore). */
export function nextChapter(thread: Pick<StoredRedThread, "chapters" | "chaptersOpened">, level: number): number | null {
  const opened = thread.chaptersOpened ?? 0;
  const due = thread.chapters.filter((c) => c.level <= level).length;
  return opened < due ? opened : null;
}

/**
 * Distribue le chapitre dans la ville : un gabarit où le personnage tient un
 * rôle, de la bande visée d'abord, puis des bandes voisines. L'ennemi du fil
 * est l'instigateur s'il vit dans cette ville ; sinon quelqu'un d'ici mène le
 * chapitre (et devient l'ennemi si le fil n'en a pas encore). `null` si
 * aucun gabarit ne trouve preneur : le chapitre attendra une autre semaine.
 */
export function castChapter(p: {
  thread: Pick<StoredRedThread, "seed" | "enemyId" | "chapters">;
  chapter: number;
  templates: readonly IntrigueTemplate[];
  pool: CastPool;
  playerId: string;
  /** V4-241 — Le réglage « thèmes durs » : coupé, un chapitre n'ouvre pas de gabarit `hard`. */
  themesDurs?: boolean;
}): IntrigueCasting | null {
  const enemy = p.thread.enemyId && p.pool.people.some((x) => x.id === p.thread.enemyId && x.siteId === p.pool.siteId) ? p.thread.enemyId : null;
  // Pour que l'ennemi mène le chapitre, tous les autres instigateurs possibles sont « occupés ».
  const busy = enemy ? new Set(p.pool.people.filter((x) => x.id !== enemy).map((x) => x.id)) : undefined;
  const seed = deriveSeed(p.thread.seed, "chapitre", String(p.chapter));
  const ranked = p.templates
    .filter((t) => t.roles.some((r) => r.playerEligible) && permisParLesReglages(t, p))
    .map((t) => ({ t, severity: templateSeverity(t) }))
    .sort((a, b) => a.severity - b.severity || a.t.key.localeCompare(b.t.key));
  const bandOf = (i: number) => Math.min(2, Math.floor((i * 3) / Math.max(1, ranked.length)));
  const wanted = chapterBand(p.chapter, p.thread.chapters.length);
  const order = [wanted, wanted + 1, wanted - 1, wanted + 2, wanted - 2].filter((b) => b >= 0 && b <= 2);
  for (const band of order) {
    const castable = ranked
      .filter((_, i) => bandOf(i) === band)
      .map(({ t }) => ({ weight: t.weight, casting: castIntrigue(t, p.pool, seed, { playerMayTakeRoles: true, busyInstigators: busy, fated: p.playerId }) }))
      .filter((c): c is { weight: number; casting: IntrigueCasting } => c.casting !== null && Object.values(c.casting.roles).includes(p.playerId));
    if (castable.length === 0) continue;
    const total = castable.reduce((sum, c) => sum + c.weight, 0);
    let roll = new SeededRng(deriveSeed(seed, "choix", String(band))).nextInt(total);
    for (const c of castable) {
      roll -= c.weight;
      if (roll < 0) return c.casting;
    }
  }
  return null;
}

/** V3.2-114 — La facette du savoir des PNJ (ADR 0122) qui dit qu'un PNJ connaît la prophétie. */
export const PROPHECY_FACET = "prophecy";

/** Ce que ces PNJ savent de la prophétie, vrai, tenu de personne en particulier. */
export function prophecyFacts(knowerIds: readonly string[], sourceTitle: string | null): KnowledgeFact[] {
  const claim = sourceTitle
    ? `Connaît la prophétie qui entoure le personnage, née de « ${sourceTitle} » : le personnage en porte la marque.`
    : "Connaît la prophétie qui entoure le personnage : le personnage en porte la marque.";
  return knowerIds.map((knowerId) => ({ knowerId, facet: PROPHECY_FACET, claim: claim.slice(0, 300), isTrue: true, source: "told", toldById: null }));
}
