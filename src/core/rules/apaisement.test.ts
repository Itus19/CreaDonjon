import { describe, expect, it } from "vitest";
import { APAISEMENT_INDIFFERENT, apaiseeParLeSort, attitudeApaisee } from "./apaisement";

describe("Apaisement des émotions : l'indifférence (V4-195)", () => {
  it("une créature hostile devient indifférente, les autres attitudes restent", () => {
    expect(attitudeApaisee("hostile", true)).toBe("indifferente");
    expect(attitudeApaisee("amicale", true)).toBe("amicale");
    expect(attitudeApaisee("hostile", false)).toBe("hostile");
  });
  it("lit l'effet d'indifférence sur les effets du porteur", () => {
    expect(apaiseeParLeSort([{ ruleKey: "calm-emotions", effectId: APAISEMENT_INDIFFERENT }])).toBe(true);
    expect(apaiseeParLeSort([{ ruleKey: "calm-emotions", effectId: "calm-emotions" }])).toBe(false);
  });
});
