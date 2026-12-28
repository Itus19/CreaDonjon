import { describe, expect, it } from "vitest";
import { presentDe } from "../present";
import { grandMonde } from "../grandMondeEssai";
import { MONDE_ESSAI } from "../mondeEssai";
import { chronicleToTimelineEntries } from "../timeline";
import { simulateHistory } from "../simulate";
import { idOf, indexDuJournal, type SimEvent } from "./journal";
import { evoluerPrix, evoluerTitre } from "./monnaie";
import { avancerDesAnnees, runSimulation } from "./pas";
import { depuisInstantane, versInstantane } from "./instantane";
import { presentDeLaSimulation } from "./resume";

describe("la monnaie d'un État (V4-48)", () => {
  it("se rogne tant que le trésor est vide, jamais sous la moitié, et se refait quand l'État est à l'aise", () => {
    let titre = 1;
    for (let k = 0; k < 40; k++) titre = evoluerTitre(titre, -1);
    expect(titre).toBe(0.5);
    // Entre les deux, rien ne change : un État à peine remonté garde ses mauvaises pièces.
    expect(evoluerTitre(0.7, 0)).toBe(0.7);
    for (let k = 0; k < 40; k++) titre = evoluerTitre(titre, 2);
    expect(titre).toBe(1);
  });

  it("fait monter les prix peu à peu, jusqu'au double, et ils redescendent avec la bonne monnaie", () => {
    let prix = evoluerPrix(1, 0.5);
    expect(prix).toBeGreaterThan(1);
    expect(prix).toBeLessThan(1.5);
    for (let k = 0; k < 40; k++) prix = evoluerPrix(prix, 0.5);
    expect(prix).toBeCloseTo(2);
    for (let k = 0; k < 40; k++) prix = evoluerPrix(prix, 1);
    expect(prix).toBeCloseTo(1);
  });
});

/** Les crises de la monnaie : un défaut, une révolte de l'impôt, une créancière au pouvoir, une crise née des pièces rognées. */
const estCrise = (e: SimEvent) => e.kind === "bankruptcy" || e.kind === "tax_revolt" || (e.kind === "capital_moved" && e.byLender === true) || (e.kind === "economic_era" && e.cause?.kind === "alteration");

describe("vingt graines d'un grand monde", () => {
  it("des crises apparaissent, et chacune suit une dette ou une altération du même État", () => {
    let defauts = 0;
    let revoltes = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { journal } = runSimulation({ ...grandMonde(), seed }, { years: 150 });
      const index = indexDuJournal(journal);
      for (const e of journal) {
        if (e.kind === "debasement") expect(e.cause, idOf(e)).toBeDefined();
        if (!estCrise(e)) continue;
        if (e.kind === "bankruptcy") defauts += 1;
        if (e.kind === "tax_revolt") revoltes += 1;
        const cause = e.cause && "because" in e.cause ? e.cause : null;
        expect(["dette", "alteration"], idOf(e)).toContain(cause?.kind);
        const source = index.get(cause?.because[0] ?? "");
        expect(source?.kind, idOf(e)).toBe(cause?.kind === "dette" ? "debt" : "debasement");
        expect(source && "stateId" in source ? source.stateId : null).toBe("stateId" in e ? e.stateId : undefined);
        if (e.kind !== "economic_era") expect(source?.year).toBeLessThanOrEqual(e.year);
      }
    }
    expect(defauts).toBeGreaterThan(0);
    expect(revoltes).toBeGreaterThan(0);
  }, 60_000);

  it("sans la couche, ni dette ni crise de la monnaie", () => {
    const { journal, state } = runSimulation(MONDE_ESSAI, { years: 100, couches: ["climat", "catastrophes", "recoltes", "population", "economie", "politique", "guerres"] });
    expect(state.monnaie).toBeUndefined();
    expect(journal.some((e) => e.kind === "debt" || estCrise(e))).toBe(false);
  });
});

describe("la monnaie au présent", () => {
  const sim = runSimulation(MONDE_ESSAI, { years: 100 });
  const etat = sim.state.states.findIndex((s) => s.founded);

  it("le résumé garde les seules monnaies affaiblies, et une ville de l'État les lit", () => {
    expect(presentDeLaSimulation(sim, MONDE_ESSAI).money).toBeUndefined();
    const state = structuredClone(sim.state);
    state.monnaie!.prix[etat] = 1.623;
    state.monnaie!.altereeEn[etat] = 290;
    const present = presentDeLaSimulation({ ...sim, state }, MONDE_ESSAI);
    const id = state.states[etat].id;
    expect(present.money).toEqual([[id, 1.62, `debasement:290:${id}`]]);
    const resume = simulateHistory(MONDE_ESSAI, { years: 100 }).summary!;
    const ville = resume.towns.find((t) => t[2][t[2].length - 1]?.[1] === id)![0];
    expect(presentDe(ville, { ...resume, present })?.monnaie).toEqual({ prix: 1.62, source: `debasement:290:${id}` });
    expect(presentDe(ville, resume)?.monnaie).toBeNull();
  });

  it("un monde créé avant la monnaie continue son histoire avec de bonnes pièces", () => {
    const ancien = versInstantane(sim.state);
    delete ancien.etat.monnaie;
    const { state } = avancerDesAnnees(depuisInstantane(ancien), MONDE_ESSAI, 2);
    expect(state.monnaie?.titre).toHaveLength(state.states.length);
  });
});

describe("la frise", () => {
  it("raconte la dette, la mauvaise monnaie, la banqueroute, la révolte de l'impôt et la créancière au pouvoir", () => {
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
          { kind: "debt", year: 10, stateId, lenderSiteId: b.id },
          { kind: "debasement", year: 14, stateId },
          { kind: "bankruptcy", year: 20, stateId, lenderSiteId: null },
          { kind: "tax_revolt", year: 21, stateId, siteId: b.id },
          { kind: "capital_moved", year: 30, stateId, fromSiteId: a.id, toSiteId: b.id, byLender: true },
        ],
      },
      MONDE_ESSAI,
    );
    expect(entrees.map((e) => e.kind)).toEqual(["economy", "economy", "economy", "revolt", "custom"]);
    expect(entrees[0].summary).toContain(b.name);
    expect(entrees[3].title).toBe(`Révolte de l'impôt à ${b.name}`);
    expect(entrees[4].summary).toContain("ses marchands gouvernent");
  });
});
