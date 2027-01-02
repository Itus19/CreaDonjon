import { describe, expect, it } from "vitest";
import { ouvragesDuLien } from "../voyage/ouvrages";
import { carteDeRelief, caseDe, COLONNES, RANGEES } from "./carteDeReliefEssai";
import { auGenreDeLHistoire, avecSesChemins, idDeLEmplacement } from "./cheminsDeLaCarte";
import { mondeDEssai } from "./contree/essai";
import { SeededRng } from "../dice/rng";
import { effortDuPas, liensDeTerre, partagerLesPays, terreDeLaCarte, type TerreDeLaCarte } from "./terreDeLaCarte";
import type { WorldLink, WorldSite } from "./world";

/** V5-18 (specs/histoire-du-monde.md §35.6, §35.7) — où passe un chemin, et ce que la carte en dessine. */

/** Une chaîne du nord au sud, percée d'un seul col à la rangée 3. */
const relief = carteDeRelief((x, y) => (x === 6 ? (y === 3 ? 56 : 98) : 24));
const [ouest, est] = [caseDe(3, 2), caseDe(9, 2)];
const chaine = { ...relief, sites: [ouest, est].map((c) => ({ id: idDeLEmplacement(c), x: relief.cells.center[2 * c]!, y: relief.cells.center[2 * c + 1]! })) };
const sites = [ouest, est].map((c) => ({ id: idDeLEmplacement(c) })) as WorldSite[];
const lien = (kind: WorldLink["kind"]): WorldLink => ({ a: sites[0]!.id, b: sites[1]!.id, kind, distanceKm: 200, effortKm: 260 });

/** L'effort le plus petit d'un bout à l'autre sans sortir des deux pays : Bellman-Ford, sans rien de commun avec le code éprouvé. */
function effortAuPlusCourt(t: TerreDeLaCarte, dansLesPays: (c: number) => boolean, de: number, a: number): number {
  const d = new Float64Array(t.terre.length).fill(Infinity);
  d[de] = 0;
  for (let change = true; change; ) {
    change = false;
    for (let u = 0; u < d.length; u++) {
      if (d[u] === Infinity) continue;
      for (const v of t.voisines[u]!) {
        if (!t.terre[v] || !dansLesPays(v)) continue;
        const c = d[u]! + effortDuPas(t, u, v);
        if (c < d[v]! - 1e-9) [d[v], change] = [c, true];
      }
    }
  }
  return d[a]!;
}

describe("le tracé d'un chemin", () => {
  it("passe la chaîne à son seul col, jamais ailleurs", () => {
    const t = terreDeLaCarte(chaine)!;
    const [l] = liensDeTerre(t, partagerLesPays(t, [ouest, est]));
    expect(l!.trace.filter((c) => c % COLONNES === 6)).toEqual([caseDe(6, 3)]);
    const geo = avecSesChemins(chaine, { sites, links: [lien("trail")], terreLibre: true });
    const ouvrages = ouvragesDuLien(geo, { from: sites[0]!.id, to: sites[1]!.id, kind: "trail", km: l!.km });
    expect(ouvrages).toMatchObject([{ id: `passage:col:${caseDe(6, 3)}`, genre: "col" }]);
  });

  it("qui monte à 1 200 m ou plus n'a pas de voisin moins coûteux, sur dix reliefs tirés", () => {
    let montes = 0;
    for (let graine = 1; graine <= 10; graine++) {
      const rng = new SeededRng(graine);
      const hauteurs = Array.from({ length: COLONNES * RANGEES }, () => 24 + Math.floor((50 * rng.nextInt(100) ** 2) / 9_801));
      const t = terreDeLaCarte(carteDeRelief((x, y) => hauteurs[caseDe(x, y)]!))!;
      const places = [caseDe(1, 1), caseDe(6, 1), caseDe(10, 2), caseDe(2, 6), caseDe(7, 6), caseDe(10, 6)];
      const pays = partagerLesPays(t, places);
      for (const l of liensDeTerre(t, pays)) {
        if (Math.max(...l.trace.map((c) => (hauteurs[c]! - 18) ** 2)) < 1_200) continue;
        montes++;
        expect(l.effort).toBeLessThanOrEqual(effortAuPlusCourt(t, (c) => pays.source[c] === l.a || pays.source[c] === l.b, places[l.a]!, places[l.b]!) + 1e-6);
      }
    }
    expect(montes).toBeGreaterThan(20);
  });
});

describe("avecSesChemins", () => {
  it("dessine les chemins tracés à leur genre, et les autres seulement à la demande ; la même entrée, le même tracé", () => {
    const monde = { sites, links: [lien("road")], possibleLinks: [], terreLibre: true as const };
    const geo = avecSesChemins(chaine, monde);
    expect(geo.routes).toHaveLength(1);
    expect(geo.routes[0]!.kind).toBe("road");
    expect(geo.routes[0]!.points.slice(0, 2)).toEqual(chaine.cells.center.slice(2 * ouest, 2 * ouest + 2));
    expect(avecSesChemins(structuredClone(chaine), monde)).toEqual(geo);
    const sans = { ...monde, links: [], possibleLinks: [lien("trail")] };
    expect(avecSesChemins(chaine, sans).routes).toEqual([]);
    expect(avecSesChemins(chaine, sans, true).routes).toHaveLength(1);
  });

  it("laisse telle quelle une carte dont l'histoire n'a pas tracé les chemins", () => {
    const sansEffort = { a: sites[0]!.id, b: sites[1]!.id, kind: "trail" as const, distanceKm: 200 };
    expect(avecSesChemins(chaine, { sites, links: [sansEffort], terreLibre: true })).toBe(chaine);
    expect(avecSesChemins(chaine, { sites, links: [lien("trail")] })).toBe(chaine);
  });
});

describe("auGenreDeLHistoire, sur une carte dessinée", () => {
  const { geo, aIndexer: { sites: villes, links: liens } } = mondeDEssai();
  const aIndexer = { sites: villes, links: [...liens] };
  const centre = (c: number) => geo.cells.center.slice(2 * c, 2 * c + 2);

  it("ne change rien tant que l'histoire suit la carte", () => {
    const routes = [...geo.routes, { kind: "trail" as const, points: [...centre(5), ...centre(9)] }];
    const carte = { ...geo, routes };
    expect(auGenreDeLHistoire(carte, aIndexer)).toBe(carte);
  });

  it("dessine en sentier la route que l'histoire a perdue, et seulement elle", () => {
    const links = aIndexer.links.map((l) => (l.b === "b-2" ? { ...l, kind: "trail" as const } : l));
    const { routes } = auGenreDeLHistoire(geo, { ...aIndexer, links });
    // De 4 à 5, la route ne mène pas de Hornver à Ostral : elle garde son trait.
    expect(routes).toEqual([
      { kind: "road", points: [...centre(4), ...centre(5)] },
      { kind: "trail", points: [...centre(5), ...centre(6), ...centre(7)] },
    ]);
  });
});
