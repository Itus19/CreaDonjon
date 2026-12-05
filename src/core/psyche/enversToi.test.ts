import { describe, expect, it } from "vitest";
import { FLOU_PAR_DEFAUT, enversToi } from "./enversToi";

describe("enversToi", () => {
  it("sans aucune attitude : rien", () => {
    expect(enversToi(null, null)).toBeNull();
  });

  it("une valeur perçue arrondie à 5, avec sa zone floue et son mot", () => {
    const e = enversToi({ friendship_hostility: 33 }, null)!;
    const amitie = e.axes.find((a) => a.axis === "friendship_hostility")!;
    expect(amitie).toEqual({ axis: "friendship_hostility", valeur: 35, flou: FLOU_PAR_DEFAUT, mot: "cordial" });
  });

  it("un axe jamais touché reste inconnu", () => {
    const e = enversToi({ friendship_hostility: 33 }, null)!;
    expect(e.axes.find((a) => a.axis === "fear_assurance")).toEqual({ axis: "fear_assurance", valeur: null, flou: 0, mot: null });
  });

  it("un PNJ qui feint l'amitié envoie la valeur feinte arrondie, et aucune trace de la vraie", () => {
    const e = enversToi({ friendship_hostility: -83, trust_distrust: -61 }, { friendship_hostility: 48 })!;
    const amitie = e.axes.find((a) => a.axis === "friendship_hostility")!;
    expect(amitie.valeur).toBe(50);
    expect(amitie.mot).toBe("amical");
    const json = JSON.stringify(e);
    expect(json).not.toContain("-83");
    expect(json).not.toContain("-85");
    expect(json).not.toContain("haineux");
  });

  it("six axes dans l'ordre de l'écran, l'attirance à part", () => {
    const e = enversToi({ friendship_hostility: 0 }, null)!;
    expect(e.axes.map((a) => a.axis)).toEqual(["friendship_hostility", "trust_distrust", "respect_contempt", "fear_assurance", "debt_independence", "interest_indifference"]);
  });

  it("l'attirance ne se montre que positive : sinon, rien de perceptible", () => {
    expect(enversToi({ attraction_repulsion: -40 }, null)!.attirance).toBeNull();
    expect(enversToi({ attraction_repulsion: 5 }, null)!.attirance).toBeNull();
    expect(enversToi({ attraction_repulsion: 27 }, null)!.attirance).toEqual({ axis: "attraction_repulsion", valeur: 25, flou: FLOU_PAR_DEFAUT, mot: "intrigué" });
  });

  it("une attirance feinte nulle cache une vraie attirance", () => {
    expect(enversToi({ attraction_repulsion: 70 }, { attraction_repulsion: 0 })!.attirance).toBeNull();
  });
});
