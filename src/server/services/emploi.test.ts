import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { FonctionTenue } from "@/src/core/fonctions/fonction";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { MORES_AXES } from "@/src/core/worldgen/moeurs";
import { NOUVELLES_VALEURS } from "@/src/core/worldgen/valeurs";
import type { Database } from "@/src/types/database";

/** V4-296 — employer en jeu, base simulée : la bourse, la scène, le calendrier (360 jours, l'an 1200). */
const base = { bourse: 0, scene: null as SceneState | null, lectures: 0, routine: "artisan", amitie: 0 };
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

const { lireTesGens, repondreDeSesGens } = await import("./emploi");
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
const dire = (scene: SceneState, texte: string) => repondreDeSesGens(client, { ...qui, scene, texte });
const carte = async (scene: SceneState) => ((base.scene = scene), lireTesGens(client, { campaignId: "c", userId: "u" }));
const equipe = (s: SceneState) => s.fonctions!.pj!.find((t) => t.employes);

beforeEach(() => void Object.assign(base, { bourse: 1_000_000, scene: null, lectures: 0, routine: "artisan", amitie: 0 }));

describe("employer, en jeu (V4-296)", () => {
  it("la carte propose d'embaucher ; chacune de ses phrases est comprise", async () => {
    const [ligne] = await carte(enVille());
    expect(ligne!.gestes.map((g) => g.cle)).toEqual(["embaucher"]);
    let scene = enVille();
    for (let k = 0; k < 3; k++) scene = (await dire(scene, ligne!.gestes[0]!.phrase)).scene;
    expect(equipe(scene)!.employes).toHaveLength(3);
    const lignes = await carte(scene);
    expect(lignes).toHaveLength(4);
    for (const g of lignes[0]!.gestes.filter((x) => x.cle !== "embaucher")) expect((await dire(scene, g.phrase)).scene).not.toBe(scene);
    const r = await dire(scene, lignes[1]!.gestes[0]!.phrase);
    expect(equipe(r.scene)!.employes).toHaveLength(2);
    expect(r.faits[0]).toContain("renvoie");
  });

  it("V5-65 : dans la rue, on embauche comme sur le marché", async () => {
    const marche = enVille();
    const rue = enVille({ life: { ...marche.life!, placeType: "street" } });
    const [ligne] = await carte(rue);
    expect(equipe((await dire(rue, ligne!.gestes[0]!.phrase)).scene)!.employes).toHaveLength(1);
  });

  it("une saison passe : l'équipe rapporte, et mal payée trois saisons elle s'en va", async () => {
    let scene = (await dire(enVille(), "J'embauche quelqu'un pour mon échoppe.")).scene;
    const avant = base.bourse;
    const minuit = async (s: SceneState, jour: number) => vivreDeSesFonctions(client, { ...qui, scene: { ...s, time: { ...s.time, day: jour } } });
    const une = await minuit(scene, 185);
    expect(une.faits.join()).toContain("Tes gens");
    expect(base.bourse).not.toBe(avant);
    scene = (await dire(une.scene, "Je baisse les gages de mes gens.")).scene;
    const dits: string[] = [];
    for (let jour = 275; equipe(scene) && jour < 1_000; jour += 90) {
      const r = await minuit(scene, jour);
      dits.push(...r.faits);
      scene = r.scene;
    }
    expect(equipe(scene)).toBeUndefined();
    expect(dits.join()).toMatch(/s'en va : on paie mieux ailleurs/);
    // L'échoppe, elle, reste.
    expect(scene.fonctions!.pj!.some((t) => t.fonction.objet === "shop")).toBe(true);
  });

  it("une personne présente et nommée : elle quitte les gages à la journée, et peut refuser", async () => {
    const gages = { pj: [{ entityId: "mira", nom: "Mira", tache: "fabriquer" as const, parJourCp: 200, depuis: 1, payeJusqua: 10 }] };
    const scene = enVille({ present: [{ entityId: "mira", zone: "near" }] as never, gages });
    base.amitie = 60;
    const r = await dire(scene, "J'embauche Mira à la saison.");
    expect(equipe(r.scene)!.employes![0]).toMatchObject({ id: "mira", nom: "Mira", loyaute: 62 });
    expect(r.scene.gages!.pj).toEqual([]);
    base.amitie = -60;
    expect((await dire(scene, "J'embauche Mira à la saison.")).faits[0]).toContain("refuse");
    base.routine = "enfant";
    expect((await dire(scene, "J'embauche Mira à la saison.")).faits[0]).toContain("trop jeune");
  });

  it("sans échoppe à soi, personne ; une phrase ordinaire, ou qui parle de quelqu'un d'autre, ne lit rien", async () => {
    expect((await dire(enVille({ fonctions: {} }), "J'embauche quelqu'un pour mon échoppe.")).faits[0]).toContain("il faut une échoppe");
    base.lectures = 0;
    for (const texte of ["Je bois une bière.", "Je congédie Brann.", "J'engage Brann pour la journée."]) expect((await dire(enVille(), texte)).faits).toEqual([]);
    expect(base.lectures).toBe(0);
    expect(await carte(enVille({ fonctions: {} }))).toEqual([]);
  });
});
