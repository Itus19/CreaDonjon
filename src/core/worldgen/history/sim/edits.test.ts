import { describe, expect, it } from "vitest";
import { POLITIQUES } from "../../../economie/politiques";
import { grandMonde } from "../grandMondeEssai";
import { presentDe } from "../present";
import { MONDE_ESSAI } from "../mondeEssai";
import { simulateHistory } from "../simulate";
import { chronicleToTimelineEntries } from "../timeline";
import { choisirLaPolitique, EDITS_MAX, nomDeLaPoigne } from "./edits";
import { poigneDe } from "../../regimeAxes";
import { depuisInstantane, versInstantane } from "./instantane";
import { idOf, indexDuJournal } from "./journal";
import { avancerDesAnnees, runSimulation } from "./pas";
import { presentDeLaSimulation } from "./resume";

describe("choisir une politique (V4-87)", () => {
  it("suit la crise et la poigne de l'État, jamais un dé", () => {
    expect(choisirLaPolitique("famine", 0.9, 0)).toBe("price_cap");
    expect(choisirLaPolitique("famine", 0.5, 0.5)).toBe("ban");
    expect(choisirLaPolitique("famine", 0.5, -0.5)).toBeNull();
    expect(choisirLaPolitique("famine", 0.1, 1)).toBeNull();
    expect(choisirLaPolitique("guerre", 0.6, 0)).toBe("requisition");
    expect(choisirLaPolitique("guerre", 0.1, 0)).toBeNull();
    // Le trésor vide, une guerre se finance comme une dette.
    expect(choisirLaPolitique("guerre", 0.6, 0, true)).toBe("monopoly");
    expect(choisirLaPolitique("guerre", 0.1, 0, true)).toBe("licensed");
    expect(["state_run", "monopoly", "tax", "licensed"]).toEqual([0.9, 0.6, 0.5, 0.1].map((p) => choisirLaPolitique("dette", p, 0)));
  });

  it("lit la poigne dans le goût de l'autorité et dans la stabilité", () => {
    expect(nomDeLaPoigne(poigneDe(-0.6, 0.6))).toBe("firm");
    expect(nomDeLaPoigne(poigneDe(0, 0.6))).toBe("measured");
    expect(nomDeLaPoigne(poigneDe(0.6, 0.6))).toBe("loose");
    expect(poigneDe(-0.3, 1)).toBeGreaterThan(poigneDe(-0.3, 0.1));
  });
});

describe("vingt graines d'un grand monde", () => {
  const sims = Array.from({ length: 20 }, (_, k) => runSimulation({ ...grandMonde(), seed: k + 1 }, { years: 150 }));

  it("chaque édit a une crise au journal pour cause, et un régime qui l'explique", () => {
    const vues = new Set<string>();
    let levees = 0;
    for (const { journal } of sims) {
      const index = indexDuJournal(journal);
      for (const e of journal) {
        if (e.kind !== "edict") continue;
        const cause = e.cause && "because" in e.cause ? e.cause : null;
        const source = index.get(cause?.because[0] ?? "");
        if (e.outcome === "lifted") {
          levees += 1;
          expect(cause?.kind, idOf(e)).toBe("edit");
          expect(source?.kind, idOf(e)).toBe("edict");
          expect(e.year - source!.year, idOf(e)).toBeGreaterThan(0);
          continue;
        }
        vues.add(e.policy);
        expect(["famine", "guerre", "dette"], idOf(e)).toContain(cause?.kind);
        expect(source?.kind, idOf(e)).toBe({ famine: "famine", guerre: "war", dette: "debt" }[cause!.kind as "famine" | "guerre" | "dette"]);
        expect(source!.year, idOf(e)).toBeLessThanOrEqual(e.year);
        const poigne = { firm: 0.65, measured: 0.5, loose: 0.1 }[e.grip!];
        const attendues = [poigne, e.grip === "firm" ? 1 : poigne].flatMap((p) => [0, 1].flatMap((piete) => [false, true].map((vide) => choisirLaPolitique(cause!.kind as "famine" | "guerre" | "dette", p, piete, vide))));
        expect(attendues, `${idOf(e)} ${e.grip}`).toContain(e.policy);
      }
    }
    // Les sept politiques existent toutes dans ces histoires.
    expect(levees).toBeGreaterThan(0);
    expect([...vues].sort()).toEqual([...POLITIQUES].sort());
  });

  it("un État garde trois édits au plus, un par famille de denrées", () => {
    expect(sims.some(({ state }) => state.edits!.enVigueur.some((siens) => siens.length > 1))).toBe(true);
    for (const { state } of sims) {
      for (const siens of state.edits!.enVigueur) {
        expect(siens.length).toBeLessThanOrEqual(EDITS_MAX);
        expect(new Set(siens.map((x) => x.famille)).size).toBe(siens.length);
      }
    }
  });

  it("un monopole augmente la recette de l'État", () => {
    const sim = sims[0]!;
    const e = sim.state.states.findIndex((s) => s.founded && s.mort === null);
    const tresor = (avec: boolean) => {
      const { state } = avancerDesAnnees(
        (() => {
          const s = structuredClone(sim.state);
          s.economie.tresor[e] = 0.2;
          s.edits!.dernier = s.edits!.dernier.map(() => s.year);
          s.edits!.enVigueur = s.edits!.enVigueur.map((_, k) => (avec && k === e ? [{ politique: "monopoly", famille: "salt", depuis: s.year, cause: "dette", calme: 0 }] : []));
          return s;
        })(),
        { ...grandMonde(), seed: 1 },
        1,
      );
      return state.economie.tresor[e];
    };
    expect(tresor(true)).toBeGreaterThan(tresor(false));
  });
});

describe("les édits au présent", () => {
  const sim = runSimulation(MONDE_ESSAI, { years: 100 });

  it("le résumé les garde, et une ville de l'État les lit", () => {
    const state = structuredClone(sim.state);
    const e = state.states.findIndex((s) => s.founded && s.mort === null);
    const id = state.states[e]!.id;
    state.edits!.enVigueur = state.edits!.enVigueur.map((_, k) => (k === e ? [{ politique: "tax", famille: "drink", depuis: 290, cause: "dette", calme: 0 }] : []));
    const present = presentDeLaSimulation({ ...sim, state }, MONDE_ESSAI);
    const resume = simulateHistory(MONDE_ESSAI, { years: 100 }).summary!;
    const ville = resume.towns.find((t) => t[2][t[2].length - 1]?.[1] === id)![0];
    expect(presentDe(ville, { ...resume, present })?.politiques).toEqual([{ policy: "tax", family: "drink", since: 290 }]);
  });

  it("un monde créé avant les édits continue son histoire", () => {
    const ancien = versInstantane(sim.state);
    delete ancien.etat.edits;
    const { state } = avancerDesAnnees(depuisInstantane(ancien), MONDE_ESSAI, 2);
    expect(state.edits?.enVigueur).toHaveLength(state.states.length);
  });

  it("la frise dit l'édit et pourquoi", () => {
    const chronique = simulateHistory(MONDE_ESSAI, { years: 50 });
    const [entree] = chronicleToTimelineEntries(
      { ...chronique, notes: {}, figures: [], lineages: { houses: [], rulers: [], events: [] }, events: [{ kind: "edict", year: 10, stateId: MONDE_ESSAI.states[0]!.id, policy: "monopoly", family: "salt", outcome: "issued", grip: "firm" }] },
      MONDE_ESSAI,
    );
    expect(entree!.title).toContain("Monopole du sel : édit");
    expect(entree!.summary).toContain("Le trésor doit de l'argent");
  });
});
