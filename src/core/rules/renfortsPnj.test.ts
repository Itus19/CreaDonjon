import { describe, expect, it } from "vitest";
import { aSonArmeSpirituelle, attaqueDArmeSpirituelle, cibleDArmeSpirituelle, cibleDeDissipation, cibleDeRestauration, modificateursDeBenediction, marqueDArmeSpirituelle, ciblesDeBenediction, desDeBenediction, marqueDeBenediction, marqueDeSanctuaire, sanctuaireDe, sanctuairesEchus, sansSanctuaire } from "./renfortsPnj";

/** V4-176 — les sorts de renfort qu'un PNJ lance en action bonus (Aide divine) : Bénédiction et Sanctuaire, en marques. */

describe("Bénédiction", () => {
  it("lui d'abord, puis ses alliés debout à 9 m au plus, les plus proches, trois en tout", () => {
    const allies = [
      { id: "a", pv: 5, distance: 3 },
      { id: "b", pv: 0, distance: 1 },
      { id: "c", pv: 9, distance: 12 },
      { id: "d", pv: 9, distance: null },
      { id: "e", pv: 9, distance: 1.5 },
    ];
    expect(ciblesDeBenediction("moi", allies)).toEqual(["moi", "e", "a"]);
    expect(ciblesDeBenediction("moi", [])).toEqual(["moi"]);
  });
  it("le d4 de la marque, une seule fois même sous deux Bénédictions", () => {
    expect(desDeBenediction([marqueDeBenediction("p1"), marqueDeBenediction("p2"), "prone"])).toEqual([{ count: 1, faces: 4, label: "Bénédiction" }]);
    expect(desDeBenediction(["prone"])).toEqual([]);
  });
});

describe("Sanctuaire", () => {
  it("V4-184 : posé au round 3, il dure une minute (10 rounds) ; sans round (marques d'avant), il tient", () => {
    const m = marqueDeSanctuaire("p1", 13, 3);
    expect(sanctuaireDe([m])).toEqual({ lanceurId: "p1", dd: 13, marque: "sanctuaire:p1:13:3" });
    expect(sanctuairesEchus([m, "prone"], 12)).toEqual([]);
    expect(sanctuairesEchus([m, "prone"], 13)).toEqual([m]);
    expect(sanctuairesEchus([marqueDeSanctuaire("p1", 13)], 99)).toEqual([]);
  });

  it("la marque garde le lanceur et le DD", () => {
    expect(sanctuaireDe(["prone", marqueDeSanctuaire("p1", 13)])).toEqual({ lanceurId: "p1", dd: 13, marque: "sanctuaire:p1:13" });
    expect(sanctuaireDe(["prone"])).toBeNull();
  });
  it("attaquer le fait tomber", () => {
    expect(sansSanctuaire(["prone", marqueDeSanctuaire("p1", 13)])).toEqual(["sanctuaire:p1:13"]);
  });
});

describe("V4-184 — Arme spirituelle", () => {
  it("sa marque, à son nom", () => {
    expect(aSonArmeSpirituelle([marqueDArmeSpirituelle("f")], "f")).toBe(true);
    expect(aSonArmeSpirituelle([marqueDArmeSpirituelle("g")], "f")).toBe(false);
  });

  it("la frappe : attaque de sort au corps à corps, 1d8 + mod de force, +1d8 par niveau au-dessus du 2e", () => {
    expect(attaqueDArmeSpirituelle({ bonusAttaque: 4, modIncantation: 2 })).toEqual({ name: "Arme spirituelle", melee: true, ranged: false, attackBonus: 4, damage: [{ count: 1, faces: 8, bonus: 2, type: "force" }] });
    expect(attaqueDArmeSpirituelle({ bonusAttaque: 4, modIncantation: 2, niveau: 4 }).damage[0]!.count).toBe(3);
  });

  it("vise sa cible du tour si elle est à 18 m, sinon l'ennemi debout le plus proche", () => {
    const ennemis = [
      { id: "loin", pv: 9, distance: 25 },
      { id: "pres", pv: 9, distance: 4 },
      { id: "tombe", pv: 0, distance: 1 },
      { id: "visee", pv: 9, distance: 12 },
    ];
    expect(cibleDArmeSpirituelle(ennemis, "visee")?.id).toBe("visee");
    expect(cibleDArmeSpirituelle(ennemis, "loin")?.id).toBe("pres");
    expect(cibleDArmeSpirituelle([{ id: "x", pv: 3, distance: null }], null)?.id).toBe("x");
  });
});

describe("Restauration partielle et Dissipation de la magie (V4-184)", () => {
  it("l'état le plus grave d'un allié au contact", () => {
    expect(cibleDeRestauration([{ id: "a", etats: ["poisoned"], distance: 1 }, { id: "b", etats: ["paralyzed"], distance: 1.5 }])).toEqual({ id: "b", etat: "paralyzed" });
    expect(cibleDeRestauration([{ id: "a", etats: ["paralyzed"], distance: 6 }])).toBeNull();
    expect(cibleDeRestauration([{ id: "a", etats: ["prone"], distance: null }])).toBeNull();
  });
  it("l'allié que des sorts adverses gênent le plus, à 36 m", () => {
    const e = (instanceId: string, conditions: string[]) => ({ instanceId, label: instanceId, conditions });
    expect(cibleDeDissipation([{ id: "a", distance: 10, effets: [e("lent", ["slowed"])] }, { id: "b", distance: 20, effets: [e("immo", ["paralyzed"]), e("peur", ["frightened"])] }])).toEqual({ id: "b", effets: [{ instanceId: "immo", label: "immo" }, { instanceId: "peur", label: "peur" }] });
    expect(cibleDeDissipation([{ id: "a", distance: 40, effets: [e("immo", ["paralyzed"])] }])).toBeNull();
    expect(cibleDeDissipation([{ id: "a", distance: 5, effets: [e("bonus", [])] }])).toBeNull();
  });
});

describe("Bénédiction sur le personnage (V4-184)", () => {
  it("+1d4 aux attaques et aux sauvegardes, en modificateurs de fiche", () => {
    expect(modificateursDeBenediction().map((m) => [m.target, m.op])).toEqual([["attack", "add"], ["save", "add"]]);
  });
});
