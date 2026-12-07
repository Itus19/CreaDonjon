import { describe, expect, it } from "vitest";
import { decouperEnTours, type EtapeMesuree } from "./etapes";

const etape = (cadre: string, tour: number, nom: string, debut: number, ms: number): EtapeMesuree => ({ cadre, tour, etape: nom, debut, ms });

describe("decouperEnTours (V3.2-246)", () => {
  it("range chaque requête dans la fenêtre de l'étape du cadre principal, et compte la part de l'IA", () => {
    const etapes = [
      etape("tour", 1, "avant le tour", 0, 100),
      etape("tour", 1, "playTurn", 100, 400),
      etape("playTurn", 2, "résolution (executeIntent)", 100, 150),
      etape("tour", 1, "narration (contexte et IA)", 500, 3000),
      etape("ia", 3, "solo_narration", 700, 2500),
    ];
    const requetes = [
      { debut: 10, ms: 40, chemin: "/rest/v1/worlds" },
      { debut: 60, ms: 30, chemin: "/rest/v1/campaigns" },
      { debut: 120, ms: 50, chemin: "/rest/v1/entities" },
      { debut: 600, ms: 80, chemin: "/rest/v1/session_events" },
      { debut: 9999, ms: 10, chemin: "/rest/v1/hors_du_tour" },
    ];
    const [t] = decouperEnTours(etapes, requetes);
    expect(t.cadre).toBe("tour");
    expect(t.totalMs).toBe(3500);
    expect(t.iaMs).toBe(2500);
    expect(t.base.requetes).toBe(4);
    const avant = t.lignes.find((l) => l.etape === "avant le tour")!;
    expect(avant.requetes).toBe(2);
    expect(avant.baseMs).toBe(70);
    const sous = t.lignes.find((l) => l.etape === "résolution (executeIntent)")!;
    expect(sous.profondeur).toBe(1);
    expect(sous.requetes).toBe(1);
  });

  it("deux tours successifs restent séparés, et un cadre secondaire seul n'ouvre pas de tour", () => {
    const etapes = [
      etape("tour", 1, "fin", 0, 100),
      etape("ia", 2, "solo_classify", 1000, 50),
      etape("encaisser", 3, "fin", 2000, 200),
    ];
    const tours = decouperEnTours(etapes, []);
    expect(tours.map((t) => t.cadre)).toEqual(["tour", "encaisser"]);
    expect(tours[0].iaMs).toBe(0);
  });
});
