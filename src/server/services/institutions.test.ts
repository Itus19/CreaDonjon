import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { gensDuLieu, institutionDuPresent, poserLaVie, secretDeLaSociete } from "@/src/core/rules/sceneLife";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import type { CleDInstitution } from "@/src/core/worldgen/societe";

let page: string | null = null;
let pageDuCorps: string | null = null;
const nees: { name: string; entityKind: string; visibilityLevel: string }[] = [];
const liens: { sourceEntityId: string; targetEntityId: string; relationType: string; metadata?: unknown }[] = [];
const decouvertes: string[] = [];
vi.mock("@/src/server/repos/entities", () => ({ getEntityById: async () => ({ id: "hornver", name: "Hornver" }) }));
vi.mock("@/src/server/repos/relations", () => ({
  trouverLaPageDUneInstitution: async () => page,
  trouverLaPageDUnCorps: async () => pageDuCorps,
  insertRelation: async (_s: unknown, p: (typeof liens)[number]) => {
    liens.push(p);
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/discoveries", () => ({ discoverEntity: async (_s: unknown, p: { entityId: string }) => void decouvertes.push(p.entityId) }));
vi.mock("@/src/server/services/promotion", () => ({
  promoteToEntity: async (_s: unknown, p: (typeof nees)[number]) => {
    nees.push(p);
    return { ok: true, entity: { id: "guilde" } };
  },
}));

const { rattacherASonInstitution } = await import("./institutions");
const supabase = {} as SupabaseClient<Database>;

/** Un atelier, dans une ville où cette institution pèse tout son poids. */
function atelier(key: CleDInstitution, seed: number, diplomacy?: object, placeType: "workshop" | "market" = "workshop"): SceneState {
  const settlement = zSettlementBlockData.parse({
    __v: 1, seed, population: 8_000, zone: "ville", wealth: "correcte", biome: "grassland",
    history_present: { stability: null, epidemic: null, refugees: 0, war: null, famine: null, society: { classes: [9, 80, 3, 3, 5], institutions: [{ key, since: 812, force: 10, origin: "crisis" }] }, ...(diplomacy ? { diplomacy } : {}) },
  });
  return poserLaVie({ ...emptyScene("atelier"), time: { day: 4, hour: placeType === "market" ? 11 : 20, minute: 0 } }, { placeType, settlement, workers: [], cityId: "hornver" });
}
/** Le premier atelier où quelqu'un est (ou n'est pas) de l'institution, et cette personne. */
function trouver(key: CleDInstitution, membre: boolean) {
  for (let seed = 1; seed < 60; seed++) {
    const scene = atelier(key, seed);
    const o = gensDuLieu(scene).find((x) => (institutionDuPresent(scene.life!, x) !== null) === membre);
    if (o) return { scene, seed: o.seed };
  }
  throw new Error("personne");
}
const rattacher = (x: { scene: SceneState; seed: number }) => rattacherASonInstitution(supabase, { worldId: "m", campaignId: "c", callerId: "u", entityId: "maitre", ...x });

describe("une personne découverte entre avec son institution (V4-39)", () => {
  beforeEach(() => {
    page = null;
    pageDuCorps = null;
    for (const l of [nees, liens, decouvertes]) l.length = 0;
  });

  it("la première fait naître la page des corps de métiers, liée à la ville, et en est membre", async () => {
    await rattacher(trouver("craft_guilds", true));
    expect(nees).toMatchObject([{ name: "Corps de métiers de Hornver", entityKind: "faction", visibilityLevel: "public" }]);
    expect(liens).toMatchObject([
      { sourceEntityId: "guilde", targetEntityId: "hornver", relationType: "located_in", metadata: { institution: "craft_guilds" } },
      { sourceEntityId: "maitre", targetEntityId: "guilde", relationType: "member_of" },
    ]);
    expect(decouvertes).toEqual(["guilde"]);
  });

  it("V4-279 : la maison d'un corps de plusieurs villes fait connaître le corps, une seule page pour toutes ses villes", async () => {
    const corps = { body: "guild_league", seat: { id: "v-valdor", name: "Valdor" }, since: 900, role: "house" };
    for (let s = 1; s < 200; s++) {
      const scene = atelier("merchant_guild", s, { year: 1200, state: null, pacts: [], bodies: [corps] }, "market");
      const seed = gensDuLieu(scene).find((o) => institutionDuPresent(scene.life!, o) !== null)?.seed;
      if (seed !== undefined) {
        await rattacher({ scene, seed });
        expect(nees.map((n) => n.name)).toContain("Ligue des guildes de Valdor");
        expect(liens).toContainEqual(expect.objectContaining({ sourceEntityId: "guilde", relationType: "member_of", metadata: { corps: "guild_league:v-valdor:900" } }));
        nees.length = liens.length = 0;
        [page, pageDuCorps] = ["guilde-d-ailleurs", "ligue"];
        await rattacher({ scene, seed });
        expect(nees).toEqual([]);
        expect(liens).toContainEqual(expect.objectContaining({ sourceEntityId: "guilde-d-ailleurs", targetEntityId: "ligue" }));
        expect(decouvertes).toContain("ligue");
        return;
      }
    }
    throw new Error("personne");
  });

  it("la suivante rejoint la même page", async () => {
    page = "guilde-connue";
    await rattacher(trouver("craft_guilds", true));
    expect(nees).toEqual([]);
    expect(liens).toMatchObject([{ targetEntityId: "guilde-connue", relationType: "member_of" }]);
  });

  it("qui n'est d'aucune institution n'écrit rien ; une compagnie de l'ombre non plus, que seul le récit du MJ dit", async () => {
    await rattacher(trouver("craft_guilds", false));
    let cachee: SceneState | null = null;
    for (let seed = 1; seed < 400 && cachee === null; seed++) {
      const scene = poserLaVie({ ...atelier("smugglers", seed), locationId: "bouge" }, { placeType: "tavern", settlement: atelier("smugglers", seed).life!.settlement, workers: [], cityId: "hornver" });
      const o = gensDuLieu(scene).find((x) => institutionDuPresent(scene.life!, x) !== null);
      if (!o) continue;
      await rattacher({ scene, seed: o.seed });
      if (secretDeLaSociete(scene).some((s) => s.text.includes("et le cache"))) cachee = scene;
    }
    expect(cachee).not.toBeNull();
    expect([nees, liens, decouvertes]).toEqual([[], [], []]);
    expect(secretDeLaSociete(cachee)[0]).toMatchObject({ name: "Ce qui tient la ville" });
    // Ailleurs que dans le lieu de la scène, ou sans société connue, rien à dire.
    expect(secretDeLaSociete({ ...cachee!, locationId: "ailleurs" })).toEqual([]);
  });
});
