import { CELL_WATER } from "../../schemas/blocks/mapGeometry";
import { deriveSeed } from "../seed";
import { cadreDe, rangDe } from "./cadre";
import { batirLEau, EAU } from "./eau";
import type { MondeDeLaContree } from "./monde";
import type { Socle } from "./sol";
import { batirLeTerrain } from "./terrain";
import { hasard, type PointKm } from "./trace";
import { batirLesVoies, VOIE } from "./voies";

/**
 * V5-11, rang 7 (§12.3) — les lieux que la simulation connaît déjà sans leur
 * donner d'endroit : relais (V4-214), lieux d'aventure (V4-43), camps de
 * bandes (V4-216), sources magiques, terres perdues. Chacun se pose d'après sa
 * propre identité et ce que la carte dit du terrain, jamais d'après le tirage
 * d'une cellule. Un lieu dont la page note déjà la place la garde (ADR 0222,
 * point 5).
 */
export const GENRES_DE_LIEU_CONNU = ["relais", "aventure", "camp", "source", "terre_perdue", "lieu"] as const;
export type GenreDeLieuConnu = (typeof GENRES_DE_LIEU_CONNU)[number];

export interface LieuConnu {
  /** L'identité du lieu, d'où sort son tirage. */
  id: string;
  genre: GenreDeLieuConnu;
  nom: string;
  /** Où le monde le situe : à tant de km d'une ville, ou au kilomètre d'un lien compté depuis `a`. */
  ancre: { siteId: string; km: number } | { a: string; b: string; km: number; surKm: number };
  /** La place notée sur sa page : elle fait foi. */
  place?: { i: number; j: number };
  /** Il lui faut de la pente (une mine), ou le bord de l'eau. */
  veut?: "pente" | "eau";
}
export interface LieuPose {
  id: string;
  genre: GenreDeLieuConnu;
  nom: string;
  i: number;
  j: number;
}

/** Autant de directions essayées autour de la ville avant de prendre la moins mauvaise. */
const ESSAIS = 14;

/** La case d'un lieu ; `null` si le monde ne sait pas le situer. */
export function placeDuLieu(monde: MondeDeLaContree, lieu: LieuConnu): { i: number; j: number } | null {
  if (lieu.place) return lieu.place;
  const { ancre } = lieu;
  if ("a" in ancre) {
    const trace = monde.traceDuLien(ancre.a, ancre.b);
    return trace && caseDuPoint(auKilometre(trace, ancre.km / ancre.surKm));
  }
  const ville = monde.villes.get(ancre.siteId);
  if (!ville) return null;
  const graine = deriveSeed(monde.graine, "contree", "lieu", lieu.id);
  const depart = hasard(graine, 0, 0) * 2 * Math.PI;
  let mieux: { i: number; j: number; note: number } | null = null;
  for (let e = 0; e < ESSAIS; e++) {
    // L'angle d'or : chaque essai regarde le plus loin possible des précédents.
    const angle = depart + e * 2.39996;
    const p = caseDuPoint({ x: ville.x + Math.cos(angle) * ancre.km, y: ville.y + Math.sin(angle) * ancre.km });
    const note = convenance(monde, p, lieu);
    if (note === null) continue;
    if (note >= 1) return p;
    if (mieux === null || note > mieux.note) mieux = { ...p, note };
  }
  return mieux && { i: mieux.i, j: mieux.j };
}

const caseDuPoint = (p: PointKm) => ({ i: Math.floor(p.x), j: Math.floor(p.y) });

/** De 0 (à défaut de mieux) à 1 (la place voulue) ; `null` : pas là. */
function convenance(monde: MondeDeLaContree, p: { i: number; j: number }, lieu: LieuConnu): number | null {
  const cadre = cadreDe({ x0: p.i, y0: p.j, x1: p.i + 1, y1: p.j + 1 }, 2);
  const terrain = batirLeTerrain(monde, cadre);
  const eaux = batirLEau(monde, terrain);
  const k = rangDe(cadre, p.i, p.j);
  if (terrain.cellule[k]! < 0 || monde.cellules[terrain.cellule[k]!]!.eau !== CELL_WATER.land || eaux.eau[k] !== EAU.aucune) return null;
  if ([...monde.villes.values()].some((v) => Math.hypot(v.x - p.i - 0.5, v.y - p.j - 0.5) < 2)) return 0;
  const voies = batirLesVoies(monde, terrain, eaux);
  // Une cache ou une ruine oubliée n'est pas au bord de la route.
  if (lieu.genre !== "lieu" && voies.voie[k] !== VOIE.aucune) return 0.1;
  if (lieu.veut === "pente") return Math.min(1, terrain.pente[k]! / 80);
  if (lieu.veut === "eau") return eaux.toute[k]! <= 1 ? 1 : 0.3;
  return 1;
}

/** Le point à cette part (de 0 à 1) d'un tracé. */
function auKilometre(trace: readonly PointKm[], part: number): PointKm {
  const longueurs = trace.slice(1).map((q, k) => Math.hypot(q.x - trace[k]!.x, q.y - trace[k]!.y));
  let reste = longueurs.reduce((a, b) => a + b, 0) * Math.min(1, Math.max(0, part));
  for (let k = 0; k < longueurs.length; k++) {
    if (reste <= longueurs[k]! || k === longueurs.length - 1) {
      const u = longueurs[k]! === 0 ? 0 : Math.min(1, reste / longueurs[k]!);
      const [p, q] = [trace[k]!, trace[k + 1]!];
      return { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u };
    }
    reste -= longueurs[k]!;
  }
  return trace[0]!;
}

/** Les lieux de cette cellule, parmi ceux déjà placés. */
export function lieuxDeLaCellule(numero: number, socle: Socle, poses: readonly LieuPose[]): LieuPose[] {
  const { terrain: t } = socle;
  return poses.filter((p) => {
    const k = rangDe(t.cadre, p.i, p.j);
    return k >= 0 && t.cellule[k] === numero;
  });
}

export function placerLesLieux(monde: MondeDeLaContree, lieux: readonly LieuConnu[]): LieuPose[] {
  return lieux.flatMap((l) => {
    const p = placeDuLieu(monde, l);
    return p ? [{ id: l.id, genre: l.genre, nom: l.nom, ...p }] : [];
  });
}
