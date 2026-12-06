import { describe, expect, it } from "vitest";
import { batimentsDesLieux, espacesDesRues } from "./lieuxDuPlan";
import { planDeVille } from "./planDeVille";
import { vueDeVilleConnue, type LieuDeVille } from "./vueDeVille";

/** V3.2-132 — ce que la personne qui joue voit du plan de ville : seulement ce qu'elle a découvert. */

const plan = planDeVille({ seed: 21, population: 8_000, townFeatures: { walls: true, plaza: true, temple: true } });
const lieux: LieuDeVille[] = [
  { id: "temple", name: "Temple de l'Aube", type: "temple" },
  { id: "chaudron", name: "Auberge du Chaudron", type: "inn" },
  { id: "repaire", name: "Repaire des Voleurs", type: null },
];
const batiments = batimentsDesLieux(plan, lieux, 21);

describe("vueDeVilleConnue", () => {
  it("un bâtiment non découvert n'est jamais dans la vue, ni sa forme ni son nom", () => {
    const vue = vueDeVilleConnue({ plan, lieux, batiments, decouverts: new Set(["chaudron"]), ici: null });
    expect(vue.buildings.map((b) => b.placeId)).toEqual(["chaudron"]);
    const texte = JSON.stringify(vue);
    expect(texte).not.toContain("Repaire");
    expect(texte).not.toContain("Temple de l'Aube");
    // Aucun autre bâtiment du plan, anonyme ou non, ne part.
    const formeDuRepaire = plan.wards[batiments.get("repaire")!.ward]!.buildings[batiments.get("repaire")!.building]!;
    expect(texte).not.toContain(JSON.stringify(formeDuRepaire));
  });

  it("seules les rues devant un bâtiment connu sont dessinées ; la muraille et la place se voient de la ville", () => {
    const rien = vueDeVilleConnue({ plan, lieux, batiments, decouverts: new Set(), ici: null });
    expect(rien.streets).toHaveLength(0);
    expect(rien.buildings).toHaveLength(0);
    expect(rien.wall).not.toBeNull();
    expect(rien.plaza).not.toBeNull();
    const un = vueDeVilleConnue({ plan, lieux, batiments, decouverts: new Set(["chaudron"]), ici: null });
    expect(un.streets.length).toBe(1);
    expect(espacesDesRues(plan).map((e) => e.id)).toContain(un.streets[0]!.id);
  });

  it("le lieu où l'on est se voit, même pas encore découvert, et il est marqué", () => {
    const vue = vueDeVilleConnue({ plan, lieux, batiments, decouverts: new Set(), ici: "temple" });
    expect(vue.buildings).toEqual([expect.objectContaining({ placeId: "temple", here: true, name: "Temple de l'Aube" })]);
  });
});
