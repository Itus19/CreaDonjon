import { describe, expect, it } from "vitest";
import { armesDuPnjAuSol, auSolDeLaPiece, auSolIci, ARMES_DU_PNJ, poserAuSol, repriseDesArmes, retirerDuSol } from "./auSol";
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

describe("les armes lâchées d'un PNJ (V4-180, deuxième temps)", () => {
  it("se posent avec la place où il se tenait, puis se retrouvent par son entité", () => {
    const s = poserAuSol(scene(), "loup", [{ itemId: ARMES_DU_PNJ, label: "ses armes", point: { x: 3, y: 4 } }]);
    expect(armesDuPnjAuSol(s, "loup")).toEqual({ entityId: "loup", itemId: ARMES_DU_PNJ, label: "ses armes", locationId: "auberge", room: "Salle commune", point: { x: 3, y: 4 } });
    expect(armesDuPnjAuSol(s, "ours")).toBeNull();
  });

  it("à ses pieds, il les reprend d'une interaction gratuite ; poussé au loin, il doit y retourner", () => {
    expect(repriseDesArmes(undefined, undefined)).toBe("a_portee");
    expect(repriseDesArmes({ x: 3, y: 4 }, { x: 3, y: 4 })).toBe("a_portee");
    expect(repriseDesArmes({ x: 3, y: 4 }, { x: 4.5, y: 4 })).toBe("a_portee");
    expect(repriseDesArmes({ x: 3, y: 4 }, { x: 9, y: 4 })).toBe("loin");
    // Sans place retenue (hors plan), elles sont à ses pieds.
    expect(repriseDesArmes(undefined, { x: 9, y: 4 })).toBe("a_portee");
  });
});

describe("ce que le plan dessine (V4-180)", () => {
  it("seulement ce qui a une place, dans la pièce du personnage", () => {
    let s = poserAuSol(scene(), "pj", [{ itemId: "i1", label: "Épée longue", point: { x: 1, y: 2 } }, { itemId: "i2", label: "Dague" }]);
    s = poserAuSol({ ...s, room: { locationId: "auberge", name: "Cuisine" } } as SceneState, "loup", [{ itemId: ARMES_DU_PNJ, label: "ses armes", point: { x: 5, y: 5 } }]);
    const ici = { ...s, room: { locationId: "auberge", name: "Salle commune" } } as SceneState;
    expect(auSolDeLaPiece(ici).map((o) => o.itemId)).toEqual(["i1"]);
  });
});
