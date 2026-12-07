import { describe, expect, it } from "vitest";
import { ligneDeRoute, ROAD_INSTRUCTION } from "./recit";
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
