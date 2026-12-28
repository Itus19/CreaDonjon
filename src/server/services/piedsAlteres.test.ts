import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { DEFAULT_CALENDAR } from "@/src/core/calendar/defaultCalendar";
import type { CleDAlteration } from "@/src/core/nature/clesDAlteration";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { SKILLS } from "@/src/core/rules/abilities";
import type { CharacterActionContext } from "./characterActions";

/** V4-99 — ce qu'on fait d'un pied altéré ; la base est simulée, les règles sont les vraies. */
const VIDE: InventoryBlockData = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
const base = { sac: VIDE, secrets: new Map<string, unknown>() };
const apprises: object[] = [];
const coups: { note: string; consequence: { epuisement: unknown[]; poser: { modifiers: unknown[]; remainingRounds: number; bearer: string }[]; degats: unknown[]; faits: string[] } }[] = [];
const soins: { effects: { action: string; amount: number; who: string }[] }[] = [];
const gens = { liste: [] as { nom: string; metier: string }[] };

vi.mock("@/src/server/repos/inventoryItemSecrets", () => ({
  listItemSecrets: async () => [...base.secrets].map(([item_id, secret]) => ({ item_id, secret })),
  upsertItemSecret: async (_s: unknown, p: { itemId: string; secret: unknown }) => void base.secrets.set(p.itemId, p.secret),
}));
vi.mock("@/src/server/services/sacEcriture", () => ({
  loadInventory: async () => ({ entityId: "pj", id: "inv", version: 1, data: base.sac }),
  writeInventory: async (_s: unknown, _c: unknown, data: InventoryBlockData) => {
    base.sac = data;
    return { block: { id: "inv", version: 2, data } };
  },
}));
vi.mock("@/src/server/services/comptoir", () => ({ dateDuJour: () => "12 juillet" }));
vi.mock("@/src/server/services/pagesDeLaNature", () => ({ apprendreUneEspece: async () => undefined, apprendreUneAlteration: async (_s: unknown, p: { species: string; altered: string; label: string }) => void apprises.push({ species: p.species, altered: p.altered, label: p.label }) }));
vi.mock("@/src/server/services/afflictions", () => ({
  MOTEUR_DES_AFFLICTIONS: { fiche: async () => ({ name: "Lia", hpMax: 20, speed: 9, saves: {} }), appliquer: async (_s: unknown, p: { effects: { action: string; amount: number; who: string }[] }) => void soins.push(p) },
}));
vi.mock("@/src/server/services/afflictionsEnBase", () => ({
  porteursDeLaCampagne: async () => ({ porteurs: [{ cle: "pj", nom: "Lia", entityId: "pj", participant: null, estPj: true }], combatId: null }),
  jetsDuPorteur: async () => ({ sauvegarde: () => 1, de: () => 6 }),
  jouerLaConsequence: async (_s: unknown, p: (typeof coups)[number]) => (coups.push(p), p.consequence.faits),
}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => gens.liste.map((g) => ({ id: g.nom, name: g.nom })) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async (_s: unknown, _ids: unknown, type: string) => (type === "infobox" ? gens.liste.map((g) => ({ entity_id: g.nom, data: { __v: 1, entries: [{ label: "Métier", value: g.metier }] } })) : []) }));
// La fabrication : la fiche de la potion, et une bourse vide.
vi.mock("@/src/server/services/rules", () => ({
  walkRulesetChain: async () => [{ rulesetId: "r" }],
  resolveEntryBlocksInRuleset: async () => null,
  resolveEntryBlocksInRulesetBatch: async () => new Map([["potion-of-healing", { entryType: "magic_item", blocksByType: new Map([["item_properties", { __v: 1, category: "Potions", rarity: "Common" }]]) }]]),
}));
vi.mock("@/src/server/repos/rules", () => ({ listRulesetEntries: async () => [{ entry_key: "potion-of-healing", entry_type: "magic_item", source_raw: { name: "Potion of Healing" }, translated_name: "Potion de guérison" }] }));
vi.mock("@/src/server/repos/psyche", () => ({}));
vi.mock("@/src/server/repos/campaigns", () => ({}));
vi.mock("@/src/server/services/characterActions", () => ({}));
vi.mock("@/src/server/services/currencySystem", () => ({ readCurrencySystemForEntity: async () => undefined }));
vi.mock("@/src/server/services/inventoryActions", () => ({ applyTrade: async () => ({ error: "forbidden" }) }));

import { tourDeFabrication } from "./fabrication";
import { gesteSurUnPiedSolo, unPiedNourrit } from "./piedsAlteres";

const supabase = {} as SupabaseClient<Database>;
const scene: SceneState = { ...emptyScene("bois"), time: { day: 3, hour: 10, minute: 0 } };
const pied = (id: string, label: string, wild: object, qty = 1) => ({ id, label, qty, wild: { family: "fruits", known: true, species: "vaccinium_myrtillus", edible: true, uses: ["edible"], ...wild } }) as InventoryItem;
const kit = { id: "kit", ref: { kind: "rule", key: "herbalism-kit" }, qty: 1 } as InventoryItem;
const contexte = (arcanes = 2) =>
  ({
    entityId: "pj", entityName: "Lia", worldId: "w", rulesetId: "r", inventoryData: base.sac, ruleNameByKey: {},
    sheet: { skills: Object.fromEntries(SKILLS.map((k) => [k, { mod: k === "arcana" ? arcanes : 2, sources: [], proficiency: "none" }])), toolProficiencies: ["herbalism-kit"], grantedSpells: [] },
  }) as unknown as CharacterActionContext;
const jouer = (texte: string, o: { scene?: SceneState; arcanes?: number } = {}) =>
  gesteSurUnPiedSolo(supabase, { ctx: contexte(o.arcanes), scene: o.scene ?? scene, texte, worldId: "w", campaignId: "c", userId: "u", entityId: "pj", calendrier: DEFAULT_CALENDAR });
const etrange = (altered: CleDAlteration, label: string) => {
  base.sac = { ...VIDE, items: [pied("e", "Myrtille étrange", { sign: "froide au toucher" }, 2)] };
  base.secrets = new Map([["e", { label, altered }]]);
};
const su = (altered: CleDAlteration, label: string) => {
  base.sac = { ...VIDE, items: [kit, pied("s", label, { altered }, 2)] };
};
const noms = () => base.sac.items.flatMap((i) => ("label" in i ? [[i.label, i.qty]] : []));

beforeEach(() => {
  base.sac = VIDE;
  base.secrets = new Map();
  apprises.length = coups.length = soins.length = 0;
  gens.liste = [];
});

describe("V4-99 — se servir d'un pied altéré", () => {
  it("frotter la givrelle donne la Résistance au feu une heure et prend une portion", async () => {
    su("frostbloom", "Givrelle (myrtille)");
    const faits = await jouer("Je frotte la givrelle sur mes bras");
    expect(faits).toEqual(["Lia emploie une portion : Givrelle (myrtille).", "L'effet de Givrelle (myrtille) commence pour Lia."]);
    expect(coups[0]!.consequence.poser).toMatchObject([{ bearer: "pj", modifiers: [{ target: "resist.fire" }], remainingRounds: 600 }]);
    expect(noms()).toEqual([["Givrelle (myrtille)", 1]]);
    expect(apprises).toEqual([]);
  });

  it("goûter un pied étrange joue son effet et dit ce qu'il était, au sac et sur la page", async () => {
    etrange("mother_vine", "Liane-mère (myrtille)");
    const faits = (await jouer("Je goûte la plante étrange : Myrtille étrange."))!;
    expect(soins[0]!.effects).toMatchObject([{ action: "heal", who: "pj" }]);
    expect(soins[0]!.effects[0]!.amount).toBeGreaterThanOrEqual(8);
    expect(coups[0]!.consequence.epuisement).toEqual([{ porteur: "pj", niveaux: 1 }]);
    expect(faits.at(-1)).toMatch(/Cette plante étrange est « Liane-mère \(myrtille\) »/);
    expect(noms()).toEqual([["Liane-mère (myrtille)", 1]]);
    expect(apprises).toEqual([{ species: "vaccinium_myrtillus", altered: "mother_vine", label: "Liane-mère (myrtille)" }]);
  });

  it("une plante gâtée empoisonne comme une toxique", async () => {
    etrange("spoiled", "Myrtille (pied gâté)");
    expect((await jouer("Je mange la myrtille étrange"))!.join(" ")).toMatch(/Poison \(myrtille \(pied gâté\)\)/i);
    expect(coups[0]!.consequence.degats).toMatchObject([{ type: "poison" }]);
  });

  it("ce qui se prépare ne se gaspille pas ; une autre phrase, ou un combat, n'est pas un geste", async () => {
    su("better_medicinal", "Myrtille (pied altéré)");
    expect((await jouer("J'emploie la plante : Myrtille (pied altéré)."))!.join()).toContain("se prépare");
    expect(noms()).toEqual([["Myrtille (pied altéré)", 2]]);
    expect(await jouer("Je salue l'aubergiste")).toBeNull();
    expect(await jouer("Je mange la myrtille altérée", { scene: { ...scene, activeCombatId: "x" } })).toBeNull();
  });

  it("un pied qui nourrit vaut la journée, même encore étrange", async () => {
    etrange("better_edible", "Myrtille (pied altéré)");
    const items = base.sac.items;
    expect(await unPiedNourrit(supabase, { entityId: "pj", items, texte: "Je mange la myrtille étrange" })).toBe(true);
    expect(await unPiedNourrit(supabase, { entityId: "pj", items, texte: "J'étudie la myrtille étrange" })).toBe(false);
    etrange("frostbloom", "Givrelle (myrtille)");
    expect(await unPiedNourrit(supabase, { entityId: "pj", items: base.sac.items, texte: "Je mange la myrtille étrange" })).toBe(false);
  });
});

describe("V4-103 — un lot de denrée altérée", () => {
  const lot = (cle: string, label: string, qty = 1) => ({ id: cle, label, qty, trade_good: cle }) as InventoryItem;

  it("« j'ouvre la caisse » en fait dix portions, sans en boire", async () => {
    base.sac = { ...VIDE, items: [lot("vin_frostbloom", "Caisse de vin de givre", 2)] };
    expect(await jouer("J'ouvre : Caisse de vin de givre.")).toEqual(["Lia ouvre « Caisse de vin de givre » : 10 portions de vin de givre."]);
    expect(noms()).toEqual([["Caisse de vin de givre", 1], ["Vin de givre", 10]]);
    expect(coups).toEqual([]);
  });

  it("« je bois le vin de givre » ouvre le lot s'il le faut, puis la portion joue l'effet de la givrelle", async () => {
    base.sac = { ...VIDE, items: [lot("vin_frostbloom", "Caisse de vin de givre")] };
    const faits = (await jouer("Je bois le vin de givre"))!;
    expect(faits[0]).toContain("ouvre");
    expect(coups[0]!.consequence.poser).toMatchObject([{ bearer: "pj", modifiers: [{ target: "resist.fire" }], remainingRounds: 600 }]);
    expect(noms()).toEqual([["Vin de givre", 9]]);
    await jouer("Je bois une coupe : Vin de givre.");
    expect(noms()).toEqual([["Vin de givre", 8]]);
    // « Le bois » n'est pas un geste.
    expect(await jouer("Je cherche dans le bois un abri contre le givre")).toBeNull();
  });

  it("le blé d'abondance nourrit la journée, même encore en sac", async () => {
    const items = [lot("ble_better_edible", "Sac de blé d'abondance")];
    expect(await unPiedNourrit(supabase, { entityId: "pj", items, texte: "Je mange le blé d'abondance" })).toBe(true);
    expect(await unPiedNourrit(supabase, { entityId: "pj", items, texte: "J'ouvre le sac de blé d'abondance" })).toBe(false);
  });

  it("une matière ne s'ouvre pas", async () => {
    base.sac = { ...VIDE, items: [lot("fer_iron_thorn", "Lot de fer d'épine")] };
    expect(await jouer("J'ouvre le lot de fer d'épine")).toBeNull();
    expect(noms()).toEqual([["Lot de fer d'épine", 1]]);
  });
});

describe("V4-99 — apprendre ce qu'il est", () => {
  it("étudier : un test d'Arcanes par jour ; raté, la réponse ne dit rien", async () => {
    etrange("frostbloom", "Givrelle (myrtille)");
    const rate = (await jouer("J'étudie la plante étrange", { arcanes: -20 }))!.join();
    expect(rate).toBe("Lia étudie « Myrtille étrange » sans comprendre ce que la magie y a fait.");
    expect(noms()).toEqual([["Myrtille étrange", 2]]);
    expect((await jouer("J'étudie la plante étrange", { arcanes: 20 }))!.join()).toContain("Givrelle (myrtille)");
    expect(noms()).toEqual([["Givrelle (myrtille)", 2]]);
    expect(apprises).toHaveLength(1);
  });

  it("une druidesse la nomme ; sans personne du métier, le geste passe aux plantes ordinaires", async () => {
    etrange("frostbloom", "Givrelle (myrtille)");
    expect(await jouer("Je montre mes plantes à Mira")).toBeNull();
    gens.liste = [{ nom: "Mira", metier: "Druide" }];
    const ici = { ...scene, present: [{ entityId: "Mira", zone: "near" as never }] };
    expect((await jouer("Je montre mes plantes à Mira", { scene: ici }))!.join()).toMatch(/^Mira s'arrête devant « Myrtille étrange ».*Givrelle/);
    expect(noms()).toEqual([["Givrelle (myrtille)", 2]]);
  });
});

describe("V4-99 — la matière d'un ouvrage", () => {
  const fabriquer = (texte: string) => tourDeFabrication(supabase, { ctx: contexte(), scene, texte, campaignId: "c", callerId: "u" });
  const potions = () => base.sac.items.find((i) => "ref" in i && i.ref.kind === "rule" && i.ref.key === "potion-of-healing")?.qty;

  it("la larme-de-lune nommée paie la potion, qui donne trois doses, loin de tout marchand", async () => {
    su("moon_tear", "Larme-de-lune (myrtille)");
    const r = await fabriquer("Je fabrique une potion de guérison avec la larme-de-lune");
    expect(r!.faits.join(" ")).toMatch(/Une portion de « Larme-de-lune \(myrtille\) ».*est fini \(3\)/);
    expect(potions()).toBe(3);
    expect(noms()).toEqual([["Larme-de-lune (myrtille)", 1]]);
  });

  it("sans la nommer, elle reste au sac", async () => {
    su("moon_tear", "Larme-de-lune (myrtille)");
    expect((await fabriquer("Je fabrique une potion de guérison"))!.faits.join()).toContain("aucun marchand ici");
    expect(noms()).toEqual([["Larme-de-lune (myrtille)", 2]]);
  });
});
