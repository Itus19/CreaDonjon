import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { TurnOutcome } from "@/lib/solo/types";

/**
 * V3.2-276 — l'ordre des suites d'un tour. Chaque étape simulée note son début et sa fin
 * (après une courte attente) : on vérifie les dépendances écrites dans `apresTour.ts` (une étape
 * qui en suit une autre commence après sa fin) et que les étapes indépendantes se chevauchent.
 */

const journal: string[] = [];
let echoue = new Set<string>();

function etape<T>(nom: string, valeur: T) {
  return async (): Promise<T> => {
    journal.push(`début ${nom}`);
    await new Promise((r) => setTimeout(r, 15));
    journal.push(`fin ${nom}`);
    if (echoue.has(nom)) throw new Error(`échec simulé : ${nom}`);
    return valeur;
  };
}

vi.mock("@/src/server/services/sceneSketches", () => ({ anchorSketchesNamedInText: () => etape("esquisses", undefined)() }));
vi.mock("@/src/server/services/npcSheet", () => ({ ensureNpcSheetsForPresents: () => etape("fiches", undefined)() }));
vi.mock("@/src/server/services/checkClues", () => ({
  revealCluesFromCheck: () => etape("indices", { facts: ["indice"], revealed: 1, intrigueClues: [{ seed: 1, text: "piste" }] })(),
  revealAcFromAttack: () => etape("ca", true)(),
}));
vi.mock("@/src/server/services/intrigues", () => ({ ouvrirQuetesDIntrigue: () => etape("quetesIntrigue", ["quête d'intrigue"])() }));
vi.mock("@/src/server/services/npcKnowledge", () => ({ observePcAtSight: () => etape("observation", 0)() }));
vi.mock("@/src/server/services/reputation", () => ({ entendreParlerDuPersonnage: () => etape("rumeurs", 0)() }));
vi.mock("@/src/server/services/comptoir", () => ({ negoceApresTour: () => etape("commerce", { facts: ["on parle du sel"], sceneARelire: false })() }));
vi.mock("@/src/server/services/presentsDuTour", () => ({
  presentsDuTour: (_s: unknown, p: { seTaisent?: boolean }) => {
    silences.push(p.seTaisent === true);
    return etape("gestes", { faits: ["Mabelle essuie une chope"], sceneARelire: true })();
  },
}));
vi.mock("@/src/server/services/quetesDuTour", () => ({
  quetesDuTour: (_s: unknown, p: { offrir: boolean }) => {
    offresPermises.push(p.offrir);
    return etape("quetesDuTour", { faits: ["Mira confie une tâche"], sceneARelire: true, offre: p.offrir })();
  },
}));
const { notees, piegesVus, silences, offresPermises } = vi.hoisted(() => ({ silences: [] as boolean[], offresPermises: [] as boolean[], notees: [] as string[][], piegesVus: [] as { aBouge: boolean; detail?: unknown }[] }));
vi.mock("@/src/server/services/suitesAuJournal", () => ({
  noterLesSuites: async (_s: unknown, p: { faits: string[] }) => {
    if (echoue.has("journal")) throw new Error("échec simulé : journal");
    notees.push([...p.faits]);
  },
}));
vi.mock("@/src/server/services/piegesSolo", () => ({
  piegesApresTour: async (_s: unknown, p: { aBouge: boolean; detail?: unknown }) => {
    piegesVus.push(p);
    return [];
  },
}));
vi.mock("@/src/server/services/connaisseurs", () => ({ connaisseursApresTour: () => etape("connaisseurs", { facts: ["on indique une porte"], sceneARelire: false })() }));
vi.mock("@/src/server/services/marcheNoir", () => ({ marcheNoirApresTour: () => etape("marcheNoir", { facts: [], sceneARelire: false })() }));
vi.mock("@/src/server/services/pcConcealment", () => ({ applyPcConcealment: () => etape("dissimulation", "caché")() }));
vi.mock("@/src/server/services/soloScene", () => ({
  discoverWhoIsHere: () => etape("decouverte", 2)(),
  loadSceneView: () => etape("scene", { lu: true })(),
}));
vi.mock("@/src/server/services/soloQuests", () => ({
  repondreAOffreDeQuete: () => etape("reponse", { ok: true, fait: "offre acceptée" })(),
  negocierRecompense: () => etape("negociation", { ok: true, fait: "négocié" })(),
  abandonnerQueteParLaPhrase: () => etape("abandon", { ok: true, fait: "abandonnée" })(),
  constaterLesEchecs: () => etape("echecs", ["échec de quête"])(),
}));

import { jouerApresTour, type ParamsApresTour } from "./apresTour";

const supabase = {} as SupabaseClient<Database>;

function params(surcharge: Partial<ParamsApresTour> = {}): ParamsApresTour {
  const result = { record: { eventId: "ev", facts: ["fait du tour"], detail: {} } } as unknown as TurnOutcome;
  return {
    campaignId: "c",
    world: { id: "w", slug: "monde" },
    locale: "fr" as ParamsApresTour["locale"],
    callerId: "u",
    entityId: "pj",
    text: "je regarde autour de moi",
    sessionId: "s",
    result,
    eventId: "ev",
    reponseQuete: null,
    aTerre: false,
    negociation: null,
    marchandage: null,
    indicesRemarques: [],
    ...surcharge,
  };
}

const debut = (nom: string) => journal.indexOf(`début ${nom}`);
const fin = (nom: string) => journal.indexOf(`fin ${nom}`);

beforeEach(() => {
  journal.length = 0;
  notees.length = 0;
  piegesVus.length = 0;
  silences.length = 0;
  offresPermises.length = 0;
  echoue = new Set();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("jouerApresTour — l'ordre des dépendances", () => {
  it("les fiches allégées suivent les esquisses, et tout le reste suit les fiches", async () => {
    await jouerApresTour(supabase, params());
    expect(debut("fiches")).toBeGreaterThan(fin("esquisses"));
    for (const nom of ["indices", "ca", "dissimulation", "rumeurs", "echecs", "decouverte"]) {
      expect(debut(nom), nom).toBeGreaterThan(fin("fiches"));
    }
  });

  it("V4-21 : les gestes des présents viennent en dernier, après le commerce qui écrit aussi la scène, et avant sa relecture", async () => {
    const p = params();
    await jouerApresTour(supabase, p);
    for (const nom of ["commerce", "decouverte", "quetesIntrigue"]) expect(debut("gestes"), nom).toBeGreaterThan(fin(nom));
    expect(debut("scene")).toBeGreaterThan(fin("gestes"));
    expect(p.result.record.facts.at(-1)).toBe("Mabelle essuie une chope");
  });

  it("V4-21 : à terre, personne ne vaque ; un tirage impossible ne casse pas le tour", async () => {
    await jouerApresTour(supabase, params({ aTerre: true }));
    expect(debut("gestes")).toBe(-1);
    echoue = new Set(["gestes"]);
    const p = params();
    await jouerApresTour(supabase, p);
    expect(p.result.record.facts).toContain("fait du tour");
  });

  it("V4-24 : les étapes et l'offre viennent après les suites qui changent les quêtes, avant les présents, et une offre leur ôte la parole", async () => {
    await jouerApresTour(supabase, params());
    // Une piste d'intrigue s'est ouverte ce tour : rien de plus n'est offert.
    for (const nom of ["commerce", "quetesIntrigue", "indices"]) expect(debut("quetesDuTour"), nom).toBeGreaterThan(fin(nom));
    expect(debut("gestes")).toBeGreaterThan(fin("quetesDuTour"));
    expect([offresPermises, silences]).toEqual([[false], [false]]);
    echoue = new Set(["quetesIntrigue"]);
    await jouerApresTour(supabase, params());
    await jouerApresTour(supabase, params({ negociation: { marge: 0 } }));
    await jouerApresTour(supabase, params({ reponseQuete: { blockId: null, decision: "refuse" } }));
    expect(offresPermises).toEqual([false, true, false, false]);
    expect(silences).toEqual([false, true, false, false]);
  });

  it("la dissimulation finit avant que les PNJ observent", async () => {
    await jouerApresTour(supabase, params());
    expect(debut("observation")).toBeGreaterThan(fin("dissimulation"));
  });

  it("les quêtes d'intrigue s'ouvrent après les indices, et la découverte aussi", async () => {
    await jouerApresTour(supabase, params());
    expect(debut("quetesIntrigue")).toBeGreaterThan(fin("indices"));
    expect(debut("decouverte")).toBeGreaterThan(fin("indices"));
  });

  it("les quêtes d'intrigue s'ouvrent après les quêtes (même bloc), dans l'ordre réponse, négociation, abandon, échecs", async () => {
    await jouerApresTour(
      supabase,
      params({ reponseQuete: { blockId: null, decision: "accept" }, negociation: { marge: 0 }, text: "j'abandonne la quête" })
    );
    // Avec une réponse à l'offre, l'abandon par la phrase n'a pas lieu (comme avant).
    expect(debut("negociation")).toBeGreaterThan(fin("reponse"));
    expect(debut("echecs")).toBeGreaterThan(fin("negociation"));
    expect(debut("quetesIntrigue")).toBeGreaterThan(fin("echecs"));
    expect(journal).not.toContain("début abandon");
  });

  it("l'abandon par la phrase précède les échecs", async () => {
    await jouerApresTour(supabase, params({ text: "j'abandonne la quête" }));
    expect(debut("echecs")).toBeGreaterThan(fin("abandon"));
  });

  it("les chaînes indépendantes se chevauchent (c'est le gain du ticket)", async () => {
    await jouerApresTour(supabase, params());
    const debuts = ["echecs", "indices", "ca", "dissimulation", "rumeurs"].map(debut);
    const premiereFin = Math.min(...["echecs", "indices", "ca", "dissimulation", "rumeurs"].map(fin));
    // Toutes ont commencé avant que l'une d'elles ait fini.
    expect(Math.max(...debuts)).toBeLessThan(premiereFin);
    // La découverte des présents et l'ouverture des quêtes d'intrigue partent aussi ensemble.
    expect(Math.max(debut("quetesIntrigue"), debut("decouverte"))).toBeLessThan(Math.min(fin("quetesIntrigue"), fin("decouverte")));
  });
});

describe("jouerApresTour — le résultat du tour", () => {
  it("les faits s'ajoutent dans l'ordre d'avant : quêtes, indices, pistes, dissimulation, commerce, connaisseurs, gestes", async () => {
    const p = params({ negociation: { marge: 0 } });
    await jouerApresTour(supabase, p);
    expect(p.result.record.facts).toEqual(["fait du tour", "négocié", "échec de quête", "indice", "quête d'intrigue", "caché", "on parle du sel", "on indique une porte", "Mira confie une tâche", "Mabelle essuie une chope"]);
  });

  it("V4-88 : le marché noir cherché au dé ne se rejoue pas après le jet, et le nouveau visage ne compte pas pour un déplacement", async () => {
    await jouerApresTour(supabase, params());
    expect(debut("marcheNoir")).toBeGreaterThan(-1);
    journal.length = 0;
    const p = params({ result: { record: { eventId: "ev", facts: ["fait du tour"], detail: { marche_noir: true } } } as unknown as TurnOutcome });
    await jouerApresTour(supabase, p);
    expect(debut("marcheNoir")).toBe(-1);
    expect(p.result.scene).toEqual({ lu: true });
    expect(piegesVus.at(-1)?.aBouge).toBe(false);
  });

  it("relit la scène une seule fois, à la fin", async () => {
    const p = params();
    await jouerApresTour(supabase, p);
    expect(journal.filter((l) => l === "début scene")).toHaveLength(1);
    expect(debut("scene")).toBeGreaterThan(fin("decouverte"));
    expect(debut("scene")).toBeGreaterThan(fin("quetesIntrigue"));
    expect(p.result.scene).toEqual({ lu: true });
  });

  it("une étape qui échoue n'en retire aucune autre", async () => {
    echoue = new Set(["esquisses", "indices", "dissimulation"]);
    const p = params();
    await jouerApresTour(supabase, p);
    expect(fin("observation")).toBeGreaterThan(-1);
    expect(fin("rumeurs")).toBeGreaterThan(-1);
    expect(fin("decouverte")).toBeGreaterThan(-1);
    expect(p.result.record.facts).toContain("échec de quête");
    expect(p.result.record.facts).not.toContain("indice");
    expect(p.result.record.facts).not.toContain("caché");
  });

  it("V4-242 : les faits des suites sont gardés au journal, sans ceux du tour ni des présents, qui y sont déjà", async () => {
    const p = params();
    await jouerApresTour(supabase, p);
    expect(notees).toEqual([["échec de quête", "indice", "quête d'intrigue", "caché", "on parle du sel", "on indique une porte", "Mira confie une tâche"]]);
    await jouerApresTour(supabase, { ...params(), duMonde: { faits: ["la soif"], types: [] } });
    expect(notees[1]!.slice(0, 2)).toEqual(["la soif", "échec de quête"]);
    echoue = new Set(["journal"]);
    const q = params();
    await jouerApresTour(supabase, q);
    expect(q.result.record.facts).toContain("indice");
  });

  it("V4-242 : entrer quelque part, tel que le moteur le dit depuis V4-20, fait jouer un piège au sol", async () => {
    await jouerApresTour(supabase, params({ sceneARelire: true }));
    await jouerApresTour(supabase, params());
    expect(piegesVus.map((x) => x.aBouge)).toEqual([true, false]);
  });
});
