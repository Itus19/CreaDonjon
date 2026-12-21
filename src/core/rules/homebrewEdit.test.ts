import { describe, expect, it } from "vitest";
import { blockTypesToRemove } from "./homebrewEdit";

describe("blockTypesToRemove (V3.1-2)", () => {
  it("rend les blocs presents avant et absents maintenant", () => {
    expect(blockTypesToRemove(["description", "spell_casting", "effects"], ["spell_casting"])).toEqual(["description", "effects"]);
  });

  it("ne rend rien quand tout est garde, ou quand un bloc s'ajoute", () => {
    expect(blockTypesToRemove(["spell_casting"], ["spell_casting", "effects"])).toEqual([]);
  });

  it("ne rend chaque type qu'une fois", () => {
    expect(blockTypesToRemove(["effects", "effects"], [])).toEqual(["effects"]);
  });
});
