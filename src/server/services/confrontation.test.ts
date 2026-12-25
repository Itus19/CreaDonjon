import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, enterScene, type SceneState } from "@/src/core/rules/scene";

/** V4-237 — la base est simulée : la bourse, la scène, la réponse notée, le passage forcé, le combat. */
const base = { scene: emptyScene("lieu") as SceneState, bourse: 0, paye: [] as number[], combat: [] as string[][], notes: [] as unknown[], passages: 0 };
const P = "00000000-0000-4000-8000-000000000001";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => base.scene,
  putSceneState: async (_s: unknown, p: { state: SceneState }) => {
    base.scene = p.state;
  },
}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => [{ id: P, name: "Hald" }] }));
vi.mock("@/src/server/services/inventoryActions", () => ({
  readInventorySnapshot: async () => ({ currency: { pp: 0, gp: base.bourse, ep: 0, sp: 0, cp: 0 } }),
  changeCurrency: async (_s: unknown, q: { delta: { cp?: number } }) => {
    base.paye.push(-(q.delta.cp ?? 0));
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/currencySystem", () => ({ readCurrencySystemForEntity: async () => undefined }));
vi.mock("@/src/server/services/embuscade", () => ({
  ouvrirLeCombat: async (_s: unknown, q: { creatures: string[] }) => {
    base.combat.push(q.creatures);
    return { faits: ["Le combat commence."], combat: true };
  },
}));
vi.mock("@/src/server/services/intrigues", () => ({
  weekOfDay: (day: number) => Math.floor(day / 7),
  noterLaReponseALaFace: async (_s: unknown, q: { answer: unknown }) => {
    base.notes.push(q.answer);
    return true;
  },
  faireVivreLesIntrigues: async (_s: unknown, q: { scene: SceneState; faits?: string[] }) => {
    base.passages++;
    q.faits?.push("L'affaire est close.");
    return q.scene;
  },
}));

const { repondreALaConfrontation } = await import("./confrontation");
const supabase = {} as SupabaseClient<Database>;

function enFace(sorte: "demande" | "embuscade" | "chantage", prixCp: number | null = 3000, accepteLArgent = true): SceneState {
  const scene = enterScene({ ...emptyScene("lieu"), locationId: "taverne" }, { entityId: P, zone: "near" });
  return { ...scene, confrontation: { blockId: "b1", porteurId: P, sorte, prixCp, accepteLArgent, locationId: "taverne" } };
}
const p = (scene: SceneState, text: string, opts: { enAttente?: boolean; de?: number; perception?: number } = {}) => ({
  scene,
  enAttente: opts.enAttente ?? true,
  text,
  campaignId: "c",
  worldId: "w",
  callerId: "u",
  pcEntityId: "pj",
  locale: "fr" as const,
  sessionId: "s",
  perceptionPassive: opts.perception ?? 10,
  jetDeCompetence: () => opts.de ?? 10,
});

beforeEach(() => {
  base.bourse = 0;
  base.paye = [];
  base.combat = [];
  base.notes = [];
  base.passages = 0;
});

describe("V4-237 — répondre à qui vient pour un tort", () => {
  it("une face tendue ce tour-ci attend le tour suivant", async () => {
    base.scene = enFace("demande");
    expect(await repondreALaConfrontation(supabase, p(base.scene, "je paie", { enAttente: false }))).toBeNull();
    expect(base.notes).toEqual([]);
  });

  it("payer : le prix quitte la bourse, la réponse est notée et dénouée", async () => {
    base.scene = enFace("demande");
    base.bourse = 50;
    const issue = await repondreALaConfrontation(supabase, p(base.scene, "Je paie ce qu'il demande."));
    expect(base.paye).toEqual([3000]);
    expect(base.notes).toEqual([{ geste: "reparer", week: 0, paye: true }]);
    expect(base.passages).toBe(1);
    expect(base.scene.confrontation).toBeUndefined();
    expect(issue?.faits).toContain("L'affaire est close.");
  });

  it("une bourse trop maigre ne note rien : la face attend", async () => {
    base.scene = enFace("demande");
    base.bourse = 5;
    const issue = await repondreALaConfrontation(supabase, p(base.scene, "je paie"));
    expect(base.paye).toEqual([]);
    expect(base.notes).toEqual([]);
    expect(base.scene.confrontation).toBeDefined();
    expect(issue?.faits[0]).toMatch(/ne contient pas/);
  });

  it("un porteur qui refuse l'argent : payer ne débite rien et se note impayé", async () => {
    base.scene = enFace("demande", 3000, false);
    base.bourse = 50;
    await repondreALaConfrontation(supabase, p(base.scene, "je paie"));
    expect(base.paye).toEqual([]);
    expect(base.notes).toEqual([{ geste: "reparer", week: 0, paye: false }]);
  });

  it("mentir : Tromperie lancée par le serveur contre DD 12", async () => {
    base.scene = enFace("demande");
    const issue = await repondreALaConfrontation(supabase, p(base.scene, "Ce n'était pas moi.", { de: 14 }));
    expect(base.notes).toEqual([{ geste: "mentir", week: 0, reussi: true }]);
    expect(issue?.faits[0]).toBe("Tromperie 14 contre DD 12, réussi.");
  });

  it("on ne ment pas au maître chanteur : c'est un refus", async () => {
    base.scene = enFace("chantage");
    await repondreALaConfrontation(supabase, p(base.scene, "je nie tout"));
    expect(base.notes).toEqual([{ geste: "refuser", week: 0 }]);
  });

  it("quitter le lieu sans répondre, c'est se dérober", async () => {
    base.scene = { ...enFace("demande"), locationId: "rue" };
    await repondreALaConfrontation(supabase, p(base.scene, "je marche"));
    expect(base.notes).toEqual([{ geste: "fuir", week: 0 }]);
  });

  it("attaquer : le combat s'ouvre contre le porteur", async () => {
    base.scene = enFace("demande");
    const issue = await repondreALaConfrontation(supabase, p(base.scene, "j'attaque"));
    expect(issue?.combat).toBe(true);
    expect(base.combat).toEqual([[P]]);
    expect(base.notes).toEqual([{ geste: "attaquer", week: 0 }]);
  });

  it("l'embuscade n'attend pas : le combat s'ouvre dès le tour où elle est tendue", async () => {
    base.scene = enFace("embuscade", null);
    const issue = await repondreALaConfrontation(supabase, p(base.scene, "je bois ma bière", { enAttente: false, perception: 15 }));
    expect(issue?.combat).toBe(true);
    expect(issue?.faits[0]).toMatch(/vu venir/);
    expect(base.scene.confrontation).toBeUndefined();
  });

  it("une phrase qui n'y répond pas : rien ne change", async () => {
    base.scene = enFace("demande");
    expect(await repondreALaConfrontation(supabase, p(base.scene, "je regarde autour de moi"))).toBeNull();
    expect(base.scene.confrontation).toBeDefined();
  });
});
