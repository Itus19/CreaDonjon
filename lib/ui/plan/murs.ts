import { contourZone, type ContourZone } from "./outilDeZone";
import type { Point } from "./vue";
import type { MurDurable, ZonePeinte } from "./zonesDurables";

/** Le plan du combat (V4-208) : le tracé d'un mur, droit, en anneau ou à coudes. */

/** Les deux bouts d'un mur en ligne autour de son centre (mêmes conventions que le noyau : angle en degrés, y vers le bas). */
export function boutsDUnMur(mur: Pick<MurDurable, "angle" | "taille">, centre: Point): [Point, Point] {
  const r = (mur.angle * Math.PI) / 180;
  const h = mur.taille / 2;
  return [
    { x: centre.x - Math.cos(r) * h, y: centre.y - Math.sin(r) * h },
    { x: centre.x + Math.cos(r) * h, y: centre.y + Math.sin(r) * h },
  ];
}

// --- V4-181 (esquisse A) : le Mur de vent posé à coudes ---

/** La longueur d'un tracé à coudes (mètres). */
export function longueurDesCoudes(coudes: readonly Point[]): number {
  return coudes.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - coudes[i]!.x, q.y - coudes[i]!.y), 0);
}

/** Ce qui reste à tracer (mètres, au dixième), jamais moins de 0. */
export function longueurRestante(coudes: readonly Point[], tailleMax: number): number {
  return Math.max(0, Math.round((tailleMax - longueurDesCoudes(coudes)) * 10) / 10);
}

/**
 * Une touche ajoute un coude ; le dernier tronçon est coupé à la longueur qui reste (le serveur recoupe de
 * même). Une touche sur le dernier coude, ou quand tout est tracé, ne change rien.
 */
export function ajouterUnCoude(coudes: readonly Point[], p: Point, tailleMax: number): Point[] {
  const prec = coudes.at(-1);
  if (!prec) return [p];
  const d = Math.hypot(p.x - prec.x, p.y - prec.y);
  const reste = tailleMax - longueurDesCoudes(coudes);
  if (d < 0.05 || reste <= 0.05) return [...coudes];
  const t = Math.min(1, reste / d);
  return [...coudes, { x: Math.round((prec.x + (p.x - prec.x) * t) * 100) / 100, y: Math.round((prec.y + (p.y - prec.y) * t) * 100) / 100 }];
}

/** Une bande d'épaisseur `largeur` autour d'un tracé à coudes (un polygone : un bord à l'aller, l'autre au retour). */
export function bandeDesCoudes(points: readonly Point[], largeur: number): Point[] {
  const h = largeur / 2;
  const normale = (a: Point, b: Point) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / l, y: (b.x - a.x) / l };
  };
  const normales = points.map((_, i) => {
    const avant = i > 0 ? normale(points[i - 1]!, points[i]!) : null;
    const apres = i < points.length - 1 ? normale(points[i]!, points[i + 1]!) : null;
    const n = avant && apres ? { x: (avant.x + apres.x) / 2, y: (avant.y + apres.y) / 2 } : (avant ?? apres)!;
    const l = Math.hypot(n.x, n.y) || 1;
    return { x: n.x / l, y: n.y / l };
  });
  const gauche = points.map((p, i) => ({ x: p.x + normales[i]!.x * h, y: p.y + normales[i]!.y * h }));
  const droite = points.map((p, i) => ({ x: p.x - normales[i]!.x * h, y: p.y - normales[i]!.y * h }));
  return [...gauche, ...droite.reverse()];
}

/**
 * V4-143 — le dessin d'un mur : une bande fine le long du tracé (au moins
 * 30 cm, pour qu'on la voie), ou un anneau ; et la bande de son côté actif
 * (Mur de feu : 3 m du côté qui brûle), à droite ou à gauche du tracé tel
 * qu'on le voit, dedans ou dehors de l'anneau.
 */
export function murPeint(mur: MurDurable, centre: Point): Pick<ZonePeinte, "contour" | "etiquette" | "traitSeul" | "bande"> {
  const portee = mur.cote && mur.portee ? mur.portee : 0;
  if (mur.forme === "anneau") {
    const bande: ContourZone | undefined = portee > 0 ? { type: "cercle", centre, rayon: mur.cote === "inside" ? Math.max(0.1, mur.taille - portee / 2) : mur.taille + portee / 2 } : undefined;
    return { contour: { type: "cercle", centre, rayon: mur.taille }, etiquette: { x: centre.x, y: centre.y - mur.taille }, traitSeul: true, ...(bande ? { bande } : {}) };
  }
  if (mur.trace && mur.trace.length >= 2) {
    // V4-181 : un tracé à coudes (Mur de vent) : une bande qui suit chaque tronçon.
    const pts = mur.trace.map((p) => ({ x: centre.x + p.x, y: centre.y + p.y }));
    return { contour: { type: "polygone", points: bandeDesCoudes(pts, Math.max(mur.epaisseur, 0.3)) }, etiquette: { x: centre.x, y: centre.y - 0.6 } };
  }
  const [a, b] = boutsDUnMur(mur, centre);
  const contour = contourZone({ shape: "line", size: mur.taille, width: Math.max(mur.epaisseur, 0.3), origin: "point" }, a, b) ?? { type: "polygone" as const, points: [a, b] };
  let bande: ContourZone | undefined;
  if (portee > 0) {
    // La normale « à droite » du tracé a→b sur le plan (y vers le bas) : (−uy, ux).
    const r = (mur.angle * Math.PI) / 180;
    const s = mur.cote === "left" ? -1 : 1;
    const nx = -Math.sin(r) * s * portee;
    const ny = Math.cos(r) * s * portee;
    bande = { type: "polygone", points: [a, b, { x: b.x + nx, y: b.y + ny }, { x: a.x + nx, y: a.y + ny }] };
  }
  return { contour, etiquette: { x: centre.x, y: centre.y - 0.6 }, ...(bande ? { bande } : {}) };
}
