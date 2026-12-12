import { beforeEach, describe, expect, it, vi } from "vitest";
import { MARQUE_CHATIMENT_DE_PROTECTION } from "@/src/core/rules/abri";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

/**
 * V4-152 — l'abri qu'une ligne reçoit des auras des PJ (Châtiment de
 * protection), lu à l'attaque à la table et au tour des PNJ en solo.
 */

vi.mock("server-only", () => ({}));
let fichesLues = 0;
const AURA = { radius: 3, affects: "allies" as const, self: true, unless_conditions: ["incapacitated"], while_conditions: [MARQUE_CHATIMENT_DE_PROTECTION], modifiers: [{ target: "cover", op: "max" as const, value: 2 }] };
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async (_s: unknown, entityId: string) => {
    fichesLues++;
    return { entityId, characterData: { classes: [], choices: {} }, sheet: { features: [{ key: "devotion-smite-of-protection", label: "Châtiment de protection", source: "subclass:devotion", modifiers: [], auras: [AURA] }] } };
  },
}));
vi.mock("@/src/server/services/actorNumbers", () => ({ actorNumbersFor: () => ({}) }));

const { abriRecuDesAuras } = await import("./combatAuras");

const ligne = (id: string, p: Partial<CombatParticipantRow>): CombatParticipantRow =>
  ({ id, entity_id: null, label: id, is_ally: false, conditions: [], pos_x: null, pos_y: null, in_aura_of: [], ac: 14, ...p }) as unknown as CombatParticipantRow;

describe("abriRecuDesAuras (V4-152)", () => {
  beforeEach(() => {
    fichesLues = 0;
  });
  const paladin = (conditions: string[]) => ligne("aldric", { entity_id: "ent-aldric", conditions, pos_x: 0, pos_y: 0 } as Partial<CombatParticipantRow>);
  const lia = ligne("lia", { is_ally: true, pos_x: 3, pos_y: 0 } as Partial<CombatParticipantRow>);
  const loin = ligne("bran", { is_ally: true, pos_x: 4.5, pos_y: 0 } as Partial<CombatParticipantRow>);
  const gob = ligne("gob", { pos_x: 1.5, pos_y: 0 } as Partial<CombatParticipantRow>);
  const appel = (participants: CombatParticipantRow[], cible: CombatParticipantRow) =>
    abriRecuDesAuras({} as never, { campaignId: "c", locale: "fr", participants, pcEntityIds: new Set(["ent-aldric"]), cible });

  it("sans la marque du Châtiment, rien n'est lu et rien n'est reçu", async () => {
    expect(await appel([paladin([]), lia, gob], lia)).toEqual({ bonus: 0, source: null });
    expect(fichesLues).toBe(0);
  });

  it("un allié à 3 m d'un paladin marqué a un Abri partiel (+2) ; le paladin aussi ; pas l'allié à 4,5 m ni le gobelin", async () => {
    const lignes = [paladin([MARQUE_CHATIMENT_DE_PROTECTION]), lia, loin, gob];
    expect(await appel(lignes, lia)).toEqual({ bonus: 2, source: "Châtiment de protection" });
    expect(await appel(lignes, lignes[0]!)).toEqual({ bonus: 2, source: "Châtiment de protection" });
    expect((await appel(lignes, loin)).bonus).toBe(0);
    expect((await appel(lignes, gob)).bonus).toBe(0);
  });

  it("un paladin marqué mais Neutralisé ne donne plus d'abri", async () => {
    expect((await appel([paladin([MARQUE_CHATIMENT_DE_PROTECTION, "incapacitated"]), lia], lia)).bonus).toBe(0);
  });
});
