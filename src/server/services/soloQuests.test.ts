import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V3.2-94 — Câblage des quêtes du solo, base simulée : ce que le moteur
 * refuse, ce qu'il écrit (page, proposition, carte, découverte) et ce
 * qu'une réponse relève pour « Annuler ce tour ». Les décisions sont testées
 * dans `src/core/rules/soloQuests.test.ts`.
 */

const MIRA = "11111111-1111-4111-8111-111111111111";
const BLOC = "22222222-2222-4222-8222-222222222222";

let scene: unknown = null;
let journal: { id: string; seq: number; kind: string; actor: string; payload: unknown }[] = [];
let bloc: Record<string, unknown> | null = null;
const evenements: Record<string, unknown>[] = [];
const ecritures: { id: string; data: unknown }[] = [];
const propositions: { kind: string; targetEntityId: string | null }[] = [];
const decouvertes: { entityId: string; sourceEventId?: string | null }[] = [];
let sac: unknown = null;
let etats: Record<string, { xp: number; death_saves: { success: number; fail: number } }> = {};
const patchs: { entityId: string; patch: unknown }[] = [];
const echanges: unknown[] = [];
let quetesDuMonde: Record<string, unknown>[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => ({ id: "c", mode: "solo", gm_user_id: "u" }) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene }));
vi.mock("@/src/server/repos/sessions", () => ({
  listSessionEvents: async () => journal,
  nextEventSeq: async () => 10,
  insertSessionEvent: async (_s: unknown, p: { payload: Record<string, unknown> }) => {
    evenements.push(p.payload);
    return { id: `ev-${evenements.length}` };
  },
}));
vi.mock("@/src/server/repos/blocks", () => ({
  getBlockById: async () => bloc,
  listBlocksByTypeForEntities: async () => [{ entity_id: "pj", data: { classes: [{ level: 2 }] } }],
  listBlocksOfTypeForWorld: async () => quetesDuMonde,
}));
vi.mock("@/src/server/repos/aiProposals", () => ({
  insertAiProposal: async (_s: unknown, p: { kind: string; targetEntityId: string | null }) => {
    propositions.push({ kind: p.kind, targetEntityId: p.targetEntityId });
    return { id: "prop" };
  },
}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => [{ id: MIRA, name: "Mira" }] }));
vi.mock("@/src/server/services/entities", () => ({ createEntity: async (_s: unknown, p: { name: string }) => ({ id: "quete-1", name: p.name }) }));
vi.mock("@/src/server/services/blocks", () => ({
  createBlock: async () => ({ ok: true, block: { id: BLOC, version: 1, display: { label: "x" } } }),
  updateBlockContent: async (_s: unknown, p: { id: string; data: unknown }) => {
    ecritures.push({ id: p.id, data: p.data });
    return { ok: true, block: {} };
  },
}));
vi.mock("@/src/server/services/discoveries", () => ({
  discoverEntity: async (_s: unknown, p: { entityId: string; sourceEventId?: string | null }) => {
    decouvertes.push({ entityId: p.entityId, sourceEventId: p.sourceEventId });
  },
}));
vi.mock("@/src/server/services/sceneSketches", () => ({ promoteSketch: async () => ({ ok: true, entity: { id: "ancree" } }) }));
vi.mock("@/src/server/services/inventoryActions", () => ({
  readInventorySnapshot: async () => sac,
  applyTrade: async (_s: unknown, p: { trade: unknown }) => {
    echanges.push(p.trade);
    return { block: {} };
  },
}));
vi.mock("@/src/server/services/runtimeState", () => ({
  getEntityRuntimeState: async (_s: unknown, id: string) => etats[id] ?? { xp: 0, death_saves: { success: 0, fail: 0 } },
  applyRuntimeStateChange: async (_s: unknown, p: { entityId: string; patch: unknown }) => {
    patchs.push({ entityId: p.entityId, patch: p.patch });
  },
}));
vi.mock("@/src/server/services/currencySystem", () => ({ readCurrencySystemForEntity: async () => ({}) }));

const { abandonnerQueteParLaPhrase, cocherEtapeDeQuete, constaterLesEchecs, offrirQuete, repondreAOffreDeQuete, restaurerQuetes } = await import("./soloQuests");
const supabase = {} as SupabaseClient<Database>;
const base = { worldId: "w", campaignId: "c", sessionId: "s", sessionEventId: "narr", callerId: "u", playerEntityId: "pj" };
const sceneAvec = (ids: string[]) => ({ locationId: "l", present: ids.map((entityId) => ({ entityId, zone: "near" })), sketches: [], room: null });
const nouvelle = { giverId: MIRA, title: "L'anneau perdu", objectives: [{ text: "Retrouver l'anneau" }], stakes: "modeste" as const };
const questData = { __v: 1, state: "not_started", giver: { kind: "entity", id: MIRA }, objectives: [{ id: "o1", text: "Retrouver l'anneau", done: false }], rewards: [], prerequisites: [] };

beforeEach(() => {
  scene = sceneAvec([MIRA]);
  journal = [];
  bloc = { id: BLOC, entity_id: "quete-1", block_type: "quest", version: 4, display: { label: "L'anneau perdu" }, visibility_level: "public", visibility_scope_id: null, data: questData };
  evenements.length = 0;
  ecritures.length = 0;
  propositions.length = 0;
  decouvertes.length = 0;
  sac = null;
  etats = {};
  patchs.length = 0;
  echanges.length = 0;
  quetesDuMonde = [{ id: "autre", display: { label: "La cave aux rats" }, entity_name: "La cave aux rats", data: { ...questData } }];
});

describe("offrirQuete", () => {
  it("refuse une quête dont le donneur n'est pas présent, sans rien écrire", async () => {
    scene = sceneAvec(["quelqu-un-d-autre"]);
    expect(await offrirQuete(supabase, { ...base, offre: { kind: "nouvelle", quete: nouvelle } })).toEqual({ ok: false, raison: "donneur_absent" });
    expect([evenements, ecritures, propositions]).toEqual([[], [], []]);
  });

  it("crée la page d'une quête inventée, sa proposition, la carte de l'offre et la découverte", async () => {
    expect(await offrirQuete(supabase, { ...base, offre: { kind: "nouvelle", quete: nouvelle } })).toEqual({ ok: true, blockId: BLOC, title: "L'anneau perdu" });
    expect(ecritures[0]!.data).toMatchObject({ state: "not_started", giver: { kind: "entity", id: MIRA }, rewards: [{ grant: { kind: "xp", amount: 60 } }] });
    expect(propositions).toEqual([{ kind: "create_entity", targetEntityId: "quete-1" }]);
    expect(evenements[0]).toMatchObject({ quest_offer: { block_id: BLOC, entity_id: "quete-1", title: "L'anneau perdu", giver_name: "Mira", objectives: ["Retrouver l'anneau"], reward_text: "60 XP" } });
    // La découverte naît de l'événement de la narration : « Annuler ce tour » la retire.
    expect(decouvertes).toEqual([{ entityId: "quete-1", sourceEventId: "narr" }]);
  });

  it("refuse une quête inventée qui porte le nom d'une quête du wiki", async () => {
    expect(await offrirQuete(supabase, { ...base, offre: { kind: "nouvelle", quete: { ...nouvelle, title: "la cave aux rats" } } })).toEqual({ ok: false, raison: "deja_connue" });
  });

  it("propose une quête du wiki, une seule fois tant qu'elle attend sa réponse", async () => {
    expect(await offrirQuete(supabase, { ...base, offre: { kind: "existante", blockId: BLOC } })).toMatchObject({ ok: true });
    expect(propositions).toEqual([]);
    journal = [{ id: "o", seq: 1, kind: "world_update", actor: "system", payload: evenements[0] }];
    expect(await offrirQuete(supabase, { ...base, offre: { kind: "existante", blockId: BLOC } })).toEqual({ ok: false, raison: "deja_proposee" });
  });
});

describe("repondreAOffreDeQuete", () => {
  beforeEach(() => {
    journal = [{ id: "o", seq: 1, kind: "world_update", actor: "system", payload: { quest_offer: { block_id: BLOC, entity_id: "quete-1", title: "L'anneau perdu" } } }];
  });

  it("accepter passe la quête en cours et relève le bloc d'avant pour l'annulation", async () => {
    expect(await repondreAOffreDeQuete(supabase, { campaignId: "c", sessionId: "s", callerId: "u", decision: "accept", blockId: null })).toEqual({ ok: true, fait: "Le personnage accepte la quête « L'anneau perdu »." });
    expect(ecritures).toEqual([{ id: BLOC, data: { ...questData, state: "in_progress" } }]);
    expect(evenements[0]).toMatchObject({ note: "Quête acceptée : L'anneau perdu", quest_change: { decision: "accepted", from: "not_started", to: "in_progress" }, quest_before: { block_id: BLOC, data: questData } });
  });

  it("refuser n'écrit pas le bloc", async () => {
    expect(await repondreAOffreDeQuete(supabase, { campaignId: "c", sessionId: "s", callerId: "u", decision: "refuse", blockId: BLOC })).toMatchObject({ ok: true });
    expect(ecritures).toEqual([]);
    expect(evenements[0]).toMatchObject({ quest_change: { decision: "refused" } });
    expect(evenements[0]).not.toHaveProperty("quest_before");
  });

  it("sans offre en attente, rien ne se passe", async () => {
    journal = [];
    expect(await repondreAOffreDeQuete(supabase, { campaignId: "c", sessionId: "s", callerId: "u", decision: "accept", blockId: null })).toEqual({ ok: false, raison: "aucune_offre" });
    expect(evenements).toEqual([]);
  });
});

describe("restaurerQuetes", () => {
  it("réécrit le bloc relevé, tel quel", async () => {
    expect(await restaurerQuetes(supabase, { avant: [{ block_id: BLOC, data: questData }], callerId: "u" })).toBe(1);
    expect(ecritures).toEqual([{ id: BLOC, data: questData }]);
  });
});

describe("cocherEtapeDeQuete", () => {
  const rapporter = {
    ...questData,
    state: "in_progress",
    objectives: [{ id: "o1", text: "Rapporter l'anneau à Mira", done: false, check: { kind: "have_item", name: "anneau" } }],
    rewards: [{ id: "r1", text: "60 XP", grant: { kind: "xp", amount: 60 } }, { id: "r2", text: "10 po", grant: { kind: "coins", coin: "gp", amount: 10 } }],
  };
  const cocher = () => cocherEtapeDeQuete(supabase, { campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj", blockId: BLOC, objectiveId: "o1" });

  it("« rapporter l'anneau » ne se coche pas sans l'anneau dans le sac, et rien n'est écrit", async () => {
    bloc = { ...bloc!, data: rapporter };
    sac = { __v: 1, containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }, items: [{ id: "a", qty: 1, label: "Corde" }] };
    expect(await cocher()).toEqual({ ok: false, raison: "objet_absent" });
    expect([ecritures, evenements, patchs, echanges]).toEqual([[], [], [], []]);
  });

  it("avec l'anneau, la quête réussit et la récompense est remise, relevée pour l'annulation", async () => {
    bloc = { ...bloc!, data: rapporter };
    sac = { __v: 1, containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }, items: [{ id: "a", qty: 1, label: "Anneau de Mira" }] };
    etats = { pj: { xp: 40, death_saves: { success: 0, fail: 0 } } };
    expect(await cocher()).toEqual({ ok: true, fait: "La quête « L'anneau perdu » est réussie. Récompense : 60 XP, 10 po.", reussie: true });
    expect(ecritures[0]!.data).toMatchObject({ state: "succeeded", objectives: [{ done: true }] });
    expect(evenements[0]).toMatchObject({ quest_change: { from: "in_progress", to: "succeeded", objective_id: "o1" }, quest_before: { block_id: BLOC, data: rapporter } });
    expect(patchs).toEqual([{ entityId: "pj", patch: { xp: 100 } }]);
    expect(echanges).toEqual([{ give: [], receive: [{ kind: "coins", coin: "gp", amount: 10 }] }]);
  });

  it("une quête déjà réussie ne se recoche pas : la récompense n'est remise qu'une fois", async () => {
    bloc = { ...bloc!, data: { ...rapporter, state: "succeeded", objectives: [{ ...rapporter.objectives[0], done: true }] } };
    expect(await cocher()).toEqual({ ok: false, raison: "pas_en_cours" });
    expect([ecritures, patchs, echanges]).toEqual([[], [], []]);
  });

  it("une étape sans vérification se coche sur la parole du récit, sans récompense avant la dernière", async () => {
    bloc = { ...bloc!, data: { ...rapporter, objectives: [{ id: "o1", text: "Parler au forgeron", done: false }, { id: "o2", text: "Revenir", done: false }] } };
    expect(await cocher()).toMatchObject({ ok: true, reussie: false });
    expect(patchs).toEqual([]);
  });
});

describe("abandonnerQueteParLaPhrase", () => {
  it("abandonne la seule quête en cours", async () => {
    quetesDuMonde = [{ ...bloc!, entity_name: "L'anneau perdu", data: { ...questData, state: "in_progress" } }];
    expect(await abandonnerQueteParLaPhrase(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u", phrase: "J'abandonne la quête" })).toEqual({ ok: true, fait: "Le personnage abandonne la quête « L'anneau perdu »." });
    expect(evenements[0]).toMatchObject({ quest_change: { to: "abandoned" } });
  });
  it("sans quête en cours, rien", async () => {
    expect(await abandonnerQueteParLaPhrase(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u", phrase: "J'abandonne la quête" })).toEqual({ ok: false, raison: "aucune_visee" });
    expect(ecritures).toEqual([]);
  });
});

describe("constaterLesEchecs", () => {
  it("une quête dont le donneur est mort échoue ; les autres continuent", async () => {
    quetesDuMonde = [{ ...bloc!, entity_name: "L'anneau perdu", data: { ...questData, state: "in_progress" } }];
    etats = { [MIRA]: { xp: 0, death_saves: { success: 0, fail: 3 } } };
    expect(await constaterLesEchecs(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u" })).toEqual(["La quête « L'anneau perdu » échoue : la personne qui l'avait confiée est morte."]);
    expect(evenements[0]).toMatchObject({ quest_change: { to: "failed", reason: "donneur_mort" } });
  });
  it("aucune quête en cours : ni la scène ni les donneurs ne sont lus", async () => {
    expect(await constaterLesEchecs(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u" })).toEqual([]);
    expect(evenements).toEqual([]);
  });
});
