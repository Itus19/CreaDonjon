import { areaTargets, distance, type AreaPlacement } from "@/src/core/rules/geometry";
import type { JetonPlan } from "./jetons";
import type { Point } from "./vue";

/** Le plan du combat (V4-208) : l'outil de zone, son aperçu et son contour. */

// --- L'outil de zone ---------------------------------------------------------

export interface ZoneAPoser {
  spec: AreaPlacement;
  /** Le participant qui lance : son jeton est l'origine d'une zone « depuis soi ». */
  lanceurId: string;
  /** Portée en mètres d'une zone posée à un point. */
  portee?: number;
}

export type EtapeZone = "point" | "aim";

/** Ce que le joueur doit poser : un point (origine « point »), une direction (cône, ligne). */
export function etapesZone(spec: AreaPlacement): EtapeZone[] {
  const etapes: EtapeZone[] = [];
  if (spec.origin === "point") etapes.push("point");
  if (spec.shape === "cone" || spec.shape === "line") etapes.push("aim");
  return etapes;
}

export function etapeSuivante(spec: AreaPlacement, pose: { point?: Point; aim?: Point }): EtapeZone | null {
  return etapesZone(spec).find((e) => pose[e] === undefined) ?? null;
}

export type ApercuZone =
  | { etat: "ok"; ids: string[]; origine: Point; aim?: Point }
  | { etat: "incomplet"; manque: "no_position" | "no_point" | "no_aim" | "out_of_range" };

/** Qui est dans la zone posée : le calcul du serveur, vu avant de valider (les jetons non posés ne sont jamais dedans). */
export function apercuZone(p: { zone: ZoneAPoser; jetons: readonly JetonPlan[]; point?: Point; aim?: Point }): ApercuZone {
  const lanceur = p.jetons.find((j) => j.id === p.zone.lanceurId);
  const r = areaTargets({
    area: p.zone.spec,
    caster: { id: p.zone.lanceurId, pos: lanceur?.pos ?? null },
    point: p.point,
    aim: p.aim,
    range: p.zone.portee,
    others: p.jetons.filter((j) => j.id !== p.zone.lanceurId || p.zone.spec.origin === "point").map((j) => ({ id: j.id, pos: j.pos })),
  });
  if (!r.ok) return { etat: "incomplet", manque: r.reason };
  const origine = p.zone.spec.origin === "self" ? (lanceur?.pos ?? { x: 0, y: 0 }) : (p.point ?? { x: 0, y: 0 });
  return { etat: "ok", ids: r.ids, origine, ...(p.aim ? { aim: p.aim } : {}) };
}

export type ContourZone = { type: "cercle"; centre: Point; rayon: number } | { type: "polygone"; points: Point[] };

/** Le dessin de la zone, en mètres ; `null` s'il manque la direction d'un cône ou d'une ligne. */
export function contourZone(spec: AreaPlacement, origine: Point, aim?: Point): ContourZone | null {
  if (spec.shape === "sphere") return { type: "cercle", centre: origine, rayon: spec.size };
  if (spec.shape === "cube") {
    const h = spec.size / 2;
    return {
      type: "polygone",
      points: [
        { x: origine.x - h, y: origine.y - h },
        { x: origine.x + h, y: origine.y - h },
        { x: origine.x + h, y: origine.y + h },
        { x: origine.x - h, y: origine.y + h },
      ],
    };
  }
  if (!aim) return null;
  const longueur = distance(origine, aim);
  if (longueur === 0) return null;
  const ux = (aim.x - origine.x) / longueur;
  const uy = (aim.y - origine.y) / longueur;
  const bout = { x: origine.x + ux * spec.size, y: origine.y + uy * spec.size };
  // Le cône s'ouvre comme sa distance (largeur au bout = longueur) ; la ligne garde sa largeur (1,5 m par défaut).
  const demi = spec.shape === "cone" ? spec.size / 2 : (spec.width ?? 1.5) / 2;
  const nx = -uy * demi;
  const ny = ux * demi;
  const cote = (s: 1 | -1): Point => ({ x: bout.x + s * nx, y: bout.y + s * ny });
  if (spec.shape === "cone") return { type: "polygone", points: [origine, cote(1), cote(-1)] };
  return {
    type: "polygone",
    points: [
      { x: origine.x + nx, y: origine.y + ny },
      cote(1),
      cote(-1),
      { x: origine.x - nx, y: origine.y - ny },
    ],
  };
}

/**
 * Le MJ peut décocher des cibles d'une zone. Toutes gardées : on n'envoie rien
 * (le serveur calcule). Certaines retirées : on envoie celles qu'il garde.
 * Toutes retirées serait lu « aucune restriction » : refusé.
 */
export function ciblesAEnvoyer(dedans: readonly string[], gardees: readonly string[]): { ids: string[]; valide: boolean } {
  if (dedans.length === 0) return { ids: [], valide: true };
  const gardes = dedans.filter((id) => gardees.includes(id));
  if (gardes.length === dedans.length) return { ids: [], valide: true };
  if (gardes.length === 0) return { ids: [], valide: false };
  return { ids: gardes, valide: true };
}
