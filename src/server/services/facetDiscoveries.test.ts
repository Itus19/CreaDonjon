import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** V3.2-87 — À une table, la vue d'un PNJ vient de la base (`npc_player_view`), déjà filtrée ; les blocs ne sont pas lus. */

let rpc: () => Promise<unknown> = async () => null;
let blocsLus = 0;
let sources: { facet: string; kind: string | null; what: string | null }[] = [];
let blocsPsyche: unknown[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({
  rpcNpcPlayerView: () => rpc(),
  listFacetDiscoveries: async () => new Map(),
  insertFacetDiscoveries: async () => undefined,
  listFacetSources: async () => sources,
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, _ids: string[], types: string[]) => {
    blocsLus++;
    return types.includes("personality") ? blocsPsyche : [];
  },
}));
let souvenirs: unknown[] = [];
let pairesLues: { sourceEntityId: string; targetEntityId: string }[] = [];
vi.mock("@/src/server/repos/campaigns", () => ({ getClaimedCharacterEntityId: async () => "pj" }));
vi.mock("@/src/server/repos/psyche", () => ({
  listAttitudeEvents: async (_s: unknown, p: { sourceEntityId: string; targetEntityId: string }) => {
    pairesLues.push(p);
    return souvenirs;
  },
}));
vi.mock("@/src/server/services/referenceChips", () => ({ resolveBlockReferences: async () => [] }));
vi.mock("@/src/server/repos/worlds", () => ({ getWorldDefaultRulesetId: async () => "rs" }));
vi.mock("@/src/server/services/resolvedRuleset", () => ({
  resolveEquipmentData: async (_s: unknown, _r: string, keys: string[]) => ({
    armor: Object.fromEntries(
      keys.map((k) => [
        k,
        k === "chain-mail" ? { category: "Heavy", base: 16, dexBonus: false } : k === "shield" ? { category: "Shield", base: 2, dexBonus: false } : null,
      ])
    ),
    weapon: {},
    weight: {},
    cost: {},
  }),
}));

const { readNpcDisplayView, readNpcPsycheView } = await import("./facetDiscoveries");
const supabase = {} as SupabaseClient<Database>;
const base = { campaignId: "c", entityId: "mabelle", userId: "u", world: { id: "w", slug: "m" }, locale: "fr" as const, atTable: true };

beforeEach(() => {
  blocsLus = 0;
  souvenirs = [];
  pairesLues = [];
});

describe("readNpcDisplayView à table — V3.2-87", () => {
  it("la CA découverte par la table, et rien d'autre de la fiche", async () => {
    rpc = async () => ({ sheet: { abilities: {}, ac: 11, actions: [], traits: [] }, gear: null });
    const vue = await readNpcDisplayView(supabase, base);
    expect(vue).toMatchObject({ acText: "11", abilities: {}, actions: [], items: [], hasSheet: true, hasGear: false });
    expect(vue).not.toHaveProperty("hp");
    expect(blocsLus).toBe(0);
  });

  it("hors de la partie, la base rend null : aucune vue", async () => {
    rpc = async () => null;
    expect(await readNpcDisplayView(supabase, base)).toBeNull();
  });

  it("une erreur de la base (migration pas encore appliquée) ne casse pas la page", async () => {
    rpc = async () => {
      throw new Error("function npc_player_view does not exist");
    };
    const erreurs = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await readNpcDisplayView(supabase, base)).toBeNull();
    expect(erreurs).toHaveBeenCalled();
    erreurs.mockRestore();
  });
});

describe("readNpcDisplayView — V3.2-62", () => {
  it("garde en cotte de mailles et bouclier : « CA 18 », sans jet ; jamais de PV", async () => {
    rpc = async () => ({
      sheet: { abilities: {}, hp: 22, actions: [], traits: [] },
      gear: {
        items: [
          { id: "a", qty: 1, equipped: true, ref: { kind: "rule", key: "chain-mail" } },
          { id: "b", qty: 1, equipped: true, ref: { kind: "rule", key: "shield" } },
          { id: "c", qty: 1, equipped: false, ref: { kind: "rule", key: "plate" } },
        ],
      },
    });
    const vue = await readNpcDisplayView(supabase, base);
    expect(vue?.acText).toBe("18");
    expect(JSON.stringify(vue)).not.toMatch(/"hp"|22/);
  });

  it("ni armure vue ni CA découverte : pas de CA du tout", async () => {
    rpc = async () => ({ sheet: { abilities: { dex: 14 }, actions: [], traits: [] }, gear: null });
    const vue = await readNpcDisplayView(supabase, base);
    expect(vue && "acText" in vue).toBe(false);
  });
});

describe("readNpcPsycheView — V3.2-63", () => {
  const perso = { __v: 1, poles: [{ key: "empathy_hardness", value: -60 }], aspirations: [{ id: "asp-1", text: "Venger son frère", horizon: "life", intensity: 3, visibility: { level: "gm", scopeId: null } }] };

  it("rien de découvert : rien, sans lire les blocs", async () => {
    sources = [{ facet: "ability:str", kind: "roll", what: "Force" }];
    blocsPsyche = [{ entity_id: "mabelle", block_type: "personality", data: perso }];
    expect(await readNpcPsycheView(supabase, { campaignId: "c", entityId: "mabelle", userId: "u" })).toBeNull();
    expect(blocsLus).toBe(0);
  });

  it("une aspiration découverte, avec comment tu le sais ; rien d'autre ne part", async () => {
    sources = [{ facet: "aspiration:asp-1", kind: "roll", what: "Sagesse (Perspicacité)" }];
    blocsPsyche = [{ entity_id: "mabelle", block_type: "personality", data: perso }];
    const vue = await readNpcPsycheView(supabase, { campaignId: "c", entityId: "mabelle", userId: "u" });
    expect(vue?.aspirations).toEqual([{ id: "asp-1", texte: "Venger son frère", source: "Jet réussi : Sagesse (Perspicacité)" }]);
    expect(JSON.stringify(vue)).not.toMatch(/Dureté/);
  });
});

describe("readNpcPsycheView — V3.2-154, ce qui a changé son attitude", () => {
  it("seulement les souvenirs nés d'un geste du personnage vu par ce PNJ, sans lire les blocs s'il n'y a qu'eux", async () => {
    sources = [];
    souvenirs = [
      { summary: "Tu lui as rendu sa bourse", origin: "ai", session_event_id: "t1", deltas: { friendship_hostility: 5 } },
      { summary: "Le MJ l'a décidé", origin: "gm", session_event_id: null, deltas: { friendship_hostility: -20 } },
      { summary: "Se met à feindre", origin: "ai", session_event_id: "t2", deltas: {} },
    ];
    const vue = await readNpcPsycheView(supabase, { campaignId: "c", entityId: "mabelle", userId: "u" });
    expect(pairesLues).toEqual([{ campaignId: "c", sourceEntityId: "mabelle", targetEntityId: "pj" }]);
    expect(vue?.attitude).toEqual([{ texte: "Tu lui as rendu sa bourse", source: "Tu étais là, sous ses yeux" }]);
    expect(JSON.stringify(vue)).not.toMatch(/MJ|feindre|friendship/);
    expect(blocsLus).toBe(0);
  });
});
