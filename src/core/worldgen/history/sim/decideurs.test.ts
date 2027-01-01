import { describe, expect, it } from "vitest";
import { ontDesMobiles } from "../../sieges";
import { deriveSeed } from "../../seed";
import type { AbstractWorld } from "../../world";
import { MONDE_ESSAI } from "../mondeEssai";
import { simulateHistory } from "../simulate";
import { seDecide } from "./coherence/personnes";
import { enVeutA, garderRancune, oublierLesRancunes, quiFaceA, quiFonde, quiPretend, RANCUNES_MAX } from "./decideurs";
import { depuisInstantane, versInstantane } from "./instantane";
import { grandMonde } from "../grandMondeEssai";
import { indexerMonde } from "./monde";
import { avancerDesAnnees, runSimulation } from "./pas";

/** V4-268 — les personnes en place causent les faits de l'histoire. */
const decident: AbstractWorld = { ...MONDE_ESSAI, personnes: "decident" };
const vivant: AbstractWorld = { ...decident, politique: "alive", diplomatie: "alive" };
const graines = Array.from({ length: 6 }, (_, k) => deriveSeed(MONDE_ESSAI.seed, "decideurs", k));
/** Trente villes et plus, six peuples et huit fois : de quoi se diviser et se trahir. */
function mondeCroyant(seed: number): AbstractWorld {
  const g = grandMonde();
  const bande = (i: number, n: number) => Math.floor((i * n) / g.sites.length);
  return {
    ...g,
    seed,
    personnes: "decident",
    politique: "alive",
    diplomatie: "alive",
    guilde: "everywhere",
    cultures: Array.from({ length: 6 }, (_, k) => ({ id: `c-${k}`, name: `Peuple ${k}` })),
    religions: Array.from({ length: 8 }, (_, k) => ({ id: `r-${k}`, name: `Culte ${k}`, kind: "folk" as const, cultureId: null, centerSiteId: null })),
    states: g.states.map((s, k) => ({ ...s, cultureId: `c-${k % 6}` })),
    sites: g.sites.map((s, i) => ({ ...s, cultureId: `c-${bande(i, 6)}`, religionId: `r-${bande(i, 8)}` })),
  };
}
const histoires = graines.map((seed) => runSimulation({ ...vivant, seed }, { years: 800, instantane: true }));

describe("les personnes en place décident (V4-268)", () => {
  it("aux autres crans, l'histoire est la même à l'octet près, et rien ne se garde", () => {
    const sans = runSimulation(MONDE_ESSAI, { years: 300, instantane: true });
    const mobiles = runSimulation({ ...MONDE_ESSAI, personnes: "mobiles" }, { years: 300, instantane: true });
    expect(JSON.stringify(mobiles.journal)).toBe(JSON.stringify(sans.journal));
    expect(JSON.stringify(versInstantane(mobiles.instantane!))).toBe(JSON.stringify(versInstantane(sans.instantane!)));
    expect(sans.state.personnes).toBeUndefined();
    expect(JSON.stringify(sans.journal)).not.toContain('"par"');
    expect([ontDesMobiles("effacees"), ontDesMobiles("mobiles"), ontDesMobiles("decident"), ontDesMobiles(undefined)]).toEqual([false, true, true, false]);
  });

  it("chaque fait décidé cite un siège, un rang et une à trois raisons, et personne ne décide deux fois l'an", () => {
    // Un pacte rompu par décision est rare : la graine 3 en a trois (V5-64).
    const genres = new Set<string>();
    for (const h of [...histoires, runSimulation(mondeCroyant(3), { years: 1_000 })]) {
      const vues = new Set<string>();
      for (const e of h.journal.filter(seDecide)) {
        const par = e.cause?.par;
        expect(par, JSON.stringify(e)).toBeDefined();
        expect(par!.raisons.length).toBeGreaterThan(0);
        expect(par!.raisons.length).toBeLessThanOrEqual(3);
        genres.add(e.kind);
        if (e.kind === "pact_broken" && e.reason === "perjury") continue;
        const cle = `${par!.genre}:${par!.id}:${par!.rang}:${e.year}`;
        expect(vues.has(cle), `${cle} ${e.kind}`).toBe(false);
        vues.add(cle);
      }
    }
    expect([...genres]).toEqual(expect.arrayContaining(["war", "succession", "edict", "violence", "schism", "institution_founded", "pact_broken"]));
  });

  it("deux souverains opposés, le même tirage : l'un déclare la guerre, l'autre non", () => {
    const { state } = histoires[0]!;
    const monde = indexerMonde({ ...vivant, seed: graines[0]! });
    const facteurs = Array.from({ length: 60 }, (_, k) => {
      state.states[0]!.reignOrdinal = 100 + k;
      return quiFaceA(state, monde, "war", 0, 0, 5_000 + k, 1, () => true).facteur;
    });
    const [doux, dur] = [Math.min(...facteurs), Math.max(...facteurs)];
    const [taux, tirage] = [0.06, 0.065];
    expect(tirage < taux * dur).toBe(true);
    expect(tirage < taux * doux).toBe(false);
    expect(dur / doux).toBeGreaterThan(1.8);
  });

  it("une personne qui a décidé laisse sa place : qui commande pour la guerre, personne pour le trône disputé", () => {
    const { state } = histoires[1]!;
    const monde = indexerMonde({ ...vivant, seed: graines[1]! });
    const trone = quiFaceA(state, monde, "war", 0, 0, 9_000, 1, () => true).signer().par!;
    const ensuite = quiFaceA(state, monde, "war", 0, 0, 9_000, 1, () => true).signer().par!;
    expect([trone.genre, ensuite.genre]).toEqual(["throne", "command"]);
    expect(quiFaceA(state, monde, "war", 0, 0, 9_000, 1, () => true).facteur).toBe(0);
    expect(quiFaceA(state, monde, "war", 0, 0, 9_001, 1, () => true).signer().par!.genre).toBe("throne");
    expect(quiPretend(state, monde, 0, 0, 9_000).signer().par!.genre).toBe("heir");
    expect(quiPretend(state, monde, 0, 0, 9_000).facteur).toBe(0);
    const fondations = [1, 2].map(() => quiFonde(state, monde, 0, "school", 9_002).signer().par?.genre);
    expect(fondations.at(-1)).toBe("institution");
  });

  it("une rancune pousse vers sa cible, passe à deux règnes, s'éteint ensuite, et ne suit pas une autre maison", () => {
    const { state } = structuredClone({ state: histoires[2]!.state });
    while (state.states.length < 6) state.states.push({ ...structuredClone(state.states[0]!), id: `essai-${state.states.length}` });
    for (const s of state.states) Object.assign(s, { founded: true, mort: null });
    state.personnes = { rancunes: [] };
    const monde = indexerMonde({ ...vivant, seed: graines[2]! });
    const face = (cible: number, an: number) => quiFaceA(state, monde, "war", 0, 0, an, cible, () => true).facteur;
    const avant = face(1, 9_000);
    garderRancune(state, 0, 1, 9_000, "war_end:9000:a+b");
    expect(face(1, 9_001)).toBeGreaterThan(avant);
    expect(face(2, 9_001)).toBeLessThan(avant);
    state.states[0]!.reignOrdinal += 2;
    expect(enVeutA(state, 0, 1)).toBe(true);
    state.states[0]!.reignOrdinal += 1;
    expect(enVeutA(state, 0, 1)).toBe(false);
    for (let c = 1; c < 6; c++) garderRancune(state, 0, c, 9_010 + c, `war_end:${9_010 + c}:x`);
    expect(state.personnes.rancunes.filter((r) => r[0] === 0).map((r) => r[1])).toEqual([3, 4, 5]);
    expect(RANCUNES_MAX).toBe(3);
    oublierLesRancunes(state, 0);
    expect(enVeutA(state, 0, 5)).toBe(false);
  });

  it("l'instantané garde les rancunes, un ancien s'en passe, et dix fois un an valent dix ans", () => {
    const h = histoires.find((x) => (x.instantane!.personnes?.rancunes.length ?? 0) > 0)!;
    const world = { ...vivant, seed: h.monde.graine };
    const garde = versInstantane(h.instantane!);
    expect(garde.etat.personnes!.rancunes.length).toBeGreaterThan(0);
    const depart = depuisInstantane(garde);
    const dix = avancerDesAnnees(depart, world, 10);
    let un = { state: depart, events: [] as typeof dix.events };
    for (let k = 0; k < 10; k++) {
      const suite = avancerDesAnnees(un.state, world, 1);
      un = { state: suite.state, events: [...un.events, ...suite.events] };
    }
    expect(JSON.stringify(un.events)).toBe(JSON.stringify(dix.events));
    // Réglage changé en cours de partie, dans un sens puis dans l'autre.
    expect(avancerDesAnnees(depart, { ...world, personnes: "effacees" }, 1).state.personnes).toBeUndefined();
    const vieux = depuisInstantane(garde);
    delete vieux.personnes;
    expect(avancerDesAnnees(vieux, world, 1).state.personnes).toBeDefined();
  });

  it("la figure est la personne qui a décidé, avec sa vraie raison ; chaque usurpation dit par qui", () => {
    let notees = 0;
    let usurpations = 0;
    for (const seed of graines) {
      const c = simulateHistory({ ...vivant, seed }, { years: 800 });
      notees += c.summary!.decided!.length;
      const faits = new Set(c.figures!.flatMap((f) => f.events));
      for (const [id] of c.summary!.decided!) expect(faits.has(id)).toBe(true);
      for (const e of c.lineages!.events) {
        if (e.kind !== "usurpation") continue;
        usurpations += 1;
        expect(e.par?.raisons.length).toBeGreaterThan(0);
      }
      // Rien de cela ne va dans les faits que la chronique montre.
      expect(JSON.stringify(c.events)).not.toContain('"raisons"');
    }
    expect(notees).toBeGreaterThan(0);
    expect(usurpations).toBeGreaterThan(0);
  });
});
