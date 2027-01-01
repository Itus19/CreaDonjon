import { describe, expect, it } from "vitest";
import type { SortDuGrimoire } from "@/src/server/services/atelierDeMagie";
import { grimoireAuJeu } from "./grimoireAuJeu";

const sort = (key: string, points: number, effort: SortDuGrimoire["effort"] = { geste: "libre" }): SortDuGrimoire => ({ key, nom: key, cout: points, points, affine: 0, effort, attaque: 5, dd: 13, competences: [] });

describe("V5-42 — les sorts payés en points, sur les boutons", () => {
  it("dit le prix, et ce qui ne peut pas partir", () => {
    const g = grimoireAuJeu({ reserve: { reste: 6, max: 12 }, grimoire: [sort("flamme", 3), sort("brasier", 7), sort("tempete", 5, { geste: "forcer", de: 2, dd: 14 }), sort("deluge", 5, { geste: "refus", de: 9 })] });
    expect(g.sorts.flamme).toEqual({ points: 3, cout: 3, depasse: 0, attaque: 5, dd: 13 });
    expect(g.sorts.brasier!.bloque).toBe("sans_points");
    expect(g.sorts.tempete).toMatchObject({ force: 14, depasse: 2 });
    expect(g.sorts.tempete!.bloque).toBeUndefined();
    expect(g.sorts.deluge!.bloque).toBe("hors_atteinte");
  });

  it("sans réserve, rien ne part, pas même un sort devenu gratuit", () => {
    expect(grimoireAuJeu({ reserve: null, grimoire: [sort("naturel", 0)] }).sorts.naturel!.bloque).toBe("sans_points");
  });
});
