import { distance, type Point } from "./geometry";
import { canSee, perceptionConditions, type Perceiver } from "./perception";
import { placesDuDemiDeplacement, type PlaceDuDemiDeplacement } from "./vengeurImplacable";
import type { PlanFurniture, SpacePlan } from "../worldgen/spacePlan";
import { CASE_DU_PLAN_M, type Obstacle } from "./obstaclesDuCombat";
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

/** Les cases peintes qui barrent le pas (mur, paroi, vide, obstacle haut, abri aux trois quarts) ; les autres se traversent en terrain difficile. */
const BARRENT: ReadonlySet<Obstacle["k"]> = new Set(["wall", "sheer", "void", "high", "three_quarters"]);
const TRAVERSEES: ReadonlySet<Obstacle["k"]> = new Set(["half", "low", "difficult", "water"]);

/**
 * La table : un plan qui contient tous les jetons, à `marge` mètres de plus, avec les cases peintes par le MJ comme
 * meubles d'une case (V4-161) ; les points y sont décalés de `o`.
 */
function planOuvert(at: Readonly<Record<string, Point>>, marge: number, obstacles: readonly Obstacle[]): { plan: SpacePlan; o: Point; at: Record<string, Point> } {
  const pts = Object.values(at);
  const ox = Math.floor((Math.min(...pts.map((q) => q.x)) - marge) / 0.5) * 0.5;
  const oy = Math.floor((Math.min(...pts.map((q) => q.y)) - marge) / 0.5) * 0.5;
  const width = Math.max(...pts.map((q) => q.x)) + marge - ox;
  const depth = Math.max(...pts.map((q) => q.y)) + marge - oy;
  const decale: Record<string, Point> = {};
  for (const [id, q] of Object.entries(at)) decale[id] = { x: q.x - ox, y: q.y - oy };
  const furniture: PlanFurniture[] = obstacles.flatMap((o) => {
    if (!BARRENT.has(o.k) && !TRAVERSEES.has(o.k)) return [];
    const x = o.c * CASE_DU_PLAN_M - ox;
    const y = o.r * CASE_DU_PLAN_M - oy;
    if (x + CASE_DU_PLAN_M < 0 || y + CASE_DU_PLAN_M < 0 || x > width || y > depth) return [];
    return [{ id: `case-${o.c}-${o.r}`, landmark: o.k, x, y, w: CASE_DU_PLAN_M, d: CASE_DU_PLAN_M, blocksSight: o.k === "wall", cover: "none", glyph: { char: "#", ink: "#8a7f6e", ground: "#2b2620" }, ...(TRAVERSEES.has(o.k) ? { difficult: true } : {}) }];
  });
  return { plan: { width, depth, exits: [], furniture, unplaced: [] }, o: { x: ox, y: oy }, at: decale };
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
  /** La table : les cases que le MJ a peintes (murs, vide…), qui barrent le pas sur le plan ouvert. */
  obstacles?: readonly Obstacle[];
  terrain?: TerrainDuPlan;
}): ChoixExaltants {
  const depart = p.at[p.bardeId];
  if (!depart) return { barde: [], allies: [] };
  const ouvert = p.plan ? null : planOuvert(p.at, Math.max(p.metresBarde, ...p.allies.map((a) => a.metres), 1.5) + 2, p.obstacles ?? []);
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

/**
 * « Un ennemi que vous voyez » : ni le barde Aveuglé, ni l'ennemi Invisible ou caché, sauf si ses sens particuliers
 * le percent (vision aveugle malgré la cécité, vision véritable contre l'Invisible).
 */
export function voitLEnnemi(etatsDuBarde: readonly string[], etatsDeLEnnemi: readonly string[], sens: Perceiver["senses"] = {}): boolean {
  // Au contact, sans mesurer la lumière : ses états et ses sens particuliers (vision aveugle, vision véritable) décident.
  const vue = canSee(
    { id: "barde", pos: null, conditions: perceptionConditions(etatsDuBarde), senses: sens },
    { id: "ennemi", pos: null, conditions: perceptionConditions(etatsDeLEnnemi), senses: {} },
    { ambient: "bright", sources: [], planned: false },
  );
  return vue !== "unseen";
}
