import { describe, expect, it } from "vitest";
import { apportDeCueillette, cueilletteEcrite, ddDeCueillette, phraseDeCueillette } from "./cueillette";
import type { Voyage } from "./route";
import { NOURRITURE_QUOTA_KG } from "../rules/survival";

const enRoute = (terrain: "forest" | "mountain" | null, kind: "road" | "sea" = "road"): Voyage =>
  ({ troncons: [{ from: "a", to: "b", toName: "B", kind, km: 30, terrain, rythme: kind === "sea" ? null : "normal", kmh: 4.8 }], index: 0, kmFaits: 10 }) as unknown as Voyage;

describe("V3.2-233 — chercher de quoi manger en route", () => {
  it("lit ce que le joueur écrit", () => {
    expect(cueilletteEcrite("Je chasse un peu avant la nuit")).toBe(true);
    expect(cueilletteEcrite("je cherche de quoi manger dans les fourrés")).toBe(true);
    expect(cueilletteEcrite("Je pose des collets")).toBe(true);
    expect(cueilletteEcrite("« je chasse », dit-il en riant")).toBe(false);
    expect(cueilletteEcrite("je mange ma ration")).toBe(false);
  });

  it("le DD suit le terrain : forêt 10, montagne 20, rien en mer", () => {
    expect(ddDeCueillette(enRoute("forest"))).toBe(10);
    expect(ddDeCueillette(enRoute("mountain"))).toBe(20);
    expect(ddDeCueillette(enRoute(null, "sea"))).toBeNull();
  });

  it("une réussite nourrit pour la journée, même au plus bas dé", () => {
    const apport = apportDeCueillette(1, 1, 0);
    expect(apport.nourritureKg).toBeGreaterThanOrEqual(NOURRITURE_QUOTA_KG * 0.9);
    expect(apportDeCueillette(4, 3, 2)).toEqual({ nourritureKg: 2.72, eauL: 18.9 });
    expect(phraseDeCueillette({ total: 8, dd: 10, apport: null })).toContain("raté");
  });
});
