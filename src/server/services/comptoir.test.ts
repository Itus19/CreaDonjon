import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, zSceneState, type SceneState } from "@/src/core/rules/scene";
import { interpretTrade } from "@/src/core/rules/tradeIntent";
import { commerceDuMonde } from "@/src/core/economie/prix";
import { coursDe, denreeEnGros } from "@/src/core/economie/negoce";
import type { KnownPricesBlockData } from "@/src/core/schemas/blocks/knownPrices";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import { TRADE_VERBS_FR } from "@/src/i18n/fr";

/** V4-86 — la base est simulée : le monde d'essai, ses routes allongées pour que des denrées y manquent. Hornver seule a sa page. */
const MONDE = { ...MONDE_ESSAI, links: MONDE_ESSAI.links.map((l) => ({ ...l, distanceKm: l.distanceKm * 5 })) };
type Bloc = { id: string; entity_id: string; entity_name: string; version: number; display: object; visibility_level: string; visibility_scope_id: null; data: KnownPricesBlockData };
const base = { scene: null as SceneState | null, cours: [] as Bloc[], carteDuLieu: false, pages: [["page-hornver", "v-hornver"]] as [string, string][], connues: [] as string[], tetes: 0, facettes: [] as string[] };
const poser = (entity_id: string, data: KnownPricesBlockData) => {
  const b = base.cours.find((x) => x.entity_id === entity_id);
  if (b) b.data = data;
  else base.cours.push({ id: `b-${entity_id}`, entity_id, entity_name: entity_id.replace("page-", ""), version: 1, display: {}, visibility_level: "public", visibility_scope_id: null, data });
};

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/marche", () => ({
  marchesDe: async () => {
    base.tetes += 1;
    return { world: MONDE, commerce: commerceDuMonde(MONDE, undefined), siteDeLaPage: new Map(base.pages) };
  },
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[], type: string) => (type === "price_list" ? (base.carteDuLieu ? [{ id: "carte" }] : []) : base.cours.filter((b) => ids.includes(b.entity_id))),
  listBlocksOfTypeForWorld: async () => base.cours,
}));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => base.scene,
  putSceneState: async (_s: unknown, p: { state: SceneState }) => {
    base.scene = zSceneState.parse(p.state) as SceneState;
  },
}));
vi.mock("@/src/server/services/blocks", () => ({
  createBlockWithData: async (_s: unknown, p: { entityId: string; data: KnownPricesBlockData }) => (poser(p.entityId, p.data), { ok: true }),
  updateBlockContent: async (_s: unknown, p: { id: string; data: KnownPricesBlockData }) => (poser(p.id.slice(2), p.data), { ok: true }),
}));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ revealFacets: async (_s: unknown, p: { entityId: string; facets: string[] }) => (base.facettes.push(...p.facets.map((f) => `${p.entityId} ${f}`)), { revealed: p.facets }) }));
vi.mock("@/src/server/services/discoveries", () => ({ discoverEntity: async (_s: unknown, p: { entityId: string }) => void base.connues.push(p.entityId) }));
vi.mock("@/src/server/services/lieuxAlentour", () => ({ lireLaCarte: async () => ({ map: { places: [] } }) }));
vi.mock("@/src/server/services/voyage", () => ({
  pageDeLaVille: async (_s: unknown, p: { siteId: string }) => {
    base.pages.push([`page-${p.siteId}`, p.siteId]);
    return `page-${p.siteId}`;
  },
}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 7 }));
vi.mock("@/src/server/services/worlds", async () => {
  const { DEFAULT_CALENDAR } = await import("@/src/core/calendar/defaultCalendar");
  return { getCalendar: async () => ({ ...DEFAULT_CALENDAR, currentDate: null }) };
});

const { commerceDIci, ddPourMarchander, lotsPourLeRecit, marchander, negoceApresTour, rumeurDePrixALArrivee } = await import("./comptoir");
const supabase = {} as SupabaseClient<Database>;

function auMarche(heure = 10, siteId = "v-hornver", placeType = "market"): SceneState {
  const site = MONDE.sites.find((s) => s.id === siteId)!;
  return {
    ...emptyScene("marche", { day: 20, hour: heure, minute: 0 }),
    life: { locationId: "marche", placeType, settlement: { ...site.settlement, siteId }, workers: [], agenda: [], regime: null, computed: [], news: [] } as unknown as SceneState["life"],
  };
}
const SAC = [
  { id: "laine", label: "Ballot de laine", qty: 3, trade_good: "laine", weight: { value: 50, unit: "lb" } },
  { id: "dague", ref: { kind: "rule", key: "dagger" }, qty: 2 },
] as unknown as InventoryItem[];
const lire = (scene: SceneState | null) =>
  commerceDIci(supabase, {
    worldId: "w", scene, archetypes: new Map(), items: SAC, costByKey: { dagger: { quantity: 2, unit: "gp" } },
    nameOf: (i) => (i as { label?: string }).label ?? "Dague",
    sheet: { encumbrance: { carried: 160, capacity: 150, tier: "none", speedPenalty: 0, disadvantageAbilities: [] } },
  });
const tour = (text: string, extra: Partial<Parameters<typeof negoceApresTour>[1]> = {}) =>
  negoceApresTour(supabase, { worldId: "w", campaignId: "c", callerId: "u", entityId: "pj", text, detail: {}, marchandage: null, ...extra });

beforeEach(() => {
  Object.assign(base, { scene: auMarche(), cours: [], carteDuLieu: false, pages: [["page-hornver", "v-hornver"]], connues: [], tetes: 0, facettes: [] });
});

describe("commerceDIci", () => {
  it("au marché, les lots s'achètent au cours de la ville et la laine du sac s'y vend", async () => {
    const c = await lire(auMarche());
    expect(c.comptoir?.lots.length).toBeGreaterThan(5);
    expect(c.offers.every((o) => o.priceCp > 0 && o.lot)).toBe(true);
    expect(c.items[0]).toMatchObject({ lot: "laine", qty: 3, vente: { lieu: "v-hornver", cle: "gros:laine" } });
    expect(c.comptoir?.ventes[0].suivantCp).toBeLessThanOrEqual(c.comptoir!.ventes[0].premierCp);
    expect(c.comptoir?.charge).toEqual({ porteeLb: 160, capaciteLb: 150, aDesBetes: false });
  });

  it("V4-409 : une dague enchantée qu'on n'a pas reconnue se reprend au prix de son ouvrage ; la même, sans magie, vaut autant", async () => {
    const vendre = async (made: object, plus: object = {}) =>
      (await commerceDIci(supabase, {
        worldId: "w", scene: auMarche(), archetypes: new Map(), costByKey: { dagger: { quantity: 2, unit: "gp" } }, nameOf: () => "Dague",
        items: [{ id: "d", ref: { kind: "rule", key: "dagger" }, qty: 1, made: { material: "iron", craft: "fine", seed: 1, ...made }, ...plus }] as unknown as InventoryItem[],
        sheet: { encumbrance: { carried: 1, capacity: 150, tier: "none", speedPenalty: 0, disadvantageAbilities: [] } },
      })).items[0]!.resaleCp;
    const nue = await vendre({});
    expect(nue).toBeGreaterThan(0);
    expect(await vendre({ props: [{ key: "strike_fire", set: { tier: 2 } }] }, { identified: false })).toBe(nue);
  });

  it("chaque phrase proposée se relit comme l'échange de sa ligne", async () => {
    const c = await lire(auMarche());
    const catalogue = { verbs: TRADE_VERBS_FR, offers: c.offers, items: c.items, purseCp: 0, hasPriceList: true, tabCp: 0, tabTerms: [] };
    for (const l of c.comptoir!.lots) expect(interpretTrade(l.phrase, catalogue, []), l.phrase).toMatchObject({ direction: "buy", entryId: l.id, priceCp: l.priceCp });
    for (const v of c.comptoir!.ventes) expect(interpretTrade(v.phrase, catalogue, []), v.phrase).toMatchObject({ direction: "sell", entryId: v.id, priceCp: v.premierCp });
  });

  it("la nuit, ou dans une auberge sans personne qui fasse commerce, pas de comptoir et la laine ne se vend pas ; une dague, si", async () => {
    for (const scene of [auMarche(23), auMarche(10, "v-hornver", "inn")]) {
      const c = await lire(scene);
      expect(c.comptoir).toBeNull();
      expect(c.offers).toEqual([]);
      expect(c.items[0].resaleCp).toBeNull();
      expect(c.items[1].resaleCp).toBeGreaterThan(0);
    }
  });

  it("hors d'une ville de la carte, rien n'est lu et la dague vaut la moitié de son prix", async () => {
    const c = await lire(emptyScene("foret", { day: 1, hour: 10, minute: 0 }));
    expect(c.items[1].resaleCp).toBe(100);
    expect(base.tetes).toBe(0);
  });
});

describe("chez une personne du milieu (V4-88)", () => {
  const CONTACT = { cle: "noir:v-hornver", siteId: "v-hornver", entityId: "contact", nom: "Maelis", metier: "fence" as const, objets: { mois: 0, liste: [{ cle: "backpack", nom: "Sac à dos", prixCp: 200 }] } };
  const chez = (scene: SceneState, policies: { policy: "ban" | "tax"; family: "cloth" }[], present = true): SceneState => ({
    ...scene, contactsDuMilieu: [CONTACT], present: present ? [{ entityId: "contact", zone: "near" }] as unknown as SceneState["present"] : [],
    life: { ...scene.life!, settlement: { ...scene.life!.settlement, policies } },
  });
  const catalogueDe = (c: Awaited<ReturnType<typeof lire>>) => ({ verbs: TRADE_VERBS_FR, offers: c.offers, items: c.items, purseCp: 0, hasPriceList: true, tabCp: 0, tabTerms: [] });

  it("ce que la loi interdit ne s'achète que là, plus cher, et s'y revend ; le reste du sac n'y change pas", async () => {
    const libre = (await lire(auMarche())).offers.find((o) => o.id === "gros:laine")!;
    const c = await lire(chez(auMarche(), [{ policy: "ban", family: "cloth" }]));
    const laine = c.offers.find((o) => o.lot?.cle === "laine")!;
    expect(laine).toMatchObject({ id: "noir:laine", noir: true });
    expect(laine.priceCp).toBeGreaterThan(libre.priceCp);
    expect(c.offers.find((o) => o.id === "noir:objet:backpack")).toMatchObject({ ruleKey: "backpack", noir: true });
    expect(c.items[0]).toMatchObject({ noir: true, resaleCp: expect.any(Number) });
    expect(c.items[1].noir).toBeUndefined();
    expect(c.comptoir!.noir).toMatchObject({ chez: "Maelis" });
    expect(c.comptoir!.phraseNoir).toBeNull();
    for (const o of c.comptoir!.noir!.offres) expect(interpretTrade(o.phrase, catalogueDe(c), []), o.phrase).toMatchObject({ direction: "buy", entryId: o.id });
  });

  it("ce qui est taxé se vend des deux façons : chaque phrase retrouve la sienne", async () => {
    const c = await lire(chez(auMarche(), [{ policy: "tax", family: "cloth" }]));
    const jour = c.offers.find((o) => o.id === "gros:laine")!;
    const noir = c.offers.find((o) => o.id === "noir:laine")!;
    expect(noir.priceCp).toBeLessThan(jour.priceCp);
    for (const l of [...c.comptoir!.lots, ...c.comptoir!.noir!.offres]) expect(interpretTrade(l.phrase, catalogueDe(c), []), l.phrase).toMatchObject({ entryId: l.id });
    // Devant un comptoir ouvert, la laine se vend au grand jour.
    expect(c.items[0].noir).toBeUndefined();
    expect((await lire(chez(auMarche(23), [{ policy: "tax", family: "cloth" }]))).items[0].noir).toBe(true);
  });

  it("absente, on sait où la revoir ; inconnue, la phrase qui cherche ne dit pas si elle existe", async () => {
    expect((await lire(chez(auMarche(23), [], false))).comptoir).toMatchObject({ noir: null, lots: [], phraseNoir: "Je retourne voir Maelis" });
    expect((await lire(auMarche())).comptoir!.phraseNoir).toBe("Je cherche le marché noir");
  });
});

describe("sous une politique (V4-87)", () => {
  const regle = (policies: { policy: "ban" | "monopoly"; family: "cloth" }[]) => {
    const s = auMarche();
    s.life!.settlement = { ...s.life!.settlement, policies };
    return s;
  };

  it("ce qui est interdit ne s'achète ni ne se vend, et le comptoir le dit", async () => {
    const libre = await lire(auMarche());
    const c = await lire(regle([{ policy: "ban", family: "cloth" }]));
    expect(libre.comptoir!.ventes).toHaveLength(1);
    expect(c.comptoir!.ventes).toEqual([]);
    expect(c.items[0].resaleCp).toBeNull();
    expect(c.offers.some((o) => o.id === "gros:laine")).toBe(false);
    expect(c.comptoir!.regles).toEqual([expect.stringMatching(/^Interdiction .+ : plus rien en vente libre\.$/)]);
    expect(await lotsPourLeRecit(supabase, { worldId: "w", scene: regle([{ policy: "ban", family: "cloth" }]) })).toEqual(expect.arrayContaining([expect.stringMatching(/^Ce que l'État règle du commerce ici : Interdiction/)]));
  });

  it("un monopole monte le prix d'achat, pas ce qu'on tire de sa laine", async () => {
    const libre = await lire(auMarche());
    const c = await lire(regle([{ policy: "monopoly", family: "cloth" }]));
    const prix = (x: typeof c) => x.offers.find((o) => o.id === "gros:laine")?.priceCp;
    if (prix(libre) !== undefined) expect(prix(c)).toBeGreaterThan(prix(libre)!);
    expect(c.offers.filter((o) => o.priceCp > (libre.offers.find((l) => l.id === o.id)?.priceCp ?? Infinity)).length).toBeGreaterThan(0);
    expect(Math.abs(c.items[0].resaleCp! - libre.items[0].resaleCp!)).toBeLessThanOrEqual(1);
  });

  it("devant le comptoir, le personnage retient ce que l'État règle", async () => {
    base.scene = regle([{ policy: "ban", family: "cloth" }]);
    await tour("je regarde les étals");
    expect(base.facettes).toEqual(["page-hornver edict:cloth"]);
  });
});

describe("lotsPourLeRecit", () => {
  it("une seule ligne au marché, rien ailleurs", async () => {
    const lignes = await lotsPourLeRecit(supabase, { worldId: "w", scene: auMarche() });
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatch(/^Denrées en gros : .+ \d+ (po|pa|pc)/);
    expect(await lotsPourLeRecit(supabase, { worldId: "w", scene: auMarche(10, "v-hornver", "inn") })).toEqual([]);
  });
});

describe("marchander", () => {
  it("un seul essai par jour et par lieu ; la réussite baisse les prix d'ici jusqu'au lendemain", async () => {
    const avant = (await lire(base.scene)).comptoir!.lots;
    expect(await ddPourMarchander(supabase, { campaignId: "c", entityId: "pc", phrase: "je marchande les prix" })).toEqual({ competence: "persuasion", dc: 15 });
    expect(await marchander(supabase, { campaignId: "c", callerId: "u", phrase: "je marchande les prix", marge: 6 })).toMatchObject({ sorte: "marchandage", moyen: { cle: "achat", nom: "belle" }, mesures: { pourcent: 10 }, texte: expect.stringContaining("10 % de moins") });
    const apres = (await lire(base.scene)).comptoir!.lots;
    expect(apres.reduce((s, l) => s + l.priceCp, 0)).toBeLessThan(avant.reduce((s, l) => s + l.priceCp, 0));
    expect(await ddPourMarchander(supabase, { campaignId: "c", entityId: "pc", phrase: "je marchande les prix" })).toBe("deja");
    const demain = { ...base.scene!, time: { day: 21, hour: 10, minute: 0 } };
    expect((await lire(demain)).comptoir!.lots).toEqual(avant);
  });

  it("sans marché, sans marchand ni carte, la phrase suit son cours ; une carte des prix suffit", async () => {
    base.scene = auMarche(10, "v-hornver", "inn");
    expect(await ddPourMarchander(supabase, { campaignId: "c", entityId: "pc", phrase: "je marchande" })).toBeNull();
    base.carteDuLieu = true;
    expect(await ddPourMarchander(supabase, { campaignId: "c", entityId: "pc", phrase: "je marchande" })).not.toBeNull();
  });
});

describe("ce que le personnage apprend", () => {
  it("au marché, il retient les cours d'ici, une fois par jour, sur la page de la ville", async () => {
    expect(await tour("je regarde les étals")).toEqual({ facts: [], sceneARelire: true });
    const sel = base.cours[0].data.entries.find((e) => e.good === "laine")!;
    expect(base.cours[0].entity_id).toBe("page-hornver");
    expect(sel).toMatchObject({ day: 20, source: "seen", level: coursDe(commerceDuMonde(MONDE, undefined), "v-hornver", denreeEnGros("laine")!)!.niveau });
    expect((await tour("je regarde encore")).sceneARelire).toBe(false);
    // Rappelé dans une autre ville, jamais dans la sienne.
    expect((await lire(auMarche())).comptoir!.ailleurs).toEqual([]);
    const autre = MONDE.sites.find((s) => s.id !== "v-hornver")!.id;
    expect((await lire(auMarche(10, autre))).comptoir!.ailleurs.length).toBeGreaterThan(0);
  });

  it("« où manque le sel ? » : la réponse nomme une ville et une denrée, et sa page le garde", async () => {
    base.scene = { ...auMarche(10, "v-hornver", "inn"), present: [{ entityId: "mabelle", zone: "near" }] as SceneState["present"] };
    const r = await tour("je demande où vendre");
    expect(r.facts[0]).toMatch(/^On dit au marché que .+ à .+ \(la nouvelle a \d+ jours?\)\.$/);
    const e = base.cours[0].data.entries[0];
    const siteId = base.pages.find(([page]) => page === base.cours[0].entity_id)![1];
    expect(coursDe(commerceDuMonde(MONDE, undefined), siteId, denreeEnGros(e.good)!)!.niveau).toBe(e.level);
    expect(["rare", "penurie"]).toContain(e.level);
    expect(e.day).toBeLessThan(20);
    expect(base.connues).toEqual([base.cours[0].entity_id]);
  });

  it("à l'arrivée, une rumeur entre dans les nouvelles du lieu, et ne se redit pas", async () => {
    const jours = Array.from({ length: 12 }, (_, k) => ({ ...auMarche(10, "v-hornver", "tavern"), time: { day: 20 + k, hour: 10, minute: 0 } }));
    let dites = 0;
    for (const scene of jours) dites += (await rumeurDePrixALArrivee(supabase, { worldId: "w", campaignId: "c", callerId: "u", scene })).life!.news.length;
    expect(dites).toBeGreaterThan(0);
    expect(dites).toBeLessThanOrEqual(5);
  });

  it("dans un temple, personne ne parle des prix", async () => {
    const scene = auMarche(10, "v-hornver", "temple");
    expect(await rumeurDePrixALArrivee(supabase, { worldId: "w", campaignId: "c", callerId: "u", scene })).toBe(scene);
  });
});
