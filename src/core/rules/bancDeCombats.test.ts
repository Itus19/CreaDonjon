import { describe, expect, it } from "vitest";
import { mesurerLeCombat, personnageDuBanc, TYPES_DU_BANC, type Combattant } from "./bancDeCombats";

const REGLAGE = { combats: 1000, graine: 24 };
const EN_ARMES = TYPES_DU_BANC.filter((t) => !t.magie).map(personnageDuBanc);

describe("le banc de combats (V5-24)", () => {
  it("entre égaux en armes, 40 à 60 % des coups touchent à tous les niveaux mesurés, et un duel dure 4 à 6 rounds", () => {
    for (const p of EN_ARMES) {
      const m = mesurerLeCombat(p, p, REGLAGE);
      for (const part of [m.touche.premier, m.touche.second]) {
        expect(part, p.nom).toBeGreaterThanOrEqual(0.4);
        expect(part, p.nom).toBeLessThanOrEqual(0.6);
      }
      expect([4, 5, 6], p.nom).toContain(m.rounds);
    }
  });
  it("le duel entre égaux est équitable, et l'expérience l'emporte", () => {
    for (const p of EN_ARMES) expect(Math.abs(mesurerLeCombat(p, p, REGLAGE).victoires - 0.5), p.nom).toBeLessThan(0.05);
    for (let i = 1; i < EN_ARMES.length; i++) expect(mesurerLeCombat(EN_ARMES[i]!, EN_ARMES[i - 1]!, REGLAGE).victoires, EN_ARMES[i]!.nom).toBeGreaterThan(0.9);
  });
  it("la même graine rend la même mesure", () => {
    const [a, b] = [EN_ARMES[0]!, EN_ARMES[1]!];
    expect(mesurerLeCombat(a, b, REGLAGE)).toEqual(mesurerLeCombat(a, b, REGLAGE));
  });
  it("deux camps qui ne se blessent pas s'arrêtent sans vainqueur ; un souffle passe la CA et se divise par deux", () => {
    const inerte: Combattant = { ...EN_ARMES[0]!, round: [] };
    expect(mesurerLeCombat(inerte, inerte, { combats: 3, graine: 1 })).toEqual({ victoires: 0, rounds: 60, touche: { premier: 0, second: 0 } });
    const souffle: Combattant = { ...inerte, nom: "Souffle", zone: { name: "Souffle", ability: "dex", dc: 99, zone: null, failDamage: { count: 0, faces: 0, bonus: 50, type: "fire" }, failCondition: null, halfOnSuccess: true } };
    expect(mesurerLeCombat(souffle, inerte, { combats: 10, graine: 1 })).toMatchObject({ victoires: 1, rounds: 1 });
    const esquive: Combattant = { ...souffle, zone: { ...souffle.zone!, dc: -20 } };
    expect(mesurerLeCombat(esquive, { ...inerte, pv: 26 }, { combats: 10, graine: 1 }).rounds).toBeGreaterThan(1);
  });
});
