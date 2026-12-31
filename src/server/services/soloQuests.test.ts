import { beforeEach, describe, expect, it, vi } from "vitest";
import { remiseDesRecompenses } from "@/src/core/rules/soloQuests";
import type { QuestGrant } from "@/src/core/schemas/blocks/quest";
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
let sansLeSou = false;
let quetesDuMonde: Record<string, unknown>[] = [];
let amitie: number | undefined = undefined;
const metierDeMira = "artisan";

let reglagesDuMonde: unknown = null;
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => ({ id: "c", world_id: "w", mode: "solo", gm_user_id: "u" }) }));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => scene,
  putSceneState: async (_s: unknown, p: { state: unknown }) => {
    scene = p.state;
  },
}));
vi.mock("@/src/server/repos/sessions", () => ({
  listJournalDesQuetes: async () => journal,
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
  listBlocksByTypesForEntities: async () => [{ entity_id: MIRA, block_type: "personality", data: { __v: 1, poles: [], motive: null, routine: metierDeMira } }],
}));
vi.mock("@/src/server/repos/aiProposals", () => ({
  insertAiProposal: async (_s: unknown, p: { kind: string; targetEntityId: string | null }) => {
    propositions.push({ kind: p.kind, targetEntityId: p.targetEntityId });
    return { id: "prop" };
  },
}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => [{ id: MIRA, name: "Mira" }] }));
vi.mock("@/src/server/services/entities", () => ({ createEntity: async (_s: unknown, p: { name: string }) => ({ id: "quete-1", name: p.name }) }));
vi.mock("@/src/server/services/reglagesDuMonde", () => ({ lireLesReglagesDuMonde: async () => reglagesDuMonde }));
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
    return sansLeSou && (p.trade as { give: unknown[] }).give.length > 0 ? { status: "short", missing: [] } : { block: {} };
  },
}));
vi.mock("@/src/server/services/runtimeState", () => ({
  getEntityRuntimeState: async (_s: unknown, id: string) => etats[id] ?? { xp: 0, death_saves: { success: 0, fail: 0 } },
  applyRuntimeStateChange: async (_s: unknown, p: { entityId: string; patch: unknown }) => {
    patchs.push({ entityId: p.entityId, patch: p.patch });
  },
}));
vi.mock("@/src/server/services/currencySystem", () => ({ readCurrencySystemForEntity: async () => ({}) }));
vi.mock("@/src/server/services/npcSheet", () => ({ DEFAULT_NPC_WEALTH: "correcte" }));
vi.mock("@/src/server/services/psyche", () => ({ getCurrentAttitude: async () => ({ axes: amitie === undefined ? {} : { friendship_hostility: amitie }, campaignId: "c" }) }));

const { abandonnerQueteParLaPhrase, cocherDansLaQuete, constaterLesEchecs, ddPourNegocier, negocierRecompense, offrirQuete, repondreAOffreDeQuete, restaurerQuetes } = await import("./soloQuests");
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
  sansLeSou = false;
  amitie = undefined;
  quetesDuMonde = [{ id: "autre", display: { label: "La cave aux rats" }, entity_name: "La cave aux rats", data: { ...questData } }];
});

describe("offrirQuete", () => {
  it("refuse une quête dont le donneur n'est pas présent, sans rien écrire", async () => {
    scene = sceneAvec(["quelqu-un-d-autre"]);
    expect(await offrirQuete(supabase, { ...base, offre: { kind: "nouvelle", quete: nouvelle } })).toEqual({ ok: false, raison: "donneur_absent" });
    expect([evenements, ecritures, propositions]).toEqual([[], [], []]);
  });

  it("crée la page d'une quête inventée, sa proposition, la carte de l'offre et la découverte", async () => {
    expect(await offrirQuete(supabase, { ...base, offre: { kind: "nouvelle", quete: nouvelle } })).toEqual({ ok: true, blockId: BLOC, title: "L'anneau perdu", etapes: nouvelle.objectives.map((o) => o.text) });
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
    expect(await repondreAOffreDeQuete(supabase, { campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj", decision: "accept", blockId: null })).toEqual({ ok: true, fait: "Le personnage accepte la quête « L'anneau perdu ».", prise: { data: questData, rang: null } });
    expect(ecritures).toEqual([{ id: BLOC, data: { ...questData, state: "in_progress" } }]);
    expect(evenements[0]).toMatchObject({ note: "Quête acceptée : L'anneau perdu", quest_change: { decision: "accepted", from: "not_started", to: "in_progress" }, quest_before: { block_id: BLOC, data: questData } });
  });

  it("refuser n'écrit pas le bloc", async () => {
    expect(await repondreAOffreDeQuete(supabase, { campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj", decision: "refuse", blockId: BLOC })).toMatchObject({ ok: true });
    expect(ecritures).toEqual([]);
    expect(evenements[0]).toMatchObject({ quest_change: { decision: "refused" } });
    expect(evenements[0]).not.toHaveProperty("quest_before");
  });

  it("sans offre en attente, rien ne se passe", async () => {
    journal = [];
    expect(await repondreAOffreDeQuete(supabase, { campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj", decision: "accept", blockId: null })).toEqual({ ok: false, raison: "aucune_offre" });
    expect(evenements).toEqual([]);
  });
});

describe("restaurerQuetes", () => {
  it("réécrit le bloc relevé, tel quel", async () => {
    expect(await restaurerQuetes(supabase, { avant: [{ block_id: BLOC, data: questData }], callerId: "u" })).toBe(1);
    expect(ecritures).toEqual([{ id: BLOC, data: questData }]);
  });
});

describe("cocherDansLaQuete", () => {
  const rapporter = {
    ...questData,
    __v: 1 as const,
    state: "in_progress" as const,
    giver: { kind: "entity" as const, id: MIRA },
    objectives: [{ id: "o1", text: "Rapporter l'anneau à Mira", done: false }],
    rewards: [{ id: "r1", text: "60 XP", grant: { kind: "xp" as const, amount: 60 } }, { id: "r2", text: "10 po", grant: { kind: "coins" as const, coin: "gp", amount: 10 } }],
  };
  const cocher = (data: Parameters<typeof cocherDansLaQuete>[1]["quete"]["data"], objectiveIds = ["o1"]) =>
    cocherDansLaQuete(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj", actor: "system", quete: { bloc: bloc as never, data }, objectiveIds });

  it("la dernière étape fait réussir la quête et remet la récompense, relevée avec le sac pour l'annulation", async () => {
    sac = { __v: 1, items: [] };
    etats = { pj: { xp: 40, death_saves: { success: 0, fail: 0 } } };
    expect(await cocher(rapporter)).toEqual({ ok: true, fait: "La quête « L'anneau perdu » est réussie. Récompense : 60 XP, 10 po.", reussie: true });
    expect(ecritures[0]!.data).toMatchObject({ state: "succeeded", objectives: [{ done: true }] });
    expect(evenements[0]).toMatchObject({ quest_change: { from: "in_progress", to: "succeeded", objective_ids: ["o1"] }, quest_before: { block_id: BLOC, data: rapporter }, others_inventory_before: [{ entity_id: "pj", inventory: sac }] });
    expect(patchs).toEqual([{ entityId: "pj", patch: { xp: 100 } }]);
    expect(echanges).toEqual([{ give: [], receive: [{ kind: "coins", coin: "gp", amount: 10 }] }]);
  });

  it("V4-351 : ce que le donneur ne peut pas payer reste dû, et se garde dans la scène ; au réglage simple, tout est payé", async () => {
    sac = { __v: 1, items: [] };
    const promise = { ...rapporter, rewards: [{ id: "r2", text: "9000 po", grant: { kind: "coins" as const, coin: "gp", amount: 9_000 } }] };
    const enVille = (services: boolean) => ({
      ...sceneAvec([MIRA]), time: { day: 3, hour: 10, minute: 0 },
      life: {
        locationId: "l", placeType: "inn", workers: [], agenda: [], regime: null, computed: [], news: [],
        settlement: { __v: 1, seed: 7, siteId: "port", population: 3_000, zone: "bourg", wealth: "correcte", biome: "grassland", peoples: [], trades: [], history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, ...(services ? { services: { wealth: 1, food: 1, labour: 1, skilled: 1 } } : {}) } },
      },
    });
    scene = enVille(false);
    await cocher(promise);
    expect(echanges).toEqual([{ give: [], receive: [{ kind: "coins", coin: "gp", amount: 9_000 }] }]);
    expect(scene).not.toHaveProperty("maisons");
    echanges.length = 0;
    scene = enVille(true);
    const r = await cocher(promise);
    const dette = (scene as { maisons: Record<string, { dettes: { cause: string; due: boolean; resteCp: number; nom: string }[] }> }).maisons.pj!.dettes[0]!;
    expect(dette).toMatchObject({ cause: "reward", due: false, nom: "Mira" });
    const recu = (echanges as { receive: { coin: string; amount: number }[] }[]).flatMap((e) => e.receive).reduce((n, l) => n + l.amount * { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1_000 }[l.coin]!, 0);
    expect(recu + dette.resteCp).toBe(900_000);
    expect(r).toMatchObject({ ok: true, fait: expect.stringContaining("doit encore") });
  });

  it("une quête déjà réussie ne se recoche pas : la récompense n'est remise qu'une fois", async () => {
    expect(await cocher({ ...rapporter, state: "succeeded" })).toEqual({ ok: false, raison: "pas_en_cours" });
    expect([ecritures, patchs, echanges]).toEqual([[], [], []]);
  });

  it("pas de récompense avant la dernière étape", async () => {
    expect(await cocher({ ...rapporter, objectives: [...rapporter.objectives, { id: "o2", text: "Revenir", done: false }] })).toEqual({ ok: true, fait: "Étape accomplie de la quête « L'anneau perdu » : Rapporter l'anneau à Mira.", reussie: false });
    expect(patchs).toEqual([]);
  });
});

describe("abandonnerQueteParLaPhrase", () => {
  it("abandonne la seule quête en cours", async () => {
    quetesDuMonde = [{ ...bloc!, entity_name: "L'anneau perdu", data: { ...questData, state: "in_progress" } }];
    expect(await abandonnerQueteParLaPhrase(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj", phrase: "J'abandonne la quête" })).toEqual({ ok: true, fait: "Le personnage abandonne la quête « L'anneau perdu »." });
    expect(evenements[0]).toMatchObject({ quest_change: { to: "abandoned" } });
  });
  it("sans quête en cours, rien", async () => {
    expect(await abandonnerQueteParLaPhrase(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj", phrase: "J'abandonne la quête" })).toEqual({ ok: false, raison: "aucune_visee" });
    expect(ecritures).toEqual([]);
  });
});

describe("constaterLesEchecs", () => {
  it("une quête dont le donneur est mort échoue ; les autres continuent", async () => {
    quetesDuMonde = [{ ...bloc!, entity_name: "L'anneau perdu", data: { ...questData, state: "in_progress" } }];
    etats = { [MIRA]: { xp: 0, death_saves: { success: 0, fail: 3 } } };
    expect(await constaterLesEchecs(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj" })).toEqual(["La quête « L'anneau perdu » échoue : la personne qui l'avait confiée est morte."]);
    expect(evenements[0]).toMatchObject({ quest_change: { to: "failed", reason: "donneur_mort" } });
  });
  it("aucune quête en cours : ni la scène ni les donneurs ne sont lus", async () => {
    expect(await constaterLesEchecs(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj" })).toEqual([]);
    expect(evenements).toEqual([]);
  });
});

describe("V3.2-116 — la récompense se négocie", () => {
  const offre = (budget: number) => ({ id: "o", seq: 1, kind: "world_update", actor: "system", payload: { quest_offer: { block_id: BLOC, entity_id: "quete-1", title: "L'anneau perdu", reward_text: "60 XP", budget_po: budget, stakes: "serieux" } } });
  const negocier = (marge: number) => negocierRecompense(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj", marge });
  const xp = { id: "recompense-xp", text: "60 XP", grant: { kind: "xp", amount: 60 } };

  beforeEach(() => {
    bloc = { ...bloc!, data: { ...questData, rewards: [xp] } };
    journal = [offre(80)];
  });

  it("à l'offre, le moteur tire le budget une fois, sur la carte du journal mais jamais dans son texte", async () => {
    await offrirQuete(supabase, { ...base, offre: { kind: "nouvelle", quete: nouvelle } });
    const carte = (evenements[0] as { quest_offer: { budget_po: number; reward_text: string } }).quest_offer;
    expect(carte.budget_po).toBeGreaterThanOrEqual(5);
    expect(carte.reward_text).toBe("60 XP");
  });

  it("une annonce montre sa somme : la quête naît avec sa récompense en pièces", async () => {
    scene = sceneAvec([]);
    expect(await offrirQuete(supabase, { ...base, offre: { kind: "annonce", quete: { title: "Loups au moulin", objectives: [{ text: "Chasser les loups" }], stakes: "serieux" } } })).toMatchObject({ ok: true });
    const data = ecritures[0]!.data as { giver: unknown; rewards: { grant?: { kind: string; amount: number } }[] };
    expect(data.giver).toBeNull();
    const or = data.rewards.find((r) => r.grant?.kind === "coins")!.grant!.amount;
    expect((evenements[0] as { quest_offer: { reward_text: string; budget_po: number } }).quest_offer).toMatchObject({ reward_text: `150 XP · ${or} po`, budget_po: or });
  });

  it("« je veux 50 po » devant le donneur : le moteur fixe le DD selon l'enjeu", async () => {
    expect(await ddPourNegocier(supabase, { worldId: "w", campaignId: "c", sessionId: "s" })).toBe(15);
    scene = sceneAvec(["quelqu-un-d-autre"]);
    expect(await ddPourNegocier(supabase, { worldId: "w", campaignId: "c", sessionId: "s" })).toBeNull();
  });

  it("une réussite de 5 dévoile les trois quarts du budget, inscrits sur la quête et la carte, avec le bloc d'avant", async () => {
    expect(await negocier(5)).toEqual({ ok: true, fait: "Mira accepte de payer 60 po pour la quête « L'anneau perdu »." });
    expect(ecritures[0]!.data).toMatchObject({ rewards: [xp, { text: "60 po", grant: { kind: "coins", coin: "gp", amount: 60 } }] });
    expect(evenements[0]).toMatchObject({ quest_negotiation: { block_id: BLOC, outcome: "accord", amount: 60, reward_text: "60 XP · 60 po" }, quest_before: { block_id: BLOC, data: { rewards: [xp] } } });
  });

  it("une seule négociation par quête ; annulée, elle redevient possible et l'offre d'avant revient", async () => {
    await negocier(5);
    journal = [offre(80), { id: "n", seq: 2, kind: "world_update", actor: "system", payload: evenements[0] }];
    expect(await negocier(10)).toEqual({ ok: false, raison: "rien_a_negocier" });
    // « Annuler ce tour » : le bloc d'avant est réécrit tel quel, et la négociation défaite ne compte plus.
    const avant = (evenements[0] as { quest_before: { block_id: string; data: unknown } }).quest_before;
    ecritures.length = 0;
    expect(await restaurerQuetes(supabase, { avant: [avant], callerId: "u" })).toBe(1);
    expect(ecritures).toEqual([{ id: BLOC, data: { ...questData, rewards: [xp] } }]);
    journal.push({ id: "u", seq: 3, kind: "system", actor: "player", payload: { undo_turn: { event_ids: ["n"] } } });
    expect(await negocier(0)).toMatchObject({ ok: true });
  });

  it("un échec garde l'offre ; un échec lourd vexe un donneur qui n'est pas amical", async () => {
    expect(await negocier(-2)).toEqual({ ok: true, fait: "Mira ne promet aucune somme pour la quête « L'anneau perdu »." });
    expect(ecritures).toEqual([]);
    expect(evenements[0]).not.toHaveProperty("quest_before");
    evenements.length = 0;
    bloc = { ...bloc!, data: { ...questData, rewards: [xp, { id: "negociee", text: "40 po", grant: { kind: "coins", coin: "gp", amount: 40 } }] } };
    journal = [offre(80)];
    expect(await negocier(-6)).toMatchObject({ ok: true, fait: "Mira se vexe de la demande et ne promet plus rien pour la quête « L'anneau perdu »." });
    expect(ecritures[0]!.data).toMatchObject({ rewards: [xp] });
  });

  it("sans accord, à la réussite, un donneur très reconnaissant fait un cadeau tiré du même budget", async () => {
    bloc = { ...bloc!, data: { ...questData, state: "in_progress", rewards: [] } };
    amitie = 50;
    const r = await cocherDansLaQuete(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj", actor: "system", quete: { bloc: bloc as never, data: bloc!.data as never }, objectiveIds: ["o1"] });
    expect(r).toMatchObject({ ok: true, reussie: true });
    const recu = (echanges[0] as { receive: { kind: string; amount: number }[] }).receive[0]!;
    expect(recu.kind).toBe("coins");
    expect(recu.amount).toBeGreaterThanOrEqual(20);
    expect(recu.amount).toBeLessThanOrEqual(40);
  });

  it("un donneur sans attitude marquée remercie seulement", async () => {
    bloc = { ...bloc!, data: { ...questData, state: "in_progress", rewards: [] } };
    await cocherDansLaQuete(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj", actor: "system", quete: { bloc: bloc as never, data: bloc!.data as never }, objectiveIds: ["o1"] });
    expect(echanges).toEqual([]);
  });
});

describe("V4-353 — une affiche du tableau", () => {
  const guild = { rank: 0, deposit_cp: 400, house: "ville", until: 12, entrusts: "Pli cacheté pour Mira" };
  const ev = (seq: number, payload: unknown) => ({ id: `j${seq}`, seq, kind: "world_update", actor: "system", payload });
  const offerte = () => ev(1, { quest_offer: { block_id: BLOC, entity_id: "quete-1", title: "Un pli pour Mira", guild } });
  const prise = () => ev(2, { quest_change: { block_id: BLOC, decision: "accepted", to: "in_progress", guild } });
  const inscrit = () => ev(0, { guild_change: { kind: "enrolled", pc: "pj", house: "ville", name: "Brumeval" } });
  const repondre = () => repondreAOffreDeQuete(supabase, { campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj", decision: "accept", blockId: null });
  const enCours = () => ({ ...questData, giver: null, state: "in_progress" });

  it("pose sa carte avec la somme affichée, le rang et la caution", async () => {
    const res = await offrirQuete(supabase, { ...base, offre: { kind: "annonce", quete: { title: "Un pli pour Mira", objectives: [{ text: "Remettre le pli" }], stakes: "modeste" } }, affiche: { guilde: { ...guild, rank: 0 }, primePo: 40, surLaCarte: "40 po · rang E" } });
    expect(res).toMatchObject({ ok: true });
    expect(ecritures[0]!.data).toMatchObject({ giver: null, rewards: expect.arrayContaining([expect.objectContaining({ grant: { kind: "coins", coin: "gp", amount: 40 } })]) });
    expect(evenements[0]).toMatchObject({ quest_offer: { reward_text: "40 po · rang E", guild } });
  });

  it("V4-404 — au réglage des objets assemblés, promet un objet avec la somme, et le remet avec sa recette", async () => {
    const objet = { name: "Hachette d'acier", rule: "handaxe", made: { material: "steel", craft: "careful" as const, seed: 3 } };
    await offrirQuete(supabase, { ...base, offre: { kind: "annonce", quete: { title: "Un pli pour Mira", objectives: [{ text: "Remettre le pli" }], stakes: "modeste" } }, affiche: { guilde: { ...guild, rank: 0 }, primePo: 20, objet, surLaCarte: "20 po et hachette d'acier" } });
    const { rewards } = ecritures[0]!.data as { rewards: { text: string; grant?: QuestGrant }[] };
    expect(rewards.at(-1)).toMatchObject({ text: "Hachette d'acier", grant: { kind: "item", ...objet } });
    expect(remiseDesRecompenses(rewards.flatMap((r) => (r.grant ? [r.grant] : []))).receive).toEqual([
      { kind: "coins", coin: "gp", amount: 20 },
      { kind: "item", item: { ref: { kind: "rule", key: "handaxe" }, made: objet.made }, qty: 1 },
    ]);
  });

  it("acceptée, prend la caution, remet l'objet confié, et pose le délai", async () => {
    bloc = { ...bloc!, data: { ...questData, giver: null } };
    journal = [offerte()];
    expect(await repondre()).toMatchObject({ ok: true, suites: ["Le personnage dépose une caution de 4 po, rendue avec la prime.", "On remet au personnage l'objet à porter : pli cacheté pour Mira."] });
    expect(echanges).toEqual([{ give: [{ kind: "coins", coin: "gp", amount: 4 }], receive: [{ kind: "item", item: { label: "Pli cacheté pour Mira" }, qty: 1 }] }]);
    expect(ecritures[0]!.data).toMatchObject({ state: "in_progress", deadline: { day: 12, hour: 23, minute: 59 } });
    expect(evenements[0]).toMatchObject({ quest_change: { decision: "accepted", guild } });
  });

  it("sans de quoi payer la caution, n'est pas confiée : rien n'est écrit", async () => {
    bloc = { ...bloc!, data: { ...questData, giver: null } };
    journal = [offerte()];
    sansLeSou = true;
    expect(await repondre()).toEqual({ ok: true, fait: "La quête n'est pas confiée au personnage : il faut déposer une caution de 4 po, qu'il n'a pas." });
    expect([ecritures, evenements]).toEqual([[], []]);
  });

  it("réussie, rend la caution avec la prime", async () => {
    journal = [inscrit(), prise()];
    const res = await cocherDansLaQuete(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj", actor: "system", quete: { bloc: bloc as never, data: enCours() as never }, objectiveIds: ["o1"] });
    expect(res).toMatchObject({ ok: true, reussie: true, fait: expect.stringContaining("la caution de 4 po") });
    expect(echanges).toEqual([{ give: [], receive: [{ kind: "coins", coin: "gp", amount: 4 }] }]);
  });

  it("dit la plaque gagnée quand les points y sont", async () => {
    const avant = Array.from({ length: 9 }, (_, i) => [ev(10 + 2 * i, { quest_change: { block_id: `q${i}`, decision: "accepted", to: "in_progress", guild } }), ev(11 + 2 * i, { quest_change: { block_id: `q${i}`, to: "succeeded" } })]).flat();
    journal = [inscrit(), ...avant, { ...prise(), seq: 50 }];
    // V4-355 : dans les mots de ce monde.
    reglagesDuMonde = { rangs: "metals" };
    const res = await cocherDansLaQuete(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj", actor: "system", quete: { bloc: bloc as never, data: enCours() as never }, objectiveIds: ["o1"] });
    expect(res).toMatchObject({ suites: ["La guilde donne au personnage une plaque de rang Cuivre."] });
  });

  it("abandonnée ou hors délai, garde la caution", async () => {
    quetesDuMonde = [{ ...bloc!, entity_name: "Un pli pour Mira", data: { ...enCours(), deadline: { day: 1, hour: 0, minute: 0 } } }];
    journal = [inscrit(), prise()];
    expect(await abandonnerQueteParLaPhrase(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj", phrase: "J'abandonne la quête" })).toMatchObject({ suites: ["La caution de 4 po reste à la guilde."] });
    scene = { ...sceneAvec([]), time: { day: 13, hour: 1, minute: 0 } };
    expect(await constaterLesEchecs(supabase, { worldId: "w", campaignId: "c", sessionId: "s", callerId: "u", playerEntityId: "pj" })).toEqual([expect.stringContaining("le délai est passé"), "La caution de 4 po reste à la guilde."]);
    expect(echanges).toEqual([]);
  });
});
