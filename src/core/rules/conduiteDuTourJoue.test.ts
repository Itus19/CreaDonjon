import { describe, expect, it } from "vitest";
import { bandeauDeConduite, conduiteTenue, pastilleDeConduite, tirerALaBascule } from "./conduite";

/**
 * V4-114 (esquisses solo A + table A, choix de l'auteur) — la conduite d'un
 * tour tirée UNE fois, à la bascule (le d10 de Confusion), rangée sur l'effet,
 * puis relue tout le tour : par le bandeau du personnage en solo, par la ligne
 * de l'écran de bataille à la table, et par le moteur qui joue le geste.
 */

const des = (...faces: number[]) => {
  let i = 0;
  return { nextInt: (max: number) => Math.min(max - 1, (faces[i++] ?? 1) - 1) };
};
const confusion = { table: { die: 10, entries: [{ from: 1, to: 1, order: "wander" as const }, { from: 2, to: 6, order: "halt" as const }, { from: 7, to: 8, order: "attack_random" as const }, { from: 9, to: 10, order: "free" as const }] } };

describe("tirerALaBascule", () => {
  it("une table : le dé tombe, le geste est rangé avec la marque du tour", () => {
    const t = tirerALaBascule(confusion, "3:0", des(7, 2), { aPortee: ["brug", "gobelin"] });
    expect(t).toEqual({ stamp: "3:0", roll: 7, die: 10, order: "attack_random", geste: { kind: "attack_random", targetId: "gobelin" } });
  });
  it("un ordre fixé : rien à tirer", () => {
    expect(tirerALaBascule({ order: "grovel" }, "3:0", des(), { aPortee: [] })).toBeNull();
  });
});

describe("conduiteTenue — ce que le porteur suit ce tour", () => {
  it("un ordre fixé : son geste, sans dé", () => {
    expect(conduiteTenue({ conduct: { order: "grovel" } }, "3:0")).toEqual({ order: "grovel", roll: null, die: null, geste: { kind: "grovel" } });
  });
  it("une table tirée pour CE tour : le tirage rangé", () => {
    const tirage = tirerALaBascule(confusion, "3:0", des(4), { aPortee: [] })!;
    expect(conduiteTenue({ conduct: confusion, tirage }, "3:0")).toMatchObject({ roll: 4, order: "halt", geste: { kind: "halt" } });
  });
  it("une table pas encore tirée ce tour-ci : rien (la bascule tire)", () => {
    const tirage = tirerALaBascule(confusion, "2:0", des(4), { aPortee: [] })!;
    expect(conduiteTenue({ conduct: confusion, tirage }, "3:0")).toBeNull();
  });
});

describe("bandeauDeConduite — le bandeau du personnage (solo A)", () => {
  it("Injonction « À terre »", () => {
    expect(bandeauDeConduite({ libelle: "Injonction", conduite: { order: "grovel", roll: null, die: null, geste: { kind: "grovel" } }, sourceNom: "le prêtre" })).toEqual({
      titre: "Sous Injonction : « À terre »",
      consigne: "Ce tour, tu te jettes à terre, puis ton tour s'arrête.",
    });
  });
  it("Confusion 7 : la cible nommée", () => {
    expect(bandeauDeConduite({ libelle: "Confusion", conduite: { order: "attack_random", roll: 7, die: 10, geste: { kind: "attack_random", targetId: "b" } }, sourceNom: "le mage", cibleNom: "Brug" })).toEqual({
      titre: "Confusion : d10 = 7",
      consigne: "Tu ne bouges pas, et tu frappes au hasard une créature à ton contact : Brug.",
    });
  });
  it("Domination : le camp de la source", () => {
    expect(bandeauDeConduite({ libelle: "Domination", conduite: { order: "serve", roll: null, die: null, geste: { kind: "serve" } }, sourceNom: "la liche" }).consigne).toBe(
      "Tu te bats pour le camp de la liche : tu n'attaques ni la liche ni ses alliés.",
    );
  });
});

describe("pastilleDeConduite — la ligne de l'écran de bataille (esquisse table A)", () => {
  it("un ordre fixé : le sort et l'ordre, sans dé", () => {
    expect(pastilleDeConduite({ label: "Injonction", conduct: { order: "grovel" } })).toBe("Injonction · « À terre »");
  });
  it("une table tirée : le dé et ce qu'il impose", () => {
    const tirage = { stamp: "3:0", roll: 4, die: 10, order: "halt" as const, geste: { kind: "halt" as const } };
    expect(pastilleDeConduite({ label: "Confusion", conduct: confusion, tirage })).toBe("Confusion · d10 = 4 : ne bouge pas, ne fait rien");
  });
  it("une table pas encore tirée : le dé viendra au début de son tour", () => {
    expect(pastilleDeConduite({ label: "Confusion", conduct: confusion })).toBe("Confusion · d10 au début de son tour");
  });
  it("sans conduite : rien", () => {
    expect(pastilleDeConduite({ label: "Bénédiction" })).toBeNull();
  });
});
