import { describe, expect, it } from "vitest";
import { ceQueDonnentSesEffets } from "./effetsDuPnj";
import type { ActiveDurableEffect } from "./durableEffects";
import { resolveCheckRoll } from "./action";
import { adjustDamage, defensesAvecReductions } from "./turn";
import { deDeBonusSigne, lancerUnDeDeBonus } from "../dice/roll";
import type { Rng } from "../dice/rng";

/** V4-195 — un dé de bonus qu'on retire du jet : Imprécation (−1d4), Rayon affaiblissant (−1d8). */
const effet = (id: string, modifiers: ActiveDurableEffect["modifiers"]): ActiveDurableEffect =>
  ({ instanceId: `cast:${id}:participant:p1`, effectId: id, activationId: `cast:${id}`, bearer: "participant:p1", source: "pj", label: id, conditions: [], modifiers, concentration: false, endsOn: [], expiresAtRound: null }) as unknown as ActiveDurableEffect;
const moinsUnD4 = { op: "sub", args: [{ op: "num", value: 0 }, { op: "dice", count: { op: "num", value: 1 }, faces: { op: "num", value: 4 } }] } as const;
const toujours = (face: number): Rng => ({ nextInt: () => face - 1 });

describe("V4-195 — les dés retirés du jet", () => {
  it("« 0 - 1d4 » donne un dé soustrait, sans nombre", () => {
    const r = ceQueDonnentSesEffets([effet("bane", [{ target: "attack", op: "add", value: moinsUnD4 }, { target: "save", op: "add", value: moinsUnD4 }] as never)], "participant:p1");
    expect(r.attaque.des).toEqual([expect.objectContaining({ count: 1, faces: 4, soustrait: true })]);
    expect(r.sauvegarde("dex").des).toEqual([expect.objectContaining({ soustrait: true })]);
    expect(r.attaque.valeur).toBe(0);
  });

  it("le dé soustrait retire son résultat ; un dé ordinaire l'ajoute", () => {
    expect(lancerUnDeDeBonus({ count: 1, faces: 4, soustrait: true }, toujours(3)).total).toBe(-3);
    expect(lancerUnDeDeBonus({ count: 1, faces: 4 }, toujours(3)).total).toBe(3);
    expect(deDeBonusSigne({ count: 1, faces: 8, soustrait: true })).toBe("−1d8");
  });

  it("un test avec Imprécation et Bénédiction : les deux dés se compensent", () => {
    const des = [
      { count: 1, faces: 4, label: "Imprécation", source: "bane", soustrait: true as const },
      { count: 1, faces: 4, label: "Bénédiction", source: "bless" },
    ];
    const r = resolveCheckRoll({ modifier: 2, advantage: "normal", bonusDice: des }, toujours(4));
    // d20 = 4, +2, −4, +4.
    expect(r.total).toBe(6);
    expect(r.expression).toContain("- 1d4");
  });
});

describe("V4-195 — Résistance (le sort mineur) : des dégâts d'un type réduits d'un dé", () => {
  it("la réduction vient après la Résistance, jamais sous 0, et seulement sur son type", () => {
    const defenses = { resist: ["fire"], vulnerable: [], immune: [], reduction: [{ type: "fire", amount: 3, label: "Résistance" }] };
    expect(adjustDamage(10, "fire", defenses)).toEqual({ amount: 2, reason: "resist" });
    expect(adjustDamage(2, "fire", { ...defenses, resist: [] })).toEqual({ amount: 0, reason: "reduced" });
    expect(adjustDamage(10, "cold", defenses)).toEqual({ amount: 10, reason: null });
  });

  it("le serveur lance le dé de la fiche pour le coup ; sans réduction, les défenses restent telles quelles", () => {
    const base = { resist: [], vulnerable: [], immune: [] };
    expect(defensesAvecReductions(base, [], toujours(4))).toBe(base);
    expect(defensesAvecReductions(base, [{ type: "fire", count: 1, faces: 4, label: "Résistance" }], toujours(4))?.reduction).toEqual([{ type: "fire", amount: 4, label: "Résistance" }]);
  });
});
