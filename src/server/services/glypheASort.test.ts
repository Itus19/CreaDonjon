import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-195 (Glyphe à sort) — le glyphe qui garde un sort le joue sur la créature qui le déclenche, avec les chiffres
 * du lanceur figés à la pose, à la place de l'explosion. Lectures et écritures simulées.
 */

const consequences: { degats: unknown[]; poser: { ruleKey: string; conditions: string[] }[] }[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => ({ ruleset_id: "rs" }) }));
vi.mock("@/src/server/services/rules", () => ({
  resolveEntryBlocksInRuleset: async (_s: unknown, _r: string, cle: string) =>
    cle === "hold-person"
      ? {
          blocksByType: new Map([
            [
              "effects",
              {
                targets: { kind: "creature" },
                effects: [{ action: "saving_throw", who: "target", ability: "wis", dc: { op: "ref", name: "spell_save_dc" }, on_fail: [{ action: "apply_effect", who: "target", effect: "hold-person" }], on_pass: [] }],
                durable_effects: [{ id: "hold-person", label: { fr: "Immobilisation" }, conditions: ["paralyzed"], modifiers: [], duration: { unit: "minute", amount: 1 }, concentration: true, ends_on: [], token: null }],
                variants: null,
              },
            ],
          ]),
        }
      : null,
}));
vi.mock("@/src/server/services/afflictionsEnBase", () => ({
  porteursDeLaCampagne: async () => ({ porteurs: [], combatId: null }),
  jouerLaConsequence: async (_s: unknown, p: { consequence: (typeof consequences)[number] }) => {
    consequences.push(p.consequence);
    return [];
  },
}));
vi.mock("@/src/server/services/afflictions", () => ({ MOTEUR_DES_AFFLICTIONS: { fiche: async () => null, appliquer: async () => undefined } }));
vi.mock("@/src/server/services/participantSave", () => ({ loadMonsterBlocks: async () => null, targetSaveBonus: async () => ({ bonus: 0, dice: [] }) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: async () => [] }));
vi.mock("@/src/server/services/blocks", () => ({ createBlockWithData: async () => ({ ok: true }), updateBlockContent: async () => ({ ok: true }) }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ revealFacets: async () => ({ revealed: [] }) }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 0 } }));

const { frapperAvecLePiege } = await import("./pieges");
const { piegeDeLInstance } = await import("@/src/core/rules/pieges");
const supabase = {} as SupabaseClient<Database>;

const victime = {
  kind: "pj" as const,
  ctx: { entityId: "pj", entityName: "Ilse", sheet: { size: { value: "medium" }, ac: { value: 14 }, savingThrows: { wis: { mod: -20, dice: [] } } } } as never,
};

describe("V4-195 — le glyphe à sort se déclenche", () => {
  it("le sort rangé joue sur qui déclenche : sa sauvegarde contre le DD du lanceur, son effet sans Concentration, aucun dégât d'explosion", async () => {
    const instance = { id: "glyph-of-warding-1", cle: "glyph-of-warding", palier: 1, piece: null, objet: null, etat: "arme" as const, declenchements: 0, sort: { dd: 15, type: "force", des: 1, range: { cle: "hold-person", nom: "Immobilisation de personne", niveau: 2, attaque: 7 } } };
    const faits = await frapperAvecLePiege(supabase, { campaignId: "c", callerId: "u", instance, piege: piegeDeLInstance(instance)!, victime });
    expect(faits.join(" ")).toContain("libère Immobilisation de personne sur Ilse");
    expect(consequences[0]!.degats).toEqual([]);
    expect(consequences[0]!.poser).toHaveLength(1);
    expect(consequences[0]!.poser[0]).toMatchObject({ ruleKey: "hold-person", conditions: ["paralyzed"] });
  });

  it("un sort rangé introuvable dans le ruleset : le MJ tranche, rien ne joue", async () => {
    consequences.length = 0;
    const instance = { id: "glyph-of-warding-2", cle: "glyph-of-warding", palier: 1, piece: null, objet: null, etat: "arme" as const, declenchements: 0, sort: { dd: 15, type: "force", des: 1, range: { cle: "fireball", nom: "Boule de feu", niveau: 3, attaque: 7 } } };
    const faits = await frapperAvecLePiege(supabase, { campaignId: "c", callerId: "u", instance, piege: piegeDeLInstance(instance)!, victime });
    expect(faits[0]).toContain("introuvable");
    expect(consequences).toHaveLength(0);
  });
});
