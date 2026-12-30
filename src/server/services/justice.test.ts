import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SceneState } from "@/src/core/rules/scene";
import type { Mores } from "@/src/core/worldgen/moeurs";
import { DELITS_DE_LOI } from "@/src/core/worldgen/loi";
import type { Affaire } from "@/src/core/reputation/justice";
import type { ActeVu } from "./justice";

vi.mock("server-only", () => ({}));
let de = 0;
let bourse = 5_000;
const debits: number[] = [];
let sac: object[] = [];
const saisies: string[] = [];
const hautsFaits = vi.fn(async () => 1);
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: hautsFaits }));
const revele = vi.fn(async (_s: unknown, p: { facets: string[] }) => ({ revealed: p.facets }));
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => de } }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ revealFacets: revele }));
vi.mock("@/src/server/services/currencySystem", async () => ({ readCurrencySystemForEntity: async () => (await import("@/src/core/rules/currency")).DEFAULT_CURRENCY_SYSTEM }));
vi.mock("@/src/server/services/inventoryActions", () => ({
  readInventorySnapshot: async () => ({ currency: { cp: bourse }, items: sac }),
  applyTrade: async (_s: unknown, p: { trade: { give: { itemId: string; qty: number }[] } }) => (saisies.push(...p.trade.give.map((g) => `${g.itemId} ${g.qty}`)), { item: null }),
  changeCurrency: async (_s: unknown, p: { delta: { cp: number } }) => {
    debits.push(p.delta.cp);
    return {};
  },
}));

const { jugerLesActes, prisALaPorte, risqueDuTrafic, suivreLaJustice } = await import("./justice");

const DURES: Mores = [-8, -9, 0, 8, 2, 3];
const LIBRES: Mores = [8, 9, 6, -8, 0, 0];
const QUI = { campaignId: "c", pcEntityId: "pj", sessionEventId: "tour" };
const VOL: ActeVu = { kind: "vol", gravity: "notable", temoins: 2 };

function scene(mores: Mores, p: { justice?: Record<string, Affaire>; lieu?: string; heure?: number; combat?: string } = {}): SceneState {
  return {
    locationId: p.lieu ?? "taverne",
    time: { day: 10, hour: p.heure ?? 12, minute: 0 },
    present: [],
    sketches: [],
    activeCombatId: p.combat ?? null,
    ...(p.justice ? { justice: p.justice } : {}),
    life: {
      locationId: p.lieu ?? "taverne",
      placeType: "tavern",
      cityId: "ville",
      workers: [],
      agenda: [],
      regime: null,
      computed: [],
      news: [],
      settlement: { __v: 1, seed: 7, population: 5_000, zone: "bourg", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [], history_present: { stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0, mores } },
    },
  } as unknown as SceneState;
}
const suivre = (s: SceneState, texte: string) => suivreLaJustice({} as never, { ...QUI, scene: s, texte, callerId: "u" });

beforeEach(() => {
  de = 0;
  bourse = 5_000;
  debits.length = 0;
  revele.mockClear();
  hautsFaits.mockClear();
  sac = [];
  saisies.length = 0;
});

describe("jugerLesActes — V4-47", () => {
  it("le même vol vu n'a pas la même suite dans deux villes de mœurs opposées, et la loi s'apprend", async () => {
    const dure = await jugerLesActes({} as never, { ...QUI, scene: scene(DURES), actes: [VOL] });
    const libre = await jugerLesActes({} as never, { ...QUI, scene: scene(LIBRES), actes: [VOL] });
    expect(dure.justice?.ville).toMatchObject({ delit: "theft", peine: "jail", statut: "attendue" });
    expect(libre.justice?.ville).toMatchObject({ delit: "theft", peine: "fine", statut: "attendue" });
    expect(revele).toHaveBeenCalledWith(expect.anything(), { campaignId: "c", entityId: "ville", facets: ["law:theft"], sourceEventId: "tour" });
  });

  it("la garde ne vient pas, ou personne n'a vu : la scène ne change pas et rien ne s'écrit", async () => {
    const s = scene(DURES);
    de = 999;
    expect(await jugerLesActes({} as never, { ...QUI, scene: s, actes: [VOL] })).toBe(s);
    de = 0;
    expect(await jugerLesActes({} as never, { ...QUI, scene: s, actes: [{ ...VOL, temoins: 0 }] })).toBe(s);
    expect(revele).not.toHaveBeenCalled();
  });
});

describe("suivreLaJustice — V4-47", () => {
  it("la garde pose l'affaire, attend, puis encaisse l'amende", async () => {
    const jugee = await jugerLesActes({} as never, { ...QUI, scene: scene(LIBRES), actes: [VOL] });
    const posee = await suivre(jugee, "Je finis mon verre.");
    expect(posee.faits[0]).toMatch(/^La garde se présente au personnage pour le vol : .* d'amende/);
    expect((await suivre(posee.scene, "Je demande qui m'accuse.")).faits).toEqual([]);
    const payee = await suivre(posee.scene, "Je paie l'amende.");
    expect(payee.scene.justice).toBeUndefined();
    expect(debits).toEqual([-posee.scene.justice!.ville!.montantCp]);
    expect(payee.faits[0]).toContain("l'affaire est close");
  });

  it("rien ne se dit pendant un combat", async () => {
    const jugee = await jugerLesActes({} as never, { ...QUI, scene: scene(DURES, { combat: "cb" }), actes: [VOL] });
    expect(await suivre(jugee, "Je frappe encore.")).toEqual({ scene: jugee, faits: [] });
  });

  it("une affaire laissée dans une autre ville devient une recherche", async () => {
    const a: Affaire = { delit: "theft", peine: "jail", montantCp: 1_000, statut: "posee", depuis: 100, lieuId: "auberge" };
    const { scene: apres, faits } = await suivre(scene(LIBRES, { justice: { ailleurs: a } }), "Je regarde autour de moi.");
    expect(apres.justice?.ailleurs?.statut).toBe("recherchee");
    expect(faits).toEqual([]);
  });

  it("demander la loi l'apprend, une seule fois", async () => {
    const { faits } = await suivre(scene(DURES), "Je demande à l'aubergiste quelles sont les lois ici.");
    expect(faits[0]).toContain("On y met au cachot pour");
    expect(revele.mock.calls[0]![1].facets).toHaveLength(DELITS_DE_LOI.length); // les délits de coutume tolérés n'existent pas dans cette ville (V4-270)
    // V4-87 : et ce que l'État règle du commerce, quand il règle quelque chose.
    const reglee = scene(DURES);
    reglee.life!.settlement = { ...reglee.life!.settlement, policies: [{ policy: "monopoly", family: "salt" }] };
    expect((await suivre(reglee, "Quelles sont les lois ici ?")).faits[1]).toContain("Monopole du sel : une seule maison");
    revele.mockResolvedValueOnce({ revealed: [] });
    expect((await suivre(scene(DURES), "Quelles sont les lois ici ?")).faits).toEqual([]);
  });
});

describe("la contrebande — V4-88", () => {
  const ou = { worldId: "w", campaignId: "c", sessionEventId: "tour", callerId: "u", pcEntityId: "pj", pcName: "Edran", placeId: "taverne", hour: 252, presentIds: [], anonymousWitnesses: 0 };

  it("un échange vu : une peine de la loi du lieu, et une trace dans la réputation", async () => {
    const r = await risqueDuTrafic({} as never, { ou, scene: scene(DURES), lots: 6 });
    expect(r.scene.justice?.ville).toMatchObject({ delit: "smuggling", statut: "attendue" });
    expect(hautsFaits).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ anonymousWitnesses: 1 }), [expect.objectContaining({ kind: "escroquerie", gravity: "notable", phrase: expect.stringContaining("marché noir") })]);
    expect(revele).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ facets: ["law:smuggling"] }));
  });

  it("personne n'a vu : rien ne change et rien ne s'écrit", async () => {
    de = 999;
    const s = scene(DURES);
    expect(await risqueDuTrafic({} as never, { ou, scene: s, lots: 1 })).toEqual({ scene: s, faits: [] });
    expect(hautsFaits).not.toHaveBeenCalled();
  });

  it("à la porte, la garde exige tout de suite ; payer fait perdre la marchandise interdite, pas le reste", async () => {
    const { loiDeLaVille } = await import("@/src/core/worldgen/loi");
    const s = scene(LIBRES, { lieu: "ville" });
    s.life!.settlement = { ...s.life!.settlement, policies: [{ policy: "ban", family: "salt" }] };
    const pris = await prisALaPorte({} as never, { ou, scene: s, cityId: "ville", loi: loiDeLaVille(s.life!.settlement), lots: 2 });
    expect(pris.scene.justice?.ville).toMatchObject({ delit: "smuggling", peine: "fine", statut: "posee", lieuId: "ville" });
    expect(pris.faits[0]).toContain("amende");
    sac = [{ id: "sel", label: "Sac de sel", qty: 2, trade_good: "sel" }, { id: "laine", label: "Laine", qty: 1, trade_good: "laine" }];
    bourse = 100_000;
    const suite = await suivre(pris.scene, "Je paie l'amende");
    expect(saisies).toEqual(["sel 2"]);
    expect(suite.faits.join(" ")).toContain("La garde saisit la marchandise interdite");
    expect(suite.scene.justice).toBeUndefined();
  });
});
