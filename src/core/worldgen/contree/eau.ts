import { CELL_WATER } from "../../schemas/blocks/mapGeometry";
import { distances, rangDe, rectDe } from "./cadre";
import { oasisDe, graineDuBatisseur, type MondeDeLaContree } from "./monde";
import type { Terrain } from "./terrain";
import { casesDeLaLigne, dansLeContour, hasard, type PointKm } from "./trace";

/**
 * V5-11, rang 2 (§12.3) — l'eau : la mer et les lacs au contour froissé, les
 * rivières au tracé fin, les gués possibles, et au désert les oasis dont vit
 * une cellule habitée. Le tracé vient de l'arête ou du tronçon, jamais de la
 * cellule qui demande : il est le même des deux côtés.
 */
export const EAU = { aucune: 0, riviere: 1, lac: 2, mer: 3, oasis: 4 } as const;

export interface Eaux {
  eau: Uint8Array;
  /** 1 : on y passe à pied. */
  gue: Uint8Array;
  /** La distance en cases à l'eau douce, et à toute eau ; plafonnée à `LOIN`. */
  douce: Uint8Array;
  toute: Uint8Array;
}
export const LOIN = 7;
/** Au-delà de cette largeur d'Azgaar ou de cette pente, une rivière ne se passe pas à gué. */
const LARGEUR_D_UN_GUE = 1.3;
const PENTE_D_UN_GUE = 45;

export function batirLEau(monde: MondeDeLaContree, t: Terrain): Eaux {
  const { cadre } = t;
  const n = cadre.l * cadre.h;
  const [eau, gue] = [new Uint8Array(n), new Uint8Array(n)];
  const deLaCellule = (c: number) => ({ [CELL_WATER.land]: EAU.aucune, [CELL_WATER.sea]: EAU.mer, [CELL_WATER.lake]: EAU.lac })[monde.cellules[c]!.eau];
  for (let k = 0; k < n; k++) if (t.cellule[k]! >= 0) eau[k] = deLaCellule(t.cellule[k]!);

  // Entre la côte droite et la côte froissée, la terre et l'eau s'échangent.
  const r = rectDe(cadre);
  const vues = new Set<string>();
  for (const c of monde.autour(r, monde.espacement)) for (const a of c.aretes) {
    const autre = monde.cellules[a.voisine]!;
    if ((c.eau === CELL_WATER.land) === (autre.eau === CELL_WATER.land)) continue;
    const cle = a.sommets.join("|");
    if (vues.has(cle)) continue;
    vues.add(cle);
    echanger(monde.cote(a), deLaCellule(c.eau === CELL_WATER.land ? autre.numero : c.numero));
  }
  function echanger(contour: readonly PointKm[], mouille: number) {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of contour) [x0, y0, x1, y1] = [Math.min(x0, p.x), Math.min(y0, p.y), Math.max(x1, p.x), Math.max(y1, p.y)];
    for (let j = Math.max(cadre.j0, Math.floor(y0)); j <= Math.min(cadre.j0 + cadre.h - 1, y1); j++) for (let i = Math.max(cadre.i0, Math.floor(x0)); i <= Math.min(cadre.i0 + cadre.l - 1, x1); i++) {
      if (!dansLeContour(contour, i + 0.5, j + 0.5)) continue;
      const k = rangDe(cadre, i, j);
      if (t.cellule[k]! >= 0) eau[k] = eau[k] === EAU.aucune ? mouille : EAU.aucune;
    }
  }

  for (const riviere of monde.rivieresDans(r)) for (const [i, j] of casesDeLaLigne(riviere.ligne)) {
    const k = rangDe(cadre, i, j);
    if (k < 0 || t.cellule[k]! < 0 || eau[k] === EAU.mer || eau[k] === EAU.lac) continue;
    // Deux rivières dans la même case : la plus large décide du gué.
    const passe = riviere.largeur <= LARGEUR_D_UN_GUE && t.pente[k]! <= PENTE_D_UN_GUE ? 1 : 0;
    gue[k] = eau[k] === EAU.riviere ? gue[k]! & passe : passe;
    eau[k] = EAU.riviere;
  }
  for (const c of monde.autour(r, monde.espacement)) for (const o of oasisDeLaCellule(monde, c.numero)) {
    const k = rangDe(cadre, o.i, o.j);
    if (k >= 0 && eau[k] === EAU.aucune) eau[k] = EAU.oasis;
  }

  const estDouce = (k: number) => eau[k] === EAU.riviere || eau[k] === EAU.lac || eau[k] === EAU.oasis;
  return { eau, gue, douce: distances(cadre, estDouce, LOIN), toute: distances(cadre, (k) => eau[k] !== EAU.aucune, LOIN) };
}

/** Les cases d'oasis d'une cellule de désert : celle de sa ville d'abord, puis des points tirés autour de son centre. */
function oasisDeLaCellule(monde: MondeDeLaContree, numero: number): { i: number; j: number }[] {
  const c = monde.cellules[numero]!;
  const combien = oasisDe(c);
  if (combien === 0) return [];
  const ville = c.pays === null ? undefined : monde.villes.get(c.pays);
  const out = ville && ville.cellule === numero ? [{ i: Math.floor(ville.x), j: Math.floor(ville.y) }] : [];
  const graine = graineDuBatisseur(monde, numero, "oasis");
  // Au plus loin de la moitié du plus petit rayon : une oasis ne sort pas de sa cellule.
  const rayon = Math.min(...c.aretes.map((a) => Math.hypot((a.a.x + a.b.x) / 2 - c.x, (a.a.y + a.b.y) / 2 - c.y)), monde.espacement / 2) * 0.7;
  for (let k = 0; out.length < combien; k++) {
    const [angle, d] = [hasard(graine, k, 0) * 2 * Math.PI, rayon * Math.sqrt(hasard(graine, k, 1))];
    out.push({ i: Math.floor(c.x + Math.cos(angle) * d), j: Math.floor(c.y + Math.sin(angle) * d) });
  }
  return out;
}
