import { describe, expect, it } from "vitest";
import { etatsTenusParLeSort, MARQUE_DESARME } from "./desarmement";

/**
 * V4-195 (Terreur, « sous peine de lâcher ce qu'elle tient ») — l'arme lâchée
 * reste au sol quand le sort finit : la marque `desarme` n'est jamais tenue par
 * la concentration, seuls les vrais états le sont.
 */
describe("etatsTenusParLeSort", () => {
  it("retire la marque de l'arme lâchée, garde les états", () => {
    expect(etatsTenusParLeSort(["frightened", MARQUE_DESARME])).toEqual(["frightened"]);
  });
  it("sans marque, rien ne change", () => {
    expect(etatsTenusParLeSort(["charmed", "incapacitated"])).toEqual(["charmed", "incapacitated"]);
  });
});
