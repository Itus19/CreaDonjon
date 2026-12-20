import { describe, expect, it, vi } from "vitest";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-197 (Esquive cavalière) — l'Esquive totale partagée par une aura de PJ : aux PNJ alliés à la table, aux
 * compagnons en solo. Données inventées : une aura `evasion.dex` à 1,50 m.
 */

vi.mock("server-only", () => ({}));
const AURA = { radius: 1.5, affects: "all" as const, self: false, unless_conditions: ["incapacitated"], modifiers: [{ target: "evasion.dex", op: "set" as const, value: 1 }] };
const fiche = { entityId: "ent-barde", characterData: { classes: [], choices: {} }, sheet: { features: [{ key: "esquive", label: "Esquive partagée", modifiers: [], auras: [AURA] }] } } as unknown as CharacterActionContext;
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => fiche }));
vi.mock("@/src/server/services/actorNumbers", () => ({ actorNumbersFor: () => ({}) }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async () => [{ entity_id: "ent-barde", data: { classes: [{ class: { kind: "rule", key: "bard" }, level: 14 }] } }],
}));

const { esquiveDesAurasDuPjPour, esquivesDesAurasPour } = await import("./combatAuras");

const ligne = (id: string, x: number, o: Partial<CombatParticipantRow> = {}): CombatParticipantRow =>
  ({ id, entity_id: null, label: id, is_ally: true, conditions: [], pos_x: x, pos_y: 0, in_aura_of: [], ...o }) as unknown as CombatParticipantRow;
const barde = (conditions: string[] = []) => ligne("barde", 0, { entity_id: "ent-barde", conditions });

describe("Esquive cavalière par l'aura (V4-197)", () => {
  it("en solo, un compagnon à 1,50 m reçoit l'Esquive totale en Dextérité ; plus loin, rien", () => {
    expect(esquiveDesAurasDuPjPour(fiche, barde(), ligne("loup", 1.5))).toEqual(["dex"]);
    expect(esquiveDesAurasDuPjPour(fiche, barde(), ligne("loup", 3))).toEqual([]);
    expect(esquiveDesAurasDuPjPour(fiche, barde(), barde())).toEqual([]);
  });

  it("un barde Neutralisé ne partage rien", () => {
    expect(esquiveDesAurasDuPjPour(fiche, barde(["incapacitated"]), ligne("loup", 1.5))).toEqual([]);
  });

  it("à la table, chaque PNJ près du barde reçoit l'Esquive ; les autres non", async () => {
    const proche = ligne("garde", 1.5);
    const loin = ligne("marchand", 6);
    const r = await esquivesDesAurasPour({} as never, { campaignId: "c", lignes: [barde(), proche, loin], pcEntityIds: new Set(["ent-barde"]), cibles: [proche, loin], locale: "fr", memeEffet: new Set(["barde", "garde", "marchand"]) });
    expect(r.get("garde")).toEqual(["dex"]);
    expect(r.has("marchand")).toBe(false);
  });

  it("« la même sauvegarde » : un barde que l'effet ne vise pas ne partage rien", async () => {
    const proche = ligne("garde", 1.5);
    const r = await esquivesDesAurasPour({} as never, { campaignId: "c", lignes: [barde(), proche], pcEntityIds: new Set(["ent-barde"]), cibles: [proche], locale: "fr", memeEffet: new Set(["garde"]) });
    expect(r.size).toBe(0);
  });
});
