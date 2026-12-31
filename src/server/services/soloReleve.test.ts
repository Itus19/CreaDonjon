import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";

/** ADR 0130 — La base est simulée : on vérifie ce que la relève écrit, et dans quel ordre. */

const etat = { echecs: 3, scene: null as SceneState | null, blocs: [{ id: "b1", block_type: "text", display: { label: "Description" } }] as unknown[] };
const faits: string[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/hautsFaitsDObjet", () => ({ hautsFaitsDuDefunt: async () => undefined }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w", mortDefinitive: false, sourceWorldId: null }) }));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ death_saves: { success: 0, fail: etat.echecs } }) }));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => etat.scene,
  putSceneState: async (_s: unknown, p: { state: SceneState }) => {
    faits.push(`scene:${p.state.releve ? "releve" : "?"}:${p.state.present.length}${p.state.heritage ? `:herite:${p.state.heritage.defuntId}:${p.state.heritage.lien}` : ""}${p.state.absence ? `:jour:${p.state.time.day}` : ""}`);
  },
}));
vi.mock("@/src/server/services/combats", () => ({
  endCombat: async (_s: unknown, p: { combatId: string }) => {
    faits.push(`combat:${p.combatId}`);
    if (etat.scene) etat.scene = { ...etat.scene, activeCombatId: null };
  },
}));
vi.mock("@/src/server/services/soloCompagnons", () => ({ listerCompagnons: async () => [{ id: "ami", nom: "Mira" }] }));
vi.mock("@/src/server/services/soloHeritage", () => ({ listerHeritiers: async () => [{ id: "fille", nom: "Isaure", lien: "enfant" }] }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "sess-2" }));
vi.mock("@/src/server/repos/sessions", () => ({
  getOpenSessionForCampaign: async () => ({ id: "sess" }),
  nextEventSeq: async () => 1,
  insertSessionEvent: async (_s: unknown, p: { sessionId: string; payload: { changes_text: string[] } }) => {
    faits.push(`fait:${p.sessionId}:${p.payload.changes_text[0]}`);
  },
  listJournalDUneVie: async () => [],
  endSession: async (_s: unknown, id: string) => {
    faits.push(`fin-session:${id}`);
  },
}));
vi.mock("@/src/server/repos/worlds", () => ({ getWorldById: async () => ({ slug: "anteau" }) }));
vi.mock("@/src/server/repos/entities", () => ({ getEntityById: async (_s: unknown, id: string) => ({ name: ({ l1: "La Halte", pj: "Aldric", ami: "Mira" } as Record<string, string>)[id] ?? "?" }) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksForEntity: async () => etat.blocs }));
vi.mock("@/src/server/services/blocks", () => ({ createBlock: async () => ({ ok: false, reason: "forbidden" }) }));
vi.mock("@/src/server/services/aiProposals", () => ({
  appendNoteSegment: async (_s: unknown, p: { blockId: string; text: string }) => {
    faits.push(`page:${p.blockId}:${p.text}`);
    return { ok: true };
  },
}));
vi.mock("@/src/server/repos/entityDiscoveries", () => ({
  deleteDiscoveriesForUser: async () => {
    faits.push("oubli");
    return 3;
  },
}));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ deleteFacetDiscoveriesForUser: async () => 0 }));
vi.mock("@/src/server/repos/campaigns", () => ({
  releaseClaimedCharacter: async (_s: unknown, p: { entityId: string }) => {
    faits.push(`lache:${p.entityId}`);
  },
  upsertCampaignCharacter: async (_s: unknown, p: { entityId: string; userId: string | null }) => {
    faits.push(`ouvert:${p.entityId}:${p.userId}`);
  },
}));

vi.mock("@/src/server/services/soloAnnees", () => ({
  laisserPasserLesAnnees: async (_s: unknown, p: { mois: number; scene: SceneState; epargnes: string[]; defuntId: string }) => {
    faits.push(`annees:${p.mois}:${p.defuntId}:${p.epargnes.join(",")}`);
    return { ...p.scene, time: { ...p.scene.time, day: p.scene.time.day + 360 }, absence: { mois: p.mois, faits: [] } };
  },
}));

const { passerLaMain } = await import("./soloReleve");
const supabase = {} as SupabaseClient<Database>;

beforeEach(() => {
  etat.echecs = 3;
  etat.scene = { ...emptyScene("l1", { day: 4, hour: 22, minute: 0 }), present: [{ entityId: "pnj", zone: "near" }], activeCombatId: "cb" };
  faits.length = 0;
});

describe("passerLaMain (ADR 0130)", () => {
  it("un personnage vivant ne passe pas la main", async () => {
    etat.echecs = 2;
    expect(await passerLaMain(supabase, { campaignId: "c", userId: "u", qui: { mode: "nouveau" } })).toEqual({ refus: "vivant" });
    expect(faits).toEqual([]);
  });

  it("clôt le combat, écrit la mort sur la page, vide la scène, ferme la session, oublie, puis lâche le défunt", async () => {
    expect(await passerLaMain(supabase, { campaignId: "c", userId: "u", qui: { mode: "nouveau" } })).toEqual({ ok: true, suite: "/m/anteau/joueur/nouveau-personnage" });
    expect(faits).toEqual(["combat:cb", "page:b1:A trouvé la mort le jour 4, à La Halte.", "scene:releve:0", "fin-session:sess", "oubli", "lache:pj"]);
  });

  it("2b : un compagnon reprend dans la scène, sans oubli ni ouverture, et sa fiche s'écrit à la création", async () => {
    etat.scene = { ...etat.scene!, present: [{ entityId: "ami", zone: "near" }, { entityId: "pnj", zone: "near" }] };
    const r = await passerLaMain(supabase, { campaignId: "c", userId: "u", qui: { mode: "compagnon", entityId: "ami" } });
    expect(r).toEqual({ ok: true, suite: "/m/anteau/joueur/nouveau-personnage?pj=ami" });
    expect(faits).toEqual([
      "combat:cb",
      "page:b1:A trouvé la mort le jour 4, à La Halte.",
      "scene:?:1",
      "fin-session:sess",
      "fait:sess-2:Mira reprend la route, là où Aldric a trouvé la mort.",
      "ouvert:ami:null",
      "lache:pj",
    ]);
  });

  it("2b : quelqu'un qui n'est pas un compagnon possible est refusé, sans rien écrire", async () => {
    expect(await passerLaMain(supabase, { campaignId: "c", userId: "u", qui: { mode: "compagnon", entityId: "pnj" } })).toEqual({ refus: "pas_compagnon" });
    expect(faits).toEqual([]);
  });

  it("2c : un parent du wiki hérite ; la scène garde la marque d'héritage, le parent devient un PJ ouvert", async () => {
    const r = await passerLaMain(supabase, { campaignId: "c", userId: "u", qui: { mode: "heritier", entityId: "fille" } });
    expect(r).toEqual({ ok: true, suite: "/m/anteau/joueur/nouveau-personnage?pj=fille" });
    expect(faits).toEqual(["combat:cb", "page:b1:A trouvé la mort le jour 4, à La Halte.", "scene:releve:0:herite:pj:null", "fin-session:sess", "oubli", "ouvert:fille:null", "lache:pj"]);
  });

  it("2c : un héritier à créer ne donne que son lien, et passe par la création", async () => {
    const r = await passerLaMain(supabase, { campaignId: "c", userId: "u", qui: { mode: "heritier", lien: "fratrie" } });
    expect(r).toEqual({ ok: true, suite: "/m/anteau/joueur/nouveau-personnage" });
    expect(faits).toContain("scene:releve:0:herite:pj:fratrie");
    expect(faits.some((f) => f.startsWith("ouvert:"))).toBe(false);
  });

  it("2c : une personne qui n'est pas parente du défunt est refusée, sans rien écrire", async () => {
    expect(await passerLaMain(supabase, { campaignId: "c", userId: "u", qui: { mode: "heritier", entityId: "pnj" } })).toEqual({ refus: "pas_heritier" });
    expect(faits).toEqual([]);
  });

  it("V3.2-158 : des années passent après la mort, puis la relève repart à la date nouvelle ; l'héritier choisi y survit", async () => {
    const r = await passerLaMain(supabase, { campaignId: "c", userId: "u", qui: { mode: "heritier", entityId: "fille" }, mois: 12 });
    expect(r).toEqual({ ok: true, suite: "/m/anteau/joueur/nouveau-personnage?pj=fille" });
    expect(faits).toEqual([
      "combat:cb",
      "page:b1:A trouvé la mort le jour 4, à La Halte.",
      "annees:12:pj:fille",
      "scene:releve:0:herite:pj:null:jour:364",
      "fin-session:sess",
      "oubli",
      "ouvert:fille:null",
      "lache:pj",
    ]);
  });

  it("V3.2-158 : sans durée, aucune année ne passe", async () => {
    await passerLaMain(supabase, { campaignId: "c", userId: "u", qui: { mode: "nouveau" } });
    expect(faits.some((f) => f.startsWith("annees:"))).toBe(false);
  });
});
