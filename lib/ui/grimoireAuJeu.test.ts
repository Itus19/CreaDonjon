import { describe, expect, it } from "vitest";
import type { SortDuGrimoire } from "@/src/server/services/atelierDeMagie";
import { sortsAppris } from "@/src/core/rules/castableSpells";
import { avecLesPrieres, grimoireAuJeu } from "./grimoireAuJeu";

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

  it("V5-34 : les prières s'ajoutent aux sorts de la page, et se paient en Faveur", () => {
    const g = grimoireAuJeu({ reserve: null, grimoire: [], prieres: { faveur: 2, sorts: [sort("soin", 2), sort("relever", 5)] } });
    expect(g.sorts.soin!.bloque).toBeUndefined();
    expect(g.sorts.relever!.bloque).toBe("sans_faveur");
    const page = { __v: 1 as const, sources: [], known: [{ ref: { kind: "rule" as const, key: "flamme" }, origin: "recipe" }], prepared: [], slot_override: null };
    expect(avecLesPrieres(page, g)!.known.map((k) => k.ref.kind === "rule" && k.ref.key)).toEqual(["flamme", "soin", "relever"]);
    expect(avecLesPrieres(page, null)).toBe(page);
    expect(sortsAppris(avecLesPrieres(page, g)!.known)).toEqual(["flamme"]);
  });

  it("les sorts que prête une puissance se paient en crédit, à côté des prières (V5-35)", () => {
    const g = grimoireAuJeu({ reserve: null, grimoire: [], prieres: { faveur: 9, sorts: [sort("soin", 2)] }, prets: { credit: 1, sorts: [sort("feu", 2)] } });
    expect(g.sorts.feu!.bloque).toBe("sans_credit");
    expect(g.sorts.soin!.bloque).toBeUndefined();
    expect(g.prieres).toEqual(["soin", "feu"]);
  });
});
