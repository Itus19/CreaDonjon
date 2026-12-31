import { describe, expect, it } from "vitest";
import { STATUTS_DE_FOI } from "../../courants";
import { grandMonde } from "../grandMondeEssai";
import { MONDE_ESSAI } from "../mondeEssai";
import { chanceDeGuerre } from "./guerres";
import { idOf } from "./journal";
import { presentDeLaSimulation } from "./resume";
import type { AbstractWorld } from "../../world";
import { runSimulation } from "./pas";
import { chanceDeDivision, famillePremiere, fideles, rapportDe, religionPremiere, stepCourants, stepReligions, travailReligions, type ReligionsSim } from "./religions";
import type { WorldSimState } from "./etat";
import type { HistoryEvent } from "../simulate";

/** Spec §25.6 : la part des fidèles que deux familles réunies ne dépassent pas, à 2 000 ans. */
const DEUX_FAMILLES_MAX = 0.6;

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
      if (carte) expect(r.ids[famillePremiere(r, i)]).toBe(carte);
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
    // V4-52 : toute la famille compte, un jeune courant de l'Ordre peut prendre une part de ce qu'elle gagne.
    const partDeLOrdre = () => r.ids.reduce((n, _, k) => n + (r.ids[r.racine[k]] === "r-ordre" ? r.parts[pellemont * r.capacite + k] : 0), 0);
    state.politique.maitre[pellemont] = grania;
    const t = travailReligions(MONDE, sim.monde, state);
    const avant = partDeLOrdre();
    for (let y = state.year; y < state.year + 20; y++) stepReligions(state, y, 1, sim.monde, t, () => {});
    expect(partDeLOrdre()).toBeGreaterThan(avant + 0.03);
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
    t.chances.guerre = 4;
    const events: HistoryEvent[] = [];
    stepReligions(state, state.year, 7, sim.monde, t, (e) => events.push(e));
    stepCourants(state, state.year, 7, sim.monde, t, [], (e) => events.push(e));
    const schisme = events.find((e) => e.kind === "schism");
    expect(schisme).toMatchObject({ parentId: "r-ordre" });
    expect(schisme?.kind === "schism" && schisme.name).toMatch(/^Rite d(e |')/);
    const branche = r.ids.length - 1;
    const camp = schisme?.kind === "schism" ? state.states.findIndex((s) => s.id === schisme.stateId) : -1;
    sim.monde.siteIds.forEach((_, i) => {
      if (state.politique.maitre[i] === camp && state.sites[i].founded) expect(religionPremiere(r, i)).toBe(branche);
    });
  });
});

/** La taille d'Anteau, avec six peuples et huit religions : de quoi se diviser. */
function mondeCroyant(seed: number): AbstractWorld {
  const g = grandMonde();
  const peuples = Array.from({ length: 6 }, (_, k) => ({ id: `c-${k}`, name: `Peuple ${k}` }));
  const fois = Array.from({ length: 8 }, (_, k) => ({ id: `r-${k}`, name: `Culte ${k}`, kind: k % 3 === 0 ? ("organized" as const) : ("folk" as const), cultureId: null, centerSiteId: null }));
  const bande = (i: number, n: number) => Math.floor((i * n) / g.sites.length);
  return {
    ...g,
    seed,
    cultures: peuples,
    religions: fois,
    states: g.states.map((s, k) => ({ ...s, cultureId: `c-${k % 6}` })),
    sites: g.sites.map((s, i) => ({ ...s, cultureId: `c-${bande(i, 6)}`, religionId: `r-${bande(i, 8)}` })),
  };
}

describe("les courants (V4-52)", () => {
  it(
    "dix histoires de 2 000 ans : aucune paire de familles n'écrase les autres, une famille au moins a trois courants vivants, chaque ville garde la famille de la carte, et chaque naissance cite une autre couche",
    () => {
      for (let seed = 1; seed <= 10; seed++) {
        const world = mondeCroyant(seed);
        const { state, monde, journal } = runSimulation(world, { years: 2_000 });
        const r = state.religions!;
        const gens = fideles(state);
        const total = gens.reduce((a, b) => a + b, 0);
        const familles = new Map<number, { part: number; vivants: number }>();
        gens.forEach((g, k) => {
          const f = familles.get(r.racine[k]) ?? { part: 0, vivants: 0 };
          familles.set(r.racine[k], { part: f.part + g / total, vivants: f.vivants + (r.mort[k] === null && g > 0 ? 1 : 0) });
        });
        const parts = [...familles.values()].map((f) => f.part).sort((a, b) => b - a);
        expect(parts[0] + parts[1], `graine ${seed}`).toBeLessThan(DEUX_FAMILLES_MAX);
        expect(Math.max(...[...familles.values()].map((f) => f.vivants)), `graine ${seed}`).toBeGreaterThanOrEqual(3);
        world.sites.forEach((s) => {
          const i = monde.siteIds.indexOf(s.id);
          if (state.sites[i].founded) expect(r.ids[famillePremiere(r, i)]).toBe(s.religionId);
        });
        const connus = new Set(journal.map(idOf));
        for (const e of journal) {
          if (e.kind !== "schism") continue;
          expect(e.cause?.kind, idOf(e)).toBeDefined();
          // Une guerre encore ouverte au présent, ou un écart de mœurs, n'a pas d'événement écrit ; tout le reste en cite un, d'une autre couche.
          const because = e.cause && "because" in e.cause ? e.cause.because : [];
          if (e.motive !== "moeurs" && e.motive !== "guerre") expect(because.length, idOf(e)).toBeGreaterThan(0);
          for (const id of because) {
            expect(connus.has(id), id).toBe(true);
            expect(id).not.toMatch(/^(schism|faith|state_religion):/);
          }
        }
      }
    },
    120_000,
  );

  it("une foi étendue se divise plus qu'une petite, et une famille déjà très divisée, moins", () => {
    const petite = chanceDeDivision({ part: 0.05, etats: 1, peuples: 1, courants: 1 });
    expect(chanceDeDivision({ part: 0.4, etats: 6, peuples: 4, courants: 1 })).toBeGreaterThan(4 * petite);
    expect(chanceDeDivision({ part: 0.4, etats: 6, peuples: 4, courants: 12 })).toBe(0);
  });

  it("les mœurs, la parenté et la loi décident du sort d'une autre foi", () => {
    const p = { memeFamille: false, contradictions: 0, ouverture: 0, piete: 0, loi: 0 };
    expect(rapportDe(p)).toBe("mepris");
    expect(rapportDe({ ...p, memeFamille: true, ouverture: 0.2 })).toBe("entente");
    expect(rapportDe({ ...p, ouverture: -0.4, piete: 0.5 })).toBe("persecution");
    expect(rapportDe({ ...p, ouverture: -0.4, piete: 0.5, loi: 1 })).toBe("mepris");
    expect(rapportDe({ ...p, loi: 1 })).toBe("entente");
    expect(rapportDe({ ...p, contradictions: 2 })).toBe("persecution");
  });

  it("une foi persécutée fait la cause d'une guerre à forces égales", () => {
    const termes = { forceA: 100, forceB: 100, rancune: 0, disette: false, relation: 0, expansionnisme: 1 };
    const calme = chanceDeGuerre(termes);
    const sainte = chanceDeGuerre({ ...termes, foi: true });
    expect(sainte.cause).toBe("foi");
    expect(sainte.chance).toBeGreaterThan(calme.chance);
  });

  it("un état d'avant V4-52 se reprend : ses branches rejoignent la famille de leur mère", () => {
    const sim = runSimulation(MONDE, { years: 50 });
    const state: WorldSimState = structuredClone(sim.state);
    const r = state.religions!;
    r.ids.push("r-ordre~10~s-grania");
    r.noms.push("Rite d'Hornver");
    r.parent.push(0);
    r.naissance.push(10);
    r.mort.push(20);
    r.organisee.push(1);
    const ne = r.ids.length - 1;
    const ancien = r as Partial<ReligionsSim>;
    delete ancien.racine;
    delete ancien.ecarts;
    delete ancien.motif;
    travailReligions(MONDE, sim.monde, state);
    expect(r.racine[ne]).toBe(0);
    expect(r.ecarts).toEqual(r.ids.map(() => []));
  });

  it("le résumé dit ce que chaque ville pratique, et l'histoire continue après le présent", () => {
    const monde = mondeCroyant(3);
    const sim = runSimulation(monde, { years: 600 });
    const present = presentDeLaSimulation(sim, monde);
    expect(present.faiths!.length).toBeGreaterThan(600);
    for (const [, fois] of present.faiths!) {
      expect(fois[0][2]).toBe(STATUTS_DE_FOI.indexOf("first"));
      for (const [rang] of fois) expect(present.creeds![rang]).toBeDefined();
    }
    expect(present.creeds!.some((c) => c[2] !== null && c[3].length >= 2)).toBe(true);
    // V4-384 : une doctrine par foi, au même rang, et un courant prie les dieux de sa religion mère.
    expect(present.doctrines).toHaveLength(present.creeds!.length);
    const rangDeLaMere = present.creeds!.findIndex((c) => c[2] === null);
    for (const [k, c] of present.creeds!.entries()) if (c[2] === present.creeds![rangDeLaMere]![1]) expect(present.doctrines![k]!.gods).toEqual(present.doctrines![rangDeLaMere]!.gods);
  });
});
