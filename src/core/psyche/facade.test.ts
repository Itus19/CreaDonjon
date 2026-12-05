import { describe, expect, it } from "vitest";
import { SeededRng } from "../dice/rng";
import { applyFacades, facadeFor, pressionDeLaNorme, type InterestNorms } from "./facade";
import { INTEREST_KEYS, type InterestEntry } from "./interests";

const base = { frankness: 0, authority: 0, impulse: 0, seed: 7 };

describe("facadeFor", () => {
  it("ne fait rien quand le goût ne heurte pas la norme", () => {
    expect(facadeFor({ ...base, lived: 80, norm: 60, grip: 100 })).toEqual({ posture: null, shown: null });
    expect(facadeFor({ ...base, lived: 30, norm: -20, grip: 100 })).toEqual({ posture: null, shown: null });
  });

  it("une façade montre la norme", () => {
    for (let seed = 0; seed < 200; seed++) {
      const r = facadeFor({ ...base, frankness: -90, impulse: -60, lived: 90, norm: -90, grip: 90, seed });
      if (r.posture === "hide") {
        expect(r.shown).toBe(-90);
        return;
      }
    }
    throw new Error("aucune façade tirée sur 200 graines, pour une personne dissimulatrice sous forte pression");
  });

  it("même entrée, même choix", () => {
    const input = { ...base, lived: 90, norm: -90, grip: 60, seed: 1234 };
    expect(facadeFor(input)).toEqual(facadeFor(input));
  });

  it("une personne franche cache moins qu'une dissimulatrice", () => {
    const compter = (frankness: number) => {
      let n = 0;
      for (let seed = 0; seed < 2000; seed++) if (facadeFor({ ...base, frankness, lived: 90, norm: -80, grip: 60, seed }).posture === "hide") n++;
      return n;
    };
    expect(compter(90)).toBeLessThan(compter(-90) / 3);
  });

  it("la pression est la force de la norme fois l'emprise", () => {
    expect(pressionDeLaNorme(-100, 100)).toBe(1);
    expect(pressionDeLaNorme(0, 100)).toBe(0);
    expect(pressionDeLaNorme(-100, -100)).toBe(0);
  });
});

/**
 * Tests de répartition (§10.3, critère d'acceptation) : une population de
 * fond tirée comme les PNJ de fond (la plupart des intérêts à zéro, quelques
 * uns marqués ; des pôles rarement extrêmes), dans trois villes.
 */
function population(n: number, seed: number) {
  const rng = new SeededRng(seed);
  const pole = () => Math.round((rng.nextInt(201) - 100 + rng.nextInt(201) - 100) / 2);
  return Array.from({ length: n }, (_, i) => {
    const interests: InterestEntry[] = [];
    for (const key of INTEREST_KEYS) {
      if (rng.nextInt(100) >= 15) continue;
      const sign = rng.nextInt(2) === 0 ? -1 : 1;
      interests.push({ key, value: sign * (20 + rng.nextInt(81)) });
    }
    return { seed: i * 7919 + seed, interests, frankness: pole(), authority: pole(), impulse: pole() };
  });
}

function repartition(norms: InterestNorms, grip: number) {
  const gens = population(4000, 42);
  let facade = 0;
  let militants = 0;
  for (const p of gens) {
    const out = applyFacades(p, { norms, grip });
    if (out.some((e) => e.posture === "hide")) facade++;
    if (out.some((e) => e.posture === "militate")) militants++;
  }
  return { facade: facade / gens.length, militants: militants / gens.length };
}

describe("répartition des façades", () => {
  it("dans une ville tolérante, presque personne n'a de façade", () => {
    const norms: InterestNorms = { sexuality: -10, drink: 10, faith: 15, gambling: -15, crime: -20 };
    const r = repartition(norms, -20);
    expect(r.facade).toBeLessThan(0.02);
  });

  it("dans une ville moyenne, la grande majorité n'a aucune façade", () => {
    const norms: InterestNorms = { sexuality: -40, crime: -70, death_occult: -40, faith: 40, gambling: -30 };
    const r = repartition(norms, 10);
    expect(r.facade).toBeLessThan(0.15);
    expect(r.facade).toBeGreaterThan(0.01);
  });

  it("dans une ville pieuse et répressive, une minorité cache un goût condamné, quelques-uns militent", () => {
    const norms: InterestNorms = { sexuality: -90, drink: -70, gambling: -80, faith: 90, death_occult: -90, crime: -90, magic: -60, seduction: -70 };
    const r = repartition(norms, 80);
    expect(r.facade).toBeGreaterThan(0.08);
    expect(r.facade).toBeLessThan(0.45);
    expect(r.militants).toBeGreaterThan(0.005);
    expect(r.militants).toBeLessThan(r.facade);
  });
});

describe("applyFacades", () => {
  it("sans ville connue, personne ne compose de façade", () => {
    const out = applyFacades({ seed: 1, interests: [{ key: "sexuality", value: 90, shown: -90, posture: "hide" }], frankness: -100, authority: 0, impulse: 0 }, null);
    expect(out).toEqual([{ key: "sexuality", value: 90 }]);
  });
});
