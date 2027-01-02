import { describe, expect, it } from "vitest";
import { zAbstractWorld, type AbstractWorld, type WorldLink, type WorldSite } from "../../world";
import { mondeDuPresent } from "../mondeDuPresent";
import { reseauDuPresent } from "./coherence/present";
import { travailEconomie } from "./economie";
import { travailMigrations } from "./migrations";
import { indexerMonde } from "./monde";
import { runSimulation } from "./pas";
import { planPopulation } from "./population";
import { cheminDesColons, EFFACE, ROUTE, SENTIER } from "./chemins";
import { liensTraces, routesInitiales, stepRoutes } from "./routes";
import type { Cause } from "./journal";
import type { HistoryEvent } from "../simulate";

/**
 * V5-18 (specs/histoire-du-monde.md §35.7) — les routes naissent de l'histoire.
 * Une grille de 5 × 4 emplacements, chacun relié à ses voisins de droite et du
 * bas ; le berceau est au coin, la moitié est peuplée au départ.
 */
const [L, H] = [5, 4];
const id = (k: number) => `e-${k}`;
const effort = (k: number) => 90 * ((k % L) + Math.floor(k / L));
const ville = (k: number): WorldSite => ({
  id: id(k), name: `Lieu ${k}`, stateId: null, cultureId: "c", notable: false, cradleEffortKm: effort(k),
  land: { relief: 0, eauVoisine: true, marais: false, terroir: 60_000 - k },
  settlement: { __v: 1, seed: k, population: 8_000, zone: "ville", wealth: "correcte", biome: "grassland", peoples: [], trades: [] },
});
const lien = (a: number, b: number): WorldLink => ({ a: id(a), b: id(b), distanceKm: 60, effortKm: 90, kind: "trail" });
const monde: AbstractWorld = {
  __v: 1, seed: 5, presentYear: 1_000, presentLibre: true, terreLibre: true, states: [], anchors: [],
  cultures: [{ id: "c", name: "Premiers", cradleSiteId: id(0) }],
  sites: Array.from({ length: L * H }, (_, k) => ville(k)),
  links: Array.from({ length: L * H }, (_, k) => [...(k % L < L - 1 ? [lien(k, k + 1)] : []), ...(k + L < L * H ? [lien(k, k + L)] : [])]).flat(),
};
const m = indexerMonde(monde);
const histoire = runSimulation(monde, { years: 600 });
const chemins = histoire.journal.filter((e) => e.kind === "road_built" || e.kind === "road_lost") as (Extract<HistoryEvent, { kind: "road_built" | "road_lost" }> & { cause?: Cause })[];

/** Un état du présent à soi, avec de quoi faire une année de routes à la main. */
function atelier() {
  const { state } = runSimulation(monde, { years: 600 });
  const eco = travailEconomie(state, m);
  const migrations = travailMigrations(m, state.population.nbParts);
  // Une copie : ce que la simulation a déjà compté du réseau ne vaut plus pour ce qu'on pose ici à la main.
  const r = structuredClone(state.routes!);
  state.routes = r;
  const bouts = (l: number) => [m.liens.a[l]!, m.liens.b[l]!] as const;
  const vivants = [...r.genre.keys()].filter((l) => bouts(l).every((i) => state.sites[i]!.founded));
  const evenements: { e: HistoryEvent; cause?: Cause }[] = [];
  const emit = (e: HistoryEvent, cause?: Cause) => void evenements.push({ e, ...(cause ? { cause } : {}) });
  return { state, eco, r, bouts, vivants, evenements, emit, passer: (annee: number) => stepRoutes(state, annee, 1, m, eco, migrations, emit) };
}

describe("au départ de la chronique", () => {
  it("rien n'est tracé, sauf le sentier de chaque ville habitée vers celle par où son peuple est venu", () => {
    expect(zAbstractWorld.safeParse(monde).error?.issues ?? []).toEqual([]);
    const { state } = runSimulation(monde, { years: 600 });
    const habitees = planPopulation(monde, m, 600).fondeeEn.map((a) => a === 400);
    const genre = routesInitiales({ ...state, year: 400, sites: state.sites.map((s, i) => ({ ...s, founded: habitees[i]! })) }, m).genre;
    const peuplees = habitees.filter(Boolean).length;
    expect(peuplees).toBeGreaterThan(2);
    expect(genre.filter((g) => g === SENTIER)).toHaveLength(peuplees - 1);
    expect(genre).not.toContain(ROUTE);
  });
});

describe("pendant l'histoire", () => {
  it("les colons tracent leur sentier en fondant, et le fait le dit", () => {
    const fondes = chemins.filter((e) => e.cause?.kind === "fondation");
    expect(fondes.length).toBeGreaterThan(2);
    for (const e of fondes) expect(histoire.journal.some((f) => f.kind === "founding" && f.year === e.year && e.siteIds.includes(f.siteId))).toBe(true);
  });

  it("aucune ville n'est sans chemin, et chaque changement a sa cause", () => {
    expect(reseauDuPresent({ sim: histoire })).toMatchObject({ isolees: 0 });
    expect(chemins.every((e) => e.cause !== undefined && e.cause.kind !== "reglement")).toBe(true);
  });

  it("est déterministe", () => expect(runSimulation(monde, { years: 600 }).state.routes).toEqual(histoire.state.routes));

  it("les colons repassent par un chemin déjà tracé sans le refaire", () => {
    const { state, emit, evenements, vivants, bouts, r } = atelier();
    const l = vivants[0]!;
    r.genre[l] = SENTIER;
    cheminDesColons(state, state.year, m, bouts(l)[0], bouts(l)[1], "f", emit);
    expect(evenements).toEqual([]);
    r.genre[l] = EFFACE;
    cheminDesColons(state, state.year, m, bouts(l)[0], bouts(l)[1], "f", emit);
    expect(evenements).toMatchObject([{ e: { kind: "road_built", to: "trail" }, cause: { kind: "fondation" } }]);
  });
});

describe("une année de routes", () => {
  it("un lien effacé n'est essayé qu'une année sur dix ; un premier chemin se trace pour peu, un raccourci s'il vaut le détour", () => {
    const { r, eco, vivants, passer, state } = atelier();
    const l = vivants[0]!;
    const annee = state.year + 10 - ((state.year + l) % 10);
    r.genre.fill(EFFACE);
    r.depuis.fill(0);
    eco.essai.fill(0);
    eco.essai[l] = 400;
    passer(annee + 1);
    expect(r.genre[l]).toBe(EFFACE);
    passer(annee + 10);
    expect(r.genre[l]).toBe(SENTIER);
  });

  it("entre deux villes déjà reliées, un raccourci ne se trace que s'il vaut le détour", () => {
    const { r, eco, vivants, passer, state } = atelier();
    const l = vivants[0]!;
    const annee = state.year + 10 - ((state.year + l) % 10);
    r.depuis.fill(0);
    eco.essai.fill(0);
    for (const k of vivants) [r.genre[k], r.usage[k]] = [k === l ? EFFACE : SENTIER, 900];
    eco.essai[l] = 400;
    passer(annee);
    expect(r.genre[l]).toBe(EFFACE);
    eco.essai[l] = 4_000;
    passer(annee + 10);
    expect(r.genre[l]).toBe(SENTIER);
  });

  it("un sentier que personne ne prend s'efface si l'on peut s'en passer, et reste sinon", () => {
    const { r, vivants, passer, state, evenements } = atelier();
    r.genre.fill(EFFACE);
    for (const k of vivants) r.genre[k] = SENTIER;
    r.usage.fill(0);
    r.depuis.fill(state.year - 100);
    for (let k = 1; k <= 10; k++) passer(state.year + k);
    const restants = vivants.filter((k) => r.genre[k] !== EFFACE);
    expect(evenements.some(({ e }) => e.kind === "road_lost")).toBe(true);
    // Il reste de quoi relier tout le monde : un chemin de moins que de villes.
    const villes = new Set(vivants.flatMap((k) => [m.liens.a[k]!, m.liens.b[k]!]));
    expect(restants).toHaveLength(villes.size - 1);
  });
});

describe("le monde que l'histoire laisse", () => {
  const { links, possibleLinks } = liensTraces(monde, m, histoire.state);

  it("garde les chemins tracés à leur genre, et les autres à part, sans en perdre", () => {
    expect(links.length + possibleLinks!.length).toBe(monde.links.length);
    expect(possibleLinks!.every((l) => l.kind === "trail")).toBe(true);
    const { world: present } = mondeDuPresent(monde, histoire);
    expect(zAbstractWorld.safeParse(present).error?.issues ?? []).toEqual([]);
    expect(present.links).toEqual(links);
  });

  it("se relit tel quel : les mêmes liens dans le même index", () => {
    const relu = indexerMonde({ ...monde, links, possibleLinks });
    const paires = (x: typeof m) => Array.from(x.liens.a, (a, l) => [x.siteIds[a], x.siteIds[x.liens.b[l]!]].join("|")).sort();
    expect(paires(relu)).toEqual(paires(m));
  });
});
