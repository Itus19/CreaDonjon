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

  it("sans bâtiment, ou retouché du temps de l'ancien tirage, le lieu garde le plan d'avant", () => {
    const avant = planDepuisBlocs([pieces], scene()).plan;
    expect(planDepuisBlocs([pieces, retouche({})], scene({ batiment: bati })).plan).toEqual(avant);
    expect(planDepuisBlocs([pieces, retouche({ tirage: 2 })], scene({ batiment: bati })).plan).toEqual(planDepuisBlocs([pieces], scene({ batiment: bati })).plan);
  });
});
