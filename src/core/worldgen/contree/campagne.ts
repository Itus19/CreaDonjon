import type { CampagneDuVoyage, Voyage } from "../../voyage/etat";
import type { AbstractWorld } from "../world";
import { assembler, type Contree } from "./assemblage";
import { tirerLaCellule, type TirageDeCellule } from "./cellule";
import { cellulesDeLaFenetre, fenetreAutour } from "./fenetre";
import type { Habitat } from "./habitats";
import { marcheVers } from "./horsRoute";
import type { MondeDeLaContree } from "./monde";

/**
 * V5-11 (§12.3, « Quitter la route ») — les villages et les hameaux comme
 * étapes d'un voyage. Ils ne sont pas sur la carte du monde : au départ, le
 * moteur les y ajoute le temps du trajet, au bout du chemin qu'il a calculé
 * sur la contrée. Fonctions pures.
 */

/** Du pays autour du départ : une journée de marche de tous les côtés. */
export const COTE_DU_DEPART = 60;
/** Un point sur deux suffit à garder la bande connue sans trou (`pas.ts`). */
const PAS_DE_TRACE = 2;

/** L'habitat que nomme cet identifiant : sa case y est notée (ADR 0222, point 5). `null` : ce n'en est pas un. */
export function lireLHabitat(id: string): Pick<Habitat, "genre" | "i" | "j"> | null {
  const lu = /^(village|hameau):(\d+):(\d+)$/.exec(id);
  return lu && { genre: lu[1] as Habitat["genre"], i: Number(lu[2]), j: Number(lu[3]) };
}

/** La contrée autour d'un lieu de départ, ville de la carte ou habitat ; `null` : la carte ne le place pas. */
export function contreeDuDepart(monde: MondeDeLaContree, origine: string, tirer: (numero: number) => TirageDeCellule = (c) => tirerLaCellule(monde, c)): Contree | null {
  const habitat = lireLHabitat(origine);
  const point = habitat ? { x: habitat.i + 0.5, y: habitat.j + 0.5 } : monde.villes.get(origine);
  if (!point) return null;
  const cadre = fenetreAutour(point, COTE_DU_DEPART);
  return assembler(cadre, cellulesDeLaFenetre(monde, cadre).map(tirer));
}

/**
 * Les chemins de campagne d'un départ : de l'habitat d'origine à sa ville, de
 * celui où l'on va à la sienne, et droit de l'un à l'autre. L'itinéraire
 * choisit entre eux et les routes de la carte. Un habitat qu'on ne peut pas
 * rejoindre à pied n'a pas de lien.
 */
export function campagneDuDepart(monde: MondeDeLaContree, contree: Contree, p: { origine: string; vers: string | null; nommer: (h: Pick<Habitat, "id">) => string }): CampagneDuVoyage | null {
  const lieux: CampagneDuVoyage["lieux"] = [];
  const liens: CampagneDuVoyage["liens"] = [];
  const caseDuLieu = (id: string) => {
    const ville = monde.villes.get(id);
    return lireLHabitat(id) ?? (ville ? { i: Math.floor(ville.x), j: Math.floor(ville.y) } : null);
  };
  const relier = (a: string, b: string) => {
    const [de, vers] = [caseDuLieu(a), caseDuLieu(b)];
    if (a === b || !de || !vers || liens.some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a))) return;
    const m = marcheVers(contree, de, vers);
    if (m) liens.push({ a, b, km: m.km, terrain: m.terrain, trace: m.cases.filter((_, k) => k % PAS_DE_TRACE === 0 || k === m.cases.length - 1).flatMap((c) => [c.i, c.j]).slice(0, 240) });
  };
  for (const id of [p.origine, p.vers]) {
    if (id === null || !lireLHabitat(id)) continue;
    const h = contree.habitats.find((x) => x.id === id);
    const c = lireLHabitat(id)!;
    const cellule = contree.cellule[(c.j - contree.cadre.j0) * contree.cadre.l + (c.i - contree.cadre.i0)] ?? -1;
    const siteId = cellule < 0 ? null : monde.cellules[cellule]!.pays;
    if (siteId === null) continue;
    lieux.push({ id, name: p.nommer({ id }), siteId, population: h?.population ?? 40 });
    relier(id, siteId);
  }
  if (lieux.length === 0) return null;
  if (p.vers !== null) relier(p.origine, p.vers);
  return { lieux, liens };
}

/** La carte du voyage avec ces chemins : la carte gardée n'est jamais changée. */
export function carteAvecLaCampagne(world: AbstractWorld, campagne: CampagneDuVoyage | undefined): AbstractWorld {
  if (!campagne) return world;
  const parId = new Map(world.sites.map((s) => [s.id, s]));
  const connus = campagne.lieux.filter((l) => parId.has(l.siteId) && !parId.has(l.id));
  const ids = new Set([...parId.keys(), ...connus.map((l) => l.id)]);
  const liens = campagne.liens.filter((l) => ids.has(l.a) && ids.has(l.b)).map((l) => ({ a: l.a, b: l.b, distanceKm: l.km, kind: "trail" as const, terrain: l.terrain }));
  return {
    ...world,
    sites: [
      ...world.sites,
      ...connus.map((l) => {
        const ville = parId.get(l.siteId)!;
        return { ...ville, id: l.id, name: l.name, notable: false, settlement: { ...ville.settlement, population: l.population, trades: [] } };
      }),
    ],
    links: [...world.links, ...liens],
    ...(world.travelLinks ? { travelLinks: [...world.travelLinks, ...liens] } : {}),
  };
}

/** Les cases passées sur les chemins de campagne d'un voyage, jusqu'où il en est ; `null` : il n'en a pas pris. */
export function pasDuVoyage(v: Pick<Voyage, "campagne" | "troncons" | "index" | "kmFaits">, arrive: boolean): { pays: string; cases: { i: number; j: number }[] } | null {
  const { campagne } = v;
  if (!campagne) return null;
  const cases = v.troncons.flatMap((t, k) => {
    if (k > v.index) return [];
    const lien = campagne.liens.find((l) => (l.a === t.from && l.b === t.to) || (l.a === t.to && l.b === t.from));
    if (!lien) return [];
    const points = Array.from({ length: lien.trace.length / 2 }, (_, n) => ({ i: lien.trace[2 * n]!, j: lien.trace[2 * n + 1]! }));
    const dansLeSens = lien.a === t.from ? points : points.reverse();
    const part = arrive || k < v.index ? 1 : Math.min(1, v.kmFaits / t.km);
    return dansLeSens.slice(0, Math.ceil(dansLeSens.length * part));
  });
  return cases.length === 0 ? null : { pays: campagne.lieux[0]!.siteId, cases };
}
