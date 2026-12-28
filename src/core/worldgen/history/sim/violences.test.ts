import { describe, expect, it } from "vitest";
import { CLES_DE_TRACES } from "../../reponses";
import { deriveSeed } from "../../seed";
import { FORMES_DE_MARQUE, MARQUES_MAX } from "../../violence";
import { grandMonde } from "../grandMondeEssai";
import { MONDE_ESSAI } from "../mondeEssai";
import { marquesDuResume } from "../present";
import { simulateHistory } from "../simulate";
import { COUCHES } from "./couches";
import type { WorldSimState } from "./etat";
import { depuisInstantane, versInstantane } from "./instantane";
import { familleOf, idOf, type SimEvent } from "./journal";
import { avancerDesAnnees, runSimulation, type Simulation } from "./pas";
import { poser } from "./reponses";
import { chanceDeLaPurge, chanceDuMassacre, chanceDuSac, stepViolences, travailViolences } from "./violences";

type Violence = Extract<SimEvent, { kind: "violence" }>;
const violencesDe = (journal: readonly SimEvent[]) => journal.filter((e): e is Violence => e.kind === "violence");
const rang = (k: (typeof CLES_DE_TRACES)[number]) => CLES_DE_TRACES.indexOf(k);

/** Joue la seule couche des violences sur une copie de l'état, avec ce journal pour l'année. */
function vivre(sim: Simulation, evenements: SimEvent[], graine: number, avant: (s: WorldSimState) => void = () => {}): { state: WorldSimState; ecrits: SimEvent[] } {
  const state = structuredClone(sim.state);
  avant(state);
  const ecrits: SimEvent[] = [];
  stepViolences(state, state.year, graine, sim.monde, new Uint8Array(sim.monde.siteIds.length), travailViolences(sim.monde), evenements, (e, cause) => ecrits.push({ ...e, importance: 1, ...(cause ? { cause } : {}) } as SimEvent));
  return { state, ecrits };
}

describe("la couche des violences (V4-50)", () => {
  // Trois peuples mêlés de province en province : sans minorité, pas de massacre.
  const mele = grandMonde();
  mele.cultures = ["c-1", "c-2", "c-3"].map((id) => ({ id, name: `Peuple ${id}` }));
  mele.sites = mele.sites.map((s, i) => ({ ...s, cultureId: `c-${1 + (Math.floor(i / 5) % 3)}` }));
  const mondes = Array.from({ length: 6 }, (_, k) => ({ ...mele, seed: deriveSeed(mele.seed, "violences", k) }));
  const longues = mondes.map((m) => runSimulation(m, { years: 600 }));

  it("les trois formes arrivent dans de vraies histoires, et restent des drames rares", () => {
    const toutes = longues.flatMap((s) => violencesDe(s.journal));
    for (const forme of FORMES_DE_MARQUE) expect(toutes.filter((e) => e.form === forme).length, forme).toBeGreaterThan(0);
    // Un sac n'est pas la règle : la plupart des guerres n'en connaissent aucun.
    const guerres = longues.flatMap((s) => s.journal).filter((e) => e.kind === "war").length;
    expect(toutes.filter((e) => e.form === "sack").length).toBeLessThan(guerres / 2);
  });

  it("chaque violence cite sa cause, un fait du journal écrit par une autre couche", () => {
    for (const sim of longues) {
      const parId = new Map(sim.journal.map((e) => [idOf(e), e]));
      for (const e of violencesDe(sim.journal)) {
        const because = e.cause && "because" in e.cause ? e.cause.because : [];
        expect(because.length, idOf(e)).toBeGreaterThan(0);
        const cause = parId.get(because[0]!);
        expect(cause, `${idOf(e)} ← ${because[0]}`).toBeDefined();
        expect(cause!.kind).not.toBe("violence");
        if (e.form === "sack") expect(cause!.kind).toBe("war");
        expect(cause!.year).toBeLessThanOrEqual(e.year);
      }
    }
  });

  it("une guerre fait baisser la population de la ville mise à sac, et sa marque se lit encore un siècle plus tard", () => {
    let relues = 0;
    for (const world of mondes) {
      let avant: number[] = [];
      const pertes: number[] = [];
      const marques = new Map<number, Array<[string, number]>>();
      const attendues: Array<[number, string, number]> = [];
      let vues = 0;
      const sim = runSimulation(world, {
        years: 1_200,
        onYear: (state, year) => {
          state.violences!.marques.forEach((liste, i) => {
            for (const m of liste) {
              if (m[1] !== 0 || m[0] !== year) continue;
              pertes.push(1 - state.population.pop[i] / avant[i]);
              attendues.push([year + 100, state.sites[i].id, year]);
            }
          });
          for (; vues < attendues.length && attendues[vues]![0] === year; vues++) {
            const [, id, depuis] = attendues[vues]!;
            const i = state.sites.findIndex((s) => s.id === id);
            if (state.sites[i].founded) marques.set(year, [...(marques.get(year) ?? []), [id, state.violences!.marques[i].some((m) => m[0] === depuis) ? 1 : 0]]);
          }
          avant = [...state.population.pop];
        },
      });
      expect(sim.stepped).toBe(1_200);
      // La ville perd bien plus qu'une année de guerre ordinaire (3 % au plus).
      expect(pertes.reduce((a, b) => a + b, 0) / Math.max(1, pertes.length)).toBeGreaterThan(pertes.length > 0 ? 0.08 : -1);
      const lues = [...marques.values()].flat();
      if (lues.length === 0) continue;
      relues += lues.length;
      expect(lues.reduce((s, [, lue]) => s + lue, 0) / lues.length).toBeGreaterThan(0.8);
    }
    expect(relues).toBeGreaterThan(5);
  }, 30_000);

  it("la page d'une ville garde ses marques, avec l'État qui les a faites", () => {
    const sim = mondes.map((m) => simulateHistory(m, { years: 600 }));
    const marques = sim.flatMap((c) => (c.summary?.present?.scars ?? []).flatMap(([id]) => marquesDuResume(c.summary, id)));
    expect(marques.length).toBeGreaterThan(0);
    for (const m of marques) {
      expect(FORMES_DE_MARQUE).toContain(m.form);
      if (m.form === "massacre") expect(m.by).toBeNull();
    }
    expect(marques.some((m) => m.form === "sack" && m.by !== null)).toBe(true);
  }, 30_000);

  it("un sac laisse une rancune à l'État vaincu", () => {
    const e = longues.flatMap((s) => s.state.guerres.rancunes.flat()).filter((r) => r.source.startsWith("violence:"));
    expect(e.length).toBeGreaterThan(0);
  });

  it("le sac vient plus souvent d'un vainqueur belliqueux, rancunier, devant des murailles", () => {
    const calme = chanceDuSac({ force: -0.8, rancune: 0, murailles: false, etranger: false });
    const dur = chanceDuSac({ force: 0.8, rancune: 3, murailles: true, etranger: true });
    expect(dur).toBeGreaterThan(5 * calme);
    expect(dur).toBeLessThanOrEqual(0.85);
  });

  it("pas de massacre sans une minorité déjà désignée, ni de purge sous un pouvoir partagé", () => {
    expect(chanceDuMassacre({ persecution: false, accusation: false, ouverture: -1 })).toBe(0);
    expect(chanceDuMassacre({ persecution: true, accusation: true, ouverture: -0.5 })).toBeGreaterThan(chanceDuMassacre({ persecution: true, accusation: true, ouverture: 0.5 }));
    expect(chanceDeLaPurge({ pouvoirSansPartage: false, liberte: 0.4 })).toBe(0);
    expect(chanceDeLaPurge({ pouvoirSansPartage: true, liberte: 0 })).toBeGreaterThan(chanceDeLaPurge({ pouvoirSansPartage: false, liberte: -0.6 }));
  });

  it("une persécution, puis une famine : la minorité meurt et s'en va, le premier peuple reste", () => {
    const sim = longues[0]!;
    const { nbParts: K } = sim.state.population;
    const famine = (id: string) => ({ kind: "famine", year: sim.state.year, endYear: sim.state.year, regionId: "r", siteIds: [id], severity: 0.5, importance: 1 }) as SimEvent;
    const i = sim.state.sites.findIndex((s, k) => s.founded && sim.monde.voisins[k].some((v) => sim.state.sites[v].founded));
    const preparer = (persecute: boolean) => (s: WorldSimState) => {
      s.violences!.marques[i] = [];
      s.reponses!.traces[i] = [];
      for (let k = 0; k < K; k++) s.population.parts[i * K + k] = k === 0 ? 0.7 : k === 1 ? 0.3 : 0;
      if (persecute) poser(s, i, rang("persecution"), 1, s.year - 20, 0, 0);
    };
    let frappees = 0;
    for (let g = 1; g <= 60; g++) {
      expect(vivre(sim, [famine(sim.monde.siteIds[i])], g, preparer(false)).ecrits).toEqual([]);
      const { state, ecrits } = vivre(sim, [famine(sim.monde.siteIds[i])], g, preparer(true));
      if (ecrits.length === 0) continue;
      frappees++;
      const e = ecrits[0] as Violence;
      expect(e).toMatchObject({ form: "massacre", stateId: null, peopleId: sim.monde.peupleIds[1] ?? null, cause: { kind: "peur", because: [idOf(famine(e.siteId))] } });
      expect(e.deaths).toBeGreaterThan(0);
      expect(e.fled).toBeGreaterThan(0);
      expect(state.population.parts[i * K + 1]).toBeLessThan(0.2);
      expect([...state.population.parts.slice(i * K, (i + 1) * K)].reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    }
    expect(frappees).toBeGreaterThan(3);
    expect(frappees).toBeLessThan(40);
  });

  it("une ville garde au plus quatre marques, et l'instantané les rend telles quelles", () => {
    for (const s of longues) for (const l of s.state.violences!.marques) expect(l.length).toBeLessThanOrEqual(MARQUES_MAX);
    const s = longues[0]!.state;
    const relu = depuisInstantane(versInstantane(s));
    expect(relu.violences!.marques.length).toBe(s.violences!.marques.length);
    expect(versInstantane(relu)).toEqual(versInstantane(s));
  });

  it("un monde d'avant ce ticket reprend sans marque, et l'histoire continue", () => {
    const vieux = structuredClone(runSimulation(MONDE_ESSAI, { years: 100 }).state);
    delete vieux.violences;
    const { state } = avancerDesAnnees(vieux, MONDE_ESSAI, 5);
    expect(state.violences!.marques).toHaveLength(vieux.sites.length);
  });

  it("sans la couche, aucune violence n'est écrite ; un massacre compte avec la société, un sac avec la politique", () => {
    const sans = runSimulation(mondes[0]!, { years: 300, couches: COUCHES.filter((c) => c !== "violences") });
    expect(violencesDe(sans.journal)).toEqual([]);
    const base = { kind: "violence", year: 1, siteId: "s", stateId: null, peopleId: null, deaths: 1, fled: 0, toSiteId: null } as const;
    expect(familleOf({ ...base, form: "massacre" })).toBe("societe");
    expect(familleOf({ ...base, form: "sack" })).toBe("politique");
  });
});
