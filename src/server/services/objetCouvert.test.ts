import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { instantiateDurableEffect } from "@/src/core/rules/durableEffects";
import { MARQUE_COUVERT } from "@/src/core/rules/objetCouvert";
import { figerZone } from "@/src/core/rules/zones";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

vi.mock("server-only", () => ({}));
const { couverturesDesLignes, zonesDesLignes } = await import("./zonesLecture");

/** V4-195 — l'objet des Ténèbres recouvert : sa zone n'est plus nulle part ; au contact, la rangée l'offre. */
const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
const tenebres = () => {
  const bloc = zActivationBlockData.parse(PLAYABLE["darkness"]!.activation);
  const def = bloc.durable_effects.find((d) => d.id === "darkness")!;
  return { ...instantiateDurableEffect(def, { activationId: "darkness", bearer: "mage", source: "mage", locale: "fr", round: 1, currentTurn: "mage" }), instanceId: "e-tenebres", ruleKey: "darkness", zone: figerZone(def.zone!, {}) };
};
const ligne = (p: Partial<CombatParticipantRow> & { id: string }): CombatParticipantRow =>
  ({ entity_id: null, is_ally: false, conditions: [], pos_x: null, pos_y: null, in_aura_of: [], label: p.id, summoned_by: null, rule_key: null, source_rule_key: null, ...p }) as unknown as CombatParticipantRow;
const pcs = new Set(["mage"]);
const mage = ligne({ id: "l-mage", entity_id: "mage", is_ally: true, pos_x: 0, pos_y: 0 });
const objet = (conditions: string[]) => ligne({ id: "l-obj", label: "Ténèbres", summoned_by: "l-mage", rule_key: "darkness", source_rule_key: "darkness", pos_x: 1.5, pos_y: 0, conditions: conditions as never });

describe("V4-195 — recouvrir l'objet des Ténèbres", () => {
  it("découvert, la zone est posée ; recouvert, elle n'est plus nulle part", () => {
    expect(zonesDesLignes([tenebres()], [mage, objet([])], pcs).zones).toHaveLength(1);
    expect(zonesDesLignes([tenebres()], [mage, objet([MARQUE_COUVERT])], pcs).zones).toHaveLength(0);
  });
  it("au contact, « Couvrir » est offert, puis « Découvrir » ; de loin, rien", () => {
    expect(couverturesDesLignes([tenebres()], [mage, objet([])], pcs, [mage])).toEqual([{ zoneId: tenebres().instanceId, objetId: "l-obj", objet: "Ténèbres", couvert: false, participantId: "l-mage" }]);
    expect(couverturesDesLignes([tenebres()], [mage, objet([MARQUE_COUVERT])], pcs, [mage])[0]?.couvert).toBe(true);
    const loin = { ...mage, pos_x: 9 } as CombatParticipantRow;
    expect(couverturesDesLignes([tenebres()], [loin, objet([])], pcs, [loin])).toEqual([]);
  });
});

describe("V4-195 — l'objet de la Lumière tenu, offert à qui le tient", () => {
  it("la ligne qui porte la Lumière se voit offrir « Couvrir l'objet de Lumière », sans contact à chercher", () => {
    const lumiere = { ...tenebres(), instanceId: "e-lumiere", label: "Lumière", ruleKey: "light", zone: undefined, modifiers: [{ target: "light.bright", op: "max" as const, value: 6 }] };
    expect(couverturesDesLignes([lumiere], [mage], pcs, [mage])).toEqual([{ zoneId: "e-lumiere", objetId: "l-mage", objet: "Lumière", couvert: false, participantId: "l-mage" }]);
    expect(couverturesDesLignes([{ ...lumiere, modifiers: [] }], [mage], pcs, [mage])[0]?.couvert).toBe(true);
  });
});

describe("V4-195 — la Lumière posée sur un objet que personne ne tient", () => {
  const posee = () => {
    const bloc = zActivationBlockData.parse(PLAYABLE["light"]!.activation);
    const def = bloc.durable_effects.find((d) => d.id === "light-object")!;
    return { ...instantiateDurableEffect(def, { activationId: "light-object", bearer: "mage", source: "mage", locale: "fr", round: 1, currentTurn: "mage" }), instanceId: "e-lumiere-posee", ruleKey: "light", zone: figerZone(def.zone!, {}) };
  };
  const pierre = (conditions: string[]) => ligne({ id: "l-pierre", label: "Lumière", summoned_by: "l-mage", rule_key: "light", source_rule_key: "light", pos_x: 1.5, pos_y: 0, conditions: conditions as never });
  it("l'objet du sort éclaire en Sphère de 6 m, et se recouvre comme les Ténèbres", () => {
    const [zone] = zonesDesLignes([posee()], [mage, pierre([])], pcs).zones;
    expect(zone?.zone.scene?.light).toEqual({ bright: 6, dim: 6 });
    expect(zonesDesLignes([posee()], [mage, pierre([MARQUE_COUVERT])], pcs).zones).toEqual([]);
    expect(couverturesDesLignes([posee()], [mage, pierre([])], pcs, [mage]).map((c) => c.objetId)).toEqual(["l-pierre"]);
  });
});
