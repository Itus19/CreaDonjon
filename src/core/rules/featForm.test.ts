import { describe, expect, it } from "vitest";
import { upgradeFeatBlockList, upgradeFeatEntry } from "./featForm";

describe("upgradeFeatEntry", () => {
  it("relit les prérequis en conditions, ajoute l'identité et la hausse d'un don saisi", () => {
    const r = upgradeFeatEntry({ type: "general", ability_increase: ["for", "dex"] }, [
      { block_type: "description", data: { segments: [] } },
      { block_type: "prerequisites", data: { items: ["Niveau 4 ou supérieur", "Force ou Dextérité 13 ou plus"] } },
    ]);
    expect(r.errors).toEqual([]);
    expect(r.updates).toEqual([
      {
        index: 1,
        schema_version: 2,
        data: { all: [{ kind: "level", min: 4 }, { kind: "ability", any: [{ ability: "str", min: 13 }, { ability: "dex", min: 13 }] }] },
      },
    ]);
    expect(r.inserts.map((i) => [i.block_type, i.data])).toEqual([
      ["feat", { category: "general" }],
      ["choices", { grants: [{ id: "ability", label: { fr: "Hausse de caractéristique", en: "Ability Score Increase" }, from: { kind: "ability", options: ["str", "dex"], increase: { amount: 1 } } }] }],
    ]);
  });

  it("ne touche ni à une fiche déjà convertie, ni à une aptitude qui n'est pas un don", () => {
    expect(upgradeFeatEntry({ type: "origin" }, [{ block_type: "feat", data: { category: "origin" } }])).toEqual({ updates: [], inserts: [], errors: [] });
    expect(upgradeFeatEntry({ class: { index: "fighter" } }, [{ block_type: "modifiers", data: {} }])).toEqual({ updates: [], inserts: [], errors: [] });
    expect(upgradeFeatEntry(null, [{ block_type: "prerequisites", schema_version: 2, data: { all: [{ kind: "level", min: 4 }] } }]).updates).toEqual([]);
  });

  it("liste ce qu'il ne sait pas convertir", () => {
    expect(upgradeFeatEntry(null, [{ block_type: "prerequisites", data: { items: [] } }]).errors).toHaveLength(1);
  });
});

describe("upgradeFeatBlockList", () => {
  it("réécrit la liste d'une version maison, ou rend null s'il n'y a rien à faire", () => {
    const r = upgradeFeatBlockList(null, [{ block_type: "prerequisites", data: { items: ["Niveau 8"] } }]);
    expect(r.blocks).toEqual([{ block_type: "prerequisites", data: { all: [{ kind: "level", min: 8 }] } }]);
    expect(upgradeFeatBlockList(null, [{ block_type: "description", data: {} }]).blocks).toBeNull();
  });
});
