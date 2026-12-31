import { describe, expect, it } from "vitest";
import { direSelonLInterprete } from "@/src/i18n/barriereFr";
import { versionTraduite } from "./traduction";

/** V4-379 — l'interprète a son intérêt. */
describe("la version de l'interprète", () => {
  it("les marchands adoucissent ce qui leur nuit", () => {
    const v = versionTraduite("merchants", "disette")!;
    expect(v).toEqual({ groupe: "merchants", biais: "official", effet: "wounds" });
    expect(direSelonLInterprete("Le blé manque au marché.", v)).toBe("Le blé manque au marché, mais rien de grave : le commerce n'en souffre pas.");
  });
  it("chaque groupe a son intérêt ; ce qui ne le touche pas passe tel quel", () => {
    expect(versionTraduite("faith", "epidemie")).toMatchObject({ biais: "pious", effet: "wounds" });
    expect(versionTraduite("power", "emeute")).toMatchObject({ biais: "official", effet: "wounds" });
    expect(versionTraduite("merchants", "preche_de_rue")).toBeNull();
    expect(versionTraduite(null, "disette")).toBeNull();
    expect(versionTraduite("merchants", undefined)).toBeNull();
  });
});
