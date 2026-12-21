import { describe, expect, it } from "vitest";
import { mainLibre, tenueDemandee } from "./tenirEnMain";

// V4-197 — prendre ou ranger un objet par la phrase. Données inventées.

describe("la phrase qui prend ou range un objet", () => {
  it("prendre", () => {
    expect(tenueDemandee("Je sors ma carte stellaire.")).toEqual({ sens: "prendre", objet: "carte stellaire" });
    expect(tenueDemandee("je prends la torche en main")).toEqual({ sens: "prendre", objet: "torche" });
  });
  it("ranger", () => {
    expect(tenueDemandee("Je range ma carte, puis j'avance")).toEqual({ sens: "ranger", objet: "carte" });
  });
  it("une phrase de contenant n'est pas lue ici", () => {
    expect(tenueDemandee("je range la corde dans le sac sans fond")).toBeNull();
    expect(tenueDemandee("je sors la corde du sac")).toBeNull();
    expect(tenueDemandee("je regarde autour de moi")).toBeNull();
  });
});

describe("la main libre", () => {
  it("la secondaire, puis la principale, puis aucune", () => {
    expect(mainLibre([{ id: "e", equipped: true, slot: "main_hand" }], "c")).toBe("off_hand");
    expect(mainLibre([{ id: "b", equipped: true, slot: "off_hand" }], "c")).toBe("main_hand");
    expect(mainLibre([{ id: "e", equipped: true, slot: "main_hand" }, { id: "b", equipped: true, slot: "off_hand" }], "c")).toBeNull();
    expect(mainLibre([{ id: "a", equipped: true, slot: "two_hands" }], "c")).toBeNull();
  });
});
