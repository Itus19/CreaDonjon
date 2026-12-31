import { describe, expect, it } from "vitest";
import { PREREGLAGES_DES_DONJONS, prereglageDesDonjons, REGLAGES_DU_PREREGLAGE } from "./reglagesDesDonjons";

describe("les préréglages des donjons", () => {
  it("un monde sans réglage est « comme aujourd'hui »", () => {
    expect(prereglageDesDonjons({})).toBe("aujourdhui");
  });
  it("chaque préréglage se reconnaît à ses réglages", () => {
    for (const p of PREREGLAGES_DES_DONJONS) expect(prereglageDesDonjons({ ...REGLAGES_DU_PREREGLAGE[p], politique: "alive" })).toBe(p);
  });
  it("un seul réglage changé suffit à être sur mesure", () => {
    expect(prereglageDesDonjons({ ...REGLAGES_DU_PREREGLAGE.classiques, enigmes: "nombreuses" })).toBe("sur_mesure");
  });
});
