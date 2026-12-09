import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { zRuleResource } from "../schemas/rule-blocks/playable";
import { creatureResourcesFrom, depenserUsage, rechargerAuDebutDuTour, usagesRestants } from "./creatureRecharge";

/**
 * V4-104 (brique A6) — les usages d'une créature, recharge 5-6 ou « x par
 * jour », dans le même bloc `resources` que ceux d'un personnage
 * (`zRuleResource`). La règle vient de la fiche ; l'état (usages dépensés)
 * vit dans l'instance de combat (`resources_used`), une par créature.
 */

const d6 = (...faces: number[]): Rng => {
  let i = 0;
  return {
    nextInt: (max) => {
      if (max !== 6) throw new Error("un d6 attendu");
      return faces[i++]! - 1;
    },
  };
};

/** Araignée géante (SRD 5.2.1) : Toile, recharge 5-6. Diablotin des fumées (Dretch) : Nuage fétide, 1/jour. Une capacité 3/jour. */
const ACTIONS = [
  { name: "Bite", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 7 (1d8 + 3) Piercing damage plus 7 (2d6) Poison damage." },
  { name: "Web (Recharge 5-6)", text: "Dexterity Saving Throw: DC 13, one creature the spider can see within 60 feet. Failure: The target has the Restrained condition until the web is destroyed." },
  { name: "Fetid Cloud (1/Day)", text: "Constitution Saving Throw: DC 11, each creature in a 10-foot Emanation originating from the dretch." },
  { name: "Frightful Presence (3/Day)", text: "Wisdom Saving Throw: DC 16, each creature in a 30-foot Emanation." },
];

describe("V4-104 — les usages d'une créature (A6)", () => {
  const [toile, nuage, presence] = creatureResourcesFrom(ACTIONS);

  it("se lisent dans les noms d'actions, en ressources du vocabulaire commun", () => {
    expect(toile).toEqual({ key: "web", label: { en: "Web" }, max: { op: "num", value: 1 }, recharge: "short_rest", recharge_roll: { min: 5, max: 6 } });
    expect(nuage).toEqual({ key: "fetid-cloud", label: { en: "Fetid Cloud" }, max: { op: "num", value: 1 }, recharge: "long_rest" });
    expect(presence).toMatchObject({ key: "frightful-presence", max: { op: "num", value: 3 }, recharge: "long_rest" });
    for (const r of [toile, nuage, presence]) expect(zRuleResource.safeParse(r).success).toBe(true);
  });

  it("une capacité « 3/jour » se dépense trois fois, puis plus", () => {
    let used: Record<string, number> = {};
    expect(usagesRestants(used, presence!)).toBe(3);
    for (let i = 0; i < 3; i++) used = depenserUsage(used, presence!.key);
    expect(usagesRestants(used, presence!)).toBe(0);
  });

  it("la Toile dépensée se recharge sur un 5 ou un 6, lancé par le serveur au début du tour de l'araignée", () => {
    const used = depenserUsage({}, toile!.key);
    expect(usagesRestants(used, toile!)).toBe(0);
    const rate = rechargerAuDebutDuTour([toile!, nuage!], used, d6(4));
    expect(rate.rolls).toEqual([{ key: "web", roll: 4, recharged: false }]);
    expect(usagesRestants(rate.used, toile!)).toBe(0);
    const reussi = rechargerAuDebutDuTour([toile!, nuage!], rate.used, d6(5));
    expect(reussi.rolls).toEqual([{ key: "web", roll: 5, recharged: true }]);
    expect(usagesRestants(reussi.used, toile!)).toBe(1);
  });

  it("un « x par jour » ne se recharge jamais au début du tour, et une capacité prête ne lance aucun dé", () => {
    const used = depenserUsage({}, nuage!.key);
    const r = rechargerAuDebutDuTour([toile!, nuage!], used, d6());
    expect(r.rolls).toEqual([]);
    expect(usagesRestants(r.used, nuage!)).toBe(0);
  });
});
