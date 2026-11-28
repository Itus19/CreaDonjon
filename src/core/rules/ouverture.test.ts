import { describe, expect, it } from "vitest";
import { SeededRng } from "../dice/rng";
import { ACCROCHES, MOMENTS, accrocheDeLaGraine, choisirOuverture, faitsDOuverture } from "./ouverture";

const lieux = [
  { id: "a", name: "Gué-aux-Corbeaux" },
  { id: "b", name: "Port-Sablon" },
];

describe("ACCROCHES — la table d'ouverture", () => {
  it("en compte une dizaine, aux identifiants uniques et aux heures valides", () => {
    expect(ACCROCHES.length).toBeGreaterThanOrEqual(10);
    expect(new Set(ACCROCHES.map((a) => a.id)).size).toBe(ACCROCHES.length);
    for (const a of ACCROCHES) {
      expect(a.heure).toBeGreaterThanOrEqual(0);
      expect(a.heure).toBeLessThan(24);
      expect(a.fait).toContain("{lieu}");
    }
  });
});

describe("accrocheDeLaGraine", () => {
  it("même graine, même accroche ; la graine 0 n'en impose aucune", () => {
    expect(accrocheDeLaGraine(12345)).toBe(accrocheDeLaGraine(12345));
    expect(accrocheDeLaGraine(0)).toBeNull();
  });

  it("deux graines différentes ne donnent pas toujours la même", () => {
    const vues = new Set(Array.from({ length: 40 }, (_, i) => accrocheDeLaGraine(i + 1)));
    expect(vues.size).toBeGreaterThan(3);
  });
});

describe("choisirOuverture — le moteur fixe le lieu, l'heure et l'accroche", () => {
  it("respecte un choix explicite", () => {
    const o = choisirOuverture({ lieux, lieuId: "b", moment: "soir", accrocheId: "reveil", graine: 0, rng: new SeededRng(1) });
    expect(o).toEqual({ lieu: lieux[1], heure: MOMENTS.soir, accroche: ACCROCHES.find((a) => a.id === "reveil") });
  });

  it("au hasard : un lieu du monde, l'heure de l'accroche, l'accroche de la graine", () => {
    const o = choisirOuverture({ lieux, lieuId: null, moment: "accroche", accrocheId: null, graine: 777, rng: new SeededRng(3) });
    expect(o && lieux.map((l) => l.id)).toContain(o?.lieu.id);
    expect(o?.accroche.id).toBe(accrocheDeLaGraine(777));
    expect(o?.heure).toBe(o?.accroche.heure);
  });

  it("un lieu inconnu ou un monde sans lieu : pas d'ouverture possible", () => {
    expect(choisirOuverture({ lieux, lieuId: "zz", moment: "matin", accrocheId: null, graine: 0, rng: new SeededRng(1) })).toBeNull();
    expect(choisirOuverture({ lieux: [], lieuId: null, moment: "matin", accrocheId: null, graine: 0, rng: new SeededRng(1) })).toBeNull();
  });

  it("une accroche inconnue retombe sur le tirage", () => {
    const o = choisirOuverture({ lieux, lieuId: "a", moment: "matin", accrocheId: "nimporte", graine: 0, rng: new SeededRng(5) });
    expect(ACCROCHES).toContain(o?.accroche);
  });
});

describe("faitsDOuverture — ce que le journal porte et que la narration cite", () => {
  it("porte le lieu, l'heure et l'accroche", () => {
    const accroche = ACCROCHES.find((a) => a.id === "arrivee")!;
    const faits = faitsDOuverture({ lieu: lieux[0], heure: 17, accroche });
    const texte = faits.join(" ");
    expect(texte).toContain("Gué-aux-Corbeaux");
    expect(texte).toContain("17 h");
    expect(texte).toContain(accroche.titre);
    expect(texte).not.toContain("{lieu}");
  });
});
