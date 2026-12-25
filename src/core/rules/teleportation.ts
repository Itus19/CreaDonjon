import { CONTACT_METRES, distance, type Point } from "./geometry";
import { zoneApresDeplacementForce, type ZoneDeCombat } from "./deplacementForce";
import { cellOf, planSight } from "./planSight";
import { freePlaces } from "./scenePositions";
import type { SpacePlan } from "../worldgen/spacePlan";

/**
 * V4-113 (brique C12 de `docs/briques-de-regles.md`), d'abord pour la Faveur
 * de déplacement dimensionnel (V4-133) — la TÉLÉPORTATION : « jusqu'à X m,
 * dans un espace inoccupé que vous voyez ». Ce n'est pas un déplacement : pas
 * d'attaque d'opportunité (V4-65), pas de mouvement dépensé, et elle passe
 * par-dessus un obstacle (seule la vue compte).
 *
 * Fonctions PURES, sous trois formes : un point choisi sur le plan de la table
 * (vérifié ici), une place choisie par le moteur dans le plan de la pièce en
 * solo (« près du garde », « loin d'eux »), et sans plan, par les zones.
 */

export type RefusDeTeleportation = "too_far" | "occupied" | "unseen";

const EPS = 1e-6;
/** En solo, l'écart minimal entre la place d'arrivée et chaque créature posée. */
const ESPACE_EN_SOLO = 1;

/**
 * Le point d'arrivée choisi à la table : à la portée, libre (aucune créature à
 * moins d'un contact), et vu. `decrit` (Porte dimensionnelle, un lieu « décrit
 * par une distance et une direction ») : la vue ne compte pas.
 */
export function verifierTeleportation(p: { depuis: Point; vers: Point; porteeM: number; autres: readonly Point[]; voit: boolean; decrit?: boolean }): RefusDeTeleportation | null {
  if (distance(p.depuis, p.vers) > p.porteeM + EPS) return "too_far";
  if (p.autres.some((o) => distance(o, p.vers) < CONTACT_METRES - EPS)) return "occupied";
  if (!p.voit && !p.decrit) return "unseen";
  return null;
}

/**
 * V4-113 — ce qu'une arrivée occupée fait. Vers un point vu, on ne peut pas
 * le choisir : refusé, rien ne se passe. Vers un lieu décrit (Porte
 * dimensionnelle) : la téléportation échoue et chaque voyageur subit 4d6 de
 * force (dés lancés par le serveur).
 */
export function issueDArriveeOccupee(to: "seen" | "described"): { echec: true; degats: string | null; type: string | null } {
  return to === "described" ? { echec: true, degats: "4d6", type: "force" } : { echec: true, degats: null, type: null };
}

/** V4-113 — l'échange de places : l'autre créature à la portée, et vue. Aucun espace à libérer : chacun prend celui de l'autre. */
export function verifierEchange(p: { depuis: Point; autre: Point; porteeM: number; voit: boolean }): Exclude<RefusDeTeleportation, "occupied"> | null {
  if (distance(p.depuis, p.autre) > p.porteeM + EPS) return "too_far";
  if (!p.voit) return "unseen";
  return null;
}

/**
 * V4-113 — les créatures consentantes qui suivent (« jusqu'à une créature
 * consentante à 1,50 m de vous ») : parmi `candidats`, celles au contact de
 * `moiId`, les plus proches d'abord, `max` au plus.
 */
export function compagnonsDuVoyage(at: Record<string, Point>, moiId: string, candidats: readonly string[], max: number): string[] {
  const moi = at[moiId];
  if (!moi || max <= 0) return [];
  return candidats
    .filter((id) => id !== moiId && at[id] && distance(at[id]!, moi) <= CONTACT_METRES + EPS)
    .sort((a, b) => distance(at[a]!, moi) - distance(at[b]!, moi) || a.localeCompare(b))
    .slice(0, max);
}

/**
 * V4-113 — où arrivent les compagnons : chacun un espace libre au contact du
 * point d'arrivée (ni sur le voyageur, ni sur un autre), le plus proche
 * d'abord, dans l'ordre donné. `null` : la place manque pour l'un d'eux.
 */
export function placesDesCompagnons(p: { plan: SpacePlan; at: Record<string, Point>; moiId: string; arrivee: Point; compagnons: readonly string[] }): Record<string, Point> | null {
  const partis = new Set([p.moiId, ...p.compagnons]);
  // Les autres restent où ils sont ; le voyageur occupe déjà l'arrivée.
  const occupes: Point[] = [p.arrivee, ...Object.entries(p.at).filter(([id]) => !partis.has(id)).map(([, q]) => q)];
  const candidates = freePlaces(p.plan, {}, p.moiId).filter((q) => distance(q, p.arrivee) <= CONTACT_METRES + 0.1 + EPS);
  const out: Record<string, Point> = {};
  for (const id of p.compagnons) {
    const libres = candidates.filter((q) => occupes.every((o) => distance(o, q) >= ESPACE_EN_SOLO - EPS));
    if (libres.length === 0) return null;
    const q = libres.reduce((m, c) => (distance(c, p.arrivee) < distance(m, p.arrivee) - EPS ? c : m));
    out[id] = q;
    occupes.push(q);
  }
  return out;
}

/**
 * V4-113 — sans plan, l'échange de places avec `autre` : l'écart entre les
 * deux ne change pas ; celles qui étaient au contact du personnage ne le
 * sont plus (il est parti), les autres zones ne disent rien de plus.
 */
export function zonesApresEchange(zones: Readonly<Record<string, ZoneDeCombat>>, autre: string): Record<string, ZoneDeCombat> {
  const out: Record<string, ZoneDeCombat> = { ...zones };
  for (const [id, z] of Object.entries(zones)) if (id !== autre && z === "engaged") out[id] = "near";
  return out;
}

/** Le segment [a, b] traverse-t-il le rectangle (un meuble qui cache la vue) ? La trame de la vue est grossière : on vérifie aussi la ligne exacte (Liang-Barsky). */
function segmentCoupe(a: Point, b: Point, r: { x: number; y: number; w: number; d: number }): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const bords: [number, number][] = [
    [-dx, a.x - r.x],
    [dx, r.x + r.w - a.x],
    [-dy, a.y - r.y],
    [dy, r.y + r.d - a.y],
  ];
  for (const [pp, q] of bords) {
    if (Math.abs(pp) < EPS) {
      if (q < 0) return false;
      continue;
    }
    const t = q / pp;
    if (pp < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

/** Ce que vise la téléportation en solo : près d'un point (une créature, un meuble), ou loin de menaces. */
/** Vu dans la trame de la vue, et la ligne exacte ne traverse aucun meuble qui cache la vue. */
function vuDepuis(plan: SpacePlan, vues: ReadonlySet<number>, moi: Point, q: Point): boolean {
  const cellule = cellOf(plan, q);
  return cellule !== null && vues.has(cellule) && !plan.furniture.some((f) => f.blocksSight && !f.broken && segmentCoupe(moi, q, f));
}

/**
 * V4-133 — le point `vers` du plan de la pièce est-il vu depuis `depuis` ?
 * Dans la pièce, et ni la trame de la vue ni la ligne exacte ne passent un
 * meuble qui cache la vue (un mur, une cloison). La lumière se juge à part.
 */
export function vuDansLaPiece(plan: SpacePlan, depuis: Point, vers: Point): boolean {
  return vuDepuis(plan, planSight(plan, depuis, { range: distance(depuis, vers) + 1 }), depuis, vers);
}

export type ViseeDeTeleportation = { pres: Point } | { loinDe: readonly Point[] };

/**
 * En solo, la place d'arrivée dans le plan de la pièce : une place libre que
 * le personnage voit, à `porteeM` au plus de lui ; la plus proche du point
 * visé, ou celle qui s'écarte le plus des menaces (sans menace : la plus loin
 * de lui). `null` : il n'est pas posé, ou aucune place ne convient.
 */
export function arriveeDansLaPiece(p: {
  plan: SpacePlan;
  at: Record<string, Point>;
  moiId: string;
  porteeM: number;
  vise: ViseeDeTeleportation;
  /** V4-197 (Foulée d'ombre) : seulement ces places (la lumière que la règle demande à l'arrivée). */
  admise?: (q: Point) => boolean;
}): Point | null {
  const moi = p.at[p.moiId];
  if (!moi) return null;
  const vues = planSight(p.plan, moi, { range: p.porteeM });
  const autres = Object.entries(p.at).filter(([id]) => id !== p.moiId).map(([, q]) => q);
  const places = freePlaces(p.plan, p.at, p.moiId).filter((q) => {
    const d = distance(moi, q);
    // Un espace inoccupé : à un mètre au moins de chaque créature (l'espace personnel du plan, un demi-mètre, est trop
    // serré ; un contact entier interdirait d'arriver au contact de la personne visée, ce que « près de » demande).
    if (autres.some((o) => distance(o, q) < ESPACE_EN_SOLO - EPS)) return false;
    return d > EPS && d <= p.porteeM + EPS && vuDepuis(p.plan, vues, moi, q) && (!p.admise || p.admise(q));
  });
  if (places.length === 0) return null;
  const vise = p.vise;
  const score = (q: Point): number => {
    if ("pres" in vise) return -distance(q, vise.pres);
    return vise.loinDe.length > 0 ? Math.min(...vise.loinDe.map((m) => distance(q, m))) : distance(q, moi);
  };
  let mieux = places[0]!;
  for (const q of places.slice(1)) if (score(q) > score(mieux) + EPS) mieux = q;
  return mieux;
}

/**
 * Sans plan, les zones vis-à-vis du personnage après la téléportation. Loin :
 * chacun s'éloigne comme d'une poussée de `porteeM` (`zoneApresDeplacementForce`).
 * Près d'une créature : elle passe au contact si la portée l'atteint (proche),
 * sinon d'un cran ; celles qu'il quitte au contact passent à proche.
 */
export function zonesApresTeleportation(zones: Readonly<Record<string, ZoneDeCombat>>, porteeM: number, vise: { pres: string } | { loinDe: readonly string[] }): Record<string, ZoneDeCombat> {
  const out: Record<string, ZoneDeCombat> = { ...zones };
  if ("loinDe" in vise) {
    for (const id of vise.loinDe) if (out[id]) out[id] = zoneApresDeplacementForce(out[id]!, porteeM, "eloigner");
    return out;
  }
  const cible = zones[vise.pres];
  if (!cible) return out;
  for (const [id, z] of Object.entries(zones)) if (id !== vise.pres && z === "engaged") out[id] = "near";
  out[vise.pres] = cible === "far" && porteeM < 18 ? "near" : "engaged";
  return out;
}

/** Ce que la phrase du solo vise : une personne présente, ou loin des menaces. */
export type ButDeTeleportation = { pres: string } | { loin: true };

const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * En solo, la phrase qui fait se téléporter : « je me téléporte près
 * d'Ysolde », « derrière le garde », « loin d'eux », « mes entrechats ».
 * Un éloignement dit (loin, à l'écart, hors de portée) l'emporte sur un nom ;
 * sans but nommé, c'est loin des menaces (le geste courant : se dégager).
 * Un nom est reconnu par l'un de ses mots de plus de trois lettres.
 */
export function lireTeleportation(text: string, presents: readonly { id: string; nom: string }[]): ButDeTeleportation | null {
  if (!/\b(me\s+teleport\w*|teleporte-moi|teleportation|entrechats?)\b/.test(sansAccents(text))) return null;
  return butDeTeleportation(text, presents);
}

/**
 * V4-113 — le but d'une téléportation déjà décidée (un sort lancé : Foulée
 * brumeuse, Porte dimensionnelle), sans verbe à chercher : même lecture que
 * `lireTeleportation`.
 */
export function butDeTeleportation(text: string, presents: readonly { id: string; nom: string }[]): ButDeTeleportation {
  const t = sansAccents(text);
  if (/\b(loin|ecart|eloign\w*|hors\s+de\s+portee|degag\w*|a\s+l'abri)\b/.test(t)) return { loin: true };
  const mots = new Set(t.split(/[^a-z0-9]+/));
  for (const p of presents) {
    if (sansAccents(p.nom).split(/[^a-z0-9]+/).some((m) => m.length > 3 && mots.has(m))) return { pres: p.id };
  }
  return { loin: true };
}

/**
 * V4-113 — les présents que la phrase emmène (« avec Ysolde », « j'emmène le
 * garde ») : ceux nommés après « avec », « emmène » ou « emporte ». Un nom
 * sans ces mots est un but (« près d'Ysolde »), jamais un compagnon.
 */
export function compagnonsNommes(text: string, presents: readonly { id: string; nom: string }[]): string[] {
  const t = sansAccents(text);
  const m = /\b(avec|emmen\w*|emport\w*)\b/.exec(t);
  if (!m) return [];
  const mots = new Set(t.slice(m.index).split(/[^a-z0-9]+/));
  return presents.filter((p) => sansAccents(p.nom).split(/[^a-z0-9]+/).some((w) => w.length > 3 && mots.has(w))).map((p) => p.id);
}

/**
 * V4-197 (Poussée télékinétique du Soldat psi) — un déplacement forcé dont la
 * direction est libre (`free_direction`) : en solo, la phrase du joueur dit où
 * va la créature déplacée (« sur le gobelin », « vers moi »). Le but est une
 * créature présente nommée, autre que la cible ; la place est la place libre
 * vue la plus proche du but, à `metres` au plus de la cible (le même calcul
 * qu'une arrivée de téléportation, `arriveeDansLaPiece`). Sans but nommé,
 * `null` : la poussée par défaut (loin de la source) s'applique.
 */
export function placeDeLaPousseeLibre(p: {
  plan: SpacePlan;
  at: Record<string, Point>;
  cibleId: string;
  moiId: string;
  metres: number;
  text: string;
  presents: readonly { id: string; nom: string }[];
}): Point | null {
  const t = sansAccents(p.text);
  const versMoi = /\b(vers|pres\s+de|contre|jusqu'a)\s+moi\b|\ba\s+mes\s+pieds\b/.test(t);
  const but = versMoi ? { pres: p.moiId } : butDeTeleportation(p.text, p.presents.filter((q) => q.id !== p.cibleId));
  if (!("pres" in but) || but.pres === p.cibleId) return null;
  const vers = p.at[but.pres];
  if (!vers) return null;
  return arriveeDansLaPiece({ plan: p.plan, at: p.at, moiId: p.cibleId, porteeM: p.metres, vise: { pres: vers } });
}

/**
 * V4-197 (Ténèbres de l'Artiste des ombres) — en solo, « je déplace mes
 * ténèbres près du gobelin » : l'objet de sort du personnage que la phrase
 * nomme (un mot de plus de trois lettres de l'un de ses noms : la ligne, ou
 * l'effet de zone qui s'y pose), après un verbe qui le déplace. `null` : la
 * phrase ne déplace aucun de ses objets.
 */
export function objetDeSortDit(texte: string, objets: readonly { id: string; noms: readonly string[] }[]): string | null {
  const t = sansAccents(texte);
  if (!/\b(deplac\w*|boug\w*|pouss\w*|envoi\w*|envoie|amen\w*|dirig\w*|mene|menes)\b/.test(t)) return null;
  const mots = new Set(t.split(/[^a-z0-9]+/));
  for (const o of objets) {
    if (o.noms.some((n) => sansAccents(n).split(/[^a-z0-9]+/).some((m) => m.length > 3 && mots.has(m)))) return o.id;
  }
  return null;
}
