import { SeededRng } from "../../dice/rng";
import type { Room } from "../../schemas/blocks/rooms";
import type { OccupantPlaceType } from "../occupants";
import { deriveSeed } from "../seed";
import { EXIT_METRES, MAX_SPACE_METRES, type ExitInput, type Side, type SpaceTemplate } from "../spacePlan";
import { MAIN_SPACE_KEY } from "../spacePlanEdits";
import { spaceTemplateFor, type SpaceKind } from "../spaceTemplates";
import type { BesoinDUnLieu } from "../ville/lieuxDuPlan";
import type { Enveloppe } from "./enveloppe";

/**
 * V5-13 (specs/generation-du-monde.md §12.6) — les pièces d'un lieu dans
 * l'empreinte de son bâtiment. Pur et déterministe : l'enveloppe, les pièces de
 * la page, une graine ; rien n'est stocké.
 *
 * Les pièces se posent **une par une, dans l'ordre de la page** : une pièce qui
 * s'ajoute en cours de partie prend ce qui reste, elle ne déplace jamais les
 * autres. Une pièce visitée reste ainsi la même.
 *
 * Tout se compte en demi-mètres entiers, la rue au sud ; le résultat est tourné
 * du bon côté à la fin.
 */

/** Le gabarit de l'espace principal d'après le genre du lieu. */
export const GABARIT_PRINCIPAL: Record<OccupantPlaceType, SpaceKind> = {
  inn: "salle-commune",
  tavern: "salle-commune",
  temple: "nef",
  market: "place",
  barracks: "salle-commune",
  workshop: "atelier",
  hermitage: "piece",
  embassy: "piece",
  bathhouse: "salle-commune",
  burial_ground: "place",
  street: "place",
  smoking_den: "salle-commune",
  gambling_house: "salle-commune",
  brothel: "salle-commune",
  fighting_pit: "salle-commune",
};

/** À ciel ouvert, ou sur la parcelle : jamais dans le bâtiment. */
const SUR_LA_PARCELLE: ReadonlySet<string> = new Set(["cour", "ecurie", "rue", "ruelle", "place", "quai"]);
const SOUS_TERRE: ReadonlySet<string> = new Set(["cave"]);
/** Ce qui se tient au rez-de-chaussée quand il y a la place ; le reste monte. */
const AU_REZ: ReadonlySet<string> = new Set(["cuisine", "atelier", "forge", "boutique", "entrepot", "salle-commune", "nef"]);

export const ETAGES_MAX = 3;
/** Les murs et les passages. */
const PART_DES_MURS = 1.15;
/** Des pièces ne pavent jamais tout un étage : il faut plus que leur somme. */
const PART_DES_RESTES = 1.6;
/** En demi-mètres : un reste plus étroit ne fait pas une pièce, sa voisine le prend. */
const RESTE_MIN = 5;
const u = (m: number) => Math.max(1, Math.round(m * 2));
const PORTE = u(EXIT_METRES);

export type PieceDuLieu = Pick<Room, "id" | "name" | "exposure" | "kind" | "floor" | "next_to">;

export function gabaritDuLieu(type: OccupantPlaceType | null, exposure?: Room["exposure"]): SpaceTemplate {
  return spaceTemplateFor({ name: "", kind: type ? GABARIT_PRINCIPAL[type] : undefined, exposure });
}
const gabaritDe = (r: PieceDuLieu): SpaceTemplate => spaceTemplateFor({ name: r.name, kind: r.kind, exposure: r.exposure });
const dansLeBatiment = (r: PieceDuLieu, g: SpaceTemplate) => (r.exposure === undefined || r.exposure === "indoor") && !SUR_LA_PARCELLE.has(g.key);
const surfaceMin = (g: SpaceTemplate) => g.width[0] * g.depth[0];

/** Ce qu'il faut à un lieu, en mètres carrés, murs compris (point 1) : au sol pour sa salle, et en tout. La cave ne compte pas. */
export function besoinDuLieu(type: OccupantPlaceType | null, rooms: readonly PieceDuLieu[]): BesoinDUnLieu {
  const principal = gabaritDuLieu(type);
  const aCiel = SUR_LA_PARCELLE.has(principal.key);
  const sol = aCiel ? 0 : surfaceMin(principal);
  const cotes = aCiel ? [0, 0] : [principal.width[0], principal.depth[0]];
  const pieces = rooms.map((r) => ({ r, g: gabaritDe(r) })).filter(({ r, g }) => dansLeBatiment(r, g) && !SOUS_TERRE.has(g.key));
  return { petit: Math.min(...cotes), grand: Math.max(...cotes), sol: Math.round(sol * PART_DES_MURS), total: Math.round((sol + pieces.reduce((s, p) => s + surfaceMin(p.g), 0)) * PART_DES_RESTES) };
}

interface Rect {
  x: number;
  y: number;
  w: number;
  d: number;
}
/** En mètres, depuis le coin nord-ouest de l'enveloppe. */
export interface PlaceDUnePiece extends Rect {
  /** 0 : le rez-de-chaussée ; -1 : la cave. */
  etage: number;
}

export interface Emboitement {
  /** Vide : le lieu ne tient pas dans son bâtiment, son plan est un schéma hors échelle (point 6). */
  readonly places: ReadonlyMap<string, PlaceDUnePiece>;
  /** Les sorties d'une pièce, avec leur mur quand elle est posée (point 5). */
  sortiesDe(cle: string): ExitInput[];
}

/** Les mesures d'un gabarit, dans un sens puis dans l'autre. */
function sensDe(g: SpaceTemplate): { w: readonly [number, number]; d: readonly [number, number] }[] {
  const [w, d] = [[u(g.width[0]), u(g.width[1])] as const, [u(g.depth[0]), u(g.depth[1])] as const];
  return [{ w, d }, { w: d, d: w }];
}

/** Ce qu'on prend de `libre` : ce qu'on veut, ou tout quand le reste ne servirait à rien. */
const prendre = (voulu: number, libre: number): number => (libre - voulu < RESTE_MIN ? libre : voulu);

function poserLaPrincipale(L: number, P: number, g: SpaceTemplate, rng: SeededRng): Rect | null {
  const part = 0.5 + rng.nextInt(20) / 100;
  for (const s of sensDe(g)) {
    // Une maison un peu juste fait une salle un peu petite : un mètre de moins dans chaque sens, au plus.
    if (L < s.w[0] - 2 || P < s.d[0] - 2) continue;
    const w = prendre(Math.min(L, s.w[1]), L);
    const d = prendre(Math.min(P, s.d[1], Math.max(s.d[0], Math.round(P * part))), P);
    return { x: 0, y: P - d, w, d };
  }
  return null;
}

/** Le mur commun de deux pièces, vu de `a`, s'il a la place d'une porte. */
function murCommun(a: Rect, b: Rect): { side: Side; de: number; a: number } | null {
  const [x0, x1] = [Math.max(a.x, b.x), Math.min(a.x + a.w, b.x + b.w)];
  const [y0, y1] = [Math.max(a.y, b.y), Math.min(a.y + a.d, b.y + b.d)];
  if (x1 - x0 >= PORTE && (a.y === b.y + b.d || b.y === a.y + a.d)) return { side: a.y === b.y + b.d ? "north" : "south", de: x0, a: x1 };
  if (y1 - y0 >= PORTE && (a.x === b.x + b.w || b.x === a.x + a.w)) return { side: a.x === b.x + b.w ? "west" : "east", de: y0, a: y1 };
  return null;
}

/** Ce qui reste d'un rectangle dont on a pris un coin : deux rectangles, coupés pour que le plus grand soit le plus grand possible. */
function restes(r: Rect, pris: Rect): Rect[] {
  const x = pris.x === r.x ? r.x + pris.w : r.x;
  const y = pris.y === r.y ? r.y + pris.d : r.y;
  const [w, d] = [r.w - pris.w, r.d - pris.d];
  const coupes: Rect[][] = [
    [{ x, y: r.y, w, d: r.d }, { x: pris.x, y, w: pris.w, d }],
    [{ x, y: pris.y, w, d: pris.d }, { x: r.x, y, w: r.w, d }],
  ].map((l) => l.filter((q) => q.w > 0 && q.d > 0));
  const grand = (l: Rect[]) => Math.max(0, ...l.map((q) => q.w * q.d));
  return grand(coupes[0]!) >= grand(coupes[1]!) ? coupes[0]! : coupes[1]!;
}

function etagesDe(r: PieceDuLieu, g: SpaceTemplate): number[] {
  if (r.floor !== undefined) return [r.floor];
  if (SOUS_TERRE.has(g.key)) return [-1];
  return AU_REZ.has(g.key) ? [0, 1, 2] : [1, 2, 0];
}

function poserLesPieces(p: { L: number; P: number; type: OccupantPlaceType | null; rooms: readonly PieceDuLieu[]; seed: number }): Map<string, PlaceDUnePiece> {
  const { L, P } = p;
  const places = new Map<string, PlaceDUnePiece>();
  const graine = (cle: string) => new SeededRng(deriveSeed(p.seed, "emboitement", cle));
  const principal = gabaritDuLieu(p.type);
  const salle = SUR_LA_PARCELLE.has(principal.key) ? null : poserLaPrincipale(L, P, principal, graine(MAIN_SPACE_KEY));
  if (!salle) return places;
  const tout: Rect = { x: 0, y: 0, w: L, d: P };
  places.set(MAIN_SPACE_KEY, { ...salle, etage: 0 });
  const libres = new Map<number, Rect[]>([[0, restes(tout, salle)]]);
  for (const r of p.rooms) {
    const g = gabaritDe(r);
    if (!dansLeBatiment(r, g)) continue;
    const rng = graine(r.id);
    // Entre un septième et la moitié de la fourchette : les pièces d'une maison sont plutôt petites.
    const [pw, pd] = [15 + rng.nextInt(40), 15 + rng.nextInt(40)];
    for (const etage of etagesDe(r, g)) {
      const la = libres.get(etage) ?? [tout];
      const voisines = (r.next_to ?? []).map((id) => places.get(id)).filter((v) => v?.etage === etage);
      const choix = la
        .flatMap((libre) => {
          const s = sensDe(g).find((x) => libre.w >= x.w[0] && libre.d >= x.d[0]);
          return s ? [{ libre, s, pres: voisines.some((v) => murCommun(v!, libre) !== null) }] : [];
        })
        // D'abord contre la voisine que dit la page, puis dans le plus petit reste qui suffit.
        .sort((a, b) => Number(b.pres) - Number(a.pres) || a.libre.w * a.libre.d - b.libre.w * b.libre.d || a.libre.y - b.libre.y || a.libre.x - b.libre.x)[0];
      if (!choix) continue;
      const { libre, s } = choix;
      const w = prendre(Math.min(libre.w, s.w[0] + Math.round(((s.w[1] - s.w[0]) * pw) / 100)), libre.w);
      const d = prendre(Math.min(libre.d, s.d[0] + Math.round(((s.d[1] - s.d[0]) * pd) / 100)), libre.d);
      // Au rez-de-chaussée, contre le mur de la salle ; ailleurs, au fond.
      const prise: Rect = { x: libre.x, y: etage === 0 ? libre.y + libre.d - d : libre.y, w, d };
      places.set(r.id, { ...prise, etage });
      libres.set(etage, [...la.filter((q) => q !== libre), ...restes(libre, prise)]);
      break;
    }
  }
  return places;
}

/** Au plus tant de pièces ont leur porte dans la salle : au-delà, il n'y a plus de mur libre. */
const PORTES_DE_LA_SALLE = 8;

export function emboiter(p: { enveloppe: Enveloppe; type: OccupantPlaceType | null; rooms: readonly PieceDuLieu[]; seed: number }): Emboitement {
  const { enveloppe: e, rooms } = p;
  const enTravers = e.rue === "east" || e.rue === "west";
  // `L` le long de la rue, `P` vers le fond.
  const [L, P] = enTravers ? [u(e.d), u(e.w)] : [u(e.w), u(e.d)];
  const places = poserLesPieces({ ...p, L, P });
  const surLaParcelle = new Set(rooms.filter((r) => !dansLeBatiment(r, gabaritDe(r))).map((r) => r.id));

  /** Le bord gauche d'une porte au milieu d'un pan de mur, en mètres depuis le coin de la pièce. */
  const auMilieu = (de: number, a: number, coin: number) => (Math.floor((de + a - PORTE) / 2) - coin) / 2;
  const porte = (cle: string, vers: string): ExitInput => {
    const [a, b] = [places.get(cle), places.get(vers)];
    if (!a) return { to: vers };
    // Une cour ou un jardin est derrière la maison ; ce qui n'a pas trouvé place, on ne sait où.
    if (!b) return surLaParcelle.has(vers) ? { to: vers, side: "north" } : { to: vers };
    // Un seul escalier par pièce, au bout du mur du fond : tout ce qui est à un autre étage y passe.
    if (a.etage !== b.etage) return { to: vers, side: "north", at: 0, stairs: b.etage > a.etage ? "up" : "down" };
    const mur = murCommun(a, b);
    if (mur) return { to: vers, side: mur.side, at: auMilieu(mur.de, mur.a, mur.side === "north" || mur.side === "south" ? a.x : a.y) };
    // Sans mur commun, un passage les relie, du côté où l'autre se trouve.
    const [dx, dy] = [b.x + b.w / 2 - a.x - a.w / 2, b.y + b.d / 2 - a.y - a.d / 2];
    return { to: vers, side: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "east" : "west") : dy > 0 ? "south" : "north" };
  };
  const tourner = (x: ExitInput, a: PlaceDUnePiece): ExitInput => {
    if (x.side === undefined) return x;
    const long = (x.side === "north" || x.side === "south" ? a.w : a.d) / 2;
    const [side, aLEnvers] = TOUR[e.rue][x.side];
    return { ...x, side, ...(x.at === undefined ? {} : { at: aLEnvers ? Math.max(0, long - x.at - EXIT_METRES) : x.at }) };
  };

  return {
    places: new Map([...places].map(([cle, r]) => [cle, { ...enMetres(tournerLeRect(r, e.rue, L, P)), etage: r.etage }])),
    sortiesDe: (cle) => {
      const ici = places.get(cle);
      if (cle === MAIN_SPACE_KEY) {
        const entree: ExitInput = ici ? { to: "dehors", side: "south", at: auMilieu(ici.x, ici.x + ici.w, ici.x) } : { to: "dehors" };
        const sorties = [entree, ...rooms.slice(0, PORTES_DE_LA_SALLE).map((r) => porte(cle, r.id))];
        return ici ? sorties.map((x) => tourner(x, ici)) : sorties;
      }
      const vers = porte(cle, MAIN_SPACE_KEY);
      if (!ici) return [vers];
      // Deux pièces ont une porte entre elles quand la page les dit voisines et qu'elles se touchent.
      const ditesPar = (a: string, b: string) => rooms.find((r) => r.id === a)?.next_to?.includes(b) ?? false;
      const voisines = rooms.filter((r) => {
        const la = places.get(r.id);
        return r.id !== cle && la?.etage === ici.etage && (ditesPar(cle, r.id) || ditesPar(r.id, cle)) && murCommun(ici, la) !== null;
      });
      return [vers, ...voisines.map((r) => porte(cle, r.id))].map((x) => tourner(x, ici));
    },
  };
}

const enMetres = (r: Rect): Rect => ({ x: r.x / 2, y: r.y / 2, w: Math.min(MAX_SPACE_METRES, r.w / 2), d: Math.min(MAX_SPACE_METRES, r.d / 2) });

/** Où va chaque mur quand la rue n'est pas au sud, et si on le lit alors à l'envers. */
const TOUR: Record<Side, Record<Side, readonly [Side, boolean]>> = {
  south: { north: ["north", false], south: ["south", false], west: ["west", false], east: ["east", false] },
  north: { north: ["south", true], south: ["north", true], west: ["east", true], east: ["west", true] },
  east: { south: ["east", true], north: ["west", true], west: ["south", false], east: ["north", false] },
  west: { south: ["west", false], north: ["east", false], west: ["north", true], east: ["south", true] },
};

function tournerLeRect(r: Rect, rue: Side, L: number, P: number): Rect {
  switch (rue) {
    case "south":
      return r;
    case "north":
      return { x: L - r.x - r.w, y: P - r.y - r.d, w: r.w, d: r.d };
    case "east":
      return { x: r.y, y: L - r.x - r.w, w: r.d, d: r.w };
    case "west":
      return { x: P - r.y - r.d, y: r.x, w: r.d, d: r.w };
  }
}
