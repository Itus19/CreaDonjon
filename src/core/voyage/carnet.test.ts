import { describe, expect, it } from "vitest";
import { bilanDuVoyage, lignesDuCarnet, noterLaRoute, tempsDuJour } from "./carnet";
import { JOURNEES_AU_CARNET, zJourneeDeRoute, type JourneeDeRoute } from "./etat";

const j = (jour: number, plus: Partial<JourneeDeRoute> = {}): JourneeDeRoute => ({ jour, minutes: 480, terrain: "forest", temps: "beau", ...plus });

describe("le carnet de route (V4-315)", () => {
  it("deux pas du même jour font une ligne : les heures s'ajoutent, le pire temps et le plus fort souvenir restent", () => {
    const c = noterLaRoute(noterLaRoute([], j(4, { minutes: 120, marque: "brigands" })), j(4, { minutes: 300, temps: "pluie", marque: "intemperie", terrain: "hill" }));
    expect(c).toEqual([{ jour: 4, minutes: 420, terrain: "hill", temps: "pluie", marque: "brigands" }]);
  });

  it("dix jours : la durée, le temps qui a dominé, le jour marquant, et une ligne par jour", () => {
    const carnet = Array.from({ length: 10 }, (_, i) => j(12 + i, { temps: i < 6 ? "pluie" : "beau", ...(i === 5 ? { marque: "brigands" } : i === 2 ? { marque: "marchands" } : {}) }));
    expect(bilanDuVoyage(carnet, 21)).toEqual({ jours: 10, temps: "pluie", marquant: { rang: 6, quoi: "des brigands en travers du chemin" } });
    const lignes = lignesDuCarnet(carnet);
    expect(lignes).toHaveLength(10);
    expect(lignes[5]).toBe("Jour 6 : 8 h, forêt, pluie ; des brigands en travers du chemin.");
  });

  it("un voyage sans fin garde son premier jour et ses derniers", () => {
    let c: JourneeDeRoute[] = [];
    for (let i = 0; i < 120; i++) c = noterLaRoute(c, j(i));
    expect(c).toHaveLength(JOURNEES_AU_CARNET);
    expect([c[0]!.jour, c.at(-1)!.jour]).toEqual([0, 119]);
    expect(c.every((x) => zJourneeDeRoute.safeParse(x).success)).toBe(true);
  });

  it("un voyage commencé avant le carnet n'a pas de bilan ; le ciel se range en quatre temps", () => {
    expect(bilanDuVoyage([], 3)).toBeNull();
    expect(tempsDuJour({ precipitation: "snow", sky: "clear", fog: false })).toBe("neige");
    expect(tempsDuJour({ precipitation: "drizzle", sky: "clear", fog: false })).toBe("pluie");
    expect(tempsDuJour({ precipitation: "none", sky: "clear", fog: true })).toBe("gris");
    expect(tempsDuJour({ precipitation: "none", sky: "hazy", fog: false })).toBe("beau");
  });
});
