import { describe, expect, it } from "vitest";
import { grandMonde } from "../grandMondeEssai";
import { MONDE_ESSAI } from "../mondeEssai";
import { COUCHES } from "./couches";
import type { WorldSimState } from "./etat";
import { depuisInstantane, versInstantane } from "./instantane";
import { idOf, indexDuJournal, type Cause, type SimEvent } from "./journal";
import { GIBIER_DECIME, INDICE_MAX, LOUPS_NOMBREUX, stepNature, travailNature, type NatureSim } from "./nature";
import { avancerDUnAn, runSimulation } from "./pas";
import { SEUIL_FAMINE } from "./recoltes";

const de = <K extends SimEvent["kind"]>(journal: readonly SimEvent[], kind: K) => journal.filter((e): e is Extract<SimEvent, { kind: K }> => e.kind === kind);
const sansCause = COUCHES.filter((c) => c !== "nature");

/** Des années ordinaires et paisibles, puis ce que `avant` y change ; rend les événements de la couche. */
function vivre(annees: number, avant: (s: WorldSimState, k: number) => void): { state: WorldSimState; ecrits: { event: SimEvent; cause?: Cause }[]; historique: NatureSim[] } {
  const sim = runSimulation(MONDE_ESSAI, { years: 10 });
  const state = structuredClone(sim.state);
  const n = state.sites.length;
  const ecrits: { event: SimEvent; cause?: Cause }[] = [];
  const historique: NatureSim[] = [];
  state.nature!.gibier.fill(1);
  state.nature!.predateurs.fill(1);
  state.nature!.perte.fill(0);
  for (let k = 0; k < annees; k++) {
    state.recoltes.indice = new Array<number>(n).fill(1);
    state.recoltes.manque = new Array<number>(n).fill(0);
    state.catastrophes.maladeJusqua.fill(null);
    state.guerres.enCours = [];
    state.climat.global = 0.5;
    state.climat.regionTemp.fill(0);
    avant(state, k);
    stepNature(state, state.year + k, sim.monde, travailNature(state), (event, cause) => ecrits.push({ event: { ...event, importance: 0 }, cause }));
    historique.push(structuredClone(state.nature!));
  }
  return { state, ecrits, historique };
}
const moyenne = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

describe("la couche nature (V4-79)", () => {
  it("sans cause, rien ne bouge vraiment et rien ne s'écrit", () => {
    const { state, ecrits } = vivre(40, () => {});
    expect(ecrits).toEqual([]);
    for (const g of [...state.nature!.gibier, ...state.nature!.predateurs]) expect(g).toBeGreaterThan(0.65);
  });

  it("une famine fait chuter le gibier, qui revient en une dizaine d'années ; les prédateurs suivent avec retard", () => {
    const { historique } = vivre(20, (s, k) => { if (k < 2) s.recoltes.manque.fill(0.5); });
    expect(moyenne(historique[1].gibier)).toBeLessThan(0.5);
    expect(moyenne(historique[1].predateurs)).toBeGreaterThan(0.85);
    expect(moyenne(historique[6].predateurs)).toBeLessThan(moyenne(historique[1].predateurs));
    expect(moyenne(historique[19].gibier)).toBeGreaterThan(0.8);
  });

  it("la guerre, l'épidémie et une ville qui se vide laissent revenir les bêtes", () => {
    const paix = moyenne(vivre(15, () => {}).state.nature!.gibier);
    const fievre = vivre(15, (s) => s.catastrophes.maladeJusqua.fill(9_999)).state.nature!;
    expect(moyenne(fievre.gibier)).toBeGreaterThan(paix + 0.1);
    expect(moyenne(fievre.predateurs)).toBeGreaterThan(paix + 0.1);
    expect(moyenne(vivre(15, (s) => s.population.pop.fill(150)).state.nature!.gibier)).toBeGreaterThan(paix + 0.1);
  });

  it("l'hiver des loups veut un gibier décimé, des loups nombreux et une année froide ; un seul par effondrement", () => {
    const faim = (s: WorldSimState, k: number) => { if (k < 2) s.recoltes.manque.fill(0.6); };
    expect(vivre(12, faim).ecrits.some((e) => e.event.kind === "wolf_winter")).toBe(false);
    const { ecrits } = vivre(12, (s, k) => { faim(s, k); s.climat.global = -0.5; });
    const loups = ecrits.filter((e) => e.event.kind === "wolf_winter");
    expect(loups.length).toBeGreaterThan(0);
    expect(new Set(loups.map((e) => (e.event as { regionId: string }).regionId)).size).toBe(loups.length);
  });

  it("dans une histoire entière, chaque hiver des loups porte sa cause : gibier bas, prédateurs hauts, et le gibier décimé qu'il suit", () => {
    const { journal } = runSimulation(grandMonde(), { years: 300 });
    const index = indexDuJournal(journal);
    const loups = de(journal, "wolf_winter");
    expect(loups.length).toBeGreaterThan(20);
    for (const e of loups) {
      const c = e.cause;
      if (c?.kind !== "loups") throw new Error(`${idOf(e)} n'a pas sa cause`);
      expect(c.gibier).toBeLessThanOrEqual(GIBIER_DECIME);
      expect(c.predateurs).toBeGreaterThanOrEqual(LOUPS_NOMBREUX);
      const source = index.get(c.because[0]);
      if (source?.kind !== "game_collapse") throw new Error(`${idOf(e)} ne suit aucun gibier décimé`);
      expect(source.year).toBeLessThanOrEqual(e.year);
    }
    for (const e of de(journal, "game_collapse")) expect(e.cause).toBeDefined();
  });

  it("une famine est suivie d'une baisse du gibier dans la même ville, et une lourde famine d'un gibier décimé au journal", () => {
    const vues: { chute: number; n: number } = { chute: 0, n: 0 };
    let avant: number[] = [];
    const { journal, monde, state } = runSimulation(grandMonde(), {
      years: 300,
      onYear: (s) => {
        const g = s.nature!.gibier;
        s.sites.forEach((site, i) => {
          if (!site.founded || s.recoltes.manque[i] <= SEUIL_FAMINE || avant[i] === undefined || avant[i] < 0.3) return;
          vues.n += 1;
          if (g[i] < avant[i]) vues.chute += 1;
        });
        avant = [...g];
      },
    });
    expect(vues.n).toBeGreaterThan(100);
    expect(vues.chute / vues.n).toBeGreaterThan(0.95);
    const decimes = de(journal, "game_collapse");
    const lourdes = de(journal, "famine").filter((f) => f.severity >= 0.6);
    expect(lourdes.length).toBeGreaterThan(20);
    for (const f of lourdes) {
      const fin = f.endYear ?? state.presentYear;
      expect(decimes.some((d) => d.regionId === f.regionId && d.year <= fin && (d.endYear ?? state.presentYear) >= f.year && d.siteIds.some((id) => f.siteIds.includes(id))), idOf(f)).toBe(true);
    }
    expect(monde.siteIds.length).toBe(state.nature!.gibier.length);
  });

  it("elle réagit sans rien rendre : le reste de l'histoire est le même avec ou sans elle", () => {
    const avec = runSimulation(MONDE_ESSAI, { years: 300 });
    const sans = runSimulation(MONDE_ESSAI, { years: 300, couches: sansCause });
    expect(avec.journal.filter((e) => e.kind !== "game_collapse" && e.kind !== "wolf_winter")).toEqual(sans.journal);
    expect(avec.state.population).toEqual(sans.state.population);
    for (const v of [...avec.state.nature!.gibier, ...avec.state.nature!.predateurs]) expect(v > 0 && v <= INDICE_MAX).toBe(true);
  });

  it("l'instantané la garde, et un instantané d'avant la reçoit à l'année suivante", () => {
    const { state } = runSimulation(MONDE_ESSAI, { years: 50 });
    const relu = depuisInstantane(versInstantane(state));
    expect(relu.nature!.gibier.length).toBe(state.sites.length);
    delete relu.nature;
    expect(avancerDUnAn(relu, MONDE_ESSAI, relu.year).state.nature!.gibier.length).toBe(state.sites.length);
  });
});
