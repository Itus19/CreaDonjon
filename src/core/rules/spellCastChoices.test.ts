import { describe, expect, it } from "vitest";
import { spellGenre, spellNeedsTarget } from "./spellCast";
import { effectsV1ToV2 } from "./spellForm";
import { chooseDamageType, detectionHolds, detectionUntil, matchingDice, nextLeapTarget, magicAurasFact, type MagicAura } from "./spellCastChoices";

const FORMULE = { op: "dice", count: 3, faces: 8 } as const;

describe("spellGenre — V3.2-213, les nouveaux genres", () => {
  it("des PV temporaires ne sont pas des soins (Simulacre de vie)", () => {
    expect(spellGenre(effectsV1ToV2({ effects: [{ id: "e", formula: FORMULE, grant: "temp_hp" }] }))).toBe("temp_hp");
  });
  it("un effet décrit, sans mécanique (Élémentalisme, Réparation)", () => {
    expect(spellGenre(effectsV1ToV2({ effects: [{ id: "e", described: { fr: "Une brise se lève." } }] }))).toBe("described");
  });
  it("une détection (Détection de la magie)", () => {
    expect(spellGenre(effectsV1ToV2({ effects: [{ id: "e", detect: { what: "magic", range_m: 9 } }] }))).toBe("detect");
  });
  it("une attaque au type choisi reste une attaque (Orbe chromatique)", () => {
    expect(spellGenre(effectsV1ToV2({ effects: [{ id: "e", attack: { range: "ranged" }, formula: FORMULE, damage_type_choice: ["acid", "fire"] }] }))).toBe("attack");
  });
  it("aucun de ces genres ne demande de cible", () => {
    expect(spellNeedsTarget("temp_hp")).toBe(false);
    expect(spellNeedsTarget("described")).toBe(false);
    expect(spellNeedsTarget("detect")).toBe(false);
  });
});

describe("chooseDamageType — l'énergie de l'Orbe chromatique", () => {
  const OPTIONS = ["acid", "cold", "fire", "lightning", "poison", "thunder"];
  it("le joueur la nomme dans sa phrase, en français", () => {
    expect(chooseDamageType(OPTIONS, "je lance un orbe chromatique de feu sur le gobelin", null)).toEqual({ type: "fire", by: "player" });
    expect(chooseDamageType(OPTIONS, "orbe chromatique de FOUDRE", null)).toEqual({ type: "lightning", by: "player" });
    expect(chooseDamageType(OPTIONS, "un orbe d'acide", null)).toEqual({ type: "acid", by: "player" });
  });
  it("un mot hors de la liste ne compte pas (le feu n'est pas « nécrotique »)", () => {
    expect(chooseDamageType(["fire", "cold"], "orbe nécrotique", null)).toEqual({ type: "fire", by: "engine" });
  });
  it("sans mot, le moteur évite ce que la cible ignore, puis ce qu'elle résiste, et préfère sa faiblesse", () => {
    expect(chooseDamageType(OPTIONS, "orbe chromatique", { immune: ["acid"], resist: ["cold"], vulnerable: [] })).toEqual({ type: "fire", by: "engine" });
    expect(chooseDamageType(OPTIONS, "orbe chromatique", { immune: [], resist: [], vulnerable: ["thunder"] })).toEqual({ type: "thunder", by: "engine" });
  });
  it("sans rien savoir de la cible : le premier de la liste", () => {
    expect(chooseDamageType(OPTIONS, "orbe", null)).toEqual({ type: "acid", by: "engine" });
  });
});

describe("matchingDice — deux dés identiques font rebondir l'orbe", () => {
  it("lit les dés de la trace", () => {
    expect(matchingDice([{ text: "3d8 (4, 4, 2) = 10", value: 10 }], 8)).toBe(true);
    expect(matchingDice([{ text: "3d8 (1, 4, 2) = 7", value: 7 }], 8)).toBe(false);
  });
  it("seuls les dés du sort comptent, pas un dé de bonus d'une autre taille", () => {
    expect(matchingDice([{ text: "3d8 (1, 4, 2) = 7", value: 7 }, { text: "1d4 (4) = 4", value: 4 }], 8)).toBe(false);
    expect(matchingDice([{ text: "2d8 (3, 5) = 8", value: 8 }, { text: "1d8 (5) = 5", value: 5 }], 8)).toBe(true);
  });
});

describe("nextLeapTarget — vers qui l'orbe rebondit", () => {
  const c = (id: string, pos: { x: number; y: number } | null = null) => ({ id, label: id, pos });
  it("une cible nommée par le joueur d'abord, jamais une déjà touchée par ce lancer", () => {
    expect(nextLeapTarget({ from: c("a"), named: [c("a"), c("b")], candidates: [c("c")], already: new Set(["a"]), rangeM: 9 })?.id).toBe("b");
  });
  it("sinon un adversaire du combat", () => {
    expect(nextLeapTarget({ from: c("a"), named: [], candidates: [c("a"), c("c")], already: new Set(["a"]), rangeM: 9 })?.id).toBe("c");
  });
  it("à 9 m au plus de la cible précédente quand les deux jetons sont posés", () => {
    expect(nextLeapTarget({ from: c("a", { x: 0, y: 0 }), named: [], candidates: [c("loin", { x: 12, y: 0 }), c("pres", { x: 6, y: 6 })], already: new Set(["a"]), rangeM: 9 })?.id).toBe("pres");
    expect(nextLeapTarget({ from: c("a", { x: 0, y: 0 }), named: [], candidates: [c("loin", { x: 12, y: 0 })], already: new Set(["a"]), rangeM: 9 })).toBeNull();
  });
});

describe("magicAurasFact — ce que Détection de la magie apprend au personnage", () => {
  it("rien : il le sait", () => {
    expect(magicAurasFact("Nephael", [])).toBe("Détection de la magie : Nephael ne perçoit aucune magie à 9 m ou moins.");
  });
  it("chaque porteur de magie, sans le nom des objets, et l'école d'un sort en cours", () => {
    const auras: MagicAura[] = [
      { bearer: "Le marchand", kind: "item" },
      { bearer: "Le marchand", kind: "item" },
      { bearer: "Le garde", kind: "spell", school: "abjuration" },
    ];
    expect(magicAurasFact("Nephael", auras)).toBe(
      "Détection de la magie : Nephael perçoit une faible aura autour de Le marchand (deux objets magiques) et autour de Le garde (un sort d'abjuration en cours). Le nom des objets reste inconnu."
    );
  });
});

describe("detectionUntil / detectionHolds — Détection de la magie dure 10 minutes", () => {
  it("cesse dix minutes plus tard, même passé minuit", () => {
    expect(detectionUntil({ day: 1, hour: 23, minute: 55 }, 100)).toEqual({ day: 2, hour: 0, minute: 5 });
  });
  it("tient jusqu'à l'heure dite, pas après", () => {
    const until = { day: 1, hour: 8, minute: 10 };
    expect(detectionHolds(until, { day: 1, hour: 8, minute: 9 })).toBe(true);
    expect(detectionHolds(until, { day: 1, hour: 8, minute: 10 })).toBe(false);
  });
});
