import { describe, expect, it } from "vitest";
import { lignesAffichees, poserInteret, resteReplie } from "./centresInteret";

describe("centres d'intérêt à l'écran", () => {
  const entries = [
    { key: "music" as const, value: 30 },
    { key: "drink" as const, value: -90 },
    { key: "faith" as const, value: 60 },
    { key: "sea" as const, value: 10 },
    { key: "food" as const, value: 45 },
    { key: "art" as const, value: -20 },
  ];

  it("replié : les cinq plus marqués, dégoûts compris", () => {
    expect(lignesAffichees(entries, false).map((e) => e.key)).toEqual(["drink", "faith", "food", "music", "art"]);
    expect(resteReplie(entries)).toBe(25);
  });

  it("déplié : toute la liste, les marqués d'abord", () => {
    const lignes = lignesAffichees(entries, true);
    expect(lignes).toHaveLength(30);
    expect(lignes[0].key).toBe("drink");
    expect(lignes[6].value).toBe(0);
  });

  it("exclut la sexualité quand on le demande", () => {
    expect(lignesAffichees([{ key: "sexuality", value: 90 }], true, ["sexuality"]).some((e) => e.key === "sexuality")).toBe(false);
  });

  it("zéro retire l'entrée ; une nouvelle s'ajoute", () => {
    expect(poserInteret(entries, "music", 0).some((e) => e.key === "music")).toBe(false);
    expect(poserInteret([], "magic", 40)).toEqual([{ key: "magic", value: 40 }]);
    expect(poserInteret([{ key: "magic", value: 40, shown: -50, posture: "hide" }], "magic", 60)).toEqual([{ key: "magic", value: 60, shown: -50, posture: "hide" }]);
  });
});
