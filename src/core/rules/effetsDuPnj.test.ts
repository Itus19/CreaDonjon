import { describe, expect, it } from "vitest";
import { ceQueDonnentSesEffets } from "./effetsDuPnj";
import type { ActiveDurableEffect } from "./durableEffects";

const effet = (id: string, modifiers: ActiveDurableEffect["modifiers"], bearer = "participant:p1"): ActiveDurableEffect =>
  ({
    instanceId: `cast:${id}:${bearer}`,
    effectId: id,
    activationId: `cast:${id}`,
    bearer,
    source: "pj",
    label: id,
    conditions: [],
    modifiers,
    concentration: false,
    endsOn: [],
    expiresAtRound: null,
  }) as unknown as ActiveDurableEffect;

describe("V4-193 — ce que les effets qui durent donnent à un PNJ à fiche allégée", () => {
  const benediction = effet("bless", [
    { target: "attack", op: "add", value: { op: "dice", count: { op: "num", value: 1 }, faces: { op: "num", value: 4 } } },
    { target: "save", op: "add", value: { op: "dice", count: { op: "num", value: 1 }, faces: { op: "num", value: 4 } } },
  ]);

  it("Bénédiction : 1d4 à ses attaques et à ses sauvegardes", () => {
    const r = ceQueDonnentSesEffets([benediction], "participant:p1");
    expect(r.attaque.des).toEqual([expect.objectContaining({ count: 1, faces: 4 })]);
    expect(r.sauvegarde("wis").des).toEqual([expect.objectContaining({ count: 1, faces: 4 })]);
    expect(r.attaque.valeur).toBe(0);
  });

  it("V4-195 — Lenteur : une seule attaque par action ; sans elle, la multiattaque reste", () => {
    const lenteur = effet("slow", [{ target: "attacks_per_action.one", op: "set", value: 1 }, { target: "ac", op: "add", value: -2 }]);
    expect(ceQueDonnentSesEffets([lenteur], "participant:p1").uneSeuleAttaque).toBe(true);
    expect(ceQueDonnentSesEffets([benediction], "participant:p1").uneSeuleAttaque).toBe(false);
  });

  it("V4-195 — Lenteur : 25 % d'échec d'un sort à composante somatique ; sans elle, aucun", () => {
    const lenteur = effet("slow", [{ target: "spell_failure.somatic", op: "set", value: 25 }]);
    expect(ceQueDonnentSesEffets([lenteur], "participant:p1").echecDesSortsGestuels).toBe(25);
    expect(ceQueDonnentSesEffets([benediction], "participant:p1").echecDesSortsGestuels).toBe(0);
  });

  it("V4-195 — Hâte : l'action en plus limitée ; sans elle, aucune", () => {
    const hate = effet("haste", [{ target: "speed_doubled", op: "set", value: 1 }, { target: "extra_action.limited", op: "set", value: 1 }]);
    expect(ceQueDonnentSesEffets([hate], "participant:p1").actionEnPlusLimitee).toBe(true);
    expect(ceQueDonnentSesEffets([benediction], "participant:p1").actionEnPlusLimitee).toBe(false);
  });

  it("Bouclier de la foi : +2 à la CA ; Peau d'écorce : au moins 17", () => {
    const r = ceQueDonnentSesEffets([effet("shield-of-faith", [{ target: "ac", op: "add", value: 2 }])], "participant:p1");
    expect(r.ca(13)).toBe(15);
    const e = ceQueDonnentSesEffets([effet("barkskin", [{ target: "ac", op: "min", value: 17 }])], "participant:p1");
    expect(e.ca(12)).toBe(17);
    expect(e.ca(18)).toBe(18);
  });

  it("l'effet d'un autre porteur ne compte pas ; sans effet, rien ne change", () => {
    const r = ceQueDonnentSesEffets([benediction], "participant:p2");
    expect(r.attaque.des).toEqual([]);
    expect(r.ca(14)).toBe(14);
    expect(r.vide).toBe(true);
  });

  it("une sauvegarde de Sagesse avec l'Avantage d'un effet ; une avantage en situation n'y joue pas", () => {
    const r = ceQueDonnentSesEffets(
      [effet("x", [{ target: "save.wis", op: "advantage" }, { target: "save", op: "advantage", if: { op: "save_vs_condition", key: "poisoned" } }])],
      "participant:p1",
    );
    expect(r.sauvegarde("wis").etat).toBe("advantage");
    expect(r.sauvegarde("con").etat).toBe("normal");
  });
});
