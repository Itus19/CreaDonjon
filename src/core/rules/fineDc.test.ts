import { describe, expect, it } from "vitest";
import { conditionsShift, dcDetailFr, drawThingQuality, fineDc, hasteInText, readThing, taskOf, thingDc, type FineDcScene } from "./fineDc";

/** Une scène neutre : plein jour, dedans, sans hâte ni outil. */
const CALME: FineDcScene = {
  lighting: "bright",
  darkvision: false,
  outdoors: null,
  haste: false,
  tools: [],
  help: false,
};

describe("la chose lue dans la phrase (V3.2-277, ADR 0147 §3)", () => {
  it("lit une serrure pour l'Escamotage ou un test de Dextérité, jamais pour l'Athlétisme", () => {
    expect(readThing("je crochète la serrure du coffre", { kind: "skill_check", actionId: "sleight_of_hand" })?.kind).toBe("lock");
    expect(readThing("Je crochète le cadenas", { kind: "ability_check", actionId: "dex" })?.kind).toBe("lock");
    expect(readThing("je crochète la serrure", { kind: "skill_check", actionId: "athletics" })).toBeNull();
  });
  it("lit un mur à escalader et une porte à forcer pour l'Athlétisme ou la Force", () => {
    expect(readThing("j'escalade le mur de la cour", { kind: "skill_check", actionId: "athletics" })?.kind).toBe("wall");
    expect(readThing("J'enfonce la porte", { kind: "ability_check", actionId: "str" })?.kind).toBe("forcible");
    expect(readThing("je force le coffre", { kind: "skill_check", actionId: "athletics" })?.kind).toBe("forcible");
  });
  it("ne lit rien d'autre : une phrase sans chose, ou un mot dans un autre mot", () => {
    expect(readThing("je fouille la pièce", { kind: "skill_check", actionId: "investigation" })).toBeNull();
    expect(readThing("je regarde les murmures de la foule", { kind: "skill_check", actionId: "athletics" })).toBeNull();
    expect(readThing("j'escalade le mur", { kind: "skill_check", actionId: "persuasion" })).toBeNull();
  });
  it("ne prend ni le verbe porter ni la caractéristique Force pour une porte à forcer", () => {
    expect(readThing("je porte la caisse jusqu'à la charrette", { kind: "skill_check", actionId: "athletics" })).toBeNull();
    expect(readThing("jet de Force", { kind: "ability_check", actionId: "str" })).toBeNull();
    expect(readThing("je défonce cette porte", { kind: "ability_check", actionId: "str" })?.noun).toBe("porte");
  });
  it("garde le nom de la chose, pour que deux choses différentes de la pièce aient chacune leur qualité", () => {
    expect(readThing("je crochète la serrure du coffre", { kind: "skill_check", actionId: "sleight_of_hand" })?.noun).toBe("coffre");
    expect(readThing("je crochète la serrure", { kind: "skill_check", actionId: "sleight_of_hand" })?.noun).toBe("serrure");
  });
});

describe("la qualité d'une chose, tirée à graine fixe (ADR 0147 §3)", () => {
  it("donne la même qualité à chaque jet pour la même graine", () => {
    expect(drawThingQuality("lock", "correcte", 1234)).toBe(drawThingQuality("lock", "correcte", 1234));
  });
  it("penche vers le bas dans une ville modeste et vers le haut dans une ville réputée", () => {
    const compte = (wealth: "modeste" | "reputee") => {
      let haut = 0;
      for (let s = 0; s < 400; s++) if (drawThingQuality("lock", wealth, s * 7919) !== "simple") haut++;
      return haut;
    };
    expect(compte("reputee")).toBeGreaterThan(compte("modeste"));
  });
  it("suit la table : serrure 15/20/25, mur 10/15/20, porte 10/15/20", () => {
    expect([thingDc("lock", "simple"), thingDc("lock", "good"), thingDc("lock", "master")]).toEqual([15, 20, 25]);
    expect([thingDc("wall", "rough"), thingDc("wall", "smooth"), thingDc("wall", "slippery")]).toEqual([10, 15, 20]);
    expect([thingDc("forcible", "flimsy"), thingDc("forcible", "sturdy"), thingDc("forcible", "reinforced")]).toEqual([10, 15, 20]);
  });
});

describe("le DD fin : la base, puis les conditions de la scène (ADR 0147 §4)", () => {
  const serrure = { label: "serrure de bonne facture", dc: 20 };

  it("une serrure de bonne facture : son DD, +2 sous la pluie dehors ; les outils de voleur jouent sur le jet (V4-90), pas sur le DD", () => {
    const avecOutils = fineDc({ base: serrure, task: "lock", scene: { ...CALME, tools: ["thieves-tools"] } });
    expect(avecOutils.dc).toBe(20);
    expect(avecOutils.outil).toBe("thieves-tools");
    const pluie = fineDc({ base: serrure, task: "lock", scene: { ...CALME, tools: ["thieves-tools"], outdoors: { precipitation: "rain", wind: "calm" } } });
    expect(pluie.dc).toBe(22);
    expect(pluie.detail.conditions.map((c) => c.label)).toEqual(["pluie dehors"]);
    expect(pluie.detail.conditions.map((c) => c.delta)).toEqual([2]);
  });

  it("une serrure sans outils de voleur coûte +5", () => {
    expect(fineDc({ base: serrure, task: "lock", scene: CALME }).dc).toBe(25);
  });

  it("une fouille prend le DD de la chose cachée, plus la pénombre", () => {
    const r = fineDc({ base: { label: "fouille", dc: 12 }, task: "search", scene: { ...CALME, lighting: "dim" } });
    expect(r.dc).toBe(14);
    expect(r.detail).toEqual({ base: { label: "fouille", dc: 12 }, conditions: [{ label: "pénombre", delta: 2 }], total: 14 });
  });

  it("la vision dans le noir remonte la lumière d'un cran", () => {
    expect(fineDc({ base: { label: "fouille", dc: 15 }, task: "search", scene: { ...CALME, lighting: "dim", darkvision: true } }).dc).toBe(15);
    expect(fineDc({ base: { label: "fouille", dc: 15 }, task: "search", scene: { ...CALME, lighting: "dark", darkvision: true } }).dc).toBe(17);
    expect(fineDc({ base: { label: "fouille", dc: 15 }, task: "search", scene: { ...CALME, lighting: "dark" } }).dc).toBe(20);
  });

  it("sans chose ni condition, le DD reste celui de la base : rien ne change pour ces tours", () => {
    const r = fineDc({ base: { label: "difficulté courante", dc: 15 }, task: "other", scene: CALME });
    expect(r).toEqual({ dc: 15, advantage: null, detail: { base: { label: "difficulté courante", dc: 15 }, conditions: [], total: 15 } });
  });

  it("une condition qui ne touche pas la tâche ne compte pas : persuader sous l'orage reste 15", () => {
    const r = fineDc({ base: { label: "difficulté courante", dc: 15 }, task: "other", scene: { ...CALME, lighting: "dark", haste: true, outdoors: { precipitation: "thunderstorm", wind: "gale" } } });
    expect(r.dc).toBe(15);
    expect(r.detail.conditions).toEqual([]);
  });

  it("la Perception en pénombre ou sous l'averse prend le désavantage plutôt qu'un DD (règles 2024)", () => {
    const r = fineDc({ base: { label: "fouille", dc: 15 }, task: "look", scene: { ...CALME, lighting: "dim" } });
    expect(r.dc).toBe(15);
    expect(r.advantage).toBe("disadvantage");
    expect(fineDc({ base: { label: "fouille", dc: 15 }, task: "look", scene: { ...CALME, outdoors: { precipitation: "downpour", wind: "calm" } } }).advantage).toBe("disadvantage");
  });

  it("le pied-de-biche donne l'avantage pour forcer ; l'aide d'un présent aussi", () => {
    expect(fineDc({ base: { label: "porte solide", dc: 15 }, task: "force", scene: { ...CALME, tools: ["crowbar"] } }).advantage).toBe("advantage");
    expect(fineDc({ base: { label: "difficulté courante", dc: 15 }, task: "other", scene: { ...CALME, help: true } }).advantage).toBe("advantage");
  });

  it("un avantage et un désavantage s'annulent", () => {
    const r = fineDc({ base: { label: "fouille", dc: 15 }, task: "look", scene: { ...CALME, lighting: "dim", help: true } });
    expect(r.advantage).toBeNull();
    expect(r.detail.conditions.map((c) => c.label)).toEqual(["pénombre", "aide d'un présent"]);
  });

  it("le mur : la corde aide, la pluie, la tempête et la hâte gênent", () => {
    const r = fineDc({ base: { label: "mur lisse", dc: 15 }, task: "climb", scene: { ...CALME, haste: true, tools: ["rope"], outdoors: { precipitation: "rain", wind: "gale" } } });
    expect(r.dc).toBe(15 + 2 + 5 + 2 - 2);
  });

  it("le total reste entre 5 et 30", () => {
    expect(fineDc({ base: { label: "serrure de maître", dc: 25 }, task: "lock", scene: { ...CALME, lighting: "dark", haste: true, outdoors: { precipitation: "hail", wind: "calm" } } }).dc).toBe(30);
    expect(fineDc({ base: { label: "très facile", dc: 5 }, task: "climb", scene: { ...CALME, tools: ["climbers-kit"] } }).dc).toBe(5);
  });
});

describe("la tâche d'un test (ADR 0147 §4)", () => {
  it("se déduit de la chose, sinon de la compétence", () => {
    expect(taskOf({ kind: "skill_check", actionId: "investigation" }, null)).toBe("search");
    expect(taskOf({ kind: "skill_check", actionId: "perception" }, null)).toBe("look");
    expect(taskOf({ kind: "skill_check", actionId: "sleight_of_hand" }, null)).toBe("deft");
    expect(taskOf({ kind: "skill_check", actionId: "sleight_of_hand" }, "lock")).toBe("lock");
    expect(taskOf({ kind: "skill_check", actionId: "athletics" }, "wall")).toBe("climb");
    expect(taskOf({ kind: "ability_check", actionId: "str" }, "forcible")).toBe("force");
    expect(taskOf({ kind: "skill_check", actionId: "persuasion" }, null)).toBe("other");
  });
});

describe("le détail du DD dans le fait du jet (ADR 0147 §6)", () => {
  it("porte la base, chaque condition et le total", () => {
    const r = fineDc({ base: { label: "serrure de bonne facture", dc: 20 }, task: "lock", scene: { ...CALME, tools: ["thieves-tools"], outdoors: { precipitation: "rain", wind: "calm" } } });
    expect(`contre DD ${r.dc} (${dcDetailFr(r.detail)})`).toBe("contre DD 22 (serrure de bonne facture 20, pluie dehors +2)");
    const vue = fineDc({ base: { label: "fouille", dc: 15 }, task: "look", scene: { ...CALME, lighting: "dim" } });
    expect(dcDetailFr(vue.detail)).toBe("fouille 15, pénombre : désavantage");
  });
  it("dit de combien les conditions ont décalé la base, une fois borné", () => {
    expect(conditionsShift({ base: { label: "fouille", dc: 12 }, conditions: [{ label: "pénombre", delta: 2 }], total: 14 })).toBe(2);
    expect(conditionsShift({ base: { label: "serrure de maître", dc: 25 }, conditions: [{ label: "noir", delta: 5 }, { label: "hâte", delta: 2 }], total: 30 })).toBe(5);
  });
});

describe("la hâte lue dans la phrase", () => {
  it("lit « vite », « à la hâte », « précipitamment », pas « vitesse » seul ni « hâtif »", () => {
    expect(hasteInText("Je crochète vite la serrure")).toBe(true);
    expect(hasteInText("je fouille à la hâte")).toBe(true);
    expect(hasteInText("j'escalade précipitamment")).toBe(true);
    expect(hasteInText("je fouille la pièce avec soin")).toBe(false);
  });
});

describe("V4-92 — la tempête de sable", () => {
  it("donne le désavantage à un test de regard dehors", () => {
    const r = fineDc({ base: { label: "x", dc: 12 }, task: "look", scene: { lighting: "bright", darkvision: false, outdoors: { precipitation: "none", wind: "gale", sable: true }, haste: false, tools: [], help: false } });
    expect(r.advantage).toBe("disadvantage");
    expect(r.detail.conditions.map((c) => c.label)).toContain("tempête de sable");
  });
});
