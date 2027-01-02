import type { GeneratedWorldBlockData } from "../../schemas/blocks/generatedWorld";
import type { ResumeLieu } from "../../schemas/blocks/historySummary";
import { CELL_WATER, COORD_SCALE, type MapGeometryBlockData } from "../../schemas/blocks/mapGeometry";
import type { RetoucheDuMonde } from "../../schemas/blocks/mapEdits";
import { BIOMES } from "../biomes";
import { traceSurUneRoute } from "../climatDeLaCarte";
import { deNom, GENRES_DE_LIEU, lieuDuResume } from "../history/lieuxAventure";
import type { AbstractWorld, WorldLink, WorldSite } from "../world";

/**
 * V5-14 (ADR 0222, specs/generation-du-monde.md §12.5) — le palier Monde et ses
 * retouches : `(tirage, retouches) -> carte`. Pur ; le tirage reçu ne change
 * jamais. Une retouche qui ne trouve plus son ancre est rendue **orpheline** :
 * elle ne change rien, et la liste du MJ la montre.
 *
 * Deux fonctions, parce que la carte et sa géométrie se lisent à des rythmes
 * différents : le monde à chaque lecture, la géométrie (470 ko) à froid.
 *
 * La simulation ne lit jamais ce monde-ci : ses états sont rangés dans l'ordre
 * des villes tirées. Elle garde le tirage, et une ville retirée lui est dite
 * comme une page du wiki (`villesRetirees`).
 */
export interface MondeRetouche {
  carte: GeneratedWorldBlockData;
  /** Les identifiants des retouches sans ancre. */
  orphelines: string[];
  /** La place des lieux d'aventure posés ou déplacés à la main, sur le quadrillage d'un kilomètre. */
  places: ReadonlyMap<string, { i: number; j: number }>;
  /** Les villes que le MJ a retirées : des ruines, sur la carte comme dans l'histoire. */
  retirees: ReadonlySet<string>;
}

const joint = (l: Pick<WorldLink, "a" | "b">, a: string, b: string) => (l.a === a && l.b === b) || (l.a === b && l.b === a);

export const idDeLaVilleAjoutee = (retouche: string) => `aj-${retouche}`;
const idDuLieuAjoute = (genre: number, retouche: string) => `lieu:${genre}:${idDeLaVilleAjoutee(retouche)}`;
const VILLE_MORTE = GENRES_DE_LIEU.indexOf("ville_morte");

export function retoucherLeMonde(tire: GeneratedWorldBlockData, retouches: readonly RetoucheDuMonde[]): MondeRetouche {
  const orphelines: string[] = [];
  const places = new Map<string, { i: number; j: number }>();
  const retirees = new Set<string>();
  if (retouches.length === 0) return { carte: tire, orphelines, places, retirees };

  const { world } = tire;
  let sites: WorldSite[] = [...world.sites];
  let liens: WorldLink[] = [...world.links];
  let voyage = world.travelLinks ? [...world.travelLinks] : undefined;
  let lieux: ResumeLieu[] | undefined = tire.history ? [...(tire.history.places ?? [])] : undefined;
  const existe = (id: string) => sites.some((s) => s.id === id);
  const changerLesLiens = (f: (l: WorldLink[]) => WorldLink[]) => {
    liens = f(liens);
    if (voyage) voyage = f(voyage);
  };
  const changerLaVille = (id: string, f: (s: WorldSite) => WorldSite) => void (sites = sites.map((s) => (s.id === id ? f(s) : s)));
  const rangDuLieu = (id: string) => (lieux ?? []).findIndex((l) => lieuDuResume(l).id === id);
  const changerLeLieu = (k: number, f: (l: ResumeLieu) => ResumeLieu) => void (lieux = lieux!.map((l, x) => (x === k ? f(l) : l)));

  for (const r of retouches) {
    let trouvee = true;
    switch (r.op) {
      case "ville-ajouter": {
        const { site, lien } = r.valeur;
        if (existe(site.id)) {
          trouvee = false;
          break;
        }
        sites.push(site);
        // Sa voisine a pu être retirée depuis : la ville reste, sans son chemin.
        if (lien && existe(lien.b)) changerLesLiens((l) => [...l, { ...lien, a: site.id }]);
        break;
      }
      case "ville-retirer": {
        const { siteId } = r.cible;
        const ville = sites.find((s) => s.id === siteId);
        if (!ville || retirees.has(siteId)) {
          trouvee = false;
          break;
        }
        retirees.add(siteId);
        // Ses chemins restent : on va toujours jusqu'à ses ruines. `mapPopulation` garde ses villages à leur place.
        changerLaVille(siteId, (s) => ({ ...s, notable: false, mapPopulation: s.mapPopulation ?? s.settlement.population, settlement: { ...s.settlement, population: 0 } }));
        const { ruine } = r.valeur;
        const lieuId = `lieu:${VILLE_MORTE}:${siteId}`;
        if (ruine && lieux && existe(ruine.ancre.siteId) && rangDuLieu(lieuId) < 0) {
          lieux = [...lieux, [VILLE_MORTE, `Ruines ${deNom(ville.name)}`, ruine.ancre.siteId, ruine.ancre.km, `retouche:${r.annee}:${r.id}`, siteId, ville.stateId]];
          places.set(lieuId, ruine.place);
        }
        break;
      }
      case "ville-deplacer": {
        const { siteId } = r.cible;
        trouvee = existe(siteId);
        const facteur = (l: WorldLink) => (l.a === siteId ? r.valeur.facteurs[l.b] : l.b === siteId ? r.valeur.facteurs[l.a] : undefined);
        if (trouvee) changerLesLiens((ls) => ls.map((l) => (facteur(l) === undefined ? l : { ...l, distanceKm: Math.max(0.1, Math.round(l.distanceKm * facteur(l)! * 10) / 10) })));
        break;
      }
      case "ville-renommer":
        trouvee = existe(r.cible.siteId);
        if (trouvee) changerLaVille(r.cible.siteId, (s) => ({ ...s, name: r.valeur.nom }));
        break;
      case "lien-ajouter": {
        const { a, b } = r.cible;
        trouvee = a !== b && existe(a) && existe(b);
        // Le même genre de chemin entre les deux mêmes villes : le nouveau remplace l'ancien.
        if (trouvee) {
          const neuf = { a, b, ...r.valeur };
          liens = [...liens.filter((l) => !joint(l, a, b)), neuf];
          if (voyage) voyage = [...voyage.filter((l) => !(joint(l, a, b) && l.kind === neuf.kind)), neuf];
        }
        break;
      }
      case "lien-retirer": {
        const { a, b } = r.cible;
        trouvee = [...liens, ...(voyage ?? [])].some((l) => joint(l, a, b));
        changerLesLiens((ls) => ls.filter((l) => !joint(l, a, b)));
        break;
      }
      case "lieu-ajouter": {
        const { genre, nom, ancre } = r.valeur;
        trouvee = lieux !== undefined && existe(ancre.siteId);
        if (!trouvee) break;
        lieux = [...lieux!, [genre, nom, ancre.siteId, ancre.km, `retouche:${r.annee}:${r.id}`, idDeLaVilleAjoutee(r.id), null]];
        places.set(idDuLieuAjoute(genre, r.id), r.cible);
        break;
      }
      case "lieu-retirer": {
        const k = rangDuLieu(r.cible.lieuId);
        trouvee = k >= 0;
        if (trouvee) lieux = lieux!.filter((_, x) => x !== k);
        break;
      }
      case "lieu-deplacer": {
        const k = rangDuLieu(r.cible.lieuId);
        trouvee = k >= 0;
        // Sa ville de départ ne change pas : c'est elle qui le nomme.
        if (trouvee) changerLeLieu(k, (l) => [l[0], l[1], l[2], r.valeur.km, l[4], l[5], l[6]]);
        if (trouvee) places.set(r.cible.lieuId, r.valeur.place);
        break;
      }
      case "lieu-renommer": {
        const k = rangDuLieu(r.cible.lieuId);
        trouvee = k >= 0;
        if (trouvee) changerLeLieu(k, (l) => [l[0], r.valeur.nom, l[2], l[3], l[4], l[5], l[6]]);
        break;
      }
      case "biome-peindre":
      case "hauteur-peindre":
        // Affaire de géométrie : `retoucherLaGeometrie` dit si les cellules existent encore.
        break;
    }
    if (!trouvee) orphelines.push(r.id);
  }

  const retouche: AbstractWorld = { ...world, sites, links: liens, ...(voyage ? { travelLinks: voyage } : {}) };
  return { carte: { ...tire, world: retouche, ...(tire.history && lieux && (tire.history.places || lieux.length > 0) ? { history: { ...tire.history, places: lieux } } : {}) }, orphelines, places, retirees };
}

/** La géométrie retouchée. `world` : le monde **tiré**, d'où l'on sait quel tracé porte quel lien. */
export function retoucherLaGeometrie(tiree: MapGeometryBlockData, world: Pick<AbstractWorld, "links" | "travelLinks">, retouches: readonly RetoucheDuMonde[]): { geometrie: MapGeometryBlockData; orphelines: string[] } {
  const orphelines: string[] = [];
  let { sites, routes } = tiree;
  const biome = [...tiree.cells.biome];
  const height = [...tiree.cells.height];
  const terre = (c: number) => tiree.cells.water[c] === CELL_WATER.land;
  const place = (id: string) => sites.find((s) => s.id === id);
  const tracer = (kind: WorldLink["kind"], a: { x: number; y: number }, b: { x: number; y: number }) => void (routes = [...routes, { kind, points: [a.x, a.y, b.x, b.y] }]);

  for (const r of retouches) {
    let trouvee = true;
    switch (r.op) {
      case "ville-ajouter": {
        sites = [...sites, { id: r.valeur.site.id, ...r.cible }];
        // V5-78 : une ville venue d'une carte corrigée a déjà sa route, dessinée par cette carte.
        const voisine = r.id.startsWith("carte-") ? undefined : r.valeur.lien && place(r.valeur.lien.b);
        if (voisine) tracer(r.valeur.lien!.kind, r.cible, voisine);
        break;
      }
      case "ville-deplacer": {
        const avant = place(r.cible.siteId);
        if (!avant) break;
        const ici = { x: r.valeur.x, y: r.valeur.y };
        sites = sites.map((s) => (s === avant ? { id: s.id, ...ici } : s));
        // Ses routes menaient à l'ancienne place : un tronçon les prolonge.
        const siens = world.links.filter((l) => l.a === avant.id || l.b === avant.id).map((l) => l.kind);
        if (siens.length > 0) tracer(siens.includes("road") ? "road" : "trail", { x: avant.x, y: avant.y }, ici);
        break;
      }
      case "lien-ajouter": {
        const [a, b] = [place(r.cible.a), place(r.cible.b)];
        if (a && b) tracer(r.valeur.kind, a, b);
        break;
      }
      case "lien-retirer": {
        const { a, b } = r.cible;
        // Un lien ajouté à la main se trace droit entre ses deux villes ; un lien tiré suit une route de la carte.
        const [pa, pb] = [place(a), place(b)];
        const droit = pa && pb ? [[pa, pb]] : [];
        const suivis = [...(world.travelLinks ?? []), ...world.links].filter((l) => joint(l, a, b)).flatMap((l) => traceSurUneRoute({ ...tiree, sites, routes }, { from: a, to: b, kind: l.kind, km: l.distanceKm }) ?? []);
        for (const morceau of [...droit, ...(suivis.length > 0 ? tracesDe(suivis) : [])]) routes = routes.flatMap((x) => couper(x, morceau));
        break;
      }
      case "biome-peindre":
      case "hauteur-peindre": {
        const siennes = r.cible.cellules.filter(terre);
        trouvee = siennes.length > 0;
        for (const c of siennes) if (r.op === "biome-peindre") biome[c] = BIOMES.indexOf(r.valeur.biome);
        else height[c] = r.valeur.hauteur;
        break;
      }
      default:
        break;
    }
    if (!trouvee) orphelines.push(r.id);
  }
  return { geometrie: { ...tiree, cells: { ...tiree.cells, biome, height }, sites, routes }, orphelines };
}

type Point = { x: number; y: number };
/** `suivis` peut enchaîner plusieurs tracés (une route et un sentier) : chaque paire de points voisins se coupe à part. */
const tracesDe = (points: readonly Point[]): Point[][] => points.slice(1).map((p, k) => [points[k]!, p]);

/** Une route de la carte sans le tronçon qui joint ces deux points : zéro, un ou deux morceaux. */
function couper(route: MapGeometryBlockData["routes"][number], [a, b]: readonly Point[]): MapGeometryBlockData["routes"] {
  const n = route.points.length / 2;
  const est = (k: number, p: Point) => route.points[2 * k] === p.x && route.points[2 * k + 1] === p.y;
  for (let k = 0; k + 1 < n; k++) {
    if (!((est(k, a!) && est(k + 1, b!)) || (est(k, b!) && est(k + 1, a!)))) continue;
    return [route.points.slice(0, 2 * (k + 1)), route.points.slice(2 * (k + 1))].filter((p) => p.length >= 4).map((points) => ({ kind: route.kind, points }));
  }
  return [route];
}

/** Ce qu'une ville retirée dit à l'histoire : plus personne n'y vit, comme une page du wiki que le MJ aurait vidée. */
export const villesRetirees = (retouches: readonly RetoucheDuMonde[]): ReadonlyMap<string, number> =>
  new Map(retouches.flatMap((r) => (r.op === "ville-retirer" ? [[r.cible.siteId, 0] as const] : [])));

/** Un point de la carte en kilomètres. */
export const enKm = (geo: Pick<MapGeometryBlockData, "kmPerUnit">, p: Point): Point => ({ x: (p.x * geo.kmPerUnit) / COORD_SCALE, y: (p.y * geo.kmPerUnit) / COORD_SCALE });
