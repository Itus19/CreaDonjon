import { describe, expect, it } from "vitest";
import { viseeDeRecolte } from "../nature/lexique";
import { ddDeRecolte } from "../nature/recolte";
import { NOURRITURE_QUOTA_KG } from "../rules/survival";
import { apportDeCueillette } from "./cueillette";

// Depuis V4-76, la phrase se lit dans `nature/lexique.ts` et le DD dans `nature/recolte.ts` ;
// en mer, rien ne se cueille : `server/services/recolte.test.ts`.
describe("V3.2-233 — chercher de quoi manger en route", () => {
  it("lit ce que le joueur écrit", () => {
    expect(viseeDeRecolte("Je chasse un peu avant la nuit")).not.toBeNull();
    expect(viseeDeRecolte("je cherche de quoi manger dans les fourrés")).not.toBeNull();
    expect(viseeDeRecolte("Je pose des collets")).not.toBeNull();
    expect(viseeDeRecolte("« je chasse », dit-il en riant")).toBeNull();
    expect(viseeDeRecolte("je mange ma ration")).toBeNull();
  });

  it("le DD suit le terrain, dans une réserve ordinaire : forêt 10, montagne 20", () => {
    expect(ddDeRecolte("forest", "ordinaire")).toBe(10);
    expect(ddDeRecolte("mountain", "ordinaire")).toBe(20);
  });

  it("une réussite nourrit pour la journée, même au plus bas dé", () => {
    const apport = apportDeCueillette(1, 1, 0);
    expect(apport.nourritureKg).toBeGreaterThanOrEqual(NOURRITURE_QUOTA_KG * 0.9);
    expect(apportDeCueillette(4, 3, 2)).toEqual({ nourritureKg: 2.72, eauL: 18.9 });
  });
});
