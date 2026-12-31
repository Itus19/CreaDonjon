import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import type { Database } from "@/src/types/database";

/** V4-293 — la base est simulée : la bourse, la scène, le calendrier (360 jours, l'an 1200). */
const PJ = "11111111-1111-4111-8111-111111111111";
const base = { bourse: 0, scene: null as SceneState | null, mj: true, refuse: false, calendriers: 0 };
vi.mock("server-only", () => ({}));
// L'identifiant d'une fonction donnée fait la graine de ses saisons : tiré au hasard, un loyer impayé changeait le compte une fois sur dix. Ici, une saison ordinaire.
let donnees = 7;
vi.mock("node:crypto", async (vrai) => ({ ...(await vrai<object>()), randomUUID: () => `00000000-0000-4000-8000-${String(donnees++).padStart(12, "0")}` }));
vi.mock("@/src/server/repos/campaigns", () => ({ isCampaignGm: async () => base.mj, listCampaignCharacters: async () => [{ entity_id: PJ, is_pc: true }] }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async () => [{ id: PJ, name: "Ilan" }] }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene, putSceneState: async (_s: unknown, p: { state: SceneState }) => void (base.scene = p.state) }));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: async () => ({ worldId: "w" }) }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({ lireLaBourse: async () => base.bourse, bouger: async (_s: unknown, _p: unknown, cp: number) => !base.refuse && ((base.bourse += cp), true) }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => (base.calendriers++, {}) }));
vi.mock("@/src/core/rules/scene", async (vrai) => ({ ...(await vrai<object>()), saisonDeLaSimulation: (jour: number) => ({ annee: 1200 + Math.floor(jour / 360), saison: Math.floor((jour % 360) / 90) }) }));

const { fonctionsDeLaTable, jouerUneFonction, vivreDeSesFonctions, zGesteDeFonction } = await import("./fonctions");
const client = {} as SupabaseClient<Database>;
const settlement = zSettlementBlockData.parse({ __v: 1, seed: 7, siteId: "s1", population: 4_000, zone: "ville", wealth: "modeste", biome: "grassland" });
const enVille = (jour: number, cityId = "cite"): SceneState =>
  ({ ...emptyScene("place", { day: jour, hour: 8, minute: 0 }), life: { locationId: "place", cityId, placeType: "market", settlement, workers: [], agenda: [], regime: null, computed: [], news: [] } }) as unknown as SceneState;
const jouer = (geste: unknown) => jouerUneFonction(client, { campaignId: "c", userId: "u", geste: zGesteDeFonction.parse(geste) });
const minuit = (scene: SceneState) => vivreDeSesFonctions(client, { scene, campaignId: "c", worldId: "w", pcEntityId: PJ, callerId: "u" });
const MAISON = { kind: "donner", pcEntityId: PJ, genre: "owner", objet: "house", nom: "La maison du Gué" };
const auJour = (jour: number, cityId?: string): SceneState => ({ ...enVille(jour, cityId), fonctions: base.scene!.fonctions! });

beforeEach(() => void ((donnees = 7), Object.assign(base, { bourse: 0, scene: enVille(10), mj: true, refuse: false, calendriers: 0 })));

describe("le MJ donne et retire (V4-293)", () => {
  it("une maison se donne, se lit avec son compte, se retire ; l'histoire n'en sait rien", async () => {
    expect(await jouer(MAISON)).toEqual({ faits: ["Ilan tient désormais : La maison du Gué."] });
    const vue = await fonctionsDeLaTable(client, { campaignId: "c", userId: "u" });
    if (typeof vue === "string") throw new Error(vue);
    expect(vue.personnes[0]!.fonctions).toMatchObject([{ nom: "La maison du Gué", genre: "owner", duCp: 0, compte: { caisse: "purse" } }]);
    await jouer({ kind: "retirer", pcEntityId: PJ, id: vue.personnes[0]!.fonctions[0]!.id });
    expect(base.scene!.fonctions![PJ]).toEqual([]);
    expect(base.scene!.faitsQuiPesent).toBeUndefined();
  });
  it("une charge de ville, donnée ou retirée, se dit à l'histoire", async () => {
    await jouer({ ...MAISON, genre: "office", objet: "judge", nom: "Juge de Brumeval" });
    await jouer({ kind: "retirer", pcEntityId: PJ, id: base.scene!.fonctions![PJ]![0]!.fonction.id });
    expect(base.scene!.faitsQuiPesent).toMatchObject([{ genre: "fonction_prise", ville: "s1", force: 1, titre: "Ilan tient désormais : Juge de Brumeval" }, { genre: "fonction_perdue" }]);
  });
  it("réservé au MJ ; en ville ; pour un personnage de la table ; et une fonction qui existe", async () => {
    expect(zGesteDeFonction.safeParse({ ...MAISON, objet: "judge" }).success).toBe(false);
    expect(await jouer({ ...MAISON, pcEntityId: "22222222-2222-4222-8222-222222222222" })).toEqual({ erreur: "Ce personnage n'est pas de la campagne." });
    expect(await jouer({ kind: "retirer", pcEntityId: PJ, id: "rien" })).toEqual({ erreur: "Ce personnage ne tient pas cette fonction." });
    base.scene = emptyScene("route", { day: 10, hour: 8, minute: 0 });
    expect(await jouer(MAISON)).toEqual({ erreur: "La scène n'est pas dans une ville." });
    base.mj = false;
    expect(await jouer(MAISON)).toBe("forbidden");
    expect(await fonctionsDeLaTable(client, { campaignId: "c", userId: "u" })).toBe("forbidden");
  });
});

describe("les saisons passent (V4-293)", () => {
  beforeEach(async () => void (await jouer(MAISON), (base.calendriers = 0)));

  it("la saison entamée ne compte pas ; la suivante paie une fois, et une seule", async () => {
    expect((await minuit(auJour(95))).faits).toEqual([]);
    const r = await minuit(auJour(181));
    expect(base.bourse).toBeGreaterThan(0);
    expect(r.faits[0]).toContain("La maison du Gué, la saison : le personnage reçoit");
    const gagne = base.bourse;
    expect((await minuit(r.scene)).faits).toEqual([]);
    expect(base.bourse).toBe(gagne);
  });
  it("au loin, rien ne se compte ni ne se lit ; au retour, tout, et de moins en moins", async () => {
    expect((await minuit(auJour(400, "ailleurs"))).faits).toEqual([]);
    expect(base.calendriers).toBe(0);
    expect((await minuit(auJour(460))).faits[0]).toContain("4 saisons");
  });
  it("si la bourse ne bouge pas, rien n'est compté : le prochain minuit rattrapera", async () => {
    base.refuse = true;
    const s = auJour(181);
    expect(await minuit(s)).toEqual({ scene: s, faits: [], ruines: [] });
  });
  it("à la table, le MJ compte d'un geste", async () => {
    base.scene = auJour(181);
    const r = await jouer({ kind: "compter", pcEntityId: PJ });
    expect(r).toMatchObject({ faits: [expect.stringContaining("La maison du Gué")] });
    expect(base.scene!.fonctions![PJ]![0]!.aCompter).toBe(4_802);
  });
});
