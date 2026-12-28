import { describe, expect, it } from "vitest";
import { adresseDuGenerateur } from "./genererLaCarte";
import { memesReglages, verrousDuGenerateur } from "./reglagesDeCarte";

describe("les réglages d'un monde neuf (V4-246)", () => {
  it("laisse au hasard ce qui n'est pas réglé", () => {
    expect(verrousDuGenerateur({})).toEqual({});
    expect(new URL(adresseDuGenerateur({ graine: 7, reglages: {} }), "http://app").searchParams.has("verrous")).toBe(false);
  });

  it("dit au générateur ce qui est choisi, et rien d'autre", () => {
    const adresse = new URL(adresseDuGenerateur({ graine: 7, reglages: { terres: "archipel", etats: "peu" } }), "http://app");
    expect(JSON.parse(adresse.searchParams.get("verrous")!)).toEqual({ template: "archipelago", statesNumber: 4 });
    expect(adresse.searchParams.get("seed")).toBe("7");
  });

  it("reconnaît deux jeux de réglages équivalents, dans n'importe quel ordre", () => {
    expect(memesReglages({ etats: "peu", etendue: "petite" }, { etendue: "petite", etats: "peu", terres: undefined })).toBe(true);
    expect(memesReglages({ etats: "peu" }, {})).toBe(false);
  });
});
