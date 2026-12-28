import type { JetonPlan } from "./jetons";
import { boutsDUnMur } from "./murs";
import type { Point } from "./vue";
import type { CouchesDurables, MurDurable, ZoneDurable } from "./zonesDurables";

/** Le plan du combat (V4-208) : un mur qu'on brise, pan par pan ou couche par couche. */

// --- V4-179 (esquisse A) : un mur qu'on brise, pan par pan ---

/** Un pan de mur touché sur le plan : ce que sa petite carte montre, et de quoi le viser. */
export interface PanDeMurTouche {
  zoneId: string;
  /** L'objet du sort du mur : la cible du jet. */
  objetId: string;
  rang: number;
  /** « Mur de glace, pan 5 ». */
  label: string;
  /** `null` : un mur sans pans, qu'un sort fait tomber d'un coup (`tombeSous`). */
  ca: number | null;
  pv: number;
  restants: number;
  tombeSous?: string[];
  /** V4-181 (esquisse A) : un pan tombé (une brèche) et ses voisins encore debout, que le MJ peut faire s'effondrer. */
  tombe?: { voisins: number[] };
  /** V4-181 (esquisse A) : un mur en couches ; `rang` est la couche du dessus, la première debout. */
  couches?: CouchesDurables["liste"];
}

/** La place d'un point le long du tracé d'un mur : sa distance au tracé et son abscisse (mètres, depuis le premier bout ; l'angle × rayon pour un anneau). */
function surLeTrace(mur: MurDurable, centre: Point, p: Point): { distance: number; abscisse: number; longueur: number } {
  if (mur.forme === "anneau") {
    const d = Math.hypot(p.x - centre.x, p.y - centre.y);
    const angle = Math.atan2(p.y - centre.y, p.x - centre.x);
    return { distance: Math.abs(d - mur.taille), abscisse: (angle < 0 ? angle + 2 * Math.PI : angle) * mur.taille, longueur: 2 * Math.PI * mur.taille };
  }
  const [a, b] = boutsDUnMur(mur, centre);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return { distance: Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)), abscisse: t * Math.sqrt(l2), longueur: Math.sqrt(l2) };
}

/** Un point le long du tracé, à cette abscisse. */
function pointDuTrace(mur: MurDurable, centre: Point, abscisse: number): Point {
  if (mur.forme === "anneau") {
    const angle = mur.taille === 0 ? 0 : abscisse / mur.taille;
    return { x: centre.x + Math.cos(angle) * mur.taille, y: centre.y + Math.sin(angle) * mur.taille };
  }
  const [a, b] = boutsDUnMur(mur, centre);
  const t = mur.taille === 0 ? 0 : abscisse / mur.taille;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/**
 * Le pan de mur sous le doigt : le mur qu'on brise (ou qu'un sort fait
 * tomber) dont le tracé passe à moins d'une demi-case du point. Une brèche ne
 * se touche plus. Mêmes conventions que le noyau (`panDuPoint`).
 */
export function panDeMurSous(zones: readonly ZoneDurable[], jetons: readonly Pick<JetonPlan, "id" | "pos">[], p: Point): PanDeMurTouche | null {
  for (const z of zones) {
    const mur = z.mur;
    if (!mur || (!mur.pans && !mur.tombeSous && !mur.couches)) continue;
    const centre = jetons.find((j) => j.id === z.ancreId)?.pos;
    if (!centre) continue;
    const trace = surLeTrace(mur, centre, p);
    if (trace.distance > Math.max(mur.epaisseur / 2, 0.75)) continue;
    if (mur.couches) {
      const rang = mur.couches.liste.findIndex((c) => !c.tombee);
      const dessus = mur.couches.liste[rang];
      if (!dessus) continue;
      const pv = dessus.seuil ?? 0;
      return { zoneId: z.id, objetId: z.ancreId, rang, label: `${z.label}, couche ${dessus.label}`, ca: mur.couches.ca, pv, restants: Math.max(0, pv - dessus.degats), couches: mur.couches.liste };
    }
    if (!mur.pans) return { zoneId: z.id, objetId: z.ancreId, rang: 0, label: z.label, ca: null, pv: 0, restants: 0, tombeSous: mur.tombeSous ?? [] };
    const rang = Math.min(mur.pans.nombre - 1, Math.max(0, Math.floor(trace.abscisse / mur.pans.longueur)));
    if (mur.pans.breches.includes(rang)) {
      return { zoneId: z.id, objetId: z.ancreId, rang, label: `${z.label}, pan ${rang + 1}`, ca: mur.pans.ca, pv: mur.pans.pv, restants: 0, tombe: { voisins: voisinsDebout(mur.pans, rang, mur.forme === "anneau") } };
    }
    const subis = mur.pans.degats.find(([r]) => r === rang)?.[1] ?? 0;
    return {
      zoneId: z.id,
      objetId: z.ancreId,
      rang,
      label: `${z.label}, pan ${rang + 1}`,
      ca: mur.pans.ca,
      pv: mur.pans.pv,
      restants: Math.max(0, mur.pans.pv - subis),
      ...(mur.tombeSous ? { tombeSous: mur.tombeSous } : {}),
    };
  }
  return null;
}

/** V4-181 — les pans contigus d'un pan, encore debout (un anneau se referme : le dernier touche le premier). */
export function voisinsDebout(pans: { nombre: number; breches: number[] }, rang: number, anneau: boolean): number[] {
  const n = pans.nombre;
  const autour = [rang - 1, rang + 1].map((r) => (anneau ? (r + n) % n : r)).filter((r) => r >= 0 && r < n && r !== rang);
  return [...new Set(autour)].filter((r) => !pans.breches.includes(r));
}

/** Le dessin des pans : un trait à chaque jointure, et le tracé de chaque brèche (des points le long du tracé, pour un anneau). */
export function traitsDesPans(mur: MurDurable, centre: Point): { jointures: [Point, Point][]; breches: Point[][] } {
  const pans = mur.pans;
  if (!pans) return { jointures: [], breches: [] };
  const longueur = mur.forme === "anneau" ? 2 * Math.PI * mur.taille : mur.taille;
  const demi = Math.max(mur.epaisseur, 0.3) / 2 + 0.25;
  const jointures: [Point, Point][] = [];
  for (let r = 1; r < pans.nombre; r++) {
    const p = pointDuTrace(mur, centre, r * pans.longueur);
    // La normale au tracé en ce point.
    const n = mur.forme === "anneau" ? { x: (p.x - centre.x) / (mur.taille || 1), y: (p.y - centre.y) / (mur.taille || 1) } : { x: -Math.sin((mur.angle * Math.PI) / 180), y: Math.cos((mur.angle * Math.PI) / 180) };
    jointures.push([
      { x: p.x - n.x * demi, y: p.y - n.y * demi },
      { x: p.x + n.x * demi, y: p.y + n.y * demi },
    ]);
  }
  const breches = pans.breches.map((r) => {
    const de = r * pans.longueur;
    const a = Math.min(longueur, (r + 1) * pans.longueur);
    const pas = Math.max(1, Math.ceil((a - de) / 0.5));
    return Array.from({ length: pas + 1 }, (_, i) => pointDuTrace(mur, centre, de + ((a - de) * i) / pas));
  });
  return { jointures, breches };
}
