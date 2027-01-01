import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../mondeEssai";
import type { AbstractWorld } from "../../world";
import { depuisInstantane, versInstantane } from "./instantane";
import { cranDuTrafic } from "./crans";
import { garde, misere, traficDuLien } from "./mesures";
import { indexerMonde } from "./monde";
import { avancerDesAnnees, runSimulation } from "./pas";
import { calculerCommerce, travailEconomie, volumeDuLien } from "./economie";
import type { Cause } from "./journal";
import { travailMigrations } from "./migrations";
import { REPOS_ANS, stepRoutes } from "./routes";
import type { HistoryEvent } from "../simulate";

const graine = (seed: number): AbstractWorld => ({ ...MONDE_ESSAI, seed });
const vingt = Array.from({ length: 20 }, (_, k) => runSimulation(graine(k + 1), { years: 800 }));

describe("les mesures communes (V4-214, spec §13.1)", () => {
  it("les repères de la spécification tombent dans leur cran", () => {
    expect(cranDuTrafic(volumeDuLien(200, 300, 30, 1))).toBe("peu_frequente");
    // V4-264 : 820, sous le cran « ordinaire » depuis qu'il commence à 1 000.
    expect(cranDuTrafic(volumeDuLien(3_000, 500, 40, 1))).toBe("peu_frequente");
    expect(cranDuTrafic(volumeDuLien(3_000, 2_000, 40, 1))).toBe("ordinaire");
    expect(cranDuTrafic(volumeDuLien(20_000, 15_000, 120, 1))).toBe("grand_axe");
    expect(cranDuTrafic(0)).toBe("desert");
    expect(cranDuTrafic(2_200)).toBe("frequente");
  });

  it("la misère suit la richesse et la famine, la garde l'État et son trésor", () => {
    const { state } = vingt[0];
    const s = structuredClone(state);
    s.economie.richesse[0] = 0.7;
    s.recoltes.famineDebut[0] = null;
    expect(misere(s, 0)).toBeCloseTo(0.3);
    s.recoltes.famineDebut[0] = s.year;
    expect(misere(s, 0)).toBeCloseTo(0.8);
    s.economie.richesse[0] = 0;
    expect(misere(s, 0)).toBe(1);

    s.politique.maitre[0] = 0;
    s.states[0].stabilite = 0.8;
    s.economie.tresor[0] = 3;
    expect(garde(s, 0)).toBeCloseTo(0.8);
    s.economie.tresor[0] = -1;
    expect(garde(s, 0)).toBeCloseTo(0.48);
    s.politique.maitre[0] = -1;
    expect(garde(s, 0)).toBe(0.3);
  });
});

describe("le trafic d'un lien au présent", () => {
  const { state, monde } = vingt[0];
  const parPop = monde.siteIds.map((id, i) => ({ id, i })).filter((x) => !monde.horsCarte[x.i]);

  it("croît avec la taille des deux bouts, et se lit pareil dans les deux sens", () => {
    const s = structuredClone(state);
    s.busy = new Map();
    const a = parPop[0];
    const j = monde.voisins[a.i][0];
    s.population.pop[a.i] = 200;
    s.population.pop[j] = 200;
    const petit = traficDuLien(s, monde, a.id, monde.siteIds[j])!;
    s.population.pop[a.i] = 20_000;
    s.population.pop[j] = 15_000;
    const grand = traficDuLien(s, monde, a.id, monde.siteIds[j])!;
    expect(grand.trafic).toBeGreaterThan(petit.trafic * 20);
    expect(grand.cran).not.toBe(petit.cran);
    expect(traficDuLien(s, monde, monde.siteIds[j], a.id)!.trafic).toBeCloseTo(grand.trafic);
  });

  it("tombe quand les deux maîtres se font la guerre", () => {
    const s = structuredClone(state);
    s.busy = new Map();
    const l = monde.liens.a.findIndex((a, k) => !monde.horsCarte[a] && !monde.horsCarte[monde.liens.b[k]]);
    const [i, j] = [monde.liens.a[l], monde.liens.b[l]];
    s.politique.maitre[i] = 0;
    s.politique.maitre[j] = 1;
    const paix = traficDuLien(s, monde, monde.siteIds[i], monde.siteIds[j])!;
    const cle = [s.states[0].id, s.states[1].id].sort().join("|");
    s.busy.set(cle, [[s.year - 3, s.year - 1]]);
    const guerre = traficDuLien(s, monde, monde.siteIds[i], monde.siteIds[j])!;
    expect(paix.trafic).toBeGreaterThan(50);
    expect(guerre.trafic).toBeLessThan(paix.trafic / 5);
  });

  it("deux villes sans lien n'ont pas de trafic à lire", () => {
    expect(traficDuLien(state, monde, parPop[0].id, "nulle-part")).toBeNull();
  });

  it("même monde, même date : même trafic, aussi après relecture de l'instantané", () => {
    const relu = depuisInstantane(versInstantane(state));
    const encore = runSimulation(graine(1), { years: 800 });
    for (const [k, a] of monde.liens.a.entries()) {
      const [x, y] = [monde.siteIds[a], monde.siteIds[monde.liens.b[k]]];
      expect(traficDuLien(encore.state, encore.monde, x, y)).toEqual(traficDuLien(state, monde, x, y));
      expect(traficDuLien(relu, indexerMonde(graine(1)), x, y)!.cran).toBe(traficDuLien(state, monde, x, y)!.cran);
    }
  });
});

/** Le monde d'essai, et un hameau hors carte à portée de Berton : il naît, se vide avant le présent, et son chemin s'efface deux siècles plus tard. */
const avecHameau = (seed: number): AbstractWorld => ({
  ...graine(seed),
  freeSites: [{ id: "z-hameau", name: "Vieux-Moulin", cultureId: "c-grane", biome: "cold_desert", river: false, link: { siteId: "v-berton", distanceKm: 25 } }],
});

describe("ce que le trafic laisse sur les chemins", () => {
  it("sur vingt graines, une route de la carte en est une au présent, un sentier de la carte un sentier", () => {
    for (const { state, monde } of vingt) {
      monde.liens.a.forEach((_, l) => {
        if (monde.liens.carte[l]) expect(state.routes!.genre[l]).toBe(monde.liens.route[l] ? 2 : 1);
      });
    }
  });

  it("des sentiers deviennent des routes, des chemins se perdent, chacun avec sa cause retrouvable", () => {
    let faites = 0;
    let perdues = 0;
    for (const { journal } of Array.from({ length: 20 }, (_, k) => runSimulation(avecHameau(k + 1), { years: 1_200, anneesApres: 260 }))) {
      const ids = new Set(journal.filter((e) => e.kind === "ruin").map((e) => `ruin:${e.year}:${e.siteId}`));
      for (const e of journal) {
        if (e.kind !== "road_built" && e.kind !== "road_lost") continue;
        if (e.kind === "road_built") faites += 1;
        else perdues += 1;
        expect(e.cause).toBeDefined();
        if (e.cause?.kind === "ruine") expect(ids.has(e.cause.because[0])).toBe(true);
      }
    }
    expect(faites).toBeGreaterThan(20);
    expect(perdues).toBeGreaterThan(0);
  });

  it("jamais deux changements en vingt ans, hors du rattrapage de la carte", () => {
    for (const { journal } of vingt) {
      const dernier = new Map<string, number>();
      for (const e of journal) {
        if (e.kind !== "road_built" && e.kind !== "road_lost") continue;
        const cle = e.siteIds.join("|");
        if (e.cause?.kind !== "reglement" && dernier.has(cle)) expect(e.year - dernier.get(cle)!).toBeGreaterThanOrEqual(REPOS_ANS);
        dernier.set(cle, e.year);
      }
    }
  });

  it("une guerre qui dure fait d'une route un sentier, et le dit", () => {
    const { state, monde } = vingt[0];
    const s = structuredClone(state);
    const l = Array.from(monde.liens.route).indexOf(1);
    const [i, j] = [monde.liens.a[l], monde.liens.b[l]];
    s.politique.maitre[i] = 0;
    s.politique.maitre[j] = 1;
    s.busy = new Map([[[s.states[0].id, s.states[1].id].sort().join("|"), [[s.year, s.year + 400]]]]);
    const eco = travailEconomie(s, monde);
    const mig = travailMigrations(monde, s.population.nbParts);
    const lus: Array<{ event: HistoryEvent; cause: Cause | undefined }> = [];
    for (let y = s.year; y < s.year + 400; y++) {
      calculerCommerce(s, y, monde, eco);
      stepRoutes(s, y, 7, monde, eco, mig, (event, cause) => lus.push({ event, cause }));
    }
    expect(s.routes!.genre[l]).toBe(1);
    const perdue = lus.find((x) => x.event.kind === "road_lost" && x.event.siteIds[0] === monde.siteIds[i] && x.event.siteIds[1] === monde.siteIds[j]);
    expect(perdue?.cause?.kind).toBe("guerre");
  });

  it("un instantané écrit avant les routes repart de la carte", () => {
    const { state, monde } = vingt[2];
    const vieux = versInstantane(state);
    delete vieux.etat.routes;
    const { state: apres } = avancerDesAnnees(depuisInstantane(vieux), graine(3), 1);
    expect(apres.routes!.genre).toEqual(Array.from(monde.liens.route, (x) => (x ? 2 : 1)));
  });
});
