import { describe, expect, it } from "vitest";
import { MONDE_ESSAI } from "../../mondeEssai";
import { evaluer, fourchetteDe, passer, VERIFICATIONS, type Verification } from ".";

/**
 * V4-223 — le banc en test léger : une graine, 300 ans, jamais contre la
 * base. Les réglages se lisent au banc entier (`npm run apercu:coherence`) ;
 * ici, chaque vérification doit se mesurer, et les invariants tenir.
 */
describe("le banc de cohérence (V4-223)", () => {
  const passage = passer(MONDE_ESSAI, 300);
  const toutes = VERIFICATIONS.flatMap((t) => t.verifications);

  it("donne à chaque vérification une clé unique et une mesure lisible", () => {
    expect(new Set(toutes.map((v) => v.cle)).size).toBe(toutes.length);
    for (const v of toutes) {
      const r = evaluer(v, [passage]);
      if (r.valeur !== null) expect(Number.isFinite(r.valeur)).toBe(true);
    }
  });

  it("tient ses invariants sur une graine", () => {
    for (const v of toutes.filter((x) => x.invariant)) expect(evaluer(v, [passage]), v.cle).toMatchObject({ ecart: false });
  });

  it("agrège plusieurs mondes par Σ compte / Σ total, ou par le pire monde", () => {
    const v = (agregat?: "max"): Verification => ({ cle: "x", libelle: "x", max: 0.5, ...(agregat ? { agregat } : {}), mesure: (p) => (p.annees === 300 ? { compte: 1, total: 4 } : { compte: 3, total: 4 }) });
    const autre = { ...passage, annees: 301 };
    expect(evaluer(v(), [passage, autre])).toMatchObject({ valeur: 0.5, ecart: false });
    expect(evaluer(v("max"), [passage, autre])).toMatchObject({ valeur: 0.75, ecart: true });
  });

  it("prend la fourchette de la durée simulée", () => {
    const v: Verification = { cle: "x", libelle: "x", court: { max: 3 }, long: { min: 1 }, mesure: () => ({ compte: 0, total: 1 }) };
    expect(fourchetteDe(v, 300)).toEqual({ max: 3 });
    expect(fourchetteDe(v, 2_000)).toEqual({ min: 1 });
  });

  it("laisse sans objet une mesure sans total, et le budget sans chronomètre", () => {
    const budget = toutes.find((v) => v.cle === "temps_total");
    expect(budget && evaluer(budget, [passage]).valeur).toBeNull();
  });
});
