import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { validateBlockData } from "../schemas/rule-blocks/blocks";
import { zActivationBlockData, type ActivationBlockData } from "../schemas/rule-blocks/playable";
import { zModifier } from "../schemas/rule-blocks/primitives";
import { planActivation } from "./activation";
import { applyPatches } from "./patches";
import { effectFromRow, effectToRow, type ActiveDurableEffect } from "./durableEffects";
import { faitsDeSauvegarde, jetEnSituation } from "./situation";
import { sourceDeLaDemande, zSaveRequestEffect } from "./saveRequest";
import type { ResolvedFeature } from "./sheet";
import type { TriggerContext } from "./triggers";
import { coupsDuMoment, enPleinSoleilDansLesZones, pointADistance, resoudreCoup, sceneEn, zonesAllumees, zonesDAuraDites, zonesDuPorteurADistance, zonesPosees, type ZonePosee } from "./zones";
import type { Point } from "./geometry";

/**
 * V4-149 — le Nimbe sacré en entier (Serment de dévotion, niveau 20) : ses
 * dégâts radiants au début du tour d'un ennemi dans l'aura, sa lumière du
 * soleil, son Périmètre sacré (l'Avantage aux sauvegardes qu'impose un Fiélon
 * ou un Mort-vivant), et son rayon porté à 9 m par Aura étendue.
 */

const lire = (fichier: string) => JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${fichier}`), "utf-8")) as Record<string, Record<string, unknown>>;
const PLAYABLE = lire("playable-2024.json");
const MODIFIERS = lire("modifiers-2024.json");
const NIMBE = "devotion-holy-nimbus";
const bloc = (): ActivationBlockData => zActivationBlockData.parse(PLAYABLE[NIMBE]!.activation);

const PALADIN = "aldric";
/** Un paladin de niveau 20 : Charisme +5, maîtrise +6. */
const nombres = { level: 20, proficiency: 6, "ability.cha": 5 };
const ctx: TriggerContext = { actors: { [PALADIN]: { conditions: [], features: [], numbers: nombres } } };
const sansDe: Rng = {
  nextInt() {
    throw new Error("aucun dé attendu");
  },
};

function activer(block: ActivationBlockData = bloc()): ActiveDurableEffect {
  const r = planActivation({ actorId: PALADIN, resources: [{ key: "holy-nimbus", max: 1 }], used: {}, budget: null, currentTurn: PALADIN, round: 1, locale: "fr", block, activationId: "holy-nimbus", targetIds: [PALADIN], ctx, rng: sansDe });
  if (!r.ok) throw new Error(`${r.reason} ${"detail" in r ? r.detail : ""}`);
  expect(r.plan.applied).toHaveLength(1);
  return r.plan.applied[0]!;
}

const campDe = (id: string) => (id === PALADIN || id === "allie" ? "allies" : "adversaires");
function poser(effet: ActiveDurableEffect, centre: Point): ZonePosee[] {
  return zonesPosees([effet], () => centre);
}

describe("V4-149 — les dégâts radiants de l'aura", () => {
  it("le Nimbe pose une émanation de 3 m qui suit le paladin et touche ses ennemis", () => {
    const effet = activer();
    expect(effet.zone).toMatchObject({ area: { shape: "emanation", size: 3, origin: "self" }, anchor: "bearer", affects: "enemies" });
  });

  it("une goule qui débute son tour à 3 m subit Charisme + maîtrise (11) de dégâts radiants, sans dé", () => {
    const zones = poser(activer(), { x: 0, y: 0 });
    const dus = coupsDuMoment({ zones, creature: { id: "goule", team: "adversaires", pos: { x: 3, y: 0 } }, moment: "turn_start", campDe, dejaFrappe: () => false });
    expect(dus).toHaveLength(1);
    expect(resoudreCoup(dus[0]!.coup, null, sansDe)).toEqual({ sauvegarde: null, reussie: false, degats: { amount: 11, damage_type: "radiant" }, conditions: [] });
  });

  it("ni l'allié, ni le paladin, ni la goule à 4,5 m, ni la fin du tour", () => {
    const zones = poser(activer(), { x: 0, y: 0 });
    const pour = (id: string, team: string, pos: Point, moment: "turn_start" | "turn_end" = "turn_start") => coupsDuMoment({ zones, creature: { id, team, pos }, moment, campDe, dejaFrappe: () => false });
    expect(pour("allie", "allies", { x: 1.5, y: 0 })).toEqual([]);
    expect(pour(PALADIN, "allies", { x: 0, y: 0 })).toEqual([]);
    expect(pour("goule", "adversaires", { x: 4.5, y: 0 })).toEqual([]);
    expect(pour("goule", "adversaires", { x: 1.5, y: 0 }, "turn_end")).toEqual([]);
  });

  it("la zone figée survit à l'écriture en base", () => {
    const effet = activer();
    const relu = effectFromRow({ ...effectToRow(effet, NIMBE), id: "e1" }, PALADIN);
    expect(relu?.zone).toEqual(effet.zone);
  });
});

describe("V4-149 — la lumière du soleil dans l'aura", () => {
  it("une créature dans l'aura est en plein soleil ; dehors, non", () => {
    const zones = poser(activer(), { x: 0, y: 0 });
    expect(sceneEn(zones, { x: 3, y: 0 }).sunlight).toBe(true);
    expect(enPleinSoleilDansLesZones(zones, { x: 1.5, y: 1.5 })).toBe(true);
    expect(enPleinSoleilDansLesZones(zones, { x: 6, y: 0 })).toBe(false);
    expect(enPleinSoleilDansLesZones(zones, null)).toBe(false);
  });
});

describe("V4-149 — Aura étendue porte le Nimbe à 9 m", () => {
  const etendue = () => {
    const m = MODIFIERS["paladin-aura-expansion"]!;
    return validateBlockData("modifiers", { modifiers: m.modifiers, patches: m.patches }) as { patches: NonNullable<ResolvedFeature["patches"]> };
  };
  const featureNimbe = (): ResolvedFeature => ({ key: NIMBE, label: "Nimbe sacré", source: "subclass:devotion", modifiers: [], activation: bloc() }) as unknown as ResolvedFeature;
  const featureEtendue = (): ResolvedFeature => ({ key: "paladin-aura-expansion", label: "Aura étendue", source: "class:paladin", modifiers: [], patches: etendue().patches }) as unknown as ResolvedFeature;

  it("la zone et la Lumière vive passent à 9 m ; une goule à 7,5 m est frappée et en plein soleil", () => {
    const patchee = applyPatches([featureNimbe(), featureEtendue()]).find((f) => f.key === NIMBE)!;
    const effet = activer(patchee.activation as ActivationBlockData);
    expect(effet.zone?.area.size).toBe(9);
    const lumiere = patchee.activation!.durable_effects[0]!.modifiers.filter((m) => m.target === "light.bright").map((m) => m.value);
    expect(Math.max(...(lumiere as number[]))).toBe(9);
    const zones = poser(effet, { x: 0, y: 0 });
    expect(coupsDuMoment({ zones, creature: { id: "goule", team: "adversaires", pos: { x: 7.5, y: 0 } }, moment: "turn_start", campDe, dejaFrappe: () => false })).toHaveLength(1);
    expect(enPleinSoleilDansLesZones(zones, { x: 7.5, y: 0 })).toBe(true);
  });

  it("sans Aura étendue, la zone reste à 3 m", () => {
    const seule = applyPatches([featureNimbe()]).find((f) => f.key === NIMBE)!;
    expect(activer(seule.activation as ActivationBlockData).zone?.area.size).toBe(3);
  });
});

describe("V4-149 — Périmètre sacré : l'Avantage contre un Fiélon ou un Mort-vivant", () => {
  const modificateurs = () => bloc().durable_effects[0]!.modifiers.filter((m) => m.if !== undefined);

  it("le paladin sous Nimbe sauvegarde avec l'Avantage contre le souffle d'un fiélon, ou le sort d'un mort-vivant", () => {
    const mods = modificateurs();
    expect(jetEnSituation(mods, ["save", "save.dex"], faitsDeSauvegarde({ typesDeCreature: ["fiend"] })).avantage).toBe("advantage");
    expect(jetEnSituation(mods, ["save", "save.wis"], faitsDeSauvegarde({ sort: true, typesDeCreature: ["undead"] })).avantage).toBe("advantage");
  });

  it("contre un dragon, ou une source inconnue : rien", () => {
    const mods = modificateurs();
    expect(jetEnSituation(mods, ["save", "save.dex"], faitsDeSauvegarde({ typesDeCreature: ["dragon"] })).avantage).toBe("normal");
    expect(jetEnSituation(mods, ["save", "save.dex"], faitsDeSauvegarde({ sort: true })).avantage).toBe("normal");
  });

  it("à la table, la demande de sauvegarde d'un monstre porte son type jusqu'à la fiche du paladin", () => {
    const demande = zSaveRequestEffect.parse({ on_fail: { damage: 10, conditions: [] }, on_success: { damage: 5, conditions: [] }, source: { creature_types: ["fiend"] } });
    const source = sourceDeLaDemande(demande)!;
    expect(source).toEqual({ typesDeCreature: ["fiend"] });
    expect(jetEnSituation(modificateurs(), ["save", "save.dex"], faitsDeSauvegarde(source)).avantage).toBe("advantage");
  });

  it("le schéma accepte la condition, et refuse une liste de types vide", () => {
    expect(zModifier.safeParse({ target: "save", op: "advantage", if: { op: "save_vs_creature_type", types: ["fiend", "undead"] } }).success).toBe(true);
    expect(zModifier.safeParse({ target: "save", op: "advantage", if: { op: "save_vs_creature_type", types: [] } }).success).toBe(false);
  });
});

describe("V4-149 — sans plan, l'aura se lit à la distance du paladin (le solo par zones)", () => {
  it("au contact (1,5 m) : frappée et en plein soleil ; proche (9 m) : non, sauf avec un rayon de 9 m", () => {
    const effet = activer();
    const zones = zonesDuPorteurADistance([effet], PALADIN);
    const goule = (m: number) => coupsDuMoment({ zones, creature: { id: "goule", team: "adversaires", pos: pointADistance(m) }, moment: "turn_start", campDe, dejaFrappe: () => false });
    expect(goule(1.5)).toHaveLength(1);
    expect(goule(9)).toEqual([]);
    expect(enPleinSoleilDansLesZones(zones, pointADistance(1.5))).toBe(true);
    const large = zonesDuPorteurADistance([{ ...effet, zone: { ...effet.zone!, area: { ...effet.zone!.area, size: 9 } } }], PALADIN);
    expect(coupsDuMoment({ zones: large, creature: { id: "goule", team: "adversaires", pos: pointADistance(9) }, moment: "turn_start", campDe, dejaFrappe: () => false })).toHaveLength(1);
  });

  it("une zone d'un autre porteur n'est pas lue", () => {
    expect(zonesDuPorteurADistance([activer()], "quelqu-un-d-autre")).toEqual([]);
  });
});

describe("V4-149 (compléments) — le Nimbe est l'aura du paladin", () => {
  it("la zone est marquée comme une aura", () => {
    expect(activer().zone?.aura).toBe(true);
  });

  it("le paladin Neutralisé (ou Étourdi, qui l'inclut) : le Nimbe ne frappe plus et n'éclaire plus ; debout, si", () => {
    const zones = poser(activer(), { x: 0, y: 0 });
    const etats: Record<string, string[]> = { [PALADIN]: ["stunned"] };
    expect(zonesAllumees(zones, (cle) => etats[cle] ?? [])).toEqual([]);
    expect(zonesAllumees(zones, () => ["Neutralisé"])).toEqual([]);
    expect(zonesAllumees(zones, () => ["poisoned"])).toHaveLength(1);
  });

  it("une zone qui n'est pas une aura ne s'éteint pas avec son porteur", () => {
    const effet = activer();
    const zones = poser({ ...effet, zone: { ...effet.zone!, aura: undefined } }, { x: 0, y: 0 });
    expect(zonesAllumees(zones, () => ["incapacitated"])).toHaveLength(1);
  });

  it("dite à la main dans l'aura du paladin (sans plan) : la goule est frappée au début de son tour, et en plein soleil", () => {
    const zones = zonesDAuraDites([activer()], [PALADIN]);
    expect(zones).toHaveLength(1);
    const dus = coupsDuMoment({ zones, creature: { id: "goule", team: "adversaires", pos: pointADistance(0) }, moment: "turn_start", campDe, dejaFrappe: () => false });
    expect(dus).toHaveLength(1);
    expect(enPleinSoleilDansLesZones(zones, pointADistance(0))).toBe(true);
    expect(zonesDAuraDites([activer()], ["autre"])).toEqual([]);
  });
});
