import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { zEffectsBlockData } from "../schemas/rule-blocks/spellBlocks";
import { instantiateDurableEffect } from "./durableEffects";
import { figerPeriodiques, periodiquesDuMoment } from "./zones";
import { attitudeDnd, consentAuSort } from "./influence";

// V4-195 — Force fantasmagorique : l'illusion dangereuse blesse à la fin de chaque tour de la cible ; l'inoffensive non.
const RAW = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/spell-effects-2024.json"), "utf-8")) as Record<string, { payload?: unknown }>;
const charge = zEffectsBlockData.parse(RAW["phantasmal-force"]!.payload);

function pose(id: string) {
  const def = charge.durable_effects.find((d) => d.id === id)!;
  return instantiateDurableEffect(def, { bearer: "participant:cible", source: "pj", activationId: "cast:phantasmal-force", round: 1, currentTurn: null, periodic: def.periodic ? figerPeriodiques(def.periodic, {}) : undefined });
}

describe("Force fantasmagorique (V4-195)", () => {
  it("offre deux variantes : dangereuse (par défaut) et inoffensive", () => {
    expect(charge.variants?.map((v) => v.id)).toEqual(["dangerous", "harmless"]);
    expect(JSON.stringify(charge.effects)).toContain('"effect":"phantasmal-force"');
  });

  it("l'illusion dangereuse inflige 2d8 psychiques à la fin du tour de la cible, pas au début", () => {
    const e = pose("phantasmal-force");
    expect(periodiquesDuMoment([e], "participant:cible", "turn_start")).toHaveLength(0);
    const dus = periodiquesDuMoment([e], "participant:cible", "turn_end");
    expect(dus).toHaveLength(1);
    expect(dus[0]!.effet).toMatchObject({ kind: "damage", damage_type: "psychic", amount: { op: "dice", count: 2, faces: 8 } });
  });

  it("l'illusion inoffensive ne blesse pas et se perce de même", () => {
    const e = pose("phantasmal-force-harmless");
    expect(periodiquesDuMoment([e], "participant:cible", "turn_end")).toHaveLength(0);
    expect(charge.durable_effects.find((d) => d.id === "phantasmal-force-harmless")?.escape).toMatchObject({ ability: "int", skill: "investigation" });
  });
});

describe("Consentir à un sort hors combat (V4-195)", () => {
  it("seule une créature Amicale consent ; l'Indifférente et l'Hostile sauvegardent", () => {
    expect(consentAuSort(attitudeDnd({ amitie: 50 }))).toBe(true);
    expect(consentAuSort(attitudeDnd({ amitie: null }))).toBe(false);
    expect(consentAuSort(attitudeDnd({ amitie: 0 }))).toBe(false);
    expect(consentAuSort(attitudeDnd({ amitie: -50 }))).toBe(false);
  });
});
