import type { AbstractWorld } from "./world";
import type { HistorySummary } from "../schemas/blocks/historySummary";

/**
 * G-7b — les villes à faire naître autour d'un lieu (choix de l'auteur,
 * 26 novembre 2026 : la ville où l'on est, puis celles à une certaine distance
 * par la route). La distance suit les liens du monde (routes, sentiers, routes
 * maritimes), pas le vol d'oiseau : c'est ce qu'on entend dire en voyageant.
 */
export function sitesWithinKm(world: AbstractWorld, fromSiteId: string, radiusKm: number): { siteId: string; km: number }[] {
  if (!world.sites.some((s) => s.id === fromSiteId)) throw new RangeError(`Ville inconnue : ${fromSiteId}`);
  if (!(radiusKm >= 0)) throw new RangeError("Le rayon doit être positif ou nul");

  const neighbors = new Map<string, { to: string; km: number }[]>();
  for (const link of world.links) {
    neighbors.set(link.a, [...(neighbors.get(link.a) ?? []), { to: link.b, km: link.distanceKm }]);
    neighbors.set(link.b, [...(neighbors.get(link.b) ?? []), { to: link.a, km: link.distanceKm }]);
  }

  // Dijkstra simple : quelques centaines de villes, une file triée suffit.
  const best = new Map<string, number>([[fromSiteId, 0]]);
  const done = new Set<string>();
  const queue: string[] = [fromSiteId];
  while (queue.length > 0) {
    queue.sort((x, y) => (best.get(x) ?? 0) - (best.get(y) ?? 0));
    const current = queue.shift() as string;
    if (done.has(current)) continue;
    done.add(current);
    const base = best.get(current) ?? 0;
    for (const { to, km } of neighbors.get(current) ?? []) {
      const d = base + km;
      if (d > radiusKm || d >= (best.get(to) ?? Infinity)) continue;
      best.set(to, d);
      queue.push(to);
    }
  }
  return [...best.entries()]
    .map(([siteId, km]) => ({ siteId, km }))
    .sort((x, y) => x.km - y.km || x.siteId.localeCompare(y.siteId));
}

/** Les villes sans page dans le rayon, les plus proches d'abord, au plus `max` (un plafond pour la base). */
export function sitesToReveal(
  world: AbstractWorld,
  fromSiteId: string,
  options: { radiusKm: number; placed: ReadonlySet<string>; max: number }
): string[] {
  return sitesWithinKm(world, fromSiteId, options.radiusKm)
    .filter((s) => !options.placed.has(s.siteId))
    .slice(0, options.max)
    .map((s) => s.siteId);
}

/**
 * V3.2-155 — Les lieux alentour naissent pendant la partie : à l'ouverture et
 * à l'arrivée dans une ville de la carte, le moteur fait naître les lieux à
 * une journée de marche par la route (`ALENTOUR_KM`), au plus
 * `REVEAL_MAX_PLACES` par geste (le plafond du geste du MJ). Plus loin, la
 * scène garde les noms des lieux de la carte (`CARTE_PROCHE_KM`) : nommé par
 * la personne qui joue, un lieu naît depuis la carte au lieu d'être inventé.
 */
export const ALENTOUR_KM = 30;
export const CARTE_PROCHE_KM = 100;
export const CARTE_PROCHE_MAX = 40;

export interface LieuDeLaCarte {
  siteId: string;
  name: string;
  /** La page du lieu, quand il en a une. */
  entityId?: string;
}

/** Les lieux de la carte à portée de nom autour d'une ville (elle exceptée), les plus proches d'abord, avec leur page quand elle existe. */
export function carteProche(world: AbstractWorld, fromSiteId: string, pages: ReadonlyMap<string, string>): LieuDeLaCarte[] {
  const noms = new Map(world.sites.map((s) => [s.id, s.name]));
  return sitesWithinKm(world, fromSiteId, CARTE_PROCHE_KM)
    .filter((s) => s.siteId !== fromSiteId)
    .slice(0, CARTE_PROCHE_MAX)
    .map((s) => {
      const entityId = pages.get(s.siteId);
      return { siteId: s.siteId, name: noms.get(s.siteId) ?? s.siteId, ...(entityId ? { entityId } : {}) };
    });
}

const sansAccents = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Les lieux de la carte que le texte nomme, en mot entier, sans tenir compte des accents ni de la casse. */
export function lieuxNommes(texte: string, lieux: readonly LieuDeLaCarte[]): LieuDeLaCarte[] {
  const t = sansAccents(texte);
  return lieux.filter((l) => {
    const nom = sansAccents(l.name.trim()).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return nom !== "" && new RegExp(`(?<![\\p{L}\\p{N}])${nom}(?![\\p{L}\\p{N}])`, "u").test(t);
  });
}

/**
 * V3.2-194 — les ruines à portée d'une ville, sans page encore, les plus
 * proches d'abord, au plus `max`. Une ruine hors carte est placée par sa
 * ville de la carte la plus proche et la distance qui l'en sépare
 * (`HistorySummary.ruins`) ; elle est à portée quand la route jusqu'à cette
 * ville, plus ce chemin, tient dans le rayon.
 */
export function ruinesAPortee(
  world: AbstractWorld,
  history: HistorySummary,
  fromSiteId: string,
  options: { radiusKm: number; placed: ReadonlySet<string>; max: number }
): string[] {
  const proches = new Map(sitesWithinKm(world, fromSiteId, options.radiusKm).map((s) => [s.siteId, s.km]));
  return history.ruins
    .flatMap(([siteId, , pres]) => {
      if (options.placed.has(siteId)) return [];
      const [ancre, km] = pres ?? [siteId, 0];
      const route = proches.get(ancre);
      return route !== undefined && route + km <= options.radiusKm ? [{ siteId, km: route + km }] : [];
    })
    .sort((x, y) => x.km - y.km || x.siteId.localeCompare(y.siteId))
    .slice(0, options.max)
    .map((r) => r.siteId);
}

/**
 * V3.2-194 — les royaumes disparus qu'une ruine nomme : son dernier maître,
 * quand c'est un État mort qui n'est pas sur la carte. Une ruine qui naît
 * fait naître avec elle le royaume dont elle garde le souvenir.
 */
export function royaumesNommesParLesRuines(world: AbstractWorld, history: HistorySummary, ruinIds: readonly string[]): string[] {
  const deLaCarte = new Set(world.states.map((s) => s.id));
  const morts = new Set(history.states.filter((e) => e[3] !== null).map((e) => e[0]));
  const ids = new Set(ruinIds);
  const out: string[] = [];
  for (const [siteId, , , , , , maitre] of history.ruins) {
    if (!ids.has(siteId) || maitre === null || deLaCarte.has(maitre) || !morts.has(maitre) || out.includes(maitre)) continue;
    out.push(maitre);
  }
  return out;
}
