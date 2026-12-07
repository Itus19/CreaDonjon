import { describe, expect, it } from "vitest";
import { SeededRng } from "../dice/rng";
import { ACCROCHES, MOMENTS, accrocheDeLaGraine, choisirOuverture, faitsDOuverture, lireOuverture, momentDuJour, texteDOuverture } from "./ouverture";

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

describe("texteDOuverture — V3.2-213 : la mise en contexte écrite par le moteur", () => {
  it("dit le lieu, le moment et l'accroche à la deuxième personne, puis rend la main", () => {
    const accroche = ACCROCHES.find((a) => a.id === "reveil")!;
    const texte = texteDOuverture({ lieuNom: "Paignter", heure: 8, accroche });
    expect(texte.startsWith("Paignter, le matin, vers 8 h.")).toBe(true);
    expect(texte).toContain("Tu te réveilles dans une chambre louée à Paignter");
    expect(texte.endsWith("Que fais-tu ?")).toBe(true);
    expect(texte).not.toContain("{lieu}");
  });

  it("chaque accroche a son récit, sans « le personnage » ni accord genré", () => {
    for (const a of ACCROCHES) {
      expect(a.recit).toContain("{lieu}");
      expect(a.recit).not.toMatch(/le personnage/i);
      // Écriture épicène : aucun participe accordé au masculin ou au féminin pour « tu ».
      expect(a.recit).not.toMatch(/\b(fourbu|venu|mené|arrivé|seul)e?\b/);
    }
  });

  it("nomme le moment d'après l'heure", () => {
    expect([5, 8, 11].map(momentDuJour)).toEqual(["le matin", "le matin", "le matin"]);
    expect(momentDuJour(12)).toBe("à midi");
    expect(momentDuJour(15)).toBe("l'après-midi");
    expect(momentDuJour(19)).toBe("le soir");
    expect([22, 23, 0, 3].map(momentDuJour)).toEqual(["la nuit", "la nuit", "la nuit", "la nuit"]);
  });
});

describe("lireOuverture — le journal d'une ouverture, relu pour le fil", () => {
  it("lit le nom du lieu écrit par le moteur", () => {
    expect(lireOuverture({ source: "opening", opening: { location_id: "x", location_name: "Paignter", hour: 8, hook: "reveil" }, changes_text: [] })).toEqual({
      lieuNom: "Paignter",
      heure: 8,
      accroche: ACCROCHES.find((a) => a.id === "reveil"),
    });
  });

  it("une ouverture écrite avant V3.2-213 : le lieu se relit dans le premier fait", () => {
    const accroche = ACCROCHES.find((a) => a.id === "marche")!;
    const faits = faitsDOuverture({ lieu: { id: "x", name: "Port-Sablon" }, heure: 9, accroche });
    expect(lireOuverture({ source: "opening", opening: { location_id: "x", hour: 9, hook: "marche" }, changes_text: faits })?.lieuNom).toBe("Port-Sablon");
  });

  it("rien d'une ouverture : ni la source, ni une accroche connue", () => {
    expect(lireOuverture({ changes_text: [] })).toBeNull();
    expect(lireOuverture({ source: "opening", opening: { hour: 9, hook: "inconnue" } })).toBeNull();
  });
});
