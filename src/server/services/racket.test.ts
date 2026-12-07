import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, enterScene, type SceneState } from "@/src/core/rules/scene";
import type { Voyage } from "@/src/core/voyage/route";

/** V3.2-234 — la base est simulée : la bourse, la scène, le combat ouvert. */
const base = { scene: emptyScene("route") as SceneState, bourse: 0, paye: [] as number[], combat: [] as string[][] };
const B1 = "00000000-0000-4000-8000-000000000001";
const B2 = "00000000-0000-4000-8000-000000000002";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => base.scene,
  putSceneState: async (_s: unknown, p: { state: SceneState }) => {
    base.scene = p.state;
  },
}));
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

const { repondreAuRacket } = await import("./racket");
const supabase = {} as SupabaseClient<Database>;

function enRacket(humeur: { cruaute: number; determination: number }): SceneState {
  let scene = emptyScene("route");
  scene = enterScene(enterScene(scene, { entityId: B1, zone: "far" }), { entityId: B2, zone: "far" });
  const voyage = { originSiteId: "a", destinationSiteId: "b", destinationName: "Ostral", moyen: "pied", troncons: [], index: 0, kmFaits: 0, minutesCeJour: 0, derniereMarche: null, arret: "imprevu", racket: { ...humeur, creatures: [B1, B2], noms: ["Bandit", "Brute"] } } as unknown as Voyage;
  return { ...scene, voyage };
}
const p = (scene: SceneState, text: string, de = 10) => ({ scene, text, campaignId: "c", callerId: "u", pcEntityId: "pj", locale: "fr" as const, jetDeCompetence: () => de });

beforeEach(() => {
  base.bourse = 0;
  base.paye = [];
  base.combat = [];
});

describe("V3.2-234 — répondre aux brigands", () => {
  it("payer : la part exigée quitte la bourse, la bande s'en va", async () => {
    base.scene = enRacket({ cruaute: 50, determination: 50 });
    base.bourse = 10;
    const issue = await repondreAuRacket(supabase, p(base.scene, "je leur donne ma bourse"));
    expect(base.paye).toEqual([500]);
    expect(issue?.combat).toBe(false);
    expect(base.scene.voyage?.racket).toBeUndefined();
    expect(base.scene.present.map((x) => x.entityId)).not.toContain(B1);
  });

  it("refuser devant une bande déterminée : le combat", async () => {
    base.scene = enRacket({ cruaute: 30, determination: 80 });
    const issue = await repondreAuRacket(supabase, p(base.scene, "je refuse"));
    expect(issue?.combat).toBe(true);
    expect(base.combat).toEqual([[B1, B2]]);
  });

  it("refuser devant une bande hésitante : elle recule si l'Intimidation passe", async () => {
    base.scene = enRacket({ cruaute: 30, determination: 30 });
    const recule = await repondreAuRacket(supabase, p(base.scene, "je force le passage", 15));
    expect(recule?.faits[0]).toContain("DD 13, réussi");
    expect(base.combat).toEqual([]);
    base.scene = enRacket({ cruaute: 30, determination: 30 });
    const rate = await repondreAuRacket(supabase, p(base.scene, "je force le passage", 5));
    expect(rate?.combat).toBe(true);
  });

  it("une bourse vide vaut un refus ; parlementer n'y répond pas", async () => {
    base.scene = enRacket({ cruaute: 30, determination: 80 });
    expect(await repondreAuRacket(supabase, p(base.scene, "je demande au chef son nom"))).toBeNull();
    const issue = await repondreAuRacket(supabase, p(base.scene, "je paie"));
    expect(issue?.faits[0]).toContain("Sa bourse est vide");
    expect(issue?.combat).toBe(true);
  });
});
