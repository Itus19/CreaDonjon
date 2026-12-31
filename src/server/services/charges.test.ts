import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Fonction, FonctionTenue } from "@/src/core/fonctions/fonction";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { MORES_AXES } from "@/src/core/worldgen/moeurs";
import { NOUVELLES_VALEURS } from "@/src/core/worldgen/valeurs";
import type { Database } from "@/src/types/database";
import fr from "@/messages/fr.json";
import en from "@/messages/en.json";

/** V4-299 — le volet « Mes charges », base simulée : la scène, la bourse, le calendrier (360 jours, l'an 1200). */
const base = { bourse: 0, scene: null as SceneState | null, lectures: 0 };
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/marche", () => ({ marchesDe: async () => (base.lectures++, null) }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: id === "cite" ? "Brumeval" : "Port-Clair" })) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [], listBlocksByTypesForEntities: async () => [] }));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: async () => [] }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => base.scene }));
vi.mock("@/src/server/services/soloFin", () => ({ personnageDuJoueur: async () => ({ entityId: "pj", worldId: "w" }) }));
vi.mock("@/src/server/services/devoirs", () => ({ appartenanceDuPersonnage: async () => ({ appartenance: "resident", toit: null }) }));
vi.mock("@/src/server/services/hautsFaits", () => ({ ecrireHautsFaits: async () => 0 }));
vi.mock("@/src/server/services/reputation", () => ({ lireLaReserveDeRumeurs: async () => null }));
vi.mock("@/src/server/services/maisonDuPersonnage", () => ({ lireLaBourse: async () => base.bourse, bouger: async (_s: unknown, _p: unknown, cp: number) => ((base.bourse += cp), true) }));
vi.mock("@/src/server/services/worlds", () => ({ getCalendar: async () => (base.lectures++, {}) }));
vi.mock("@/src/core/rules/scene", async (vrai) => ({ ...(await vrai<object>()), sceneCalendarDate: () => ({}), saisonDeLaSimulation: (jour: number) => ({ annee: 1200 + Math.floor(jour / 360), saison: Math.floor((jour % 360) / 90) }) }));

const { lireTesCharges, tientQuelqueChose } = await import("./charges");
const { vivreDeSesFonctions } = await import("./fonctions");
const { repondreDeSonPouvoir } = await import("./gouverner");
const client = {} as SupabaseClient<Database>;
/** Une page par graine : la même ville, d'autres saisons. */
const page = (seed: number) => zSettlementBlockData.parse({
  __v: 1, seed, siteId: "s1", population: 8_000, zone: "ville", wealth: "modeste", biome: "grassland",
  history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map(() => 0), values: NOUVELLES_VALEURS.map(() => 0), services: { wealth: 1, food: 1, labour: 1, skilled: 1 } },
});
const tenue = (f: Partial<Fonction> & Pick<Fonction, "id" | "genre" | "objet">, plus: Partial<FonctionTenue> = {}): FonctionTenue => ({ fonction: { nom: f.objet, cityId: "cite", quartier: "craftsmen", gens: 0, decisions: {}, ...f }, depuis: 4_800, aCompter: 4_800, duCp: 0, coffreCp: 0, ...plus });
const EMPLOYE = (n: number) => ({ nom: `Gens ${n}`, seed: n, talent: "fair" as const, loyaute: 60, apprise: 0, malPayee: 0, depuis: 4_800 });
const MAISON = tenue({ id: "maison", genre: "owner", objet: "house", nom: "La maison du Gué", decisions: { use: "let" } }, { locataire: { nom: "Odile", seed: 3, duCp: 0 } });
const ECHOPPE = tenue({ id: "murs", genre: "owner", objet: "shop", decisions: { use: "empty" } });
const FORGE = tenue({ id: "forge", genre: "keeper", objet: "workshop", nom: "La forge" }, { commerce: { metier: "forge", talent: "fair", outillage: 0, reserveCp: 0, voisin: { nom: "Bran", seed: 2, prix: "usual", creuses: 0 } } });
const EQUIPE = tenue({ id: "equipe", genre: "employer", objet: "people", gens: 2 }, { employes: [EMPLOYE(1), EMPLOYE(2)] });
const TEMPLE = tenue({ id: "temple", genre: "master", objet: "temple", gens: 40 });
const BANDE = tenue({ id: "bande", genre: "company", objet: "band", gens: 5 });
const enVille = (tenues: FonctionTenue[], seed = 7): SceneState =>
  ({ ...emptyScene("place", { day: 10, hour: 8, minute: 0 }), fonctions: { pj: tenues }, life: { locationId: "place", cityId: "cite", placeType: "market", settlement: page(seed), workers: [], agenda: [], regime: null, computed: [], news: [] } }) as unknown as SceneState;
const volet = async (scene: SceneState) => {
  base.scene = scene;
  const r = await lireTesCharges(client, { campaignId: "c", userId: "u" });
  if ("refus" in r) throw new Error(r.refus);
  return r.charges;
};
const TOUT = [MAISON, ECHOPPE, FORGE, EQUIPE, TEMPLE, BANDE];

beforeEach(() => Object.assign(base, { bourse: 1_000_000, scene: null, lectures: 0 }));

describe("« Mes charges » (V4-299)", () => {
  it("sans fonction, rien de neuf : ni entrée, ni carte, ni lecture de plus", async () => {
    const s = enVille([]);
    expect(tientQuelqueChose(s, "pj")).toBe(false);
    expect(await volet(s)).toEqual([]);
    expect(base.lectures).toBe(0);
    expect(tientQuelqueChose(enVille([MAISON]), "pj")).toBe(true);
  });

  it("une carte par fonction, avec son écran, ses gestes et rien de ceux d'une autre", async () => {
    const charges = await volet(enVille(TOUT));
    expect(charges.map((c) => [c.id, c.ecran]).sort()).toEqual([["bande", "company"], ["equipe", "people"], ["forge", "trade"], ["maison", "property"], ["murs", "property"], ["temple", "body"]]);
    const de = (id: string) => charges.find((c) => c.id === id)!;
    expect(de("maison").ville).toBe("Brumeval");
    expect(de("maison").biens).toHaveLength(1);
    expect(de("forge").commerce[0]!.gestes.length).toBeGreaterThan(0);
    expect(de("equipe").gens).toHaveLength(3);
    expect(de("temple").gouverne.map((l) => l.texte)).toEqual(["L'entrée : à l'usage.", "Les cotisations : à l'usage."]);
    expect(de("temple").membres).toBe(40);
    expect(de("maison").confies[0]!.gestes[0]!.cle).toBe("confier");
    for (const c of charges) expect(c.compte, c.id).not.toBeNull();
  });

  it("une saison où rien n'est arrivé rend au volet son compte, au sou près", async () => {
    // Le compte vécu, sur trente villes : quand la saison est calme, il égale le compte annoncé.
    let calmes = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = enVille([MAISON], seed);
      const [annonce] = await volet(s);
      base.bourse = 1_000_000;
      await vivreDeSesFonctions(client, { campaignId: "c", worldId: "w", pcEntityId: "pj", callerId: "u", scene: { ...s, time: { ...s.time, day: 95 } } });
      const { formatCpFr } = await import("@/src/i18n/fr");
      if (formatCpFr(base.bourse - 1_000_000) === annonce!.compte!.solde) calmes++;
    }
    expect(calmes).toBeGreaterThan(20);
  });

  it("le compte annoncé ne bouge pas avec la graine : il ne trahit aucun incident à venir", async () => {
    const vus = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) vus.add(JSON.stringify((await volet(enVille([MAISON, TEMPLE, BANDE], seed))).map((c) => c.compte)));
    expect(vus.size).toBe(1);
  });

  it("ce qui manque dans des livres qu'il n'a pas ouverts ne quitte pas le serveur", async () => {
    const delegue = { nom: "Maëre", seed: 5, talent: "fair" as const, consigne: "hold" as const, depuis: 4_800, loyaute: 20, tente: true, jamais: false, ambition: false, pris: { cp: 4_321, saisons: 2, cause: "greed" as const } };
    const [c] = await volet(enVille([{ ...MAISON, delegue }]));
    expect(c!.delegue).toEqual({ nom: "Maëre", consigne: "hold" });
    expect(c!.aVoir).toEqual([]);
    expect(c!.compte!.couts.map((l) => l.quoi)).toContain("managed");
    expect(JSON.stringify(c)).not.toMatch(/4[ .]?321|43 po|greed|loyaute/);
    expect((await volet(enVille([{ ...MAISON, delegue: { ...delegue, su: true } }])))[0]!.aVoir).toEqual(["missing"]);
  });

  it("loin de la ville, ni compte ni décision ; ce qui attend passe devant", async () => {
    const loin = { ...MAISON, fonction: { ...MAISON.fonction, id: "loin", cityId: "port" } };
    const charges = await volet(enVille([loin, TEMPLE, { ...ECHOPPE, duCp: 50 }]));
    expect(charges.map((c) => c.id)).toEqual(["murs", "temple", "loin"]);
    expect(charges[2]).toMatchObject({ ville: "Port-Clair", ici: false, compte: null });
    expect(charges[2]!.biens.flatMap((l) => l.gestes)).toEqual([]);
  });

  it("régler une compagnie ou un temple change son compte, même là où le pouvoir est resté simple", async () => {
    const s = enVille([TEMPLE, BANDE]);
    const avant = await volet(s);
    for (const c of avant) for (const g of c.gouverne.flatMap((l) => l.gestes)) {
      const r = await repondreDeSonPouvoir(client, { campaignId: "c", worldId: "w", pcEntityId: "pj", pcName: "Ilan", callerId: "u", sessionEventId: "e", scene: s, texte: g.phrase, jet: () => 10 });
      expect(r.faits, g.phrase).toHaveLength(1);
      expect(r.scene.fonctions!.pj!.find((t) => t.fonction.id === c.id)!.fonction.decisions).not.toEqual({});
    }
  });

  it("chaque mot du volet est dans les deux langues", async () => {
    const { LIGNES, CAISSES } = await import("@/src/core/fonctions/comptes");
    const { ECRANS, RAISONS_DE_VOIR } = await import("@/src/core/fonctions/charges");
    const { CONSIGNES } = await import("@/src/core/fonctions/fonction");
    const { REGLAGES } = await import("@/src/core/fonctions/paroleDePouvoir");
    for (const m of [fr, en]) {
      const c = m.solo.charges as unknown as Record<string, Record<string, string>>;
      for (const l of LIGNES) expect(c.lignes![l], l).toBeTruthy();
      for (const e of ECRANS) expect(c.genre![e], e).toBeTruthy();
      for (const r of RAISONS_DE_VOIR) expect(c.aVoir![r], r).toBeTruthy();
      for (const x of CONSIGNES) expect(c.consigne![x], x).toBeTruthy();
      for (const x of new Set(Object.values(CAISSES))) expect(c.caisse![x], x).toBeTruthy();
      for (const genre of ["company", "master"] as const) for (const [levier, { crans }] of Object.entries(REGLAGES[genre]!)) for (const cran of Object.keys(crans)) expect((m.solo.gouverne.gestes as Record<string, string>)[`${levier}_${cran}`], `${levier}_${cran}`).toBeTruthy();
    }
  });
});
