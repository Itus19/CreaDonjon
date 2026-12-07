import { describe, expect, it } from "vitest";
import { ligneDeRoute, resumeDuVoyage, ROAD_INSTRUCTION } from "./recit";
import type { Voyage } from "./route";

const voyage = (v: Partial<Voyage> = {}): Voyage => ({
  originSiteId: "a",
  destinationSiteId: "c",
  destinationName: "Ostral",
  moyen: "pied",
  troncons: [
    { from: "a", to: "b", toName: "Berton", kind: "road", km: 60, terrain: "forest", rythme: "normal", kmh: 4.8 },
    { from: "b", to: "c", toName: "Ostral", kind: "sea", km: 40, terrain: null, rythme: null, kmh: 3.2 },
  ],
  index: 0,
  kmFaits: 38.4,
  minutesCeJour: 480,
  derniereMarche: null,
  arret: "soir",
  ...v,
} as Voyage);

describe("V3.2-231 — la route dite à la narration", () => {
  it("dit le tronçon, le terrain, le rythme, ce qui reste et la halte", () => {
    expect(ligneDeRoute(voyage())).toBe(
      "Le personnage voyage vers Ostral : sur la route vers Berton, terrain : forêt, rythme normal. Il reste 62 km jusqu'à Ostral.\nLe jour de marche est fini : halte pour la nuit."
    );
  });

  it("en mer, dit le navire ; sur un imprévu, dit lequel", () => {
    const ligne = ligneDeRoute(voyage({ index: 1, kmFaits: 10, arret: "imprevu", imprevu: { key: "tempete", genre: "intemperie", seed: 1 } }));
    expect(ligne).toContain("en mer, à bord d'un navire, vers Ostral");
    expect(ligne).toContain("Une tempête se lève");
  });

  it("la consigne interdit d'inventer arrivée, durée ou incident", () => {
    expect(ROAD_INSTRUCTION).toContain("N'annonce jamais une arrivée, une durée");
  });
});

describe("V3.2-230 — le résumé pour l'écran", () => {
  it("km restants et jours : la marche à 8 h par jour, la mer jour et nuit", () => {
    // 21,6 km de route à 4,8 km/h (4,5 h) + 40 km de mer à 3,2 km/h (12,5 h) : 0,56 + 0,52 jour, soit 2 jours entamés.
    expect(resumeDuVoyage(voyage())).toEqual({ destinationName: "Ostral", kmRestants: 62, joursRestants: 2, moyen: "pied" });
  });
});
