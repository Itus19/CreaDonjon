import { beforeEach, describe, expect, it, vi } from "vitest";
import { SKILLS } from "@/src/core/rules/abilities";
import { zInventoryBlockData, type InventoryBlockData } from "@/src/core/schemas/blocks/inventory";

const etat = vi.hoisted(() => ({ sac: null as unknown, butin: "assembled" as string | undefined, de: 10, force: 3 }));
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/reglagesDuMonde", () => ({ lireLesReglagesDuMonde: async () => ({ butin: etat.butin }) }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => etat.de - 1 } }));
vi.mock("@/src/server/services/recueilDesFaits", () => ({ dire: (f: { texte: string }) => f.texte }));
vi.mock("@/src/server/services/currencySystem", async (vrai) => ({ ...(await vrai<object>()), readCurrencySystemForEntity: async () => (await import("@/src/core/rules/currency")).DEFAULT_CURRENCY_SYSTEM }));
vi.mock("@/src/server/services/sacEcriture", () => ({
  loadInventory: async () => ({ data: etat.sac }),
  writeInventory: async (_s: unknown, _c: unknown, data: unknown) => { etat.sac = data; return {}; },
}));
vi.mock("@/src/server/services/inventoryActions", () => ({
  applyTrade: async (_s: unknown, p: { trade: { give: { coin: "gp" | "sp" | "cp"; amount: number }[] } }) => {
    const sac = structuredClone(etat.sac) as InventoryBlockData;
    for (const g of p.trade.give) sac.currency[g.coin] -= g.amount;
    etat.sac = sac;
    return { block: { data: sac } };
  },
}));
vi.mock("@/src/server/services/rules", () => {
  const blocs = new Map<string, { entryType: string; blocksByType: Map<string, unknown> }>([
    ["longsword", { entryType: "item", blocksByType: new Map<string, unknown>([["item_properties", { __v: 1, category: "Weapon", cost: { value: 15, unit: "gp" } }]]) }],
    ["smiths-tools", { entryType: "item", blocksByType: new Map<string, unknown>([["item_properties", { __v: 1, category: "Tools", crafts: ["longsword"] }]]) }],
  ]);
  return { resolveEntryBlocksInRulesetBatch: async () => blocs, resolveEntryBlocksInRuleset: async (_s: unknown, _r: string, k: string) => blocs.get(k), walkRulesetChain: async () => [] };
});
vi.mock("@/src/server/services/characterActions", () => ({
  itemLabel: () => "",
  resolveCharacterActionContext: async () => ({
    entityId: "pj", entityName: "Ysolde", worldId: "w", rulesetId: "r", ruleNameByKey: { longsword: "Épée longue" }, inventoryData: etat.sac,
    sheet: { toolProficiencies: ["smiths-tools"], skills: Object.fromEntries(SKILLS.map((s) => [s, { proficiency: "none", mod: 0 }])), grantedSpells: [], proficiencyBonus: 2, abilities: { str: { mod: etat.force }, dex: { mod: 0 }, int: { mod: 0 }, wis: { mod: 0 }, con: { mod: 0 }, cha: { mod: 0 } }, spellcasting: null },
  }),
}));

import { jouerUnGesteDeFabrication, type GesteDeFabrication } from "./fabrication";

const jouer = (geste: GesteDeFabrication) => jouerUnGesteDeFabrication({} as never, { entityId: "pj", campaignId: null, userId: "u", locale: "fr", geste });
const sac = () => etat.sac as InventoryBlockData;
const travailler = () => jouer({ kind: "jours", workId: sac().crafting!.works[0]!.id, jours: 30 });

beforeEach(() => {
  Object.assign(etat, { butin: "assembled", de: 15, force: 5, sac: { __v: 1, items: [{ id: "o", ref: { kind: "rule", key: "smiths-tools" }, qty: 1 }], containers: [], currency: { pp: 0, gp: 100, ep: 0, sp: 50, cp: 50 } } });
});

describe("fabriquer dans un monde aux objets assemblés", () => {
  it("la matière se paie au départ, le dernier jour jette la facture, et l'objet entre avec sa recette", async () => {
    expect(await jouer({ kind: "declarer", itemKey: "longsword", make: { material: "steel", traits: ["keen"] } })).toMatchObject({ ouvrages: [{ nom: "Épée longue d'acier", jours: 3, matieresPayeesCp: 1125 }] });
    const r = await travailler();
    expect(r).toMatchObject({ ouvrages: [] });
    expect("faits" in r && r.faits.join(" ")).toContain("facture soignée");
    expect(sac().items[1]).toMatchObject({ ref: { key: "longsword" }, qty: 1, made: { material: "steel", craft: "careful", traits: ["keen"], maker: "pj" } });
    expect(zInventoryBlockData.safeParse(sac()).success).toBe(true);
  });
  it("raté, l'ouvrage se reprend du début une fois la moitié de la matière rachetée", async () => {
    await jouer({ kind: "declarer", itemKey: "longsword" });
    etat.de = 2;
    const avant = sac().currency;
    await travailler();
    expect(sac().items).toHaveLength(1);
    expect(sac().crafting!.works[0]).toMatchObject({ progress: 0, to_pay_cp: 375 });
    etat.de = 12;
    await travailler();
    expect(sac().items[1]).toMatchObject({ made: { material: "iron", craft: "common" } });
    const cuivre = (c: InventoryBlockData["currency"]) => c.gp * 100 + c.sp * 10 + c.cp;
    expect(cuivre(avant) - cuivre(sac().currency)).toBe(375);
  });
  it("refuse une matière au-dessus du métier, avec la raison en mots", async () => {
    expect(await jouer({ kind: "declarer", itemKey: "longsword", make: { material: "mithral" } })).toMatchObject({ refus: expect.stringContaining("demande un métier de 12, et le tien est de 7") });
  });
  it("sans le réglage du monde, l'objet de la fiche sort comme avant, sans jet", async () => {
    etat.butin = undefined;
    etat.de = 1;
    await jouer({ kind: "declarer", itemKey: "longsword", make: { material: "steel" } });
    await travailler();
    expect(sac().items[1]).toEqual({ id: expect.any(String), ref: { kind: "rule", key: "longsword" }, qty: 1 });
  });
});
