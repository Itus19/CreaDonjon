import { describe, expect, it } from "vitest";
import { lieuDe, reposDe } from "../../milieu";
import { secretDeLaTerre } from "../../../rules/sceneLife";
import type { SceneState } from "../../../rules/scene";
import type { AbstractWorld, WorldSite } from "../../world";
import { MONDE_ESSAI } from "../mondeEssai";
import { chaineDesCauses, idOf, indexDuJournal } from "./journal";
import { COUCHES } from "./couches";
import type { WorldSimState } from "./etat";
import { depuisInstantane, versInstantane } from "./instantane";
import { indexerMonde } from "./monde";
import { avancerDUnAn, runSimulation } from "./pas";
import { planDesTerres, terresInitiales, valeurDuSite, poserLesTerres, USURE_MAX } from "./terres";
import { debutDeLaConvergence } from "./population";
import { chanceDeGuerre } from "./guerres";

/** Trente villes en grille : la bonne terre et les tailles de la carte n'ont aucun lien. Les villes paires sont au cœur des routes. */
function trenteVilles(seed: number): AbstractWorld {
  const sites: WorldSite[] = Array.from({ length: 30 }, (_, k) => {
    const grasse = Math.floor(k / 2) % 2 === 0;
    return {
      id: `v-${String(k).padStart(2, "0")}`,
      name: `Ville ${k}`,
      stateId: k < 15 ? "s-a" : "s-b",
      cultureId: null,
      notable: false,
      settlement: {
        __v: 1,
        seed: k,
        population: 500 + ((k * 7_919 + seed * 104_729) % 9_000),
        zone: "bourg",
        wealth: "modeste",
        biome: grasse ? "grassland" : "tundra",
        climate: grasse ? { mean_temp_c: 12, precipitation: 60, elevation_m: 100 } : { mean_temp_c: -1, precipitation: 30, elevation_m: 1_500 },
        resources: [],
        peoples: [],
        trades: [],
      },
    };
  });
  const links = sites.slice(1).map((s, k) => ({ a: sites[k].id, b: s.id, distanceKm: 40, kind: "road" as const }));
  // Les villes paires ont deux routes de plus.
  for (let k = 0; k + 4 < 30; k += 2) links.push({ a: sites[k].id, b: sites[k + 4].id, distanceKm: 30, kind: "road" });
  return {
    __v: 1,
    seed,
    presentYear: 2_000,
    cultures: [],
    states: [
      { id: "s-a", name: "A", cultureId: null, capitalSiteId: "v-00" },
      { id: "s-b", name: "B", cultureId: null, capitalSiteId: "v-15" },
    ],
    sites,
    links,
    anchors: [],
  };
}

/** Ce que la ville avait de plus haut dans le siècle qui précède : une terre s'épuise avant de céder. */
const avantDeCeder = (pops: readonly number[][], k: number, i: number) => Math.max(...pops.slice(Math.max(0, k - 100), k).map((p) => p[i]));

const moyenne = (v: readonly number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);

describe("la terre explique le passé (V4-40)", () => {
  it("sur vingt graines, les villes des terres fertiles et bien reliées sont plus grandes et plus riches à 1 000 ans", () => {
    const tailles: [number[], number[]] = [[], []];
    const richesses: [number[], number[]] = [[], []];
    for (let seed = 1; seed <= 20; seed++) {
      const world = trenteVilles(seed);
      const monde = indexerMonde(world);
      runSimulation(world, {
        years: 2_000,
        onYear: (s, y) => {
          if (y !== s.startYear + 999) return;
          for (let i = 0; i < 30; i++) {
            if (!s.sites[i].founded) continue;
            const bonne = monde.fertilite[i] > 0.8 && monde.acces[i] > 0.5;
            if (!bonne && monde.fertilite[i] > 0.8) continue;
            tailles[bonne ? 0 : 1].push(s.population.pop[i]);
            richesses[bonne ? 0 : 1].push(s.economie.richesse[i]);
          }
        },
      });
    }
    expect(tailles[0].length).toBeGreaterThan(100);
    expect(moyenne(tailles[0])).toBeGreaterThan(1.5 * moyenne(tailles[1]));
    expect(moyenne(richesses[0])).toBeGreaterThan(1.1 * moyenne(richesses[1]));
    // Quarante mille années simulées : près de quatre secondes seul, davantage quand toute la suite tourne à côté.
  }, 20_000);

  it("le monde a autant de bouches à nourrir hier qu'aujourd'hui, et la carte reprend la main avant la convergence", () => {
    const world = trenteVilles(3);
    const monde = indexerMonde(world);
    const fin = debutDeLaConvergence(world.presentYear, 2_000);
    const plan = planDesTerres(world, monde, 2_000, fin);
    const somme = (v: Float64Array) => v.reduce((a, b) => a + b, 0);
    expect(somme(plan.passe) / somme(monde.capaciteCarte)).toBeCloseTo(1, 6);
    const meilleure = Array.from({ length: 30 }, (_, i) => i).sort((a, b) => valeurDuSite(monde, b) - valeurDuSite(monde, a))[0];
    expect(plan.passe[meilleure]).toBeGreaterThan(somme(plan.passe) / 30);
    const state = { terres: terresInitiales(monde) } as unknown as WorldSimState;
    poserLesTerres(state, monde, { plan }, fin);
    expect(Array.from(monde.capacite)).toEqual(Array.from(monde.capaciteCarte));
  });
});

describe("la terre s'abîme (V4-40)", () => {
  const passages = [1, 2, 3, 4, 5].map((seed) => {
    const pops: number[][] = [];
    const sim = runSimulation(trenteVilles(seed), { years: 2_000, onYear: (s) => pops.push([...s.population.pop]) });
    return { sim, pops };
  });

  it("une ville dont la terre cède décline, et le journal dit pourquoi", () => {
    const rapports: number[] = [];
    // Ce que deviennent les autres villes pendant les mêmes années.
    const temoins: number[] = [];
    let famines = 0;
    for (const { sim, pops } of passages) {
      const index = indexDuJournal(sim.journal);
      for (const e of sim.journal) {
        if (e.kind === "famine" && e.cause?.kind === "terre") {
          famines += 1;
          for (const m of chaineDesCauses(index, idOf(e))) expect(index.has(m.id)).toBe(true);
        }
        // Avant que la carte ne reprenne la main.
        if (e.kind !== "land_ruined" || e.year - sim.startYear > 940) continue;
        expect(e.cause?.kind).toBe("usure");
        const i = sim.monde.siteIds.indexOf(e.siteId);
        const k = e.year - sim.startYear;
        rapports.push(pops[k + 60][i] / avantDeCeder(pops, k, i));
        temoins.push(moyenne(pops[k + 60].map((_, j) => (pops[k - 1][j] > 0 ? pops[k + 60][j] / avantDeCeder(pops, k, j) : 1))));
      }
    }
    expect(rapports.length).toBeGreaterThan(5);
    expect(famines).toBeGreaterThan(5);
    expect(moyenne(rapports)).toBeLessThan(0.9 * moyenne(temoins));
  });

  it("une terre au repos se remet, une forêt plus lentement qu'un champ", () => {
    const world = trenteVilles(1);
    const { state } = passages[0].sim;
    const repos = structuredClone(state);
    repos.terres!.usure.fill(0.9 * USURE_MAX);
    repos.terres!.cedee.fill(state.presentYear - 50);
    // Un dixième des bouches que la terre nourrit : presque tout est en jachère.
    repos.population.pop.forEach((_, i, pop) => (pop[i] = 0.1 * passages[0].sim.monde.capaciteCarte[i]));
    let apres = { state: repos };
    for (let k = 0; k < 5; k++) apres = avancerDUnAn(apres.state, world, state.presentYear + k);
    expect(Math.max(...apres.state.terres!.usure)).toBeLessThan(0.9 * USURE_MAX);
    const foret = reposDe(lieuDe({ biome: "temperate_deciduous_forest" }));
    expect(foret).toBeGreaterThan(0);
    expect(foret).toBeLessThan(reposDe(lieuDe({ biome: "grassland" })));
  });

  it("l'instantané garde les terres sans perte, et un instantané d'avant part de terres intactes", () => {
    const { state } = passages[0].sim;
    expect(depuisInstantane(versInstantane(state)).terres?.usure).toEqual(state.terres?.usure);
    const ancien = depuisInstantane(versInstantane(state));
    delete ancien.terres;
    expect(avancerDUnAn(ancien, trenteVilles(1), state.presentYear).state.terres).toBeDefined();
  });

  it("sans la couche, la carte seule dit ce que chaque ville nourrit, comme avant", () => {
    const sans = runSimulation(MONDE_ESSAI, { years: 100, couches: COUCHES.filter((c) => c !== "terres") });
    expect(sans.state.terres).toBeUndefined();
    expect(Array.from(sans.monde.capacite)).toEqual(Array.from(sans.monde.capaciteCarte));
  });
});

describe("la terre et les gens (V4-40)", () => {
  it("une ressource que l'on n'a pas chez soi rend la guerre plus probable, et peut en être la cause", () => {
    const termes = { forceA: 1, forceB: 1, rancune: 0, disette: false, relation: 0, expansionnisme: 1 };
    const envie = chanceDeGuerre({ ...termes, ressource: true });
    expect(envie.chance).toBeGreaterThan(chanceDeGuerre(termes).chance);
    expect(envie.cause).toBe("ressource");
  });

  it("le récit reçoit la terre à bout de la ville où l'on est, et elle seule", () => {
    const scene = { locationId: "ville", life: { locationId: "ville", settlement: { history_present: { land: { nature: "salt", since: 812 } } } } } as unknown as SceneState;
    expect(secretDeLaTerre(scene)[0].text).toMatch(/croûte blanche.*812/);
    expect(secretDeLaTerre({ ...scene, locationId: "foret" } as SceneState)).toEqual([]);
    expect(secretDeLaTerre(null)).toEqual([]);
  });
});
