import { describe, expect, it } from "vitest";
import { regneMaximal, type EspeceDePeuple } from "../longevite";
import type { AbstractWorld } from "../world";
import { grandMonde } from "./grandMondeEssai";
import { MONDE_ESSAI } from "./mondeEssai";
import { toutesLesFigures, mondeDesFigures } from "./figures";
import { ecartDeLEtat } from "./sim/convergence";
import { avancerDUnAn, runSimulation } from "./sim/pas";
import { simulateHistory } from "./simulate";

const ELFE: EspeceDePeuple = { key: "elf", name: "Elfe", lifespan: 750, adult: 100 };
const ORC: EspeceDePeuple = { key: "orc", name: "Orc", lifespan: 80, adult: 14 };

/** Le même monde, où chaque peuple reçoit l'espèce de la liste, à tour de rôle. */
const peuple = (w: AbstractWorld, especes: readonly (EspeceDePeuple | null)[]): AbstractWorld => ({
  ...w,
  cultures: w.cultures.map((c, k) => {
    const e = especes[k % especes.length];
    return e ? { ...c, species: e } : c;
  }),
});

/** Le grand monde d'essai, son peuple de chaque État à la place du sien. */
function troisPeuples(): AbstractWorld {
  const w = grandMonde();
  const cultures = ["c-a", "c-b", "c-c"].map((id) => ({ id, name: id }));
  const de = new Map(w.states.map((s, k) => [s.id, cultures[k % 3].id]));
  return { ...w, cultures, states: w.states.map((s) => ({ ...s, cultureId: de.get(s.id)! })), sites: w.sites.map((s) => ({ ...s, cultureId: s.stateId === null ? null : de.get(s.stateId)! })) };
}

const moyenne = (v: readonly number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);

describe("deux peuples de longévités différentes, partis du même état (V4-41)", () => {
  const base = MONDE_ESSAI;
  /** Cent vingt ans de plus depuis un même présent, où chaque ville vient de perdre les deux tiers de ses gens. */
  const vivre = (espece: EspeceDePeuple, seed: number) => {
    const w = peuple({ ...base, seed }, [espece]);
    let state = structuredClone(depart(seed));
    const moeurs = [...state.moeurs!.villes];
    let agees = 0;
    for (let k = 0; k < 120; k++) {
      state = avancerDUnAn(state, w, w.presentYear + k).state;
      agees += state.population.pop.reduce((a, b) => a + b, 0);
    }
    return { gens: agees / 120, moeurs: moyenne(state.moeurs!.villes.map((v, k) => Math.abs(v - moeurs[k]))) };
  };
  const depart = (seed: number) => {
    const { state } = runSimulation({ ...base, seed }, { years: 300 });
    state.population.pop.forEach((p, i, pop) => (pop[i] = p / 3));
    return state;
  };

  it("les elfes se relèvent plus lentement, et leurs mœurs changent moins", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const elfes = vivre(ELFE, seed);
      const orcs = vivre(ORC, seed);
      expect(elfes.gens).toBeLessThan(0.75 * orcs.gens);
      expect(elfes.moeurs).toBeLessThan(0.7 * orcs.moeurs);
    }
  });

  it("dans une ville mêlée, ceux qui ont le plus d'enfants pèsent de plus en plus", async () => {
    const { partagerLesNaissances, naissancesDeLaVille } = await import("./sim/longevite");
    const { indexerMonde } = await import("./sim/monde");
    const monde = indexerMonde(peuple(base, [ELFE, ORC]));
    const state = { population: { parts: [0.5, 0.5, 0], nbParts: 3 } } as unknown as Parameters<typeof naissancesDeLaVille>[0];
    const rythme = naissancesDeLaVille(state, monde, 0);
    partagerLesNaissances(state, monde, 0, 1_000, 1_300, rythme);
    const { parts } = state.population;
    expect(parts[1]).toBeGreaterThan(0.55);
    expect(parts[0] + parts[1]).toBeCloseTo(1, 9);
  });

  it("un monde sans espèce vit exactement comme avant", () => {
    const humains: EspeceDePeuple = { key: "human", name: "Humain", lifespan: 90, adult: 18 };
    const sans = runSimulation(base, { years: 300 });
    const avec = runSimulation(peuple(base, [humains]), { years: 300 });
    expect(avec.journal).toEqual(sans.journal);
  });
});

describe("les règnes et les figures à la mesure d'une vie (V4-41)", () => {
  const world = peuple(troisPeuples(), [ELFE, ORC, null]);
  const especeDe = new Map(world.cultures.map((c) => [c.id, c.species]));
  const chronique = simulateHistory(world, { years: 1_000 });

  it("aucun règne ne dépasse la longévité de son espèce, et les reines elfes règnent bien plus longtemps", () => {
    const durees = new Map<string, number[]>();
    // Trois histoires de deux royaumes anciens, l'un elfe et l'autre orc : dans le grand monde, les royaumes de la carte ne naissent qu'à la fin.
    const deux = peuple(MONDE_ESSAI, [ELFE, ORC]);
    const deDeux = new Map(deux.cultures.map((c) => [c.id, c.species]));
    const regnes = [chronique, ...[1, 2, 4].map((seed) => simulateHistory({ ...deux, seed }, { years: 1_000 }))].flatMap((c) => c.lineages.rulers.map((r) => ({ ...r, fin: r.endYear ?? c.presentYear })));
    for (const r of regnes) {
      const etat = [...world.states, ...deux.states].find((s) => s.id === r.stateId)!;
      const espece = etat.cultureId === null ? undefined : (especeDe.get(etat.cultureId) ?? deDeux.get(etat.cultureId));
      const duree = r.fin - r.startYear;
      expect(duree).toBeLessThanOrEqual(regneMaximal(espece));
      if (r.endYear !== null) durees.set(espece?.key ?? "", [...(durees.get(espece?.key ?? "") ?? []), duree]);
    }
    expect(moyenne(durees.get("elf") ?? [])).toBeGreaterThan(3 * moyenne(durees.get("orc") ?? []));
  }, 30_000);

  it("une figure n'a jamais vécu plus longtemps que son espèce, ni agi enfant", () => {
    const sim = runSimulation(world, { years: 1_000 });
    const especes = new Map([...especeDe].flatMap(([id, e]) => (e ? [[id, e] as const] : [])));
    const figures = toutesLesFigures(sim.journal, mondeDesFigures(world, sim.state.states, chronique.lineages, undefined, especes));
    let elfes = 0;
    for (const f of figures) {
      const e = f.cultureId === null ? undefined : especeDe.get(f.cultureId);
      const vie = e?.lifespan ?? 90;
      expect((f.deathYear ?? world.presentYear) - f.birthYear).toBeLessThanOrEqual(vie);
      expect(Number(f.events[0].split(":")[1]) - f.birthYear).toBeGreaterThanOrEqual(e?.adult ?? 18);
      if (e?.key === "elf" && f.deathYear === null) elfes += 1;
    }
    expect(elfes).toBeGreaterThan(0);
  }, 30_000);

  it("le présent de la carte est tenu, même par un peuple qui a peu d'enfants", () => {
    for (const years of [300, 1_000]) {
      const w = peuple(troisPeuples(), [ELFE]);
      const sim = runSimulation(w, { years });
      expect(ecartDeLEtat(w, sim.state, sim.monde)).toEqual([]);
    }
  }, 30_000);
});
