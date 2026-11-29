import { describe, expect, it } from "vitest";
import { castIntrigue, type CastPool } from "./casting";
import { INTRIGUE_TEMPLATES } from "./gabarits";
import { canGerminate, destinyCastOptions, destinyHasThread, intrigueTarget } from "./settings";

describe("la densité d'intrigues", () => {
  it("en paisible, la cible est plus basse qu'en tumultueuse pour la même ville", () => {
    for (const population of [300, 5_000, 48_000]) {
      expect(intrigueTarget("calm", population, {})).toBeLessThan(intrigueTarget("turbulent", population, {}));
    }
  });

  it("un hameau paisible n'a pas d'intrigue en réglage paisible ; une ville moyenne en a une ou deux en ordinaire", () => {
    expect(intrigueTarget("calm", 300, { legitimacy: 40, stability: 40 })).toBe(0);
    const moyenne = intrigueTarget("ordinary", 5_000, {});
    expect(moyenne).toBeGreaterThanOrEqual(1);
    expect(moyenne).toBeLessThanOrEqual(2);
  });

  it("une ville en crise en a plus qu'une ville paisible de même taille", () => {
    const crise = intrigueTarget("ordinary", 20_000, { legitimacy: -80, stability: -60, crime: 60, corruption: 50 });
    const paix = intrigueTarget("ordinary", 20_000, { legitimacy: 80, stability: 60, crime: -40, corruption: -40 });
    expect(crise).toBeGreaterThan(paix);
  });

  it("une nouvelle intrigue attend la cible et le répit qui suit un dénouement", () => {
    expect(canGerminate("ordinary", 2, 2, null)).toBe(false);
    expect(canGerminate("ordinary", 1, 2, null)).toBe(true);
    expect(canGerminate("ordinary", 1, 2, 2)).toBe(false);
    expect(canGerminate("turbulent", 1, 2, 2)).toBe(true);
  });
});

describe("la destinée", () => {
  const POOL: CastPool = {
    siteId: "v1",
    regime: {},
    people: [
      { id: "jorn", siteId: "v1", motive: "revenge", archetype: "vieillard", poles: {}, isPlayer: false },
      { id: "pj", siteId: "v1", motive: null, archetype: null, poles: {}, isPlayer: true },
    ],
    relations: [{ from: "jorn", type: "hates", to: "pj" }],
  };
  const vengeance = INTRIGUE_TEMPLATES.find((t) => t.key === "vengeance_ancienne")!;

  it("en anonyme, aucun rôle n'est donné au personnage", () => {
    expect(castIntrigue(vengeance, POOL, 1, destinyCastOptions("anonymous"))).toBeNull();
  });

  it("dès remarquable, le personnage peut être la cible d'une vengeance", () => {
    expect(castIntrigue(vengeance, POOL, 1, destinyCastOptions("notable"))?.roles.cible).toBe("pj");
  });

  it("seules les destinées héroïque et élu·e tirent un fil rouge", () => {
    expect(["anonymous", "notable", "heroic", "chosen"].filter((d) => destinyHasThread(d as "heroic"))).toEqual(["heroic", "chosen"]);
  });
});
