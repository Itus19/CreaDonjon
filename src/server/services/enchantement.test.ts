import { beforeEach, describe, expect, it, vi } from "vitest";
import { MAGIE_D_ESSAI } from "@/src/core/rules/magieEssai";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";

/** V4-412 — le geste entier, base simulée : ce qui part (points, pièces), ce qui reste au sac, ce qu'on retient. */
type Base = { sac: InventoryBlockData; pratique: Record<string, unknown> | undefined; depenses: number; sorts: string[]; jet: number; ouvert: boolean; ecrits: string[] };
const b: Base = { sac: { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } }, pratique: undefined, depenses: 0, sorts: [], jet: 20, ouvert: true, ecrits: [] };
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/rules", () => ({ rulesetOuvertA: async () => b.ouvert }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 0 } }));
vi.mock("@/src/server/services/characterActions", () => ({ itemLabel: (i: InventoryItem) => ("ref" in i ? "Épée longue" : i.label), getOrInitializeRuntimeState: async () => ({ state: { practice: b.pratique } }) }));
vi.mock("@/src/server/services/currencySystem", () => ({ readCurrencySystemForEntity: async () => undefined }));
vi.mock("@/src/server/services/inventoryActions", () => ({ applyTrade: async (_: unknown, p: { trade: { give: { coin: "gp" | "pp" | "sp" | "cp"; amount: number }[] } }) => { b.sac = { ...b.sac, currency: { ...b.sac.currency, gp: b.sac.currency.gp - p.trade.give.reduce((n, g) => n + g.amount * { pp: 10, gp: 1, sp: 0.1, cp: 0.01 }[g.coin], 0) } }; return { block: { data: b.sac } }; } }));
vi.mock("@/src/server/services/lieuxDeMagie", () => ({ surPlace: async (_: unknown, c: unknown) => c }));
vi.mock("@/src/server/services/magieDuMonde", () => ({ reserveDeMagie: async () => ({ key: "puits", max: 12, reste: 12 - b.depenses, depenses: b.depenses }), jetDeMagie: async (_s: unknown, _c: unknown, _l: unknown, dd: number) => ({ total: b.jet, reussi: b.jet >= dd }), pratiquerLaMagie: async () => undefined }));
vi.mock("@/src/server/services/recettes", () => ({ ecrireLeSort: async (_s: unknown, _c: unknown, nom: string) => { b.ecrits.push(nom); return "blesser-feu"; }, savoirLeSort: async (_s: unknown, _c: unknown, cle: string) => { b.sorts.push(cle); return true; } }));
vi.mock("@/src/server/services/rules", () => ({ resolveEntryBlocksInRuleset: async () => null }));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ practice: b.pratique, resources: {} }), applyRuntimeStateChange: async (_: unknown, p: { patch: { resources?: Record<string, number>; practice?: Record<string, unknown> } }) => { b.depenses = p.patch.resources?.puits ?? b.depenses; b.pratique = p.patch.practice ?? b.pratique; } }));
vi.mock("@/src/server/services/sacEcriture", () => ({ loadInventory: async () => ({ data: b.sac }), writeInventory: async (_: unknown, _c: unknown, data: InventoryBlockData) => { b.sac = data; return { block: { data } }; } }));
const { enchantementDeLaPhrase, enchantementsPossibles, jouerUnEnchantement, objetsAEnchanter } = await import("./enchantement");

const epee = (made: Partial<NonNullable<InventoryItem["made"]>> = {}): InventoryItem => ({ id: "e", qty: 1, ref: { kind: "rule", key: "longsword" }, made: { material: "steel", craft: "master", seed: 1, ...made } });
const ctx = (magie = true) => ({ entityId: "pj", entityName: "Alba", campaignId: "c", rulesetId: "r", ruleNameByKey: {}, inventoryData: b.sac, competences: { catalogue: MAGIE_D_ESSAI, lecteur: { propres: { "c-puits": 5, "i-strengthen": 9, "i-harm": 9, "i-undo": 9, "e-feu": 9 }, test: () => ({ level: 5 }) }, ...(magie ? { magie: { recettes: {}, lieu: null } } : {}) } }) as never;
const jouer = (phrase: string, magie = true) => jouerUnEnchantement({} as never, { ctx: ctx(magie), geste: enchantementDeLaPhrase(phrase, b.sac, {})!, campaignId: "c", userId: "u" });
beforeEach(() => { b.sac = { ...b.sac, items: [epee()], currency: { pp: 0, gp: 500, ep: 0, sp: 0, cp: 0 } }; b.pratique = undefined; b.depenses = 0; b.sorts = []; b.ecrits = []; b.jet = 20; b.ouvert = true; });

describe("enchanter un objet du sac", () => {
  it("réussi : la magie tient, les points et les matières sont partis, la recette est apprise ; la fois d'après se passe de jet", async () => {
    expect(await jouer("J'enchante l'épée longue : puissance +1.")).toMatchObject({ jours: 1, faits: [expect.stringContaining("200"), expect.stringContaining("prend"), expect.stringContaining("porte désormais")] });
    expect(b.sac).toMatchObject({ items: [{ made: { props: [{ key: "might", set: { tier: 1 }, known: true }] } }], currency: { gp: 300 } });
    expect([b.depenses, b.pratique]).toEqual([9, { hours: {}, enchants: ["might"] }]);
    b.sac = { ...b.sac, items: [epee()] };
    b.depenses = 0;
    b.jet = 1;
    expect(await jouer("J'enchante l'épée longue : puissance +1.")).toMatchObject({ faits: [expect.anything(), expect.stringContaining("porte désormais")] });
  });
  it("raté : l'objet garde un défaut, les points et les matières sont perdus, rien n'est appris", async () => {
    b.jet = 5;
    await jouer("J'enchante l'épée longue : puissance +1.");
    expect(b.sac.items[0]!.made).toMatchObject({ flaws: [{ known: true }] });
    expect(b.sac.items[0]!.made!.props).toBeUndefined();
    expect([b.sac.currency.gp, b.depenses, b.pratique]).toEqual([300, 9, undefined]);
  });
  it("un refus ne coûte rien : magie des règles, bourse vide, réserve vide", async () => {
    expect(await jouer("J'enchante l'épée longue : puissance +1.", false)).toMatchObject({ refus: expect.stringContaining("jeu de règles") });
    b.sac = { ...b.sac, currency: { ...b.sac.currency, gp: 10 } };
    expect(await jouer("J'enchante l'épée longue : puissance +1.")).toMatchObject({ refus: expect.stringContaining("bourse") });
    b.depenses = 5;
    expect(await jouer("J'enchante l'épée longue : puissance +1.")).toMatchObject({ refus: expect.stringContaining("points") });
    expect(b.sac.items[0]).toEqual(epee());
  });
  it("étudier une lame ardente donne la recette et le sort « Blesser + Feu » ; des règles fermées laissent la recette seule", async () => {
    b.sac = { ...b.sac, items: [epee({ props: [{ key: "strike_fire", set: { tier: 2 }, known: true }] })] };
    b.ouvert = false;
    expect(await jouer("J'étudie l'enchantement braise de l'épée longue")).toMatchObject({ jours: 5, faits: [expect.stringContaining("ne peut pas s'inscrire")] });
    expect([b.pratique, b.sorts]).toEqual([{ hours: {}, enchants: ["strike_fire"] }, []]);
    b.pratique = undefined;
    b.ouvert = true;
    await jouer("J'étudie l'enchantement braise de l'épée longue");
    expect([b.ecrits, b.sorts, b.pratique]).toEqual([["harm + Feu d'essai"], ["blesser-feu"], { hours: { "recipe:blesser-feu": 4 }, enchants: ["strike_fire"] }]);
    expect(await jouer("J'étudie l'enchantement braise de l'épée longue")).toMatchObject({ refus: expect.stringContaining("connaît déjà") });
  });
  it("défaire rend l'objet comme avant, sans matières", async () => {
    b.sac = { ...b.sac, items: [epee({ props: [{ key: "strike_fire", set: { tier: 2 }, known: true }] })] };
    expect(await jouer("Je défais l'enchantement braise de l'épée longue")).toMatchObject({ jours: 1, inventaire: { items: [epee()], currency: { gp: 500 } } });
    expect(b.depenses).toBe(3);
  });
  it("l'écran : seules les magies à portée, et chaque phrase se relit", async () => {
    expect(objetsAEnchanter(ctx(false))).toBeNull();
    expect(objetsAEnchanter(ctx())).toEqual([{ itemId: "e", nom: "Épée longue" }]);
    const vu = (await enchantementsPossibles({} as never, { ctx: ctx(), campaignId: "c", itemId: "e" }))!;
    expect(vu.choix.find((c) => c.key === "might" && c.set?.tier === 1)).toMatchObject({ refus: null, sue: false, dd: 19, matieresCp: 20_000 });
    expect(vu.choix.some((c) => c.key === "might" && c.set?.tier === 3)).toBe(false);
    for (const c of vu.choix) expect(enchantementDeLaPhrase(c.phrase, b.sac, {})).toEqual({ kind: "enchanter", itemId: "e", key: c.key, ...(c.set ? { set: c.set } : {}) });
  });
});
