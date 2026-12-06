import { normalizeForMatching } from "../linker/normalize";
import type { RoomExposure } from "../schemas/blocks/rooms";
import { deriveSeed } from "../worldgen/seed";
import type { SpacePlan } from "../worldgen/spacePlan";
import { distance, type Point } from "./geometry";
import type { Lighting } from "./perception";
import { cellOf, LIGHT_LEVEL, type PlanLight } from "./planSight";

/**
 * V3.2-126 (ADR 0132) — fouiller à portée, et la place des indices dans une
 * pièce, en fonctions PURES.
 *
 * Deux fouilles. « Ici » couvre environ 3 m autour du personnage, en une
 * minute ; c'est la fouille par défaut. « La pièce » couvre tout l'espace,
 * en un temps qui croît avec sa surface ; la phrase doit nommer la pièce
 * (ou dire « partout »). Un indice hors de la zone fouillée n'est jamais
 * trouvé, quel que soit le jet.
 *
 * Un indice (un paragraphe dissimulé de la page du lieu) se range dans un
 * des espaces du lieu, puis sur un repère du plan de cet espace, tirés de la
 * graine et de son identifiant : rien de plus n'est stocké. Ajouter une
 * pièce au lieu peut donc le déplacer ; un indice déjà découvert le reste.
 *
 * La Perception passive voit un indice en ligne de vue, à portée des sens
 * (9 m pour un petit objet) et assez éclairé (`planSight`, V3.2-139).
 */

export type SearchScope = "here" | "room";

export const SEARCH_HERE_METRES = 3;
/** Jusqu'où l'œil remarque sans chercher un petit objet : la zone « proche ». */
export const PASSIVE_NOTICE_METRES = 9;
/** Ce qu'une fouille de toute la pièce couvre en une minute. */
const SEARCH_SQUARE_METRES_PER_MINUTE = 10;
/** La pénombre gêne la Perception : désavantage, soit −5 en passif. */
const DIM_PENALTY = 5;

function hasWord(text: string, word: string): boolean {
  const w = normalizeForMatching(word).trim();
  if (!w) return false;
  let from = 0;
  for (;;) {
    const i = text.indexOf(w, from);
    if (i === -1) return false;
    const before = i === 0 ? " " : text[i - 1]!;
    const after = i + w.length >= text.length ? " " : text[i + w.length]!;
    if (!/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after)) return true;
    from = i + 1;
  }
}

/** « La pièce » si la phrase nomme l'espace (ou dit « partout »), « ici » sinon. */
export function readSearchScope(text: string, roomWords: readonly string[]): SearchScope {
  const t = normalizeForMatching(text);
  return roomWords.some((w) => hasWord(t, w)) ? "room" : "here";
}

export function withinSearch(scope: SearchScope, pc: Point, spot: Point): boolean {
  return scope === "room" || distance(pc, spot) <= SEARCH_HERE_METRES + 1e-9;
}

/** Les minutes d'une fouille : une ici, et une par 10 m² pour toute la pièce. */
export function searchMinutes(scope: SearchScope, plan: Pick<SpacePlan, "width" | "depth">): number {
  if (scope === "here") return 1;
  return Math.max(1, Math.ceil((plan.width * plan.depth) / SEARCH_SQUARE_METRES_PER_MINUTE));
}

/** L'espace du lieu où se trouve un indice, parmi ceux du lieu (l'espace principal compris). */
export function clueSpace(seed: number, clueId: string, spaces: readonly string[]): string {
  if (spaces.length === 0) throw new RangeError("Un lieu a au moins son espace principal");
  return spaces[deriveSeed(seed, clueId, "espace") % spaces.length]!;
}

/** Où se trouve un indice dans le plan : sur un repère intact, ou en un point du sol s'il n'y en a aucun. */
export function clueSpot(plan: SpacePlan, seed: number, clueId: string): { point: Point; landmark: string | null } {
  const intact = plan.furniture.filter((f) => !f.broken);
  const h = deriveSeed(seed, clueId, "place");
  if (intact.length > 0) {
    const f = intact[h % intact.length]!;
    return { point: { x: f.x + f.w / 2, y: f.y + f.d / 2 }, landmark: f.landmark };
  }
  const u = (deriveSeed(h, "x") % 1000) / 1000;
  const v = (deriveSeed(h, "y") % 1000) / 1000;
  return { point: { x: u * plan.width, y: v * plan.depth }, landmark: null };
}

/**
 * La Perception passive remarque-t-elle l'indice ? En ligne de vue, à 9 m au
 * plus, et selon la lumière de sa case : vive, la passive entière ; faible,
 * −5 sauf vision dans le noir à portée ; obscurité, rien sans vision dans le
 * noir, et −5 avec.
 */
export function noticesPassively(p: {
  plan: SpacePlan;
  light: PlanLight;
  sight: ReadonlySet<number>;
  from: Point;
  spot: Point;
  passive: number;
  dc: number;
  /** Portée de la vision dans le noir, en mètres ; 0 sans elle. */
  darkvision: number;
}): boolean {
  const d = distance(p.from, p.spot);
  if (d > PASSIVE_NOTICE_METRES + 1e-9) return false;
  const cell = cellOf(p.plan, p.spot);
  if (cell === null || !p.sight.has(cell)) return false;
  const sees = p.darkvision > 0 && d <= p.darkvision + 1e-9;
  const level = p.light.light[cell] ?? LIGHT_LEVEL.dark;
  let total = p.passive;
  if (level === LIGHT_LEVEL.dark) {
    if (!sees) return false;
    total -= DIM_PENALTY;
  } else if (level === LIGHT_LEVEL.dim && !sees) total -= DIM_PENALTY;
  return total >= p.dc;
}

const DARKER: Record<Lighting, Lighting> = { bright: "dim", dim: "dark", dark: "dark" };

/** La lumière ambiante d'un espace : celle du dehors, un cran plus sombre dedans (le jour y entre par les portes). */
export function ambientIn(outside: Lighting, exposure: RoomExposure): Lighting {
  return exposure === "indoor" ? DARKER[outside] : outside;
}
