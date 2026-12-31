import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { PresentQuiParle } from "@/src/core/rules/parolesDuTour";
import { blocHistoire } from "@/src/core/worldgen/history/histoire";
import { MONDE_ESSAI } from "@/src/core/worldgen/history/mondeEssai";
import type { LigneAgenda } from "@/src/core/worldgen/agenda";
import type { Absent } from "@/src/core/worldgen/testimony";
import type { SceneState } from "@/src/core/rules/scene";

/** V4-22 — Câblage : ce qui s'écrit pour chaque parole, et ce qui ne se lit que quand il le faut. Les tirages sont testés dans `src/core/rules/parolesDuTour.test.ts`. */

vi.mock("server-only", () => ({}));
const appels: [string, Record<string, unknown>][] = [];
const note = (nom: string, rend: unknown) => async (_s: unknown, p: Record<string, unknown>) => (appels.push([nom, p]), rend);
let absents: Absent[];
let aveuOk: boolean;
let blocs: unknown[];
vi.mock("@/src/server/services/absents", () => ({ absentsDontParler: async () => (appels.push(["absents", {}]), absents) }));
vi.mock("@/src/server/services/aveux", () => ({ appliquerAveu: async (_s: unknown, p: Record<string, unknown>) => (appels.push(["aveu", p]), { ok: aveuOk, raison: "deja_connu" }) }));
vi.mock("@/src/server/services/lifeAgenda", () => ({ inscrireRendezVous: note("agenda", { ok: true }) }));
vi.mock("@/src/server/services/npcKnowledge", () => ({ shareNpcKnowledge: note("partage", true), spreadRumour: note("rumeur", true) }));
vi.mock("@/src/server/services/reputation", () => ({ raconterSaReputation: note("reputation", 1) }));
vi.mock("@/src/server/services/testimony", () => ({ noterTemoignage: note("temoignage", { ok: true, entityId: "m" }) }));
vi.mock("@/src/server/services/turnContext", () => ({ resolveMoveTargets: async () => (appels.push(["lieux", {}]), [{ id: "fanal", name: "Le Fanal" }]) }));
vi.mock("@/src/server/services/visibility", () => ({ buildViewerForWorld: async () => ({ kind: "user" }) }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: "Le Chaudron" })) }));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listReputationFacetDiscoveries: async () => (appels.push(["entendues", {}]), []) }));
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async () => blocs,
  getLegendsForWorld: async () => (appels.push(["legendes", {}]), { presentYear: 800, legends: [["epidemic:300:b-1", 3, 0, "r-1", null, 0]] }),
}));

vi.mock("@/src/server/services/accents", () => ({ motsEntendus: async () => (appels.push(["mots", {}]), ["vesh", "ta", "oru"]) }));

const { direLaParole } = await import("./parolesDuTour");
const supabase = {} as SupabaseClient<Database>;
const ville = { __v: 1, seed: 5, population: 9000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [] };
const scene = (agenda: LigneAgenda[] = []) => ({ locationId: "chaudron", time: { day: 3, hour: 14, minute: 0 }, present: [], sketches: [], life: { locationId: "chaudron", cityId: "ville", settlement: ville, agenda } }) as unknown as SceneState;
const bran = (extra: Partial<PresentQuiParle> = {}): PresentQuiParle => ({ id: "bran", name: "Bran", archetype: "personnel_de_lieu", poles: [], motive: null, ressenti: {}, facade: null, objets: [], peutRecevoir: true, parle: null, parlerDejaEntendu: true, aUneFiche: true, confidences: [], sait: [], ...extra });
const dire = (text: string, presents = [bran()], s = scene(), eventId = "tour-1") =>
  direLaParole(supabase, { worldId: "w", campaignId: "c", sessionId: "s", eventId, playerEntityId: "pj", callerId: "u", text }, { scene: s, graine: 42, presents, dejaAnnonces: new Set() });
const noms = () => appels.map(([n]) => n);

beforeEach(() => {
  appels.length = 0;
  absents = [{ id: "m", notableId: null, label: "Mabelle", deLaVille: true, enVue: true }];
  aveuOk = true;
  blocs = [];
});

describe("direLaParole (V4-22)", () => {
  it("un tour sans parole ne lit et n'écrit rien", async () => {
    expect(await dire("Je m'assieds près du feu.")).toBeNull();
    expect(await dire("Je m'assieds près du feu.", [])).toBeNull();
    expect(appels).toEqual([]);
  });

  it("où est Mabelle : le témoignage se note, attribué, lié au tour", async () => {
    const r = await dire("Je demande à Bran où est Mabelle.");
    expect(r!.texte).toBe("Bran répond au personnage au sujet de Mabelle : « L'après-midi, on trouve d'habitude cette personne dans son logis. »");
    expect(appels.find(([n]) => n === "temoignage")![1]).toMatchObject({ sessionEventId: "tour-1", propose: { informant_id: "bran", about_id: "m" }, absents: [{ id: "m" }] });
  });

  it("un refus ne s'écrit nulle part : le récit sait seulement qu'il refuse", async () => {
    const r = await dire("Je demande à Bran où est Mabelle.", [bran({ ressenti: { friendship_hostility: -60 } })]);
    expect(r!.texte).toBe("Bran refuse de dire où trouver Mabelle.");
    expect(noms()).not.toContain("temoignage");
  });

  it("un rendez-vous demandé s'inscrit à l'agenda, borné par les lieux accessibles", async () => {
    const r = await dire("Bran, retrouvons-nous demain matin au Fanal.");
    expect(r!.texte).toContain("Le Fanal, demain, à 9 heures");
    expect(appels.find(([n]) => n === "agenda")![1]).toMatchObject({ propose: { who: "bran", place_id: "fanal", day_offset: 1, hour: 9 }, personnes: ["bran"], lieux: ["chaudron", "fanal"] });
  });

  it("une confidence découvre l'élément cité ; refusée par le moteur, elle ne se dit pas", async () => {
    const presents = [bran({ confidences: [{ repere: "limit:0", texte: "Le mensonge" }], ressenti: { trust_distrust: 60 } })];
    const tours = Array.from({ length: 40 }, (_, i) => `t${i}`);
    const dites = [];
    for (const t of tours) dites.push(await dire("Je remercie Bran, dis-je.", presents, scene(), t));
    const aveux = appels.filter(([n]) => n === "aveu");
    expect(aveux.length).toBeGreaterThan(3);
    expect(aveux[0]![1]).toMatchObject({ npcId: "bran", repere: "limit:0", presentIds: ["bran"] });
    expect(dites.filter((d) => d?.texte.includes("« Le mensonge »"))).toHaveLength(aveux.length);
    aveuOk = false;
    for (const t of tours) expect((await dire("Je remercie Bran, dis-je.", presents, scene(), t))?.texte ?? "").not.toContain("Le mensonge");
  });

  it("une légende vient de l'histoire de la ville, lue seulement quand on la raconte", async () => {
    blocs = [{ entity_id: "ville", block_type: "text", display: { label: "Histoire" }, data: blocHistoire([{ year: 300, text: "Épidémie partie de Gué." }]) }];
    expect((await dire("Bran, connais-tu une légende ?"))!.texte).toContain("Épidémie partie de Gué");
    blocs = [];
    expect((await dire("Bran, connais-tu une légende ?"))!.texte).toBe("Bran ne connaît pas d'histoire d'autrefois à raconter.");
  });
});

describe("la barrière de la langue (V4-378)", () => {
  const etrangere = (l: object = {}): SceneState => {
    const s = scene();
    const settlement = { ...ville, peoples: [{ key: "c-vrie", share: 1000 }], history_present: { languages: { people: { key: "c-vrie", name: "Vriens" } } } };
    return { ...s, life: { ...s.life, placeType: "tavern", workers: [], settlement: { ...MONDE_ESSAI.sites[0]!.settlement, ...settlement } }, langues: { pj: { origine: { key: "c-loin", name: "Orants" }, choisies: [], regles: [], dites: [], ...l } } } as unknown as SceneState;
  };
  const sonSecret = bran({ ressenti: { trust_distrust: 90 }, confidences: [{ repere: "aspiration:0", texte: "Bran veut fuir la ville." }] as never });

  it("sans langue commune : elle a parlé, et dans quelle langue ; rien de ce qu'elle a dit ne se décide ni ne s'écrit", async () => {
    for (const phrase of ["Je demande à Bran où est Mabelle.", "Bran, retrouvons-nous demain au Fanal.", "Je demande : qui commande ici ?", "Je parle à Bran."]) {
      appels.length = 0;
      const r = await dire(phrase, [sonSecret], etrangere());
      expect(r!.texte).toContain("la langue du peuple de Vriens");
      expect(r!.texte).toContain("« vesh ta oru »");
      expect(r!.texte).not.toMatch(/Mabelle|logis|fuir/);
      expect(noms()).toEqual(["mots"]);
    }
  });
  it("les gestes passent sans un mot, et sans rien lire", async () => {
    expect((await dire("Je salue Bran.", [bran()], etrangere()))!.texte).toMatch(/signe/);
    expect((await dire("Je montre la lettre à Bran.", [bran()], etrangere()))!.texte).toContain("Bran");
    expect(noms()).toEqual([]);
  });
  it("personne ne parle au personnage de soi-même dans une langue qu'il ne saisit pas", async () => {
    for (let i = 0; i < 40; i++) expect(await dire("Je m'assieds.", [sonSecret, bran({ id: "x", name: "Odon" })], etrangere(), `t${i}`)).toBeNull();
  });
  it("Compréhension des langues : on l'écoute, on ne lui demande rien", async () => {
    expect((await dire("Je demande à Bran où est Mabelle.", [bran()], etrangere({ sort: "understands" })))!.texte).toContain("il ne peut qu'écouter");
    expect(noms()).toEqual([]);
  });
  it("à demi : on répond, sans se confier", async () => {
    const demi = etrangere({ origine: { key: "c-fille", name: "Vrelins", from: "c-vrie" } });
    expect((await dire("Je demande à Bran où est Mabelle.", [bran()], demi))!.texte).toContain("logis");
    for (let i = 0; i < 60; i++) await dire("Je parle à Bran.", [sonSecret], demi, `t${i}`);
    expect(noms()).not.toContain("aveu");
  });
});
