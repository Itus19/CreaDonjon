import { describe, expect, it } from "vitest";
import { zHistorySummary } from "../../schemas/blocks/historySummary";
import { azgaarFileToWorldExport } from "../azgaar/toWorldExport";
import { petiteCarte, petiteCarteDessinable } from "../azgaar/petiteCarte";
import { zAbstractWorld, type AbstractWorld } from "../world";
import { grandMonde } from "./grandMondeEssai";
import { histoireDuMonde } from "./histoireDuMonde";
import { aLaFin, avancerDUnAn, runSimulation } from "./sim/pas";
import { depuisInstantane } from "./sim/instantane";
import { ecartsDuPresent } from "./sim/coherence/present";
import { simulateHistory } from "./simulate";

/** V4-266 (specs/histoire-du-monde.md §34, ADR 0214) — le présent libre. */
const carte = grandMonde();
const libre: AbstractWorld = { ...carte, presentLibre: true };
const chronique = simulateHistory(libre, { years: 600, instantane: true });
const monde = chronique.world!;
const sim = runSimulation(libre, { years: 600 });

describe("l'histoire au présent libre", () => {
  it("n'a aucun événement de règlement ni guerre dictée par la carte, et chaque fait récent a sa cause", () => {
    expect(sim.journal.filter((e) => e.cause?.kind === "reglement" && !e.kind.startsWith("road"))).toEqual([]);
    expect(sim.journal.some((e) => e.kind === "war" && e.imposed)).toBe(false);
    expect(ecartsDuPresent({ world: libre, sim }).filter((c) => c === "present_sans_reglement" || c === "present_sans_cause")).toEqual([]);
  });

  it("est déterministe, et le drapeau absent ne change rien à l'histoire d'avant", () => {
    expect(simulateHistory(libre, { years: 600, instantane: true })).toEqual(chronique);
    const avant = simulateHistory(carte, { years: 600 });
    expect(avant.world).toBeUndefined();
    expect(avant.events).not.toEqual(chronique.events);
  });
});

describe("mondeDuPresent", () => {
  it("rend un monde valide, aux États et aux villes que la simulation a laissés", () => {
    expect(zAbstractWorld.safeParse(monde).error?.issues ?? []).toEqual([]);
    const vivants = sim.state.states.filter((s, e) => s.founded && sim.state.politique.maitre.some((m, i) => m === e && sim.state.sites[i]!.founded));
    expect(monde.states.map((s) => s.id)).toEqual(vivants.map((s) => s.id));
    monde.sites.forEach((s) => {
      const i = sim.monde.siteIds.indexOf(s.id);
      expect(s.settlement.population > 0).toBe(sim.state.sites[i]!.founded);
      expect(s.stateId).toBe(sim.state.sites[i]!.founded ? (sim.state.states[sim.state.politique.maitre[i]!]?.id ?? null) : null);
    });
    expect(monde.anchors).toEqual([]);
  });

  it("fait des emplacements habités des villes, reliées, et garde les autres libres", () => {
    const deLaCarte = new Set(carte.sites.map((s) => s.id));
    const nees = monde.sites.filter((s) => !deLaCarte.has(s.id));
    const restants = new Set((monde.freeSites ?? []).map((f) => f.id));
    for (const f of carte.freeSites ?? []) expect(restants.has(f.id)).toBe(!nees.some((s) => s.id === f.id));
    for (const s of nees) expect(monde.links.some((l) => l.a === s.id)).toBe(true);
  });

  it("donne une page aux capitales et à autant de grandes villes que la carte, jamais à une ruine", () => {
    const capitales = new Set(monde.states.map((s) => s.capitalSiteId));
    for (const s of monde.sites) {
      if (capitales.has(s.id)) expect(s).toMatchObject({ notable: true, settlement: { zone: "capitale" } });
      if (s.settlement.population === 0) expect(s.notable).toBe(false);
    }
  });

  it("raconte le même présent partout : royaumes disparus, résumé, fondations", () => {
    const vivants = new Set(monde.states.map((s) => s.id));
    expect(chronique.pastStates.some((s) => vivants.has(s.id))).toBe(false);
    expect(zHistorySummary.safeParse(chronique.summary).success).toBe(true);
    const maitres = new Map(chronique.summary!.towns.map((t) => [t[0], t[2]]));
    for (const e of chronique.events) {
      if (e.kind !== "founding") continue;
      expect(e.stateId).toBe([...(maitres.get(e.siteId) ?? [])].filter(([annee]) => annee <= e.year).at(-1)?.[1] ?? null);
    }
  });

  it("laisse l'histoire continuer d'elle-même après le présent", () => {
    const instantane = depuisInstantane(chronique.instantane!);
    const { state } = avancerDUnAn(instantane, monde, instantane.year);
    const avant = instantane.population.pop.reduce((a, b) => a + b, 0);
    const apres = state.population.pop.reduce((a, b) => a + b, 0);
    expect(Math.abs(apres / avant - 1)).toBeLessThan(0.1);
  });
});

describe("histoireDuMonde, le garde-fou du pire monde", () => {
  const jouer = (world: AbstractWorld, years = 100) => {
    const essais: (number | undefined)[] = [];
    const calcul = histoireDuMonde(world, { years });
    for (;;) {
      const pas = calcul.next();
      if (pas.done) return { ...pas.value, essais };
      essais.push(pas.value.essai);
    }
  };
  /** Deux villes que rien ne relie, dans un seul État : il en faut deux au présent, aucun essai n'y arrive. */
  const fige: AbstractWorld = {
    ...libre,
    states: carte.states.slice(0, 1),
    sites: carte.sites.filter((s) => s.id === carte.states[0]!.capitalSiteId),
    links: [],
    travelLinks: undefined,
    anchors: [],
    freeSites: undefined,
    volcanoes: undefined,
    religions: undefined,
  };

  it("rejoue avec la graine suivante, trois fois au plus, puis rend le présent de la carte et le dit", () => {
    const r = jouer(fige);
    expect(r.present).toEqual({ source: "carte", essais: 3 });
    expect(r.essais).toEqual([undefined, 2, 3, 4]);
    expect(r.world.presentLibre).toBeUndefined();
    expect(r.world.seed).toBe(fige.seed);
    expect(jouer(fige).chronicle.events).toEqual(r.chronicle.events);
  });

  it("laisse une carte importée telle quelle, sans rien dire du présent", () => {
    const r = aLaFin(histoireDuMonde(carte, { years: 100 }));
    expect(r.present).toBeUndefined();
    expect(r.world).toBe(carte);
    expect(r.chronicle.events).toEqual(simulateHistory(carte, { years: 100 }).events);
  });
});

describe("une carte devenue un monde", () => {
  it("n'est au présent libre que si on le demande : un fichier importé ne reçoit jamais le drapeau", () => {
    const { data, summary } = azgaarFileToWorldExport({ ...petiteCarte(), presentLibre: true });
    const bloc = data.blocks.find((b) => b.blockType === "generated_world")!.data as { world: AbstractWorld };
    expect(bloc.world.presentLibre).toBeUndefined();
    expect(summary.present).toBeUndefined();
  });

  it("dit d'où vient son présent quand on le demande", () => {
    const { summary } = azgaarFileToWorldExport(petiteCarteDessinable(), { presentLibre: true });
    expect(summary.present?.source).toMatch(/^(histoire|carte)$/);
  });
});
