import { describe, expect, it } from "vitest";
import { lignesDuMobile } from "@/src/i18n/mobilesFr";
import { DECISIONS, decisionDuFait, mobileDe, RAISONS } from "./mobiles";
import { AMBITIONS } from "./sieges";

const p = { graine: 3, eventId: "war_end:820:s-1+s-2", annee: 820, aujourdhui: 1_000, decision: "war" as const, siege: { poles: [6, 0, -5, 5], defaite: 801 }, ambition: "avenge" as const };

describe("le mobile après coup (V4-362)", () => {
  it("rend quatre versions : la plus forte pour vraie, la plus honorable au pouvoir, la plus basse à l'adversaire", () => {
    const m = mobileDe(p);
    expect(m.raisons).toEqual({ true: "avenge", power: "kin", rival: "gain", tale: "avenge" });
    expect(m).toEqual(mobileDe(p));
  });

  it("la légende attend deux générations, et décale alors l'année", () => {
    expect(mobileDe({ ...p, aujourdhui: 850 }).legende).toBeNull();
    expect(Math.abs(mobileDe(p).legende!.decalage)).toBeGreaterThanOrEqual(5);
  });

  it("on ne venge que ce qu'on a perdu", () => {
    expect(mobileDe({ ...p, siege: { ...p.siege, defaite: null } }).raisons.true).not.toBe("avenge");
  });

  it("toute personne a une raison dicible pour toute décision", () => {
    for (const decision of DECISIONS) for (const ambition of AMBITIONS) for (const v of [-8, 0, 8]) {
      const m = mobileDe({ ...p, decision, ambition, siege: { poles: [v, -v, v, 0], defaite: null } });
      for (const r of Object.values(m.raisons)) expect(RAISONS).toContain(r);
      const lignes = lignesDuMobile(m, { annee: 820, dieu: "Tresey" });
      expect(lignes.map((l) => l.version)).toEqual(["true", "power", "rival", "tale"]);
      for (const l of lignes) expect(l.texte).not.toMatch(/undefined|null/);
    }
  });

  it("sait quels faits se décident", () => {
    expect(decisionDuFait("state_birth:500:s-1", "chef")).toBe("secession");
    expect(decisionDuFait("epidemic:500:b-1", "heros")).toBeNull();
  });
});
