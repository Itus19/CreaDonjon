import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../mondeEssai";
import type { AbstractWorld, WorldSite } from "../../world";
import { runSimulation } from "./pas";
import { indexerMonde } from "./monde";
import {
  croitre,
  delaiDeCroissance,
  mortsDeFamine,
  planPopulation,
  prochesDe,
} from "./population";
import { departDe, migrer, travailMigrations } from "./migrations";
import type { SimEvent } from "./journal";

/** Le monde d'essai, avec six emplacements libres (des villes que la carte ne connaît pas). */
const AVEC_LIBRES: AbstractWorld = {
  ...MONDE_ESSAI,
  freeSites: [
    {
      id: "h-1",
      name: "Aubeterre",
      cultureId: "c-grane",
      biome: "temperate_deciduous_forest",
      link: { siteId: "v-hornver", distanceKm: 30 },
    },
    {
      id: "h-2",
      name: "Brève",
      cultureId: "c-grane",
      biome: "temperate_deciduous_forest",
      link: { siteId: "v-berton", distanceKm: 35 },
    },
    {
      id: "h-3",
      name: "Cormes",
      cultureId: "c-grane",
      biome: "grassland",
      link: { siteId: "v-pellemont", distanceKm: 25 },
    },
    {
      id: "h-4",
      name: "Dives",
      cultureId: "c-vrie",
      biome: "grassland",
      link: { siteId: "v-ostral", distanceKm: 40 },
    },
    {
      id: "h-5",
      name: "Escoube",
      cultureId: "c-vrie",
      biome: "grassland",
      link: { siteId: "v-ostral", distanceKm: 20 },
    },
    {
      id: "h-6",
      name: "Fargues",
      cultureId: null,
      biome: "wetland",
      link: { siteId: "v-gue-sale", distanceKm: 30 },
    },
  ],
};

const graines = [MONDE_ESSAI.seed, 1_007, 8_919, 16_838, 24_757];

describe("la croissance d'une ville", () => {
  it("met ln(pop / 150) / 0,03 ans au moins à atteindre sa taille", () => {
    expect(delaiDeCroissance(3_000)).toBeCloseTo(99.9, 0);
    expect(delaiDeCroissance(100)).toBe(0);
  });

  it("croît de 3 % jeune, de 0,5 % mûre, plus du tout au plafond", () => {
    expect(croitre(150, 10_000, 1) / 150 - 1).toBeCloseTo(0.0296, 3);
    expect(croitre(9_999, 10_000, 1) / 9_999 - 1).toBeCloseTo(0.005, 3);
    expect(croitre(12_000, 10_000, 1)).toBe(12_000);
  });

  it("meurt de faim de 2 % la première année à 15 % la quatrième", () => {
    expect(mortsDeFamine(1, 1)).toBeCloseTo(0.02);
    expect(mortsDeFamine(4, 1)).toBeCloseTo(0.15);
    expect(mortsDeFamine(9, 1)).toBeCloseTo(0.15);
  });
});

describe("ce qui existe au départ", () => {
  it("à 300 ans, les villes de plus de 10 000 âmes existent au départ ; à 2 000 ans, une seule graine", () => {
    const monde = indexerMonde(MONDE_ESSAI);
    const court = planPopulation(MONDE_ESSAI, monde, 300);
    const debut = MONDE_ESSAI.presentYear - 300;
    monde.siteIds.forEach((id, i) => {
      if (monde.popCarte[i] > 10_000) expect(court.fondeeEn[i], id).toBe(debut);
    });
    const long = planPopulation(MONDE_ESSAI, monde, 2_000);
    expect(long.fondeeEn.filter((y) => y !== null)).toHaveLength(1);
  });

  it("une ville de la carte a une date limite, une ouverture avant elle ; un emplacement libre, pas de date limite", () => {
    const monde = indexerMonde(AVEC_LIBRES);
    const plan = planPopulation(AVEC_LIBRES, monde, 2_000);
    monde.siteIds.forEach((id, i) => {
      if (plan.fondeeEn[i] !== null) return;
      if (monde.horsCarte[i]) expect(plan.limite[i], id).toBeNull();
      else
        expect(plan.ouverture[i] ?? Infinity, id).toBeLessThanOrEqual(
          plan.limite[i] ?? -Infinity,
        );
    });
  });

  it("les colons viennent de 200 km au plus par la route, et toujours d'une voisine directe", () => {
    const monde = indexerMonde(MONDE_ESSAI);
    const proches = prochesDe(monde, 200);
    const i = monde.siteIds.indexOf("v-hornver");
    expect([...proches[i]].map((j) => monde.siteIds[j])).toEqual([
      "v-berton",
      "v-pellemont",
      "v-ostral",
    ]);
    const loin = prochesDe(monde, 10);
    expect([...loin[i]].map((j) => monde.siteIds[j])).toEqual(["v-berton"]);
  });
});

describe("un monde à berceaux (V5-81, §36.4)", () => {
  /** Quatorze villes en chaîne, tous les 100 km d'effort depuis le berceau ; la dernière sur une terre maigre. */
  const ville = (k: number): WorldSite => ({
    id: `e-${k}`, name: `Lieu ${k}`, stateId: null, cultureId: "c", notable: false, cradleEffortKm: 100 * k,
    land: { relief: 0, eauVoisine: true, marais: false, terroir: k === 13 ? 6_000 : 60_000 + k },
    settlement: { __v: 1, seed: k, population: 8_000, zone: "ville", wealth: "correcte", biome: "grassland", peoples: [], trades: [] },
  });
  const monde: AbstractWorld = {
    __v: 1, seed: 5, presentYear: 1_000, presentLibre: true, terreLibre: true, states: [], anchors: [],
    cultures: [{ id: "c", name: "Premiers", cradleSiteId: "e-0" }],
    sites: Array.from({ length: 14 }, (_, k) => ville(k)),
    links: Array.from({ length: 13 }, (_, k) => ({ a: `e-${k}`, b: `e-${k + 1}`, distanceKm: 60, kind: "trail" as const })),
  };
  const m = indexerMonde(monde);
  const plan = planPopulation(monde, m, 300);
  const rang = (k: number) => m.siteIds.indexOf(`e-${k}`);

  it("est peuplé autour du berceau avant la chronique, de moins en moins loin de lui", () => {
    expect(plan.fondeeEn.map((a) => a === 700)).toEqual(m.siteIds.map((id) => Number(id.slice(2)) <= 4));
    expect(plan.pop[rang(0)]! / m.capacite[rang(0)]!).toBeCloseTo(0.8);
    expect(plan.pop[rang(2)]! / m.capacite[rang(2)]!).toBeCloseTo(0.5);
    expect(plan.pop[rang(4)]! / m.capacite[rang(4)]!).toBeCloseTo(0.2);
  });

  it("laisse le reste aux colons, sans date limite, et les terres les plus maigres sauvages", () => {
    expect(plan.limite.every((a) => a === null)).toBe(true);
    for (const k of [5, 6, 7, 8]) expect(plan.ouverture[rang(k)]).toBeGreaterThanOrEqual(700);
    expect(plan.ouverture[rang(13)]).toBeNull();
  });

  it("fait naître ses États de ses villes libres, et l'histoire n'en connaît pas d'autres", () => {
    const sim = runSimulation(monde, { years: 300 });
    expect(sim.state.states.length).toBeGreaterThan(0);
    for (const e of sim.state.states) expect(e.id).not.toMatch(/^s-/);
    expect(sim.state.sites[rang(13)]!.founded).toBe(false);
  });
});

describe("les départs et les arrivées", () => {
  it("la famine et la guerre font partir des gens, le terme le plus lourd est la cause", () => {
    expect(departDe(1, false, false, 1, 0.8)).toEqual({
      part: 0.1,
      cause: "famine",
    });
    expect(departDe(0.1, true, false, 1, 0.8)).toEqual({
      part: expect.closeTo(0.04, 6),
      cause: "guerre",
    });
    expect(departDe(0, false, false, 1, 0.8)).toEqual({ part: 0, cause: null });
    expect(departDe(1, true, true, 0, 9).part).toBe(0.2);
  });

  it("une famine fait partir des gens vers les voisins, et ce qui part arrive", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 300 });
    const { state } = sim;
    const monde = indexerMonde(MONDE_ESSAI);
    const travail = travailMigrations(monde, state.population.nbParts);
    const berton = monde.siteIds.indexOf("v-berton");
    for (let i = 0; i < monde.siteIds.length; i++) {
      state.recoltes.famineDebut[i] = null;
      state.catastrophes.maladeJusqua[i] = null;
    }
    state.recoltes.famineDebut[berton] = state.presentYear - 2;
    state.recoltes.manque[berton] = 0.8;
    // Une année sans échanges ordinaires (ils ont lieu tous les cinq ans) ni guerre.
    const annee = state.startYear + 1;
    const avant = [...state.population.pop];
    const total = avant.reduce((a, b) => a + b, 0);
    migrer(state, annee, monde, travail, () => {});
    const apres = state.population.pop;
    expect(apres[berton]).toBeLessThan(avant[berton] * 0.95);
    for (const voisine of ["v-hornver", "v-pellemont"]) {
      const j = monde.siteIds.indexOf(voisine);
      expect(apres[j], voisine).toBeGreaterThan(avant[j]);
    }
    expect(apres.reduce((a, b) => a + b, 0)).toBeCloseTo(total, 3);
  });
});

describe("la population sur des siècles", () => {
  const sommes = (world: AbstractWorld, years: number) => {
    const sim = runSimulation(world, { years });
    const { population: p, sites } = sim.state;
    const K = p.nbParts;
    return { sim, p, sites, K };
  };

  it("les parts de peuples d'une ville somment à 1", () => {
    for (const years of [300, 2_000]) {
      const { p, sites, K } = sommes(AVEC_LIBRES, years);
      sites.forEach((site, i) => {
        if (!site.founded) return;
        const somme = p.parts
          .slice(i * K, i * K + K)
          .reduce((a, b) => a + b, 0);
        expect(somme, site.id).toBeCloseTo(1, 6);
      });
    }
  });

  it("une ville frontalière a plusieurs peuples après des siècles de migrations", () => {
    const { p, sites, K } = sommes(MONDE_ESSAI, 300);
    const melees = sites.filter(
      (site, i) =>
        site.founded &&
        [...p.parts.slice(i * K, i * K + K)].sort((a, b) => b - a)[1] > 0.1,
    );
    expect(melees.length).toBeGreaterThan(0);
  });

  it("aucune ville ne naît sans ville mère fondée, sauf au départ", () => {
    for (const years of [300, 2_000]) {
      const { sim } = sommes(AVEC_LIBRES, years);
      const fondations = sim.journal.filter(
        (e): e is Extract<SimEvent, { kind: "founding" }> =>
          e.kind === "founding" && e.year > sim.startYear,
      );
      expect(fondations.length).toBeGreaterThan(0);
      for (const f of fondations)
        expect(
          f.cause && "because" in f.cause ? f.cause.because.length : 0,
          f.siteId,
        ).toBeGreaterThan(0);
    }
  });

  it("au présent, toutes les villes de la carte vivent et tous les emplacements libres sont en ruine", () => {
    const { sites } = sommes(AVEC_LIBRES, 2_000);
    const libres = new Set(AVEC_LIBRES.freeSites?.map((f) => f.id));
    for (const site of sites)
      expect(site.founded, site.id).toBe(!libres.has(site.id));
  });

  it("un monde de 2 000 ans a plus de ruines qu'un monde de 300 ans, à graine égale", () => {
    let court = 0;
    let long = 0;
    for (const seed of graines) {
      const world = { ...AVEC_LIBRES, seed };
      court += runSimulation(world, { years: 300 }).journal.filter(
        (e) => e.kind === "ruin",
      ).length;
      long += runSimulation(world, { years: 2_000 }).journal.filter(
        (e) => e.kind === "ruin",
      ).length;
    }
    expect(long).toBeGreaterThan(court);
  });

  it("V4-232 : une colonie cite la refondation de sa mère, pas une fondation que le journal n'a pas", () => {
    const fondationsAvecMere = (refondee: boolean) =>
      runSimulation(AVEC_LIBRES, {
        years: 2_000,
        onYear: (s) => {
          if (refondee) s.population.refondee?.fill(true);
        },
      }).journal.flatMap((e) =>
        e.kind === "founding" && e.cause && "because" in e.cause
          ? e.cause.because
          : [],
      );
    const simples = fondationsAvecMere(false);
    expect(simples.length).toBeGreaterThan(0);
    expect(fondationsAvecMere(true)).toEqual(
      simples.map((id) => id.replace("founding:", "refounding:")),
    );
  });

  it("la pire chute séculaire de la population du monde reste sous 35 %", () => {
    for (const seed of graines) {
      const pops: number[] = [];
      runSimulation(
        { ...MONDE_ESSAI, seed },
        {
          years: 2_000,
          onYear: (s) => pops.push(s.population.pop.reduce((a, b) => a + b, 0)),
        },
      );
      let pire = 0;
      for (let y = 100; y < pops.length; y++)
        pire = Math.max(pire, 1 - pops[y] / pops[y - 100]);
      expect(pire, String(seed)).toBeLessThan(0.35);
    }
  });
});
