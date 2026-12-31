import type { OccupantPlaceType } from "../occupants";
import { deriveSeed } from "../seed";
import type { PlanPoint, TownPlan } from "./planDeVille";
import type { WardKind } from "./quartiers";

/**
 * V3.2-131 — raccorder les lieux du wiki au plan de ville (ADR 0132, §10).
 * Pur : ce module ne lit pas le wiki, le service lui passe les lieux de la
 * ville. Rien n'est stocké : le même plan et les mêmes lieux rendent toujours
 * les mêmes bâtiments.
 *
 * - Chaque lieu qui a une page prend un bâtiment, selon son genre ; les
 *   autres bâtiments restent anonymes jusqu'à ce qu'on y entre.
 * - Les lieux se servent dans l'ordre reçu (l'ordre de création des pages) :
 *   un lieu ajouté plus tard ne prend jamais le bâtiment d'un lieu plus ancien.
 * - Une rue du plan se découpe en espaces d'au plus 40 m (§2), la place en est un.
 */

export interface LieuARaccorder {
  readonly id: string;
  /** Le genre lu dans son infobox ou son nom (`placeTypeOf`) ; `null` pour une maison, un lieu sans genre. */
  readonly type: OccupantPlaceType | null;
}

/** Un bâtiment du plan : l'indice de son quartier dans `plan.wards`, et son indice dans ce quartier. */
export interface BatimentDuPlan {
  readonly ward: number;
  readonly building: number;
}

/** Les quartiers où l'on cherche, du plus au moins voulu ; au-delà, n'importe quel bâtiment de la ville. */
const QUARTIERS_VOULUS: Record<OccupantPlaceType | "maison", readonly (readonly WardKind[])[]> = {
  temple: [["temple"], ["patriciate", "administration"]],
  market: [["merchant", "craftsmen"]],
  inn: [["gate", "merchant"], ["craftsmen"]],
  tavern: [["gate", "craftsmen", "slum"], ["merchant"]],
  workshop: [["craftsmen"], ["slum", "gate"]],
  barracks: [["military", "castle"], ["gate"]],
  hermitage: [["farm", "countryside"]],
  bathhouse: [["craftsmen", "merchant"], ["gate"]],
  burial_ground: [["farm", "countryside"], ["gate", "temple"]],
  embassy: [["patriciate", "administration"], ["castle", "merchant"]],
  smoking_den: [["slum", "gate"], ["craftsmen"]],
  gambling_house: [["merchant", "gate"], ["slum", "craftsmen"]],
  brothel: [["gate", "slum"], ["merchant"]],
  fighting_pit: [["slum"], ["gate", "craftsmen"]],
  maison: [["craftsmen", "merchant", "patriciate", "slum", "gate"]],
};

/** Les genres sans bâtiment : la fontaine du marché, les allées d'un parc. */
const SANS_BATIMENT: ReadonlySet<WardKind> = new Set<WardKind>(["market", "park"]);

function centre(points: readonly PlanPoint[]): PlanPoint {
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / points.length, y: y / points.length };
}

function aire(points: readonly PlanPoint[]): number {
  let s = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

const dist = (a: PlanPoint, b: PlanPoint): number => Math.hypot(a.x - b.x, a.y - b.y);

interface Candidat extends BatimentDuPlan {
  readonly cle: string;
  readonly kind: WardKind;
  readonly withinCity: boolean;
  readonly centre: PlanPoint;
  readonly aire: number;
}

function candidats(plan: TownPlan): Candidat[] {
  const out: Candidat[] = [];
  plan.wards.forEach((w, ward) => {
    if (SANS_BATIMENT.has(w.kind)) return;
    w.buildings.forEach((b, building) => {
      if (b.length < 3) return;
      out.push({ ward, building, cle: `${ward}:${building}`, kind: w.kind, withinCity: w.withinCity, centre: centre(b), aire: aire(b) });
    });
  });
  return out;
}

/**
 * L'ordre de préférence d'un lieu parmi des bâtiments d'un même palier : le
 * plus grand pour un temple, le plus près de la place pour un marché, sinon
 * un ordre tiré de la graine et du lieu (deux auberges ne visent pas la même maison).
 */
function rangeur(lieu: LieuARaccorder, plan: TownPlan, seed: number): (a: Candidat, b: Candidat) => number {
  if (lieu.type === "temple") return (a, b) => b.aire - a.aire;
  if (lieu.type === "market") {
    const coeur = plan.plaza !== null ? centre(plan.plaza) : { x: 0, y: 0 };
    return (a, b) => dist(a.centre, coeur) - dist(b.centre, coeur);
  }
  const score = new Map<string, number>();
  const s = (c: Candidat): number => {
    let v = score.get(c.cle);
    if (v === undefined) {
      v = deriveSeed(seed, "batiment", lieu.id, c.cle);
      score.set(c.cle, v);
    }
    return v;
  };
  return (a, b) => s(a) - s(b);
}

/** Le bâtiment de chaque lieu. Un lieu manque seulement si la ville n'a plus aucun bâtiment libre. */
export function batimentsDesLieux(plan: TownPlan, lieux: readonly LieuARaccorder[], seed: number): Map<string, BatimentDuPlan> {
  const tous = candidats(plan);
  const pris = new Set<string>();
  const result = new Map<string, BatimentDuPlan>();
  for (const lieu of lieux) {
    if (result.has(lieu.id)) continue;
    const ordre = rangeur(lieu, plan, seed);
    const libres = tous.filter((c) => !pris.has(c.cle));
    const paliers = QUARTIERS_VOULUS[lieu.type ?? "maison"];
    let choix: Candidat | undefined;
    for (const kinds of paliers) {
      choix = libres.filter((c) => kinds.includes(c.kind)).sort(ordre)[0];
      if (choix) break;
    }
    // Ensuite la ville, puis la campagne (un ermitage le veut ainsi d'emblée).
    choix ??= libres.filter((c) => c.withinCity).sort(ordre)[0] ?? libres.sort(ordre)[0];
    if (!choix) continue;
    pris.add(choix.cle);
    result.set(lieu.id, { ward: choix.ward, building: choix.building });
  }
  return result;
}

/** Un espace de rue au sens de V3.2-122 : un tronçon d'au plus 40 m, ou la place. */
export interface EspaceDeRue {
  /** Stable pour un même plan : `rue-<rue>-<tronçon>`, ou `place`. */
  readonly id: string;
  readonly template: "rue" | "place";
  /** Le tracé du tronçon (le contour, pour la place). */
  readonly line: readonly PlanPoint[];
  readonly length: number;
}

const LONGUEUR_MAX = 40;

function lerp(a: PlanPoint, b: PlanPoint, t: number): PlanPoint {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** Coupe une ligne brisée en `n` tronçons de même longueur. */
function tronconner(line: readonly PlanPoint[], n: number, total: number): PlanPoint[][] {
  const pas = total / n;
  const out: PlanPoint[][] = [];
  let courant: PlanPoint[] = [line[0]!];
  let fait = 0;
  let borne = pas;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    const seg = dist(a, b);
    while (out.length < n - 1 && fait + seg >= borne - 1e-9) {
      const p = lerp(a, b, seg === 0 ? 0 : (borne - fait) / seg);
      courant.push(p);
      out.push(courant);
      courant = [p];
      borne += pas;
    }
    courant.push(b);
    fait += seg;
  }
  out.push(courant);
  return out;
}

export function espacesDesRues(plan: TownPlan): EspaceDeRue[] {
  const espaces: EspaceDeRue[] = [];
  plan.streets.forEach((street, s) => {
    let total = 0;
    for (let i = 1; i < street.length; i++) total += dist(street[i - 1]!, street[i]!);
    if (total === 0) return;
    const n = Math.ceil(total / LONGUEUR_MAX);
    tronconner(street, n, total).forEach((line, k) => {
      espaces.push({ id: `rue-${s}-${k}`, template: "rue", line, length: total / n });
    });
  });
  if (plan.plaza !== null) {
    let tour = 0;
    for (let i = 0; i < plan.plaza.length; i++) tour += dist(plan.plaza[i]!, plan.plaza[(i + 1) % plan.plaza.length]!);
    espaces.push({ id: "place", template: "place", line: plan.plaza, length: tour });
  }
  return espaces;
}

function distanceAuSegment(p: PlanPoint, a: PlanPoint, b: PlanPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy });
}

function distanceALaLigne(p: PlanPoint, e: EspaceDeRue): number {
  const pts = e.template === "place" ? [...e.line, e.line[0]!] : e.line;
  let d = Number.POSITIVE_INFINITY;
  for (let i = 1; i < pts.length; i++) d = Math.min(d, distanceAuSegment(p, pts[i - 1]!, pts[i]!));
  return d;
}

/** L'espace de rue sur lequel donne un bâtiment : le plus proche de son centre (sa sortie « dehors »). */
export function rueDevant(plan: TownPlan, espaces: readonly EspaceDeRue[], b: BatimentDuPlan): EspaceDeRue {
  const c = centre(plan.wards[b.ward]!.buildings[b.building]!);
  let best = espaces[0]!;
  let bestD = Number.POSITIVE_INFINITY;
  for (const e of espaces) {
    const d = distanceALaLigne(c, e);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}
