import { describe, expect, it } from "vitest";
import type { AbstractWorld, WorldSite } from "../../world";
import { bilanAlimentaire } from "./recoltes";
import { evoluerTresor, ouvertureDuLien, richesseDeLaTaille, richesseDuPresent, volumeDuLien } from "./economie";
import { runSimulation } from "./pas";
import { simulateHistory } from "../simulate";
import { MONDE_ESSAI } from "../mondeEssai";
import type { Couche } from "./couches";

const site = (id: string, population: number, stateId: string | null, biome: WorldSite["settlement"]["biome"] = "grassland", precipitation = 50): WorldSite => ({
  id,
  name: id,
  stateId,
  cultureId: null,
  notable: true,
  settlement: { __v: 1, seed: 1, population, zone: "ville", wealth: "correcte", biome, climate: { mean_temp_c: 12, precipitation, elevation_m: 100, coastal: false }, peoples: [], trades: [] },
});

/** Deux villes de 30 000 âmes (elles existent dès le départ d'un monde de 300 ans), capitales de deux États, reliées ou non, en guerre ou non. */
function deuxVilles({ lien, guerre }: { lien: boolean; guerre: boolean }): AbstractWorld {
  return {
    __v: 1,
    seed: 5,
    presentYear: 2000,
    cultures: [],
    states: [
      { id: "s-a", name: "A", cultureId: null, capitalSiteId: "a" },
      { id: "s-b", name: "B", cultureId: null, capitalSiteId: "b" },
    ],
    sites: [site("a", 30_000, "s-a"), site("b", 30_000, "s-b")],
    links: lien ? [{ a: "a", b: "b", distanceKm: 40, kind: "road" }] : [],
    anchors: guerre ? [{ type: "war", id: "w", name: "La Longue Guerre", startYear: 1750, endYear: 1990, attackers: ["s-a"], defenders: ["s-b"] }] : [],
  };
}

/** Sans la couche des guerres inventées : seules comptent les guerres imposées. */
const SANS_GUERRES: readonly Couche[] = ["climat", "catastrophes", "recoltes", "population", "economie", "regnes"];

const richesseEn = (world: AbstractWorld, annee: number, ville: number) => {
  let r = 0;
  runSimulation(world, { years: 300, couches: SANS_GUERRES, onYear: (s, y) => (y === annee ? (r = s.economie.richesse[ville]) : undefined) });
  return r;
};

describe("le commerce", () => {
  it("un lien entre deux États en guerre est fermé ; une guerre ailleurs, un port abîmé, l'embargo le divisent par deux", () => {
    expect(ouvertureDuLien(true, true, false, false)).toBe(0);
    expect(ouvertureDuLien(false, false, false, false)).toBe(1);
    expect(ouvertureDuLien(false, true, true, false)).toBe(0.25);
    expect(ouvertureDuLien(false, false, false, true)).toBe(0.5);
  });

  it("le volume suit le modèle gravitaire et baisse de moitié à 80 km", () => {
    expect(volumeDuLien(400, 100, 0, 1)).toBe(200);
    expect(volumeDuLien(400, 100, 80, 1)).toBe(100);
    expect(volumeDuLien(400, 100, 80, 0)).toBe(0);
  });

  it("deux villes reliées et en paix sont plus riches que la même isolée", () => {
    const world: AbstractWorld = {
      ...deuxVilles({ lien: true, guerre: false }),
      sites: [...deuxVilles({ lien: true, guerre: false }).sites, site("c", 30_000, "s-a")],
    };
    const sim = runSimulation(world, { years: 300, couches: SANS_GUERRES });
    const [a, b, c] = sim.state.economie.richesse;
    expect(Math.min(a, b)).toBeGreaterThan(c * 1.1);
  });

  it("une guerre coupe le commerce entre les deux camps et fait baisser leur richesse", () => {
    const enPaix = richesseEn(deuxVilles({ lien: true, guerre: false }), 1900, 0);
    const enGuerre = richesseEn(deuxVilles({ lien: true, guerre: true }), 1900, 0);
    expect(enGuerre).toBeLessThan(enPaix * 0.9);
  });

  it("une ville coupée de son grenier par la guerre n'est plus secourue et connaît la famine", () => {
    // La ville 0 a mangé sa maigre récolte ; la ville 1, reliée, a des surplus.
    const bilan = (volume: number) => {
      const stock = [0, 5_000];
      const manque = [0, 0];
      bilanAlimentaire(stock, [700, 2_000], [1_000, 1_000], [[1], [0]], [1, 1], manque, { debut: Int32Array.from([0, 1, 2]), volume: Float64Array.from([volume, volume]) });
      return manque[0];
    };
    expect(bilan(500)).toBe(0);
    expect(bilan(0)).toBeGreaterThan(0.2);
  });
});

describe("le trésor", () => {
  it("la paix l'emplit, la guerre et les crises le vident, sous zéro la stabilité baisse", () => {
    expect(evoluerTresor(0, 1, false, 0)).toEqual({ tresor: 0.4, stabilite: 1 });
    expect(evoluerTresor(10, 1, false, 0).tresor).toBe(10);
    expect(evoluerTresor(0, 1, true, 1).tresor).toBeCloseTo(-0.5);
    expect(evoluerTresor(-1, 0.5, true, 0)).toEqual({ tresor: -1.3, stabilite: 0.47 });
    expect(evoluerTresor(-2, 0.01, true, 2)).toEqual({ tresor: -2, stabilite: 0 });
  });

  it("une longue guerre vide le trésor, et le trésor vide fait baisser la stabilité", () => {
    let tresor = 0;
    const sim = runSimulation(deuxVilles({ lien: true, guerre: true }), { years: 300, couches: SANS_GUERRES, onYear: (s, y) => (y === 1980 ? (tresor = s.economie.tresor[0]) : undefined) });
    expect(tresor).toBeLessThan(0);
    expect(sim.state.states[0].stabilite).toBeLessThan(0.5);
    const paix = runSimulation(deuxVilles({ lien: true, guerre: false }), { years: 300, couches: SANS_GUERRES });
    expect(paix.state.states[0].stabilite).toBe(1);
  });
});

describe("les âges d'or et les crises", () => {
  it("chaque ère s'écrit une fois, et deux ères d'un même État ne se chevauchent pas", () => {
    const sim = runSimulation(MONDE_ESSAI, { years: 2000 });
    const eres = sim.journal.filter((e) => e.kind === "economic_era");
    const parEtat = new Map<string, Array<[number, number]>>();
    for (const e of eres) {
      if (e.kind !== "economic_era") continue;
      const fin = e.endYear ?? MONDE_ESSAI.presentYear;
      expect(fin - e.year + 1).toBeGreaterThanOrEqual(10);
      const avant = parEtat.get(e.stateId) ?? [];
      for (const [d, f] of avant) expect(e.year > f || fin < d, `${e.stateId} ${e.year}`).toBe(true);
      parEtat.set(e.stateId, [...avant, [e.year, fin]]);
    }
    const ids = eres.map((e) => `${e.kind}:${e.year}:${e.kind === "economic_era" ? e.stateId : ""}`);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("la richesse du présent", () => {
  it("relève ou abaisse d'un cran le rang de la taille", () => {
    expect(richesseDeLaTaille(5_000)).toBe("correcte");
    expect(richesseDuPresent(5_000, 1.5, 1)).toBe("reputee");
    expect(richesseDuPresent(5_000, 0.7, 1)).toBe("modeste");
    expect(richesseDuPresent(500, 0.7, 1)).toBe("modeste");
    expect(richesseDuPresent(50_000, 1.5, 1)).toBe("reputee");
  });

  it("sort de la simulation, pas d'une constante : une ville isolée sur une terre pauvre est moins riche qu'une ville marchande de même taille", () => {
    const world: AbstractWorld = {
      __v: 1,
      seed: 3,
      presentYear: 2000,
      cultures: [],
      states: [{ id: "s", name: "S", cultureId: null, capitalSiteId: "c" }],
      sites: [site("c", 60_000, "s"), site("m", 30_000, "s"), site("d", 30_000, "s", "hot_desert", 10), site("e", 30_000, "s")],
      links: [
        { a: "c", b: "m", distanceKm: 20, kind: "road" },
        { a: "c", b: "e", distanceKm: 30, kind: "road" },
      ],
      anchors: [],
    };
    const { wealth } = simulateHistory(world, { years: 300 });
    const rang = (w: string | undefined) => ["modeste", "correcte", "reputee"].indexOf(w ?? "");
    expect(rang(wealth.d)).toBeLessThan(rang(wealth.m));
    expect(wealth.d).not.toBe(richesseDeLaTaille(30_000));
  });
});
