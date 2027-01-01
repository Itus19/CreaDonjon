import { enveloppeDuBatiment } from "../lieu/enveloppe";
import type { OccupantPlaceType } from "../occupants";
import { deriveSeed } from "../seed";
import type { PlaceNotee } from "./placesNotees";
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
 * - V5-13 : un lieu dont la page a noté la place la garde, quoi que devienne le
 *   plan ; un lieu qui dit ses pièces cherche un bâtiment où elles tiennent.
 * - Une rue du plan se découpe en espaces d'au plus 40 m (§2), la place en est un.
 */

/** V5-13 — ce qu'il faut à un lieu, en mètres : le petit et le grand côté de sa salle, sa surface au sol, et celle de toutes ses pièces. */
export interface BesoinDUnLieu {
  readonly petit: number;
  readonly grand: number;
  readonly sol: number;
  readonly total: number;
}

export interface LieuARaccorder {
  readonly id: string;
  /** Le genre lu dans son infobox ou son nom (`placeTypeOf`) ; `null` pour une maison, un lieu sans genre. */
  readonly type: OccupantPlaceType | null;
  /** V5-13 : la surface qu'il lui faut, au sol et en tout (`besoinDuLieu`). Absente : n'importe quel bâtiment. */
  readonly besoin?: BesoinDUnLieu;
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
  street: [],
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

/** V5-13 : le rez-de-chaussée et deux étages. */
const NIVEAUX = 3;
/** Au plus tant de bâtiments mesurés par palier : au-delà, le quartier n'en a pas d'assez grand. */
const BATIMENTS_MESURES = 60;

function contient(forme: readonly PlanPoint[], p: PlanPoint): boolean {
  let dedans = false;
  for (let i = 0, j = forme.length - 1; i < forme.length; j = i++) {
    const [a, b] = [forme[i]!, forme[j]!];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) dedans = !dedans;
  }
  return dedans;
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

/** V5-13 : le bâtiment qui se tient à la place notée : celui qui contient le point, sinon le plus proche. */
function aLaPlace(plan: TownPlan, libres: readonly Candidat[], place: PlanPoint): Candidat | undefined {
  const pres = [...libres].sort((a, b) => dist(a.centre, place) - dist(b.centre, place));
  return pres.slice(0, 8).find((c) => contient(plan.wards[c.ward]!.buildings[c.building]!, place)) ?? pres[0];
}

/**
 * Le bâtiment de chaque lieu. Un lieu manque seulement si la ville n'a plus aucun bâtiment libre.
 * V5-14 : `main` est ce que le MJ a retouché ; un lieu épinglé se sert avant tous les autres, et un
 * bâtiment posé à la main ne reçoit que lui (ou un lieu dont la place y est notée).
 */
export function batimentsDesLieux(plan: TownPlan, lieux: readonly LieuARaccorder[], seed: number, places: Readonly<Record<string, PlaceNotee>> = {}, main?: { epingles: ReadonlyMap<string, BatimentDuPlan>; poses: ReadonlySet<string> }): Map<string, BatimentDuPlan> {
  const tous = candidats(plan);
  const pris = new Set<string>();
  const result = new Map<string, BatimentDuPlan>();
  // Le MJ a montré ce bâtiment-là, même un de ceux que le tirage ne donne à personne ; rasé depuis, il ne vaut plus.
  for (const { id } of lieux) {
    const b = main?.epingles.get(id);
    const cle = b && `${b.ward}:${b.building}`;
    if (!cle || pris.has(cle) || (plan.wards[b.ward]?.buildings[b.building]?.length ?? 0) < 3) continue;
    pris.add(cle);
    result.set(id, b);
  }
  for (const lieu of lieux) {
    const place = places[lieu.id];
    if (!place || result.has(lieu.id)) continue;
    const c = aLaPlace(plan, tous.filter((x) => !pris.has(x.cle)), place);
    if (!c) continue;
    pris.add(c.cle);
    result.set(lieu.id, { ward: c.ward, building: c.building });
  }
  for (const lieu of lieux) {
    if (result.has(lieu.id)) continue;
    const ordre = rangeur(lieu, plan, seed);
    const libres = tous.filter((c) => !pris.has(c.cle) && !main?.poses.has(c.cle));
    const paliers = QUARTIERS_VOULUS[lieu.type ?? "maison"];
    let choix: Candidat | undefined;
    if (lieu.besoin) {
      // V5-13 : d'abord un bâtiment assez grand, dans les quartiers voulus puis dans la ville ; sinon le plus grand des quartiers voulus.
      const { petit, grand, sol, total } = lieu.besoin;
      const assez = libres.filter((c) => c.aire >= sol && c.aire * NIVEAUX >= total);
      // La surface ne suffit pas : un bâtiment en pointe ne loge pas une salle. On mesure le rectangle qui y tient, à moins d'un mètre près.
      const tient = (c: Candidat) => {
        const e = enveloppeDuBatiment(plan.wards[c.ward]!.buildings[c.building]!, c.centre);
        return Math.min(e.w, e.d) >= petit - 1 && Math.max(e.w, e.d) >= grand - 1 && e.w * e.d * NIVEAUX >= total;
      };
      const premier = (vrai: (c: Candidat) => boolean) => assez.filter(vrai).sort(ordre).slice(0, BATIMENTS_MESURES).find(tient);
      for (const kinds of paliers) choix ??= premier((c) => kinds.includes(c.kind));
      choix ??= premier((c) => c.withinCity);
      choix ??= libres.filter((c) => paliers.some((kinds) => kinds.includes(c.kind))).sort((a, b) => b.aire - a.aire)[0];
    }
    for (const kinds of paliers) {
      if (choix) break;
      choix = libres.filter((c) => kinds.includes(c.kind)).sort(ordre)[0];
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

function auSegment(p: PlanPoint, a: PlanPoint, b: PlanPoint): PlanPoint {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return { x: a.x + t * dx, y: a.y + t * dy };
}

/** Le point d'un espace de rue le plus proche de `p`. */
function surLaLigne(p: PlanPoint, e: EspaceDeRue): PlanPoint {
  const pts = e.template === "place" ? [...e.line, e.line[0]!] : e.line;
  let mieux = pts[0]!;
  for (let i = 1; i < pts.length; i++) {
    const q = auSegment(p, pts[i - 1]!, pts[i]!);
    if (dist(p, q) < dist(p, mieux)) mieux = q;
  }
  return mieux;
}

/** L'espace de rue sur lequel donne un bâtiment : le plus proche de son centre (sa sortie « dehors »). */
export function rueDevant(plan: TownPlan, espaces: readonly EspaceDeRue[], b: BatimentDuPlan): EspaceDeRue {
  const c = centre(plan.wards[b.ward]!.buildings[b.building]!);
  let best = espaces[0]!;
  let bestD = Number.POSITIVE_INFINITY;
  for (const e of espaces) {
    const d = dist(c, surLaLigne(c, e));
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

/** V5-13 — ce que la page d'une ville note d'un lieu : le centre de son bâtiment, l'enveloppe de ses pièces, son côté rue. */
export function placeANoter(plan: TownPlan, espaces: readonly EspaceDeRue[], b: BatimentDuPlan): PlaceNotee {
  const forme = plan.wards[b.ward]!.buildings[b.building]!;
  const c = centre(forme);
  // Sans rue (un hameau de trois maisons), la porte regarde le centre.
  const rue = espaces.length > 0 ? surLaLigne(c, rueDevant(plan, espaces, b)) : { x: 0, y: 0 };
  const e = enveloppeDuBatiment(forme, rue);
  const metres = (n: number) => Math.round(n * 10) / 10;
  return { x: metres(c.x), y: metres(c.y), w: e.w, d: e.d, street: e.rue };
}
