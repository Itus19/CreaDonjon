/**
 * V3.2-181 — placement du Réseau en « constellation » : `d3-force` garde la
 * charge, les liens et la collision, et chaque nature de lien attire ses
 * fiches vers une ancre répartie autour de la fiche du centre. Calculé d'un
 * coup (aucune animation continue) ; relancé brièvement après qu'on a déplacé
 * une sphère, les sphères déplacées restant fixes où on les a posées.
 */

import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from "d3-force";
import type { RelationsGraph } from "@/src/core/relationsGraph/buildRelationsGraph";
import { NATURES_LIEN, type NatureLien } from "@/src/core/relationsGraph/natureDuLien";

export interface Position {
  x: number;
  y: number;
}

/** Distance des ancres de groupe au centre ; les fiches à deux sauts visent un peu plus loin. */
const RAYON_ANCRE = 260;
const COLLISION = 48;
export const TICKS_INITIAUX = 300;
export const TICKS_REPRISE = 60;

interface Point extends SimulationNodeDatum {
  id: string;
  degree: number;
}

/** Les ancres : une par nature présente chez les voisines directes, réparties en cercle, la première en haut. */
export function ancres(graph: RelationsGraph, natures: ReadonlyMap<string, NatureLien>): Map<NatureLien, Position> {
  const presentes = new Set(graph.nodes.filter((n) => n.degree === 1).map((n) => natures.get(n.id) ?? "autres"));
  const liste = NATURES_LIEN.filter((n) => presentes.has(n));
  return new Map(
    liste.map((nature, i) => {
      const angle = (i / liste.length) * 2 * Math.PI - Math.PI / 2;
      return [nature, { x: Math.cos(angle) * RAYON_ANCRE, y: Math.sin(angle) * RAYON_ANCRE }] as const;
    }),
  );
}

export function placer(
  graph: RelationsGraph,
  natures: ReadonlyMap<string, NatureLien>,
  options: { depart?: ReadonlyMap<string, Position>; fixes?: ReadonlySet<string>; ticks?: number } = {},
): Map<string, Position> {
  const { depart, fixes, ticks = TICKS_INITIAUX } = options;
  const lesAncres = ancres(graph, natures);
  const points: Point[] = graph.nodes.map((n, i) => {
    const ancre = lesAncres.get(natures.get(n.id) ?? "autres") ?? { x: 0, y: 0 };
    const avant = depart?.get(n.id);
    // Départ stable : près de l'ancre du groupe, décalé selon le rang (pas de hasard).
    const point: Point = { id: n.id, degree: n.degree, x: avant?.x ?? ancre.x + ((i % 5) - 2) * 14, y: avant?.y ?? ancre.y + ((i % 3) - 1) * 14 };
    if (n.degree === 0) {
      point.x = 0;
      point.y = 0;
      point.fx = 0;
      point.fy = 0;
    } else if (fixes?.has(n.id) && avant) {
      point.fx = avant.x;
      point.fy = avant.y;
    }
    return point;
  });
  const ancreDe = (p: Point): Position => {
    const a = lesAncres.get(natures.get(p.id) ?? "autres") ?? { x: 0, y: 0 };
    const facteur = p.degree >= 2 ? 1.5 : 1;
    return { x: a.x * facteur, y: a.y * facteur };
  };
  const liens = graph.edges.map((e) => ({ source: e.fromId, target: e.toId }));

  const simulation = forceSimulation(points)
    .force("charge", forceManyBody().strength(-260))
    .force("link", forceLink(liens).id((d) => (d as Point).id).distance(180).strength(0.15))
    .force("groupe-x", forceX<Point>((p) => ancreDe(p).x).strength(0.12))
    .force("groupe-y", forceY<Point>((p) => ancreDe(p).y).strength(0.12))
    .force("collide", forceCollide(COLLISION))
    .stop();
  for (let i = 0; i < ticks; i++) simulation.tick();
  return new Map(points.map((p) => [p.id, { x: p.x ?? 0, y: p.y ?? 0 }]));
}
