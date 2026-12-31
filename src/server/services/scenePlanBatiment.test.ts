import { describe, expect, it, vi } from "vitest";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";

vi.mock("server-only", () => ({}));
const { planDepuisBlocs } = await import("./scenePlan");

/** V5-13 — le plan de la pièce tient dans le bâtiment que la scène a emporté en entrant. */
const life = { locationId: "taverne", placeType: "tavern", settlement: { seed: 4, wealth: "correcte" }, workers: [] } as unknown as SceneState["life"];
const bati = { locationId: "taverne", w: 14, d: 11, street: "east" as const };
const pieces = { block_type: "rooms", display_order: 0, data: { __v: 1, rooms: [{ id: "cuisine", name: "Cuisine", description: "" }, { id: "chambre", name: "Chambre", description: "" }] } };
const retouche = (plus: object) => ({ block_type: "space_plan", display_order: 0, data: { __v: 1, spaces: { "@lieu": [{ kind: "remove", id: "x" }] }, ...plus } });
const scene = (plus: Partial<SceneState> = {}): SceneState => ({ ...emptyScene("taverne"), life, ...plus });

describe("planDepuisBlocs dans un bâtiment", () => {
  it("la salle tient dans son bâtiment, sa porte donne sur la rue, l'étage passe par l'escalier", () => {
    const { plan } = planDepuisBlocs([pieces], scene({ batiment: bati }));
    expect([plan.width <= 14, plan.depth <= 11]).toEqual([true, true]);
    expect(plan.exits.find((e) => e.to === "dehors")?.side).toBe("east");
    expect(plan.exits.find((e) => e.to === "chambre")?.stairs).toBe("up");
  });

  it("V5-63 : une salle qui dit ses dimensions et ses portes les garde, avec ou sans bâtiment", () => {
    const salles = [
      { id: "salle-1", name: "Salle 1", description: "", kind: "salle-ruinee", size: { w: 6, d: 4.5 }, doors: [{ to: "@lieu", side: "north", at: 1.5 }, { to: "salle-2", side: "east", at: 3 }, { to: "retiree", side: "south", at: 0 }], next_to: ["salle-2"] },
      { id: "salle-2", name: "Salle 2", description: "", kind: "salle-ruinee", size: { w: 3, d: 3 }, doors: [{ to: "salle-1", side: "west", at: 1.5 }], next_to: ["salle-1"] },
      { id: "salle-3", name: "Salle 3", description: "", kind: "salle-ruinee", size: { w: 3, d: 3 } },
    ];
    const blocs = [{ ...pieces, data: { __v: 1, rooms: [...pieces.data.rooms, ...salles] } }];
    for (const batiment of [undefined, bati]) {
      const dans = (name: string | null) => planDepuisBlocs(blocs, scene({ ...(batiment ? { batiment } : {}), room: name ? { locationId: "taverne", name, description: "", anchored: true } : null })).plan;
      const plan = dans("Salle 1");
      expect([plan.width, plan.depth]).toEqual([6, 4.5]);
      expect(plan.exits.map((e) => [e.to, e.side, e.at])).toEqual([["@lieu", "north", 1.5], ["salle-2", "east", 3]]);
      // Du dehors on n'entre que par l'entrée ; les pièces d'avant gardent leur porte.
      expect(dans(null).exits.map((e) => e.to)).toEqual(["dehors", "cuisine", "chambre", "salle-1"]);
      // La salle derrière un passage secret a quand même une sortie.
      expect(dans("Salle 3").exits.length).toBeGreaterThan(0);
    }
  });

  it("sans bâtiment, ou retouché du temps de l'ancien tirage, le lieu garde le plan d'avant", () => {
    const avant = planDepuisBlocs([pieces], scene()).plan;
    expect(planDepuisBlocs([pieces, retouche({})], scene({ batiment: bati })).plan).toEqual(avant);
    expect(planDepuisBlocs([pieces, retouche({ tirage: 2 })], scene({ batiment: bati })).plan).toEqual(planDepuisBlocs([pieces], scene({ batiment: bati })).plan);
  });
});
