import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, enterScene, type SceneState } from "@/src/core/rules/scene";

/**
 * V3-C6 — Même méthode que `sceneSketches.test.ts` : le vrai moteur de scène
 * tourne réellement, seuls les accès base et le tirage du générateur sont
 * simulés. ME-5 : la météo ne se tire plus ici, elle se calcule à la lecture
 * (`loadSceneView`) ; setScene efface seulement l'ancienne valeur tirée.
 */

let scene: SceneState | null;
let generateResult: { sections: { key: string; label: string; text: string; slots: [] }[] } | { error: string };
const discoverCalls: { entityId: string; level: string }[] = [];
let alreadyKnown = new Set<string>();

// V3.2-90 : une partie sans graine du monde, les tirages d'avant.
vi.mock("@/src/server/services/tableSettings", () => ({ readGameSeed: async () => 0 }));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => scene,
  putSceneState: async (_s: unknown, params: { state: SceneState }) => {
    scene = params.state;
  },
}));
vi.mock("@/src/server/repos/combats", () => ({ listCombatsForCampaign: async () => [] }));
vi.mock("@/src/server/repos/relations", () => ({ listPartOfRelationsForWorld: async () => [] }));
let entites: { id: string; name: string; aliases: string[]; entity_kind: string; version: number }[] = [];
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => entites.filter((e) => ids.includes(e.id)), listEntitiesByKinds: async () => [] }));
// V3.2-268 : la partie a-t-elle son propre monde, qui porte déjà un nom pour la table, qui est revendiqué.
let reglages: Record<string, unknown> = {};
let dejaVoiles: { entityId: string; trueName: string }[] = [];
let revendiques: string[] = [];
let blocsTexte: { entity_id: string; display: unknown; data: unknown; visibility_level: string; visibility_scope_id: null }[] = [];
const voiles: { entityId: string; tableName: string | null }[] = [];
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignTableSettingsRaw: async () => reglages, listClaimedCharacterEntityIds: async () => revendiques }));
vi.mock("@/src/server/repos/entityTrueNames", () => ({ listTrueNamesForEntities: async () => dejaVoiles }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => blocsTexte }));
vi.mock("@/src/server/services/nomPourLaTable", () => ({
  setTableName: async (_s: unknown, params: { entityId: string; tableName: string | null }) => {
    voiles.push({ entityId: params.entityId, tableName: params.tableName });
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/discoveries", () => ({
  discoverEntity: async (_s: unknown, params: { entityId: string; level: string }) => {
    discoverCalls.push({ entityId: params.entityId, level: params.level });
  },
  listDiscoveredEntityIds: async () => alreadyKnown,
}));
const seenLocationIdAtDraw: (string | undefined)[] = [];
vi.mock("@/src/server/services/sceneGeneration", () => ({
  generateForScene: async () => {
    // Le vrai `generateForScene` relit `scene_states` lui-meme pour resoudre
    // ses axes (V3-C1) — ce mock lit la MEME source simulee, pour prouver
    // que le nouveau lieu y est deja quand le tirage a lieu (V3-C6).
    seenLocationIdAtDraw.push(scene?.locationId);
    return generateResult;
  },
}));

let lifeInputs: unknown = null;
const lifeReads: string[] = [];
vi.mock("@/src/server/services/sceneLife", () => ({
  lireLaVieDuLieu: async (_s: unknown, params: { locationId: string }) => {
    lifeReads.push(params.locationId);
    return lifeInputs;
  },
}));

const { setScene, discoverWhoIsHere, voilerLesInconnus } = await import("./soloScene");
const supabase = {} as SupabaseClient<Database>;
const base = { campaignId: "c", worldId: "w", callerId: "u" };

beforeEach(() => {
  scene = null;
  discoverCalls.length = 0;
  alreadyKnown = new Set<string>();
  seenLocationIdAtDraw.length = 0;
  lifeInputs = null;
  lifeReads.length = 0;
  entites = [];
  reglages = {};
  dejaVoiles = [];
  revendiques = [];
  blocsTexte = [];
  voiles.length = 0;
  generateResult = { sections: [{ key: "meteo-condition", label: "Condition", text: "Pluie battante", slots: [] }] };
});

describe("setScene — la météo ne se tire plus (ME-5)", () => {
  it("ne tire rien au generateur, meme au changement de lieu", async () => {
    await setScene(supabase, { ...base, locationId: "ancre-rouillee", present: [] });
    await setScene(supabase, { ...base, locationId: "les-quais", present: [] });
    expect(seenLocationIdAtDraw).toEqual([]);
  });

  it("efface une ancienne meteo tiree (V3-C6), pour qu'elle ne ressurgisse jamais", async () => {
    scene = { ...emptyScene("ancre-rouillee"), weather: "Pluie fine" };
    const out = await setScene(supabase, { ...base, locationId: "ancre-rouillee", present: [] });
    expect(out.weather).toBeNull();
  });
});

describe("setScene — reutilise emptyScene, jamais un second etat par defaut", () => {
  it("une scene neuve porte les valeurs de emptyScene, meteo comprise", async () => {
    generateResult = { error: "no_generators" };
    const out = await setScene(supabase, { ...base, locationId: "ancre-rouillee", present: [] });
    const expected = emptyScene("ancre-rouillee");
    expect(out.time).toEqual(expected.time);
    expect(out.lighting).toBe(expected.lighting);
  });
});

describe("setScene — les pièces (V3.2-28)", () => {
  const dansLaChambre = (): SceneState => ({
    ...emptyScene("auberge"),
    present: [
      { entityId: "pj", zone: "near", room: "la chambre" },
      { entityId: "mabelle", zone: "near", room: null },
    ],
    room: { locationId: "auberge", name: "la chambre", description: "", anchored: false },
  });

  it("le panneau ne fait pas sortir ceux d'une autre pièce qu'il ne montrait pas", async () => {
    scene = dansLaChambre();
    const out = await setScene(supabase, { ...base, locationId: "auberge", present: ["pj"] });
    expect(out.present.map((p) => p.entityId)).toEqual(["pj", "mabelle"]);
  });

  it("nommer quelqu'un d'une autre pièce le fait venir dans celle du personnage", async () => {
    scene = dansLaChambre();
    const out = await setScene(supabase, { ...base, locationId: "auberge", present: ["pj", "mabelle"] });
    expect(out.present.find((p) => p.entityId === "mabelle")?.room).toBe("la chambre");
  });

  it("changer de lieu laisse derrière ceux qui ne suivent pas, et oublie les pièces", async () => {
    scene = dansLaChambre();
    const out = await setScene(supabase, { ...base, locationId: "rue", present: ["pj"] });
    expect(out.present).toEqual([{ entityId: "pj", zone: "near" }]);
  });
});

describe("setScene — la vie du lieu (V3.2-31)", () => {
  const auberge = {
    placeType: "inn",
    settlement: { __v: 1, seed: 5, population: 8000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [] },
    workers: [],
  };

  it("un lieu dont on sait le type se peuple à l'heure de la scène", async () => {
    lifeInputs = auberge;
    const out = await setScene(supabase, { ...base, locationId: "chaudron", present: [] });
    expect(out.life?.locationId).toBe("chaudron");
    expect(out.sketches.some((s) => s.id.startsWith("calc-"))).toBe(true);
  });

  it("le lieu ne se relit qu'au changement de lieu, pas à chaque présent retouché", async () => {
    lifeInputs = auberge;
    await setScene(supabase, { ...base, locationId: "chaudron", present: [] });
    await setScene(supabase, { ...base, locationId: "chaudron", present: ["bram"] });
    expect(lifeReads).toEqual(["chaudron"]);
  });

  it("un lieu sans type connu garde la présence posée à la main", async () => {
    const out = await setScene(supabase, { ...base, locationId: "la-plaine", present: ["bram"] });
    expect(out.life).toBeUndefined();
    expect(out.sketches).toEqual([]);
    expect(out.present.map((p) => p.entityId)).toEqual(["bram"]);
  });
});

describe("V3.2-53 — discoverWhoIsHere", () => {
  it("découvre ceux de la pièce que le joueur ne connaît pas encore, et eux seuls", async () => {
    scene = enterScene(enterScene(emptyScene("gue"), { entityId: "mabelle", zone: "near" }), { entityId: "ourse", zone: "near" });
    alreadyKnown = new Set(["ourse"]);
    expect(await discoverWhoIsHere(supabase, { campaignId: "c", callerId: "u" })).toBe(1);
    expect(discoverCalls).toEqual([{ entityId: "mabelle", level: "known" }]);
  });

  it("sans scène ni présent, ne fait rien", async () => {
    await discoverWhoIsHere(supabase, { campaignId: "c", callerId: "u" });
    scene = emptyScene("gue");
    await discoverWhoIsHere(supabase, { campaignId: "c", callerId: "u" });
    expect(discoverCalls).toEqual([]);
  });
});

describe("V3.2-268 — voilerLesInconnus (ADR 0143)", () => {
  const apparence = (entityId: string, texte: string) => ({
    entity_id: entityId,
    display: { label: "Apparence" },
    data: { __v: 1, segments: [{ id: "s1", blockType: "paragraph", visibility: { level: "public", scopeId: null }, content: [{ t: "text", v: texte }], align: "left" }] },
    visibility_level: "public",
    visibility_scope_id: null,
  });

  beforeEach(() => {
    scene = enterScene(enterScene(enterScene(emptyScene("gue"), { entityId: "mabelle", zone: "near" }), { entityId: "ourse", zone: "near" }), { entityId: "loup", zone: "near" });
    entites = [
      { id: "mabelle", name: "Mabelle Roux", aliases: [], entity_kind: "character", version: 3 },
      { id: "ourse", name: "Ourse", aliases: [], entity_kind: "character", version: 1 },
      { id: "loup", name: "Loup gris", aliases: [], entity_kind: "creature", version: 1 },
    ];
    reglages = { world_seed: 42 };
    blocsTexte = [apparence("mabelle", "une femme trapue aux bras couverts de farine, qui sent le pain.")];
  });

  it("une personne jamais vue prend ce qu'on voit d'elle pour nom ; une créature, non", async () => {
    expect(await voilerLesInconnus(supabase, { campaignId: "c", callerId: "u" })).toEqual(["mabelle", "ourse"]);
    expect(voiles).toEqual([
      { entityId: "mabelle", tableName: "Une femme trapue aux bras couverts de farine" },
      { entityId: "ourse", tableName: "Une personne inconnue" },
    ]);
  });

  it("ni une personne déjà connue (même de nom), ni déjà voilée, ni revendiquée", async () => {
    alreadyKnown = new Set(["mabelle"]);
    dejaVoiles = [{ entityId: "ourse", trueName: "Ourse" }];
    expect(await voilerLesInconnus(supabase, { campaignId: "c", callerId: "u" })).toEqual([]);
    revendiques = ["mabelle"];
    alreadyKnown = new Set();
    dejaVoiles = [];
    expect(await voilerLesInconnus(supabase, { campaignId: "c", callerId: "u" })).toEqual(["ourse"]);
  });

  it("une partie au monde partagé (graine 0, pas de monde source) ne renomme personne", async () => {
    reglages = { world_seed: 0 };
    expect(await voilerLesInconnus(supabase, { campaignId: "c", callerId: "u" })).toEqual([]);
    expect(voiles).toEqual([]);
  });

  it("discoverWhoIsHere voile avant de marquer vus", async () => {
    await discoverWhoIsHere(supabase, { campaignId: "c", callerId: "u" });
    expect(voiles.map((v) => v.entityId)).toEqual(["mabelle", "ourse"]);
    expect(discoverCalls.map((d) => d.entityId)).toEqual(["mabelle", "ourse", "loup"]);
  });
});
