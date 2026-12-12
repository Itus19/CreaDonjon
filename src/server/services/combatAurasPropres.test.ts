import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-169 — en solo, les sauvegardes du personnage pendant le tour des PNJ
 * comptent ses propres auras (Aura de protection d'un paladin).
 */

vi.mock("server-only", () => ({}));
let relectures: unknown[] = [];
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async (_s: unknown, entityId: string, _c: string, _l: string, options?: { receivedAuras?: unknown }) => {
    relectures.push(options?.receivedAuras);
    return { entityId, relue: true };
  },
}));
vi.mock("@/src/server/services/actorNumbers", () => ({ actorNumbersFor: () => ({}) }));

const { ficheAvecSesPropresAuras } = await import("./combatAuras");

const AURA_DE_PROTECTION = { radius: 3, affects: "allies" as const, self: true, unless_conditions: ["incapacitated"], modifiers: [{ target: "save.all", op: "add" as const, value: 3 }] };
const fiche = (auras: unknown[]): CharacterActionContext =>
  ({ entityId: "ent-aldric", characterData: { classes: [], choices: {} }, sheet: { features: [{ key: "paladin-aura-of-protection", label: "Aura de protection", modifiers: [], auras }] } }) as unknown as CharacterActionContext;
const ligne = (conditions: string[]): CombatParticipantRow =>
  ({ id: "aldric", entity_id: "ent-aldric", label: "Aldric", is_ally: false, conditions, pos_x: null, pos_y: null, in_aura_of: [], ac: 18 }) as unknown as CombatParticipantRow;
const appel = (ctx: CharacterActionContext, conditions: string[] = []) => ficheAvecSesPropresAuras({} as never, { ctx, ligne: ligne(conditions), campaignId: "c", locale: "fr" });

describe("ficheAvecSesPropresAuras (V4-169)", () => {
  beforeEach(() => {
    relectures = [];
  });

  it("sans aura sur sa fiche, la fiche est rendue telle quelle, sans relecture", async () => {
    const ctx = fiche([]);
    expect(await appel(ctx)).toBe(ctx);
    expect(relectures).toHaveLength(0);
  });

  it("un paladin sans jeton reçoit sa propre Aura de protection : sa fiche est relue une fois avec l'aura en couche 7", async () => {
    const r = await appel(fiche([AURA_DE_PROTECTION]));
    expect(r).toMatchObject({ relue: true });
    expect(relectures).toHaveLength(1);
    expect(relectures[0]).toEqual([
      { key: "aura:aldric:0", label: "Aura de protection", modifiers: [{ target: "save.all", op: "add", value: 3, source: "aura:aldric:0", label: "Aura de protection (aura)", layer: 7 }] },
    ]);
  });

  it("Neutralisé, son aura s'éteint : pas de relecture", async () => {
    const ctx = fiche([AURA_DE_PROTECTION]);
    expect(await appel(ctx, ["incapacitated"])).toBe(ctx);
    expect(relectures).toHaveLength(0);
  });
});
