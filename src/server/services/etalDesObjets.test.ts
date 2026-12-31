import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import { interpretTrade, tradeForOffer } from "@/src/core/rules/tradeIntent";
import { commerceDuMonde } from "@/src/core/economie/prix";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import { TRADE_VERBS_FR } from "@/src/i18n/fr";

/** V4-409 — la base est simulée : le monde d'essai, et le nom de l'atelier. */
const base = { butin: "assembled" as string | undefined, nom: "Atelier de l'Enclume", lots: 0 };
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/marche", () => ({ marchesDe: async () => ({ world: MONDE_ESSAI, commerce: commerceDuMonde(MONDE_ESSAI, undefined), siteDeLaPage: new Map([["page-hornver", "v-hornver"]]) }) }));
vi.mock("@/src/server/services/reglagesDuMonde", () => ({ lireLesReglagesDuMonde: async () => (base.butin ? { butin: base.butin } : null) }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => [{ id: "forge", name: base.nom }] }));
vi.mock("@/src/server/services/resolvedRuleset", () => ({
  resolveEquipmentData: async () => { base.lots += 1; return { armor: {}, weapon: {}, weight: {}, cost: {}, rares: {}, magic: {}, resources: {} }; },
}));
vi.mock("@/src/server/services/comptoir", () => ({ commerceVuDIci: (m: { commerce: unknown }) => m.commerce }));
const { apresUnAchatALEtal, etalDIci, etalPourLeRecit, gemmesReprises, joaillierIci } = await import("./etalDesObjets");
const supabase = {} as SupabaseClient<Database>;

function ici(placeType = "market", heure = 10): SceneState {
  const site = MONDE_ESSAI.sites.find((s) => s.id === "v-hornver")!;
  return {
    ...emptyScene("lieu", { day: 20, hour: heure, minute: 0 }),
    life: { locationId: "lieu", placeType, settlement: { ...site.settlement, siteId: site.id }, workers: [], agenda: [], regime: null, computed: [], news: [] } as unknown as SceneState["life"],
  };
}
const lire = (scene: SceneState | null) => etalDIci(supabase, { worldId: "w", rulesetId: "r", scene });
beforeEach(() => Object.assign(base, { butin: "assembled", nom: "Atelier de l'Enclume", lots: 0 }));

describe("etalDIci", () => {
  it("chaque phrase d'achat se relit comme la pièce de sa carte, au même prix, et la recette entre dans le sac", async () => {
    const { offers, vue } = await lire(ici());
    expect(vue!.pieces.length).toBeGreaterThan(3);
    // La carte du marché vend aussi une dague ordinaire : la pièce nommée en entier l'emporte.
    const dague = { id: "carte", label: "Dague", terms: ["Dague"], priceCp: 200, ruleKey: "dagger" };
    const catalogue = { verbs: TRADE_VERBS_FR, offers: [dague, ...offers], items: [], purseCp: 0, hasPriceList: true, tabCp: 0, tabTerms: [] };
    for (const p of vue!.pieces) expect(interpretTrade(p.phrase, catalogue, []), p.phrase).toMatchObject({ direction: "buy", entryId: p.id, priceCp: p.priceCp });
    const [recu] = tradeForOffer(offers[0]!).receive;
    expect(recu).toMatchObject({ kind: "item", qty: 1, item: { ref: { key: offers[0]!.ruleKey }, made: offers[0]!.piece!.made } });
  });

  it("la pièce achetée quitte l'étal, et la scène se relit", async () => {
    const scene = ici();
    const avant = (await lire(scene)).offers;
    const apres = zSceneState.parse(apresUnAchatALEtal(scene, avant[0]!.piece!.rang)) as SceneState;
    expect((await lire(apres)).offers.map((o) => o.id)).toEqual(avant.slice(1).map((o) => o.id));
  });

  it("rien la nuit, à l'auberge, au moulin, ou dans un monde aux objets ordinaires, et aucune fiche lue", async () => {
    for (const scene of [ici("market", 23), ici("inn"), null]) expect((await lire(scene)).vue).toBeNull();
    base.nom = "Moulin du Gué";
    expect((await lire(ici("workshop"))).vue).toBeNull();
    Object.assign(base, { butin: "manual", nom: "Forge" });
    expect((await lire(ici())).vue).toBeNull();
    expect(base.lots).toBe(0);
  });

  it("l'atelier montre l'ouvrage d'une seule main, et le récit n'en cite que les vrais prix", async () => {
    const { vue, offers } = await lire(ici("workshop"));
    expect(vue!.atelier).toBe(true);
    const [phrase] = await etalPourLeRecit(supabase, { worldId: "w", scene: ici("workshop") });
    for (const o of offers) expect(phrase).toContain(o.label);
  });

  it("le joaillier vend ses pierres, en reprend une avec sa part, et la gemme entre au sac telle quelle", async () => {
    base.nom = "Orfèvrerie du Compas";
    const scene = ici("workshop");
    const { vue, offers } = await lire(scene);
    const [g] = vue!.gemmes;
    const offre = offers.find((o) => o.id === g!.id)!;
    expect(tradeForOffer(offre).receive).toEqual([{ kind: "item", qty: 1, item: { label: g!.label, gem: g!.gem } }]);
    expect(interpretTrade(g!.phrase, { verbs: TRADE_VERBS_FR, offers, items: [], purseCp: 0, hasPriceList: true, tabCp: 0, tabTerms: [] }, [])).toMatchObject({ direction: "buy", entryId: g!.id });
    const apres = apresUnAchatALEtal(scene, offre.gemme!.rang);
    expect((await lire(zSceneState.parse(apres) as SceneState)).vue!.gemmes.map((x) => x.id)).not.toContain(g!.id);

    const vendre = (s: SceneState) => gemmesReprises(supabase, { worldId: "w", scene: s, items: [{ id: "x", qty: 1, label: g!.label, gem: g!.gem }], entrees: [{ id: "x", label: g!.label, terms: [], resaleCp: null }] });
    const [repris] = await vendre(scene);
    expect(repris!.resaleCp).toBeGreaterThan(0);
    expect(repris!.resaleCp).toBeLessThan(g!.priceCp);
    expect(await joaillierIci(supabase, { worldId: "w", scene })).toBe(true);
    // À la forge ou à l'auberge, personne n'en donne rien.
    base.nom = "Forge";
    expect((await vendre(scene))[0]!.resaleCp).toBeNull();
    expect((await vendre(ici("inn")))[0]!.resaleCp).toBeNull();
  });
});
