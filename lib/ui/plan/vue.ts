import { distance, type Point } from "@/src/core/rules/geometry";

/** Le plan du combat (V4-208) : où l'on regarde, les conversions entre l'écran (pixels) et le plan (mètres), la grille de 1,50 m. */

export type { Point };

// --- La vue : où l'on regarde, et de combien --------------------------------

/** `centre` est le point du plan (mètres) qui tombe au milieu du cadre. */
export interface VuePlan {
  zoom: number;
  centre: Point;
}

/** La taille du cadre, en pixels. */
export interface Cadre {
  largeur: number;
  hauteur: number;
}

/** Pixels par mètre à zoom 1 : 1,5 m (un contact) fait alors 48 px. */
export const PX_PAR_METRE = 32;
export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 8;
/** Les bornes du serveur (`zMetres`) : un jeton ne se pose pas au-delà. */
export const LIMITE_PLAN = 1000;

export const VUE_DEPART: VuePlan = { zoom: 1, centre: { x: 0, y: 0 } };

export function pixelsParMetre(vue: VuePlan): number {
  return PX_PAR_METRE * vue.zoom;
}

export function metresVersEcran(p: Point, vue: VuePlan, cadre: Cadre): Point {
  const k = pixelsParMetre(vue);
  return { x: cadre.largeur / 2 + (p.x - vue.centre.x) * k, y: cadre.hauteur / 2 + (p.y - vue.centre.y) * k };
}

export function ecranVersMetres(s: Point, vue: VuePlan, cadre: Cadre): Point {
  const k = pixelsParMetre(vue);
  return { x: vue.centre.x + (s.x - cadre.largeur / 2) / k, y: vue.centre.y + (s.y - cadre.hauteur / 2) / k };
}

const borner = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Faire glisser le plan de `dx`, `dy` pixels : le plan suit le doigt. */
export function deplacerVue(vue: VuePlan, dx: number, dy: number): VuePlan {
  const k = pixelsParMetre(vue);
  return { zoom: vue.zoom, centre: { x: vue.centre.x - dx / k, y: vue.centre.y - dy / k } };
}

/** Zoomer en gardant sous le doigt (ou le curseur) le point du plan qui s'y trouvait. */
export function zoomerAutour(vue: VuePlan, cadre: Cadre, ecran: Point, facteur: number): VuePlan {
  const sous = ecranVersMetres(ecran, vue, cadre);
  const zoom = borner(vue.zoom * facteur, ZOOM_MIN, ZOOM_MAX);
  const apres = ecranVersMetres(ecran, { zoom, centre: vue.centre }, cadre);
  return { zoom, centre: { x: vue.centre.x + (sous.x - apres.x), y: vue.centre.y + (sous.y - apres.y) } };
}

/** Une vue qui montre tous les points, avec une marge ; la vue de départ s'il n'y en a aucun. */
export function vueQuiCadre(points: readonly Point[], cadre: Cadre, marge = 3): VuePlan {
  if (points.length === 0) return VUE_DEPART;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const largeur = Math.max(12, Math.max(...xs) - Math.min(...xs) + 2 * marge);
  const hauteur = Math.max(12, Math.max(...ys) - Math.min(...ys) + 2 * marge);
  const zoom = borner(Math.min(cadre.largeur / (largeur * PX_PAR_METRE), cadre.hauteur / (hauteur * PX_PAR_METRE)), ZOOM_MIN, ZOOM_MAX);
  return { zoom, centre: { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 } };
}

// --- L'affichage des mètres --------------------------------------------------

/** Les mètres s'affichent au demi-mètre (le plan n'est pas une règle graduée). */
export function arrondiDemi(m: number): number {
  return Math.round(m * 2) / 2;
}

export function distanceAffichee(a: Point, b: Point): number {
  return arrondiDemi(distance(a, b));
}

/** Une position posée : au centimètre (pas de bruit de virgule flottante), dans les bornes que le serveur accepte. */
export function arrondiPose(p: Point): Point {
  const net = (n: number) => borner(Math.round(n * 100) / 100, -LIMITE_PLAN, LIMITE_PLAN) + 0;
  return { x: net(p.x), y: net(p.y) };
}

// --- La grille de 1,50 m (V4-155) --------------------------------------------

/** Une case du plan : 1,50 m (5 pieds). Les positions restent en mètres : la grille n'est qu'un aimant. */
export const CASE_M = 1.5;

/** Le centre de la case qui contient ce point : là où un jeton se pose. */
export function centreDeCase(p: Point): Point {
  const centre = (n: number) => (Math.floor(n / CASE_M) + 0.5) * CASE_M;
  return arrondiPose({ x: centre(p.x), y: centre(p.y) });
}

/** La distance en cases, diagonale comprise pour une case (règles 2024), et les mètres qu'elle fait. */
export function casesEntre(a: Point, b: Point): { cases: number; metres: number } {
  const cases = Math.round(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) / CASE_M);
  return { cases, metres: cases * CASE_M };
}

/**
 * Chaque jeton occupe sa case : si celle visée est prise, la plus proche libre
 * (les anneaux autour d'elle, du plus proche au plus loin). Le centre d'une
 * case n'est jamais confondu avec celui d'une autre : 0,5 m de tolérance.
 */
export function caseLibre(cible: Point, occupees: readonly Point[]): Point {
  const prise = (p: Point) => occupees.some((o) => Math.abs(o.x - p.x) < CASE_M / 2 && Math.abs(o.y - p.y) < CASE_M / 2);
  const c = centreDeCase(cible);
  if (!prise(c)) return c;
  for (let anneau = 1; anneau <= 20; anneau++) {
    let meilleure: Point | null = null;
    let dMeilleure = Infinity;
    for (let dx = -anneau; dx <= anneau; dx++) {
      for (let dy = -anneau; dy <= anneau; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== anneau) continue;
        const p = arrondiPose({ x: c.x + dx * CASE_M, y: c.y + dy * CASE_M });
        const d = Math.hypot(p.x - cible.x, p.y - cible.y);
        if (!prise(p) && d < dMeilleure) {
          meilleure = p;
          dMeilleure = d;
        }
      }
    }
    if (meilleure) return meilleure;
  }
  return c;
}

/** Les cases qu'il reste à parcourir ce tour-ci (négatif : au-delà de la vitesse), la case glissée comptée. */
export function casesRestantes(vitesseM: number, deplaceM: number, casesGlissees: number): number {
  return Math.floor((vitesseM - deplaceM) / CASE_M + 1e-9) - casesGlissees;
}

const LONGUEURS_RONDES = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500] as const;
const ECHELLE_MAX_PX = 120;

/** La barre d'échelle : la plus longue longueur ronde qui tient dans 120 px. */
export function echelleBarre(vue: VuePlan): { metres: number; px: number } {
  const k = pixelsParMetre(vue);
  let choix: number = LONGUEURS_RONDES[0];
  for (const m of LONGUEURS_RONDES) if (m * k <= ECHELLE_MAX_PX) choix = m;
  return { metres: choix, px: choix * k };
}
