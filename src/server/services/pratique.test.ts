import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lecteurDeCompetences, type CatalogueDeCompetences } from "@/src/core/rules/competences";
import { defaultRuntimeState } from "@/src/core/schemas/runtimeState";
import type { RuntimeState } from "@/src/core/schemas/runtimeState";
import type { Database } from "@/src/types/database";
import type { CharacterActionContext } from "./characterActions";

/** V5-20 — le journal de pratique côté serveur : un jet crédite, le MJ accorde, un ruleset à classes ne voit rien. */
vi.mock("server-only", () => ({}));

let etat: RuntimeState;
let ecritures: { patch: unknown; note: string; actor: string }[] = [];
let admin = true;
let pas = 1;
let fiche: CharacterActionContext | null;
vi.mock("./characterActions", () => ({
  getOrInitializeRuntimeState: async () => ({ state: etat }),
  resolveCharacterActionContext: async () => fiche,
  armeDuPersonnage: (_c: unknown, id: string) => (id === "arme" ? { weapon: { properties: ["light", "skill:t-hache"] } } : { error: "item_not_found" }),
}));
vi.mock("./runtimeState", () => ({
  applyRuntimeStateChange: async (_s: unknown, p: { patch: Partial<RuntimeState>; note: string; actor: string }) => {
    ecritures.push(p);
    etat = { ...etat, ...p.patch };
  },
}));
vi.mock("./permissions", () => ({ isWorldAdmin: async () => admin }));
vi.mock("./sessions", () => ({ getOrOpenSessionForCampaign: async () => "seance" }));
vi.mock("./vieillir", () => ({
  facteurDuTemps: async () => pas,
  anneesAccordees: async (_s: unknown, _c: unknown, e: RuntimeState, ans: number) => (ans > 100 ? null : { patch: { practice: { ...e.practice, aged: { age: 40 + ans, day: 0 } } }, dit: "Le corps en garde la marque." }),
}));
vi.mock("./worlds", () => ({ getCalendar: async () => ({ currentDate: { year: 12, month: 3, day: 4 } }) }));
vi.mock("@/src/server/repos/entities", () => ({ getEntityById: async () => ({ id: "pj", world_id: "monde" }) }));

const { accorderDesHeures, apprendreDuTour, jetDuTour } = await import("./pratique");
const supabase = {} as SupabaseClient<Database>;
const JEU: CatalogueDeCompetences = [
  { key: "t-vif", name: "Vif d'essai", family: "fond", core: "reflexes" },
  { key: "t-hache", name: "Haches", family: "armes", weapons: ["handaxe"], trains: "reflexes" },
  { key: "t-ombre", name: "Ombre", family: "corps", checks: ["stealth"] },
  { key: "t-poing", name: "Poings", family: "mains", roles: ["unarmed"] },
];
const sansClasses = (plus: Partial<CharacterActionContext> = {}) =>
  ({ entityId: "pj", campaignId: "c", worldId: "monde", jourDeJeu: 3, competences: { catalogue: JEU, lecteur: lecteurDeCompetences(JEU, {}), dons: [] }, ...plus }) as CharacterActionContext;
const attaque = (total: number, ac: number, action_id = "arme") => ({ intent: { kind: "weapon_attack", action_id }, attack: { total }, ac });

beforeEach(() => {
  etat = defaultRuntimeState();
  ecritures = [];
  admin = true;
  pas = 1;
  fiche = sansClasses();
});

describe("un jet du solo apprend", () => {
  it("une attaque crédite la compétence de l'arme et un quart à son fond, dans la journée de la scène", async () => {
    await apprendreDuTour(supabase, sansClasses(), attaque(20, 12));
    expect(etat.practice).toEqual({ hours: { "t-hache": 1, "t-vif": 0.25 }, day: { key: "scene:3", hours: 1 }, last: [{ key: "t-hache", hours: 1, from: "stake", day: "scene:3" }] });
  });
  it("à deux points de la CA, le coup apprend double ; la neuvième heure du jour n'apprend plus rien", async () => {
    await apprendreDuTour(supabase, sansClasses(), attaque(13, 12));
    expect(etat.practice?.hours["t-hache"]).toBe(2);
    for (let i = 0; i < 9; i++) await apprendreDuTour(supabase, sansClasses(), attaque(20, 12));
    expect(etat.practice?.hours["t-hache"]).toBe(9);
    expect(ecritures).toHaveLength(8);
    await apprendreDuTour(supabase, sansClasses({ jourDeJeu: 4 }), attaque(20, 12));
    expect(etat.practice?.hours["t-hache"]).toBe(10);
  });
  it("chaque jet trouve sa compétence : test, sauvegarde, initiative, mains nues", () => {
    const lu = (detail: Record<string, unknown>) => jetDuTour(sansClasses(), detail)?.key;
    const check = { total: 12, dc: 10 };
    expect(lu({ intent: { kind: "skill_check", action_id: "stealth" }, check })).toBe("t-ombre");
    expect(lu({ intent: { kind: "saving_throw", action_id: "dex" }, check })).toBe("t-vif");
    expect(lu({ intent: { kind: "initiative", action_id: null }, check: { total: 9, dc: null } })).toBe("t-vif");
    expect(lu(attaque(9, 9, "unarmed"))).toBe("t-poing");
    expect(lu({ intent: { kind: "free", action_id: null } })).toBeUndefined();
  });
  it("avec un ruleset à classes, rien n'est écrit", async () => {
    const avec = sansClasses();
    delete avec.competences;
    await apprendreDuTour(supabase, avec, attaque(13, 12));
    expect(ecritures).toEqual([]);
  });
  it("une tare de naissance pèse sur ce qu'un jet apprend", async () => {
    const lente = sansClasses();
    lente.competences!.dons = [{ don: { key: "t-lent", name: "Lent", kind: "flaw", cost: 3, learning: [{ factor: 0.5 }] } }];
    await apprendreDuTour(supabase, lente, attaque(20, 12));
    expect(etat.practice?.hours["t-hache"]).toBe(0.5);
  });
  it("l'âge pèse sur ce qu'un jet apprend (V5-28)", async () => {
    pas = 0.5;
    await apprendreDuTour(supabase, sansClasses(), attaque(20, 12));
    expect(etat.practice?.hours["t-hache"]).toBe(0.5);
  });
  it("à la table, la journée est celle du calendrier du monde", async () => {
    const table = sansClasses();
    delete table.jourDeJeu;
    await apprendreDuTour(supabase, table, attaque(20, 12));
    expect(etat.practice?.day?.key).toBe("monde:12-3-4");
  });
});

describe("le MJ accorde", () => {
  const demande = (octrois: Parameters<typeof accorderDesHeures>[1]["octrois"]) => accorderDesHeures(supabase, { entityId: "pj", campaignId: "c", callerId: "mj", locale: "fr", octrois });
  it("des heures et un niveau, hors du plafond du jour, et le journal le dit", async () => {
    expect(await demande([{ key: "t-ombre", hours: 480 }, { key: "t-hache", level: 7 }])).toEqual({
      ok: true,
      competences: [{ key: "t-ombre", hours: 480, level: 7 }, { key: "t-hache", hours: 480, level: 7 }],
    });
    expect(ecritures).toEqual([expect.objectContaining({ actor: "gm", note: "Pratique accordée par le MJ : Ombre +480 h, Haches niveau 7" })]);
  });
  it("des années, après les heures ; une fiche sans âge est refusée (V5-28)", async () => {
    const annees = (n: number) => accorderDesHeures(supabase, { entityId: "pj", campaignId: "c", callerId: "mj", locale: "fr", octrois: [{ key: "t-ombre", hours: 480 }], annees: n });
    expect(await annees(200)).toEqual({ ok: false, reason: "age_inconnu" });
    expect(ecritures).toEqual([]);
    expect(await annees(10)).toMatchObject({ ok: true, annees: "Le corps en garde la marque.", competences: [{ level: 7 }] });
    expect(etat.practice).toMatchObject({ hours: { "t-ombre": 480 }, aged: { age: 50 } });
    expect(ecritures[0]!.note).toBe("Pratique accordée par le MJ : Ombre +480 h · Années passées : 10. Le corps en garde la marque.");
  });
  it("refuse qui ne mène pas le monde, une compétence inconnue, un ruleset à classes : rien n'est écrit", async () => {
    expect(await demande([{ key: "t-autre", hours: 1 }])).toEqual({ ok: false, reason: "competence_inconnue" });
    admin = false;
    expect(await demande([{ key: "t-ombre", hours: 1 }])).toEqual({ ok: false, reason: "forbidden" });
    admin = true;
    fiche = { ...sansClasses(), competences: undefined } as unknown as CharacterActionContext;
    expect(await demande([{ key: "t-ombre", hours: 1 }])).toEqual({ ok: false, reason: "avec_classes" });
    expect(ecritures).toEqual([]);
  });
});
