import { describe, expect, it } from "vitest";
import { barriereBloque, reveler, revealFact, type ChoseADeceler } from "./reveler";

/**
 * V4-112 (brique C16) — révéler : ce que le moteur sait autour de celui qui
 * lance, par catégorie, à travers ce qui ne bloque pas. Règles du SRD 5.2.1 :
 * Détection de la magie, Détection du mal et du bien, Détection du poison et
 * des maladies (« bloqué par 30 cm de pierre, de terre ou de bois, par 2,5 cm
 * de métal, une simple feuille dans le cas du plomb »).
 */

const chose = (c: Partial<ChoseADeceler> & { id: string }): ChoseADeceler => ({ label: c.id, known: true, distance_m: 3, barrier: null, kind: "creature", ...c });

describe("barriereBloque", () => {
  it("30 cm de pierre, de terre ou de bois ; 2,5 cm de métal ; toute feuille de plomb ; un mur de pièce", () => {
    expect(barriereBloque({ material: "stone", thickness_cm: 30 })).toBe(true);
    expect(barriereBloque({ material: "stone", thickness_cm: 20 })).toBe(false);
    expect(barriereBloque({ material: "wood", thickness_cm: 5 })).toBe(false);
    expect(barriereBloque({ material: "earth", thickness_cm: 90 })).toBe(true);
    expect(barriereBloque({ material: "metal", thickness_cm: 2.5 })).toBe(true);
    expect(barriereBloque({ material: "metal", thickness_cm: 1 })).toBe(false);
    expect(barriereBloque({ material: "lead", thickness_cm: 0.1 })).toBe(true);
    expect(barriereBloque({ material: "wall" })).toBe(true);
  });
});

describe("reveler — Détection de la magie (9 m)", () => {
  const effet = { what: "magic" as const, range_m: 9 };

  it("rend les objets et créatures magiques à 9 m, avec l'école d'un sort en cours", () => {
    const r = reveler(effet, [
      chose({ id: "garde", magic: { items: 1, spells: [] } }),
      chose({ id: "mage", magic: { items: 0, spells: [{ school: "abjuration" }] }, distance_m: 8.5 }),
      chose({ id: "epee", kind: "object", magic: { items: 1, spells: [] } }),
      chose({ id: "paysan" }),
    ]);
    expect(r.map((x) => x.id)).toEqual(["garde", "mage", "epee"]);
    expect(r.find((x) => x.id === "mage")?.schools).toEqual(["abjuration"]);
  });

  it("rien de ce qui est derrière un mur épais, ni au-delà de 9 m", () => {
    const r = reveler(effet, [
      chose({ id: "derriere-le-mur", magic: { items: 1, spells: [] }, barrier: { material: "stone", thickness_cm: 60 } }),
      chose({ id: "dans-la-piece-voisine", magic: { items: 1, spells: [] }, barrier: { material: "wall" } }),
      chose({ id: "trop-loin", magic: { items: 1, spells: [] }, distance_m: 12 }),
      chose({ id: "derriere-une-cloison", magic: { items: 1, spells: [] }, barrier: { material: "wood", thickness_cm: 3 } }),
    ]);
    expect(r.map((x) => x.id)).toEqual(["derriere-une-cloison"]);
  });
});

describe("reveler — Détection du mal et du bien", () => {
  const effet = { what: "creatures" as const, creature_types: ["aberration", "celestial", "elemental", "fey", "fiend", "undead"], range_m: 9 };

  it("perçoit la position des morts-vivants et des fiélons, pas des humanoïdes", () => {
    const r = reveler(effet, [
      chose({ id: "goule", creature_type: "undead" }),
      chose({ id: "diablotin", creature_type: "fiend", known: false, label: "Ombre sous la table" }),
      chose({ id: "aubergiste", creature_type: "humanoid" }),
      chose({ id: "inconnu", creature_type: null }),
    ]);
    expect(r.map((x) => x.id)).toEqual(["goule", "diablotin"]);
  });

  it("une créature que le personnage ne connaît pas n'est jamais nommée (découverte, règle 5)", () => {
    const r = reveler(effet, [chose({ id: "diablotin", creature_type: "fiend", known: false, label: "Ixtar le diablotin" })]);
    expect(r[0].label).toBeNull();
    expect(revealFact("Ilse", "Détection du mal et du bien", effet, r)).not.toContain("Ixtar");
    expect(revealFact("Ilse", "Détection du mal et du bien", effet, r)).toContain("un Fiélon");
  });
});

describe("reveler — Détection du poison et des maladies", () => {
  const effet = { what: "poison_disease" as const, range_m: 9 };

  it("les poisons, les créatures venimeuses et les maladies magiques, avec leur genre", () => {
    const r = reveler(effet, [
      chose({ id: "fiole", kind: "object", poison: "poison de base" }),
      chose({ id: "araignee", poison: "venin" }),
      chose({ id: "malade", disease: "fièvre de la fange" }),
      chose({ id: "sain" }),
    ]);
    expect(r.map((x) => [x.id, x.kind])).toEqual([
      ["fiole", "poison"],
      ["araignee", "poison"],
      ["malade", "disease"],
    ]);
    expect(revealFact("Ilse", "Détection du poison et des maladies", effet, r)).toContain("poison de base");
  });

  it("rien perçu : le moteur le dit", () => {
    expect(revealFact("Ilse", "Détection du poison et des maladies", effet, [])).toBe("Détection du poison et des maladies : Ilse ne perçoit rien à 9 m ou moins.");
  });
});
