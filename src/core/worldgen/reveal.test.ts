import { describe, expect, it } from "vitest";
import { carteProche, lieuxNommes, royaumesNommesParLesRuines, ruinesAPortee, sitesWithinKm, sitesToReveal } from "./reveal";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import { MONDE_ESSAI } from "./history/mondeEssai";

// Liens du monde d'essai : Hornver –60– Berton –85– Pellemont –40– Ostral –70– Gué-Salé
describe("sitesWithinKm", () => {
  it("mesure la distance par les liens, la ville de départ à 0", () => {
    expect(sitesWithinKm(MONDE_ESSAI, "v-pellemont", 100)).toEqual([
      { siteId: "v-pellemont", km: 0 },
      { siteId: "v-ostral", km: 40 },
      { siteId: "v-berton", km: 85 },
    ]);
  });

  it("additionne les tronçons d'un chemin et prend le plus court", () => {
    const loin = sitesWithinKm(MONDE_ESSAI, "v-hornver", 1000);
    expect(loin.find((s) => s.siteId === "v-gue-sale")?.km).toBe(255);
    const raccourci = { ...MONDE_ESSAI, links: [...MONDE_ESSAI.links, { a: "v-hornver", b: "v-ostral", distanceKm: 100, kind: "sea" as const }] };
    expect(sitesWithinKm(raccourci, "v-hornver", 1000).find((s) => s.siteId === "v-gue-sale")?.km).toBe(170);
  });

  it("rend seulement la ville de départ quand le rayon est nul", () => {
    expect(sitesWithinKm(MONDE_ESSAI, "v-berton", 0)).toEqual([{ siteId: "v-berton", km: 0 }]);
  });

  it("refuse une ville inconnue ou un rayon négatif", () => {
    expect(() => sitesWithinKm(MONDE_ESSAI, "v-nulle-part", 10)).toThrow(RangeError);
    expect(() => sitesWithinKm(MONDE_ESSAI, "v-berton", -1)).toThrow(RangeError);
  });
});

describe("sitesToReveal", () => {
  it("écarte les villes qui ont déjà leur page et borne le nombre, les plus proches d'abord", () => {
    const placed = new Set(["v-ostral"]);
    expect(sitesToReveal(MONDE_ESSAI, "v-pellemont", { radiusKm: 200, placed, max: 2 })).toEqual(["v-pellemont", "v-berton"]);
  });
});

describe("carteProche et lieuxNommes (V3.2-155)", () => {
  it("garde les lieux à portée de nom, sans la ville de départ, avec leur page quand elle existe", () => {
    expect(carteProche(MONDE_ESSAI, "v-pellemont", new Map([["v-ostral", "page-ostral"]]))).toEqual([
      { siteId: "v-ostral", name: "Ostral", entityId: "page-ostral" },
      { siteId: "v-berton", name: "Berton" },
    ]);
    // Gué-Salé est à 110 km par la route : hors de portée de nom.
  });

  it("trouve un lieu nommé en mot entier, sans accents ni casse", () => {
    const lieux = [
      { siteId: "v-gue-sale", name: "Gué-Salé" },
      { siteId: "v-berton", name: "Berton" },
    ];
    expect(lieuxNommes("Je pars vers gue-sale avant la nuit", lieux).map((l) => l.siteId)).toEqual(["v-gue-sale"]);
    expect(lieuxNommes("Les Bertonnais sont là", lieux)).toEqual([]);
    expect(lieuxNommes("Direction Berton.", lieux).map((l) => l.siteId)).toEqual(["v-berton"]);
  });
});

describe("ruinesAPortee et royaumesNommesParLesRuines (V3.2-194)", () => {
  const history: HistorySummary = {
    __v: 1,
    startYear: 0,
    presentYear: 1000,
    climate: { globalAnomalyC: 0, centuryTrendC: 0 },
    towns: [],
    states: [
      ["s-grania", "Grania", null, null, null, [], [null, 0], []],
      ["x-ancien", "Royaume d'Ancien", 10, 300, "effondrement", [[10, "f-a"]], [100, 2], ["f-a"]],
      ["x-vivant", "Vivant", 500, null, null, [[500, "v-ostral"]], [600, 1], []],
    ],
    ruins: [
      ["f-a", "Vieille-Tour", ["v-pellemont", 10], 10, 300, "famine", "x-ancien"],
      ["f-b", "Loin", ["v-gue-sale", 5], 20, 400, "guerre", "x-ancien"],
      ["f-c", "Près", ["v-pellemont", 2], 20, 400, "exode", "s-grania"],
    ],
    grudges: [],
  };

  it("place une ruine hors carte par sa ville la plus proche, la plus proche d'abord", () => {
    expect(ruinesAPortee(MONDE_ESSAI, history, "v-pellemont", { radiusKm: 30, placed: new Set(), max: 10 })).toEqual(["f-c", "f-a"]);
    // Ostral est à 40 km de Pellemont : Vieille-Tour (Pellemont + 10) est à 50 km d'Ostral.
    expect(ruinesAPortee(MONDE_ESSAI, history, "v-ostral", { radiusKm: 45, placed: new Set(), max: 10 })).toEqual(["f-c"]);
    expect(ruinesAPortee(MONDE_ESSAI, history, "v-pellemont", { radiusKm: 30, placed: new Set(["f-c"]), max: 10 })).toEqual(["f-a"]);
  });

  it("une ruine nomme le royaume disparu qui la tenait, jamais un État de la carte ni un État vivant", () => {
    expect(royaumesNommesParLesRuines(MONDE_ESSAI, history, ["f-a", "f-b", "f-c"])).toEqual(["x-ancien"]);
    expect(royaumesNommesParLesRuines(MONDE_ESSAI, history, ["f-c"])).toEqual([]);
  });
});
