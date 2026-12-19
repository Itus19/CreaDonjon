import { describe, expect, it } from "vitest";
import { armeDeLIncantation, choisitLeRadiant, desRadiantsDuCoupAuBut } from "./coupAuBut";
import { spellSummary } from "./spellCast";
import { readFileSync } from "node:fs";

describe("Coup au but : une attaque d'arme lancée par le sort (V4-195)", () => {
  it("les dés radiants en plus montent aux niveaux 5, 11 et 17", () => {
    expect([1, 4, 5, 10, 11, 16, 17, 20].map(desRadiantsDuCoupAuBut)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });

  it("radiants seulement si la phrase le dit", () => {
    expect(choisitLeRadiant("je lance coup au but, dégâts radiants")).toBe(true);
    expect(choisitLeRadiant("coup au but sur le gobelin")).toBe(false);
  });

  it("l'arme nommée, sinon la première de corps à corps, sinon la première ; aucune : null", () => {
    const armes = [{ id: "arc", label: "Arc long", distance: true }, { id: "epee", label: "Épée longue", distance: false }, { id: "dague", label: "Dague", distance: false }];
    expect(armeDeLIncantation(armes, "coup au but avec ma dague")).toBe("dague");
    expect(armeDeLIncantation(armes, "coup au but")).toBe("epee");
    expect(armeDeLIncantation([armes[0]!], "coup au but")).toBe("arc");
    expect(armeDeLIncantation([], "coup au but")).toBeNull();
  });

  it("la fiche du sort se lit comme une attaque d'arme", () => {
    const donnees = JSON.parse(readFileSync("data/srd/spell-effects-2024.json", "utf8")) as Record<string, { payload: Parameters<typeof spellSummary>[0] }>;
    expect(spellSummary(donnees["true-strike"]!.payload).genre).toBe("weapon_attack");
  });
});
