import { describe, expect, it } from "vitest";
import { NOUVELLES_VALEURS } from "./valeurs";
import { MONDE_ESSAI } from "./history/mondeEssai";
import { runSimulation } from "./history/sim/pas";
import { moeursInitiales } from "./history/sim/moeurs";
import { NB_INTIMES, usagesDeLIntime } from "./intime";
import { NB_AXES, MORES_AXES } from "./moeurs";
import { PENCHANT_MAX, penchantDuMilieu, penchantsDesPeuples, signesDuLieu } from "./penchants";
import { lieuDe } from "./milieu";
import type { AbstractWorld, WorldSite } from "./world";

/** Douze peuples, six au chaud (savane, 28 °C), six au froid (taïga, −4 °C), trois villes chacun, reliées en chaîne. */
function mondeChaudFroid(seed: number): AbstractWorld {
  const cultures = Array.from({ length: 12 }, (_, k) => ({ id: `c-${k}`, name: `Peuple ${k}` }));
  const sites: WorldSite[] = [];
  for (let k = 0; k < 12; k++)
    for (let j = 0; j < 3; j++) {
      const chaud = k < 6;
      sites.push({
        id: `v-${k}-${j}`,
        name: `Ville ${k} ${j}`,
        stateId: j === 0 ? `s-${k}` : `s-${k}`,
        cultureId: `c-${k}`,
        notable: j === 0,
        settlement: { __v: 1, seed: k * 3 + j, population: 5_000 - j * 1_000, zone: j === 0 ? "capitale" : "ville", wealth: "correcte", biome: chaud ? "savanna" : "taiga", climate: { mean_temp_c: chaud ? 28 : -4, precipitation: 40 }, peoples: [], trades: [] },
      });
    }
  const links = sites.slice(1).map((s, i) => ({ a: sites[i]!.id, b: s.id, distanceKm: 40, kind: "road" as const }));
  return { __v: 1, seed, presentYear: 300, cultures, states: cultures.map((c, k) => ({ id: `s-${k}`, name: `État ${k}`, cultureId: c.id, capitalSiteId: `v-${k}-0` })), sites, links, anchors: [], freeSites: [] } as unknown as AbstractWorld;
}

describe("V4-272 — le penchant du milieu", () => {
  it("un penchant reste sous un tiers de l'amplitude du tirage", () => {
    const extreme = penchantDuMilieu({ chaleur: 1, rudesse: 1, cote: 1, isolement: 1 }, 20_000);
    for (const v of [...extreme.moeurs, ...extreme.intimes, ...extreme.valeurs]) expect(Math.abs(v)).toBeLessThanOrEqual(PENCHANT_MAX);
    expect(extreme.valeurs.length).toBe(NOUVELLES_VALEURS.length);
    expect(extreme.moeurs.length).toBe(NB_AXES);
    expect(extreme.intimes.length).toBe(NB_INTIMES);
  });

  it("le chaud penche vers le corps montré, le froid et la terre rude vers l'entraide, la longue vie vers la tradition", () => {
    const chaud = signesDuLieu(lieuDe({ biome: "savanna", climate: { mean_temp_c: 28 } }), 3);
    const froid = signesDuLieu(lieuDe({ biome: "tundra", climate: { mean_temp_c: -10 } }), 3);
    expect(chaud.chaleur).toBeGreaterThan(0);
    expect(froid.chaleur).toBeLessThan(0);
    expect(froid.rudesse).toBe(1);
    expect(penchantDuMilieu(chaud).intimes[3]).toBeGreaterThan(0);
    expect(penchantDuMilieu(froid).intimes[3]).toBeLessThan(0);
    expect(penchantDuMilieu(froid).moeurs[MORES_AXES.indexOf("mutual_aid")]).toBeGreaterThan(0);
    expect(penchantDuMilieu(null, 750).moeurs[MORES_AXES.indexOf("novelty")]).toBeLessThan(0);
    expect(penchantDuMilieu(null, 80).moeurs.every((v) => v === 0)).toBe(true);
    // V4-270 : la pudeur du corps suit le climat, la longue vie garde ses morts présents.
    expect(penchantDuMilieu(chaud).valeurs[NOUVELLES_VALEURS.indexOf("modesty")]).toBeGreaterThan(0);
    expect(penchantDuMilieu(froid).valeurs[NOUVELLES_VALEURS.indexOf("modesty")]).toBeLessThan(0);
    expect(penchantDuMilieu(null, 750).valeurs[NOUVELLES_VALEURS.indexOf("ancestors")]).toBeGreaterThan(0);
  });

  it("sans climat connu ni espèce (monde d'essai), aucun penchant : le tirage est celui d'avant", () => {
    for (const p of penchantsDesPeuples(MONDE_ESSAI, MONDE_ESSAI.cultures.map((c) => c.id))) expect([...p.moeurs, ...p.intimes].every((v) => v === 0)).toBe(true);
    const sim = runSimulation(MONDE_ESSAI, { years: 10 });
    expect(moeursInitiales(MONDE_ESSAI, sim.monde, sim.state, { penchants: true })).toEqual(moeursInitiales(MONDE_ESSAI, sim.monde, sim.state));
  });

  it("sur dix graines, les peuples du chaud sont en moyenne moins couverts que ceux du froid, sans que ce soit vrai de tous", () => {
    const PUDEUR = { strict: 0, reserved: 1, open: 2 } as const;
    let chauds = 0;
    let froids = 0;
    let couvertsAuChaud = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const world = mondeChaudFroid(seed);
      const sim = runSimulation(world, { years: 10 });
      const m = moeursInitiales(world, sim.monde, sim.state, { penchants: true });
      sim.monde.siteIds.forEach((id, i) => {
        const mores = Array.from({ length: NB_AXES }, (_, a) => Math.round(m.villes[i * NB_AXES + a]! * 10));
        const intimates = Array.from({ length: NB_INTIMES }, (_, a) => Math.round(m.intimes![i * NB_INTIMES + a]! * 10));
        const u = usagesDeLIntime({ mores, intimates } as Parameters<typeof usagesDeLIntime>[0])!;
        const k = Number(id.split("-")[1]);
        if (k < 6) {
          chauds += PUDEUR[u.modesty];
          if (u.modesty === "strict") couvertsAuChaud++;
        } else froids += PUDEUR[u.modesty];
      });
    }
    expect(chauds).toBeGreaterThan(froids);
    expect(couvertsAuChaud).toBeGreaterThan(0);
  });
});
