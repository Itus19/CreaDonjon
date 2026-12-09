import { describe, expect, it } from "vitest";
import { parsePrerequisiteText, prerequisitesV1ToV2, zFeatBlockData, zPrerequisitesBlockData } from "./featBlocks";

describe("parsePrerequisiteText", () => {
  it("lit le niveau, en français et en anglais", () => {
    expect(parsePrerequisiteText("Niveau 4 ou plus")).toEqual({ kind: "level", min: 4 });
    expect(parsePrerequisiteText("Niveau 19 ou supérieur")).toEqual({ kind: "level", min: 19 });
    expect(parsePrerequisiteText("Level 4+")).toEqual({ kind: "level", min: 4 });
  });

  it("lit une caractéristique minimale, abrégée ou en toutes lettres, avec ses alternatives", () => {
    expect(parsePrerequisiteText("FOR 13 ou plus")).toEqual({ kind: "ability", any: [{ ability: "str", min: 13 }] });
    expect(parsePrerequisiteText("Force ou Dextérité 13 ou plus")).toEqual({
      kind: "ability",
      any: [
        { ability: "str", min: 13 },
        { ability: "dex", min: 13 },
      ],
    });
    expect(parsePrerequisiteText("Intelligence, Sagesse ou Charisme 13 ou plus").kind).toBe("ability");
    expect(parsePrerequisiteText("Strength or Dexterity 13+")).toMatchObject({ kind: "ability" });
  });

  it("lit une capacité et une formation d'armure", () => {
    expect(parsePrerequisiteText("Fighting Style")).toEqual({ kind: "capability", any: ["fighting_style"] });
    expect(parsePrerequisiteText("Spellcasting")).toEqual({ kind: "capability", any: ["spellcasting"] });
    expect(parsePrerequisiteText("capacité Sorts ou Magie de pacte")).toEqual({ kind: "capability", any: ["pact_magic", "spellcasting"] });
    expect(parsePrerequisiteText("formation aux armures intermédiaires")).toEqual({ kind: "armor_training", any: ["medium"] });
    expect(parsePrerequisiteText("formation aux boucliers")).toEqual({ kind: "armor_training", any: ["shield"] });
  });

  it("garde en texte ce qu'il ne sait pas lire", () => {
    expect(parsePrerequisiteText("Être elfe")).toEqual({ kind: "text", text: "Être elfe" });
    expect(parsePrerequisiteText("Sorcier 3")).toEqual({ kind: "text", text: "Sorcier 3" });
  });
});

describe("prerequisitesV1ToV2", () => {
  it("relit une liste de textes, et recolle une liste de caractéristiques coupée aux virgules", () => {
    const v2 = prerequisitesV1ToV2({ items: ["Niveau 4 ou supérieur", "Intelligence", "Sagesse ou Charisme 13 ou plus"] });
    expect(v2.all).toHaveLength(2);
    expect(v2.all[1]).toEqual({
      kind: "ability",
      any: [
        { ability: "int", min: 13 },
        { ability: "wis", min: 13 },
        { ability: "cha", min: 13 },
      ],
    });
    expect(zPrerequisitesBlockData.safeParse(v2).success).toBe(true);
  });

  it("laisse passer une donnée déjà en forme 2", () => {
    const v2 = { all: [{ kind: "level", min: 4 }] };
    expect(prerequisitesV1ToV2(v2)).toBe(v2);
  });

  it("refuse une liste vide", () => {
    expect(() => prerequisitesV1ToV2({ items: [] })).toThrow();
  });
});

describe("zFeatBlockData", () => {
  it("accepte une catégorie du SRD et la reprise d'un don", () => {
    expect(zFeatBlockData.safeParse({ category: "origin", repeatable: { distinct_choice: "list" } }).success).toBe(true);
    expect(zFeatBlockData.safeParse({ category: "heroic" }).success).toBe(false);
  });
});
