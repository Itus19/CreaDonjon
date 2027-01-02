import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lecteurDeCompetences, type CatalogueDeCompetences } from "@/src/core/rules/competences";
import { heuresPour } from "@/src/core/rules/pratique";
import { defaultRuntimeState, type RuntimeState } from "@/src/core/schemas/runtimeState";
import type { Database } from "@/src/types/database";
import type { CharacterActionContext } from "./characterActions";

/** V5-28 — les années d'une entité sans classe, au fil des jours du solo et par le MJ à la table. */
vi.mock("server-only", () => ({}));
let etat: RuntimeState;
let ecritures: { patch: Partial<RuntimeState>; note: string }[] = [];
let vie = 80 / 90;
let lecturesDesVies = 0;
vi.mock("./characterActions", () => ({ getOrInitializeRuntimeState: async () => ({ state: etat }) }));
vi.mock("./runtimeState", () => ({
  applyRuntimeStateChange: async (_s: unknown, p: { patch: Partial<RuntimeState>; note: string }) => {
    ecritures.push(p);
    etat = { ...etat, ...p.patch } as RuntimeState;
  },
}));
vi.mock("./worlds", () => ({ getCalendar: async () => ({ months: [], currentDate: null }) }));
vi.mock("./tableSettings", () => ({ readGameSeed: async () => 5 }));
vi.mock("./longevites", () => ({ viesDesEspeces: async () => (lecturesDesVies++, new Map([["humaine", vie]])) }));
vi.mock("./memoireDesRegles", async (vrai) => {
  const cache = new Map<string, unknown>();
  void vrai;
  return { retenir: (_m: unknown, _base: unknown, cle: string, lire: () => unknown) => (cache.has(cle) ? cache.get(cle) : (cache.set(cle, lire()), cache.get(cle))) };
});

const { anneesAccordees, facteurDuTemps, vieillirAuFilDesJours } = await import("./vieillir");
const supabase = {} as SupabaseClient<Database>;
const JEU: CatalogueDeCompetences = [
  { key: "t-vigueur", name: "Vigueur", family: "fond", core: "vigor" },
  { key: "t-lame", name: "Lames", family: "armes", weapons: ["longsword"], book_max: 3 },
  { key: "t-passe", name: "Passé", family: "savoirs" },
];
const qui = (age: number | null, worldId = "m") =>
  ({ entityId: "pj", campaignId: "c", worldId, speciesKey: "humaine", characterData: { age }, sheet: { hitPoints: { max: 40 } }, competences: { catalogue: JEU, lecteur: lecteurDeCompetences(JEU, {}), dons: [] } }) as unknown as CharacterActionContext;

beforeEach(() => {
  etat = { ...defaultRuntimeState(), hp: { current: 40, temp: 0 }, practice: { hours: { "t-vigueur": heuresPour(5), "t-lame": heuresPour(5), "t-passe": heuresPour(5) } } };
  ecritures = [];
  vie = 80 / 90;
  lecturesDesVies = 0;
});

describe("les années au fil des jours", () => {
  it("note l'âge au premier jour, n'écrit rien les jours ordinaires, puis règle les années d'un coup", async () => {
    expect(await vieillirAuFilDesJours(supabase, qui(60), 2)).toEqual([]);
    expect(etat.practice?.aged).toEqual({ age: 60, day: 2 });
    await vieillirAuFilDesJours(supabase, qui(60), 3);
    expect(ecritures).toHaveLength(1);
    const dits = await vieillirAuFilDesJours(supabase, qui(60), 2 + 365 * 15);
    expect(etat.practice?.aged?.age).toBe(75);
    expect(dits[0]).toMatch(/^15 ans ont passé, et le corps en garde la marque : /);
    expect(etat.practice?.hours["t-passe"]).toBe(heuresPour(5));
  });
  it("au grand âge, la mort est écrite et dite", async () => {
    etat.practice = { hours: { "t-vigueur": heuresPour(1) }, aged: { age: 90, day: 0 } };
    const dits = await vieillirAuFilDesJours(supabase, qui(90), 365 * 20);
    expect(etat.death_saves.fail).toBe(3);
    expect(dits[0]).toContain("de vieillesse");
    // Et le temps ne la reprend pas.
    expect(await vieillirAuFilDesJours(supabase, qui(90), 365 * 40)).toEqual([]);
  });
  it("vieillesse coupée : les années se comptent sans rien prendre ; rallumée, elle ne les rattrape pas", async () => {
    etat.practice = { ...etat.practice!, aged: { age: 90, day: 0 } };
    const heures = etat.practice.hours;
    const sans = { ...qui(90), sansVieillesse: true } as CharacterActionContext;
    expect(await vieillirAuFilDesJours(supabase, sans, 365 * 200)).toEqual([]);
    expect(etat.practice).toEqual({ hours: heures, aged: { age: 290, day: 365 * 200 } });
    expect(etat.death_saves.fail).toBe(0);
    expect(await vieillirAuFilDesJours(supabase, qui(90), 365 * 200 + 1)).toEqual([]);
    expect(etat.practice?.hours).toEqual(heures);
  });
  it("rien avec un ruleset à classes", async () => {
    await vieillirAuFilDesJours(supabase, { ...qui(60), competences: undefined } as unknown as CharacterActionContext, 500);
    expect(ecritures).toEqual([]);
  });
});

describe("à la table et à l'étude", () => {
  it("le MJ fait passer des années ; sans âge sur la fiche, rien", async () => {
    const r = await anneesAccordees(supabase, qui(60), etat, 15);
    expect(r?.patch.practice.aged?.age).toBe(75);
    expect(await anneesAccordees(supabase, qui(null), etat, 5)).toBeNull();
    const sans = await anneesAccordees(supabase, qui(60), etat, 200, false);
    expect([sans?.patch.practice.hours, sans?.dit, sans?.mort]).toEqual([etat.practice!.hours, "", undefined]);
  });
  it("la vieillesse apprend le corps à moitié, et la longévité ne se relit pas à chaque heure", async () => {
    const vieille = { hours: {}, aged: { age: 65, day: 0 } };
    expect(await facteurDuTemps(supabase, qui(65, "n"), vieille, JEU[1]!)).toBe(0.5);
    expect(await facteurDuTemps(supabase, qui(65, "n"), vieille, JEU[2]!)).toBe(1);
    expect(await facteurDuTemps(supabase, { ...qui(65, "n"), sansVieillesse: true }, vieille, JEU[1]!)).toBe(1);
    await facteurDuTemps(supabase, qui(65, "n"), vieille, JEU[1]!);
    expect(lecturesDesVies).toBe(1);
  });
});
