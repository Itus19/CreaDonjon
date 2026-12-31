import { describe, expect, it } from "vitest";
import { CHOIX, pencher, PENTES, type Contexte, type PersonneEnPlace } from "./decisions";
import { ambitionDe, ecartsDe, graineDuSiege, polesDe, type GenreDeSiege } from "./sieges";

/** V4-268 — le facteur d'une personne en place : borné, neutre en moyenne, et parlant. */
const personne = (rang: number, mores: number[], genre: GenreDeSiege = "throne", defaite = false): PersonneEnPlace => {
  const graine = graineDuSiege(7, genre, "essai", rang);
  const poles = polesDe(graine, mores);
  return { genre, ecarts: ecartsDe(graine), poles, ambition: ambitionDe(graine, genre, poles, defaite), defaite };
};
const VILLES = [[0, 0, 0, 0, 0, 0, 0, 0], [0.95, 0.9, 0.95, 0.9, 0.95, 0.9, 0.95, 0.9], [-0.6, 0.3, -0.9, 0.7, 0.1, -0.4, 0.8, -1]];

describe("le facteur d'une personne en place (V4-268)", () => {
  it("les poids d'une décision ne dépassent pas 1", () => {
    for (const c of CHOIX) {
      const p = PENTES[c];
      expect(Object.values(p.poles ?? {}).reduce((s, x) => s + Math.abs(x), 0) + (p.ambition?.[0] ?? 0) + (p.rancune ?? 0) + (p.distance ?? 0)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });

  it.each(CHOIX)("« %s » : entre 0,5 et 2, et de moyenne géométrique 1 autour d'une même ville", (choix) => {
    for (const mores of VILLES)
      for (const defaite of [false, true]) {
        let log = 0;
        const n = 4_000;
        for (let k = 0; k < n; k++) {
          // Quatre voisins, une rancune contre l'un d'eux : chacun son tour est la cible.
          const ctx: Contexte = { rancune: { contre: k % 4 === 0, part: 0.25 }, regnant: ecartsDe(graineDuSiege(9, "throne", "regnant", k)) };
          const { facteur } = pencher(choix, personne(k, mores, choix === "preach" ? "faith" : "throne", defaite), ctx);
          expect(facteur).toBeGreaterThanOrEqual(0.5);
          expect(facteur).toBeLessThanOrEqual(2);
          log += Math.log2(facteur);
        }
        expect(2 ** (log / n)).toBeGreaterThan(0.98);
        expect(2 ** (log / n)).toBeLessThan(1.02);
      }
  });

  it("deux caractères opposés font deux taux, et chacun dit pourquoi", () => {
    const base = { genre: "throne", defaite: true } as const;
    const aldene = pencher("war", { ...base, ecarts: [1, 0, 0, 0], poles: [6, 0, 0, 0], ambition: "avenge" }, { rancune: { contre: true, part: 0.25 } });
    const autre = pencher("war", { ...base, ecarts: [-1, 0, 0, 0], poles: [-1, 0, 0, 0], ambition: "keep" }, { rancune: { contre: false, part: 0 } });
    expect(aldene.facteur).toBeGreaterThan(1.5);
    expect(aldene.raisons).toEqual(["arms", "avenge"]);
    expect(autre.facteur).toBeLessThan(0.75);
    expect(autre.raisons).toEqual(["hold"]);
  });
});
