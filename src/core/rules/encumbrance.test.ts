import { describe, expect, it } from "vitest";
import { computeEncumbrance, contenancesDuSac, encumbranceModifiers, ftToM, kgToLb, lbToKg, mToFt, totalCarriedWeight } from "./encumbrance";
import type { InventoryItem } from "../schemas/blocks/inventory";

// Seuils verifies dans le texte de regle du SRD 2014 (data/srd/srd-2014.json,
// Rule-Sections "using-each-ability", variante "Encumbrance") : capacite de
// charge = FOR x 15, encombre au-dela de FOR x 5, lourdement encombre
// au-dela de FOR x 10. Depuis V3.1-115, ces seuils viennent des regles de
// personnage du ruleset : ces tests passent la variante de 2014 en donnee.
const VARIANTE_2014 = {
  capacity_per_strength_lb: 15,
  tiers: [
    { above_per_strength_lb: 5, speed_penalty_ft: 10, disadvantage: [] },
    { above_per_strength_lb: 10, speed_penalty_ft: 20, disadvantage: ["str" as const, "dex" as const, "con" as const] },
  ],
};

describe("computeEncumbrance", () => {
  it("V4-97 : un porteur à gages (FOR 12) ajoute sa capacité et prend sa part avant les paliers", () => {
    // Sans lui, 120 lb sur FOR 10 : lourdement encombré. Il en porte jusqu'à 180 : plus rien sur le dos.
    expect(computeEncumbrance(10, 120, VARIANTE_2014).tier).toBe("heavily_encumbered");
    expect(computeEncumbrance(10, 120, VARIANTE_2014, 12)).toEqual({ carried: 120, capacity: 330, tier: "none", speedPenalty: 0, disadvantageAbilities: [] });
    expect(computeEncumbrance(10, 240, VARIANTE_2014, 12).tier).toBe("encumbered");
  });

  it("sous le seuil : aucun encombrement", () => {
    const result = computeEncumbrance(14, 50, VARIANTE_2014);
    expect(result).toEqual({ carried: 50, capacity: 210, tier: "none", speedPenalty: 0, disadvantageAbilities: [] });
  });

  it("exactement au seuil encombre (FOR x 5) : pas encore encombre (« en exces de »)", () => {
    const result = computeEncumbrance(10, 50, VARIANTE_2014);
    expect(result.tier).toBe("none");
  });

  it("juste au-dessus du seuil encombre : vitesse -10, aucun desavantage", () => {
    const result = computeEncumbrance(10, 51, VARIANTE_2014);
    expect(result).toMatchObject({ tier: "encumbered", speedPenalty: 10, disadvantageAbilities: [] });
  });

  it("exactement au seuil lourdement encombre (FOR x 10) : encore seulement encombre", () => {
    const result = computeEncumbrance(10, 100, VARIANTE_2014);
    expect(result.tier).toBe("encumbered");
  });

  it("juste au-dessus du seuil lourdement encombre : vitesse -20, desavantage FOR/DEX/CON", () => {
    const result = computeEncumbrance(10, 101, VARIANTE_2014);
    expect(result).toMatchObject({ tier: "heavily_encumbered", speedPenalty: 20, disadvantageAbilities: ["str", "dex", "con"] });
  });
});

describe("encumbranceModifiers", () => {
  it("aucun modificateur si pas encombre", () => {
    const result = computeEncumbrance(14, 50, VARIANTE_2014);
    expect(encumbranceModifiers(result, "encumbrance", "Encombrement")).toEqual([]);
  });

  it("penalite de vitesse seule si simplement encombre", () => {
    const result = computeEncumbrance(10, 51, VARIANTE_2014);
    expect(encumbranceModifiers(result, "encumbrance", "Encombrement")).toEqual([
      { target: "speed", op: "add", value: -10, layer: 6, source: "encumbrance", label: "Encombrement" },
    ]);
  });

  it("vitesse -20 + desavantage sur les jets FOR/DEX/CON (sauvegardes et competences gouvernees) si lourdement encombre", () => {
    const result = computeEncumbrance(10, 101, VARIANTE_2014);
    const modifiers = encumbranceModifiers(result, "encumbrance", "Encombrement");
    expect(modifiers).toContainEqual({ target: "speed", op: "add", value: -20, layer: 6, source: "encumbrance", label: "Encombrement" });
    expect(modifiers).toContainEqual({ target: "save.str", op: "disadvantage", layer: 6, source: "encumbrance", label: "Encombrement" });
    expect(modifiers).toContainEqual({ target: "save.dex", op: "disadvantage", layer: 6, source: "encumbrance", label: "Encombrement" });
    expect(modifiers).toContainEqual({ target: "save.con", op: "disadvantage", layer: 6, source: "encumbrance", label: "Encombrement" });
    expect(modifiers).toContainEqual({ target: "skill.athletics", op: "disadvantage", layer: 6, source: "encumbrance", label: "Encombrement" });
    expect(modifiers).toContainEqual({ target: "skill.stealth", op: "disadvantage", layer: 6, source: "encumbrance", label: "Encombrement" });
    // Aucune competence n'est gouvernee par CON (§SKILL_ABILITIES) : pas de cible skill.* attendue au-dela de FOR/DEX.
    expect(modifiers.filter((m) => m.target.startsWith("skill."))).toHaveLength(4);
  });
});

function refItem(id: string, key: string, qty: number): InventoryItem {
  return { id, qty, ref: { kind: "rule", key } };
}
function inlineItem(id: string, qty: number, weight?: number): InventoryItem {
  return weight === undefined ? { id, qty, label: "Objet" } : { id, qty, label: "Objet", weight: { value: weight, unit: "lb" } };
}

describe("lbToKg", () => {
  it("convertit une capacite en livres (FOR 14 x 15 = 210 lb) en kg, arrondi a 1 decimale", () => {
    expect(lbToKg(210)).toBe(95.3);
  });

  it("0 lb -> 0 kg", () => {
    expect(lbToKg(0)).toBe(0);
  });
});

describe("ftToM", () => {
  it("convertit une portee d'arme en pieds (portee courte de l'arc court, 80 ft) en metres, arrondi a 1 decimale", () => {
    expect(ftToM(80)).toBe(24.4);
  });

  it("0 ft -> 0 m", () => {
    expect(ftToM(0)).toBe(0);
  });
});

describe("kgToLb", () => {
  it("inverse de lbToKg (creation d'arme maison, saisie en kg) : 95.3 kg -> ~210 lb", () => {
    expect(kgToLb(95.3)).toBeCloseTo(210, 0);
  });

  it("0 kg -> 0 lb", () => {
    expect(kgToLb(0)).toBe(0);
  });
});

describe("mToFt", () => {
  it("inverse de ftToM (portee d'arme maison, saisie en metres) : 24.4 m -> ~80 ft", () => {
    expect(mToFt(24.4)).toBeCloseTo(80, 0);
  });

  it("0 m -> 0 ft", () => {
    expect(mToFt(0)).toBe(0);
  });
});

describe("totalCarriedWeight", () => {
  it("somme le poids des objets de reference (resolu par cle) multiplie par la quantite", () => {
    const items = [refItem("i1", "chain-mail", 1), refItem("i2", "dagger", 3)];
    const weightByKey = { "chain-mail": 55, dagger: 1 };
    expect(totalCarriedWeight(items, weightByKey)).toBe(55 + 3 * 1);
  });

  it("utilise le poids en ligne d'un objet sans reference", () => {
    const items = [inlineItem("i1", 2, 5)];
    expect(totalCarriedWeight(items, {})).toBe(10);
  });

  it("compte 0 pour un objet de reference dont le poids n'est pas resolu, ou un objet en ligne sans poids renseigne", () => {
    const items = [refItem("i1", "objet-maison", 1), inlineItem("i2", 4)];
    expect(totalCarriedWeight(items, { "objet-maison": null })).toBe(0);
  });
});

describe("V4-196 — les contenances du sac", () => {
  it("lit `contain.lb` sur la fiche magique posée ou sur la référence de la ligne", () => {
    const items = [
      { id: "sac", qty: 1, ref: { kind: "rule" as const, key: "bag-of-holding" } },
      { id: "besace", qty: 1, ref: { kind: "rule" as const, key: "backpack" }, magic: { kind: "rule" as const, key: "bag-of-holding" } },
      { id: "corde", qty: 1, ref: { kind: "rule" as const, key: "rope" } },
    ];
    const mods = { "bag-of-holding": { modifiers: [{ target: "contain.lb", op: "set", value: 500 }] } };
    expect(contenancesDuSac(items, mods)).toEqual({ sac: 500, besace: 500 });
  });
});
