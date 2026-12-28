import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { SKILLS } from "@/src/core/rules/abilities";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { FABRICATION_SRD } from "@/src/core/rules/fabricationSrd";
import type { CharacterActionContext } from "./characterActions";

/** V4-77 — les gestes sur les plantes du sac, et la potion faite de ses herbes ; la base est simulée, les règles sont les vraies. */
const VIDE: InventoryBlockData = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
const base = { sac: VIDE, secrets: new Map<string, unknown>() };
const apprises: { species: string; sosie?: unknown }[] = [];
const coups: { consequence: { degats: unknown[]; poser: { conditions: string[] }[] } }[] = [];
const sauvegardes: string[] = [];
const present = { fiches: [] as { id: string; name: string }[], infobox: [] as unknown[] };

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
vi.mock("@/src/server/services/pagesDeLaNature", () => ({ apprendreUneEspece: async (_s: unknown, p: { species: string; sosie?: unknown }) => void apprises.push({ species: p.species, ...(p.sosie ? { sosie: p.sosie } : {}) }) }));
vi.mock("@/src/server/services/afflictions", () => ({ MOTEUR_DES_AFFLICTIONS: {} }));
vi.mock("@/src/server/services/afflictionsEnBase", () => ({
  porteursDeLaCampagne: async () => ({ porteurs: [{ cle: "pj", nom: "Lia", entityId: "pj", participant: null, estPj: true }], combatId: null }),
  jetsDuPorteur: async () => ({ sauvegarde: (_c: string, avantage: string) => (sauvegardes.push(avantage), 1), de: () => 6 }),
  jouerLaConsequence: async (_s: unknown, p: { consequence: { faits: string[]; degats: unknown[]; poser: { conditions: string[] }[] } }) => (coups.push(p), p.consequence.faits),
}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => present.fiches }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => present.infobox }));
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

import { gesteDePlanteSolo, mangerDuSac, testDeNature } from "./plantes";
import { tourDeFabrication } from "./fabrication";

const supabase = {} as SupabaseClient<Database>;
const scene: SceneState = { ...emptyScene("bois"), time: { day: 3, hour: 10, minute: 0 } };
const herbe = (id: string, label: string, qty: number, wild: InventoryItem["wild"]): InventoryItem => ({ id, label, qty, wild }) as InventoryItem;
const kit = { id: "kit", ref: { kind: "rule", key: "herbalism-kit" }, qty: 1 } as InventoryItem;
const BELLADONE = herbe("bel", "Baies noires et luisantes", 3, { family: "fruits", known: false });
const contexte = (plus: object = {}) =>
  ({
    entityId: "pj", entityName: "Lia", worldId: "w", rulesetId: "r", inventoryData: base.sac, ruleNameByKey: {},
    sheet: { skills: Object.fromEntries(SKILLS.map((k) => [k, { mod: 2, sources: [], proficiency: "none" }])), abilities: { int: { mod: 1 } }, proficiencyBonus: 2, toolProficiencies: ["herbalism-kit"], grantedSpells: [], ...plus },
  }) as unknown as CharacterActionContext;
const jouer = (texte: string, s = scene) => gesteDePlanteSolo(supabase, { ctx: contexte(), scene: s, texte, worldId: "w", campaignId: "c", userId: "u", entityId: "pj" });
const poser = (items: InventoryItem[], secrets: [string, unknown][] = []) => {
  base.sac = { ...VIDE, items };
  base.secrets = new Map(secrets);
};
const noms = () => base.sac.items.map((i) => [(i as { label?: string }).label ?? i.id, i.qty]);

beforeEach(() => {
  apprises.length = coups.length = sauvegardes.length = 0;
  present.fiches = [];
  present.infobox = [];
});

describe("V4-77 — goûter, manger", () => {
  it("goûter une inconnue toxique : le poison des règles, avec l'Avantage d'une dose partielle, et son nom", async () => {
    poser([BELLADONE], [["bel", { label: "Belladone", species: "atropa_bella_donna" }]]);
    const faits = await jouer("Je goûte les baies noires");
    expect(sauvegardes).toEqual(["advantage"]);
    expect(coups[0]!.consequence).toMatchObject({ degats: [{ montant: 6, type: "poison" }], poser: [{ conditions: ["poisoned"] }] });
    expect(faits!.at(-1)).toBe("La plante inconnue est « Belladone ».");
    expect(noms()).toEqual([["Belladone", 2]]);
    expect(apprises).toEqual([{ species: "atropa_bella_donna" }]);
  });

  it("manger un sosie toxique : la vraie plante se révèle et quitte le tas", async () => {
    poser([herbe("car", "Carotte sauvage", 4, { family: "roots", known: true, species: "daucus_carota", edible: true })], [["car", { label: "Grande ciguë", species: "conium_maculatum", portions: 4, total: 4, place: "bois" }]]);
    const faits = await mangerDuSac(supabase, { worldId: "w", campaignId: "c", userId: "u", entityId: "pj", scene, itemId: "car", portions: 1 });
    expect(sauvegardes).toEqual(["normal"]);
    expect(faits!.join(" ")).toMatch(/Lia succombe à Poison \(grande ciguë\).*Ce n'était pas « Carotte sauvage » mais « Grande ciguë »/);
    expect(noms()).toEqual([["Grande ciguë", 3]]);
    expect(apprises).toEqual([{ species: "conium_maculatum", sosie: { species: "daucus_carota", place: "bois", toutEtaitFaux: true } }]);
  });

  it("une bonne plante nourrit sans rien dire ; une autre phrase n'est pas un geste", async () => {
    poser([herbe("myr", "Myrtille", 4, { family: "fruits", known: true, species: "vaccinium_myrtillus", edible: true })]);
    expect(await jouer("Je mange des myrtilles")).toEqual(["Lia mange une portion : Myrtille."]);
    expect(noms()).toEqual([["Myrtille", 3]]);
    expect(await jouer("Je mange une ration")).toBeNull();
  });
});

describe("V4-77 — apprendre autrement", () => {
  it("une herboriste nomme tout le sac ; sans personne du métier, rien", async () => {
    poser([BELLADONE], [["bel", { label: "Belladone", species: "atropa_bella_donna" }]]);
    expect(await jouer("Je montre mes plantes à Mira")).toEqual(["Personne ici ne s'y connaît en plantes."]);
    present.fiches = [{ id: "mira", name: "Mira" }];
    present.infobox = [{ entity_id: "mira", data: { __v: 1, entries: [{ label: "Métier", value: "Herboriste" }] } }];
    const ici = { ...scene, present: [{ entityId: "mira", zone: "near" as never }] };
    expect(await jouer("Je montre mes plantes à Mira", ici)).toEqual(["Mira reconnaît « Belladone »."]);
    expect(noms()).toEqual([["Belladone", 3]]);
  });

  it("étudier : une réponse par jour, la même toute la journée", async () => {
    poser([kit, BELLADONE], [["bel", { label: "Belladone", species: "atropa_bella_donna" }]]);
    const reponses = new Set<string>();
    for (let day = 1; day <= 40 && reponses.size < 2; day++) {
      poser([kit, BELLADONE], [["bel", { label: "Belladone", species: "atropa_bella_donna" }]]);
      const s = { ...scene, time: { ...scene.time, day } };
      const une = (await jouer("J'étudie la plante", s))!.join();
      if (une.includes("sans parvenir")) expect((await jouer("J'étudie la plante", s))!.join()).toBe(une);
      reponses.add(une);
    }
    expect([...reponses].sort()).toEqual(["Lia étudie la plante (baies noires et luisantes) sans parvenir à la nommer aujourd'hui.", "Lia étudie la plante : c'est « Belladone »."]);
  });

  it("le matériel d'herboriste suit la règle des outils", () => {
    poser([kit]);
    expect(testDeNature(contexte(), () => 10)).toEqual({ total: 13, materiel: true });
    poser([]);
    expect(testDeNature(contexte(), () => 10)).toEqual({ total: 12, materiel: false });
  });
});

describe("V4-77 — la potion de guérison", () => {
  const consoude = (qty: number) => herbe("con", "Grande consoude", qty, { family: "herbs", known: true, species: "symphytum_officinale", edible: false, uses: ["medicinal"] });
  const fabriquer = () => tourDeFabrication(supabase, { ctx: contexte(), scene, texte: "Je fabrique une potion de guérison", campaignId: "c", callerId: "u" });

  it("se fait d'herbes seules, sans marchand ni pièce, au coût et au temps des règles", async () => {
    poser([kit, consoude(300)]);
    const r = await fabriquer();
    expect(r).toMatchObject({ jours: FABRICATION_SRD.potion.jours, minutes: FABRICATION_SRD.minutesParJour });
    expect(r!.faits[0]).toMatch(/Plantes du sac prises pour Potion de guérison : elles valent 25\s?po/);
    // 25 po à 11 pc la poignée.
    expect(base.sac.items.find((i) => i.wild)!.qty).toBe(300 - Math.ceil(FABRICATION_SRD.potion.matieresCp / 11));
    expect(base.sac.items.some((i) => "ref" in i && i.ref.kind === "rule" && i.ref.key === "potion-of-healing")).toBe(true);
  });

  it("V4-100 : le reste d'une bête altérée, nommé, tient lieu des matières ; tu, il reste au sac", async () => {
    const dard = { id: "dard", label: "Dard de scorpion géant", qty: 1, remains: { kind: "organ", species: "giant-scorpion" } } as unknown as InventoryItem;
    poser([kit, dard]);
    expect((await fabriquer())!.faits[0]).toMatch(/^Pas de matières/);
    expect(base.sac.items.some((i) => i.remains)).toBe(true);
    const r = await tourDeFabrication(supabase, { ctx: contexte(), scene, texte: "Je fabrique une potion de guérison avec le dard de scorpion géant", campaignId: "c", callerId: "u" });
    expect(r!.faits.slice(0, 2).join(" ")).toMatch(/entre dans l'ouvrage.*Restes de bête employés pour Potion de guérison : ils valent 25\s?po/);
    expect(base.sac.items.some((i) => i.remains)).toBe(false);
  });

  it("trop peu d'herbes loin de tout marchand : rien n'est pris", async () => {
    poser([kit, consoude(10)]);
    expect((await fabriquer())!.faits[0]).toMatch(/les plantes du sac en valent .* sur 25\s?po, et aucun marchand ici/);
    expect(base.sac.items.find((i) => i.wild)!.qty).toBe(10);
  });
});
