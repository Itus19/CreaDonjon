import { describe, expect, it } from "vitest";
import { ambitionDe, polesDe, siegeDuResume, siegeEnResume, siegesGardes, zSiegeTenu, type SiegeTenu } from "./sieges";

const GUERRIERE = [0, 0, 0, 0, 0, 0.6];

describe("ce que porte une personne qui pèse (V4-362)", () => {
  it("la même graine redonne la même personne", () => {
    expect(polesDe(12, GUERRIERE)).toEqual(polesDe(12, GUERRIERE));
  });

  it("ses pôles restent à trois dixièmes des mœurs de sa ville, et leur moyenne est celle de la ville", () => {
    const forces = Array.from({ length: 2_000 }, (_, g) => polesDe(g, GUERRIERE)[0]!);
    expect(Math.min(...forces)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...forces)).toBeLessThanOrEqual(9);
    expect(forces.reduce((a, b) => a + b, 0) / forces.length).toBeCloseTo(6, 0);
  });

  it("on ne veut se venger que d'une défaite, et une personne de force agrandit plus souvent", () => {
    const compte = (poles: number[], defaite: boolean, a: string) => Array.from({ length: 600 }, (_, g) => ambitionDe(g, "throne", poles, defaite)).filter((x) => x === a).length;
    expect(compte([8, 0, 0, 0], false, "avenge")).toBe(0);
    expect(compte([8, 0, 0, 0], true, "avenge")).toBeGreaterThan(100);
    expect(compte([8, 0, 0, 0], false, "expand")).toBeGreaterThan(2 * compte([-8, 0, 0, 0], false, "expand"));
  });

  it("un siège gardé au résumé se relit tel quel", () => {
    const s: SiegeTenu = { genre: "throne", id: "s-1", rang: 3, prise: 812, acces: "usurpation", defaite: 801, union: { annee: 815, etat: "s-2" }, poles: [6, -2, 0, 4] };
    expect(siegeDuResume(zSiegeTenu.parse(siegeEnResume("figure:war_end:820:s-1", s)))).toEqual(s);
  });
});

describe("le budget des sièges", () => {
  it("garde les trônes d'abord, les institutions et les petites bandes en dernier, et jamais plus que le budget", () => {
    const vivants = [
      ...Array.from({ length: 400 }, (_, k) => ({ genre: "institution" as const, id: `i-${k}`, force: 0.6 + k / 1_000 })),
      { genre: "band" as const, id: "petite", force: 40 },
      { genre: "band" as const, id: "grande", force: 300 },
      { genre: "throne" as const, id: "s-1", force: 1 },
    ];
    const gardes = siegesGardes(vivants);
    expect(gardes).toHaveLength(300);
    expect(gardes.slice(0, 2).map((s) => s.id)).toEqual(["s-1", "grande"]);
    expect(gardes[2]!.id).toBe("i-399");
    expect(gardes.some((s) => s.id === "petite")).toBe(false);
  });
});
