import { describe, expect, it } from "vitest";
import { offrirRelance, trancherRelance } from "./inspirationHeroique";

describe("V4-119 — l'Inspiration héroïque dépensée en solo (esquisse B)", () => {
  it("l'offre : un d20 de test, d'attaque ou de sauvegarde, avec l'inspiration, et pas sur un 20", () => {
    expect(offrirRelance({ kind: "skill_check", naturel: 4, inspiration: 1 })).toBe(true);
    expect(offrirRelance({ kind: "weapon_attack", naturel: 12, inspiration: 1 })).toBe(true);
    expect(offrirRelance({ kind: "saving_throw", naturel: 1, inspiration: 2 })).toBe(true);
    expect(offrirRelance({ kind: "skill_check", naturel: 20, inspiration: 1 })).toBe(false);
    expect(offrirRelance({ kind: "skill_check", naturel: 4, inspiration: 0 })).toBe(false);
    expect(offrirRelance({ kind: "weapon_damage", naturel: 4, inspiration: 1 })).toBe(false);
    expect(offrirRelance({ kind: "initiative", naturel: 4, inspiration: 1 })).toBe(false);
  });

  it("« Garder » : le jet tel qu'il est tombé, sans rien dépenser", () => {
    expect(trancherRelance({ offre: { natural: 4, total: 9 }, inspiration: 1, relancer: false, nouveauD20: 17 })).toEqual({ natural: 4, total: 9, depense: false });
  });

  it("« Relancer » : le nouveau d20 remplace l'ancien, le reste du total (modificateur, dés de bonus) est gardé", () => {
    expect(trancherRelance({ offre: { natural: 4, total: 9 }, inspiration: 1, relancer: true, nouveauD20: 17 })).toEqual({ natural: 17, total: 22, avant: 4, depense: true });
    // La règle 2024 : on garde le nouveau, même pire.
    expect(trancherRelance({ offre: { natural: 12, total: 17 }, inspiration: 1, relancer: true, nouveauD20: 2 })).toEqual({ natural: 2, total: 7, avant: 12, depense: true });
  });

  it("« Relancer » sans inspiration : refusé", () => {
    expect(trancherRelance({ offre: { natural: 4, total: 9 }, inspiration: 0, relancer: true, nouveauD20: 17 })).toEqual({ refus: "no_inspiration" });
  });
});
