import { describe, expect, it } from "vitest";
import { adjustDamage } from "./turn";
import { attaqueIrresistible, frappeEcrasante, incantationGratuite, RESISTANCES_SURMONTEES, surmonterLesResistances, memoireMagique } from "./faveursEpiques";
import type { Rng } from "../dice/rng";

const de = (valeur: number): Rng => ({ nextInt: () => valeur - 1 });

describe("V4-133 — Faveur d'attaque irrésistible", () => {
  it("Défenses surmontées : la Résistance aux dégâts contondants, perforants et tranchants ne joue pas ; l'immunité si", () => {
    const defenses = { resist: ["slashing", "fire"], vulnerable: [], immune: ["piercing"] };
    expect(adjustDamage(10, "slashing", defenses, RESISTANCES_SURMONTEES)).toEqual({ amount: 10, reason: null });
    expect(adjustDamage(10, "fire", defenses, RESISTANCES_SURMONTEES)).toEqual({ amount: 5, reason: "resist" });
    expect(adjustDamage(10, "piercing", defenses, RESISTANCES_SURMONTEES)).toEqual({ amount: 0, reason: "immune" });
  });

  it("Frappe écrasante : sur un 20, la valeur de la caractéristique augmentée par le don (Force ou Dextérité)", () => {
    const valeurs = { str: 24, dex: 14 };
    expect(frappeEcrasante({ critique: true, choix: ["dex"], valeurs })).toBe(14);
    expect(frappeEcrasante({ critique: true, choix: ["str"], valeurs })).toBe(24);
    expect(frappeEcrasante({ critique: false, choix: ["str"], valeurs })).toBe(0);
  });

  it("choix illisible : la plus haute des deux, jamais rien d'inventé ailleurs", () => {
    expect(frappeEcrasante({ critique: true, choix: undefined, valeurs: { str: 12, dex: 20 } })).toBe(20);
  });
});

describe("V4-133 — Faveur de mémoire magique (Incantation gratuite)", () => {
  it("emplacement du 1er au 4e niveau : 1d4 égal au niveau, l'emplacement n'est pas dépensé", () => {
    expect(incantationGratuite(3, de(3))).toEqual({ lance: true, d4: 3, gratuit: true });
    expect(incantationGratuite(3, de(2))).toEqual({ lance: true, d4: 2, gratuit: false });
  });
  it("sort mineur ou emplacement de 5e niveau et plus : aucun dé", () => {
    expect(incantationGratuite(0, de(1))).toEqual({ lance: false, d4: null, gratuit: false });
    expect(incantationGratuite(5, de(1))).toEqual({ lance: false, d4: null, gratuit: false });
  });
});

describe("V4-133 — attaqueIrresistible : ce que la faveur ajoute à une attaque qui touche", () => {
  const valeurs = { str: 22, dex: 12 };
  it("sans la faveur : rien", () => {
    expect(attaqueIrresistible({ choix: { "fighter-epic-boon.boon": ["boon-of-fate"] }, valeurs, critique: true })).toBeNull();
  });
  it("avec : la Résistance physique ignorée, et la Frappe écrasante au critique d'après le choix enregistré", () => {
    const choix = { "fighter-epic-boon.boon": ["boon-of-irresistible-offense"], "fighter-epic-boon.boon.boon-of-irresistible-offense.ability": ["str"] };
    expect(attaqueIrresistible({ choix, valeurs, critique: true })).toEqual({ bonus: 22, ignore_resistance: ["bludgeoning", "piercing", "slashing"] });
    expect(attaqueIrresistible({ choix, valeurs, critique: false })?.bonus).toBe(0);
  });
});

describe("V4-133 — Défenses surmontées sur les effets du jet", () => {
  it("seuls les dégâts sur la cible ignorent la Résistance physique", () => {
    const out = surmonterLesResistances(
      [
        { action: "deal_damage", who: "participant:a", amount: 9, damage_type: "slashing" },
        { action: "deal_damage", who: "participant:moi", amount: 3 },
      ],
      "participant:a"
    );
    expect(out[0]).toMatchObject({ ignore_resistance: ["bludgeoning", "piercing", "slashing"] });
    expect(out[1]).not.toHaveProperty("ignore_resistance");
  });
});

describe("V4-133 — Mémoire magique pour un personnage", () => {
  const avec = { "wizard.l19.feat": ["boon-of-spell-recall"] };
  it("sans la faveur ou hors des niveaux 1 à 4 : rien, aucun dé", () => {
    expect(memoireMagique({}, 2, de(2))).toBeNull();
    expect(memoireMagique(avec, 5, de(1))).toBeNull();
  });
  it("le d4 égal au niveau épargne l'emplacement, et le fait le dit", () => {
    expect(memoireMagique(avec, 3, de(3))).toMatchObject({ gratuit: true });
    expect(memoireMagique(avec, 3, de(2))).toMatchObject({ gratuit: false });
    expect(memoireMagique(avec, 3, de(2))?.fait).toContain("1d4 = 2");
  });
});
