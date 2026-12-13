import { describe, expect, it } from "vitest";
import { auSolIci, poserAuSol, retirerDuSol } from "./auSol";
import type { SceneState } from "./scene";

/** V4-180 (esquisse C) — ce qu'un personnage a lâché reste au sol, là où il l'a lâché, jusqu'à ce qu'il le ramasse. */
const scene = (extra: Partial<SceneState> = {}) => ({ locationId: "auberge", room: { locationId: "auberge", name: "Salle commune" }, ...extra }) as unknown as SceneState;

describe("au sol", () => {
  it("l'objet lâché se pose dans la pièce du personnage", () => {
    const s = poserAuSol(scene(), "pj", [{ itemId: "i1", label: "Épée longue" }]);
    expect(s.auSol).toEqual([{ entityId: "pj", itemId: "i1", label: "Épée longue", locationId: "auberge", room: "Salle commune" }]);
    expect(auSolIci(s, "pj")).toEqual([{ itemId: "i1", label: "Épée longue" }]);
  });
  it("lâché deux fois, il n'est qu'une fois au sol", () => {
    const s = poserAuSol(poserAuSol(scene(), "pj", [{ itemId: "i1", label: "Épée longue" }]), "pj", [{ itemId: "i1", label: "Épée longue" }]);
    expect(s.auSol).toHaveLength(1);
  });
  it("ailleurs (autre pièce, autre lieu), il ne se voit pas", () => {
    const s = poserAuSol(scene(), "pj", [{ itemId: "i1", label: "Épée longue" }]);
    expect(auSolIci({ ...s, room: { locationId: "auberge", name: "Cuisine" } } as SceneState, "pj")).toEqual([]);
    expect(auSolIci({ ...s, locationId: "rue" } as SceneState, "pj")).toEqual([]);
    expect(auSolIci(s, "autre")).toEqual([]);
  });
  it("ramassé, il quitte le sol", () => {
    const s = retirerDuSol(poserAuSol(scene(), "pj", [{ itemId: "i1", label: "Épée longue" }, { itemId: "i2", label: "Torche" }]), "pj", "i1");
    expect(auSolIci(s, "pj")).toEqual([{ itemId: "i2", label: "Torche" }]);
  });
});
