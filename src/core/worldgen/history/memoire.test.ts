import { describe, expect, it } from "vitest";
import { villeDuResume } from "../../schemas/blocks/historySummary";
import { ageDeLOccupant, FAITS_DE_MEMOIRE_MAX, memoireDeLaVille } from "./memoire";
import { MONDE_ESSAI } from "./mondeEssai";
import { simulateHistory } from "./simulate";

describe("la mémoire d'une ville (V4-41)", () => {
  const resume = simulateHistory(MONDE_ESSAI, { years: 1_000 }).summary!;
  const espece = (lifespan: number) => [{ people: "c", name: "Espèce", lifespan, adult: Math.round(lifespan / 5) }];

  it("remonte aussi loin que vit l'espèce la plus âgée, dans l'ordre, bornée", () => {
    let plusLoin = 0;
    for (const [id] of resume.towns) {
      const courte = memoireDeLaVille(resume, id, []);
      const longue = memoireDeLaVille(resume, id, espece(750));
      expect(longue.length).toBeLessThanOrEqual(FAITS_DE_MEMOIRE_MAX);
      for (const [y] of courte) expect(y).toBeGreaterThanOrEqual(resume.presentYear - 90);
      for (const [y] of longue) expect(y).toBeGreaterThanOrEqual(resume.presentYear - 750);
      expect(longue.map((f) => f[0])).toEqual(longue.map((f) => f[0]).sort((a, b) => a - b));
      plusLoin += longue.length - courte.length;
    }
    expect(plusLoin).toBeGreaterThan(0);
  });

  it("ne dit que des faits du résumé", () => {
    for (const brut of resume.towns) {
      const v = villeDuResume(brut);
      const annees = new Set([...v.masters.map((m) => m[0]), ...v.scourges.map((f) => f.year), v.refoundedYear, ...(resume.oldNames ?? []).map((n) => n[1])]);
      for (const [y] of memoireDeLaVille(resume, brut[0], espece(750))) expect(annees.has(y)).toBe(true);
    }
    expect(memoireDeLaVille(resume, "inconnue", [])).toEqual([]);
  });

  it("l'âge d'une personne calculée suit son espèce, le même à chaque visite", () => {
    const especes = [{ people: "c", name: "Elfe", lifespan: 750, adult: 150 }];
    for (let seed = 1; seed < 50; seed++) {
      const jeune = ageDeLOccupant({ people: "c", ageBand: "young", seed }, especes);
      const ancien = ageDeLOccupant({ people: "c", ageBand: "elder", seed }, especes);
      expect(ageDeLOccupant({ people: "c", ageBand: "elder", seed }, especes)).toBe(ancien);
      expect(jeune).toBeGreaterThanOrEqual(150);
      expect(ancien).toBeGreaterThan(500);
      expect(ancien).toBeLessThanOrEqual(750);
      expect(ageDeLOccupant({ people: null, ageBand: "elder", seed }, especes)).toBeLessThan(90);
    }
  });
});
