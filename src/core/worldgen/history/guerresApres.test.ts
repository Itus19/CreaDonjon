import { describe, expect, it } from "vitest";
import { zAbstractWorld, type AbstractWorld } from "../world";
import { MONDE_ESSAI } from "./mondeEssai";
import { entreesDesGuerres, guerresApres, imposeesFinies } from "./guerresApres";

const base = { world: MONDE_ESSAI, depuisAnnee: 354, depuisJour: 10, finies: new Set<string>() };

/** Le monde d'essai, avec sa guerre imposée toujours en cours au présent. */
const enGuerre: AbstractWorld = { ...MONDE_ESSAI, anchors: [{ ...MONDE_ESSAI.anchors[0]!, endYear: null }] };

describe("guerresApres (V3.2-158)", () => {
  it("est déterministe", () => {
    expect(guerresApres({ ...base, mois: 300, graine: 4 })).toEqual(guerresApres({ ...base, mois: 300, graine: 4 }));
  });

  it("ne déclare la guerre qu'entre États voisins, dans l'absence", () => {
    for (let graine = 1; graine < 40; graine++) {
      for (const g of guerresApres({ ...base, mois: 300, graine }).guerres) {
        expect([...g.attackers, ...g.defenders].sort()).toEqual(["s-grania", "s-vriia"]);
        expect(g.startYear).toBeGreaterThanOrEqual(354);
        expect(g.endYear).toBeLessThanOrEqual(354 + 24);
        expect(g.endYear).toBeGreaterThanOrEqual(g.startYear);
      }
    }
  });

  it("finit la guerre imposée encore en cours, et ne la refinit pas une absence plus tard", () => {
    const r = guerresApres({ ...base, world: enGuerre, mois: 120, graine: 2 });
    const imposee = r.guerres.find((g) => g.imposee);
    expect(imposee?.id).toBe("a-1");
    expect(imposee?.name).toBe("Guerre de la Frontière");
    expect(imposee!.endYear).toBeLessThanOrEqual(354 + 9);
    const ensuite = guerresApres({ ...base, world: enGuerre, mois: 120, graine: 2, finies: new Set(["a-1"]) });
    expect(ensuite.guerres.some((g) => g.imposee)).toBe(false);
  });

  it("une conquête fait passer une ville frontalière, jamais une capitale, et le monde reste valide", () => {
    let vue = false;
    for (let graine = 1; graine < 300 && !vue; graine++) {
      const r = guerresApres({ ...base, world: enGuerre, mois: 300, graine });
      const conquete = r.guerres.flatMap((g) => g.conquetes)[0];
      if (!conquete) continue;
      vue = true;
      expect(["v-berton", "v-pellemont"]).toContain(conquete.siteId);
      expect(r.world.sites.find((s) => s.id === conquete.siteId)?.stateId).toBe(conquete.vers);
      expect(MONDE_ESSAI.sites.find((s) => s.id === conquete.siteId)?.stateId).toBe(conquete.de);
      expect(zAbstractWorld.safeParse(r.world).success).toBe(true);
    }
    expect(vue).toBe(true);
  });

  it("les villes grandissent en paix et déclinent en guerre", () => {
    const paix = guerresApres({ ...base, world: { ...MONDE_ESSAI, states: MONDE_ESSAI.states, links: [] }, mois: 120, graine: 1 });
    expect(paix.guerres).toEqual([]);
    const hornver = paix.populations.find((p) => p.siteId === "v-hornver")!;
    expect(hornver.apres).toBeGreaterThan(hornver.avant);
    const libre = paix.populations.find((p) => p.siteId === "v-gue-sale")!;
    expect(libre.apres).toBeGreaterThan(libre.avant);

    // Toujours en guerre pendant six mois (la guerre imposée court jusqu'à la fin) : les villes des deux camps déclinent.
    const guerre = guerresApres({ ...base, world: enGuerre, mois: 6, graine: 1 });
    const berton = guerre.populations.find((p) => p.siteId === "v-berton")!;
    expect(berton.apres).toBeLessThan(berton.avant);
  });
});

describe("entreesDesGuerres et imposeesFinies", () => {
  it("écrit les guerres, leurs fins et les conquêtes en entrées publiques, que l'absence suivante relit", () => {
    let entrees: ReturnType<typeof entreesDesGuerres> = [];
    for (let graine = 1; graine < 300; graine++) {
      const r = guerresApres({ ...base, world: enGuerre, mois: 300, graine });
      if (r.guerres.some((g) => g.conquetes.length > 0)) {
        entrees = entreesDesGuerres(r.guerres, enGuerre);
        break;
      }
    }
    expect(entrees.length).toBeGreaterThan(0);
    expect(entrees.every((e) => e.visibility.level === "public")).toBe(true);
    expect(entrees.some((e) => e.id.startsWith("apres:conquest:"))).toBe(true);
    expect(entrees.some((e) => e.id === "apres:fin:a-1")).toBe(true);
    expect(imposeesFinies(entrees)).toEqual(new Set(["a-1"]));
  });
});
