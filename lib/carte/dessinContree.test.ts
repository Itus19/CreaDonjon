import { describe, expect, it } from "vitest";
import { EAU, OUVRAGE, SOL, VOIE } from "@/src/core/worldgen/contree/codes";
import { assembler } from "@/src/core/worldgen/contree/assemblage";
import { tirerLaCellule } from "@/src/core/worldgen/contree/cellule";
import { mondeDEssai } from "@/src/core/worldgen/contree/essai";
import { cellulesDeLaFenetre, fenetreAutour } from "@/src/core/worldgen/contree/fenetre";
import { vueDeContreeConnue } from "@/src/core/worldgen/contree/vueDeContree";
import { dessinDeLaContree, etiquettesLisibles } from "./dessinContree";

/** V5-12 — une fenêtre de trois cases sur deux, écrite octet par octet comme le serveur l'envoie. */
const cadre = { i0: 10, j0: 20, l: 3, h: 2 };
const vue = (cases: [sol: number, eau?: number, voie?: number, ouvrage?: number][]) => ({
  cadre,
  cases: btoa(cases.map(([sol, eau = 0, voie = 0, ouvrage = 0]) => String.fromCharCode(sol | (eau << 4), voie | (ouvrage << 2))).join("")),
});
const HORS: [number] = [SOL.hors];

describe("dessinDeLaContree", () => {
  it("peint chaque genre de sol d'un seul tracé, par bandes, et laisse l'inconnu vide", () => {
    const d = dessinDeLaContree(vue([[SOL.bois], [SOL.bois], [SOL.champ], HORS, [SOL.bois], HORS]));
    expect(d.sols.map((s) => s.d)).toEqual(["M2 0h1v1h-1z", "M0 0h2v1h-2zM1 1h1v1h-1z"]);
    expect(d.vide).toBe(false);
    expect(dessinDeLaContree(vue([HORS, HORS, HORS, HORS, HORS, HORS])).vide).toBe(true);
  });

  it("relie les voies de centre à centre, et un sentier à la route où il finit", () => {
    const L = SOL.lande;
    const d = dessinDeLaContree(vue([[L, 0, VOIE.route], [L, 0, VOIE.route], [L], [L], [L, 0, VOIE.sentier], [L]]));
    expect(d.traits).toEqual([
      { genre: "sentier", d: "M1.5 1.5l0 -1" },
      { genre: "route", d: "M0.5 0.5l1 0" },
    ]);
  });

  it("marque un pont, et une rivière qui se jette dans la mer", () => {
    const d = dessinDeLaContree(vue([[SOL.eau, EAU.riviere, VOIE.route, OUVRAGE.pont], [SOL.eau, EAU.mer], [SOL.eau, EAU.mer], HORS, HORS, HORS]));
    expect(d.ponts).toEqual([{ x: 0.5, y: 0.5 }]);
    expect(d.mer).toBe("M1 0h2v1h-2z");
    expect(d.traits.find((t) => t.genre === "riviere")?.d).toBe("M0.5 0.5l1 0");
  });

  it("ne garde que les noms qui se lisent, les plus importants d'abord", () => {
    const e = (cle: string, x: number, y: number) => ({ cle, texte: "Hornver", x, y, taille: 1 });
    expect([...etiquettesLisibles([e("ville", 5, 5), e("dessus", 6, 5), e("dessous", 5, 7), e("loin", 12, 5)])]).toEqual(["ville", "dessous", "loin"]);
  });

  it("un sol que la page ne connaît pas se montre par un caractère", () => {
    expect(dessinDeLaContree(vue([[15], HORS, HORS, HORS, HORS, HORS])).replis).toEqual([{ x: 0.5, y: 0.5 }]);
  });

  it("sait peindre tous les sols d'une vraie fenêtre", () => {
    const { monde } = mondeDEssai();
    // Au bord de la rivière du monde d'essai, qui traverse la cellule 6.
    const f = fenetreAutour({ x: 100, y: 45 });
    const contree = assembler(f, cellulesDeLaFenetre(monde, f).map((c) => tirerLaCellule(monde, c)));
    const d = dessinDeLaContree(vueDeContreeConnue({ contree, villes: [], nommer: (h) => h.id, connu: null }));
    expect(d.replis).toEqual([]);
    expect(d.sols.length).toBeGreaterThan(3);
    expect(d.traits.map((t) => t.genre)).toEqual(["riviere", "chemin", "route"]);
  });
});
