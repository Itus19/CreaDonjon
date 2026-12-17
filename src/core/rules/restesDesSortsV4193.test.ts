import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { zEffectsBlockData } from "../schemas/rule-blocks/spellBlocks";
import { briquesDeLEffet, instantiateDurableEffect } from "./durableEffects";
import { profilDEtats, situationDAttaque } from "./etats";
import { briquesDesZones, figerZone, zonesPosees } from "./zones";

/** V4-193 — les restes des sorts de paladin et de rôdeur (« Compléter d'abord » sur la PR 395). */
const lire = (f: string) => JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${f}`), "utf-8")) as Record<string, Record<string, unknown>>;
const PLAYABLE = lire("playable-2024.json");
const EFFETS = lire("spell-effects-2024.json");
const typeDe = (id: string) => ({ diablotin: "fiend", mage: "humanoid" })[id] ?? null;

describe("Protection contre le mal et le bien : immunité à Charmé et Effrayé contre les types retenus", () => {
  const def = zEffectsBlockData.parse(EFFETS["protection-from-evil-and-good"]!.payload).durable_effects[0]!;
  const effet = instantiateDurableEffect(def, { bearer: "pj", source: "paladin", activationId: "cast:pfeg", round: null, currentTurn: null });
  const briques = [briquesDeLEffet(effet)];

  it("Charmée par un Fiélon : aucun effet ; par un mage : Charmée", () => {
    expect(profilDEtats({ conditions: [{ key: "charmed", sourceId: "diablotin" }], effets: briques, typeDeLaSource: typeDe }).etats).toEqual([]);
    expect(profilDEtats({ conditions: [{ key: "charmed", sourceId: "mage" }], effets: briques, typeDeLaSource: typeDe }).etats).toEqual(["charmed"]);
  });
});

describe("Cercle magique : dedans, Désavantage des attaques et immunité contre les types retenus", () => {
  const bloc = zActivationBlockData.parse((PLAYABLE["magic-circle"] as { activation: unknown }).activation);
  const fige = figerZone(bloc.durable_effects![0]!.zone!, {});
  const zones = zonesPosees([{ instanceId: "c1", label: "Cercle magique", source: "clerc", bearer: "objet", zone: fige, ruleKey: "magic-circle" }], () => ({ x: 10, y: 10 }));
  const camp = () => "allies";

  it("une créature dans le cylindre reçoit ses briques ; dehors, rien", () => {
    expect(briquesDesZones(zones, { id: "barde", team: "allies", pos: { x: 11, y: 10 } }, camp)).toHaveLength(1);
    expect(briquesDesZones(zones, { id: "barde", team: "allies", pos: { x: 20, y: 10 } }, camp)).toHaveLength(0);
  });

  it("un Fiélon l'attaque avec le Désavantage et ne la Charme pas ; un mage, normalement", () => {
    const briques = briquesDesZones(zones, { id: "barde", team: "allies", pos: { x: 11, y: 10 } }, camp);
    const cible = profilDEtats({ conditions: [], effets: briques });
    const rien = profilDEtats({ conditions: [] });
    const contre = (type: string) => situationDAttaque({ assaillant: rien, cible, cibleIds: ["barde"], auContact: true, jetsPropres: true, typeDeLAssaillant: type }).avantage;
    expect(contre("fiend")).toBe("disadvantage");
    expect(contre("humanoid")).toBe("normal");
    expect(profilDEtats({ conditions: [{ key: "frightened", sourceId: "diablotin" }], effets: briques, typeDeLaSource: typeDe }).etats).toEqual([]);
  });
});
