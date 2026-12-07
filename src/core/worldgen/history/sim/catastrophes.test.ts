import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../mondeEssai";
import type { AbstractWorld, WorldSite } from "../../world";
import { chanceDeContagion, conditions, EPIDEMIE_IMMUNITE } from "./catastrophes";
import { FLEAUX_GARDES, retenirFleau, type Fleau, type WorldSimState } from "./etat";
import { indexerMonde } from "./monde";
import { runSimulation } from "./pas";

/** Le monde d'essai, où seul Berton remplit les conditions des fléaux locaux : fleuve, côte et port, chaud et sec, en altitude. */
const FLEAUX: AbstractWorld = {
  ...MONDE_ESSAI,
  sites: MONDE_ESSAI.sites.map((s) =>
    s.id === "v-berton"
      ? { ...s, river: true, settlement: { ...s.settlement, townFeatures: { port: true }, climate: { mean_temp_c: 25, precipitation: 20, elevation_m: 1200, coastal: true } } }
      : s,
  ),
};

const site = (id: string, population: number, stateId: string | null): WorldSite => ({
  id,
  name: id,
  stateId,
  cultureId: null,
  notable: false,
  settlement: { __v: 1, seed: 1, population, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [] },
});

/** A, grande, reliée à B et C ; D isolée et trop petite pour qu'une épidémie y naisse. */
const CONTAGION: AbstractWorld = {
  __v: 1,
  seed: 11,
  presentYear: 2000,
  cultures: [],
  states: [{ id: "s-1", name: "Un", cultureId: null, capitalSiteId: "a" }],
  sites: [site("a", 60_000, "s-1"), site("b", 30_000, "s-1"), site("c", 30_000, "s-1"), site("d", 4_000, null)],
  links: [
    { a: "a", b: "b", distanceKm: 20, kind: "road" },
    { a: "a", b: "c", distanceKm: 20, kind: "road" },
  ],
  anchors: [],
};

describe("la couche catastrophes : jamais hors de ses conditions (V3.2-188)", () => {
  const { journal } = runSimulation(FLEAUX, { years: 2000 });
  const lieux = (kind: string) => new Set(journal.flatMap((e) => (e.kind === kind && "siteIds" in e ? e.siteIds : e.kind === kind && e.kind === "fire" ? [e.siteId] : [])));

  it("crues, séismes, sauterelles et tempêtes ne frappent que la ville qui en remplit les conditions", () => {
    for (const kind of ["flood", "earthquake", "locusts", "storm"]) {
      expect([...lieux(kind)], kind).toEqual(["v-berton"]);
    }
  });

  it("un incendie ne frappe qu'une ville de plus de 8 000 âmes (sa population de l'année d'avant, V3.2-189)", () => {
    const pops = new Map<number, number[]>();
    const sim = runSimulation(MONDE_ESSAI, { years: 2000, onYear: (s, y) => pops.set(y, [...s.population.pop]) });
    const feux = sim.journal.filter((e) => e.kind === "fire");
    expect(feux.length).toBeGreaterThan(0);
    for (const e of feux) {
      if (e.kind !== "fire") continue;
      const i = sim.state.sites.findIndex((s) => s.id === e.siteId);
      expect(pops.get(e.year - 1)?.[i] ?? 0, e.siteId).toBeGreaterThan(8_000);
    }
  });

  it("le monde d'essai, sans fleuve, côte, relief ni climat chaud, n'a ni crue, ni séisme, ni sauterelles, ni tempête", () => {
    const kinds = new Set(runSimulation(MONDE_ESSAI, { years: 2000 }).journal.map((e) => e.kind));
    for (const kind of ["flood", "earthquake", "locusts", "storm"] as const) expect(kinds.has(kind), kind).toBe(false);
  });

  it("une épidémie naît dans une ville de plus de 5 000 âmes", () => {
    const epidemies = journal.filter((e) => e.kind === "epidemic");
    expect(epidemies.length).toBeGreaterThan(0);
    for (const e of epidemies) if (e.kind === "epidemic") expect(["v-hornver", "v-berton", "v-ostral"]).toContain(e.originSiteId);
  });

  it("les conditions, une à une", () => {
    expect(conditions.crue(false, 0.9)).toBe(false);
    expect(conditions.crue(true, 0.2)).toBe(false);
    expect(conditions.crue(true, 0.3)).toBe(true);
    expect(conditions.seisme(500, false)).toBe(false);
    expect(conditions.seisme(500, true)).toBe(true);
    expect(conditions.incendie(5_000, true, -0.5)).toBe(false);
    expect(conditions.incendie(9_000, false, 0)).toBe(false);
    expect(conditions.incendie(9_000, false, -0.3)).toBe(true);
    expect(conditions.sauterelles(25, 20, 0)).toBe(false);
    expect(conditions.sauterelles(12, 20, 0.3)).toBe(false);
    expect(conditions.sauterelles(25, 20, 0.3)).toBe(true);
    expect(conditions.tempete(false)).toBe(false);
  });
});

describe("les effets des catastrophes (V3.2-188)", () => {
  it("les sauterelles font baisser la récolte de la même année", () => {
    const berton = indexerMonde(FLEAUX).siteIds.indexOf("v-berton");
    const parAnnee = new Map<number, number>();
    const { journal } = runSimulation(FLEAUX, { years: 2000, onYear: (s: WorldSimState, y: number) => parAnnee.set(y, s.recoltes.indice[berton]) });
    const annees = journal.flatMap((e) => (e.kind === "locusts" ? [e.year] : []));
    expect(annees.length).toBeGreaterThan(0);
    for (const y of annees) expect(parAnnee.get(y)).toBeLessThan(0.4);
  });

  it("une éruption dévaste la ville la plus proche du volcan", () => {
    const world: AbstractWorld = { ...MONDE_ESSAI, volcanoes: [{ id: "m-1", name: "Mont Gris", siteIds: ["v-hornver", "v-berton"] }] };
    const hornver = indexerMonde(world).siteIds.indexOf("v-hornver");
    const morts = new Map<number, number>();
    const { journal } = runSimulation(world, { years: 2000, onYear: (s: WorldSimState, y: number) => morts.set(y, s.catastrophes.mortsDeLAnnee[hornver]) });
    const eruptions = journal.filter((e) => e.kind === "eruption" && e.siteIds[0] === "v-hornver");
    expect(eruptions.length).toBeGreaterThan(0);
    for (const e of eruptions) expect(morts.get(e.year)).toBeGreaterThanOrEqual(0.3);
  });

  it("chaque ville garde ses huit fléaux les plus graves, le pire d'abord", () => {
    const { state } = runSimulation(FLEAUX, { years: 2000 });
    const berton = indexerMonde(FLEAUX).siteIds.indexOf("v-berton");
    const memoire = state.fleaux[berton];
    expect(memoire.length).toBe(FLEAUX_GARDES);
    for (let k = 1; k < memoire.length; k++) expect(memoire[k - 1][2]).toBeGreaterThanOrEqual(memoire[k][2]);
    const liste: Fleau[] = [];
    for (let y = 0; y < 20; y++) retenirFleau(liste, [y, "flood", y / 100]);
    expect(liste.map((f) => f[0])).toEqual([19, 18, 17, 16, 15, 14, 13, 12]);
  });
});

describe("l'épidémie voyage par les liens (V3.2-188)", () => {
  it("une épidémie partie d'une ville touche ses voisines reliées les années suivantes, jamais la ville isolée", () => {
    let atteintes = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const { journal } = runSimulation({ ...CONTAGION, seed }, { years: 1000 });
      for (const e of journal) {
        if (e.kind !== "epidemic") continue;
        expect(e.siteIds).not.toContain("d");
        if (e.siteCount > 1) atteintes += 1;
      }
    }
    expect(atteintes).toBeGreaterThan(0);
  });

  it("une ville immunisée ne retombe pas malade avant quinze ans", () => {
    const a = indexerMonde(CONTAGION).siteIds.indexOf("a");
    const debuts: number[] = [];
    const fins: number[] = [];
    let avant: number | null = null;
    runSimulation(CONTAGION, {
      years: 2000,
      onYear: (s: WorldSimState, y: number) => {
        const maintenant = s.catastrophes.maladeJusqua[a];
        if (avant === null && maintenant !== null) debuts.push(y);
        if (avant !== null && maintenant === null) fins.push(y - 1);
        avant = maintenant;
      },
    });
    expect(debuts.length).toBeGreaterThan(1);
    for (let k = 1; k < debuts.length; k++) expect(debuts[k] - (fins[k - 1] ?? -Infinity)).toBeGreaterThan(EPIDEMIE_IMMUNITE);
  });

  it("la guerre divise la contagion par trois ; la chance reste une probabilité", () => {
    expect(chanceDeContagion(5_000, 5_000, 200, true)).toBeCloseTo(chanceDeContagion(5_000, 5_000, 200, false) / 3, 5);
    expect(chanceDeContagion(1e6, 1e6, 0, false)).toBeLessThan(1);
    expect(chanceDeContagion(100, 100, 50, false)).toBeGreaterThan(0);
  });
});
