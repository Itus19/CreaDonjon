import { describe, expect, it } from "vitest";
import { bonusDeDechargeDechirante, porteeDeLanceOcculte, repousseParDecharge, vigueurFielonne, sortsDesignes } from "./occultiste";

const choix = {
  "warlock-eldritch-invocations.i2": ["eldritch-invocation-agonizing-blast"],
  "warlock-eldritch-invocations.i2.eldritch-invocation-agonizing-blast.cantrip": ["eldritch-blast"],
  "warlock-eldritch-invocations.i3": ["eldritch-invocation-repelling-blast"],
  "warlock-eldritch-invocations.i3.eldritch-invocation-repelling-blast.cantrip": ["eldritch-blast"],
  "warlock-eldritch-invocations.i4": ["eldritch-invocation-agonizing-blast"],
  "warlock-eldritch-invocations.i4.eldritch-invocation-agonizing-blast.cantrip": ["chill-touch"],
};

describe("V4-136 — Manifestations occultes sur un sort mineur désigné", () => {
  it("lit chaque sort mineur désigné par une manifestation, repris ou non", () => {
    expect(sortsDesignes(choix, "eldritch-invocation-agonizing-blast")).toEqual(["eldritch-blast", "chill-touch"]);
    expect(sortsDesignes(choix, "eldritch-invocation-eldritch-spear")).toEqual([]);
  });
  it("Décharge déchirante : le modificateur de Charisme aux dégâts du sort désigné seulement (jamais négatif ajouté à un autre)", () => {
    expect(bonusDeDechargeDechirante(choix, "eldritch-blast", 4)).toBe(4);
    expect(bonusDeDechargeDechirante(choix, "chill-touch", 4)).toBe(4);
    expect(bonusDeDechargeDechirante(choix, "poison-spray", 4)).toBe(0);
  });
  it("Lance occulte : 9 m par niveau d'occultiste sur le sort désigné", () => {
    const lance = { "x.i1": ["eldritch-invocation-eldritch-spear"], "x.i1.eldritch-invocation-eldritch-spear.cantrip": ["eldritch-blast"] };
    expect(porteeDeLanceOcculte(lance, "eldritch-blast", 5)).toBe(45);
    expect(porteeDeLanceOcculte(lance, "chill-touch", 5)).toBe(0);
  });
  it("Décharge répulsive : 3 m sur une cible de taille G ou moins touchée par le sort désigné", () => {
    expect(repousseParDecharge(choix, "eldritch-blast", "large")).toBe(3);
    expect(repousseParDecharge(choix, "eldritch-blast", "huge")).toBe(0);
    expect(repousseParDecharge(choix, "chill-touch", "medium")).toBe(0);
    expect(repousseParDecharge(choix, "eldritch-blast", undefined)).toBe(3);
  });
  it("Vigueur fiélonne : simulacre de vie lancé sans emplacement, au maximum du dé", () => {
    const vigueur = { "x.i1": ["eldritch-invocation-fiendish-vigor"] };
    expect(vigueurFielonne(vigueur, "false-life", true)).toBe(true);
    expect(vigueurFielonne(vigueur, "false-life", false)).toBe(false);
    expect(vigueurFielonne({}, "false-life", true)).toBe(false);
  });
});
