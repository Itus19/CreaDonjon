import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../mondeEssai";
import type { AbstractWorld } from "../../world";
import { runSimulation } from "./pas";
import { religionPremiere, stepReligions, travailReligions, type ReligionsSim } from "./religions";
import type { WorldSimState } from "./etat";
import type { HistoryEvent } from "../simulate";

/** Le monde d'essai avec deux religions : Grania (et Gué-Salé) suit l'Ordre, Vriia les Esprits. */
const MONDE: AbstractWorld = {
  ...MONDE_ESSAI,
  religions: [
    { id: "r-ordre", name: "Ordre du Soleil", kind: "organized", cultureId: "c-grane", centerSiteId: "v-hornver" },
    { id: "r-esprits", name: "Esprits des Vries", kind: "folk", cultureId: "c-vrie", centerSiteId: "v-ostral" },
  ],
  sites: MONDE_ESSAI.sites.map((s) => ({ ...s, religionId: s.stateId === "s-vriia" ? "r-esprits" : "r-ordre" })),
};

const sommeDe = (r: ReligionsSim, i: number) => r.parts.slice(i * r.capacite, (i + 1) * r.capacite).reduce((a, b) => a + b, 0);

describe("la couche des religions (V3.2-199)", () => {
  it("les parts d'une ville somment à 1, et au présent la religion première de chaque ville est celle de la carte", () => {
    const sim = runSimulation(MONDE, { years: 300 });
    const r = sim.state.religions!;
    sim.monde.siteIds.forEach((id, i) => {
      if (!sim.state.sites[i].founded) return;
      expect(sommeDe(r, i)).toBeCloseTo(1, 6);
      const carte = MONDE.sites.find((s) => s.id === id)?.religionId;
      if (carte) expect(r.ids[religionPremiere(r, i)]).toBe(carte);
    });
  });

  it("sans religions sur la carte, la couche ne fait rien", () => {
    expect(runSimulation(MONDE_ESSAI, { years: 50 }).state.religions).toBeUndefined();
  });

  it("une ville conquise glisse vers la religion de son nouveau maître", () => {
    const sim = runSimulation(MONDE, { years: 50 });
    const state: WorldSimState = structuredClone(sim.state);
    const r = state.religions!;
    const pellemont = sim.monde.siteIds.indexOf("v-pellemont");
    const grania = state.states.findIndex((s) => s.id === "s-grania");
    const ordre = r.ids.indexOf("r-ordre");
    state.politique.maitre[pellemont] = grania;
    const t = travailReligions(MONDE, sim.monde, state);
    const avant = r.parts[pellemont * r.capacite + ordre];
    for (let y = state.year; y < state.year + 20; y++) stepReligions(state, y, 1, sim.monde, t, () => {});
    expect(r.parts[pellemont * r.capacite + ordre]).toBeGreaterThan(avant + 0.03);
    expect(sommeDe(r, pellemont)).toBeCloseTo(1, 6);
  });

  it("une guerre longue entre deux États de même foi peut la diviser : la branche prend les villes d'un camp", () => {
    const sim = runSimulation(MONDE, { years: 50 });
    const state: WorldSimState = structuredClone(sim.state);
    const r = state.religions!;
    const vriia = state.states.findIndex((s) => s.id === "s-vriia");
    // Vriia passe à l'Ordre, puis se bat contre Grania depuis dix ans.
    const ordre = r.ids.indexOf("r-ordre");
    sim.monde.siteIds.forEach((_, i) => {
      if (state.politique.maitre[i] !== vriia) return;
      r.parts.fill(0, i * r.capacite, (i + 1) * r.capacite);
      r.parts[i * r.capacite + ordre] = 1;
    });
    state.busy.set("s-grania|s-vriia", [[state.year - 10, state.year + 10]]);
    const t = travailReligions(MONDE, sim.monde, state);
    t.schismeGuerre = 1;
    const events: HistoryEvent[] = [];
    stepReligions(state, state.year, 7, sim.monde, t, (e) => events.push(e));
    const schisme = events.find((e) => e.kind === "schism");
    expect(schisme).toMatchObject({ parentId: "r-ordre" });
    expect(schisme?.kind === "schism" && schisme.name).toMatch(/^Rite de /);
    const branche = r.ids.length - 1;
    const camp = schisme?.kind === "schism" ? state.states.findIndex((s) => s.id === schisme.stateId) : -1;
    sim.monde.siteIds.forEach((_, i) => {
      if (state.politique.maitre[i] === camp && state.sites[i].founded) expect(religionPremiere(r, i)).toBe(branche);
    });
  });
});
