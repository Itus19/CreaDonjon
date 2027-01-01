import { describe, expect, it } from "vitest";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { desastreDuSort, estFrappe, faitsDUneCatastrophe, noterLaCatastrophe, villeApresLaCatastrophe } from "./catastrophe";

describe("un sort démesuré sur une ville (V5-41)", () => {
  const boule = { rayon: 1500, tranches: 4, type: "fire", population: 20_000 };
  it("le critère : une boule de feu de 1,5 km y écrit une catastrophe datée, avec ses morts", () => {
    const desastre = desastreDuSort(boule)!;
    expect(desastre).toMatchObject({ touchee: 1, nombre: 14_000, reserves: 0.8, lieux: 0.8 });
    const faits = faitsDUneCatastrophe({ quand: { annee: 1200, saison: 1 }, siteId: "v", ville: "Hornver", type: "fire", desastre });
    expect(faits.map((f) => [f.genre, f.force, f.annee, f.saison])).toEqual([["catastrophe", 0.7, 1200, 1], ["reserves_detruites", 0.8, 1200, 1], ["choc_de_regime", -70, 1200, 1]]);
    expect(faits[0]!.titre).toBe("Le feu s'abat sur Hornver : 14 000 morts");
  });
  it("plus petit, plus faible ou d'un autre élément, il tue moins ; sous 150 m, rien", () => {
    expect(desastreDuSort({ ...boule, rayon: 149 })).toBeNull();
    expect(desastreDuSort({ ...boule, rayon: 150 })!.nombre).toBe(742);
    expect(desastreDuSort({ ...boule, tranches: 1 })!.nombre).toBe(8400);
    expect(desastreDuSort({ ...boule, type: "lightning" })!.nombre).toBe(8000);
  });
  it("frappe les mêmes gens à chaque relecture, dans la proportion dite", () => {
    const touches = Array.from({ length: 1000 }, (_, i) => estFrappe("g", `p${i}`, 0.7)).filter(Boolean).length;
    expect(touches).toBeGreaterThan(640);
    expect(touches).toBeLessThan(760);
    expect([estFrappe("g", "x", 0), estFrappe("g", "x", 1)]).toEqual([false, true]);
  });
  it("la ville perd ses morts tant que sa page ne les compte pas ; deux sorts se composent", () => {
    const page = { population: 20_000 } as SettlementBlockData;
    const une = noterLaCatastrophe(undefined, { jour: 3, type: "fire", population: 20_000, desastre: desastreDuSort(boule)!, tombes: ["pnj-1"] });
    const vue = villeApresLaCatastrophe(page, une);
    expect(vue.population).toBe(6000);
    expect(villeApresLaCatastrophe(vue, une)).toBe(vue);
    const deux = noterLaCatastrophe(une, { jour: 4, type: "fire", population: 6000, desastre: desastreDuSort({ ...boule, population: 6000 })!, tombes: ["pnj-2"] });
    expect(deux).toMatchObject({ avant: 20_000, nombre: 18_200, tombes: ["pnj-1", "pnj-2"] });
    expect(villeApresLaCatastrophe(page, deux).population).toBe(1800);
    // L'histoire a récrit la page : ses morts y sont déjà.
    expect(villeApresLaCatastrophe({ population: 6400 } as SettlementBlockData, une).population).toBe(6400);
  });
});
