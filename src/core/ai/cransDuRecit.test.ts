import { describe, expect, it } from "vitest";
import { CRANS_DU_RECIT, conseillerCran } from "./cransDuRecit";

describe("CRANS_DU_RECIT (V4-17, ADR 0148)", () => {
  it("du petit au grand : un récit plus long, plus de matière, plus de budget", () => {
    const [petit, moyen, grand] = [CRANS_DU_RECIT.petit, CRANS_DU_RECIT.moyen, CRANS_DU_RECIT.grand];
    expect([petit.mots.max, moyen.mots.max, grand.mots.max]).toEqual([150, 250, 400]);
    expect(petit.budgetContexte).toBeLessThan(moyen.budgetContexte);
    expect(moyen.budgetContexte).toBeLessThan(grand.budgetContexte);
    for (const section of petit.sections) expect(moyen.sections.has(section)).toBe(true);
    for (const section of moyen.sections) expect(grand.sections.has(section)).toBe(true);
  });

  it("au cran petit, les budgets de l'ADR 0148 (point 5)", () => {
    expect(CRANS_DU_RECIT.petit.budgetConsigne).toBeLessThanOrEqual(600);
    expect(CRANS_DU_RECIT.petit.budgetContexte).toBeLessThanOrEqual(900);
  });
});

describe("conseillerCran", () => {
  /** Un récit de 150 jetons (100 mots) à la vitesse voulue. */
  const a = (motsParSeconde: number) => ({ ms: (100 / motsParSeconde) * 1000, jetons: 150 });
  const conseil = (...vitesses: number[]) => conseillerCran({ mesures: vitesses.map(a), appels: vitesses.length, appelsSansReponse: 0 });

  it("le plus grand cran qui tient dans l'attente visée", () => {
    expect(conseil(20, 20, 20)?.cran).toBe("grand");
    expect(conseil(7, 7, 7)?.cran).toBe("moyen");
    expect(conseil(3, 3, 3)?.cran).toBe("petit");
  });

  it("la médiane : un appel aberrant ne change pas le conseil, et la vitesse est rendue", () => {
    const c = conseil(7, 7, 60);
    expect(c?.cran).toBe("moyen");
    expect(c?.motsParSeconde).toBeCloseTo(7);
  });

  it("rien à conseiller sans assez de récits ; une mesure nulle ne compte pas", () => {
    expect(conseil()).toBeNull();
    expect(conseil(20)).toBeNull();
    expect(conseillerCran({ mesures: [a(20), { ms: 0, jetons: 10 }, { ms: 10, jetons: 0 }], appels: 3, appelsSansReponse: 0 })).toBeNull();
  });

  it("la plupart des derniers appels sans réponse : petit, même sans mesure", () => {
    expect(conseillerCran({ mesures: [], appels: 4, appelsSansReponse: 3 })).toEqual({ cran: "petit", motsParSeconde: null });
    expect(conseillerCran({ mesures: [a(20), a(20)], appels: 5, appelsSansReponse: 1 })?.cran).toBe("grand");
    expect(conseillerCran({ mesures: [], appels: 1, appelsSansReponse: 1 })).toBeNull();
  });
});
