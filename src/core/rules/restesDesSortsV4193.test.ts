import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { zActivationBlockData } from "../schemas/rule-blocks/playable";
import { zEffectsBlockData } from "../schemas/rule-blocks/spellBlocks";
import { briquesDeLEffet, instantiateDurableEffect } from "./durableEffects";
import { profilDEtats, situationDAttaque } from "./etats";
import { arretAvantLeMur, barrieresALaTeleportation, briquesDesZones, coupsALEntree, murQuiBloqueLePas, coupsAuParcours, coupsDeLaZoneQuiArrive, figerZone, liberationsDesEffets, zonesPosees } from "./zones";
import { resolveEffectList, type EffectNode, type TriggerContext } from "./triggers";
import { TAILLES } from "./tailles";
import { DEPLACEMENT_DES_OBJETS_DE_SORT } from "./targeting";
import { secoursDemande } from "./objetsJetes";
import { carteDuSort } from "./carteDuSort";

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
  const fige = figerZone(bloc.durable_effects![0]!.zone!, { spell_save_dc: 15 });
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

describe("Frappe piégeuse : Avantage d'une grande cible, se libérer par une action", () => {
  const bloc = zActivationBlockData.parse((PLAYABLE["ensnaring-strike"] as { activation: unknown }).activation);
  const plantes = bloc.activations.find((a) => a.id === "ensnaring-strike-vines")!;

  it("la sauvegarde de Force porte l'Avantage dès la taille G ; une moyenne lance un seul d20", () => {
    const sauvegarde = plantes.effects[0]!;
    expect(sauvegarde).toMatchObject({ action: "saving_throw", advantage_if_size_at_least: "large" });
    // Deux d20 (8 puis 15) : la grande garde 15 et réussit contre DD 13 ; la moyenne garde 8 et rate.
    const des = () => {
      const v = [8, 15];
      let i = 0;
      return { nextInt: () => v[i++ % 2]! - 1 };
    };
    const ctx = (taille: number): TriggerContext => ({ actors: { cible: { conditions: [], features: [], numbers: { "save.str": 0, size: taille } } } });
    const eff = { ...sauvegarde, who: "cible", dc: { op: "num" as const, value: 13 } } as EffectNode;
    const grande = resolveEffectList([eff], ctx(TAILLES.indexOf("large")), { event: "turn_start", subject: "self" }, des());
    const moyenne = resolveEffectList([eff], ctx(TAILLES.indexOf("medium")), { event: "turn_start", subject: "self" }, des());
    expect(grande[0]).toMatchObject({ passed: true, roll: 15 });
    expect(moyenne[0]).toMatchObject({ passed: false, roll: 8 });
  });

  it("l'effet se libère par Force (Athlétisme) contre le DD du sort, figé à la pose", () => {
    const def = bloc.durable_effects![0]!;
    const effet = instantiateDurableEffect(def, { bearer: "participant:loup", source: "rodeuse", activationId: "a", round: 1, currentTurn: null, escapeDc: 14 });
    expect(liberationsDesEffets([{ ...effet, conditions: ["restrained"] }], "participant:loup")).toEqual([
      { zoneId: effet.instanceId, label: effet.label, ability: "str", skill: "athletics", dc: 14, conditions: ["restrained"], effet: true },
    ]);
    expect(liberationsDesEffets([effet], "participant:autre")).toEqual([]);
  });
});

describe("Croissance d'épines : 2d4 par tranche de 1,50 m parcourue dedans", () => {
  const bloc = zActivationBlockData.parse((PLAYABLE["spike-growth"] as { activation: unknown }).activation);
  const fige = figerZone(bloc.durable_effects![0]!.zone!, { spell_save_dc: 15 });
  const zones = zonesPosees([{ instanceId: "e1", label: "Croissance d'épines", source: "rodeuse", bearer: "objet", zone: fige, ruleKey: "spike-growth" }], () => ({ x: 0, y: 0 }));
  const creature = { id: "participant:gobelin", team: "adversaires" };
  const camp = () => "adversaires";

  it("3 m faits dedans : deux tranches, 2d4 + 2d4 lancés à part", () => {
    const dus = coupsAuParcours({ zones, creature, avant: { x: 1, y: 0 }, apres: { x: 4, y: 0 }, campDe: camp });
    expect(dus).toHaveLength(1);
    expect(dus[0]!.coup.damage!.amount).toMatchObject({ op: "add" });
  });

  it("entrer et faire 1,50 m dedans : une tranche ; rester dehors : rien", () => {
    expect(coupsAuParcours({ zones, creature, avant: { x: 7, y: 0 }, apres: { x: 4.5, y: 0 }, campDe: camp })[0]!.coup.damage!.amount).toMatchObject({ op: "dice" });
    expect(coupsAuParcours({ zones, creature, avant: { x: 8, y: 0 }, apres: { x: 12, y: 0 }, campDe: camp })).toHaveLength(0);
  });

  it("le coup d'entrée ordinaire ne frappe plus une deuxième fois", () => {
    expect(coupsALEntree({ zones, creature, avant: { x: 7, y: 0 }, apres: { x: 3, y: 0 }, campDe: camp, dejaFrappe: () => false })).toHaveLength(0);
  });
});

describe("Invocation d'animaux : la meute se déplace et frappe qui elle approche", () => {
  it("la meute se pose à 18 m et avance de 9 m par tour", () => {
    expect(DEPLACEMENT_DES_OBJETS_DE_SORT["conjure-animals"]).toEqual({ placement: 18, parTour: 9 });
  });

  it("déplacée près d'un loup, elle le frappe (une fois par tour)", () => {
    const bloc = zActivationBlockData.parse((PLAYABLE["conjure-animals"] as { activation: unknown }).activation);
    const fige = figerZone(bloc.durable_effects![0]!.zone!, { spell_save_dc: 14, "slot.level": 3 });
    const [zone] = zonesPosees([{ instanceId: "m1", label: "Meute", source: "rodeuse", bearer: "objet", zone: fige, ruleKey: "conjure-animals" }], () => ({ x: 0, y: 0 }));
    const loup = { id: "participant:loup", team: "adversaires", pos: { x: 2, y: 0 } };
    const camp = (id: string) => (id === "rodeuse" ? "allies" : "adversaires");
    expect(coupsDeLaZoneQuiArrive({ zone: zone!, centreAvant: { x: -8, y: 0 }, creatures: [loup], campDe: camp, dejaFrappe: () => false })).toHaveLength(1);
    expect(coupsDeLaZoneQuiArrive({ zone: zone!, centreAvant: { x: -8, y: 0 }, creatures: [loup], campDe: camp, dejaFrappe: () => true })).toHaveLength(0);
  });
});

describe("Cercle magique : la barrière par type, et le cercle inversé", () => {
  const bloc = zActivationBlockData.parse((PLAYABLE["magic-circle"] as { activation: unknown }).activation);
  const poser = (id: string) => {
    const def = bloc.durable_effects!.find((d) => d.id === id)!;
    return zonesPosees([{ instanceId: id, label: "Cercle magique", source: "clerc", bearer: "objet", zone: figerZone(def.zone!, { spell_save_dc: 15 }), ruleKey: "magic-circle" }], () => ({ x: 10, y: 10 }));
  };
  const camp = () => "allies";

  it("deux variantes : le cercle protecteur et le cercle inversé", () => {
    expect(bloc.activations[0]!.variants?.map((v) => v.id)).toEqual(["normal", "reversed"]);
  });

  it("un Fiélon ne peut pas y entrer : il s'arrête au bord ; un humanoïde passe ; un Fiélon déjà dedans en sort", () => {
    const zones = poser("magic-circle");
    expect(murQuiBloqueLePas(zones, { x: 20, y: 10 }, { x: 10, y: 10 }, { type: "fiend" })?.label).toBe("Cercle magique");
    expect(murQuiBloqueLePas(zones, { x: 20, y: 10 }, { x: 10, y: 10 }, { type: "humanoid" })).toBeNull();
    expect(murQuiBloqueLePas(zones, { x: 20, y: 10 }, { x: 10, y: 10 })).toBeNull();
    expect(murQuiBloqueLePas(zones, { x: 10, y: 10 }, { x: 20, y: 10 }, { type: "fiend" })).toBeNull();
    const arret = arretAvantLeMur(zones, { x: 20, y: 10 }, { x: 10, y: 10 }, { type: "fiend" })!;
    expect(arret.point.x).toBeGreaterThan(13);
  });

  it("se téléporter dedans : une sauvegarde de Charisme contre le DD figé ; un humanoïde, ou un saut qui reste dehors, rien", () => {
    const def = bloc.durable_effects!.find((d) => d.id === "magic-circle")!;
    const zones = zonesPosees([{ instanceId: "c", label: "Cercle magique", source: "clerc", bearer: "objet", zone: figerZone(def.zone!, { spell_save_dc: 15 }), ruleKey: "magic-circle" }], () => ({ x: 10, y: 10 }));
    expect(barrieresALaTeleportation(zones, { x: 20, y: 10 }, { x: 10, y: 10 }, "fiend").map((b) => b.dc)).toEqual([15]);
    expect(barrieresALaTeleportation(zones, { x: 20, y: 10 }, { x: 10, y: 10 }, "humanoid")).toEqual([]);
    expect(barrieresALaTeleportation(zones, { x: 20, y: 10 }, { x: 20, y: 20 }, "fiend")).toEqual([]);
    expect(barrieresALaTeleportation(zones, { x: 10, y: 10 }, { x: 20, y: 10 }, "fiend")).toEqual([]);
  });

  it("inversé : un Fiélon dedans ne peut pas en sortir ; la protection vaut pour qui est dehors", () => {
    const zones = poser("magic-circle-reversed");
    expect(murQuiBloqueLePas(zones, { x: 10, y: 10 }, { x: 20, y: 10 }, { type: "fiend" })).not.toBeNull();
    expect(murQuiBloqueLePas(zones, { x: 20, y: 10 }, { x: 10, y: 10 }, { type: "fiend" })).toBeNull();
    expect(briquesDesZones(zones, { id: "barde", team: "allies", pos: { x: 20, y: 10 } }, camp)).toHaveLength(1);
    expect(briquesDesZones(zones, { id: "barde", team: "allies", pos: { x: 11, y: 10 } }, camp)).toHaveLength(0);
  });
});

describe("Frappe piégeuse : une créature à portée libère la cible", () => {
  const bloc = zActivationBlockData.parse((PLAYABLE["ensnaring-strike"] as { activation: unknown }).activation);
  const def = bloc.durable_effects!.find((d) => d.escape)!;
  const effet = { ...instantiateDurableEffect(def, { bearer: "participant:loup", source: "rodeur", activationId: "cast:es", round: 1, currentTurn: null, escapeDc: 14 }), label: "Frappe piégeuse" };
  const autres = (d: number | null) => ({ distanceA: () => d, nomDe: () => "le loup" });

  it("à 1,50 m, le barde peut libérer le loup (le test est le sien, les états tombent sur le loup) ; plus loin, non", () => {
    const l = liberationsDesEffets([effet], "barde", autres(1.5));
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ porteur: "participant:loup", dc: 14, ability: "str", skill: "athletics", label: "Frappe piégeuse (le loup)" });
    expect(liberationsDesEffets([effet], "barde", autres(3))).toEqual([]);
    expect(liberationsDesEffets([effet], "barde", autres(null))).toEqual([]);
    expect(liberationsDesEffets([effet], "barde")).toEqual([]);
  });

  it("le porteur lui-même : sa propre libération, sans `porteur`", () => {
    expect(liberationsDesEffets([effet], "participant:loup", autres(0))[0]).not.toHaveProperty("porteur");
  });

  it("en solo, la phrase : se libérer, ou libérer un allié", () => {
    expect(secoursDemande("j'arrache les lianes")).toBe("escape_hold");
    expect(secoursDemande("je me libère des ronces")).toBe("escape_hold");
    expect(secoursDemande("je libère Brann des lianes")).toBe("escape_hold");
    expect(secoursDemande("je me libère du piège")).toBe("escape_trap");
  });
});

describe("Protection contre le poison à la table : la carte porte la fin d'Empoisonné", () => {
  it("la carte déduite à l'import pose l'effet et fait cesser Empoisonné", () => {
    const effets = zEffectsBlockData.parse(EFFETS["protection-from-poison"]!.payload);
    const carte = carteDuSort({ key: "protection-from-poison", label: { fr: "Protection contre le poison", en: "Protection from Poison" }, casting: { level: 2, school: "abjuration", casting_time: { unit: "action", amount: 1 }, range: { kind: "touch" }, components: { verbal: true, somatic: true, material: null }, duration: { kind: "timed", unit: "hour", amount: 1, concentration: false }, ritual: false } as never, effets })!;
    expect(carte.activations[0]!.effects).toContainEqual({ action: "end_effect", who: "target", conditions: ["poisoned"], which: "all" });
  });
});
