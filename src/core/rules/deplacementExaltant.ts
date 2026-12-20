import { distance, type Point } from "./geometry";
import { placesDuDemiDeplacement, type PlaceDuDemiDeplacement } from "./vengeurImplacable";
import type { SpacePlan } from "../worldgen/spacePlan";
import type { TerrainDuPlan } from "./planPaths";

/**
 * V4-197 (Déplacement exaltant, opération `half_move`) — quand un ennemi finit son tour au contact du barde, il se
 * déplace de la moitié de sa Vitesse, puis un allié à `porteeAllieM` mètres de lui, par sa propre réaction, de la
 * moitié de la sienne ; sans attaque d'Opportunité. Fonctions PURES : les places du barde et de chaque allié qui
 * peut suivre, sur le plan de la pièce (solo) ou sur un plan ouvert autour des jetons (la table, sans murs).
 */
export interface ChoixExaltants {
  barde: PlaceDuDemiDeplacement[];
  allies: { id: string; label: string; metres: number; places: PlaceDuDemiDeplacement[] }[];
}

/** Un plan sans murs qui contient tous les jetons, à `marge` mètres de plus ; les points y sont décalés de `o`. */
function planOuvert(at: Readonly<Record<string, Point>>, marge: number): { plan: SpacePlan; o: Point; at: Record<string, Point> } {
  const pts = Object.values(at);
  const ox = Math.max(0, Math.floor((Math.min(...pts.map((q) => q.x)) - marge) / 0.5) * 0.5);
  const oy = Math.max(0, Math.floor((Math.min(...pts.map((q) => q.y)) - marge) / 0.5) * 0.5);
  const width = Math.max(...pts.map((q) => q.x)) + marge - ox;
  const depth = Math.max(...pts.map((q) => q.y)) + marge - oy;
  const decale: Record<string, Point> = {};
  for (const [id, q] of Object.entries(at)) decale[id] = { x: q.x - ox, y: q.y - oy };
  return { plan: { width, depth, exits: [], furniture: [], unplaced: [] }, o: { x: ox, y: oy }, at: decale };
}

export function choixExaltants(p: {
  at: Readonly<Record<string, Point>>;
  bardeId: string;
  metresBarde: number;
  /** L'ennemi qui finit son tour (il reste une destination : « Aller vers » ne le propose pas). */
  sourceId: string;
  ennemis: readonly { id: string; label: string }[];
  /** Les alliés qui peuvent encore réagir, avec la moitié de leur Vitesse. */
  allies: readonly { id: string; label: string; metres: number }[];
  porteeAllieM: number;
  /** Le plan de la pièce (solo) ; absent, un plan ouvert autour des jetons (la table). */
  plan?: SpacePlan;
  terrain?: TerrainDuPlan;
}): ChoixExaltants {
  const depart = p.at[p.bardeId];
  if (!depart) return { barde: [], allies: [] };
  const ouvert = p.plan ? null : planOuvert(p.at, Math.max(p.metresBarde, ...p.allies.map((a) => a.metres), 1.5) + 2);
  const plan = p.plan ?? ouvert!.plan;
  const at = ouvert?.at ?? { ...p.at };
  const retour = (places: PlaceDuDemiDeplacement[]) => (ouvert ? places.map((q) => ({ ...q, point: { x: q.point.x + ouvert.o.x, y: q.point.y + ouvert.o.y } })) : places);
  const de = (id: string, metres: number, autres: readonly { id: string; label: string }[]) =>
    retour(placesDuDemiDeplacement({ plan, at, pjId: id, metres, arrete: p.sourceId, ennemis: p.ennemis, allies: autres, ...(p.plan && p.terrain ? { terrain: p.terrain } : {}) }));
  const barde = de(p.bardeId, p.metresBarde, p.allies).map((q) => (q.cle === "rester" ? { ...q, label: "Rester" } : q));
  const allies = p.allies
    .filter((a) => p.at[a.id] && distance(p.at[a.id]!, depart) <= p.porteeAllieM + 1e-9)
    .map((a) => ({ id: a.id, label: a.label, metres: a.metres, places: de(a.id, a.metres, []).map((q) => (q.cle === "rester" ? { ...q, label: "Rester" } : q)) }));
  return { barde, allies };
}

/**
 * Le solo, joué d'office (esquisse B) : le barde s'écarte des ennemis, et le premier allié qui peut suivre aussi.
 * Sans place « S'écarter » (personne sur le plan, déjà acculé), rien ne bouge.
 */
export function deplacementExaltantDOffice(c: ChoixExaltants): { barde: PlaceDuDemiDeplacement | null; allie: { id: string; label: string; place: PlaceDuDemiDeplacement } | null } {
  const barde = c.barde.find((q) => q.cle === "ecarter") ?? null;
  const suit = c.allies.flatMap((a) => {
    const q = a.places.find((x) => x.cle === "ecarter");
    return q ? [{ id: a.id, label: a.label, place: q }] : [];
  })[0];
  return { barde, allie: suit ?? null };
}
