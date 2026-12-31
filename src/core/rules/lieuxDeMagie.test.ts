import { describe, expect, it } from "vitest";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import { sourcesNaturelles } from "../nature/sourcesMagiques";
import type { AbstractWorld } from "../worldgen/world";
import { lecteurDeCompetences, type CatalogueDeCompetences } from "./competences";
import { effortDuSort, plafondDuSort } from "./composer";
import { contrecoupDuLieu, lecteurSurPlace, lieuDeMagie, partagerLesPoints, renfortDuLieu, renfortDuRituel, rituelDemande } from "./lieuxDeMagie";
import { MAGIE_D_ESSAI } from "./magieEssai";
import { heuresPour } from "./pratique";
import { nombresDeLaRecette, prixDuSort } from "./recettes";

const JEU: CatalogueDeCompetences = MAGIE_D_ESSAI.map((c) => (c.key === "e-tout" && c.magic?.kind === "element" ? { ...c, magic: { ...c.magic, thrives: "cursed" as const } } : c));
const lecteur = lecteurDeCompetences(JEU, { "i-harm": heuresPour(5), "e-feu": heuresPour(5), "e-tout": heuresPour(3) });
const site = (id: string) => ({ id, settlement: { biome: "taiga", population: 200, climate: { elevation_m: 100, coastal: false } } });
const world = { seed: 7, sites: Array.from({ length: 30 }, (_, i) => site(`s${i}`)), links: [], volcanoes: [] } as unknown as AbstractWorld;

describe("les lieux de magie", () => {
  const source = sourcesNaturelles(world)[0]!.siteId;
  const ailleurs = world.sites.find((s) => !sourcesNaturelles(world).some((x) => x.siteId === s.id))!.id;

  it("sur une source, le plafond monte de 2 et retombe en la quittant", () => {
    const boule = { cle: "boule", casting: { level: 4, school: "Evocation" as const, recipe: { cost: 7, skills: ["i-harm", "e-feu"] } } };
    const effort = (contree: string) => prixDuSort(JEU, lecteur, boule, 0, renfortDuLieu(lieuDeMagie({ world }, contree))).effort;
    expect(lieuDeMagie({ world }, source)).toEqual({ source: true, terre: null });
    expect(effort(source)).toEqual({ geste: "libre" });
    expect(effort(ailleurs)).toEqual({ geste: "forcer", de: 2, dd: 17 });
    expect(lieuDeMagie({ world }, ailleurs)).toBeNull();
  });
  it("une terre maudite porte l'élément qui s'en nourrit, et lui seul, et aggrave le contrecoup", () => {
    const history = { present: { hallows: [[ailleurs, 0, 900], ["s-sacree", 1, 950]] } } as unknown as HistorySummary;
    const maudite = lieuDeMagie({ world, history }, ailleurs);
    expect(maudite).toEqual({ source: false, terre: "cursed" });
    const l = lecteurSurPlace(JEU, lecteur, maudite);
    expect([plafondDuSort(l, ["i-harm", "e-tout"]), plafondDuSort(l, ["i-harm", "e-feu"])]).toEqual([5, 5]);
    expect(nombresDeLaRecette(l, ["i-harm", "e-tout"]).saveDc).toBe(nombresDeLaRecette(lecteur, ["i-harm", "e-tout"]).saveDc + 2);
    expect([contrecoupDuLieu(maudite), contrecoupDuLieu(null)]).toEqual([2, 0]);
    const sacree = lieuDeMagie({ world, history }, "s-sacree");
    expect(sacree?.terre).toBe("sacred");
    expect(lecteurSurPlace(JEU, lecteur, sacree)).toBe(lecteur);
  });
});

describe("le rituel", () => {
  it("quatre personnes relèvent le plafond de 2 ; un doublement entamé ne compte pas", () => {
    expect([1, 2, 3, 4, 8].map((n) => renfortDuRituel(n, 1))).toEqual([0, 1, 1, 2, 3]);
    expect(renfortDuRituel(4, 8)).toBe(5);
    expect(effortDuSort(7, 5 + renfortDuRituel(4, 1)).geste).toBe("libre");
  });
  it("les points se partagent, et qui a moins laisse le reste aux autres", () => {
    expect(partagerLesPoints(7, [10, 1, 10])).toEqual([3, 1, 3]);
    expect(partagerLesPoints(7, [3, 3])).toBeNull();
    expect(partagerLesPoints(0, [0])).toEqual([0]);
  });
  it("la phrase le demande, avec ses heures", () => {
    expect(rituelDemande("Je lance Boule de feu en rituel pendant quatre heures")).toEqual({ heures: 4 });
    expect(rituelDemande("je lance Boule de feu en rituel avec Mira")).toEqual({ heures: 1 });
    expect(rituelDemande("en rituel, 90 heures")).toEqual({ heures: 24 });
    expect(rituelDemande("je lance Boule de feu dans une heure")).toBeNull();
  });
});
