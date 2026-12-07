import { describe, expect, it } from "vitest";
import type { MapView } from "../mapView";
import { mapViewALaDate } from "./mapViewALaDate";

const view: MapView = {
  whole: true,
  width: 100,
  height: 100,
  kmPerUnit: 1,
  vertices: [],
  cells: { center: [10, 10, 20, 10, 80, 10, 50, 90], vertices: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], height: [30, 30, 30, 5], biome: [1, 1, 1, 0], state: ["a", "a", "b", null], water: [0, 0, 0, 1] },
  rivers: [],
  routes: [],
  coasts: [],
  sites: [
    { id: "v1", entityId: null, name: "Une", x: 10, y: 10, zone: "capitale" },
    { id: "v2", entityId: null, name: "Deux", x: 80, y: 10, zone: "ville" },
    { id: "v3", entityId: null, name: "Trois", x: 50, y: 50, zone: "bourg" },
  ],
  states: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
};

describe("mapViewALaDate (V3.2-198)", () => {
  it("les cellules prennent le maître d'alors de la ville la plus proche ; la mer ne change pas", () => {
    const v = mapViewALaDate(view, {
      annee: 100,
      villes: [{ siteId: "v1", etat: "vivante", maitre: "c" }, { siteId: "v2", etat: "vivante", maitre: "b" }],
      etats: [{ stateId: "b", name: "B", capitale: "v2" }, { stateId: "c", name: "Vieux C", capitale: "v1" }],
      tombes: [{ stateId: "a", name: "A", endYear: 50 }],
    });
    expect(v.cells.state).toEqual(["c", "c", "b", null]);
    expect(v.states.map((s) => s.name)).toEqual(["B", "Vieux C"]);
    expect(v.teintes).toBe(true);
  });

  it("une ville pas encore fondée disparaît, une ville en ruine devient une croix, une capitale d'alors reprend son rang", () => {
    const v = mapViewALaDate(view, {
      annee: 100,
      villes: [{ siteId: "v1", etat: "ruine", maitre: null }, { siteId: "v2", etat: "vivante", maitre: "b" }],
      etats: [{ stateId: "b", name: "B", capitale: "v2" }],
      tombes: [],
    });
    expect(v.sites.map((s) => [s.id, s.zone])).toEqual([["v2", "capitale"]]);
    expect(v.ruines).toEqual([{ name: "Une", x: 10, y: 10 }]);
  });
});
