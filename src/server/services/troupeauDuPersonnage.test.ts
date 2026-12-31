import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { zFonctionsTenues } from "@/src/core/fonctions/fonction";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { MORES_AXES } from "@/src/core/worldgen/moeurs";
import { NOUVELLES_VALEURS } from "@/src/core/worldgen/valeurs";
import type { Database } from "@/src/types/database";

/** V4-385 — un troupeau en jeu, base simulée : la bourse, la scène, le calendrier (360 jours, l'an 1200), sans carte du monde. */
const base = { bourse: 0, scene: null as SceneState | null, lectures: 0 };
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: "Brumeval" })) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/services/marche", () => ({ marchesDe: async () => null }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w" }) }));
vi.mock("@/src/server/services/devoirs", () => ({ appartenanceDuPersonnage: async () => ({ appartenance: "resident", toit: null }) }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({ lireLaBourse: async () => (base.lectures++, base.bourse), bouger: async (_s: unknown, _p: unknown, cp: number) => ((base.bourse += cp), true) }));
vi.mock("@/src/server/services/worlds", async () => ({ getCalendar: async () => (base.lectures++, (await import("@/src/core/calendar/defaultCalendar")).DEFAULT_CALENDAR) }));
vi.mock("@/src/core/rules/scene", async (vrai) => ({ ...(await vrai<object>()), saisonDeLaSimulation: (jour: number) => ({ annee: 1200 + Math.floor(jour / 360), saison: Math.floor((jour % 360) / 90) }) }));

const { lireTesTroupeaux, repondreDeSonTroupeau } = await import("./troupeauDuPersonnage");
const { lireCeQueTuPossedes } = await import("./biens");
const { vivreDeSesFonctions } = await import("./fonctions");
const client = {} as SupabaseClient<Database>;
const page = zSettlementBlockData.parse({
  __v: 1, seed: 7, siteId: "s1", population: 8_000, zone: "ville", wealth: "modeste", biome: "grassland",
  history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map(() => 0), values: NOUVELLES_VALEURS.map(() => 0), services: { wealth: 1, food: 1, labour: 1, skilled: 1 } },
});
const enVille = (jour: number): SceneState => ({ ...emptyScene("place", { day: jour, hour: 8, minute: 0 }), life: { locationId: "place", cityId: "cite", placeType: "market", settlement: page, quartiers: { ici: "market", ville: ["market"] }, workers: [], residents: [] } }) as unknown as SceneState;
const qui = { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Ilan", callerId: "u", sessionEventId: "e" };
const dire = (scene: SceneState, texte: string) => repondreDeSonTroupeau(client, { ...qui, scene, texte });
const carte = async (scene: SceneState) => ((base.scene = scene), lireTesTroupeaux(client, { campaignId: "c", userId: "u" }));
const auJour = (scene: SceneState, day: number): SceneState => ({ ...scene, time: { ...scene.time, day } });

beforeEach(() => void Object.assign(base, { bourse: 100_000, scene: null, lectures: 0 }));

describe("un troupeau, en jeu (V4-385)", () => {
  it("l'acheter, le voir vivre une année, régler ce qu'on en fait, le vendre : par les seules phrases de la carte", async () => {
    const offre = (await carte(enVille(10)))[0]!;
    expect(offre).toMatchObject({ gestes: [{ cle: "acheter", phrase: "J'achète un troupeau de 10 brebis." }] });
    let { scene } = await dire(enVille(10), offre.gestes[0]!.phrase);
    expect(base.bourse).toBe(98_000);
    expect(scene.fonctions!.pj![0]).toMatchObject({ fonction: { objet: "herd", gens: 10 }, troupeau: { espece: "ewe", adultes: 10 } });

    // Un an plus tard : les agneaux du printemps, la tonte, le berger.
    const an = await vivreDeSesFonctions(client, { ...qui, scene: auJour(scene, 455) });
    expect(an.faits).toHaveLength(2);
    expect(an.faits[1]).toMatch(/petits sont nés/);
    expect(an.faits[1]).toMatch(/Il compte \d+ brebis/);
    scene = an.scene;

    // La liste des murs ne le répète pas ; la carte dit ses gestes.
    base.scene = scene;
    expect((await lireCeQueTuPossedes(client, { campaignId: "c", userId: "u" })).some((l) => l.texte.includes("troupeau"))).toBe(false);
    const ligne = (await carte(scene))[0]!;
    expect(ligne.gestes.map((g) => g.cle)).toEqual(["agrandir", "petits", "ceder", "soigner", "negliger", "vendre"]);
    const garde = await dire(scene, ligne.gestes.find((g) => g.cle === "petits")!.phrase);
    expect(garde.scene.fonctions!.pj![0]!.fonction.decisions).toEqual({ young: "keep" });
    const avant = base.bourse;
    const vendu = await dire(garde.scene, ligne.gestes.find((g) => g.cle === "vendre")!.phrase);
    expect(vendu.scene.fonctions?.pj ?? []).toEqual([]);
    expect(base.bourse).toBeGreaterThan(avant);
  });

  it("la scène garde les bêtes, et une bête d'ailleurs ne se vend pas ici", async () => {
    const { scene } = await dire(enVille(10), "J'achète un troupeau de cinq vaches.");
    expect(zFonctionsTenues.parse(JSON.parse(JSON.stringify(scene.fonctions!.pj)))[0]!.troupeau).toEqual({ espece: "cow", adultes: 5, jeunes: [] });
    const non = await dire(enVille(10), "J'achète un troupeau de chameaux.");
    expect(non.faits[0]).toContain("Personne n'élève de chameaux");
    expect(non.scene.fonctions).toBeUndefined();
  });

  it("sans de quoi payer, rien n'est conclu ; une phrase qui n'en parle pas ne lit rien", async () => {
    base.bourse = 100;
    expect((await dire(enVille(10), "J'achète dix brebis.")).faits[0]).toContain("rien n'est conclu");
    base.lectures = 0;
    expect((await dire(enVille(10), "Je salue l'aubergiste.")).faits).toEqual([]);
    expect(base.lectures).toBe(0);
  });
});
