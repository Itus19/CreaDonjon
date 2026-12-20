import { describe, expect, it } from "vitest";
import { initiativeAvecBonus, lignesDuBonusDInitiative, type LigneDInitiative } from "./bonusDInitiative";

// V4-197 — données inventées : un porteur et ses alliés, sur le plan (1 case = 1,5 m) ou sans plan.
const ligne = (id: string, o: Partial<LigneDInitiative>): LigneDInitiative => ({ id, allie: true, porteur: false, initiative: 12, pos: null, ...o });

describe("V4-197 — bonus d'Initiative partagé (Pirouettes coordonnées)", () => {
  it("le porteur et les alliés à portée, jamais un adversaire", () => {
    const lignes = [
      ligne("barde", { porteur: true, pos: { x: 0, y: 0 } }),
      ligne("proche", { pos: { x: 6, y: 0 } }),
      ligne("loin", { pos: { x: 12, y: 0 } }),
      ligne("gobelin", { allie: false, pos: { x: 1.5, y: 0 } }),
    ];
    expect(lignesDuBonusDInitiative(lignes, 9)).toEqual(["barde", "proche"]);
  });

  it("sans plan, tous les alliés ; un allié sans jet d'Initiative attend le sien", () => {
    const lignes = [ligne("barde", { porteur: true }), ligne("mira", {}), ligne("brann", { initiative: null })];
    expect(lignesDuBonusDInitiative(lignes, 9)).toEqual(["barde", "mira"]);
  });

  it("un allié Aveuglé et Assourdi ne reçoit rien", () => {
    const lignes = [ligne("barde", { porteur: true }), ligne("mira", { etats: ["Aveuglé", "Assourdi"] }), ligne("brann", { etats: ["Aveuglé"] })];
    expect(lignesDuBonusDInitiative(lignes, 9)).toEqual(["barde", "brann"]);
  });

  it("borné comme la base", () => {
    expect(initiativeAvecBonus(35, 10)).toBe(40);
    expect(initiativeAvecBonus(8, 6)).toBe(14);
  });
});
