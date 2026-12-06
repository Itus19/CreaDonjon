import { espacesDesRues, rueDevant, type BatimentDuPlan, type EspaceDeRue } from "./lieuxDuPlan";
import type { PlanPoint, TownPlan } from "./planDeVille";

/**
 * V3.2-163 (ADR 0132) — marcher dans les rues de la ville.
 *
 * Les tronçons de `espacesDesRues` (au plus 40 m, et la place) deviennent un
 * graphe : deux tronçons sont voisins quand le bout de l'un touche le tracé de
 * l'autre (la suite d'une même rue, un carrefour, une rue qui débouche sur la
 * place). Aller d'un lieu à un autre suit le plus court chemin de ce graphe,
 * et sa longueur en mètres fait avancer l'heure.
 *
 * Module PUR : rien n'est stocké ici. Le plan se retire de sa graine.
 */

/** Un bout de rue à moins de cette distance d'un autre tracé le rejoint (le plan est en mètres). */
const JONCTION_M = 1.5;
/** Le pas d'une marche ordinaire : le rythme normal de voyage de D&D 2024 (3 milles par heure), en mètres par minute. */
export const METRES_PAR_MINUTE = 80;

export const DIRECTIONS = ["nord", "nord-est", "est", "sud-est", "sud", "sud-ouest", "ouest", "nord-ouest"] as const;
export type Direction = (typeof DIRECTIONS)[number];

export interface GrapheDesRues {
  readonly espaces: readonly EspaceDeRue[];
  /** Les voisins de chaque tronçon, dans l'ordre des espaces. */
  readonly voisins: ReadonlyMap<string, readonly string[]>;
}

const dist = (a: PlanPoint, b: PlanPoint): number => Math.hypot(a.x - b.x, a.y - b.y);

function distanceAuSegment(p: PlanPoint, a: PlanPoint, b: PlanPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy });
}

function distanceAuTrace(p: PlanPoint, e: EspaceDeRue): number {
  const pts = e.template === "place" ? [...e.line, e.line[0]!] : e.line;
  let d = Number.POSITIVE_INFINITY;
  for (let i = 1; i < pts.length; i++) d = Math.min(d, distanceAuSegment(p, pts[i - 1]!, pts[i]!));
  return d;
}

/** Les points par où l'on entre dans un espace : les deux bouts d'un tronçon, tout le contour de la place. */
function bouts(e: EspaceDeRue): readonly PlanPoint[] {
  return e.template === "place" ? e.line : [e.line[0]!, e.line[e.line.length - 1]!];
}

export function grapheDesRues(plan: TownPlan): GrapheDesRues {
  const espaces = espacesDesRues(plan);
  const voisins = new Map<string, Set<string>>(espaces.map((e) => [e.id, new Set<string>()]));
  for (const a of espaces) {
    for (const b of espaces) {
      if (a === b) continue;
      if (bouts(a).some((p) => distanceAuTrace(p, b) < JONCTION_M)) {
        voisins.get(a.id)!.add(b.id);
        voisins.get(b.id)!.add(a.id);
      }
    }
  }
  const ordre = new Map(espaces.map((e, i) => [e.id, i]));
  return {
    espaces,
    voisins: new Map([...voisins].map(([id, v]) => [id, [...v].sort((x, y) => ordre.get(x)! - ordre.get(y)!)])),
  };
}

/**
 * Le plus court chemin d'un tronçon à un autre (Dijkstra ; une ville compte
 * moins de deux cents tronçons). On part du milieu du premier et l'on s'arrête
 * au milieu du dernier : un pas d'un tronçon à son voisin vaut la moitié de
 * chacun. `null` si l'un des deux n'existe pas ou qu'aucun chemin ne les relie.
 */
export function cheminDesRues(graphe: GrapheDesRues, de: string, a: string): { troncons: string[]; metres: number } | null {
  const longueur = new Map(graphe.espaces.map((e) => [e.id, e.length]));
  if (!longueur.has(de) || !longueur.has(a)) return null;
  if (de === a) return { troncons: [de], metres: 0 };
  const cout = new Map<string, number>([[de, 0]]);
  const avant = new Map<string, string>();
  const faits = new Set<string>();
  while (true) {
    let courant: string | null = null;
    for (const [id, c] of cout) if (!faits.has(id) && (courant === null || c < cout.get(courant)!)) courant = id;
    if (courant === null) return null;
    if (courant === a) break;
    faits.add(courant);
    for (const v of graphe.voisins.get(courant) ?? []) {
      const c = cout.get(courant)! + longueur.get(courant)! / 2 + longueur.get(v)! / 2;
      if (c < (cout.get(v) ?? Number.POSITIVE_INFINITY)) {
        cout.set(v, c);
        avant.set(v, courant);
      }
    }
  }
  const troncons = [a];
  while (troncons[0] !== de) troncons.unshift(avant.get(troncons[0]!)!);
  return { troncons, metres: cout.get(a)! };
}

/** Le milieu d'un espace : le point à mi-longueur d'un tronçon, le centre de la place. */
export function milieu(e: EspaceDeRue): PlanPoint {
  if (e.template === "place") {
    const n = e.line.length;
    return { x: e.line.reduce((s, p) => s + p.x, 0) / n, y: e.line.reduce((s, p) => s + p.y, 0) / n };
  }
  let reste = e.length / 2;
  for (let i = 1; i < e.line.length; i++) {
    const [p, q] = [e.line[i - 1]!, e.line[i]!];
    const d = dist(p, q);
    if (d >= reste && d > 0) return { x: p.x + ((q.x - p.x) * reste) / d, y: p.y + ((q.y - p.y) * reste) / d };
    reste -= d;
  }
  return e.line[e.line.length - 1]!;
}

/** La direction de `b` vu de `a`, en huit vents. Le plan a son axe y vers le bas : le nord est en haut. */
export function directionVers(a: PlanPoint, b: PlanPoint): Direction {
  const angle = Math.atan2(b.x - a.x, a.y - b.y); // 0 au nord, croissant vers l'est
  const huitieme = Math.round(angle / (Math.PI / 4));
  return DIRECTIONS[(huitieme + 8) % 8]!;
}

/**
 * Le tronçon où l'on arrive en entrant dans la ville de l'extérieur : le plus
 * proche de la première porte de la muraille ; sans muraille, le bout de rue
 * le plus loin du centre (le plan est centré sur la ville).
 */
export function entreeDeVille(plan: TownPlan, graphe: GrapheDesRues): EspaceDeRue {
  const porte = plan.wall?.gates[0];
  let best = graphe.espaces[0]!;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const e of graphe.espaces) {
    const score = porte ? distanceAuTrace(porte, e) : -Math.max(...bouts(e).map((p) => Math.hypot(p.x, p.y)));
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

/** L'espace de rue (tronçon ou place) sur lequel donne la porte d'un bâtiment. */
export function porteDuLieu(plan: TownPlan, graphe: GrapheDesRues, b: BatimentDuPlan): EspaceDeRue {
  return rueDevant(plan, graphe.espaces, b);
}

/** Ce que la scène garde du tronçon où se tient le personnage : de quoi tirer son plan et le raconter, sans retirer la ville. */
export interface TronconCourant {
  piece: string;
  template: "rue" | "place";
  length: number;
  neighbours: { id: string; template: "rue" | "place"; direction: Direction }[];
  /** Les lieux de la ville dont la porte donne ici, connus ou non (filtrés à la lecture). */
  doors: string[];
}

export function tronconCourant(plan: TownPlan, graphe: GrapheDesRues, batiments: ReadonlyMap<string, BatimentDuPlan>, piece: string): TronconCourant {
  const ici = graphe.espaces.find((e) => e.id === piece);
  if (!ici) throw new Error(`Tronçon inconnu : ${piece}`);
  const centre = milieu(ici);
  const neighbours = (graphe.voisins.get(piece) ?? []).map((id) => {
    const v = graphe.espaces.find((e) => e.id === id)!;
    return { id, template: v.template, direction: directionVers(centre, milieu(v)) };
  });
  const doors = [...batiments].filter(([, b]) => porteDuLieu(plan, graphe, b).id === piece).map(([id]) => id);
  return { piece, template: ici.template, length: ici.length, neighbours, doors };
}

/** Le temps d'une marche, en minutes entières ; rien quand on ne bouge pas. */
export function minutesDeMarche(metres: number): number {
  return metres <= 0 ? 0 : Math.ceil(metres / METRES_PAR_MINUTE);
}
