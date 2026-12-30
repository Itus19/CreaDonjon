import { describe, expect, it } from "vitest";
import { DEFAULT_RECIT, RECIT_PERSONNES, REGISTRES_DU_RECIT, RICHESSES_DE_LA_PLUME } from "../campaigns/recit";
import { apercuDeLaPlume } from "./apercu";
import { VOIX_ECRITES } from "./voix";

const avec = (patch: Partial<typeof DEFAULT_RECIT>) => apercuDeLaPlume({ ...DEFAULT_RECIT, ...patch });
const distincts = (xs: readonly unknown[]) => new Set(xs.map((x) => JSON.stringify(x))).size;

describe("le tour d'exemple des réglages de la plume (V4-316)", () => {
  it("chaque réglage change l'exemple, quels que soient les autres", () => {
    for (const registre_plume of REGISTRES_DU_RECIT) {
      for (const richesse_plume of RICHESSES_DE_LA_PLUME) {
        const base = { registre_plume, richesse_plume };
        expect(distincts(RECIT_PERSONNES.map((personne) => avec({ ...base, personne }).scene))).toBe(3);
        expect(distincts(VOIX_ECRITES.map((voix) => avec({ ...base, voix }).replique))).toBe(3);
      }
      expect(distincts(RICHESSES_DE_LA_PLUME.map((richesse_plume) => avec({ registre_plume, richesse_plume }).scene))).toBe(2);
      expect(avec({ registre_plume, causes_plume: true }).causes.length).toBeGreaterThan(0);
    }
    for (const richesse_plume of RICHESSES_DE_LA_PLUME) expect(distincts(REGISTRES_DU_RECIT.map((registre_plume) => avec({ richesse_plume, registre_plume }).scene))).toBe(3);
  });

  it("court : plus bref, et sans rien faire sentir ; les causes se taisent si on ne les demande pas", () => {
    for (const registre_plume of REGISTRES_DU_RECIT) {
      expect(avec({ registre_plume, richesse_plume: "breve" }).scene.length).toBeLessThan(avec({ registre_plume }).scene.length);
      expect(avec({ registre_plume, richesse_plume: "breve", causes_plume: true }).causes).toEqual([]);
    }
    expect(avec({}).causes).toEqual([]);
  });
});
