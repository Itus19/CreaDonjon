import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { QuestBlockData } from "@/src/core/schemas/blocks/quest";

/** V4-24 — Câblage : ce qu'on lit selon le tour, ce qui se coche et ce qui s'offre. Les règles sont testées dans `src/core/rules/quetesDuTour.test.ts` et `soloQuests.test.ts`. */
const MIRA = "11111111-1111-4111-8111-111111111111";
const BLOC = "22222222-2222-4222-8222-222222222222";
const GARIN = "33333333-3333-4333-8333-333333333333";
const PJ = "99999999-9999-4999-8999-999999999999";

let mj = true;
let scene: SceneState | null = null;
let quetes: { bloc: { id: string; entity_name: string }; data: QuestBlockData; titre: string }[] = [];
let amitie = 0;
let evenements: unknown[] = [];
let blocs: Record<string, unknown[]> = {};
let affaires: unknown[] = [];
let prime: unknown = null;
let aide: unknown = null;
let refus: { ok: false; raison: string } | null = null;
let lectures: string[] = [];
const cochees: { ids: string[]; actor: string }[] = [];
const offres: Record<string, unknown>[] = [];
const dejouees: string[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/soloQuests", () => ({
  estLeMjDeLaPartie: async () => mj,
  lireLesQuetes: async () => quetes,
  journal: (e: unknown) => e,
  cocherDansLaQuete: async (_s: unknown, p: { objectiveIds: string[]; actor: string; quete: { data: QuestBlockData; titre: string } }) => {
    cochees.push({ ids: [...p.objectiveIds], actor: p.actor });
    return { ok: true, fait: `coché : ${p.objectiveIds.join(",")}`, reussie: p.quete.data.objectives.every((o) => o.done || p.objectiveIds.includes(o.id)) };
  },
  offrirQuete: async (_s: unknown, p: { offre: Record<string, unknown> & { quete?: { title: string; objectives: { text: string }[] } } }) => {
    offres.push(p.offre);
    return refus ?? { ok: true, blockId: BLOC, title: p.offre.quete?.title ?? "L'anneau perdu", etapes: p.offre.quete?.objectives.map((o) => o.text) ?? ["Retrouver l'anneau"] };
  },
}));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => (lectures.push("fiches"), ids.map((id) => ({ id, name: id === MIRA ? "Mira" : "Garin" }))) }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, _ids: string[], types: string[]) => blocs[types[0]!] ?? [],
  listBlocksOfTypeForWorld: async () => (lectures.push("affaires"), affaires),
}));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => ({}) }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async () => [{ source_entity_id: MIRA, axes: { friendship_hostility: amitie } }] }));
vi.mock("@/src/server/repos/runtimeState", () => ({ listRuntimeStatesForCampaign: async () => [] }));
vi.mock("@/src/server/repos/sessions", () => ({ listSessionEvents: async () => (lectures.push("journal"), evenements) }));
vi.mock("@/src/server/services/absents", () => ({ absentsDontParler: async () => [{ id: GARIN, label: "Garin" }] }));
vi.mock("@/src/server/services/inventoryActions", () => ({ readInventorySnapshot: async () => (lectures.push("sac"), { __v: 1, items: [], containers: [], currency: {} }) }));
vi.mock("@/src/server/services/intrigues", () => ({
  contrecarrerIntrigueDeQuete: async (_s: unknown, p: { questBlockId: string }) => (dejouees.push(p.questBlockId), true),
  demanderDeLAide: async () => aide,
}));
vi.mock("@/src/server/services/menaces", () => ({ demanderDeLAideContreUneMenace: async () => null, lireLaPrime: async () => prime, menacesDesBlocs: () => [] }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async (_s: unknown, p: { userId: string }) => (p.userId === "u" ? { entityId: PJ, worldId: "w" } : { refus: "interdit" }) }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s" }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 42 }));
vi.mock("@/src/server/services/turnContext", () => ({ knownAsByTarget: async () => new Map(), resolveMoveTargets: async () => [{ id: "44444444-4444-4444-8444-444444444444", name: "Le moulin" }] }));
vi.mock("@/src/server/services/visibility", () => ({ buildViewerForWorld: async () => ({}) }));

const { cocherALaMain, quetesDuTour } = await import("./quetesDuTour");
const supabase = {} as SupabaseClient<Database>;
const quete = (data: Partial<QuestBlockData>) => ({ bloc: { id: BLOC, entity_name: "L'anneau perdu" }, titre: "L'anneau perdu", data: { __v: 1 as const, state: "in_progress" as const, giver: { kind: "entity" as const, id: MIRA }, objectives: [], rewards: [], prerequisites: [], ...data } });
const jouer = (text: string, plus: Partial<Parameters<typeof quetesDuTour>[1]> = {}) =>
  quetesDuTour(supabase, { worldId: "w", campaignId: "c", sessionId: "s", eventId: "tour", playerEntityId: PJ, callerId: "u", text, detail: {}, entre: false, offrir: true, ...plus });
const don = (label: string, status = "settled") => ({ trade: { direction: "give", status, label }, intent: { target_id: `entity:${MIRA}` } });

beforeEach(() => {
  mj = true;
  scene = { ...emptyScene("place"), present: [PJ, MIRA].map((entityId) => ({ entityId, zone: "near" as const })) };
  [quetes, evenements, affaires, lectures] = [[], [], [], []];
  blocs = {};
  amitie = 0;
  prime = aide = refus = null;
  for (const l of [cochees, offres, dejouees]) l.length = 0;
});

describe("quetesDuTour — les étapes", () => {
  const rendre = { id: "o1", text: "Rapporter l'anneau à Mira", done: false, check: { kind: "item_given" as const, name: "Anneau d'argent", entity_id: MIRA } };

  it("« rapporter l'objet » se coche quand l'objet est remis, pas quand la phrase ou le récit le dit", async () => {
    quetes = [quete({ objectives: [rendre] })];
    expect(await jouer("je lui rends l'anneau")).toMatchObject({ faits: [], sceneARelire: false });
    expect(await jouer("je lui rends l'anneau", { detail: don("Anneau d'argent", "refused") })).toMatchObject({ faits: [] });
    expect(cochees).toEqual([]);
    expect(await jouer("je lui rends l'anneau", { detail: don("Anneau d'argent") })).toEqual({ faits: ["coché : o1"], sceneARelire: true, offre: false });
    expect(cochees).toEqual([{ ids: ["o1"], actor: "system" }]);
    // Réussie : l'affaire liée, s'il y en a une, est déjouée.
    expect(dejouees).toEqual([BLOC]);
  });

  it("parler à la personne coche l'étape ; ne rien lui dire, non", async () => {
    quetes = [quete({ giver: null, objectives: [{ id: "o1", text: "Parler à Mira", done: false, check: { kind: "talked_to", entity_id: MIRA } }, { id: "o2", text: "Revenir", done: false }] })];
    await jouer("je regarde Mira");
    expect(cochees).toEqual([]);
    await jouer("« Mira, on m'envoie te voir. »");
    expect(cochees).toEqual([{ ids: ["o1"], actor: "system" }]);
    expect(dejouees).toEqual([]);
  });

  it("un tour sans rien à vérifier ni parole ne lit que la scène et les quêtes", async () => {
    quetes = [quete({ objectives: [{ id: "o1", text: "Convaincre la baronne", done: false }] })];
    expect(await jouer("je marche")).toEqual({ faits: [], sceneARelire: false, offre: false });
    expect(lectures).toEqual([]);
  });
});

describe("quetesDuTour — l'offre", () => {
  it("parler à qui porte une quête du wiki la fait offrir, avec sa carte, sans rien dire d'une somme", async () => {
    quetes = [quete({ state: "not_started" })];
    const r = await jouer("« Bonjour Mira ! »");
    expect(offres).toEqual([{ kind: "existante", blockId: BLOC }]);
    expect(r).toMatchObject({ offre: true });
    expect(r.faits[0]).toContain("Mira confie une tâche au personnage, « L'anneau perdu »");
  });

  it("demander du travail tire une petite quête dont chaque étape se vérifie", async () => {
    const r = await jouer("« Mira, tu aurais du travail pour moi ? »");
    expect(r.offre).toBe(true);
    const tiree = offres[0] as { kind: string; quete: { giverId: string; objectives: { check?: unknown }[] } };
    expect(tiree).toMatchObject({ kind: "nouvelle", quete: { giverId: MIRA } });
    expect(tiree.quete.objectives.every((o) => o.check !== undefined)).toBe(true);
  });

  it("une personne hostile refuse ; une offre refusée par les règles ne se raconte pas", async () => {
    amitie = -80;
    expect(await jouer("« Mira, tu aurais du travail pour moi ? »")).toEqual({ faits: ["Mira ne veut rien confier au personnage."], sceneARelire: false, offre: false });
    expect(offres).toEqual([]);
    amitie = 0;
    refus = { ok: false, raison: "deja_proposee" };
    expect(await jouer("« Mira, tu aurais du travail pour moi ? »")).toMatchObject({ offre: false, faits: ["Mira n'a pas de tâche à confier au personnage aujourd'hui."] });
  });

  it("qui s'inquiète d'une intrigue demande de l'aide quand on lui parle", async () => {
    aide = { donneur: "Mira", title: "Aider Mira", etapes: ["Découvrir qui la menace"] };
    expect(await jouer("« Bonjour Mira ! »")).toMatchObject({ offre: true, faits: [expect.stringContaining("« Aider Mira »")] });
  });

  it("rien n'est offert en combat, ni quand le tour l'interdit, ni sans droit", async () => {
    quetes = [quete({ state: "not_started" })];
    await jouer("« Bonjour Mira ! »", { offrir: false });
    scene = { ...scene!, activeCombatId: "cb" };
    await jouer("« Bonjour Mira ! »");
    mj = false;
    scene = { ...scene, activeCombatId: null };
    await jouer("« Bonjour Mira ! »");
    expect(offres).toEqual([]);
  });

  it("le panneau : aucun ici, puis la prime de la ville, puis une annonce tirée", async () => {
    expect((await jouer("je lis le panneau d'annonces")).faits).toEqual(["Il n'y a pas de panneau d'annonces ici."]);
    blocs = { settlement: [{}] };
    prime = { donneur: null, title: "Prime sur le repaire", etapes: ["Détruire la source"] };
    expect(await jouer("je lis le panneau d'annonces")).toMatchObject({ offre: true, faits: [expect.stringContaining("Prime sur le repaire")] });
    prime = null;
    await jouer("je lis le panneau d'annonces");
    expect(offres.at(-1)).toMatchObject({ kind: "annonce" });
  });
});

describe("cocherALaMain", () => {
  const cocher = (objectiveId: string, plus = {}) => cocherALaMain(supabase, { campaignId: "c", callerId: "u", blockId: BLOC, objectiveId, ...plus });
  beforeEach(() => {
    quetes = [
      quete({
        objectives: [
          { id: "o1", text: "Convaincre la baronne", done: false },
          { id: "o2", text: "Parler à Mira", done: false, check: { kind: "talked_to", entity_id: MIRA } },
          { id: "o3", text: "Partir", done: true },
        ],
      }),
    ];
  });

  it("coche ce que le moteur ne sait pas vérifier, au nom de la personne qui joue", async () => {
    expect(await cocher("o1")).toMatchObject({ ok: true, reussie: false });
    expect(cochees).toEqual([{ ids: ["o1"], actor: "player" }]);
  });

  it("refuse une étape vérifiée par le moteur, déjà faite, d'ailleurs, et toute autre personne", async () => {
    expect(await cocher("o2")).toEqual({ ok: false, raison: "verifiee_par_le_moteur" });
    expect(await cocher("o3")).toEqual({ ok: false, raison: "pas_en_cours" });
    expect(await cocher("o9")).toEqual({ ok: false, raison: "introuvable" });
    expect(await cocher("o1", { blockId: GARIN })).toEqual({ ok: false, raison: "introuvable" });
    expect(await cocher("o1", { callerId: "autre" })).toEqual({ ok: false, raison: "interdit" });
    mj = false;
    expect(await cocher("o1")).toEqual({ ok: false, raison: "interdit" });
    expect(cochees).toEqual([]);
  });
});
