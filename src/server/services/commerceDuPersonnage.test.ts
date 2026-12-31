import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FonctionTenue } from "@/src/core/fonctions/fonction";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { MORES_AXES } from "@/src/core/worldgen/moeurs";
import { NOUVELLES_VALEURS } from "@/src/core/worldgen/valeurs";
import type { VieSuivie } from "@/src/core/worldgen/filDeVieEtat";
import type { Database } from "@/src/types/database";

/** V4-295 — tenir un commerce en jeu, base simulée : la bourse, la scène, le calendrier (360 jours, l'an 1200). */
const base = { bourse: 0, scene: null as SceneState | null, lectures: 0, routine: "artisan", amitie: 0 };
vi.mock("@/src/server/services/marche", () => ({ marchesDe: async () => (base.lectures++, null) }));
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: id === "mira" ? "Mira" : "Brumeval" })) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [], listBlocksByTypesForEntities: async (_s: unknown, ids: string[]) => ids.map((id) => ({ entity_id: id, block_type: "personality", data: { routine: base.routine } })) }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async (_s: unknown, p: { sourceEntityIds: string[] }) => p.sourceEntityIds.map((id) => ({ source_entity_id: id, axes: { friendship_hostility: base.amitie } })) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w" }) }));
vi.mock("@/src/server/services/devoirs", () => ({ appartenanceDuPersonnage: async () => ({ appartenance: "resident", toit: null }) }));
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: async () => 0 }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({ lireLaBourse: async () => base.bourse, bouger: async (_s: unknown, _p: unknown, cp: number) => ((base.bourse += cp), true) }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => (base.lectures++, {}) }));
vi.mock("@/src/core/rules/scene", async (vrai) => ({ ...(await vrai<object>()), sceneCalendarDate: () => ({}), saisonDeLaSimulation: (jour: number) => ({ annee: 1200 + Math.floor(jour / 360), saison: Math.floor((jour % 360) / 90) }) }));

const { lireTonCommerce, repondreDeSonCommerce } = await import("./commerceDuPersonnage");
const { repondreDeSesGens } = await import("./emploi");
const { vivreDeSesFonctions } = await import("./fonctions");
const client = {} as SupabaseClient<Database>;
const page = zSettlementBlockData.parse({
  __v: 1, seed: 7, siteId: "s1", population: 8_000, zone: "ville", wealth: "modeste", biome: "grassland",
  history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map(() => 0), values: NOUVELLES_VALEURS.map(() => 0), services: { wealth: 1, food: 1, labour: 1, skilled: 1 } },
});
const ECHOPPE: FonctionTenue = { fonction: { id: "owner:cite:shop:craftsmen", genre: "owner", objet: "shop", nom: "L'échoppe", cityId: "cite", quartier: "craftsmen", gens: 0, decisions: { use: "empty" } }, depuis: 4_800, aCompter: 4_801, duCp: 0, coffreCp: 0 };
const enVille = (plus: Partial<SceneState> = {}): SceneState =>
  ({ ...emptyScene("place", { day: 10, hour: 8, minute: 0 }), fonctions: { pj: [ECHOPPE] }, life: { locationId: "place", cityId: "cite", placeType: "market", settlement: page, workers: [], agenda: [], regime: null, computed: [], news: [] }, ...plus }) as unknown as SceneState;
const qui = { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Ilan", callerId: "u", sessionEventId: "e" };
const OUTILS = ["smiths-tools"];
const dire = (scene: SceneState, texte: string) => repondreDeSonCommerce(client, { ...qui, scene, texte, outils: OUTILS });
const carte = async (scene: SceneState, entityId = "pj") => ((base.scene = scene), lireTonCommerce(client, { campaignId: "c", userId: "u", entityId, outils: OUTILS }));
const minuit = (s: SceneState, jour: number) => vivreDeSesFonctions(client, { ...qui, scene: { ...s, time: { ...s.time, day: jour } } });
const tenu = (s: SceneState) => s.fonctions!.pj!.find((t) => t.commerce);

beforeEach(() => void Object.assign(base, { bourse: 1_000_000, scene: null, lectures: 0 }));

describe("tenir un commerce, en jeu (V4-295)", () => {
  it("l'atelier propose d'ouvrir, son métier d'abord ; chaque phrase est comprise", async () => {
    const [ligne] = await carte(enVille());
    expect(ligne!.gestes).toHaveLength(3);
    expect(ligne!.gestes[0]!.libelle).toBe("Forge (ton métier)");
    const avant = base.bourse;
    const r = await dire(enVille(), ligne!.gestes[0]!.phrase);
    expect(r.faits[0]).toContain("ouvre une forge");
    expect(base.bourse).toBeLessThan(avant);
    expect(tenu(r.scene)!.commerce).toMatchObject({ metier: "forge", talent: "high" });
    expect((await dire(r.scene, ligne!.gestes[1]!.phrase)).faits[0]).toContain("déjà un commerce");
    const [tenue] = await carte(r.scene);
    expect(tenue!.texte).toContain("En face,");
    for (const g of tenue!.gestes) expect((await dire(r.scene, g.phrase)).scene, g.phrase).not.toBe(r.scene);
    expect(await carte(r.scene, "autre")).toEqual([]);
  });

  it("une saison passe avec son équipe : un seul compte, produit, vendu, payé, resté", async () => {
    let scene = (await dire(enVille(), "J'ouvre une forge dans mon échoppe.")).scene;
    scene = (await repondreDeSesGens(client, { ...qui, scene, texte: "J'embauche quelqu'un pour mon échoppe." })).scene;
    const avant = base.bourse;
    const r = await minuit(scene, 185);
    const dit = r.faits.join(" ");
    expect(dit).toMatch(/La forge, la saison : de l'ouvrage pour .+, des ventes pour .+ ; payé : .+ de matière, .+ de gages.* ; en réserve : /);
    expect(dit).not.toContain("Tes gens, la saison");
    expect(base.bourse).not.toBe(avant);
    expect(r.scene.fonctions!.pj!.map((t) => t.aCompter)).toEqual([...new Set(r.scene.fonctions!.pj!.map((t) => t.aCompter))].flatMap((x) => [x, x, x]));
    expect((await minuit(r.scene, 186)).faits).toEqual([]);
  });

  it("sans murs, sans argent ou avec des dettes : c'est dit ; une phrase ordinaire ne lit rien", async () => {
    expect((await dire(enVille({ fonctions: {} }), "J'ouvre une forge dans mon échoppe.")).faits[0]).toContain("il faut une échoppe");
    base.bourse = 10;
    expect((await dire(enVille(), "J'ouvre une forge dans mon échoppe.")).faits[0]).toContain("la bourse n'y suffit pas");
    base.bourse = 1_000_000;
    const { scene } = await dire(enVille(), "J'ouvre une forge dans mon échoppe.");
    const endette = { ...scene, fonctions: { pj: scene.fonctions!.pj!.map((t) => (t.commerce ? { ...t, duCp: 5_000 } : t)) } };
    base.bourse = 10;
    expect((await dire(endette, "Je ferme mon commerce.")).faits[0]).toContain("Avant de fermer");
    base.lectures = 0;
    for (const texte of ["Je bois une bière.", "Je ferme la porte.", "J'ouvre la forge."]) expect((await dire(enVille(), texte)).faits).toEqual([]);
    expect(base.lectures).toBe(0);
    expect(await carte(enVille({ fonctions: {} }))).toEqual([]);
  });

  it("les murs vendus ou loués, le commerce ferme", async () => {
    const { scene } = await dire(enVille(), "J'ouvre une forge dans mon échoppe.");
    const sans = { ...scene, fonctions: { pj: scene.fonctions!.pj!.filter((t) => t.commerce) } };
    const r = await minuit(sans, 185);
    expect(r.faits.join()).toContain("n'a plus les murs");
    expect(r.scene.fonctions?.pj ?? []).toEqual([]);
  });

  it("en face, c'est quelqu'un qu'il connaît : ses prix, puis sa ruine, lui arrivent à elle (V4-301)", async () => {
    const odile = {
      id: "odile", nom: "Odile", ville: "cite", seed: 7, chef: true, depuis: 4_800,
      depart: { bourse: 2, dette: 0, toit: "own", travail: "steady", metier: "artisan", sante: "well", faim: false, cran: 0, epuisees: [], repit: false, choc: false, absente: null, unie: false, enfants: 0 },
      ordinaire: { bourse: 2, toit: "own", travail: "steady" }, gestes: [], faits: [], gestion: { genre: "keeper", objet: "workshop", decisions: {} },
    } as unknown as VieSuivie;
    const avec = { vies: { gens: [odile], maux: {} } };
    const ouvert = (await dire(enVille(avec), "J'ouvre une forge dans mon échoppe.")).scene;
    expect(tenu(ouvert)!.commerce!.voisin).toMatchObject({ id: "odile", nom: "Odile", prix: "usual" });
    const poser = (s: SceneState, voisin: object, mains = 0): SceneState => ({ ...s, fonctions: { pj: s.fonctions!.pj!.map((t) => (t.commerce ? { ...t, commerce: { ...t.commerce, outillage: mains || t.commerce.outillage, voisin: { ...t.commerce.voisin, ...voisin } } } : t)) } });
    // Elle suit ses prix, et sa vie le retient.
    const monte = await minuit(poser(ouvert, { prix: "high" }), 185);
    const elle = monte.scene.vies!.gens[0]!;
    expect(elle.gestion!.decisions.price ?? "usual").toBe(tenu(monte.scene)!.commerce!.voisin.prix);
    // Morte ou partie, quelqu'un d'autre reprend.
    const partie = { ...ouvert, vies: { ...ouvert.vies!, gens: [{ ...odile, gestion: undefined }] } };
    expect(tenu((await minuit(partie, 185)).scene)!.commerce!.voisin.id).toBeUndefined();
  });
});
