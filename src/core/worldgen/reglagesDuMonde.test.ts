import { describe, expect, it } from "vitest";
import { motDeLAxe } from "./direLaContestation";
import { avecLesReglages, zReglagesDuMonde } from "./reglagesDuMonde";
import { AXES_DU_REGIME, CLES_D_AXES } from "./regimeAxes";
import type { AbstractWorld } from "./world";

const monde = { politique: "simple", guilde: "small" } as unknown as AbstractWorld;

describe("les réglages de l'histoire du monde (V4-277)", () => {
  it("ne change que ce qui est donné", () => {
    expect(avecLesReglages(monde, { politique: "alive" })).toEqual({ politique: "alive", guilde: "small" });
    expect(avecLesReglages(monde, { politique: undefined })).toEqual(monde);
    expect(avecLesReglages(monde, undefined)).toBe(monde);
  });
  it("refuse un cran inconnu", () => {
    expect(zReglagesDuMonde.safeParse({ politique: "fou" }).success).toBe(false);
  });
  it("chaque valeur d'axe a son mot, distinct dans son axe", () => {
    for (const axe of CLES_D_AXES) {
      const mots = AXES_DU_REGIME[axe].map((v) => motDeLAxe(axe, v));
      if (process.env.VOIR) console.log(axe, mots);
      expect(new Set(mots).size, axe).toBe(mots.length);
      for (const m of mots) expect(m, axe).not.toMatch(/undefined|_/);
    }
  });
});
