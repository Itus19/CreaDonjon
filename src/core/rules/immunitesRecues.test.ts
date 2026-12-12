import { describe, expect, it } from "vitest";
import { immunitesDEtatRecues } from "./auras";
import type { Aura } from "../schemas/rule-blocks/primitives";
import type { Point } from "./geometry";

/**
 * V4-131 — l'immunité à un état portée par une aura : l'Aura de dévotion
 * (Charmé) et l'Aura de courage (Effrayé) couvrent le paladin et ses alliés
 * dans l'Aura de protection, tant qu'il n'est pas Neutralisé.
 */
const p = (x: number, y: number): Point => ({ x, y });
const devotion: Aura = {
  radius: 3,
  affects: "allies",
  self: true,
  unless_conditions: ["incapacitated"],
  modifiers: [{ target: "immune_condition.charmed", op: "set", value: 1 }],
};
const courage: Aura = { ...devotion, modifiers: [{ target: "immune_condition.frightened", op: "set", value: 1 }] };
const paladin = { id: "aldric", pos: p(0, 0), team: "pj", conditions: [] as string[], numbers: {}, label: "Aura de dévotion", auras: [devotion] };

describe("l'immunité à un état reçue d'une aura (V4-131)", () => {
  it("l'allié à 3 m est immunisé contre Charmé ; pas à 4,5 m ; pas un ennemi au contact", () => {
    expect(immunitesDEtatRecues({ target: { id: "lia", pos: p(3, 0), team: "pj" }, sources: [paladin] })).toEqual(["charmed"]);
    expect(immunitesDEtatRecues({ target: { id: "lia", pos: p(4.5, 0), team: "pj" }, sources: [paladin] })).toEqual([]);
    expect(immunitesDEtatRecues({ target: { id: "gob", pos: p(1.5, 0), team: "adv" }, sources: [paladin] })).toEqual([]);
  });

  it("le paladin lui-même ; rien quand il est Neutralisé ; rien sans position", () => {
    expect(immunitesDEtatRecues({ target: { id: "aldric", pos: p(0, 0), team: "pj" }, sources: [paladin] })).toEqual(["charmed"]);
    expect(immunitesDEtatRecues({ target: { id: "lia", pos: p(3, 0), team: "pj" }, sources: [{ ...paladin, conditions: ["incapacitated"] }] })).toEqual([]);
    expect(immunitesDEtatRecues({ target: { id: "lia", pos: null, team: "pj" }, sources: [paladin] })).toEqual([]);
  });

  it("deux auras s'additionnent, sans doublon ; une aura de bonus ne donne aucune immunité", () => {
    const deux = { ...paladin, auras: [devotion, courage, { ...devotion, modifiers: [{ target: "save", op: "add" as const, value: 3 }] }] };
    const autre = { ...paladin, id: "bera", pos: p(1.5, 0) };
    expect(immunitesDEtatRecues({ target: { id: "lia", pos: p(3, 0), team: "pj" }, sources: [deux, autre] }).sort()).toEqual(["charmed", "frightened"]);
  });
});
