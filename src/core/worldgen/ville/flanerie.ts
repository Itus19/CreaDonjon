import { normalizeForMatching } from "../../linker/normalize";
import type { OccupantPlaceType } from "../occupants";
import type { SpacePlan } from "../spacePlan";
import type { BatimentDuPlan } from "./lieuxDuPlan";
import type { PassageEnVille, RueDeLaScene } from "./marcheEnVille";
import type { TownPlan } from "./planDeVille";
import { cheminDesRues, DIRECTIONS, entreeDeVille, tronconCourant, type Direction, type GrapheDesRues } from "./ruesDeVille";

/**
 * V3.2-171 (ADR 0132) — flâner dans la ville, d'un tronçon à l'autre, sans
 * aller vers un lieu. Le joueur écrit où il marche (« je descends la rue vers
 * le sud », « je vais voir la place ») ; le moteur lit la phrase dans une
 * liste fermée, choisit le tronçon et mesure la marche. Le récit peut aussi
 * proposer un tronçon voisin (`walk_street`), que le moteur passe par la même
 * fonction. Module PUR.
 */

export type CibleDeFlanerie =
  | { kind: "direction"; direction: Direction }
  | { kind: "place" }
  | { kind: "porte" }
  | { kind: "continuer" }
  | { kind: "troncon"; id: string };

/** Les mots de la flânerie (`FLANERIE_FR`) : un verbe de marche, puis un but de rue. */
export interface LexiqueDeFlanerie {
  verbes: readonly string[];
  /** « je continue », « tout droit » : à la fois verbe et but. */
  continuer: readonly string[];
  place: readonly string[];
  porte: readonly string[];
  /** Ce qui précède une direction (« vers le », « au », « à l' ») : « la rue est calme » n'est pas l'est. */
  prepositions: readonly string[];
}

const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const mot = (s: string) => `(?<![\\p{L}\\p{N}])${echapper(normalizeForMatching(s))}(?![\\p{L}\\p{N}])`;
const unDe = (mots: readonly string[]) => new RegExp(mots.map(mot).join("|"), "u");

/** La flânerie que dit la phrase, ou `null` : sans verbe de marche ni but de rue, rien ne bouge. */
export function lireFlanerie(texte: string, lex: LexiqueDeFlanerie): CibleDeFlanerie | null {
  const t = normalizeForMatching(texte);
  const continuer = unDe(lex.continuer).test(t);
  if (!continuer && !unDe(lex.verbes).test(t)) return null;
  if (unDe(lex.porte).test(t)) return { kind: "porte" };
  if (unDe(lex.place).test(t)) return { kind: "place" };
  // Les vents composés d'abord : « nord-est » avant « nord ».
  const vents = [...DIRECTIONS].sort((a, b) => b.length - a.length).map(echapper).join("|");
  const prep = lex.prepositions.map((p) => echapper(normalizeForMatching(p))).join("|");
  const m = new RegExp(`(?<![\\p{L}])(?:${prep})\\s*(${vents})(?![\\p{L}-])`, "u").exec(t);
  if (m) return { kind: "direction", direction: m[1] as Direction };
  return continuer ? { kind: "continuer" } : null;
}

export type Flanerie = PassageEnVille | { refus: "pas_de_rue" | "pas_de_place" | "deja_la" };

/** L'écart entre deux vents, en huitièmes de tour (0 à 4). */
function ecart(a: Direction, b: Direction): number {
  const d = Math.abs(DIRECTIONS.indexOf(a) - DIRECTIONS.indexOf(b));
  return Math.min(d, 8 - d);
}

/** Le tronçon voisin qui suit la même rue, dans le sens de la marche (on vient de `from`). */
function suiteDeLaRue(rue: RueDeLaScene): string | null {
  const m = /^rue-(\d+)-(\d+)$/.exec(rue.piece);
  if (!m) return null;
  const voisins = new Set(rue.neighbours.map((n) => n.id));
  const [avant, apres] = [`rue-${m[1]}-${Number(m[2]) - 1}`, `rue-${m[1]}-${Number(m[2]) + 1}`];
  if (rue.from === avant) return voisins.has(apres) ? apres : null;
  if (rue.from === apres) return voisins.has(avant) ? avant : null;
  return voisins.has(apres) ? apres : voisins.has(avant) ? avant : null;
}

/**
 * Le pas de flânerie : le tronçon visé, les tronçons parcourus et la longueur
 * de la marche, ou un refus que le récit dit (« la rue ne va pas par là »).
 * Une direction prend le voisin le plus proche de ce vent, à un huitième de
 * tour près ; la place et la porte de la ville suivent le plus court chemin.
 */
export function flanerVers(p: {
  plan: TownPlan;
  graphe: GrapheDesRues;
  batiments: ReadonlyMap<string, BatimentDuPlan>;
  rue: RueDeLaScene;
  cible: CibleDeFlanerie;
}): Flanerie {
  const { rue, cible } = p;
  let but: string | null;
  switch (cible.kind) {
    case "troncon":
      but = rue.neighbours.some((n) => n.id === cible.id) ? cible.id : null;
      break;
    case "continuer":
      but = suiteDeLaRue(rue);
      break;
    case "direction": {
      const proches = rue.neighbours.filter((n) => ecart(n.direction, cible.direction) <= 1).sort((a, b) => ecart(a.direction, cible.direction) - ecart(b.direction, cible.direction));
      but = proches[0]?.id ?? null;
      break;
    }
    case "place":
      if (!p.graphe.voisins.has("place")) return { refus: "pas_de_place" };
      but = "place";
      break;
    case "porte":
      but = entreeDeVille(p.plan, p.graphe).id;
      break;
  }
  if (but === null) return { refus: "pas_de_rue" };
  if (but === rue.piece) return { refus: "deja_la" };
  const chemin = cheminDesRues(p.graphe, rue.piece, but);
  if (!chemin) return { refus: "pas_de_rue" };
  const from = chemin.troncons[chemin.troncons.length - 2] ?? rue.piece;
  return {
    rue: { ...tronconCourant(p.plan, p.graphe, p.batiments, but), townId: rue.townId, from },
    parcourus: chemin.troncons,
    metres: chemin.metres,
  };
}

/**
 * Les lieux qu'on remarque en passant sur ce tronçon : ceux dont la porte y
 * donne, qui ont une enseigne (un genre de lieu connu : auberge, taverne,
 * temple, marché, atelier, caserne, ermitage) et que la personne qui joue ne
 * connaît pas encore. Une maison sans genre reste une porte sans nom.
 */
export function enseignesRemarquees(rue: RueDeLaScene, lieux: readonly { id: string; type: OccupantPlaceType | null }[], connus: ReadonlySet<string>): string[] {
  const genre = new Map(lieux.map((l) => [l.id, l.type]));
  return rue.doors.filter((d) => genre.get(d) != null && !connus.has(d));
}

/** Un toucher à moins de cette distance du milieu d'une sortie la vise (le plan est en mètres). */
const TOUCHER_M = 1.5;

/**
 * Le tronçon voisin dont l'onglet Plan touche la sortie, ou `null` : toucher
 * ailleurs déplace dans le tronçon, comme dans une pièce. Seules comptent les
 * sorties vers un tronçon voisin (une porte de lieu ne fait pas flâner).
 */
export function sortieTouchee(plan: SpacePlan, point: { x: number; y: number }, voisins: readonly string[]): string | null {
  for (const e of plan.exits) {
    if (!voisins.includes(e.to)) continue;
    const mid = e.at + e.width / 2;
    const p = e.side === "north" ? { x: mid, y: 0 } : e.side === "south" ? { x: mid, y: plan.depth } : e.side === "west" ? { x: 0, y: mid } : { x: plan.width, y: mid };
    if (Math.hypot(p.x - point.x, p.y - point.y) <= TOUCHER_M) return e.to;
  }
  return null;
}
