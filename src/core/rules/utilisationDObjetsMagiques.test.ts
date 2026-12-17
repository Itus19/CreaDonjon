import { describe, expect, it } from "vitest";
import { estUneChargeDObjet, jetDUtilisationDObjet, phraseDUtilisation, sansLesCharges, UTILISATION_D_OBJETS_MAGIQUES } from "./utilisationDObjetsMagiques";

const de = (face: number) => ({ nextInt: () => face - 1 });
const BATON = { key: "item.b1.charges", recharge_amount: { op: "num", value: 4 } };
const SAC = { key: "item.s1.uses" };
const RAGE = { key: "rage" };

describe("V4-191 — Utilisation d'objets magiques (Voleur 13)", () => {
  it("les charges d'un objet se reconnaissent ; « une fois par aube » et les ressources de classe non", () => {
    expect(estUneChargeDObjet(BATON)).toBe(true);
    expect(estUneChargeDObjet({ key: "item.x.charges" })).toBe(true);
    expect(estUneChargeDObjet({ key: "item.x.foo", last_charge: { faces: 20 } })).toBe(true);
    expect(estUneChargeDObjet(SAC)).toBe(false);
    expect(estUneChargeDObjet(RAGE)).toBe(false);
  });

  it("un 6 au d6 épargne la charge, un autre résultat la dépense", () => {
    const base = { featureKeys: [UTILISATION_D_OBJETS_MAGIQUES], depenses: [{ key: BATON.key, amount: 3 }], ressources: [BATON, SAC] };
    expect(jetDUtilisationDObjet({ ...base, rng: de(6) })).toEqual({ jet: 6, epargnee: true });
    expect(jetDUtilisationDObjet({ ...base, rng: de(2) })).toEqual({ jet: 2, epargnee: false });
  });

  it("aucun dé sans l'aptitude, ni pour une dépense qui n'est pas une charge d'objet", () => {
    let lances = 0;
    const rng = { nextInt: () => (lances++, 5) };
    expect(jetDUtilisationDObjet({ featureKeys: [], depenses: [{ key: BATON.key, amount: 1 }], ressources: [BATON], rng })).toBeNull();
    expect(jetDUtilisationDObjet({ featureKeys: [UTILISATION_D_OBJETS_MAGIQUES], depenses: [{ key: SAC.key, amount: 1 }], ressources: [SAC], rng })).toBeNull();
    expect(lances).toBe(0);
  });

  it("après un 6, seules les charges reviennent", () => {
    expect(sansLesCharges({ [BATON.key]: 5, [SAC.key]: 1 }, { [BATON.key]: 2 }, [BATON, SAC])).toEqual({ [BATON.key]: 2, [SAC.key]: 1 });
  });

  it("le journal le dit", () => {
    expect(phraseDUtilisation({ jet: 6, epargnee: true })).toBe("Utilisation d'objets magiques : 6 au d6, aucune charge dépensée.");
    expect(phraseDUtilisation({ jet: 3, epargnee: false })).toContain("3 au d6");
  });
});
