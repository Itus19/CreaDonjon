import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import type { ResolvedEffect } from "@/src/core/rules/triggers";

/**
 * V4-116 — le monde répond aux sorts, en solo : la base est simulée (la scène,
 * la carte, les fiches des PNJ, l'état de concentration).
 */

vi.mock("server-only", () => ({}));

let scene: SceneState;
let concentration: string | null = "silent-image";
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene }));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration: concentration ? { spell_key: concentration } : null }) }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypeForEntities: async () => [] }));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: id === "garde" ? "Le garde" : "La geôle" })) }));
vi.mock("@/src/server/services/lieuxAlentour", () => ({
  lireLaCarte: async () => ({
    map: {
      world: {
        sites: [
          { id: "s1", name: "Ostral", settlement: { biome: "temperate" } },
          { id: "s2", name: "Gué-Salé", settlement: { biome: "temperate" } },
        ],
        links: [{ a: "s1", b: "s2", distanceKm: 20, kind: "road" }],
      },
    },
  }),
}));
vi.mock("@/src/server/services/voyage", () => ({ pageDeLaVille: async (_s: unknown, p: { siteId: string }) => `page-${p.siteId}` }));
let faces: number[] = [];
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: (max: number) => Math.min(max - 1, (faces.shift() ?? 1) - 1) } }));

const { apparenceDeLaPhrase, leMondeRepondEnSolo, mondeDuTour } = await import("./mondeRepondAuxSortsSolo");
const supabase = {} as SupabaseClient<Database>;
const base = { campaignId: "c", worldId: "w", callerId: "u", casterId: "pj", casterName: "Ysolde" };

beforeEach(() => {
  scene = emptyScene("geole");
  concentration = "silent-image";
  faces = [];
});

describe("V4-116 — le monde répond aux sorts, en solo", () => {
  it("lit l'apparence de l'illusion dans la phrase", () => {
    expect(apparenceDeLaPhrase("Je lance Image silencieuse : un mur de pierre ferme le couloir.", "Image silencieuse")).toBe("un mur de pierre ferme le couloir");
    expect(apparenceDeLaPhrase("Je lance Image silencieuse", "Image silencieuse")).toBe("une image immobile");
  });

  it("Déblocage ouvre la porte nommée de la scène ; un crochetage ensuite ne rencontre rien", async () => {
    const knock: ResolvedEffect = { action: "object_effect", who: "pj", op: "open", releases: ["lock", "bar", "stuck"], suppress_minutes: 10, noise_m: 90 };
    const r = await leMondeRepondEnSolo(supabase, { ...base, text: "Je lance Déblocage sur la porte", spell: { key: "knock", label: "Déblocage", durationRounds: null, concentration: false }, resolus: [knock] });
    expect(r.facts[0]).toContain("la porte se déverrouille");
    expect(r.facts[0]).toContain("90 m");
    const tour = await mondeDuTour(supabase, { scene, record: { detail: { world: r.monde } }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(Object.values(tour.scene.objetsDuMonde ?? {})[0]).toMatchObject({ nom: "porte", fermetures: [] });
  });

  it("Image silencieuse trompe le garde jusqu'à son test réussi ; le joueur trompé n'y lit jamais « illusion »", async () => {
    scene = { ...scene, activeCombatId: "combat", present: [{ entityId: "garde", zone: "near" }] };
    const image: ResolvedEffect = { action: "create_illusion", who: "pj", sense: "image", size_m: 4.5, dc: 15, see_through: true };
    const lance = await leMondeRepondEnSolo(supabase, { ...base, text: "Je lance Image silencieuse : un éboulis bouche le couloir", spell: { key: "silent-image", label: "Image silencieuse", durationRounds: 100, concentration: true }, resolus: [image] });
    faces = [10]; // le garde : d20 = 10, sans fiche (+0) : 10 contre DD 15, il y croit
    const tour = await mondeDuTour(supabase, { scene, record: { detail: { world: lance.monde } }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(tour.faits).toContain("Le garde examine un éboulis bouche le couloir : il ou elle y croit.");
    expect(tour.scene.illusions?.[0]?.percee).toEqual([]);
    // Le garde ne réexamine pas ; la concentration rompue efface l'image.
    concentration = null;
    const apres = await mondeDuTour(supabase, { scene: tour.scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "", jetDInvestigation: () => 1 });
    expect(apres.scene.illusions).toBeUndefined();
  });

  it("le personnage examine l'illusion d'un autre : trompé, rien d'étrange ; réussi, il la perce", async () => {
    scene = { ...scene, illusions: [{ id: "i", lanceurId: "mage", sortCle: "minor-illusion", sortNom: "Illusion mineure", apparence: "un petit coffre", sens: "image", tailleM: 1.5, dd: 13, locationId: "geole", piece: null, jusquA: 10_000_000, concentration: false, transparenteUneFoisPercee: false, percee: [], examinee: [] }] };
    const vu = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "je regarde autour", jetDInvestigation: () => 20 });
    expect(vu.faits).toEqual(["On voit ici : un petit coffre."]);
    const rate = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "j'examine le coffre", jetDInvestigation: () => 12 });
    expect(rate.faits[0]).toBe("Le personnage examine un petit coffre et n'y trouve rien d'étrange.");
    const reussi = await mondeDuTour(supabase, { scene, record: { detail: {} }, campaignId: "c", pcId: "pj", text: "j'examine le coffre", jetDInvestigation: () => 13 });
    expect(reussi.faits[0]).toContain("une illusion, percée");
  });

  it("Téléportation vers une ville vue une fois : la table se tire, le groupe arrive sur place", async () => {
    faces = [90];
    const tp: ResolvedEffect = { action: "travel_far", who: "pj", to: "known_place", travelers: 9, familiarity: true };
    const r = await leMondeRepondEnSolo(supabase, { ...base, text: "Je lance Téléportation vers Ostral", spell: { key: "teleport", label: "Téléportation", durationRounds: null, concentration: false }, resolus: [tp] });
    expect(r.facts).toEqual(["Téléportation vers Ostral : familiarité « vu une fois ou décrit ».", "Téléportation : d100 90, sur place ; le personnage arrive à Ostral."]);
    expect(r.monde.lieu).toBe("page-s1");
  });

  it("Téléportation : un incident blesse de 3d10 de force, puis une déviation mène à la ville voisine", async () => {
    faces = [10, 3, 4, 5, 60, 6, 7, 3];
    const tp: ResolvedEffect = { action: "travel_far", who: "pj", to: "known_place", travelers: 9, familiarity: true };
    const r = await leMondeRepondEnSolo(supabase, { ...base, text: "Téléportation vers Ostral", spell: { key: "teleport", label: "Téléportation", durationRounds: null, concentration: false }, resolus: [tp] });
    expect(r.effects).toEqual([{ action: "deal_damage", who: "pj", amount: 12, damage_type: "force" }]);
    expect(r.monde.lieu).toBe("page-s2");
  });

  it("Mot de retour : le premier lancer désigne le sanctuaire, le suivant y ramène", async () => {
    const mot: ResolvedEffect = { action: "travel_far", who: "pj", to: "sanctuary", travelers: 6 };
    const spell = { key: "word-of-recall", label: "Mot de retour", durationRounds: null, concentration: false };
    const d = await leMondeRepondEnSolo(supabase, { ...base, text: "Mot de retour", spell, resolus: [mot] });
    expect(d.monde.sanctuaires).toEqual({ pj: { locationId: "geole", nom: "La geôle" } });
    scene = { ...emptyScene("ailleurs"), sanctuaires: d.monde.sanctuaires };
    const r = await leMondeRepondEnSolo(supabase, { ...base, text: "Mot de retour", spell, resolus: [mot] });
    expect(r.monde.lieu).toBe("geole");
  });
});
