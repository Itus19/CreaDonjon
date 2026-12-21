import { describe, expect, it } from "vitest";
import srd from "@/data/srd/srd-2024.json";
import { cleDeMaitrise, classeDepuisSesBlocs } from "./classeDuMoteur";
import { mapClassCore, mapProficiencies, extractSkillChoices, mapClassSpellcastingAbility } from "./srdMapping";

type Brut = Record<string, unknown> & { index: string; proficiencies?: { index: string; name: string }[] };

describe("une classe lue dans ses blocs (V4-63, PR 7)", () => {
  it("retrouve la clé du SRD d'une maîtrise écrite par son nom", () => {
    expect(cleDeMaitrise("Light Armor")).toBe("light-armor");
    expect(cleDeMaitrise("Tool: Thieves' Tools")).toBe("tool-thieves-tools");
    expect(cleDeMaitrise("Hand crossbows")).toBe("hand-crossbows");
    expect(classeDepuisSesBlocs({ hit_die: 8, saving_throw_proficiencies: [], tool_proficiencies: ["Thieves' Tools"] }, undefined).proficiencies).toEqual([{ key: "tool-thieves-tools", name: "Thieves' Tools" }]);
  });

  it("dit la même chose que les données d'origine pour les douze classes du SRD 2024", () => {
    for (const c of (srd as unknown as { Classes: Brut[] }).Classes) {
      const profs = (c.proficiencies ?? []).filter((p) => !p.index.startsWith("saving-throw-") && !p.index.startsWith("skill-"));
      const core = mapClassCore(c);
      const outils = profs.filter((p) => p.index.startsWith("tool-"));
      const autres = profs.filter((p) => !p.index.startsWith("tool-"));
      const lue = classeDepuisSesBlocs(
        { hit_die: core.hitDie, saving_throw_proficiencies: core.savingThrowProficiencies, weapon_proficiencies: autres.map((p) => p.name), tool_proficiencies: outils.map((p) => p.name) },
        undefined
      );
      expect(lue.hitDie, c.index).toBe(core.hitDie);
      expect(lue.savingThrowProficiencies, c.index).toEqual(core.savingThrowProficiencies);
      expect(lue.proficiencies.map((p) => p.key).sort(), c.index).toEqual(mapProficiencies(c).map((p) => p.key).sort());
    }
  });

  it("lit l'incantation et les compétences à choisir de ses blocs", () => {
    const lue = classeDepuisSesBlocs({ hit_die: 10, saving_throw_proficiencies: ["str", "con"], skill_choices: { count: 2, options: ["athletics", "perception"] } }, { ability: "wis" });
    expect(lue.spellAbility).toBe("wis");
    expect(lue.skillChoices).toEqual([{ count: 2, options: ["athletics", "perception"] }]);
    expect(classeDepuisSesBlocs({ hit_die: 10, saving_throw_proficiencies: [] }, undefined)).toMatchObject({ spellAbility: null, skillChoices: null });
  });

  it("garde les fonctions d'origine pour ce que les blocs ne disent pas", () => {
    const barbare = (srd as unknown as { Classes: Brut[] }).Classes.find((c) => c.index === "barbarian")!;
    expect(extractSkillChoices(barbare)[0]!.count).toBe(2);
    expect(mapClassSpellcastingAbility(barbare)).toBeNull();
  });
});
