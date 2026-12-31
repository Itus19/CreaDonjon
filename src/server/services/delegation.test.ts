import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FonctionTenue } from "@/src/core/fonctions/fonction";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { MORES_AXES } from "@/src/core/worldgen/moeurs";
import { NOUVELLES_VALEURS } from "@/src/core/worldgen/valeurs";
import type { Database } from "@/src/types/database";

/** V4-297 — confier une fonction en jeu, base simulée : la bourse, la scène, le calendrier (360 jours, l'an 1200). */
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

const { lireCeQueTuConfies, repondreDeSesDelegations } = await import("./delegation");
const { vivreDeSesFonctions } = await import("./fonctions");
const { paroleDeBien } = await import("@/src/core/fonctions/posseder");
const { paroleDEmploi } = await import("@/src/core/fonctions/employer");
const { paroleDeCommerce } = await import("@/src/core/fonctions/tenir");
const client = {} as SupabaseClient<Database>;
const page = zSettlementBlockData.parse({
  __v: 1, seed: 7, siteId: "s1", population: 8_000, zone: "ville", wealth: "modeste", biome: "grassland",
  history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map(() => 0), values: NOUVELLES_VALEURS.map(() => 0), services: { wealth: 1, food: 1, labour: 1, skilled: 1 } },
});
const ECHOPPE: FonctionTenue = { fonction: { id: "owner:cite:shop:craftsmen", genre: "owner", objet: "shop", nom: "L'échoppe", cityId: "cite", quartier: "craftsmen", gens: 0, decisions: { use: "empty" } }, depuis: 4_800, aCompter: 4_801, duCp: 0, coffreCp: 0 };
const enVille = (plus: Partial<SceneState> = {}): SceneState =>
  ({ ...emptyScene("place", { day: 10, hour: 8, minute: 0 }), fonctions: { pj: [ECHOPPE] }, life: { locationId: "place", cityId: "cite", placeType: "market", settlement: page, workers: [], agenda: [], regime: null, computed: [], news: [] }, ...plus }) as unknown as SceneState;
const qui = { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Ilan", callerId: "u", sessionEventId: "e" };
const MAISON: FonctionTenue = { ...ECHOPPE, fonction: { ...ECHOPPE.fonction, id: "owner:cite:house:craftsmen", objet: "house", nom: "La maison", decisions: { use: "let", rent: "usual" } } };
const avec = (t: FonctionTenue, plus: Partial<SceneState> = {}) => enVille({ fonctions: { pj: [t] }, ...plus });
const jets: unknown[] = [];
let de = 30;
const dire = (scene: SceneState, texte: string) => repondreDeSesDelegations(client, { ...qui, scene, texte, jet: (c, a) => (jets.push([c, a]), de) });
const carte = async (scene: SceneState) => ((base.scene = scene), lireCeQueTuConfies(client, { campaignId: "c", userId: "u" }));
const minuit = (s: SceneState, jour: number) => vivreDeSesFonctions(client, { ...qui, scene: { ...s, time: { ...s.time, day: jour } } });
const tenue = (s: SceneState) => s.fonctions!.pj![0]!;
const vole = (t: FonctionTenue, su?: true): FonctionTenue => ({ ...t, delegue: { ...t.delegue!, pris: { cp: 4_000, saisons: 2, cause: "greed" }, ...(su ? { su } : {}) } });

beforeEach(() => {
  Object.assign(base, { bourse: 1_000_000, scene: null, lectures: 0, amitie: 0 });
  jets.length = 0;
  de = 30;
});

describe("confier une fonction, en jeu (V4-297)", () => {
  it("la carte propose de confier ; chaque phrase est comprise, et par ce geste seul", async () => {
    const [seule] = await carte(avec(MAISON));
    expect(seule!.gestes.map((g) => g.cle)).toEqual(["confier"]);
    const { scene, faits } = await dire(avec(MAISON), seule!.gestes[0]!.phrase);
    expect(faits[0]).toContain("Le personnage confie à");
    for (const s of [scene, avec(vole(tenue(scene), true)), avec({ ...MAISON, usurpee: { nom: "Ode", depuis: 4_803 } })]) {
      for (const g of (await carte(s))[0]!.gestes) {
        expect([paroleDeBien(g.phrase), paroleDEmploi(g.phrase), paroleDeCommerce(g.phrase)], g.phrase).toEqual([null, null, null]);
        expect((await dire(s, g.phrase)).faits, g.phrase).toHaveLength(1);
      }
    }
  });

  it("les saisons passent : la personne rend ses comptes ; annuler le tour remet l'état d'avant", async () => {
    const { scene } = await dire(avec(MAISON), "Je confie ma maison à quelqu'un.");
    const r = await minuit(scene, 185);
    expect(r.faits.join(" ")).toContain("rend ses comptes : garde");
    expect(tenue(r.scene).delegue).toBeDefined();
    expect(tenue(scene).aCompter).toBe(4_801);
    expect((await minuit(r.scene, 186)).faits).toEqual([]);
  });

  it("changer la consigne garde la même personne ; reprendre la main la congédie", async () => {
    const { scene } = await dire(avec(MAISON), "Je confie ma maison à quelqu'un.");
    const nom = tenue(scene).delegue!.nom;
    const r = await dire(scene, `Je confie ma maison à ${nom}, avec la consigne d'étendre.`);
    expect(tenue(r.scene).delegue).toEqual({ ...tenue(scene).delegue, consigne: "grow" });
    expect(tenue((await dire(r.scene, "Je reprends en main ma maison.")).scene).delegue).toBeUndefined();
  });

  it("un détournement ne se voit nulle part tant qu'il n'est pas découvert", async () => {
    const honnete = (await dire(avec(MAISON), "Je confie ma maison à quelqu'un.")).scene;
    const voleur = avec(vole(tenue(honnete)));
    expect(await carte(voleur)).toEqual(await carte(honnete));
    de = 1;
    const rate = await dire(voleur, "Je vérifie les livres de ma maison.");
    expect(rate.faits).toEqual((await dire(honnete, "Je vérifie les livres de ma maison.")).faits);
    expect((await dire(rate.scene, "Je vérifie les livres de ma maison.")).faits[0]).toContain("déjà regardé");
    expect((await dire(voleur, "Je réclame ce qui manque dans les livres de ma maison.")).scene).toBe(voleur);
  });

  it("trouvé, il se dit avec sa somme et sa cause, et la moitié se réclame", async () => {
    const voleur = avec(vole(tenue((await dire(avec(MAISON), "Je confie ma maison à quelqu'un.")).scene)));
    const vu = await dire(voleur, "Je vérifie les livres de ma maison.");
    expect(jets).toEqual([["investigation", "normal"]]);
    expect(vu.faits[0]).toContain("Les livres mentent : en 2 saisons");
    expect((await carte(vu.scene))[0]!.gestes[0]!.cle).toBe("reclamer");
    const avant = base.bourse;
    const rendu = await dire(vu.scene, (await carte(vu.scene))[0]!.gestes[0]!.phrase);
    expect(base.bourse - avant).toBe(2_000);
    expect(tenue(rendu.scene).delegue).toBeUndefined();
    de = 1;
    expect((await dire(voleur, "Je paie quelqu'un pour vérifier les livres de ma maison.")).faits[0]).toContain("Les livres mentent");
    base.bourse = 0;
    expect((await dire(voleur, "Je paie quelqu'un pour vérifier les livres de ma maison.")).faits[0]).toContain("la bourse n'y suffit pas");
  });

  it("usurpée, elle ne rapporte plus rien ; la justice la rend, si la ville tient", async () => {
    const prise = avec({ ...MAISON, usurpee: { nom: "Ode", depuis: 4_803 } });
    const avant = base.bourse;
    const r = await minuit(prise, 185);
    expect([r.faits, base.bourse]).toEqual([[], avant]);
    const rendue = await dire(prise, "Je réclame ma maison devant la justice.");
    expect(rendue.faits[0]).toContain("lui revient");
    expect(tenue(rendue.scene).usurpee).toBeUndefined();
    expect(base.bourse).toBeLessThan(avant);
    const troublee = enVille().life!;
    const sans = { ...prise, life: { ...troublee, settlement: { ...page, history_present: { ...page.history_present!, stability: 0.1 } } } };
    expect((await dire(sans, "Je réclame ma maison devant la justice.")).faits[0]).toContain("trop troublée");
  });

  it("une charge élective laissée des années sans personne passe à quelqu'un d'autre ; confiée, elle reste", async () => {
    const charge: FonctionTenue = { ...MAISON, fonction: { ...MAISON.fonction, id: "master:cite:guild", genre: "master", objet: "guild", nom: "La guilde", decisions: {} } };
    const seule = await minuit(avec(charge), 10 + 360 * 4);
    expect(seule.scene.fonctions?.pj ?? []).toEqual([]);
    expect(seule.faits.join()).toMatch(/personne/);
    const { scene } = await dire(avec(charge), "Je confie ma guilde à quelqu'un.");
    expect((await minuit(scene, 10 + 360 * 4)).scene.fonctions!.pj).toHaveLength(1);
  });

  it("une phrase ordinaire ne lit rien", async () => {
    for (const texte of ["Je confie un secret à Mira.", "Je vérifie ma lame.", "Je réclame justice.", "Je reprends mon souffle."]) expect((await dire(avec(MAISON), texte)).faits, texte).toEqual([]);
    expect(base.lectures).toBe(0);
  });
});
