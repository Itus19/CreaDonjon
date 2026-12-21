import { describe, expect, it } from "vitest";
import { zSubclassSpellcastingBlockData } from "@/src/core/schemas/rule-blocks";
import { incantationDuBrouillon, incantationVersBrouillon } from "./incantationSousClasse";

const arnaqueur = {
  ability: "int" as const,
  caster_weight: { fraction: "third" as const, rounding: "down" as const },
  spell_list: "wizard",
  slots: [
    { level: 3, counts: [2], cantrips: 3, prepared: 3 },
    { level: 4, counts: [3], prepared: 4 },
    { level: 7, counts: [4, 2] },
  ],
};

describe("l'incantation d'une sous-classe dans l'éditeur (V4-63, PR 3)", () => {
  it("se relit et se réécrit à l'identique", () => {
    const b = incantationVersBrouillon(arnaqueur);
    expect(b.colonnes).toBe(4);
    const r = incantationDuBrouillon(b);
    expect(r.erreurs).toEqual([]);
    expect(r.data).toEqual(arnaqueur);
    expect(zSubclassSpellcastingBlockData.safeParse(r.data).success).toBe(true);
  });

  it("une ligne qui ne change que le budget garde les emplacements d'avant ; la moitié arrondit au supérieur", () => {
    const b = incantationVersBrouillon(arnaqueur);
    const r = incantationDuBrouillon({ ...b, fraction: "half", rows: [...b.rows, { level: "10", counts: ["", "", "", ""], cantrips: "4", prepared: "" }] });
    expect(r.data?.caster_weight).toEqual({ fraction: "half", rounding: "up" });
    expect(r.data?.slots.at(-1)).toEqual({ level: 10, counts: [4, 2], cantrips: 4 });
  });

  it("refuse un niveau hors de 1 à 20 et une table sans emplacement", () => {
    const b = incantationVersBrouillon(arnaqueur);
    expect(incantationDuBrouillon({ ...b, rows: [{ ...b.rows[0]!, level: "21" }] }).erreurs).toHaveLength(1);
    expect(incantationDuBrouillon({ ...b, rows: [{ level: "3", counts: ["", ""], cantrips: "", prepared: "" }] }).erreurs).toEqual(["Donne au moins un emplacement de sort."]);
  });
});
