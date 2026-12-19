import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { figerZone, modificateursDesZones, zonesPosees, zZoneFigee } from "./zones";

/** V4-195 — Invocation d'animaux : l'Avantage aux sauvegardes de Force du lanceur près de sa meute. */
const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown; coverage?: { gaps?: unknown[] } }>;

describe("Invocation d'animaux : le lanceur près de la meute", () => {
  const bloc = zActivationBlockData.parse(PLAYABLE["conjure-animals"]!.activation);
  const fige = figerZone(bloc.durable_effects![0]!.zone!, { spell_save_dc: 15, "slot.level": 3 });
  const zones = zonesPosees([{ instanceId: "m1", label: "Invocation d'animaux", source: "druide", bearer: "meute", zone: fige, ruleKey: "conjure-animals" }], () => ({ x: 10, y: 10 }));
  const camp = (id: string) => (id === "loup" ? "ennemis" : "allies");

  it("la brique se fige et survit au stockage", () => {
    expect(fige.source_modifiers).toEqual({ within_m: 3, modifiers: [{ target: "save.str", op: "advantage" }] });
    expect(zZoneFigee.parse(fige).source_modifiers).toEqual(fige.source_modifiers);
  });

  it("le lanceur à 3 m de la meute a l'Avantage aux sauvegardes de Force ; plus loin, rien", () => {
    expect(modificateursDesZones(zones, { id: "druide", team: "allies", pos: { x: 12, y: 10 } }, camp)).toEqual([
      { key: "zone:m1:lanceur", label: "Invocation d'animaux", modifiers: [{ target: "save.str", op: "advantage" }] },
    ]);
    expect(modificateursDesZones(zones, { id: "druide", team: "allies", pos: { x: 14, y: 10 } }, camp)).toEqual([]);
  });

  it("un allié ou un ennemi près de la meute ne reçoit pas l'Avantage du lanceur", () => {
    expect(modificateursDesZones(zones, { id: "barde", team: "allies", pos: { x: 11, y: 10 } }, camp)).toEqual([]);
    expect(modificateursDesZones(zones, { id: "loup", team: "ennemis", pos: { x: 11, y: 10 } }, camp)).toEqual([]);
  });

  it("la fiche ne cite plus ce manque", () => {
    expect(PLAYABLE["conjure-animals"]!.coverage).toBeUndefined();
  });
});

describe("Image miroir : le moteur suit le texte du SRD 5.2.1", () => {
  it("Aveuglé, vision aveugle ou vision lucide : seuls cas où l'assaillant n'est pas trompé ; plus de manque sur la fiche", async () => {
    const { voitAuTraversDesDoubles } = await import("./imageMiroir");
    expect(voitAuTraversDesDoubles({ conditions: [], senses: { tremorsense: 18 } })).toBe(false);
    expect(voitAuTraversDesDoubles({ conditions: [], senses: { blindsight: 3 } })).toBe(true);
    expect(PLAYABLE["mirror-image"]).toBeUndefined();
  });
});
