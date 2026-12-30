import { describe, expect, it } from "vitest";
import { secretDesTraces } from "../rules/sceneLife";
import type { SceneState } from "../rules/scene";
import { estUneLoiDeFamille } from "./parente";
import { LOIS_DU_TRAVAIL } from "./lois";
import { CLES_DE_TRACES, CRISES, REPONSES, TRACES, usagesDesTraces, type TracePresente } from "./reponses";

const trace = (key: TracePresente["key"]): TracePresente => ({ key, since: 100, crisis: "famine", borrowed: false });

describe("le catalogue des réponses (V4-36)", () => {
  it("chaque crise a de quatre à dix réponses, toutes différentes, de trois familles au moins", () => {
    for (const crise of CRISES) {
      const cles = REPONSES[crise].map((r) => r.trace);
      expect(cles.length, crise).toBeGreaterThanOrEqual(4);
      expect(cles.length, crise).toBeLessThanOrEqual(10);
      expect(new Set(cles).size, crise).toBe(cles.length);
      expect(new Set(cles.map((k) => TRACES[k].famille)).size, crise).toBeGreaterThanOrEqual(3);
    }
  });

  it("chaque trace naît d'une crise au moins, sauf les lois de famille (V4-330) et du travail (V4-333), qu'on réclame, et ne chasse que des traces qui existent", () => {
    const nees = new Set(CRISES.flatMap((c) => REPONSES[c].map((r) => r.trace)));
    for (const k of CLES_DE_TRACES) {
      expect(nees.has(k), k).toBe(!estUneLoiDeFamille(k) && !LOIS_DU_TRAVAIL.includes(k));
      for (const autre of TRACES[k].chasse ?? []) expect(CLES_DE_TRACES, `${k} chasse ${autre}`).toContain(autre);
    }
  });

  it("le récit ne reçoit un contenu dur que si la partie le permet, et quatre usages au plus", () => {
    const traces = [trace("cannibalism"), trace("quarantine")];
    expect(usagesDesTraces(traces, false)).toEqual(["À la première fièvre, on y ferme les portes et on isole les malades."]);
    expect(usagesDesTraces(traces, true)).toHaveLength(2);
    expect(usagesDesTraces(CLES_DE_TRACES.map(trace), true)).toHaveLength(4);
  });

  it("dans la scène : la ville du lieu seulement", () => {
    const scene = { locationId: "auberge", life: { locationId: "auberge", settlement: { history_present: { traces: [trace("cannibalism"), trace("water_law")] } } } } as unknown as SceneState;
    expect(secretDesTraces(scene, false)[0].text).toContain("L'eau y est comptée");
    expect(secretDesTraces(scene, false)[0].text).not.toContain("mangé");
    expect(secretDesTraces({ ...scene, locationId: "foret" } as SceneState, true)).toEqual([]);
    expect(secretDesTraces(null, true)).toEqual([]);
  });
});
