import { describe, expect, it } from "vitest";
import type { SpacePlan } from "../worldgen/spacePlan";
import { distance } from "./geometry";
import { arriveeDansLaPiece, objetDeSortDit } from "./teleportation";
import { canSee, lumiereQuiRegne, type Perceiver } from "./perception";
import { effetsQuiFinissentAuGeste, expireEffects, finissentEnPleineLumiere, traverseLesCreatures, type ActiveDurableEffect } from "./durableEffects";
import { placeHorsDesEspaces } from "./clignotement";
import { activationSansRessource } from "./activation";
import { zEndsOn } from "../schemas/rule-blocks/effectVocabulary";
import { zEffect } from "./triggers";
import type { ZonePosee } from "./zones";

/** V4-197 (Credo de l'Ombre) — données inventées : une salle, une zone de ténèbres, un moine. */
const salle: SpacePlan = { width: 20, depth: 10, exits: [], furniture: [], unplaced: [] };
const tenebres = (source: string, voit: boolean): ZonePosee => ({
  instanceId: "z1",
  label: "Ténèbres",
  source,
  bearer: source,
  centre: { x: 14, y: 5 },
  zone: { area: { shape: "sphere", size: 4.5, origin: "point" }, anchor: "spell_object", affects: "all", scene: { darkness: "magical", obscured: "heavy", ...(voit ? { source_sees: true as const } : {}) } },
});

describe("V4-197 — la lumière qui règne en un point", () => {
  it("une zone de ténèbres met le point dans les Ténèbres, même sous une lumière vive", () => {
    const monde = { ambient: "bright" as const, sources: [], zones: [tenebres("moine", true)] };
    expect(lumiereQuiRegne({ x: 14, y: 5 }, monde)).toBe("dark");
    expect(lumiereQuiRegne({ x: 2, y: 5 }, monde)).toBe("bright");
  });
});

describe("V4-197 — la place d'arrivée filtrée", () => {
  it("seulement parmi les places admises (la lumière demandée), la plus proche de la cible", () => {
    const at = { pj: { x: 2.25, y: 5.25 }, garde: { x: 9.75, y: 5.25 } };
    const p = arriveeDansLaPiece({ plan: salle, at, moiId: "pj", porteeM: 18, vise: { pres: at.garde }, admise: (q) => q.x >= 12 })!;
    expect(p.x).toBeGreaterThanOrEqual(12);
    expect(distance(p, at.garde)).toBeLessThan(3.5);
  });
  it("aucune place admise : rien", () => {
    const at = { pj: { x: 2.25, y: 5.25 } };
    expect(arriveeDansLaPiece({ plan: salle, at, moiId: "pj", porteeM: 18, vise: { loinDe: [] }, admise: () => false })).toBeNull();
  });
});

describe("V4-197 — les ténèbres que leur source voit", () => {
  const moine: Perceiver = { id: "l1", pos: { x: 2, y: 5 }, conditions: [], senses: {}, zoneSource: "moine" };
  const autre: Perceiver = { id: "l2", pos: { x: 2, y: 6 }, conditions: [], senses: {} };
  const gobelin: Perceiver = { id: "g", pos: { x: 14, y: 5 }, conditions: [], senses: {} };
  it("la source voit dans sa zone ; les autres non", () => {
    const monde = { ambient: "bright" as const, sources: [], planned: true, zones: [tenebres("moine", true)] };
    expect(canSee(moine, gobelin, monde)).toBe("clear");
    expect(canSee(autre, gobelin, monde)).toBe("unseen");
  });
  it("sans `source_sees`, la source n'y voit pas non plus", () => {
    const monde = { ambient: "bright" as const, sources: [], planned: true, zones: [tenebres("moine", false)] };
    expect(canSee(moine, gobelin, monde)).toBe("unseen");
  });
});

describe("V4-197 — un effet qui tombe à la prochaine attaque au corps à corps", () => {
  const effet = { instanceId: "e1", effectId: "foulee", bearer: "moine", source: "moine", endsOn: [{ event: "attack_hit", subject: "bearer", melee: true }, { event: "attack_miss", subject: "bearer", melee: true }] } as unknown as ActiveDurableEffect;
  it("le schéma accepte `melee`", () => {
    expect(zEndsOn.safeParse({ event: "attack_hit", subject: "bearer", melee: true }).success).toBe(true);
  });
  it("un tir ne le fait pas tomber, un coup au contact si", () => {
    expect(effetsQuiFinissentAuGeste([effet], "moine", ["attack_hit"], false)).toBe(false);
    expect(effetsQuiFinissentAuGeste([effet], "moine", ["attack_miss"], true)).toBe(true);
    expect(expireEffects([effet], { kind: "game_event", event: "attack_hit", subject: "moine" }).expired).toHaveLength(0);
    expect(expireEffects([effet], { kind: "game_event", event: "attack_hit", subject: "moine", melee: true }).expired).toHaveLength(1);
  });
});

describe("V4-197 — la téléportation vers une lumière", () => {
  it("le schéma accepte `to_lighting`", () => {
    expect(zEffect.safeParse({ action: "teleport", who: "self", range_m: 18, to_lighting: ["dim", "dark"] }).success).toBe(true);
    expect(zEffect.safeParse({ action: "teleport", who: "self", range_m: 18, to_lighting: [] }).success).toBe(false);
  });
});

describe("V4-197 — déplacer son objet de sort par la phrase (solo)", () => {
  const objets = [{ id: "o1", noms: ["Ténèbres"] }];
  it("un verbe qui déplace, et un nom de l'objet", () => {
    expect(objetDeSortDit("Je déplace mes ténèbres près du gobelin", objets)).toBe("o1");
    expect(objetDeSortDit("je pousse les Ténèbres sur moi", objets)).toBe("o1");
  });
  it("sans verbe, ou sans nom : rien", () => {
    expect(objetDeSortDit("Je frappe le gobelin dans les ténèbres", objets)).toBeNull();
    expect(objetDeSortDit("Je me déplace près du gobelin", objets)).toBeNull();
    expect(objetDeSortDit("Je me déplace dans les ombres", [{ id: "o1", noms: ["Ténèbres"] }])).toBeNull();
  });
});

describe("V4-197 — une activation sans ressource tant qu'un effet dure (Linceul d'ombre : Déluge ombreux)", () => {
  const effets = [{ modifiers: [{ target: "free_activation.monk-monks-focus#flurry-of-blows", op: "set", value: 1 }] }];
  it("la cible nomme la règle et l'activation", () => {
    expect(activationSansRessource(effets, "monk-monks-focus", "flurry-of-blows")).toBe(true);
    expect(activationSansRessource(effets, "monk-monks-focus", "patient-defense")).toBe(false);
    expect(activationSansRessource([], "monk-monks-focus", "flurry-of-blows")).toBe(false);
  });
});

describe("V4-197 — un effet qui tombe à la fin du tour en Lumière vive", () => {
  const effet = { instanceId: "e1", effectId: "linceul", bearer: "moine", source: "moine", endsOn: [{ event: "turn_end_in_bright_light" }] } as unknown as ActiveDurableEffect;
  it("le schéma l'accepte ; seul le porteur, et seulement en Lumière vive", () => {
    expect(zEndsOn.safeParse({ event: "turn_end_in_bright_light" }).success).toBe(true);
    expect(finissentEnPleineLumiere([effet], "moine", "bright").map((e) => e.instanceId)).toEqual(["e1"]);
    expect(finissentEnPleineLumiere([effet], "moine", "dim")).toEqual([]);
    expect(finissentEnPleineLumiere([effet], "autre", "bright")).toEqual([]);
  });
});

describe("V4-197 — finir son tour dans l'espace d'une autre créature", () => {
  it("dedans : l'espace libre le plus proche ; au contact seulement : rien", () => {
    const p = placeHorsDesEspaces({ x: 5, y: 5 }, [{ x: 5.2, y: 5 }])!;
    expect(distance(p, { x: 5.2, y: 5 })).toBeGreaterThanOrEqual(1.5 - 1e-9);
    expect(placeHorsDesEspaces({ x: 5, y: 5 }, [{ x: 6.5, y: 5 }])).toBeNull();
  });
  it("le modificateur `move.through_creatures` le dit", () => {
    expect(traverseLesCreatures([{ modifiers: [{ target: "move.through_creatures" }] }])).toBe(true);
    expect(traverseLesCreatures([{ modifiers: [] }])).toBe(false);
  });
});
