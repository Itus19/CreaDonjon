import { describe, expect, it } from "vitest";
import { COMMERCES_DE_L_OMBRE, ENCADRE, INTERDIT, LIBRE, STATUTS_LEGAUX, TAXE, TENU, forceDuMarcheNoir } from "../../vice";
import { initialRegime } from "../../regime";
import { deriveSeed } from "../../seed";
import { grandMonde } from "../grandMondeEssai";
import { MONDE_ESSAI } from "../mondeEssai";
import { presentDe, presentPourLaVille } from "../present";
import { simulateHistory } from "../simulate";
import { chronicleToTimelineEntries } from "../timeline";
import { depuisInstantane, versInstantane } from "./instantane";
import { idOf, indexDuJournal, type SimEvent } from "./journal";
import { avancerDesAnnees, runSimulation } from "./pas";
import { presentDeLaSimulation } from "./resume";
import { misere } from "./mesures";
import { rareteDe } from "./monde";
import { cibleDesConsommateurs, cibleDuVice, cranDuTrafic, facteurDuVice, interditQuiPrive } from "./vice";

const calme = { misere: 0, guerre: false, abondance: 0, interdit: false, garde: 0.5, soin: false };

describe("les cibles d'une ville (V4-217)", () => {
  it("la drogue prend là où elle arrive et où la vie est dure, pas l'un sans l'autre", () => {
    expect(cibleDesConsommateurs(calme)).toBeLessThan(0.02);
    expect(cibleDesConsommateurs({ ...calme, abondance: 1 })).toBeLessThan(0.02);
    expect(cibleDesConsommateurs({ ...calme, misere: 1 })).toBeLessThan(0.06);
    expect(cibleDesConsommateurs({ ...calme, misere: 1, abondance: 0.5 })).toBeGreaterThan(0.15);
    expect(cibleDesConsommateurs({ ...calme, misere: 1, abondance: 1, guerre: true })).toBe(0.4);
  });

  it("V5-64 : ce qui pousse partout vaut moins ; là où elle est rare, rien ne change", () => {
    expect(rareteDe([])).toBe(1);
    expect(rareteDe([0, 0, 0.3, 0])).toBe(1);
    expect(rareteDe([1, 1, 1, 1])).toBeCloseTo(0.1);
    expect(rareteDe([0.5, 0.3, 0.2, 0.2])).toBeCloseTo(1 / 3);
  });

  it("l'interdit et les soins la font baisser, l'interdit selon la garde", () => {
    const dure = { ...calme, misere: 0.8, abondance: 0.5 };
    const libre = cibleDesConsommateurs(dure);
    const interdite = cibleDesConsommateurs({ ...dure, interdit: true, garde: 0.8 });
    expect(interdite).toBeLessThan(cibleDesConsommateurs({ ...dure, interdit: true, garde: 0.2 }));
    expect(interdite).toBeLessThan(libre);
    expect(cibleDesConsommateurs({ ...dure, soin: true })).toBeCloseTo(libre - 0.03);
  });

  it("le vice suit la misère, le trafic et le port", () => {
    const p = { misere: 0, trafic: 0, port: false, interdits: 0, garde: 0.5 };
    expect(cibleDuVice({ ...p, trafic: 1 })).toBeGreaterThan(cibleDuVice(p));
    expect(cibleDuVice({ ...p, port: true })).toBeGreaterThan(cibleDuVice(p));
    expect(cibleDuVice({ ...p, misere: 1 })).toBeGreaterThan(cibleDuVice(p));
    expect(cibleDuVice({ ...p, interdits: 1 })).toBeLessThan(cibleDuVice(p));
    expect([0, 50, 300, 1_500, 9_000].map(cranDuTrafic)).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });

  it("un commerce encadré ou tenu par l'État laisse un marché noir plus faible qu'un interdit", () => {
    const [libre, taxe, encadre, tenu, interdit] = [LIBRE, TAXE, ENCADRE, TENU, INTERDIT].map((s) => forceDuMarcheNoir(0.2, s));
    expect(libre).toBe(0);
    expect(encadre).toBeLessThan(tenu);
    expect(tenu).toBeLessThan(taxe);
    expect(taxe).toBeLessThan(interdit);
    expect(interdit).toBe(0.2);
  });
});

describe("dans l'histoire", () => {
  const sim = runSimulation(MONDE_ESSAI, { years: 100 });
  const vit = (s: { founded: boolean; mort: number | null }) => s.founded && s.mort === null;
  const etat = sim.state.states.findIndex(vit);

  /** Le même monde, cinq ans plus tard, avec ce statut partout : ce que gagne le trésor de l'État. */
  function recette(statut: number): number {
    const instantane = structuredClone(depuisInstantane(versInstantane(sim.state)));
    for (const s of instantane.vice!.statut) if (s.length === 4) s.fill(statut);
    instantane.economie.tresor.fill(2);
    const { state } = avancerDesAnnees(instantane, MONDE_ESSAI, 5);
    return state.economie.tresor[etat];
  }

  it("un commerce tenu par l'État ou encadré rapporte au trésor, plus qu'une taxe ; un interdit coûte", () => {
    const [libre, taxe, encadre, tenu, interdit] = [LIBRE, TAXE, ENCADRE, TENU, INTERDIT].map(recette);
    expect(taxe).toBeGreaterThan(libre);
    expect(encadre).toBeGreaterThan(taxe);
    expect(tenu).toBeGreaterThan(taxe);
    expect(interdit).toBeLessThan(libre);
  });

  it("chaque État vivant a un statut par commerce, et le garde sans cause de changer", () => {
    for (const [e, s] of sim.state.states.entries()) if (vit(s)) expect(sim.state.vice!.statut[e]).toHaveLength(COMMERCES_DE_L_OMBRE.length);
  });

  it("une ville droguée perd du revenu, jamais plus de 14 %", () => {
    const state = structuredClone(sim.state);
    state.vice!.consommateurs[0] = 0.12;
    expect(facteurDuVice(state, 0)).toBe(1);
    state.vice!.consommateurs[0] = 0.4;
    expect(facteurDuVice(state, 0)).toBeCloseTo(0.86);
  });

  it("interdire ce qu'un voisin vend lui-même lui donne une raison de guerre, trente ans", () => {
    const state = structuredClone(sim.state);
    const v = state.vice!;
    v.statut[0] = [INTERDIT, 0, 0, 0];
    v.statut[1] = [TENU, 0, 0, 0];
    v.interditEn[0] = 200;
    expect(interditQuiPrive(state, 0, 1, 210)).toBe(`vice_policy:200:${state.states[0].id}`);
    expect(interditQuiPrive(state, 1, 0, 210)).toBeNull();
    expect(interditQuiPrive(state, 0, 1, 231)).toBeNull();
  });

  it("sans la couche, ni part ni politique ; un monde d'avant la reçoit en avançant", () => {
    const sans = runSimulation(MONDE_ESSAI, { years: 60, couches: ["climat", "catastrophes", "recoltes", "population", "economie", "politique", "guerres"] });
    expect(sans.state.vice).toBeUndefined();
    const ancien = versInstantane(sim.state);
    delete ancien.etat.vice;
    expect(avancerDesAnnees(depuisInstantane(ancien), MONDE_ESSAI, 6).state.vice?.consommateurs).toHaveLength(sim.monde.siteIds.length);
  });
});

describe("vingt graines d'un grand monde", () => {
  it("les villes qui consomment le plus ont une cause lisible, et rien ne change de statut sans cause", () => {
    let crises = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { journal, state, monde } = runSimulation({ ...grandMonde(), seed }, { years: 150 });
      const index = indexDuJournal(journal as SimEvent[]);
      const hautes = [...state.vice!.consommateurs.keys()].filter((i) => state.sites[i].founded).sort((a, b) => state.vice!.consommateurs[b] - state.vice!.consommateurs[a]).slice(0, 10);
      for (const i of hautes) {
        const e = state.politique.maitre[i];
        const guerre = e >= 0 && state.politique.derniereGuerre[e] !== null;
        const abondance = Math.max(monde.drogueLocale[i], monde.drogueVenue[i]);
        expect(misere(state, i) > 0.3 || guerre || abondance > 0.3, `graine ${seed}, ville ${monde.siteIds[i]}`).toBe(true);
      }
      for (const e of journal as SimEvent[]) {
        if (e.kind === "drug_crisis") {
          crises += 1;
          expect(["misere", "famine", "guerre", "trafic"]).toContain(e.cause?.kind);
        }
        if (e.kind !== "vice_policy") continue;
        const cause = e.cause && "because" in e.cause ? e.cause : null;
        expect(["dette", "crise_de_la_drogue"], idOf(e)).toContain(cause?.kind);
        expect(index.get(cause!.because[0])?.kind, idOf(e)).toBe(cause!.kind === "dette" ? "debt" : "drug_crisis");
      }
    }
    expect(crises).toBeGreaterThan(0);
  }, 90_000);
});

describe("un État né dans l'année", () => {
  it("n'a pas de recette tant que l'économie ne l'a pas compté, et son trésor reste un nombre (V4-341)", () => {
    const base = grandMonde();
    // Cette graine fait naître un État d'une bande, juste avant le tour du vice.
    const s = runSimulation({ ...base, seed: deriveSeed(base.seed, "finances", 3) }, { years: 800 });
    expect(s.state.economie.tresor.every(Number.isFinite)).toBe(true);
  });
});

describe("au présent", () => {
  const sim = runSimulation(MONDE_ESSAI, { years: 100 });

  it("le résumé garde les lois et les villes hors de l'ordinaire ; une ville les lit, et son régime en hérite", () => {
    const state = structuredClone(sim.state);
    const i = sim.monde.siteIds.findIndex((_, k) => state.sites[k].founded && state.politique.maitre[k] >= 0);
    state.vice!.consommateurs.fill(0.02);
    state.vice!.vice.fill(0.05);
    state.vice!.consommateurs[i] = 0.2;
    state.vice!.vice[i] = 0.2;
    state.vice!.statut[state.politique.maitre[i]] = [INTERDIT, TENU, ENCADRE, LIBRE];
    const present = presentDeLaSimulation({ ...sim, state }, MONDE_ESSAI);
    const id = sim.monde.siteIds[i];
    expect(present.vice!.towns).toEqual([[id, 20, 20]]);
    const resume = { ...simulateHistory(MONDE_ESSAI, { years: 100 }).summary!, present };
    const ville = presentDe(id, resume)!;
    expect(ville.vice).toEqual({ consommateurs: 0.2, poids: 0.2, statuts: [INTERDIT, TENU, ENCADRE, LIBRE] });
    const settlement = MONDE_ESSAI.sites.find((s) => s.id === id)!.settlement;
    const h = presentPourLaVille(ville);
    const avec = initialRegime({ ...settlement, history_present: h }).equilibrium;
    const sans = initialRegime({ ...settlement, history_present: { ...h, vice: undefined } }).equilibrium;
    expect(avec.crime).toBeGreaterThan(sans.crime);
    expect(avec.corruption).toBeGreaterThan(sans.corruption);
    expect(avec.prosperity).toBeLessThan(sans.prosperity);
    expect(presentDe(id, { ...resume, present: { ...present, vice: undefined } })?.vice).toBeNull();
  });

  it("la frise raconte la crise, l'édit et les soins", () => {
    const [a, b] = MONDE_ESSAI.sites;
    const stateId = MONDE_ESSAI.states[0].id;
    const chronique = simulateHistory(MONDE_ESSAI, { years: 50 });
    const entrees = chronicleToTimelineEntries(
      {
        ...chronique,
        notes: {},
        figures: [],
        lineages: { houses: [], rulers: [], events: [] },
        events: [
          { kind: "drug_crisis", year: 10, endYear: 24, stateId, siteIds: [a.id, b.id] },
          { kind: "vice_policy", year: 12, stateId, trade: 0, from: LIBRE, to: INTERDIT },
          { kind: "vice_policy", year: 22, stateId, trade: 0, from: INTERDIT, to: INTERDIT },
          { kind: "vice_policy", year: 40, stateId, trade: 2, from: LIBRE, to: TENU },
        ],
      },
      MONDE_ESSAI,
    );
    expect(entrees.map((x) => x.kind)).toEqual(["economy", "economy", "economy", "economy"]);
    expect(entrees[0].summary).toContain(`${a.name} et ${b.name}`);
    expect(entrees[1].title).toMatch(/interdit les drogues$/);
    expect(entrees[2].title).toMatch(/soigne/);
    expect(entrees[3].title).toMatch(/prend en régie les maisons closes$/);
    expect(STATUTS_LEGAUX[TENU]).toBe("state_run");
  });
});
