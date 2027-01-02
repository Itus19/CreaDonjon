import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lecteurDeCompetences } from "@/src/core/rules/competences";
import { zComposition } from "@/src/core/rules/composer";
import type { LieuDeMagie } from "@/src/core/rules/lieuxDeMagie";
import { MAGIE_D_ESSAI } from "@/src/core/rules/magieEssai";
import { heuresPour } from "@/src/core/rules/pratique";
import { cleDeRecette, prixDuSort } from "@/src/core/rules/recettes";
import { zEffectsBlockData, zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/spellBlocks";
import { defaultRuntimeState, type RuntimeState } from "@/src/core/schemas/runtimeState";
import type { Database } from "@/src/types/database";
import type { CharacterActionContext } from "./characterActions";
import type { ImportRulesetEntryInput } from "./rules";

/** V5-32 — découvrir un sort et le payer, la base simulée : ce que le jet donne, ce que l'échec coûte. */
vi.mock("server-only", () => ({}));
let etat: RuntimeState;
let ctx: CharacterActionContext;
let des: number[];
let depenses: [string, number][];
let ouvert: boolean;
let combat: boolean;
let ecrites: ImportRulesetEntryInput[];
let connus: unknown[];
let coups: { degats: { montant: number }[]; poser: { conditions: readonly string[] }[] }[];
vi.mock("./rng", () => ({ serverRng: { nextInt: (max: number) => Math.min(max, des.shift() ?? 1) - 1 } }));
vi.mock("./characterActions", () => ({ resolveCharacterActionContext: async () => ctx, getOrInitializeRuntimeState: async () => ({ state: etat }), recordRoll: async () => undefined }));
vi.mock("./runtimeState", () => ({
  getEntityRuntimeState: async () => etat,
  applyRuntimeStateChange: async (_s: unknown, p: { entityId: string; patch: Partial<RuntimeState> }) => void (p.patch.resources && depenses.push([p.entityId, p.patch.resources.points!]), etat = { ...etat, ...p.patch, resources: { ...etat.resources, ...p.patch.resources } }),
}));
let lieu: LieuDeMagie | null;
vi.mock("./lieuxDeMagie", () => ({ surPlace: async (_s: unknown, c: CharacterActionContext) => (!c.competences?.magie ? c : { ...c, competences: { ...c.competences!, magie: { ...c.competences!.magie!, lieu } } }) }));
vi.mock("./pratique", () => ({ apprendre: async () => true }));
vi.mock("./afflictions", () => ({ MOTEUR_DES_AFFLICTIONS: { appliquer: async () => undefined } }));
vi.mock("./afflictionsEnBase", () => ({ porteursDeLaCampagne: async () => ({ porteurs: [], combatId: null }), jouerLaConsequence: async (_s: unknown, p: { consequence: (typeof coups)[number] }) => void coups.push(p.consequence) }));
vi.mock("./blocks", () => ({ createBlockWithData: async (_s: unknown, p: { data: unknown }) => (connus.push(p.data), { ok: true }), updateBlockContent: async () => ({ ok: true }) }));
let blocs: Map<string, unknown>;
let silence: boolean;
vi.mock("./referenceChips", () => ({ resolveRuleNames: async () => new Map([["boule", "Boule d'Ael"]]) }));
vi.mock("./silenceAuLancer", () => ({ lanceurSousSilence: async () => silence }));
vi.mock("./rules", () => ({ resolveEntryBlocksInRuleset: async () => ({ blocksByType: blocs }), importRulesetEntries: async (_s: unknown, p: { entries: ImportRulesetEntryInput[] }) => (ecrites.push(...p.entries), { imported: p.entries.map((e) => ({ entryKey: "boule-d-ael", name: e.name })), errors: [], rulesetId: "rs" }) }));
vi.mock("@/src/server/repos/rules", () => ({ rulesetOuvertA: async () => ouvert }));
vi.mock("@/src/server/repos/combats", () => ({ listCombatsForCampaign: async () => (combat ? [{ status: "running" }] : []) }));

const { decouvrirUnSort } = await import("./recettes");
const { payerALaTable, payerEnPoints } = await import("./magieDuMonde");
const { MOTEUR_DES_AFFLICTIONS } = await import("./afflictions");
const supabase = {} as SupabaseClient<Database>;
const NUM = { op: "num", value: 1 } as const;
const JEU = [...MAGIE_D_ESSAI.map((c) => (c.key === "c-puits" ? { ...c, resources: [{ key: "points", label: { fr: "Points" }, max: NUM, recharge: "long_rest" as const }] } : c)), { key: "c-arcanes", name: "Arcanes d'essai", family: "savoirs", checks: ["arcana" as const] }, { key: "c-volonte", name: "Volonté", family: "fond", core: "will" as const }];
const fiche = (niveaux: Record<string, number>): CharacterActionContext => {
  const lecteur = lecteurDeCompetences(JEU, Object.fromEntries(Object.entries(niveaux).map(([k, n]) => [k, heuresPour(n)])));
  return { entityId: "pj", campaignId: "camp", entityName: "Ael", rulesetId: "rs", spellcastingBlockRow: null, sheet: { resources: [{ key: "points", max: 12 }], hitPoints: { max: 20 }, speed: { value: 30 } }, competences: { catalogue: JEU, lecteur, dons: [], magie: { recettes: {} } } } as unknown as CharacterActionContext;
};
const BOULE = zComposition.parse({ intention: "i-harm", elements: ["e-feu"], pouvoir: "damage", tranches: 4, zone: { forme: "sphere", taille: 6 } });
const CASTING = { level: 3, school: "Evocation", casting_time: { amount: 1, unit: "action" }, range: { kind: "distance", value: 36, unit: "m" }, components: ["V", "S"], duration: { unit: "instantaneous" }, concentration: false, ritual: false, classes: [], recipe: { cost: 5, skills: ["i-harm", "e-feu"] } };
const chercher = (composition = BOULE) => decouvrirUnSort(supabase, { entityId: "pj", campaignId: "camp", callerId: "u", locale: "fr", composition, nom: "Boule d'Ael" });

beforeEach(() => {
  etat = defaultRuntimeState();
  ctx = fiche({ "c-puits": 5, "i-harm": 5, "e-feu": 5, "c-arcanes": 5 });
  des = [];
  ouvert = true;
  combat = false;
  lieu = null;
  depenses = [];
  ecrites = [];
  connus = [];
  coups = [];
  silence = false;
  blocs = new Map([["spell_casting", CASTING]]);
});

describe("découvrir un sort", () => {
  it("réussi, il devient une fiche de sort à son nom, qu'elle lance ensuite sans jet", async () => {
    des = [10];
    const r = await chercher();
    expect(r).toMatchObject({ ok: true, trouve: true, cout: 5, minutes: 300, sort: { key: "boule-d-ael", nom: "Boule d'Ael" } });
    expect(etat.resources.points).toBe(5);
    expect(coups).toEqual([]);
    // La fiche écrite suit les schémas ordinaires, et dit qui l'a trouvée.
    const bloc = (t: string) => ecrites[0]!.blocks.find((b) => b.block_type === t)?.data;
    const casting = zSpellCastingBlockData.parse(bloc("spell_casting"));
    expect(casting).toMatchObject({ level: 3, recipe: { cost: 5, skills: ["i-harm", "e-feu"], found_by: "Ael" } });
    expect(zEffectsBlockData.safeParse(bloc("effects")).success).toBe(true);
    expect(connus).toMatchObject([{ known: [{ ref: { kind: "rule", key: "boule-d-ael" }, origin: "recipe" }] }]);
    expect(etat.practice?.hours[cleDeRecette("boule-d-ael")]).toBe(20);
    // Relancé : des points, aucun dé.
    const prix = prixDuSort(JEU, ctx.competences!.lecteur, { cle: "boule-d-ael", casting }, 20);
    expect(prix.effort.geste).toBe("libre");
    des = [];
    expect(await payerEnPoints(supabase, { ctx, campaignId: "camp", callerId: "u", nom: "Boule d'Ael", moteur: MOTEUR_DES_AFFLICTIONS, prix })).toMatchObject({ part: true });
    expect(etat.resources.points).toBe(10);
  });

  it("raté, les points sont perdus et la magie se retourne", async () => {
    // Le d20 d'Arcanes (9 + 5 contre 15), la table (deuxième ligne), un d6 de dégâts.
    des = [9, 2, 4];
    const r = await chercher();
    expect(r).toMatchObject({ ok: true, trouve: false });
    expect(etat.resources.points).toBe(5);
    expect(coups).toMatchObject([{ degats: [{ montant: 4 }] }]);
    expect([ecrites, connus]).toEqual([[], []]);
    if (r.ok) expect(r.faits.join(" ")).toContain("Contrecoup : choc, 4 dégâts.");
  });

  it("au-dessus de son plafond, elle force d'abord : la Volonté qui cède ne laisse pas même chercher", async () => {
    ctx = fiche({ "c-puits": 5, "i-harm": 5, "e-feu": 3, "c-arcanes": 5 });
    des = [14, 2, 1, 1];
    expect(await chercher()).toMatchObject({ ok: true, trouve: false });
    // Deux points au-dessus : deux d6.
    expect(coups).toMatchObject([{ degats: [{ montant: 2 }] }]);
    des = [15, 10];
    expect(await chercher()).toMatchObject({ ok: true, trouve: true });
  });

  it("sur une source naturelle, ce qu'elle aurait dû forcer part sans effort (V5-36)", async () => {
    ctx = fiche({ "c-puits": 5, "i-harm": 3, "e-feu": 3, "c-arcanes": 5 });
    lieu = { source: true, terre: null };
    des = [10];
    expect(await chercher()).toMatchObject({ ok: true, trouve: true });
  });
  it("un mélange essayé reste connu, même raté", async () => {
    ctx = fiche({ "c-puits": 5, "i-harm": 5, "e-feu": 5, "e-eau": 5 });
    des = [1];
    await chercher(zComposition.parse({ intention: "i-harm", elements: ["e-eau", "e-feu"], pouvoir: "damage", tranches: 1 }));
    expect(etat.practice?.mixes).toEqual(["vapeur"]);
  });

  it("ce qui ne se peut pas ne coûte rien", async () => {
    const refus = async () => {
      const r = await chercher();
      return r.ok ? null : r.refus.raison;
    };
    combat = true;
    expect(await refus()).toBe("en_combat");
    combat = false;
    ouvert = false;
    expect(await refus()).toBe("regles_fermees");
    ouvert = true;
    etat = { ...etat, resources: { points: 8 } };
    expect(await refus()).toBe("sans_points");
    etat = defaultRuntimeState();
    ctx = fiche({ "c-puits": 5 });
    const trop = zComposition.parse({ ...BOULE, tranches: 9 });
    expect(await chercher(trop)).toMatchObject({ ok: false, refus: { raison: "trop_haut" } });
    ctx = { ...ctx, competences: { ...ctx.competences!, magie: undefined } } as unknown as CharacterActionContext;
    expect(await refus()).toBe("magie_des_regles");
    expect(etat.resources).toEqual({});
    expect(coups).toEqual([]);
  });
});

describe("payer un sort connu", () => {
  const prixA = (niveau: number, heures = 0) => {
    ctx = fiche({ "c-puits": 5, "i-harm": 9, "e-feu": niveau });
    return prixDuSort(JEU, ctx.competences!.lecteur, { cle: "boule", casting: { level: 3, school: "Evocation", recipe: { cost: 5, skills: ["i-harm", "e-feu"] } } }, heures);
  };
  const payer = (prix: ReturnType<typeof prixA>) => payerEnPoints(supabase, { ctx, campaignId: "camp", callerId: "u", nom: "Boule", moteur: MOTEUR_DES_AFFLICTIONS, prix });
  it("forcé et tenu, il part ; brisé, il coûte et se retourne", async () => {
    des = [15];
    expect(await payer(prixA(3))).toMatchObject({ part: true });
    des = [14, 1];
    expect(await payer(prixA(3))).toMatchObject({ part: false });
    expect(etat.resources.points).toBe(10);
  });
  it("sans assez de points, rien ne part et rien ne se dépense", async () => {
    etat = { ...etat, resources: { points: 8 } };
    expect(await payer(prixA(5))).toEqual({ refus: "no_magic_points" });
    expect(etat.resources.points).toBe(8);
    // Maîtrisé, le même sort coûte deux points de moins.
    expect(await payer(prixA(5, 180))).toMatchObject({ part: true });
    expect(etat.resources.points).toBe(11);
  });
  it("en rituel, les points se partagent et chacun paie sa part", async () => {
    const prix = prixA(5);
    const aide = { entityId: "mira", nom: "Mira", key: "points", reste: 2, depenses: 1 };
    etat = { ...etat, resources: { points: 9 } };
    const r = await payerEnPoints(supabase, { ctx, campaignId: "camp", callerId: "u", nom: "Boule", moteur: MOTEUR_DES_AFFLICTIONS, prix, rituel: { heures: 1, aides: [aide] } });
    expect(r).toMatchObject({ part: true });
    expect("faits" in r && r.faits[0]).toContain("avec Mira (2 points de magie)");
    expect(depenses).toEqual([["pj", 12], ["mira", 3]]);
  });
  it("au-delà des points de tout le monde, personne ne paie", async () => {
    etat = { ...etat, resources: { points: 10 } };
    const r = await payerEnPoints(supabase, { ctx, campaignId: "camp", callerId: "u", nom: "Boule", moteur: MOTEUR_DES_AFFLICTIONS, prix: prixA(5), rituel: { heures: 1, aides: [{ entityId: "mira", nom: "Mira", key: "points", reste: 2, depenses: 1 }] } });
    expect(r).toEqual({ refus: "no_magic_points" });
    expect(depenses).toEqual([]);
  });
});

describe("V5-42 — payer un sort à la table", () => {
  const payer = (campaignId: string | null = "camp") => payerALaTable(supabase, { ctx, campaignId, callerId: "u", cle: "boule", locale: "fr", moteur: MOTEUR_DES_AFFLICTIONS });
  const table = (niveaux: Record<string, number>, sheet: object = {}) => {
    const c = fiche(niveaux);
    ctx = { ...c, spellcastingData: { known: [{ ref: { kind: "rule", key: "boule" } }], prepared: [] }, sheet: { ...c.sheet, grantedSpells: [], ...sheet } } as unknown as CharacterActionContext;
  };

  it("prend les points, et rend les nombres et le niveau du sort, quel que soit l'emplacement demandé", async () => {
    table({ "c-puits": 5, "i-harm": 5, "e-feu": 5 });
    const r = await payer();
    expect(r).toMatchObject({ part: true, niveau: 3 });
    expect(r && "saveDc" in r && r.saveDc).toBeGreaterThan(8);
    expect(depenses).toEqual([["pj", 5]]);
  });

  it("ne prend rien quand le sort ne partirait pas", async () => {
    table({ "c-puits": 5, "i-harm": 5, "e-feu": 5 }, { armureSansFormation: true });
    expect(await payer()).toEqual({ refus: "armor_untrained" });
    table({ "c-puits": 5, "i-harm": 5, "e-feu": 5 });
    expect(await payer(null)).toEqual({ refus: "no_campaign" });
    silence = true;
    expect(await payer()).toEqual({ refus: "mouth_not_free" });
    silence = false;
    ctx = { ...ctx, spellcastingData: { known: [], prepared: [] } } as unknown as CharacterActionContext;
    expect(await payer()).toEqual({ refus: "spell_not_known" });
    expect(depenses).toEqual([]);
  });

  it("laisse passer un sort accordé par une aptitude, et la magie des règles", async () => {
    table({ "c-puits": 5 }, { grantedSpells: [{ key: "boule" }] });
    expect(await payer()).toBeNull();
    table({ "c-puits": 5 });
    ctx = { ...ctx, competences: { ...ctx.competences!, magie: undefined } } as unknown as CharacterActionContext;
    expect(await payer()).toBeNull();
  });

  it("forcé et brisé, le sort ne part pas et se retourne", async () => {
    table({ "c-puits": 5, "i-harm": 9, "e-feu": 3 });
    des = [14, 1];
    expect(await payer()).toMatchObject({ part: false });
    expect(coups).toHaveLength(1);
  });
});
