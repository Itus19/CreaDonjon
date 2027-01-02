import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { JEU_D_ESSAI } from "@/src/core/rules/naissanceEssai";
import { niveauDe } from "@/src/core/rules/pratique";
import type { StatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import type { BlockRow } from "@/src/server/repos/blocks";

/** V5-47 — le câblage des vies de PNJ ; les tirages sont couverts par `pnjSansClasse.test.ts`. */
let classes = false;
let blocs: BlockRow[] = [];
const ecrits: { id: string; data: StatblockBlockData }[] = [];
vi.mock("./profilDuRuleset", () => ({ departDuMonde: async () => null }));
vi.mock("@/src/server/repos/worlds", () => ({ getWorldDefaultRulesetId: async () => "r" }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => ({ months: [], currentDate: null }) }));
vi.mock("@/src/core/calendar/sortKey", () => ({ yearLength: () => 365 }));
vi.mock("@/src/server/services/competencesDuRuleset", () => ({
  jeuDeNaissance: async () => (classes ? null : { ...JEU_D_ESSAI, competences: JEU_D_ESSAI.competences.map((c) => (c.key === "t-fer" ? { ...c, trades: ["forger"] } : c.key === "t-feu" ? { ...c, trades: ["mage"], roles: ["channeling" as const] } : c)), donsDesEspeces: { elf: ["d-main"] } }),
}));
vi.mock("@/src/server/repos/blocks", () => ({
  getCulturesForWorld: async () => [{ id: "c1", name: "Sylves", species: { key: "elf", name: "Elfe", lifespan: 750, adult: 100 } }],
  listBlocksByTypeForEntities: async () => blocs,
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[]) => blocs.filter((b) => ids.includes(b.entity_id)),
}));
let liens: { source_entity_id: string; target_entity_id: string; relation_type: string }[] = [];
vi.mock("@/src/server/repos/relations", () => ({ listFamilyRelationsForWorld: async () => liens }));
vi.mock("@/src/server/services/blocks", () => ({ updateBlockContent: async (_s: unknown, p: { id: string; data: StatblockBlockData }) => (ecrits.push(p), { ok: true }) }));

const { accorderAUnPnj, avecSaVie, donnerSaVie, heuresDuPnj, oublierLesJeuxDuMonde, vivreLeursAnnees } = await import("./viesDesPnj");
const supabase = {} as SupabaseClient<Database>;
const FICHE: StatblockBlockData = {
  __v: 1, size: "Moyenne", creature_type: "Humanoïde", ac: { value: 10 }, hp: { value: 4, hit_dice: "1d8" }, speed: "9 m",
  abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, traits: [], actions: [], reactions: [], legendary_actions: [], based_on: { source: "srd-2024", key: "commoner" },
};
const bloc = (data: StatblockBlockData): BlockRow => ({ id: "b", entity_id: "p", block_type: "statblock", version: 1, display: {}, data, visibility_level: "gm", visibility_scope_id: null }) as unknown as BlockRow;
const QUI = { worldId: "w", callerId: "u", seed: 5, vecu: { metier: "forgeronne", age: 40 } };
const naitre = () => avecSaVie(supabase, QUI, FICHE);

beforeEach(() => {
  classes = false;
  blocs = [];
  liens = [];
  ecrits.length = 0;
  oublierLesJeuxDuMonde();
});

describe("la vie des PNJ d'un monde sans classes", () => {
  it("dans un monde à classes, la fiche reste ce qu'elle était", async () => {
    classes = true;
    expect(await naitre()).toBe(FICHE);
    expect(await donnerSaVie(supabase, QUI, bloc(FICHE))).toBe(false);
  });
  it("elle naît de son métier, et de l'espèce de son peuple", async () => {
    expect(niveauDe((await naitre()).life!.practice.hours["t-fer"]!)).toBeGreaterThan(9);
    const elfe = await avecSaVie(supabase, { ...QUI, vecu: { peuple: "c1" } }, FICHE);
    expect(elfe.life).toMatchObject({ lifespan: 750, adult: 100 });
    expect(elfe.life!.age).toBeGreaterThanOrEqual(100);
    expect(elfe.traits).toContainEqual({ name: "Mains", text: "Un don de naissance." });
  });
  it("V5-38 : qui vit de la magie sait des sorts de sa ville ; une forgeronne, aucun", async () => {
    const sorts = [["lueur", "Lueur", 1], ["brume", "Brume", 2]] as const;
    const recettes = async (metier: string) => Object.keys((await avecSaVie(supabase, { ...QUI, vecu: { metier, age: 40, sorts: sorts.map((s) => [...s]) } }, FICHE)).life!.practice.hours).filter((k) => k.startsWith("recipe:"));
    expect(await recettes("forgeronne")).toEqual([]);
    expect((await recettes("mage")).length).toBeGreaterThan(0);
  });
  it("une fiche d'avant reçoit sa vie ; une fiche écrite à la main, jamais", async () => {
    expect(await donnerSaVie(supabase, QUI, bloc(FICHE))).toBe(true);
    expect(ecrits[0]!.data.life).toBeDefined();
    expect(await donnerSaVie(supabase, QUI, bloc({ ...FICHE, based_on: undefined }))).toBe(false);
  });
  it("V5-25 : un don de lignée de ses parents lui vient une fois sur deux, à graine fixe", async () => {
    const mere = (await naitre()).life!;
    blocs = [{ ...bloc({ ...FICHE, life: { ...mere, gifts: [{ key: "d-sang", of: "t-feu" }] } }), entity_id: "mere" }];
    liens = [{ source_entity_id: "mere", target_entity_id: "fille", relation_type: "parent_of" }];
    const herite = async (seed: number, entityId = "fille") => (await avecSaVie(supabase, { ...QUI, seed, entityId }, FICHE)).life!.gifts.some((d) => d.key === "d-sang");
    const tirages = await Promise.all(Array.from({ length: 60 }, (_, i) => herite(i)));
    expect(tirages.filter(Boolean).length).toBeGreaterThan(18);
    expect(tirages.filter(Boolean).length).toBeLessThan(42);
    expect(await Promise.all(Array.from({ length: 60 }, (_, i) => herite(i)))).toEqual(tirages);
    expect(await herite(tirages.indexOf(true), "personne-d-autre")).toBe(false);
  });
  it("les années passent une fois, et les nombres écrits par le MJ restent les siens", async () => {
    const fiche = await naitre();
    const vivre = (data: StatblockBlockData, jour: number, depuis?: number) => vivreLeursAnnees(supabase, { worldId: "w", callerId: "u", graine: 1, jour, ...(depuis === undefined ? {} : { depuis }), fiches: [bloc(data)] });
    await vivre(fiche, 12);
    expect(ecrits.pop()!.data.life!.practice.aged).toEqual({ age: 40, day: 12 });
    const vecus = await vivre(fiche, 12 + 365 * 8, 12);
    expect(vecus.get("p")).toEqual({ age: 40, mort: null });
    const apres = ecrits.pop()!.data;
    expect(apres.life!.practice.aged).toMatchObject({ age: 48 });
    expect(apres.life!.practice.hours["t-fer"]!).toBeGreaterThan(fiche.life!.practice.hours["t-fer"]!);
    expect((await vivre(apres, 12 + 365 * 8 + 100)).size).toBe(0);
    await vivre({ ...fiche, hp: { value: 99 } }, 12 + 365 * 8, 12);
    expect(ecrits.pop()!.data).toMatchObject({ hp: { value: 99 }, life: { practice: { aged: { age: 48 } } } });
  });
  it("elle enseigne ce que disent ses heures, et le MJ lui en accorde", async () => {
    blocs = [bloc(await naitre())];
    expect(niveauDe((await heuresDuPnj(supabase, "p"))["t-fer"]!)).toBeGreaterThan(9);
    const r = await accorderAUnPnj(supabase, { worldId: "w", entityId: "p", callerId: "u", graine: 1, octrois: [{ key: "t-saut", level: 7 }], annees: 3 });
    expect(r).toMatchObject({ ok: true, competences: [{ key: "t-saut" }] });
    expect(ecrits[0]!.data).toMatchObject({ life: { practice: { aged: { age: 43, day: 0 } } } });
    expect(ecrits[0]!.data.skills!["Saut"]).toBeGreaterThan(5);
    expect(await accorderAUnPnj(supabase, { worldId: "w", entityId: "p", callerId: "u", graine: 1, octrois: [{ key: "inconnue", level: 1 }] })).toEqual({ ok: false, reason: "competence_inconnue" });
    blocs = [bloc(FICHE)];
    expect(await accorderAUnPnj(supabase, { worldId: "w", entityId: "p", callerId: "u", graine: 1, octrois: [] })).toBeNull();
  });
});
