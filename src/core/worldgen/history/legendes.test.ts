import { describe, expect, it } from "vitest";
import { legendeDuResume, legendeEnResume, legendesOf, type MondeDesLegendes } from "./legendes";
import { idOf, type SimEvent } from "./sim/journal";
import { zResumeLegende } from "../../schemas/blocks/historySummary";
import { simulateHistory } from "./simulate";
import { MONDE_ESSAI } from "./mondeEssai";

const monde: MondeDesLegendes = {
  seed: 9,
  presentYear: 1000,
  religionDeVille: new Map([["b-1", "r-ordre"]]),
  religionDEtat: new Map([["s-1", "r-ordre"]]),
  figures: [],
};
const guerre = (year: number, importance: number): SimEvent => ({ kind: "war_end", year, warYear: year - 4, attackers: ["s-1"], defenders: ["s-2"], winner: "attackers", siteIds: ["b-1"], tribute: false, vassal: false, importance });

describe("legendesOf (V3.2-199)", () => {
  it("seuls les grands faits de plus de deux siècles deviennent des légendes, et chacune cite un fait réel du journal", () => {
    const journal = [guerre(500, 9), guerre(900, 9), guerre(400, 5), { kind: "epidemic", year: 300, endYear: 305, originSiteId: "b-1", siteIds: ["b-1"], siteCount: 4, deaths: 90_000, importance: 8.5 } as SimEvent];
    const legendes = legendesOf(journal, monde);
    expect(legendes.map((l) => l.factId)).toEqual(["epidemic:300:b-1", "war_end:500:s-1+s-2"]);
    const ids = new Set(journal.map(idOf));
    for (const l of legendes) expect(ids.has(l.factId)).toBe(true);
  });

  it("même journal, mêmes légendes ; la déformation reste structurée et bornée", () => {
    const journal = Array.from({ length: 30 }, (_, k) => guerre(100 + k * 20, 8 + (k % 3)));
    const a = legendesOf(journal, monde);
    expect(legendesOf(journal, monde)).toEqual(a);
    for (const l of a) {
      expect(l.grossi).toBeGreaterThanOrEqual(1.5);
      expect(l.grossi).toBeLessThanOrEqual(6);
      expect(["intact", "magnifie", "inverse"]).toContain(l.vainqueur);
      expect([null, "r-ordre"]).toContain(l.religionId);
      expect(Math.abs(l.decalage)).toBeLessThanOrEqual(Math.round((1000 - l.year) / 10));
    }
    expect(a.some((l) => l.religionId === "r-ordre")).toBe(true);
  });

  it("le tuple compact se relit à l'identique", () => {
    const [l] = legendesOf([guerre(500, 9)], monde);
    expect(legendeDuResume(zResumeLegende.parse(legendeEnResume(l!)))).toEqual(l);
  });

  it("la chronique garde ses légendes, toutes nées de faits réels", () => {
    const c = simulateHistory(MONDE_ESSAI, { years: 1000 });
    for (const l of c.legends ?? []) expect(c.presentYear - l.year).toBeGreaterThan(200);
    expect(c.summary?.legends?.length).toBe(c.legends?.length);
  });
});
