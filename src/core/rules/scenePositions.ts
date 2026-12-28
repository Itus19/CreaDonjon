import { z } from "zod";
import { SeededRng } from "../dice/rng";
import { normalizeForMatching } from "../linker/normalize";
import { deriveSeed } from "../worldgen/seed";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";
import { CONTACT_METRES, distance, zoneFromDistance, type Point } from "./geometry";

/**
 * V3.2-125 (ADR 0132 §7) — où se tiennent le personnage et les présents dans
 * le plan de la pièce.
 *
 * Module PUR. Les positions sont des points en mètres, jamais des cases ; elles
 * vivent dans la scène (`SceneState.positions`), pour qu'« Annuler ce tour »
 * les restaure avec le reste. Les trois zones du solo (contact, proche, loin)
 * deviennent une lecture de ces distances (ADR 0077) ; sans positions, elles
 * restent celles d'aujourd'hui.
 *
 * Les points candidats sont les centres d'une trame de 0,5 m : un meuble a
 * toujours des bords sur cette trame (V3.2-122), donc un candidat n'est
 * jamais à cheval sur un bord.
 */

export interface ScenePositions {
  /** Le lieu et la pièce (`null` : l'espace principal) dont le plan porte ces positions. */
  locationId: string;
  room: string | null;
  /** Par acteur : le personnage joué, un PNJ (entité) ou une esquisse. */
  at: Record<string, Point>;
}

const zPoint = z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) });
export const zScenePositions = z.object({
  locationId: z.string().min(1),
  room: z.string().min(1).max(80).nullable(),
  at: z.record(z.string().min(1), zPoint),
});

/** Le pas des places du plan, en mètres : la trame des places libres et des chemins (`planPaths`). */
export const PLACE_STEP_METRES = 0.5;
const STEP = PLACE_STEP_METRES;
/** Deux personnes ne se tiennent pas à moins d'un demi-mètre. */
const PERSONAL_SPACE = 0.5;
/** À portée de main d'un meuble : au plus à 0,75 m de son bord. */
const BESIDE = 0.75;

function candidates(plan: SpacePlan): Point[] {
  const out: Point[] = [];
  for (let y = STEP / 2; y < plan.depth; y += STEP) {
    for (let x = STEP / 2; x < plan.width; x += STEP) {
      if (!plan.furniture.some((f) => x > f.x && x < f.x + f.w && y > f.y && y < f.y + f.d)) out.push({ x, y });
    }
  }
  return out;
}

function distanceToRect(p: Point, f: Pick<PlanFurniture, "x" | "y" | "w" | "d">): number {
  const dx = Math.max(f.x - p.x, 0, p.x - (f.x + f.w));
  const dy = Math.max(f.y - p.y, 0, p.y - (f.y + f.d));
  return Math.hypot(dx, dy);
}

function freeOf(p: Point, taken: readonly Point[]): boolean {
  return taken.every((t) => distance(p, t) >= PERSONAL_SPACE);
}

function nearest(points: readonly Point[], to: Point): Point | null {
  let best: Point | null = null;
  let bestD = Infinity;
  for (const p of points) {
    const d = distance(p, to);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

/** Le milieu d'une sortie, sur le bord de la pièce. */
function exitPoint(plan: SpacePlan, to: string | null): Point | null {
  const e = plan.exits.find((x) => x.to === to) ?? plan.exits[0];
  if (!e) return null;
  const mid = e.at + e.width / 2;
  switch (e.side) {
    case "north":
      return { x: mid, y: 0 };
    case "south":
      return { x: mid, y: plan.depth };
    case "west":
      return { x: 0, y: mid };
    case "east":
      return { x: plan.width, y: mid };
  }
}

function landmarkMatch(plan: SpacePlan, landmark: string): PlanFurniture[] {
  const wanted = normalizeForMatching(landmark);
  return plan.furniture.filter((f) => normalizeForMatching(f.landmark) === wanted);
}

/**
 * Pose ceux qui ne le sont pas encore. Ceux de `keep` gardent leur place. Le
 * personnage arrive près de la sortie empruntée (`entry`, l'espace d'où il
 * vient) ; une personne qui a un repère (`near` : le tavernier au comptoir)
 * se tient à côté, les autres n'importe où dans la pièce, à graine fixe.
 */
export function placeActors(
  plan: SpacePlan,
  params: {
    pcId: string;
    entry: string | null;
    /** `zone` : la zone où la poser par rapport au personnage, quand un effet ou le récit l'a déjà décidée. */
    others: readonly { id: string; near: string | null; zone?: "engaged" | "near" | "far" }[];
    seed: number;
    keep?: Record<string, Point>;
  },
): Record<string, Point> {
  const all = candidates(plan);
  const at: Record<string, Point> = {};
  const taken: Point[] = [];
  const put = (id: string, p: Point | null) => {
    if (!p) return;
    at[id] = p;
    taken.push(p);
  };
  for (const [id, p] of Object.entries(params.keep ?? {})) {
    if (id === params.pcId || params.others.some((o) => o.id === id)) put(id, p);
  }
  if (!at[params.pcId]) {
    const door = exitPoint(plan, params.entry) ?? { x: plan.width / 2, y: plan.depth / 2 };
    put(params.pcId, nearest(all.filter((p) => freeOf(p, taken)), door));
  }
  for (const other of params.others) {
    if (at[other.id]) continue;
    const rng = new SeededRng(deriveSeed(params.seed, "position", other.id));
    const pc = at[params.pcId];
    const free = all.filter((p) => freeOf(p, taken));
    const inZone = other.zone && pc ? free.filter((p) => zoneFromDistance(distance(p, pc)) === other.zone) : free;
    const band = inZone.length > 0 ? inZone : free;
    const spots = other.near ? landmarkMatch(plan, other.near) : [];
    const beside = band.filter((p) => spots.some((f) => distanceToRect(p, f) <= BESIDE));
    const pool = beside.length > 0 ? beside : band;
    put(other.id, pool.length > 0 ? pool[rng.nextInt(pool.length)]! : null);
  }
  return at;
}

/**
 * Le personnage `actorId` va près d'un repère, ou au contact de quelqu'un :
 * la place libre la plus proche de lui. `metres` est la distance à vol
 * d'oiseau (le chemin autour des meubles viendra avec la vue sur le plan).
 * `null` : le repère n'est pas dans la pièce, ou la personne n'y est pas.
 */
export function approach(
  plan: SpacePlan,
  at: Record<string, Point>,
  actorId: string,
  target: { landmark: string } | { person: string },
): { point: Point; metres: number } | null {
  const from = at[actorId];
  if (!from) return null;
  const others = Object.entries(at).filter(([id]) => id !== actorId).map(([, p]) => p);
  const free = candidates(plan).filter((p) => freeOf(p, others));
  let pool: Point[];
  if ("landmark" in target) {
    const spots = landmarkMatch(plan, target.landmark);
    if (spots.length === 0) return null;
    pool = free.filter((p) => spots.some((f) => distanceToRect(p, f) <= BESIDE));
  } else {
    const who = at[target.person];
    if (!who) return null;
    pool = free.filter((p) => distance(p, who) <= CONTACT_METRES);
  }
  const point = nearest(pool, from);
  return point ? { point, metres: Math.round(distance(from, point) * 10) / 10 } : null;
}

/**
 * V4-198 — l'embuscade de l'appât : celui qui attendait caché surgit au contact du personnage, de derrière
 * un meuble (la place libre au contact la plus collée à un meuble, et ce meuble) ; sans meuble à portée, une
 * place libre au contact. `null` : le personnage n'est pas posé, ou aucune place n'est libre à son contact.
 */
export function embuscadeAuContact(plan: SpacePlan, at: Record<string, Point>, pcId: string, actorId: string): { point: Point; obstacle: string | null } | null {
  const pc = at[pcId];
  if (!pc) return null;
  const others = Object.entries(at).filter(([id]) => id !== actorId).map(([, p]) => p);
  const contact = candidates(plan).filter((p) => freeOf(p, others) && distance(p, pc) <= CONTACT_METRES);
  let best: { point: Point; obstacle: string | null; d: number } | null = null;
  for (const p of contact) {
    for (const f of plan.furniture) {
      const d = distanceToRect(p, f);
      if (d <= BESIDE && (!best || d < best.d)) best = { point: p, obstacle: f.landmark, d };
    }
  }
  if (best) return { point: best.point, obstacle: best.obstacle };
  const p = nearest(contact, pc);
  return p ? { point: p, obstacle: null } : null;
}

/**
 * V3.2-140 — le personnage `actorId` va vers un point du plan (un toucher, une
 * flèche du clavier) : la place libre la plus proche de ce point, hors des
 * meubles et à un demi-mètre des autres. `null` hors du plan, ou si l'acteur
 * n'y est pas posé. Le client propose le point ; c'est ici qu'il devient une
 * place.
 */
export function goTo(plan: SpacePlan, at: Record<string, Point>, actorId: string, target: Point): { point: Point; metres: number } | null {
  const from = at[actorId];
  if (!from) return null;
  if (target.x < 0 || target.y < 0 || target.x > plan.width || target.y > plan.depth) return null;
  const others = Object.entries(at).filter(([id]) => id !== actorId).map(([, p]) => p);
  const point = nearest(candidates(plan).filter((p) => freeOf(p, others)), target);
  return point ? { point, metres: Math.round(distance(from, point) * 10) / 10 } : null;
}

/** V3.2-127 — Les places libres du plan pour `actorId` : hors des meubles et à un demi-mètre des autres posés. */
export function freePlaces(plan: SpacePlan, at: Record<string, Point>, actorId: string): Point[] {
  const others = Object.entries(at).filter(([id]) => id !== actorId).map(([, p]) => p);
  return candidates(plan).filter((p) => freeOf(p, others));
}

/** La zone entre deux acteurs posés, ou `null` si l'un des deux ne l'est pas. */
export function zoneBetween(at: Record<string, Point>, a: string, b: string): "engaged" | "near" | "far" | null {
  const pa = at[a];
  const pb = at[b];
  return pa && pb ? zoneFromDistance(distance(pa, pb)) : null;
}

// V4-91 : l'article entier (« une », pas « un » suivi de « e table ») ; « l' » se colle au nom.
const ARTICLE = /^(?:(?:de la|les|le|la|une|un|des|du)\s+|(?:de l'|l')\s*)/;

function containsWord(haystack: string, needle: string, from: number): number {
  let i = haystack.indexOf(needle, from);
  while (i !== -1) {
    const before = i === 0 ? " " : haystack[i - 1]!;
    const after = haystack[i + needle.length] ?? " ";
    if (!/[a-z0-9]/.test(before) && !/[a-z0-9]/.test(after)) return i;
    i = haystack.indexOf(needle, i + 1);
  }
  return -1;
}

/**
 * Lire « je m'approche du comptoir » ou « je rejoins Garin » : un verbe de
 * déplacement (lexique en français dans `src/i18n/fr.ts`), puis un repère de
 * la pièce ou un présent, après lui. Le premier nommé l'emporte. Rien de
 * reconnu : `null`, et le tour se joue comme avant.
 */
/** La phrase contient-elle un verbe de déplacement ? Rend sa position, ou -1. */
export function approachVerbAt(text: string, verbs: readonly string[]): number {
  const t = normalizeForMatching(text);
  let start = -1;
  for (const v of verbs) {
    const i = containsWord(t, normalizeForMatching(v), 0);
    if (i !== -1 && (start === -1 || i < start)) start = i;
  }
  return start;
}

/** « près du comptoir », « près de la cheminée », « près de Garin » : l'article contracté avec « de ». */
export function deLandmark(name: string): string {
  const n = name.trim();
  const m = /^(l'|les|le|la|une|un)(?:\s+|(?<=l'))(.*)$/i.exec(n);
  if (!m) return `de ${n}`;
  const [, art, rest] = m;
  switch (art!.toLowerCase()) {
    case "le":
      return `du ${rest}`;
    case "les":
      return `des ${rest}`;
    case "la":
      return `de la ${rest}`;
    case "l'":
      return `de l'${rest}`;
    default:
      return `d'${art!.toLowerCase()} ${rest}`;
  }
}

export function readApproach(
  text: string,
  verbs: readonly string[],
  landmarks: readonly string[],
  people: readonly { id: string; name: string }[],
): { landmark: string } | { person: string } | null {
  const t = normalizeForMatching(text);
  const start = approachVerbAt(text, verbs);
  if (start === -1) return null;
  let best: { at: number; hit: { landmark: string } | { person: string } } | null = null;
  for (const l of landmarks) {
    const noun = normalizeForMatching(l).replace(ARTICLE, "").trim();
    const i = noun ? containsWord(t, noun, start) : -1;
    if (i !== -1 && (!best || i < best.at)) best = { at: i, hit: { landmark: l } };
  }
  for (const p of people) {
    const name = normalizeForMatching(p.name).trim();
    const i = name ? containsWord(t, name, start) : -1;
    if (i !== -1 && (!best || i < best.at)) best = { at: i, hit: { person: p.id } };
  }
  return best?.hit ?? null;
}

/**
 * Où se tient d'ordinaire une personne de cet archétype de vie (ADR 0115) :
 * les repères possibles, du plus probable au moins probable. Le premier que la
 * pièce possède l'emporte ; aucun : n'importe où.
 */
const LANDMARKS_BY_ARCHETYPE: Record<string, readonly string[]> = {
  personnel_de_lieu: ["le comptoir", "l'âtre", "le foyer", "l'établi", "l'autel"],
  artisan: ["l'établi", "l'enclume", "le foyer"],
  marchand_etabli: ["le comptoir", "un étal"],
  marchand_ambulant: ["un étal", "une charrette"],
  pretre: ["l'autel"],
  pelerin: ["l'autel", "un banc"],
  mercenaire: ["le comptoir", "une table"],
  refugie: ["un banc", "l'âtre"],
  pilier_de_bar: ["le comptoir", "une table"],
  joueur: ["une table"],
  voyageur: ["une table", "un banc"],
  vieillard: ["un banc", "la cheminée", "une table"],
};

export function landmarkFor(archetype: string | null | undefined, plan: SpacePlan): string | null {
  if (!archetype) return null;
  return (LANDMARKS_BY_ARCHETYPE[archetype] ?? []).find((l) => landmarkMatch(plan, l).length > 0) ?? null;
}
