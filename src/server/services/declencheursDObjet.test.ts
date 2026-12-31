import { describe, expect, it, vi } from "vitest";
import { objetAssemble } from "@/src/core/butin/objetAssemble";
import type { ObjetFait } from "@/src/core/butin/recette";
import { characterSheet, type CharacterBuild, type EquippedItem, type ResolvedRuleset } from "@/src/core/rules/sheet";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { fireTriggersForCharacter } from "./triggerRuntime";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/triggerStore", () => ({ loadTriggersForEntries: async () => ({ triggers: [], rejected: [] }) }));

/** V4-402 — ce que les propriétés d'un objet assemblé donnent à la fiche, et les déclencheurs que le serveur en fait partir. */
const BUILD: CharacterBuild = { species: "", classes: [{ key: "fighter", level: 1 }], abilities: { assigned: { str: 10, dex: 10, con: 10, int: 10, wis: 16, cha: 12 } }, featureKeys: [] };
const RULESET = { classes: { fighter: { key: "fighter", label: "Guerrier", hitDie: 10, savingThrowProficiencies: [] } }, features: {} } as unknown as ResolvedRuleset;

function porte(props: ObjetFait["props"], attuned = false): EquippedItem {
  const ligne = { id: "l1", ref: { kind: "rule", key: "amulet" }, qty: 1, made: { material: "silver", craft: "common", seed: 1, props } } as InventoryItem;
  const lu = objetAssemble(ligne, { source: "item:l1", label: "Amulette", arme: null, armure: false })!;
  return { key: "l1", label: "Amulette", equipped: true, modifiers: lu.modifiers, ...lu.equipement, attuned };
}
const fiche = (e: EquippedItem) => characterSheet(BUILD, RULESET, [e], []);

describe("un objet assemblé porté (V4-402)", () => {
  it("lance son sort enclos avec la meilleure caractéristique mentale de qui n'a pas de sorts", () => {
    const [sort] = fiche(porte([{ key: "stored_spell", set: { spell: "scorching-ray", charges: 1 } }])).grantedSpells;
    expect(sort).toMatchObject({ key: "scorching-ray", featureKey: "item:l1", ability: "wis", saveDc: 13, attackBonus: 5, freeCast: { uses: 1, refresh: "long_rest" } });
  });

  it("fait partir son déclencheur quand son porteur abat un ennemi", async () => {
    const sheet = fiche(porte([{ key: "reaping", set: { tier: 5 } }]));
    const out = await fireTriggersForCharacter({} as never, { rulesetId: "r", subject: "pj", sheet, event: { event: "reduces_to_zero", subject: "pj" } });
    expect(out.failures).toEqual([]);
    expect(out.effects).toEqual([expect.objectContaining({ action: "temp_hp", who: "pj", amount: 5 })]);
  });

  it("la sève rend des PV au début du tour, si le lien est noué et qu'il reste des PV", async () => {
    const tour = async (attuned: boolean, current: number) =>
      (await fireTriggersForCharacter({} as never, { rulesetId: "r", subject: "pj", sheet: fiche(porte([{ key: "mending" }], attuned)), runtime: { hp: { current, temp: 0 }, exhaustion: 0, conditions: [], concentration: null, resources: {} } as never, event: { event: "turn_start", subject: "pj" } })).effects.map((e) => e.action);
    expect(await tour(true, 4)).toEqual(["heal"]);
    expect(await tour(true, 0)).toEqual([]);
    expect(await tour(false, 4)).toEqual([]);
  });
});
