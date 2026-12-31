import { describe, expect, it } from "vitest";
import { zHistorySummary } from "../schemas/blocks/historySummary";
import { zSettlementHistoryPresent } from "../schemas/blocks/settlement";
import { avecLesFinancesDuMJ, financesDeLaPage, occupee, paieIci } from "./financesEnVille";
import { facteurDesFinances, type FinancesDeVille } from "./financesPresentes";
import { grandMonde } from "./history/grandMondeEssai";
import { presentPourLaVille, presentDe } from "./history/present";
import { simulateHistory } from "./history/simulate";

const base = { ...grandMonde(), politique: "alive" as const };
const F: FinancesDeVille = { base: "gates", form: "coin", collector: "communes", levy: "all_adults", command: "captains", funded: ["guard"] };

describe("les événements des finances", () => {
  it("n'arrivent que là où l'État l'a décidé, ou ne paie plus", () => {
    const f = (x: Partial<FinancesDeVille>, war: string | null = null) => ["levee", "mutinerie", "garde_sans_solde", "grenier_vide"].map((k) => facteurDesFinances(k, { finances: { ...F, ...x }, war }));
    expect(f({}, "war:1")).toEqual([1, 0, 0, 0]);
    expect(f({ unpaid: true, funded: [], cut: ["guard", "granaries"] })).toEqual([0, 1, 1, 1]);
    expect(facteurDesFinances("levee", undefined)).toBe(0);
    expect(facteurDesFinances("rixe", undefined)).toBeNull();
  });
});

describe("ce que la page d'une ville porte des finances de son État (V4-342)", () => {
  it("au réglage simple, la page n'en dit rien", () => {
    const s = simulateHistory(base, { years: 100 }).summary!;
    expect(s.present!.finances).toBeUndefined();
    expect(Object.keys(presentPourLaVille(presentDe(s.towns[0]![0], s)!))).not.toContain("finances");
  });

  it("au réglage vivant, chaque ville d'un État dit l'impôt, les armes et ce qu'on paie, sans un chiffre de trésor", () => {
    const s = zHistorySummary.parse(JSON.parse(JSON.stringify(simulateHistory({ ...base, finances: "alive" }, { years: 600 }).summary)));
    const pages = s.towns.flatMap((t) => { const p = presentDe(t[0], s); return p ? [p] : []; });
    const dites = pages.filter((p) => p.finances !== null);
    expect(dites.length).toBeGreaterThan(10);
    for (const p of dites) {
      const f = zSettlementHistoryPresent.parse(presentPourLaVille(p)).finances!;
      expect(f.funded.filter((x) => f.cut?.includes(x))).toEqual([]);
      expect(JSON.stringify(f)).not.toMatch(/\d/);
    }
    expect(new Set(dites.map((p) => p.finances!.levy)).size).toBeGreaterThan(1);
  });

  it("les axes écrits par le MJ l'emportent, et ne font rien vivre dans un monde simple", () => {
    const ville = { history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, finances: { ...F, garrison: true as const } } };
    expect(financesDeLaPage(avecLesFinancesDuMJ(ville, { fiscal: { base: "heads" }, arms: { levy: "paid" } }))).toEqual({ ...F, garrison: true, base: "heads", levy: "paid" });
    expect(avecLesFinancesDuMJ(ville, null)).toBe(ville);
    expect(paieIci(ville, "guard")).toBe(true);
    expect(occupee(ville)).toBe(true);
    const simple = { history_present: { ...ville.history_present, finances: undefined } };
    expect(avecLesFinancesDuMJ(simple, { fiscal: { base: "heads" } })).toBe(simple);
  });
});
