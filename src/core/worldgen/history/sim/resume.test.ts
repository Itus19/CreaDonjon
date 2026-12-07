import { describe, expect, it } from "vitest";
import { simulateHistory } from "../simulate";
import { MONDE_ESSAI } from "../mondeEssai";
import { etatDuResume, villeDuResume, zHistorySummary } from "../../../schemas/blocks/historySummary";
import { zGeneratedWorldBlockData } from "../../../schemas/blocks/generatedWorld";
import { worldToExport } from "../../toWorldExport";

describe("le résumé compact de l'histoire (V3.2-193)", () => {
  const c = simulateHistory(MONDE_ESSAI, { years: 1_500 });
  const resume = c.summary!;

  it("se valide par Zod et ne tire aucun dé", () => {
    expect(() => zHistorySummary.parse(resume)).not.toThrow();
    expect(simulateHistory(MONDE_ESSAI, { years: 1_500 }).summary).toEqual(resume);
  });

  it("donne à chaque ville ses maîtres successifs dans l'ordre, et à chaque ruine son abandon", () => {
    for (const v of resume.towns.map(villeDuResume)) {
      const annees = v.masters.map(([a]) => a);
      expect([...annees].sort((a, b) => a - b)).toEqual(annees);
      expect(v.peakPopulation).toBeGreaterThanOrEqual(0);
    }
    for (const r of resume.ruins) expect(r[4]).toBeGreaterThanOrEqual(r[3] ?? -Infinity);
  });

  it("garde la liste des villes au sommet pour les seuls royaumes disparus", () => {
    for (const e of resume.states.map(etatDuResume)) if (e.endYear === null) expect(e.peakSiteIds).toEqual([]);
    expect(resume.states.length).toBeGreaterThanOrEqual(MONDE_ESSAI.states.length);
  });

  it("part dans le bloc generated_world du monde, qui reste valide", () => {
    const exp = worldToExport(MONDE_ESSAI, { name: "Essai", chronicle: c });
    const bloc = exp.blocks.find((b) => b.blockType === "generated_world")!;
    const data = zGeneratedWorldBlockData.parse(bloc.data);
    expect(data.history).toEqual(resume);
  });

  it("garde le présent (V3.2-195) : villes de la carte touchées, États vivants, toutes les régions", () => {
    const present = resume.present!;
    const vivants = new Set(resume.states.map(etatDuResume).filter((e) => e.endYear === null).map((e) => e.stateId));
    for (const [, famine, epidemie, refugies] of present.towns) expect(famine !== null || epidemie !== null || refugies > 0).toBe(true);
    for (const [id] of present.states) expect(vivants.has(id)).toBe(true);
    for (const [, famine] of present.towns) if (famine) expect(famine[1] === null || famine[1] >= resume.presentYear - 2).toBe(true);
    expect(present.regions.length).toBeGreaterThan(0);
  });
});
