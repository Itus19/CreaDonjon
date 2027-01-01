import { describe, expect, it } from "vitest";
import { simulateHistory } from "../simulate";
import { MONDE_ESSAI } from "../mondeEssai";
import { etatDuResume, villeDuResume, zHistorySummary } from "../../../schemas/blocks/historySummary";
import { zGeneratedWorldBlockData } from "../../../schemas/blocks/generatedWorld";
import { GENRES_DE_BANDE } from "../../bandes";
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

  it("part dans le bloc generated_world du monde, qui reste valide ; son présent part dans la saison (V4-285)", () => {
    const exp = worldToExport(MONDE_ESSAI, { name: "Essai", chronicle: c });
    const bloc = exp.blocks.find((b) => b.blockType === "generated_world")!;
    const data = zGeneratedWorldBlockData.parse(bloc.data);
    const { present, ...sansPresent } = resume;
    expect(data.history).toEqual(sansPresent);
    expect((exp.blocks.find((b) => b.blockType === "world_season")!.data as { present?: unknown }).present).toEqual(present);
  });

  it("garde le présent (V3.2-195) : villes de la carte touchées, États vivants, toutes les régions", () => {
    const present = resume.present!;
    const vivants = new Set(resume.states.map(etatDuResume).filter((e) => e.endYear === null).map((e) => e.stateId));
    for (const [, famine, epidemie, refugies] of present.towns) expect(famine !== null || epidemie !== null || refugies > 0).toBe(true);
    for (const [id] of present.states) expect(vivants.has(id)).toBe(true);
    for (const [, famine] of present.towns) if (famine) expect(famine[1] === null || famine[1] >= resume.presentYear - 2).toBe(true);
    expect(present.regions.length).toBeGreaterThan(0);
  });

  it("V4-289 : dit ce que prend chaque bande qui pille, et jamais un embargo entre deux États en guerre", () => {
    // La première graine dont l'histoire laisse une bande en route : cherchée, parce qu'un réglage de l'histoire la change (V5-64).
    const presentDe = (seed: number) => simulateHistory({ ...MONDE_ESSAI, seed }, { years: 1_500 }).summary!.present!;
    let present = presentDe(1);
    for (let seed = 2; seed <= 60 && !present.bands?.length; seed++) present = presentDe(seed);
    const parts = new Map(present.tolls ?? []);
    for (const [id, genre] of present.bands ?? []) {
      expect(parts.has(id)).toBe(GENRES_DE_BANDE[genre] !== "mercenaires");
      if (parts.has(id)) expect(parts.get(id)).toBeLessThanOrEqual(30);
    }
    expect(present.bands?.length).toBeGreaterThan(0);
    const vivants = new Set(present.states.map(([id]) => id));
    for (const [a, b] of present.embargoes ?? []) {
      expect(vivants.has(a) && vivants.has(b)).toBe(true);
      expect((present.wars ?? []).some(([x, y]) => (x.includes(a) && y.includes(b)) || (x.includes(b) && y.includes(a)))).toBe(false);
    }
  });

  it("V4-84 : garde les guerres en cours par camps, deux camps disjoints d'États connus", () => {
    const enGuerre = { ...MONDE_ESSAI, anchors: [{ ...MONDE_ESSAI.anchors[0], startYear: 350, endYear: null }] };
    const present = simulateHistory(enGuerre, { years: 1_500 }).summary!.present!;
    expect(present.wars?.length).toBeGreaterThan(0);
    const connus = new Set(enGuerre.states.map((s) => s.id));
    for (const [attaquants, defenseurs, prises] of present.wars ?? []) {
      expect(attaquants.length).toBeGreaterThan(0);
      expect(defenseurs.length).toBeGreaterThan(0);
      for (const id of [...attaquants, ...defenseurs]) expect(connus.has(id)).toBe(true);
      expect(attaquants.some((id) => defenseurs.includes(id))).toBe(false);
      for (const id of prises) expect(enGuerre.sites.some((s) => s.id === id)).toBe(true);
    }
    expect(present.wars?.[0].slice(0, 2)).toEqual([["s-vriia"], ["s-grania"]]);
  });
});
