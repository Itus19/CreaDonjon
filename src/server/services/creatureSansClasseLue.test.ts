import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { vitessesDuTexte } from "@/src/core/rules/vitessesCreature";
import type { StatBlockBlockData } from "@/src/core/schemas/rule-blocks";

/** V5-43 — le point unique qui sert toutes les fiches de créature : dans un jeu sans classes, le bloc y arrive rabattu ; ailleurs, tel quel. */
vi.mock("server-only", () => ({}));

const BLOC = { size: "Large", creature_type: "Giant", armor_class: 11, hit_points: 68, hit_dice: "8d10", speed: vitessesDuTexte({ walk: "40 ft." }), abilities: { str: 19, dex: 8, con: 16, int: 5, wis: 7, cha: 12 }, challenge_rating: 2, proficiency_bonus: 2 };
const MASSUE = { actions: [{ name: "Greatclub", description: "Melee Attack Roll: +6, reach 5 ft. Hit: 13 (2d8 + 4) Bludgeoning damage." }] };
const BRAISE = { kind: "elite", epithet: { m: "enflammé", f: "enflammée" }, weight: 1, challenge_steps: 1, hit_points: { mult: 1.5 }, extra_damage: [{ dice: { op: "dice", count: 2, faces: 6 }, type: "fire" }] };
let classes: string[] = [];
const fiche = (entry_key: string, entry_type: string) => ({ entry_key, action: "add_entry", block_type: null, payload: { name: entry_key, entry_type }, patch: null });
const bloc = (block_type: string, data: unknown, entry_key = "ogre-maison") => ({ entry_key, action: "add_block", block_type, payload: { block_type, display: { label: block_type, layout: "key_values" }, data, display_order: 1 }, patch: null });

vi.mock("@/src/server/repos/worlds", async (reel) => ({ ...(await reel<object>()), getWorldDefaultRulesetId: async () => "perso" }));
vi.mock("@/src/server/repos/rules", async (reel) => ({
  ...(await reel<object>()),
  getRulesetById: async () => ({ parent_ruleset_id: null, content_origin: "personal_reference", is_official_base: false }),
  getRulesetEntriesByKeysAcrossRulesets: async () => [],
  getRulesetEntryByKeyAcrossRulesets: async () => [],
  // V5-44 : une pièce de créature se lit en lot ; l'ogre, seul.
  listOverridesAcrossRulesetsForKeys: async () => new Map([["essai-braise", new Map([["perso", [fiche("essai-braise", "creature_template"), bloc("creature_template", BRAISE, "essai-braise")]]])]]),
  listBlocksForRulesetEntries: async () => [],
  listOverridesAcrossRulesets: async () => new Map([["perso", [fiche("ogre-maison", "monster"), bloc("stat_block", BLOC), bloc("actions", MASSUE)]]]),
  listOverridesForRulesets: async () => [fiche("t-hache", "skill"), fiche("ogre-maison", "monster")],
  listRulesetEntries: async () => classes.map((entry_key) => ({ entry_key })),
  listIncomingRefsForKey: async () => [],
}));

const { getRuleEntryForWorld } = await import("./rules");
const { oublierLesJeuxSansClasses } = await import("./jeuSansClasses");
const lire = async () => (await getRuleEntryForWorld({} as SupabaseClient<Database>, "monde", "ogre-maison", "fr"))?.blocks.find((b) => b.blockType === "stat_block")?.data as StatBlockBlockData | undefined;

beforeEach(() => {
  oublierLesJeuxSansClasses();
  classes = [];
});

describe("un bloc de créature, lu par le jeu", () => {
  it("sans classes : la Volonté prend la meilleure des trois, et le danger se dit en nombres", async () => {
    const lu = await lire();
    expect(lu?.saving_throws).toEqual(["int", "wis", "cha"].map((ability) => ({ ability, bonus: 1 })));
    expect(lu?.danger).toEqual({ attack: 6, damage_per_round: 13 });
  });
  it("avec des classes : rien ne change", async () => {
    classes = ["fighter"];
    const lu = await lire();
    expect(lu?.hit_points).toBe(68);
    expect(lu?.saving_throws).toBeUndefined();
    expect(lu?.danger).toBeUndefined();
  });
  it("V5-44 : la clé assemblée rend la fiche de la base changée par ses pièces, sans rien écrire", async () => {
    const fiche = (cle: string) => getRuleEntryForWorld({} as SupabaseClient<Database>, "monde", cle, "fr");
    const lue = await fiche("ogre-maison--essai-braise");
    expect(lue).toMatchObject({ entryKey: "ogre-maison--essai-braise", name: "ogre-maison enflammé", entryType: "monster", isHomebrew: false });
    expect(lue?.blocks.find((b) => b.blockType === "stat_block")?.data).toMatchObject({ hit_points: 102, challenge_rating: 3, danger: { attack: 6, damage_per_round: 20 } });
    expect((await lire())?.hit_points).toBe(68);
    // V5-46 : un âge est une pièce calculée ; un géant de 300 ans a appris plus que le bloc.
    const vieille = await fiche("ogre-maison--essai-braise--age-300");
    expect((vieille?.blocks.find((b) => b.blockType === "stat_block")?.data as StatBlockBlockData).hit_points).toBeGreaterThan(102);
    expect(vieille?.blocks.find((b) => b.blockType === "traits")?.data).toMatchObject({ traits: [{ name: "Grand âge" }] });
    // Une pièce que le ruleset n'a pas : aucune fiche, jamais une créature à moitié faite.
    expect(await fiche("ogre-maison--essai-inconnu")).toBeNull();
  });
});
