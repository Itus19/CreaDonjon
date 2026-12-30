import { describe, expect, it } from "vitest";
import { estUnPeuple, formeDUnPeuple, PEUPLES_SANS_VILLE_MAX } from "../../bandes";
import { grandMonde } from "../grandMondeEssai";
import { simulateHistory } from "../simulate";
import { chronicleToTimelineEntries } from "../timeline";
import { depuisInstantane, versInstantane } from "./instantane";
import { avancerDesAnnees, runSimulation } from "./pas";
import { vivreSansVille } from "./peuplesSansVille";
import { bandeEntre, pille } from "./territoires";

const monde = { ...grandMonde(), politique: "alive" as const };
const { state, journal } = runSimulation(monde, { years: 500 });
const peuples = (state.bandes ?? []).filter((b) => estUnPeuple(b.genre));

describe("les peuples sans ville (V4-277)", () => {
  it("naissent là où la terre ou la mer les nourrit, seize au plus, et aucun au réglage simple", () => {
    expect(peuples.length).toBeGreaterThan(0);
    expect(peuples.length).toBeLessThanOrEqual(PEUPLES_SANS_VILLE_MAX);
    for (const b of peuples) expect(b.liens.length).toBeGreaterThan(0);
    const simple = runSimulation({ ...monde, politique: "simple" }, { years: 200 });
    expect(simple.journal.some((e) => e.kind === "band" && estUnPeuple(e.band))).toBe(false);
  });

  it("ne prennent rien sur les routes, et n'empêchent aucune bande de les tenir", () => {
    for (const b of peuples) {
      expect(pille(b)).toBe(false);
      expect(bandeEntre({ bandes: [b] }, b.origine, b.liens[0]!, b.genre === "seafarers")).toBeNull();
    }
  });

  it("la faim qui dure en fait des pillards, l'abondance les fait grandir", () => {
    const b = peuples[0]!;
    const faim = structuredClone(state);
    const x = faim.bandes!.find((y) => y.id === b.id)!;
    x.sansContrat = 3;
    for (const i of [x.origine, ...x.liens]) {
      faim.recoltes.famineDebut[i] = faim.year;
      faim.recoltes.famineForce[i] = 1;
    }
    let fin: string | null = null;
    vivreSansVille(faim, x, 1, (f) => (fin = f), true);
    // Sans route libre à tenir, ils se dispersent.
    expect(fin === "dispersee" || pille(x)).toBe(true);
    expect(x.effectif).toBeLessThan(b.effectif);
    const abondance = structuredClone(state);
    const y = abondance.bandes!.find((z) => z.id === b.id)!;
    y.effectif = 100;
    for (const i of [y.origine, ...y.liens]) abondance.recoltes.famineDebut[i] = null;
    vivreSansVille(abondance, y, 1, () => undefined, true);
    expect(y.effectif).toBeGreaterThan(100);
    expect([formeDUnPeuple(120), formeDUnPeuple(500)]).toEqual(["bands", "lineages"]);
  });

  it("se gardent dans l'instantané, s'effacent quand on éteint le réglage, et se disent dans la frise", () => {
    expect(depuisInstantane(versInstantane(state)).bandes).toEqual(state.bandes);
    expect(avancerDesAnnees(state, { ...monde, politique: "simple" }, 1).state.bandes!.some((b) => estUnPeuple(b.genre))).toBe(false);
    const chronique = simulateHistory(monde, { years: 500 });
    const frise = chronicleToTimelineEntries(chronique, monde).filter((e) => e.id.startsWith("history:band:") && /^(Un peuple)/.test(e.title));
    expect(frise.length).toBe(journal.filter((e) => e.kind === "band" && estUnPeuple(e.band)).length);
    for (const e of frise) expect(`${e.title} ${e.summary}`).not.toMatch(/undefined|herders|hunters|seafarers/);
  }, 20_000);
});
