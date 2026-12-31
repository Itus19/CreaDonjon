import { describe, expect, it } from "vitest";
import { figureDuResume, zHistorySummary } from "../../schemas/blocks/historySummary";
import { MONDE_ESSAI } from "./mondeEssai";
import { simulateHistory } from "./simulate";
import { RAISONS } from "../sieges";
import { blocDuCaractere, mobilesDeLaFigure, siegeDeLaFigure, vieDeFigure, type MondeDesVies } from "./viesDesFigures";

const mobile = { ...MONDE_ESSAI, personnes: "mobiles" as const };
const avant = simulateHistory(MONDE_ESSAI, { years: 400, instantane: true });
const apres = simulateHistory(mobile, { years: 400, instantane: true });
const resume = zHistorySummary.parse(JSON.parse(JSON.stringify(apres.summary)));
const m: MondeDesVies = { world: mobile, resume };
const tenues = (resume.figures ?? []).map(figureDuResume).flatMap((f) => {
  const siege = siegeDeLaFigure(f, m);
  return siege ? [{ f, siege }] : [];
});

describe("la vie d'une figure, remontée depuis les faits (V4-362)", () => {
  it("le réglage ne change ni l'histoire ni le monde : seulement les figures", () => {
    expect(apres.events).toEqual(avant.events);
    expect(apres.instantane).toEqual(avant.instantane);
    expect(apres.lineages).toEqual(avant.lineages);
    expect(avant.summary?.seats).toBeUndefined();
  });

  it("une vie va de la naissance à la mort, dans l'ordre, et ne perd aucun fait", () => {
    expect(tenues.length).toBeGreaterThan(0);
    for (const { f, siege } of tenues) {
      const vie = vieDeFigure(f, siege, m, []);
      const annees = vie.map((l) => l.year);
      expect(annees).toEqual([...annees].sort((a, b) => a - b));
      expect(annees[0]).toBe(f.birthYear);
      expect(annees.at(-1)!).toBeLessThanOrEqual(f.deathYear ?? resume.presentYear);
      for (const e of f.events) expect(annees).toContain(Number(e.split(":")[1]));
      expect(JSON.stringify(vie)).not.toMatch(/undefined|null|NaN/);
    }
  });

  it("la même page à chaque ouverture, et tout y reste réservé au MJ", () => {
    for (const { f, siege } of tenues) {
      expect(vieDeFigure(f, siege, m, [])).toEqual(vieDeFigure(f, siege, m, []));
      const bloc = blocDuCaractere(f, siege, m, []);
      expect(bloc).toEqual(blocDuCaractere(f, siege, m, []));
      expect(bloc.segments.every((s) => s.visibility.level === "gm")).toBe(true);
      expect(bloc.segments).toHaveLength(1 + mobilesDeLaFigure(f, siege, m).length);
    }
  });

  it("un monde dont l'histoire date d'avant ce réglage a aussi ses raisons, sans changer un nom", () => {
    const vieux = { world: mobile, resume: zHistorySummary.parse(JSON.parse(JSON.stringify(avant.summary))) };
    const general = (vieux.resume.figures ?? []).map(figureDuResume).find((f) => f.role === "general" && f.stateId !== null);
    expect(general).toBeDefined();
    const siege = siegeDeLaFigure(general!, vieux);
    expect(siege?.genre).toBe("command");
    expect(vieDeFigure(general!, siege!, vieux, [])[0]!.year).toBe(general!.birthYear);
  });

  it("V4-268 : quand la personne a vraiment décidé, sa page dit la raison que l'histoire a gardée", () => {
    const world = { ...MONDE_ESSAI, personnes: "decident" as const };
    const decide = zHistorySummary.parse(JSON.parse(JSON.stringify(simulateHistory(world, { years: 800 }).summary)));
    const vues = { world, resume: decide };
    expect(decide.decided!.length).toBeGreaterThan(0);
    const raisons = new Map((decide.figures ?? []).map(figureDuResume).flatMap((f) => {
      const siege = siegeDeLaFigure(f, vues);
      return siege ? mobilesDeLaFigure(f, siege, vues).map((x) => [x.eventId, x.mobile.raisons.true] as const) : [];
    }));
    for (const [id, rang] of decide.decided!) expect(raisons.get(id), id).toBe(RAISONS[rang]);
  });
});
