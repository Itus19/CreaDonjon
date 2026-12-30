import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { PresentQuiParle } from "@/src/core/rules/parolesDuTour";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { poserLaVie } from "@/src/core/rules/sceneLife";

/** V4-321 — Câblage : ce qui est entendu est su, avec sa source. Le choix est testé dans `src/core/plume/vieDuLieu.test.ts`. */
vi.mock("server-only", () => ({}));
const ecrits = { temoignages: [] as { propose: { informant_id: string; about_id: string; claim: string } }[], facettes: [] as { entityId: string; facets: string[]; sourceEventId: string }[], cours: [] as { cityId: string; cours: unknown }[], scenes: [] as SceneState[] };
let lectures = 0;
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: async () => (lectures++, new Map()) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ putSceneState: async (_s: unknown, p: { state: SceneState }) => void ecrits.scenes.push(p.state) }));
vi.mock("@/src/server/services/comptoir", () => ({ coursQuiFontParler: async () => [{ good: "sel", level: "penurie" }], retenirUneRumeurDIci: async (_s: unknown, p: never) => void ecrits.cours.push(p) }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ revealFacets: async (_s: unknown, p: never) => void ecrits.facettes.push(p) }));
vi.mock("@/src/server/services/testimony", () => ({ noterTemoignage: async (_s: unknown, p: never) => void ecrits.temoignages.push(p) }));

const { ecouterLeLieu } = await import("./vieDuLieu");
const supabase = {} as SupabaseClient<Database>;
const gens = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p-${i}`, name: `Personne ${i}`, archetype: null })) as unknown as PresentQuiParle[];
const scene = poserLaVie(emptyScene("taverne", { day: 10, hour: 20, minute: 0 }), {
  placeType: "tavern", cityId: "ville", workers: [],
  settlement: { __v: 1, seed: 7, population: 6000, zone: "ville", wealth: "correcte", biome: "grassland", peoples: [], trades: [], policies: [{ policy: "monopoly", family: "salt" }] },
});
const ecouter = (tour: string, presents = gens(8)) =>
  ecouterLeLieu(supabase, { worldId: "w", campaignId: "c", sessionId: "s", eventId: tour, callerId: "u" }, { scene, graine: 4, presents, adresseId: "p-0" });

beforeEach(() => {
  lectures = 0;
  for (const l of Object.values(ecrits)) l.length = 0;
});

describe("V4-321 — écouter le lieu", () => {
  it("chaque chose entendue est sue, avec sa source, et s'ouvre en sujet de conversation", async () => {
    let entendus = 0;
    for (let i = 0; i < 60; i++) {
      for (const l of Object.values(ecrits)) l.length = 0;
      const r = await ecouter(`t-${i}`);
      if (!r) continue;
      entendus++;
      const { nom, dit } = r.vue.phrases[0]!.cases;
      expect(r.vue.id).not.toBe("p-0");
      expect(r.fait).toContain(`« ${dit} »`);
      expect(r.fait).toContain(nom);
      expect(ecrits.scenes[0]!.life!.news.at(-1)).toMatchObject({ name: dit, change: "event", told: true });
      if (ecrits.cours.length > 0) expect(ecrits.cours).toMatchObject([{ cityId: "ville", cours: { good: "sel", level: "penurie" } }]);
      else expect(ecrits.temoignages).toMatchObject([{ propose: { informant_id: r.vue.id, about_id: "ville", claim: dit } }]);
      for (const f of ecrits.facettes) expect(f).toMatchObject({ entityId: "ville", sourceEventId: `t-${i}`, facets: [expect.stringMatching(/^(?:law|edict):/)] });
    }
    expect(entendus).toBeGreaterThan(10);
  });

  it("une salle presque vide ne dit rien, et ne coûte aucune lecture", async () => {
    for (let i = 0; i < 60; i++) expect(await ecouter(`t-${i}`, gens(3))).toBeNull();
    expect(lectures).toBe(0);
    expect(ecrits.scenes).toEqual([]);
  });
});
