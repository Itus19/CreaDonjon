import { describe, expect, it } from "vitest";
import { zDurableEffect } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import { SRD_CONDITION_EFFECTS } from "@/src/core/rules/etats";
import { champsGardes, effetDEtatMaj, effetDEtatNeuf } from "./effetDEtat";

describe("l'effet qui dure d'un état dans l'éditeur de fiche", () => {
  it("un état neuf est un effet valide, sans brique", () => {
    const e = effetDEtatNeuf("Ébloui");
    expect(zDurableEffect.safeParse(e).success).toBe(true);
    expect(champsGardes(e)).toEqual([]);
  });

  it("une brique vidée disparaît, et l'effet reste valide", () => {
    let e = effetDEtatMaj(effetDEtatNeuf("Ébloui"), {
      restrictions: ["no_reaction"],
      rolls: { attacks_against: [{ roll: "advantage", range: "any" }] },
      source_link: { no_approach: true },
    });
    expect(zDurableEffect.safeParse(e).success).toBe(true);
    e = effetDEtatMaj(e, { restrictions: [], rolls: { attacks_against: [] }, source_link: { no_approach: false, disadvantage_in_sight: [] } });
    expect(e.restrictions).toBeUndefined();
    expect(e.rolls).toBeUndefined();
    expect(e.source_link).toBeUndefined();
    expect(zDurableEffect.safeParse(e).success).toBe(true);
  });

  it("une sauvegarde sans caractéristique ne s'écrit pas", () => {
    const e = effetDEtatMaj(effetDEtatNeuf("x"), { rolls: { saves: [{ abilities: [], outcome: "fail" }], critical_against: "never" } });
    expect(e.rolls).toEqual({ critical_against: "never" });
  });

  it("les états du SRD se réécrivent à l'identique, l'Épuisement garde ses niveaux", () => {
    for (const effet of Object.values(SRD_CONDITION_EFFECTS)) {
      expect(effetDEtatMaj(effet, {})).toEqual(effet);
    }
    expect(champsGardes(SRD_CONDITION_EFFECTS.exhaustion!)).toEqual(["levels"]);
  });
});
