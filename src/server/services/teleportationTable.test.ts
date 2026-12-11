import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-147 (esquisse A) — Foulée brumeuse lancée depuis la fiche à la table :
 * l'annonce (portée signée si le jeton est sur le plan), puis le point choisi,
 * vérifié et écrit une seule fois. La base est simulée.
 */
vi.mock("server-only", () => ({}));
const CLE = { id: "k", secret: Buffer.alloc(32, 7) };
const COMBAT = "39335772-0a92-4ce8-befd-4a0e7eb42bb0";
const MOI = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const ENTITE = "3b241101-e2bb-4255-8caf-4136c566a962";
let mode = "table";
let resources: Record<string, number> = {};
let lignes: { id: string; entity_id: string | null; label: string; pos_x: number | null; pos_y: number | null }[] = [];
const ecrits: { vers: { x: number; y: number } }[] = [];
vi.mock("@/src/server/services/engineSigning", () => ({ engineSigningKeyFromEnv: () => CLE, readCombatParticipantsSigned: async () => lignes }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: async () => ({ mode }) }));
vi.mock("@/src/server/repos/combats", () => ({ getActiveCombatForCampaign: async () => ({ id: COMBAT, status: "running", lighting: "bright" }), listCombatParticipants: async () => lignes }));
vi.mock("@/src/server/services/combatPerception", () => ({ voitLePoint: async () => true }));
vi.mock("@/src/server/services/combatPositions", () => ({
  teleporterSurLePlan: async (_s: unknown, p: { vers: { x: number; y: number } }) => {
    ecrits.push({ vers: p.vers });
    return true;
  },
}));
vi.mock("@/src/server/services/runtimeState", () => ({
  getEntityRuntimeState: async () => ({ resources }),
  applyRuntimeStateChange: async (_s: unknown, p: { patch: { resources: Record<string, number> } }) => {
    resources = p.patch.resources;
  },
}));

const { annonceDeTeleportation, teleporterParLeJeton } = await import("./teleportationTable");
const { signerTeleport } = await import("./jetonsDeDeplacement");
const supabase = {} as SupabaseClient<Database>;
const fiche = {} as never;
const annoncer = () => annonceDeTeleportation(supabase, { campaignId: "c", entityId: ENTITE, entityName: "Aria", cause: "Foulée brumeuse", porteeM: 9, decrit: false, compagnons: 0, callerIsGm: false });
const poser = (jeton: string, destination: { x: number; y: number }) => teleporterParLeJeton(supabase, { campaignId: "c", entityId: ENTITE, jeton, destination, fiche, callerIsGm: false, userId: "u", locale: "fr" });

beforeEach(() => {
  mode = "table";
  resources = {};
  ecrits.length = 0;
  lignes = [
    { id: MOI, entity_id: ENTITE, label: "Aria", pos_x: 0, pos_y: 0 },
    { id: "g", entity_id: null, label: "Gobelin", pos_x: 3, pos_y: 0 },
  ];
});

describe("V4-147 — la téléportation d'un sort lancé depuis la fiche, à la table", () => {
  it("le jeton sur le plan : l'annonce porte la pose signée", async () => {
    const a = await annoncer();
    expect(a).toMatchObject({ cause: "Foulée brumeuse", cible: "Aria", metres: 9, sens: "teleporter", pose: { participantId: MOI, porteeM: 9 } });
  });

  it("sans jeton sur le plan : l'annonce seule ; en solo : rien", async () => {
    lignes = lignes.map((l) => ({ ...l, pos_x: null, pos_y: null }));
    expect((await annoncer())?.pose).toBeUndefined();
    mode = "solo";
    expect(await annoncer()).toBeNull();
  });

  it("le point choisi s'écrit une fois ; rejoué, refusé", async () => {
    const a = await annoncer();
    expect(await poser(a!.pose!.jeton, { x: 6, y: 0 })).toEqual({ ok: true });
    expect(ecrits).toEqual([{ vers: { x: 6, y: 0 } }]);
    expect(await poser(a!.pose!.jeton, { x: 7, y: 0 })).toEqual({ ok: false, reason: "used" });
  });

  it("trop loin, ou sur le gobelin : refusé sans rien écrire ni consommer", async () => {
    const a = await annoncer();
    expect(await poser(a!.pose!.jeton, { x: 12, y: 0 })).toEqual({ ok: false, reason: "too_far" });
    expect(await poser(a!.pose!.jeton, { x: 3, y: 0 })).toEqual({ ok: false, reason: "occupied" });
    expect(ecrits).toHaveLength(0);
    expect(resources).toEqual({});
  });

  it("une autre créature (aptitude qui la déplace) : sa place s'écrit, la distance part de son jeton", async () => {
    const tp = signerTeleport({ combatId: COMBAT, participantId: "c0a80101-0000-4000-8000-000000000001", entityId: ENTITE, porteeM: 9, decrit: false }, CLE);
    lignes.push({ id: "c0a80101-0000-4000-8000-000000000001", entity_id: null, label: "Loup", pos_x: 20, pos_y: 0 });
    expect(await poser(tp, { x: 26, y: 0 })).toEqual({ ok: true });
    expect(ecrits).toEqual([{ vers: { x: 26, y: 0 } }]);
  });

  it("un jeton forgé ou pour une autre entité : refusé", async () => {
    expect(await poser("abc.def", { x: 6, y: 0 })).toEqual({ ok: false, reason: "invalid_token" });
  });
});
