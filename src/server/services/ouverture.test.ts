import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";

/** V3.2-93 — La base et la narration sont simulées : l'ouverture pose la scène, écrit le premier tour, et la narration reçoit ces faits. */

const etat = { scene: null as SceneState | null, lieux: [{ id: "l1", name: "Gué-aux-Corbeaux" }] as { id: string; name: string }[] };
const ecrits: { scenes: SceneState[]; evenements: Record<string, unknown>[]; narrations: { facts: string[]; fromEventId: string }[]; crees: string[] } = {
  scenes: [],
  evenements: [],
  narrations: [],
  crees: [],
};

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => etat.scene,
  putSceneState: async (_s: unknown, p: { state: SceneState }) => {
    ecrits.scenes.push(p.state);
  },
}));
vi.mock("@/src/server/repos/sessions", () => ({
  nextEventSeq: async () => 1,
  insertSessionEvent: async (_s: unknown, p: { payload: Record<string, unknown> }) => {
    ecrits.evenements.push(p.payload);
    return { id: "ouv" };
  },
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "sess" }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 4242 }));
vi.mock("@/src/server/services/entities", () => ({
  createEntity: async (_s: unknown, p: { name: string }) => {
    ecrits.crees.push(p.name);
    return { id: "neuf", name: p.name };
  },
}));
vi.mock("@/src/server/services/soloScene", () => ({
  listSceneChoices: async () => ({ locations: etat.lieux, candidates: [] }),
  // Comme le vrai : une scène existante garde son heure en changeant de lieu.
  setScene: async (_s: unknown, p: { locationId: string }) => (etat.scene ? { ...etat.scene, locationId: p.locationId } : emptyScene(p.locationId)),
}));
vi.mock("@/src/server/services/soloHeritage", () => ({
  recevoirHeritage: async (_s: unknown, p: { defuntId: string; heritierId: string; lien: string | null }) => [`${p.heritierId} hérite de ${p.defuntId} (${p.lien}).`],
}));
vi.mock("@/src/server/ai/soloNarration", () => ({
  narrerTourSoloSansFaillir: async (_s: unknown, p: { facts: string[]; fromEventId: string }) => {
    ecrits.narrations.push({ facts: p.facts, fromEventId: p.fromEventId });
    return { ok: true, text: "Le soir tombe sur le gué…" };
  },
}));

const { ouvrirLaPartie } = await import("./ouverture");
const supabase = {} as SupabaseClient<Database>;
const base = { worldId: "w", campaignId: "c", userId: "u", playerEntityId: "pj" };

beforeEach(() => {
  etat.scene = null;
  etat.lieux = [{ id: "l1", name: "Gué-aux-Corbeaux" }];
  ecrits.scenes = [];
  ecrits.evenements = [];
  ecrits.narrations = [];
  ecrits.crees = [];
});

describe("ouvrirLaPartie", () => {
  it("le premier tour porte le lieu, l'heure et l'accroche, et la narration reçoit ces faits", async () => {
    const r = await ouvrirLaPartie(supabase, { ...base, lieuId: "l1", moment: "soir", accrocheId: "arrivee" });
    expect(r).toEqual({ ok: true, narree: true });
    expect(ecrits.scenes.at(-1)?.time).toEqual({ day: 1, hour: 19, minute: 0 });
    const ouverture = ecrits.evenements[0] as { source: string; opening: unknown; changes_text: string[] };
    expect(ouverture.source).toBe("opening");
    expect(ouverture.opening).toEqual({ location_id: "l1", location_name: "Gué-aux-Corbeaux", hour: 19, hook: "arrivee", after_absence: false });
    expect(ouverture.changes_text.join(" ")).toMatch(/Gué-aux-Corbeaux.*19 h/);
    expect(ouverture.changes_text.join(" ")).toContain("Arrivée en ville");
    expect(ecrits.narrations).toEqual([{ facts: ouverture.changes_text, fromEventId: "ouv" }]);
  });

  it("une partie déjà ouverte ne se rouvre pas", async () => {
    etat.scene = emptyScene("l1");
    expect(await ouvrirLaPartie(supabase, { ...base, lieuId: null, moment: "accroche", accrocheId: null })).toEqual({ error: "deja_ouverte" });
    expect(ecrits.evenements).toHaveLength(0);
  });

  it("ADR 0130 : après une mort, la relève s'ouvre le lendemain à l'heure de l'accroche, et la scène perd sa marque", async () => {
    etat.scene = { ...emptyScene("l1", { day: 4, hour: 22, minute: 30 }), releve: true };
    const r = await ouvrirLaPartie(supabase, { ...base, lieuId: "l1", moment: "matin", accrocheId: null });
    expect(r).toEqual({ ok: true, narree: true });
    const posee = ecrits.scenes.at(-1);
    expect(posee?.time.day).toBe(5);
    expect(posee?.time.hour).toBeGreaterThanOrEqual(5);
    expect(posee?.releve).toBeUndefined();
  });

  it("ADR 0130 (2c) : un héritage se reçoit à l'ouverture ; la narration le sait et la scène perd la marque", async () => {
    etat.scene = { ...emptyScene("l1", { day: 4, hour: 22, minute: 30 }), releve: true, heritage: { defuntId: "aldric", lien: "enfant" } };
    await ouvrirLaPartie(supabase, { ...base, lieuId: "l1", moment: "matin", accrocheId: null });
    expect(ecrits.scenes.at(-1)?.heritage).toBeUndefined();
    expect(ecrits.narrations[0]?.facts).toContain("pj hérite de aldric (enfant).");
  });

  it("un monde vierge reçoit un lieu pour que la scène ait où se tenir", async () => {
    etat.lieux = [];
    const r = await ouvrirLaPartie(supabase, { ...base, lieuId: null, moment: "matin", accrocheId: null });
    expect(r).toEqual({ ok: true, narree: true });
    expect(ecrits.crees).toEqual(["Le Carrefour"]);
  });

  it("un lieu qui n'est pas du monde est refusé", async () => {
    expect(await ouvrirLaPartie(supabase, { ...base, lieuId: "ailleurs", moment: "matin", accrocheId: null })).toEqual({ error: "lieu_inconnu" });
  });
});
