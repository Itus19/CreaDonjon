import { describe, expect, it } from "vitest";
import type { TimelineEntry } from "../../schemas/blocks/timeline";
import { houseTitle } from "./timeline";
import { accessionTitle, regnesDeLaFrise, rulerNameOfTitle, successionsApres } from "./apres";

const vis = { level: "gm" as const, scopeId: null };
const an = (year: number) => ({ year, month: null, day: null, precision: "year" as const, end: null, label: null });
const entree = (id: string, year: number, title: string, kind: TimelineEntry["kind"] = "custom"): TimelineEntry => ({ id, date: an(year), kind, title, summary: "", visibility: vis });

const etats = [
  { id: "s1", name: "Tarnelle" },
  { id: "s2", name: "Vel" },
];

const frise: TimelineEntry[] = [
  entree("history:house:orsel:s1", 900, houseTitle("Orsel"), "founding"),
  entree("history:house:dren:s2", 910, houseTitle("Dren"), "founding"),
  entree("history:ruler_death:s1:1", 930, "Fin du 1er règne de Tarnelle : Aldric Orsel", "death"),
  entree("history:ruler_death:s1:2", 960, "Fin du 2e règne de Tarnelle : Wenys Orsel", "death"),
  entree("history:house:calmont:s1", 960, houseTitle("Calmont"), "founding"),
  entree("history:usurpation:960:s1:calmont:orsel", 960, "La maison Calmont renverse la maison Orsel", "betrayal"),
];

describe("regnesDeLaFrise (V3.2-158)", () => {
  it("retrouve le règne en cours de chaque État : son numéro et sa maison", () => {
    const regnes = regnesDeLaFrise(frise, etats);
    expect(regnes.s1).toEqual({ stateId: "s1", ordinal: 3, houseId: "calmont", houseName: "Calmont", name: null });
    expect(regnes.s2).toEqual({ stateId: "s2", ordinal: 1, houseId: "dren", houseName: "Dren", name: null });
  });

  it("préfère les avènements d'après le présent, écrits par une absence précédente", () => {
    const apres = [...frise, entree("apres:succession:s1:4:calmont", 1010, accessionTitle("Isane Calmont", "Tarnelle"), "death")];
    expect(regnesDeLaFrise(apres, etats).s1).toEqual({ stateId: "s1", ordinal: 4, houseId: "calmont", houseName: "Calmont", name: "Isane Calmont" });
  });

  it("ignore un État sans maison connue", () => {
    expect(regnesDeLaFrise([], etats)).toEqual({});
  });
});

describe("accessionTitle et rulerNameOfTitle", () => {
  it("relit le nom écrit dans le titre", () => {
    expect(rulerNameOfTitle(accessionTitle("Wenys d'Orsel", "Tarnelle"))).toBe("Wenys d'Orsel");
    expect(rulerNameOfTitle("Autre chose")).toBeNull();
  });
});

describe("successionsApres", () => {
  const regnes = regnesDeLaFrise(frise, etats);
  const base = { regnes, etats, depuisAnnee: 1000, graine: 11, depuisJour: 5, maisons: ["Orsel", "Dren", "Calmont"] };

  it("est déterministe", () => {
    expect(successionsApres({ ...base, mois: 300 })).toEqual(successionsApres({ ...base, mois: 300 }));
  });

  it("fait se succéder des souverains sur vingt-cinq ans, dans l'ordre des années", () => {
    const toutes = Array.from({ length: 20 }, (_, i) => successionsApres({ ...base, graine: i + 1, mois: 300 }));
    // Deux États, une fin de règne sur vingt par an : environ deux successions et demie par tirage.
    expect(toutes.filter((t) => t.successions.length > 0).length).toBeGreaterThan(10);
    const r = toutes.find((t) => t.successions.length > 1)!;
    for (const s of r.successions) {
      expect(s.year).toBeGreaterThanOrEqual(1000);
      expect(s.year).toBeLessThan(1025);
    }
    const annees = r.successions.map((s) => s.year);
    expect(annees).toEqual([...annees].sort((a, b) => a - b));
  });

  it("chaîne les règnes : le suivant succède au précédent nommé, numéro après numéro", () => {
    let trouve = false;
    for (let graine = 1; graine < 60 && !trouve; graine++) {
      const r = successionsApres({ ...base, graine, mois: 300 });
      const deTarnelle = r.successions.filter((s) => s.stateId === "s1");
      if (deTarnelle.length < 2) continue;
      trouve = true;
      expect(deTarnelle[0]!.ordinal).toBe(4);
      expect(deTarnelle[1]!.ordinal).toBe(5);
      expect(deTarnelle[1]!.ancien).toBe(deTarnelle[0]!.nouveau);
      expect(r.regnes.s1!.ordinal).toBe(deTarnelle.at(-1)!.ordinal);
    }
    expect(trouve).toBe(true);
  });

  it("écrit une entrée de frise publique par avènement, et la maison neuve d'un usurpateur", () => {
    let usurpation = false;
    for (let graine = 1; graine < 200 && !usurpation; graine++) {
      const r = successionsApres({ ...base, graine, mois: 300 });
      const u = r.successions.find((s) => s.usurpation);
      if (!u) continue;
      usurpation = true;
      expect(u.maisonDechue).not.toBeNull();
      expect(r.entrees.some((e) => e.id === `apres:house:${u.houseId}:${u.stateId}`)).toBe(true);
      expect(["Orsel", "Dren", "Calmont"].map((n) => n.toLowerCase())).not.toContain(u.houseId);
    }
    expect(usurpation).toBe(true);
    const r = successionsApres({ ...base, mois: 300 });
    for (const s of r.successions) {
      const e = r.entrees.find((x) => x.id === `apres:succession:${s.stateId}:${s.ordinal}:${s.houseId}`);
      expect(e?.visibility.level).toBe("public");
      expect(rulerNameOfTitle(e!.title)).toBe(s.nouveau);
    }
  });

  it("un souverain mort en jeu cède la place cette année-là, sans changer le tirage des autres États (V4-220)", () => {
    const calme = Array.from({ length: 50 }, (_, i) => i + 1).find((graine) => successionsApres({ ...base, graine, mois: 12 }).successions.length === 0)!;
    const r = successionsApres({ ...base, graine: calme, mois: 12, morts: new Map([["s1", 1000]]) });
    expect(r.successions).toHaveLength(1);
    expect(r.entrees[0]!.date.year).toBe(1000);
    expect(r.regnes.s1!.ordinal).toBe(regnes.s1!.ordinal + 1);
    expect(r.regnes.s2).toEqual(regnes.s2);
  });
});
