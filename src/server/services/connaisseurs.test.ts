import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { connaisseursDuMonde, moisDuJour, PART_A_LA_VENTE } from "@/src/core/economie/connaisseurs";
import type { ConnaisseurConnu } from "@/src/core/economie/memoire";
import { emptyScene, enterScene, type SceneState } from "@/src/core/rules/scene";
import { valeurDe } from "@/src/core/butin/objetAssemble";
import { rareteDe } from "@/src/core/butin/rarete";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { interpretTrade, type TradeItemEntry } from "@/src/core/rules/tradeIntent";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import { TRADE_VERBS_FR } from "@/src/i18n/fr";

const PO = 100;
const GRAINE = 42;
const base = { scene: null as SceneState | null, humeur: null as null | { bande: string; humeur: string }, items: [] as InventoryItem[], pages: 0, catalogue: [] as { cle: string; type: string; nom: string; noms: string[] }[], decouvertes: [] as string[] };

const RARES = {
  cape: { rarete: "Rare", categorie: "Wondrous item", consommable: false, recoit: false },
  bouclier: { rarete: "Rare", categorie: "Armor", consommable: false, recoit: false },
  "arme-1": { rarete: "Uncommon", categorie: "Weapon", consommable: false, recoit: true },
};
const NOMS = { cape: "Cape de déplacement", bouclier: "Bouclier attrape-flèches", "arme-1": "Arme +1", epee: "Épée longue" };
const COUTS = { epee: { quantity: 15, unit: "gp" } };

vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => base.scene,
  putSceneState: async (_s: unknown, p: { state: SceneState }) => void (base.scene = p.state),
}));
vi.mock("@/src/server/services/characterActions", () => ({
  itemLabel: (i: { label?: string; magic?: { key: string }; ref?: { key: string } }) => i.label ?? NOMS[(i.magic ?? i.ref)!.key as keyof typeof NOMS],
  resolveCharacterActionContext: async () => ({ rulesetId: "r", inventoryData: { items: base.items }, raresParCle: RARES, costByKey: COUTS, ruleNameByKey: NOMS, sheet: { skills: { arcana: { mod: 1 }, history: { mod: 4 } } } }),
}));
vi.mock("@/src/server/services/fabrication", () => ({ catalogueDesObjets: async () => [...base.catalogue] }));
vi.mock("@/src/server/services/resolvedRuleset", () => ({ ficheRare: (cle: string) => RARES[cle as keyof typeof RARES] ?? null }));
vi.mock("@/src/server/services/rules", () => ({ resolveEntryBlocksInRulesetBatch: async () => new Map() }));
vi.mock("@/src/server/services/marche", async () => {
  const { MONDE_ESSAI: monde } = await import("@/src/core/worldgen/history/mondeEssai");
  return { marchesDe: async () => ({ world: monde, commerce: null, siteDeLaPage: new Map(monde.sites.map((s) => [`page-${s.id}`, s.id])) }) };
});
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 42 }));
vi.mock("@/src/server/services/reputation", () => ({ lireLaReserveDeRumeurs: async () => ({ cityId: "ville", ville: [] }) }));
vi.mock("@/src/core/reputation/rue", () => ({ laVilleDit: () => base.humeur }));
vi.mock("@/src/server/services/promotion", () => ({ promoteToEntity: async () => ({ ok: true, entity: { id: `pnj-${++base.pages}` } }) }));
vi.mock("@/src/server/services/npcSheet", () => ({ giveNpcSheet: async () => ({ ok: true }), giveNpcGear: async () => ({ ok: true }) }));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));
vi.mock("@/src/server/services/discoveries", () => ({ discoverEntity: async (_s: unknown, p: { entityId: string }) => void base.decouvertes.push(p.entityId) }));
vi.mock("@/src/server/services/lieuxAlentour", () => ({ lireLaCarte: async () => null }));
vi.mock("@/src/server/services/voyage", () => ({ pageDeLaVille: async () => null }));

const { apresUnAchatRare, apresUneVenteRare, connaisseursApresTour, ddPourEstimer, objetsRaresDIci, retenirLEstimation } = await import("./connaisseurs");
const supabase = {} as SupabaseClient<Database>;
const GENS = connaisseursDuMonde(MONDE_ESSAI.sites, GRAINE);
const ICI = GENS[0]!.siteId;

function enVille(siteId = ICI, heure = 10): SceneState {
  const site = MONDE_ESSAI.sites.find((s) => s.id === siteId)!;
  const vide = { ...emptyScene("place", { day: 20, hour: heure, minute: 0 }), life: { locationId: "place", placeType: "tavern", settlement: { ...site.settlement, siteId }, workers: [], agenda: [], regime: null, computed: [], news: [] } as unknown as SceneState["life"] };
  return enterScene(enterScene(vide, { entityId: "pj" }), { entityId: "tavernier" });
}
const quelquun = (n: number, plus: Partial<ConnaisseurConnu> = {}): ConnaisseurConnu => ({ cle: `${ICI}:${n}`, siteId: ICI, entityId: `c${n}`, nom: n === 0 ? "Maelis" : "Torwen", metier: "antiquary", gout: "curiosities", bourseCp: 20_000 * PO, graine: 7, depenseCp: 0, jour: 1, ...plus });
const avec = (scene: SceneState, connus: ConnaisseurConnu[], presents = connus): SceneState => presents.reduce<SceneState>((s, c) => enterScene(s, { entityId: c.entityId }), { ...scene, connaisseurs: connus });

const CAPE = { id: "i-cape", ref: { kind: "rule", key: "cape" }, qty: 1 } as unknown as InventoryItem;
const EPEE = { id: "i-epee", ref: { kind: "rule", key: "epee" }, magic: { kind: "rule", key: "arme-1" }, label: "Épée longue +1", qty: 1 } as unknown as InventoryItem;
const lire = (scene: SceneState | null, items: InventoryItem[] = [CAPE]) =>
  objetsRaresDIci(supabase, {
    scene, pcEntityId: "pj", rulesetId: "r", items, raresParCle: RARES, costByKey: COUTS,
    entrees: items.map((i): TradeItemEntry => ({ id: i.id, label: i.id === "i-cape" ? NOMS.cape : "Épée longue +1", terms: [i.id === "i-cape" ? NOMS.cape : "Épée longue +1"], resaleCp: i.id === "i-epee" ? 750 : null, qty: i.qty })),
  });
const tour = (text: string, estimation: Parameters<typeof connaisseursApresTour>[1]["estimation"] = null) =>
  connaisseursApresTour(supabase, { worldId: "w", campaignId: "c", callerId: "u", entityId: "pj", locale: "fr", text, estimation });

beforeEach(() => {
  Object.assign(base, { scene: enVille(), humeur: null, items: [CAPE], pages: 0, decouvertes: [], catalogue: [{ cle: "cape", type: "magic_item", nom: NOMS.cape, noms: [NOMS.cape] }, { cle: "arme-1", type: "magic_item", nom: "Arme +1", noms: ["Arme +1"] }] });
});

describe("ce que vaut ici un objet magique", () => {
  it("près de son estimation chez un connaisseur, une misère chez un marchand ordinaire", async () => {
    const chez = (await lire(avec(enVille(), [quelquun(0)]))).items[0]!;
    const ailleurs = (await lire(enVille())).items[0]!;
    expect(chez.resaleCp).toBeGreaterThanOrEqual(3_000 * PO);
    expect(ailleurs.resaleCp).toBeLessThanOrEqual(600 * PO);
    expect(ailleurs.resaleCp).toBeGreaterThan(0);
  });

  it("une arme magique : le prix de l'arme, ou une misère ; l'arme compte dans l'estimation", async () => {
    const chez = await lire(avec(enVille(), [quelquun(0, { gout: "arms" })]), [EPEE]);
    expect(chez.vue!.objets[0]!.estimation).toBe(415 * PO);
    expect(chez.items[0]!.resaleCp).toBe(373 * PO);
    const ailleurs = (await lire(enVille(), [EPEE])).items[0]!.resaleCp!;
    expect(ailleurs === 750 || (ailleurs >= 2_000 && ailleurs <= 6_300)).toBe(true);
    expect((await lire({ ...enVille(), present: [] }, [EPEE])).vue!.objets[0]!.phraseVendre).toBeNull();
  });

  it("V4-409 : la rareté d'un objet assemblé se calcule et se paie ; tant qu'on ne l'a pas reconnu, il n'est pas du nombre", async () => {
    const made = { material: "iron", craft: "fine", props: [{ key: "strike_fire", set: { tier: 2 }, known: true }], seed: 3 };
    const FAITE = { id: "i-epee", ref: { kind: "rule", key: "epee" }, made, qty: 1 } as unknown as InventoryItem;
    const chez = await lire(avec(enVille(), [quelquun(0, { gout: "arms" })]), [FAITE]);
    const rarete = rareteDe(FAITE.made!);
    expect(rarete).not.toBeNull();
    expect(chez.vue!.objets[0]!.estimation).toBe(valeurDe(FAITE, 15 * PO));
    expect(chez.items[0]!.resaleCp).toBeLessThanOrEqual(valeurDe(FAITE, 15 * PO));
    const cachee = await lire(avec(enVille(), [quelquun(0, { gout: "arms" })]), [{ ...FAITE, identified: false }]);
    expect(cachee.vue!.objets).toEqual([]);
    expect(cachee.items[0]!.resaleCp).toBe(750);
  });

  it("sans jet réussi ni connaisseur, l'estimation n'est nulle part dans ce qui part au navigateur", async () => {
    for (const estimations of [undefined, [{ objet: "i-cape", sait: false }]]) {
      const r = await lire({ ...enVille(), ...(estimations ? { estimations } : {}) });
      const json = JSON.stringify(r);
      expect(json).not.toContain(String(4_000 * PO));
      expect(json).not.toMatch(/rare"|Rare/);
      expect(r.vue!.objets[0]!.estimation).toBe(estimations ? "ignoree" : "a_chercher");
    }
    const su = await lire({ ...enVille(), estimations: [{ objet: "i-cape", sait: true }] });
    expect(su.vue!.objets[0]!.estimation).toBe(4_000 * PO);
  });

  it("V4-100 : le reste d'une bête altérée se vend à qui aime les restes, une misère ailleurs ; sa valeur ne se devine pas", async () => {
    const PEAU = { id: "i-peau", label: "Peau givrée de loup arctique", qty: 1, remains: { kind: "hide", species: "winter-wolf" } } as unknown as InventoryItem;
    const ailleurs = await lire(enVille(), [PEAU]);
    expect(ailleurs.vue!.objets[0]!.estimation).toBe("a_chercher");
    expect(JSON.stringify(ailleurs)).not.toContain("3500");
    expect(ailleurs.items[0]!.resaleCp).toBeLessThanOrEqual(530);
    const chez = await lire(avec(enVille(), [quelquun(0, { gout: "fossils" })]), [PEAU]);
    expect(chez.vue!.objets[0]!.estimation).toBe(35 * PO);
    expect(chez.items[0]!.resaleCp).toBe(31 * PO);
  });

  it("deux connaisseurs au goût proche font monter l'offre", async () => {
    const seul = (await lire(avec(enVille(), [quelquun(0)]))).items[0]!;
    const dispute = await lire(avec(enVille(), [quelquun(0), quelquun(1)], [quelquun(0)]));
    expect(dispute.items[0]!.resaleCp).toBeGreaterThan(seul.resaleCp!);
    expect(dispute.items[0]!.raisonDuPrix).toContain("d'autres le veulent");
  });

  it("un objet non identifié, un objet ordinaire : rien ne change, rien ne se devine", async () => {
    const mystere = { ...CAPE, identified: false } as InventoryItem;
    const r = await lire(avec(enVille(), [quelquun(0)]), [mystere]);
    expect(r.vue!.objets).toEqual([]);
    expect(r.items[0]!.resaleCp).toBeNull();
    expect(await lire(null, [])).toEqual({ items: [], offers: [], vue: null });
  });

  it("sa bourse borne ce qu'il paie, s'en souvient, puis se refait", async () => {
    const petit = quelquun(0, { bourseCp: 1_000 * PO });
    const scene = avec(enVille(), [petit]);
    const avant = await lire(scene);
    expect(avant.items[0]!.resaleCp).toBe(1_000 * PO);
    const apres = apresUneVenteRare(scene, petit.cle, 1_000 * PO);
    expect((await lire(apres)).items[0]!.resaleCp).toBeNull();
    expect((await lire({ ...apres, time: { ...apres.time, day: 50 } })).items[0]!.resaleCp).toBe(1_000 * PO);
  });
});

describe("ce qu'il vend", () => {
  const piece = { cle: "cape", nom: NOMS.cape, rarete: "Rare", categorie: "Wondrous item", consommable: false };
  it("sa pièce du mois s'achète une fois, à la phrase de l'écran, puis n'est plus là", async () => {
    const c = quelquun(0, { aVendre: { mois: moisDuJour(20), piece } });
    const scene = avec(enVille(), [c]);
    const r = await lire(scene, []);
    const prix = 4_000 * PO * PART_A_LA_VENTE.reserve;
    expect(r.offers).toMatchObject([{ priceCp: prix, ruleKey: "cape", connaisseur: c.cle }]);
    const vue = r.vue!.connaisseurs[0]!;
    expect(interpretTrade(vue.piece!.phrase, { verbs: TRADE_VERBS_FR, offers: r.offers, items: [], purseCp: 0, hasPriceList: true, tabCp: 0, tabTerms: [] }, [])).toMatchObject({ direction: "buy", entryId: r.offers[0]!.id, priceCp: prix });
    expect((await lire(apresUnAchatRare(scene, c.cle, r.offers[0]!.id, prix), [])).offers).toEqual([]);
  });

  it("une commande : un délai, pas un mot de son sort avant le jour dit", async () => {
    base.scene = avec(enVille(), [quelquun(0)]);
    const { facts } = await tour("Je commande une cape de déplacement à Maelis");
    expect(facts[0]).toMatch(/réponse dans \d+ jours/);
    const commande = base.scene!.connaisseurs![0]!.commande!;
    const vue = (await lire(base.scene, [])).vue!;
    expect(vue.connaisseurs[0]!.commande).toEqual({ label: NOMS.cape, etat: "attente", prixCp: null, phrase: null });
    expect(vue.connaisseurs[0]!.phraseCommander).toBeNull();
    expect(JSON.stringify(vue)).not.toContain("trouvee");
    const venu = { ...base.scene!, time: { ...base.scene!.time, day: commande.pretLe }, connaisseurs: [{ ...base.scene!.connaisseurs![0]!, commande: { ...commande, trouvee: true } }] };
    const prete = await lire(venu, []);
    expect(prete.vue!.connaisseurs[0]!.commande).toMatchObject({ etat: "prete", prixCp: 4_000 * PO * PART_A_LA_VENTE.commande });
    expect(prete.offers).toHaveLength(1);
    expect(apresUnAchatRare(venu, `${ICI}:0`, prete.offers[0]!.id, 1).connaisseurs![0]!.commande).toBeUndefined();
  });

  it("« je commande » devant un connaisseur n'ouvre pas la carte du lieu ; une arme à enchanter ne se promet pas", async () => {
    base.scene = avec(enVille(), [quelquun(0)]);
    const r = await lire(base.scene, []);
    const catalogue = { verbs: TRADE_VERBS_FR, offers: [], items: [], purseCp: 0, hasPriceList: false, tabCp: 0, tabTerms: [] };
    expect(interpretTrade("Je commande une cape", catalogue, [])).toMatchObject({ kind: "no_price_list" });
    expect(interpretTrade("Je commande une cape", { ...catalogue, objetsRares: r.vue! }, [])).toBeNull();
    expect((await tour("Je commande une arme +1")).facts[0]).toContain("ne se commande pas");
  });
});

describe("estimer soi-même", () => {
  it("la meilleure d'Arcanes ou d'Histoire, un seul essai par objet", async () => {
    const demande = { campaignId: "c", entityId: "pj", phrase: "J'estime la valeur de la cape de déplacement", locale: "fr" as const };
    expect(await ddPourEstimer(supabase, demande)).toEqual({ competence: "history", dc: 16, objet: "i-cape" });
    expect(await ddPourEstimer(supabase, { ...demande, phrase: "J'estime la valeur de la maison" })).toBeNull();
    const fait = await retenirLEstimation(supabase, { campaignId: "c", callerId: "u", entityId: "pj", objet: "i-cape", sait: false, ctx: null, locale: "fr" });
    expect(fait).toContain("Impossible de dire");
    expect(fait).not.toMatch(/\d/);
    expect(await ddPourEstimer(supabase, demande)).toEqual({ objet: "i-cape", etat: "deja" });
    expect((await tour(demande.phrase, { objet: "i-cape", etat: "deja" })).facts).toEqual([fait]);
    base.scene = avec(base.scene!, [quelquun(0)]);
    expect(await ddPourEstimer(supabase, demande)).toEqual({ objet: "i-cape", etat: "dit" });
    expect((await tour(demande.phrase, { objet: "i-cape", etat: "dit" })).facts[0]).toContain("4000 po");
    expect(base.scene!.estimations).toEqual([{ objet: "i-cape", sait: true }]);
  });
});

describe("trouver quelqu'un", () => {
  it("les phrases que propose l'écran font ce qu'elles disent", async () => {
    const seul = (await lire(base.scene)).vue!;
    expect((await tour(seul.phraseChercher!)).facts[0]).toContain("On indique la porte");
    const ici = (await lire(base.scene)).vue!;
    expect(ici).toMatchObject({ phraseChercher: null, aRevoir: [] });
    expect((await tour(`${ici.connaisseurs[0]!.phraseCommander}cape de déplacement`)).facts[0]).toContain("va chercher");
    base.scene = { ...base.scene!, present: base.scene!.present.filter((p) => p.entityId !== "pnj-1") };
    const parti = (await lire(base.scene, [])).vue!;
    expect((await tour(parti.aRevoir[0]!.phrase)).facts[0]).toContain("reçoit de nouveau");
    expect(await ddPourEstimer(supabase, { campaignId: "c", entityId: "pj", phrase: seul.objets[0]!.phraseEstimer!, locale: "fr" })).toMatchObject({ objet: "i-cape" });
  });

  it("dans sa ville : sa page naît une fois, il estime le sac, et l'on y retourne", async () => {
    const r = await tour("Je cherche un collectionneur d'objets magiques");
    expect(r.sceneARelire).toBe(true);
    const connu = base.scene!.connaisseurs![0]!;
    expect(connu).toMatchObject({ siteId: ICI, entityId: "pnj-1" });
    expect(base.scene!.present.some((p) => p.entityId === "pnj-1")).toBe(true);
    expect(base.scene!.estimations).toEqual([{ objet: "i-cape", sait: true }]);
    base.scene = { ...base.scene!, present: base.scene!.present.filter((p) => p.entityId !== "pnj-1") };
    expect((await tour(`Je retourne chez ${connu.nom}`)).facts[0]).toContain("reçoit de nouveau");
    expect(base.pages).toBe(1);
  });

  it("la réputation, la nuit et la solitude ferment la porte", async () => {
    base.humeur = { bande: "connu", humeur: "meprise" };
    expect((await tour("Je cherche un collectionneur")).facts[0]).toContain("refuse sa porte");
    base.humeur = null;
    base.scene = enVille(ICI, 23);
    expect((await tour("Je cherche un collectionneur")).facts[0]).toContain("en journée");
    base.scene = { ...enVille(), present: [] };
    expect((await tour("Je cherche un collectionneur")).facts[0]).toContain("personne ici à qui demander");
    expect(base.pages).toBe(0);
  });

  it("dans une ville sans connaisseur, une rumeur nomme la plus proche qui en a", async () => {
    const sans = MONDE_ESSAI.sites.find((s) => !GENS.some((c) => c.siteId === s.id))!;
    base.scene = enVille(sans.id);
    const [fait] = (await tour("Qui achète des objets magiques par ici ?")).facts;
    const nommee = MONDE_ESSAI.sites.find((s) => fait!.includes(s.name))!;
    expect(GENS.some((c) => c.siteId === nommee.id)).toBe(true);
    expect(base.decouvertes).toEqual([`page-${nommee.id}`]);
  });

  it("une phrase ordinaire n'écrit rien", async () => {
    const avant = base.scene;
    expect(await tour("Je bois une bière")).toEqual({ facts: [], sceneARelire: false });
    expect(base.scene).toBe(avant);
  });
});
