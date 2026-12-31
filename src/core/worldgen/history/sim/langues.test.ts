import { describe, expect, it } from "vitest";
import { azgaarToAbstractWorld, zAzgaarExport } from "../../azgaar/import";
import { petiteCarteClimat } from "../../azgaar/petiteCarte";
import type { AbstractWorld } from "../../world";
import { MONDE_ESSAI } from "../mondeEssai";
import type { HistoryEvent } from "../simulate";
import { chronicleToTimelineEntries } from "../timeline";
import { depuisInstantane, versInstantane } from "./instantane";
import { BASCULE, elan, languesDuJour, languesInitiales, PAS_DES_LANGUES, pressionDesValeurs, stepLangues, travailLangues, type LanguesSim } from "./langues";
import { avancerDesAnnees, avancerDUnAn, runSimulation, type Simulation } from "./pas";

/** V4-380 — la couche des langues : qui arrive apporte la sienne, la plus forte gagne les autres, rien d'autre n'en change. */

const carte: AbstractWorld = { ...azgaarToAbstractWorld(zAzgaarExport.parse(petiteCarteClimat())), seed: 3 };
const vivant = (w: AbstractWorld): AbstractWorld => ({ ...w, langues: "peoples" });
const sansLangues = ({ state, journal }: Simulation) => ({ state: { ...state, langues: undefined }, journal: journal.filter((e) => !e.kind.startsWith("language_")) });

/** Un monde fini dont on règle à la main les langues d'une ville, à une année où la couche passe. */
function banc() {
  const world = vivant(MONDE_ESSAI);
  const { state, monde } = runSimulation(world, { years: 100 });
  const l = (state.langues = languesInitiales(world, monde, state));
  const i = monde.siteIds.indexOf("v-berton");
  // Rien d'autre que ce que le test pose ne pèse : ni foi, ni école, ni valeurs.
  delete state.religions;
  delete state.moeurs;
  state.reponses = undefined;
  state.population.fondeeEn[i] = 0;
  const t = travailLangues(world, monde);
  const eco = { debut: monde.debutLiens, volume: new Float64Array(monde.debutLiens[monde.siteIds.length]!), ouvertureLien: new Float64Array(monde.debutLiens[monde.siteIds.length]!).fill(1) };
  const dits: Extract<HistoryEvent, { kind: "language_shift" }>[] = [];
  const pas = () => stepLangues(state, 340, monde, eco, t, (e) => void (e.kind === "language_shift" && dits.push(e)));
  return { state, monde, l, i, pas, dits };
}
const partDe = (l: LanguesSim, i: number, langue: number) => l.parle[i]!.find((x) => x[0] === langue)?.[1] ?? 0;

describe("la couche des langues", () => {
  it("ne vit qu'au réglage « nées du monde », et ne change rien d'autre à l'histoire", () => {
    for (const world of [MONDE_ESSAI, carte]) {
      const simple = runSimulation(world, { years: 400 });
      expect(simple.state.langues).toBeUndefined();
      expect(simple.journal.some((e) => e.kind.startsWith("language_"))).toBe(false);
      expect(sansLangues(runSimulation(vivant(world), { years: 400 }))).toEqual(sansLangues(simple));
    }
  });

  it("toute ville fondée a une première langue, et ses parts font un tout", () => {
    for (const world of [MONDE_ESSAI, carte]) {
      const { state } = runSimulation(vivant(world), { years: 600 });
      state.sites.forEach((s, i) => {
        if (!s.founded) return;
        const parts = state.langues!.parle[i]!;
        expect(parts.length).toBeGreaterThan(0);
        expect(parts.reduce((n, x) => n + x[1], 0)).toBeCloseTo(1, 6);
        for (let k = 1; k < parts.length; k++) expect(parts[k]![1]).toBeLessThanOrEqual(parts[k - 1]![1]);
      });
    }
  });

  it("qui arrive apporte la langue que son peuple parle le plus dans le monde", () => {
    const { state, l, i, monde, pas } = banc();
    const [granois, vriens] = [monde.peupleIds.indexOf("c-grane"), monde.peupleIds.indexOf("c-vrie")];
    l.parle[i] = [[granois, 1]];
    l.peuples[i] = [[granois, 1]];
    const p = state.population;
    p.parts[i * p.nbParts + granois] = 0.8;
    p.parts[i * p.nbParts + vriens] = 0.2;
    pas();
    // Un cinquième de la ville est venu avec sa langue, moins ce que la bascule en a déjà pris.
    expect(partDe(l, i, vriens)).toBeCloseTo(0.2 * (1 - BASCULE), 6);
    // Rien de neuf au pas suivant : personne n'est arrivé, la minorité recule.
    pas();
    expect(partDe(l, i, vriens)).toBeCloseTo(0.2 * (1 - BASCULE) ** 2, 6);
  });

  it("la langue de cour finit par l'emporter sur celle de la majorité, et le journal dit pourquoi", () => {
    const { state, l, i, monde, pas, dits } = banc();
    const [granois, vriens] = [monde.peupleIds.indexOf("c-grane"), monde.peupleIds.indexOf("c-vrie")];
    // La cour de Berton (Grania) parle granois ; la ville, vrien à 60 %.
    l.parle[i] = [[vriens, 0.6], [granois, 0.4]];
    l.peuples[i] = [[granois, state.population.parts[i * state.population.nbParts + granois]!], [vriens, state.population.parts[i * state.population.nbParts + vriens]!]].filter((x) => x[1]! > 0) as [number, number][];
    for (let k = 0; k < 6; k++) pas();
    expect(l.parle[i]![0]![0]).toBe(granois);
    expect(dits.filter((e) => e.siteId === "v-berton")).toEqual([expect.objectContaining({ from: { key: "c-vrie", name: "Vriens" }, to: { key: "c-grane", name: "Granois" }, reason: "court" })]);
  });

  it("une ville refondée depuis le dernier pas parle comme ses nouveaux habitants, pas comme la ruine", () => {
    const { state, l, i, monde } = banc();
    const [granois, vriens] = [monde.peupleIds.indexOf("c-grane"), monde.peupleIds.indexOf("c-vrie")];
    l.parle[i] = [[vriens, 1]];
    state.population.parts[i * state.population.nbParts + granois] = 1;
    state.population.parts[i * state.population.nbParts + vriens] = 0;
    expect(languesDuJour(state, monde, l).parle[i]).toEqual([[vriens, 1]]);
    state.population.fondeeEn[i] = state.year - 1;
    expect(languesDuJour(state, monde, l).parle[i]).toEqual([[granois, 1]]);
  });

  it("les valeurs freinent ou pressent la bascule, de moitié au double", () => {
    const v = { openness: 0, ancestors: 0, concord: 0, rejet: 0 };
    expect(pressionDesValeurs(v, true)).toBe(1);
    expect(pressionDesValeurs({ ...v, openness: 1 }, false)).toBeGreaterThan(1);
    expect(pressionDesValeurs({ ...v, ancestors: 1, concord: 1 }, false)).toBeLessThan(1);
    expect(pressionDesValeurs({ openness: 1, ancestors: -1, concord: -1, rejet: 1 }, true)).toBe(2);
    expect(pressionDesValeurs({ openness: -1, ancestors: 1, concord: 1, rejet: 0 }, true)).toBe(0.5);
    // Qui rejette les langues d'ailleurs ne presse que vers la sienne.
    expect(pressionDesValeurs({ ...v, rejet: 1 }, false)).toBe(1);
    expect(pressionDesValeurs({ ...v, rejet: 1 }, true)).toBeGreaterThan(1);
  });

  it("une langue avance, tient, recule ou se tait", () => {
    const { state, l, i, monde } = banc();
    const [granois, vriens] = [monde.peupleIds.indexOf("c-grane"), monde.peupleIds.indexOf("c-vrie")];
    state.sites.forEach((s, j) => (s.founded = j === i));
    l.parle[i] = [[granois, 1]];
    l.locuteurs[granois] = 50;
    l.locuteurs[vriens] = 50;
    expect([elan(state, l)[granois], elan(state, l)[vriens]]).toEqual(["rising", "silent"]);
    l.parle[i] = [[granois, 0.6], [vriens, 0.4]];
    expect([elan(state, l)[granois], elan(state, l)[vriens]]).toEqual(["rising", "falling"]);
  });

  it("après le présent, dix fois un an valent dix ans ; l'instantané la garde", () => {
    const world = vivant(carte);
    const sim = runSimulation(world, { years: 200, instantane: true });
    const depart = depuisInstantane(versInstantane(sim.instantane!));
    expect(depart.langues!.liste).toEqual(sim.instantane!.langues!.liste);
    let un = depart;
    for (let k = 0; k < PAS_DES_LANGUES + 5; k++) un = avancerDUnAn(un, world, un.year).state;
    expect(un.langues).toEqual(avancerDesAnnees(depart, world, PAS_DES_LANGUES + 5).state.langues);
  });

  it("allumé en cours de partie, chaque peuple part de sa langue ; éteint, rien n'en reste", () => {
    const { instantane } = runSimulation(MONDE_ESSAI, { years: 100, instantane: true });
    const allume = avancerDesAnnees(instantane!, vivant(MONDE_ESSAI), 1).state;
    const i = allume.sites.findIndex((s) => s.id === "v-ostral");
    expect(allume.langues!.liste[allume.langues!.parle[i]![0]![0]]!.key).toBe("c-vrie");
    expect(avancerDesAnnees(allume, MONDE_ESSAI, 1).state.langues).toBeUndefined();
  });

  it("la frise dit la langue perdue, la nouvelle et la raison", () => {
    const e = { kind: "language_shift", year: 200, siteId: "v-berton", from: { key: "c-vrie", name: "Vriens" }, to: { key: "c-grane", name: "Granois" }, reason: "court", importance: 0.2 } as const;
    const [ligne] = chronicleToTimelineEntries({ startYear: 0, presentYear: 354, events: [e] } as never, MONDE_ESSAI);
    expect(ligne!.title).toBe("On change de langue à Berton");
    expect(ligne!.summary).toContain("la langue du peuple de Vriens");
    expect(ligne!.summary).toContain("C'est la langue de qui gouverne.");
  });
});
