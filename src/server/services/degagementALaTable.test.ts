import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import type { PendingRoll } from "@/src/core/rules/rollWindow";

/**
 * V4-156 — à la table, l'ogre empoigné par Ysolde tente de se dégager (geste du MJ) : le serveur lance
 * son test contre le DD de lutte d'Ysolde ; réussi, la fenêtre de réaction s'ouvre (Mots cinglants de
 * Lyra), et la prise ne cède qu'après. Base et fenêtre simulées.
 */

vi.mock("server-only", () => ({}));

const ligne = (p: Partial<CombatParticipantRow> & { id: string }): CombatParticipantRow =>
  ({
    combat_id: "c", source_kind: "entity", entity_id: null, rule_key: null, label: p.id, initiative: 10, ac: 12, hp_max: 30, hp_current: 30, temp_hp: 0,
    conditions: [], concentration: null, resources_used: {}, turn_usage: { reaction_at: null, once: {} }, is_ally: false, display_order: 0, created_at: "",
    pos_x: null, pos_y: null, hidden_from_players: false, stealth_total: null, form: null, summoned_by: null, controlled_by: null, source_rule_key: null,
    ...p,
  }) as CombatParticipantRow;

/** L'ogre : Force 19 (+4), Athlétisme +6. */
const OGRE = {
  __v: 1, size: "Large", creature_type: "giant", ac: { value: 11 }, hp: { value: 59 }, speed: "40 ft.", legendary_actions: [], reactions: [], traits: [], actions: [],
  abilities: { str: 19, dex: 8, con: 16, int: 5, wis: 7, cha: 7 }, skills: { Athletics: 6 },
};

/** V4-190 — le kobold : Dextérité 15 (+2), Sensibilité au soleil. */
const KOBOLD = { ...OGRE, size: "Small", creature_type: "dragon", abilities: { str: 7, dex: 15, con: 9, int: 8, wis: 7, cha: 8 }, skills: {}, traits: [{ name: "Sunlight Sensitivity", text: "" }] };

/** V4-198 — la mimique : Force 17 (+3), FP 2 → DD de lutte 13 ; son Adhérence impose le désavantage. */
const MIMIQUE = { ...OGRE, size: "Medium", creature_type: "monstrosity", challenge_rating: "2", abilities: { str: 17, dex: 12, con: 15, int: 5, wis: 13, cha: 8 }, skills: {}, traits: [{ name: "Adhesive", text: "The mimic adheres to anything that touches it. A Huge or smaller creature adhered to the mimic has the Grappled condition (escape DC 13). Ability checks made to escape this grapple have Disadvantage." }] };

let lignes: CombatParticipantRow[] = [];
const combat = { id: "c", campaign_id: "camp", status: "running", round: 2, turn_index: 1, session_id: null } as unknown as CombatRow;
let prises: { cibleId: string; sourceId: string; effetId: string }[] = [];
let de = 9; // nextInt(20) → 9 : le d20 fait 10.
let fenetre: "window" | "continue" | "mots" = "continue";
const patchs: { participantId: string; patch: { conditions?: string[] } }[] = [];
const supprimes: string[] = [];
const jets: PendingRoll[] = [];

vi.mock("@/src/server/repos/combats", () => ({ getCombatById: async () => combat, listCombatParticipants: async () => lignes }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) => (ids.includes("ogre") ? [{ entity_id: "ogre", data: OGRE }] : ids.includes("kobold") ? [{ entity_id: "kobold", data: KOBOLD }] : ids.includes("mimique") ? [{ entity_id: "mimique", data: MIMIQUE }] : []),
}));
vi.mock("@/src/server/repos/campaigns", () => ({ listCampaignCharacters: async () => [{ entity_id: "ysolde", is_pc: true, user_id: "u-y" }, { entity_id: "lyra", is_pc: true, user_id: "u-l" }] }));
/** V4-195 : les effets qui durent de l'ogre (Apaisement des émotions). */
let effetsDeLOgre: unknown[] = [];
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => effetsDeLOgre,
  deleteFeatureEffect: async (_s: unknown, id: string) => {
    supprimes.push(id);
  },
}));
/** Ysolde : Force +3, maîtrise +2 → DD de lutte 13. */
vi.mock("@/src/server/services/characterActions", () => ({ resolveCharacterActionContext: async () => ({ sheet: { abilities: { str: { mod: 3 } }, proficiencyBonus: 2 } }) }));
vi.mock("@/src/server/services/combats", () => ({
  checkCombatAccess: async () => "ok",
  getParticipantCharacteristics: async () => ({ kind: "none" }),
  journalCombatEvent: async () => undefined,
  patchCombatParticipant: async (_s: unknown, p: (typeof patchs)[number]) => {
    patchs.push(p);
    return null;
  },
}));
vi.mock("@/src/server/services/etatsPosesAvecSource", () => ({ empoignadesTenues: async () => prises }));
let desSuite: number[] = [];
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => (desSuite.length > 0 ? desSuite.shift()! : de) } }));
vi.mock("@/src/server/services/rollWindows", () => ({
  gatherReactors: async () => ({ candidates: [], meta: {}, ctx: { actors: {} }, teams: {}, spellSlots: {}, positions: {} }),
  nomsDesReactions: () => "Mots cinglants (Lyra)",
  interveneOnRoll: async (_s: unknown, p: { roll: PendingRoll }) => {
    jets.push(p.roll);
    if (fenetre === "window") return { kind: "window", windowId: "w" };
    // Une réaction jouée d'office qui ôte 4 au test.
    if (fenetre === "mots") return { kind: "continue", roll: { ...p.roll, total: p.roll.total - 4 }, automatic: [{ actorId: "lyra", ruleKey: "lore-cutting-words", activationId: "a" }] };
    return { kind: "continue", roll: p.roll, automatic: [] };
  },
}));

const { apercuDegagement, seDegagerALaTable, reprendreDegagementALaTable } = await import("./degagementALaTable");
const supabase = {} as SupabaseClient<Database>;
const base = { campaignId: "camp", combatId: "c", userId: "mj", participantId: "p-ogre", locale: "fr" as const };

beforeEach(() => {
  effetsDeLOgre = [];
  lignes = [ligne({ id: "p-ogre", entity_id: "ogre", label: "l'ogre", conditions: ["grappled"] }), ligne({ id: "p-ysolde", entity_id: "ysolde", label: "Ysolde", is_ally: true }), ligne({ id: "p-lyra", entity_id: "lyra", label: "Lyra", is_ally: true })];
  prises = [{ cibleId: "p-ogre", sourceId: "p-ysolde", effetId: "00000000-0000-4000-8000-000000000001" }];
  de = 9;
  desSuite = [];
  (combat as { lighting?: string | null }).lighting = null;
  fenetre = "continue";
  patchs.length = 0;
  supprimes.length = 0;
  jets.length = 0;
});

describe("V4-156 — un monstre se dégage d'une empoignade à la table", () => {
  it("l'aperçu : son meilleur test (Athlétisme +6) contre le DD de lutte de qui le tient (13)", async () => {
    expect(await apercuDegagement(supabase, base)).toEqual({ ok: true, apercu: { competence: "athletics", bonus: 6, dd: 13, agrippeur: "Ysolde" } });
  });

  it("refusé s'il n'est pas empoigné, ou si la prise n'a pas de source", async () => {
    lignes[0] = ligne({ id: "p-ogre", entity_id: "ogre", label: "l'ogre" });
    expect(await seDegagerALaTable(supabase, base)).toEqual({ ok: false, reason: "pas_empoigne" });
    lignes[0] = ligne({ id: "p-ogre", entity_id: "ogre", label: "l'ogre", conditions: ["grappled"] });
    prises = [];
    expect(await seDegagerALaTable(supabase, base)).toEqual({ ok: false, reason: "sans_agrippeur" });
  });

  it("réussi sans réaction : l'état et l'effet qui le tient partent", async () => {
    const r = await seDegagerALaTable(supabase, base);
    expect(r).toMatchObject({ ok: true, enAttente: false });
    expect(jets[0]).toMatchObject({ kind: "check", roller: "participant:p-ogre", total: 16, dc: 13 });
    expect(patchs).toEqual([expect.objectContaining({ participantId: "p-ogre", patch: { conditions: [] } })]);
    expect(supprimes).toEqual(["00000000-0000-4000-8000-000000000001"]);
    if (r.ok) expect(r.faits[0]).toContain("Athlétisme : 16 contre DD 13 — l'ogre se dégage");
  });

  it("réussi, une réaction possible : la fenêtre s'ouvre et la prise tient en attendant", async () => {
    fenetre = "window";
    const r = await seDegagerALaTable(supabase, base);
    expect(r).toMatchObject({ ok: true, enAttente: true });
    expect(patchs).toEqual([]);
    expect(supprimes).toEqual([]);
  });

  it("une réaction jouée d'office fait retomber le test sous le DD : la prise tient", async () => {
    de = 6; // d20 7 + 6 = 13, réussi ; −4 → 9
    fenetre = "mots";
    const r = await seDegagerALaTable(supabase, base);
    expect(r).toMatchObject({ ok: true, enAttente: false });
    expect(patchs).toEqual([]);
    if (r.ok) expect(r.faits.join(" ")).toContain("Mots cinglants (Lyra)");
  });

  it("raté : aucune fenêtre, la prise tient", async () => {
    de = 0; // d20 1 + 6 = 7
    const r = await seDegagerALaTable(supabase, base);
    expect(r).toMatchObject({ ok: true, enAttente: false });
    expect(jets).toEqual([]);
    expect(patchs).toEqual([]);
  });

  it("la reprise par le MJ : raté après les Mots cinglants, la prise tient ; réussi, il se dégage", async () => {
    const reprise = { campaignId: "camp", combatId: "c", participantId: "p-ogre", effetId: "00000000-0000-4000-8000-000000000001", phrase: "l'ogre tente de se dégager" };
    expect((await reprendreDegagementALaTable(supabase, { callerId: "mj", reussi: false, reprise }))[0]).toContain("la prise tient");
    expect(patchs).toEqual([]);
    await reprendreDegagementALaTable(supabase, { callerId: "mj", reussi: true, reprise });
    expect(patchs).toEqual([expect.objectContaining({ participantId: "p-ogre", patch: { conditions: [] } })]);
    expect(supprimes).toHaveLength(1);
  });
});

describe("V4-190 — la Sensibilité au soleil sur le test de dégagement", () => {
  beforeEach(() => {
    lignes = [ligne({ id: "p-kobold", entity_id: "kobold", label: "le kobold", conditions: ["grappled"] }), ligne({ id: "p-ysolde", entity_id: "ysolde", label: "Ysolde", is_ally: true })];
    prises = [{ cibleId: "p-kobold", sourceId: "p-ysolde", effetId: "00000000-0000-4000-8000-000000000002" }];
  });
  const kobold = { ...base, participantId: "p-kobold" };

  it("sous la pastille « Plein soleil », le kobold garde le pire dé : 3 + 2 contre DD 13, raté", async () => {
    (combat as { lighting?: string | null }).lighting = "sunlight";
    desSuite = [17, 2]; // 18 puis 3
    const r = await seDegagerALaTable(supabase, kobold);
    expect(r).toMatchObject({ ok: true, enAttente: false });
    expect(r.ok && r.faits[0]).toBe("le kobold tente de se dégager (prise de Ysolde) : Acrobaties en plein soleil (désavantage) : 5 contre DD 13 — raté.");
    expect(patchs).toHaveLength(0);
  });

  it("à l'ombre, le même dé le libère : 18 + 2", async () => {
    desSuite = [17, 2];
    const r = await seDegagerALaTable(supabase, kobold);
    expect(r.ok && r.faits[0]).toBe("le kobold tente de se dégager (prise de Ysolde) : Acrobaties : 20 contre DD 13 — le kobold se dégage : Ysolde ne le tient plus.");
  });
});

describe("V4-198 — la prise d'une mimique impose le désavantage au dégagement", () => {
  beforeEach(() => {
    lignes = [ligne({ id: "p-kobold", entity_id: "kobold", label: "le kobold", conditions: ["grappled"] }), ligne({ id: "p-mimique", entity_id: "mimique", label: "la mimique" })];
    prises = [{ cibleId: "p-kobold", sourceId: "p-mimique", effetId: "00000000-0000-4000-8000-000000000003" }];
  });

  it("le kobold garde le pire dé : 3 + 2 contre DD 13, raté, et la prise tient", async () => {
    desSuite = [17, 2];
    const r = await seDegagerALaTable(supabase, { ...base, participantId: "p-kobold" });
    expect(r.ok && r.faits[0]).toBe("le kobold tente de se dégager (prise de la mimique) : Acrobaties contre une prise qui colle (désavantage) : 5 contre DD 13 — raté.");
    expect(patchs).toHaveLength(0);
  });
});

describe("V4-195 — l'immunité d'un effet (Apaisement des émotions) sur le monstre qui se dégage", () => {
  const apaise = {
    id: "fx-calme",
    entity_id: null,
    combat_participant_id: "p-ogre",
    source_key: "calm-emotions",
    label: "Apaisement des émotions",
    modifiers: [{ target: "immune_condition.poisoned", op: "set", value: 1 }],
    duration: { remainingRounds: 10, untilTurnEnd: null, untilRest: false },
    payload: { effectId: "calm-emotions", activationId: "cast", source: "lyra", conditions: [], endsOn: [], concentration: true, tokenGrants: null, tokenUsesLeft: 0, startedRound: 1 },
  };

  it("un état qui pèse sur ses tests (Empoisonné) ; sous l'immunité qu'un effet lui donne, il ne pèse plus", async () => {
    lignes[0] = ligne({ id: "p-ogre", entity_id: "ogre", label: "l'ogre", conditions: ["grappled", "poisoned"] });
    desSuite = [9, 0];
    await seDegagerALaTable(supabase, base);
    expect(jets).toEqual([]); // 1 + 6 = 7 : raté avec le désavantage
    desSuite = [9, 0];
    effetsDeLOgre = [apaise];
    await seDegagerALaTable(supabase, base);
    expect(jets[0]).toMatchObject({ total: 16 });
  });
});
