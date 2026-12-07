import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../worldgen/history/mondeEssai";
import { demiTourEcrit, moyenEcrit } from "./depart";
import { changerDeMoyen, changerDeRythme, demiTour, nouveauCap } from "./detour";
import { itineraire } from "./itineraire";
import { ouvrirVoyage, type Voyage } from "./route";
import { vitesseDuMoyen } from "./vitesse";

const noms = new Map(MONDE_ESSAI.sites.map((s) => [s.id, s.name]));
const options = { rythme: "normal" as const, moyen: "pied" as const, mer: false };

function enRoute(kmFaits: number, index = 0): Voyage {
  const it = itineraire(MONDE_ESSAI, "v-hornver", "v-ostral", options);
  if (!it.ok) throw new Error("carte d'essai");
  return { ...ouvrirVoyage({ itineraire: it, originSiteId: "v-hornver", destinationName: "Ostral", names: noms, moyen: "pied" }), index, kmFaits, arret: "soir" };
}

describe("V3.2-235 — demi-tour", () => {
  it("revient vers le dernier lieu passé, sur le même tronçon pris à l'envers", () => {
    const r = demiTour(enRoute(40), noms);
    if (!("voyage" in r)) throw new Error("attendu un voyage");
    expect(r.voyage.destinationSiteId).toBe("v-hornver");
    expect(r.voyage.troncons).toHaveLength(1);
    expect(r.voyage.troncons[0].to).toBe("v-hornver");
    expect(r.voyage.kmFaits).toBe(20); // 60 km de route, 40 faits : 40 à refaire
    expect(r.voyage.arret).toBeNull();
  });

  it("à une étape, le voyage s'arrête sur place", () => {
    expect(demiTour(enRoute(0, 1), noms)).toEqual({ surPlace: "v-berton" });
  });
});

describe("nouveau cap", () => {
  it("prend le plus court depuis où l'on est : en avant vers Pellemont", () => {
    const r = nouveauCap(enRoute(40), { world: MONDE_ESSAI, destinationSiteId: "v-pellemont", destinationName: "Pellemont", options, names: noms });
    if (!("voyage" in r)) throw new Error("attendu un voyage");
    expect(r.voyage.troncons.map((t) => t.to)).toEqual(["v-berton", "v-pellemont"]);
    expect(r.voyage.kmFaits).toBe(40);
  });

  it("ou en arrière, quand c'est plus court : retour à Hornver depuis 10 km", () => {
    const r = nouveauCap(enRoute(10), { world: MONDE_ESSAI, destinationSiteId: "v-hornver", destinationName: "Hornver", options, names: noms });
    if (!("voyage" in r)) throw new Error("attendu un voyage");
    expect(r.voyage.troncons.map((t) => t.to)).toEqual(["v-hornver"]);
    expect(r.voyage.kmFaits).toBe(50);
  });

  it("refuse la même destination", () => {
    expect(nouveauCap(enRoute(10), { world: MONDE_ESSAI, destinationSiteId: "v-ostral", destinationName: "Ostral", options, names: noms })).toEqual({ refus: "meme_cap" });
  });
});

describe("moyen et rythme", () => {
  it("à cheval, les tronçons restants vont à la vitesse de la monture, bornée par le terrain", () => {
    const r = changerDeMoyen(enRoute(10, 1), "monture", null);
    if (!("voyage" in r)) throw new Error("attendu un voyage");
    expect(r.voyage.troncons[0]).toEqual(enRoute(10, 1).troncons[0]); // déjà passé
    expect(r.voyage.troncons[2].kmh).toBeCloseTo(vitesseDuMoyen(r.voyage.troncons[2].rythme ?? "normal", "monture"));
    expect(r.voyage.troncons[2].kmh).toBeGreaterThan(enRoute(10, 1).troncons[2].kmh);
  });

  it("presser le pas monte le rythme, sauf où le terrain l'interdit", () => {
    const v = changerDeRythme(enRoute(10), "fast");
    expect(v.troncons[0].rythme).toBe("fast");
  });
});

describe("ce que le joueur écrit en route", () => {
  it("lit le demi-tour et la descente de cheval", () => {
    expect(demiTourEcrit("Je fais demi-tour.")).toBe(true);
    expect(demiTourEcrit("Je rebrousse chemin vers le gué")).toBe(true);
    expect(demiTourEcrit("J'annule le voyage")).toBe(true);
    expect(demiTourEcrit("Je fais le tour du campement")).toBe(false);
    expect(moyenEcrit("Je descends de cheval et continue à pied")).toBe("pied");
    expect(moyenEcrit("je monte à cheval")).toBe("monture");
  });
});
