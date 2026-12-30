import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";
import { cleDObjet } from "@/src/core/rules/objetDuMonde";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-116 — sous Verrou magique, aucune ouverture sans magie (SRD 5.2.1) : le
 * DD fin ne propose aucun jet, il dit « impossible » ; une porte que Déblocage
 * a ouverte ne résiste plus (DD 5).
 */

vi.mock("server-only", () => ({}));
let scene: SceneState;
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene }));
vi.mock("@/src/server/services/sceneWeather", () => ({ loadWeatherContext: async () => { throw new Error("météo non lue ici"); } }));
vi.mock("@/src/server/services/checkClues", () => ({ ddDesChosesCachees: async () => null }));

const { ddFinDuTest } = await import("./fineDc");
const supabase = {} as SupabaseClient<Database>;
const ctx = { entityId: "pj", sheet: { senses: {} }, inventoryData: { items: [] }, activeEffects: [] } as unknown as CharacterActionContext;

function avecPorte(objet: Record<string, unknown>): void {
  const s = emptyScene("lieu");
  const cle = cleDObjet({ locationId: "lieu", piece: null, nom: "porte" });
  scene = { ...s, lighting: "bright", objetsDuMonde: { [cle]: { locationId: "lieu", piece: null, nom: "porte", fermetures: [], ...objet } } } as unknown as SceneState;
}

const appel = (text: string) =>
  ddFinDuTest(supabase, { ctx, worldId: "w", campaignId: "c", check: { kind: "ability_check", actionId: "str" }, targetId: null, text, tier: undefined });

describe("V4-116 — le DD fin devant un verrou magique", () => {
  it("refuse tout jet pour ouvrir sans magie la porte sous Verrou magique", async () => {
    avecPorte({ fermetures: ["lock"], verrouMagique: { lanceurId: "mage", autorises: [] } });
    const fin = await appel("je force la porte");
    expect(fin).toMatchObject({ impossible: "magic_lock" });
  });

  it("laisse la personne qui a posé le verrou l'ouvrir comme une porte ordinaire", async () => {
    avecPorte({ fermetures: [], verrouMagique: { lanceurId: "pj", autorises: ["pj"] } });
    const fin = await appel("je force la porte");
    expect(fin && "dc" in fin ? fin.dc : null).toBe(5);
  });

  it("V4-195 (Forme gazeuse) : le nuage de brume passe par les interstices de la porte, même sous Verrou magique", async () => {
    avecPorte({ fermetures: ["lock"], verrouMagique: { lanceurId: "mage", autorises: [] } });
    const gaz = { ...ctx, activeEffects: [{ conditions: ["forme_gazeuse"] }] } as unknown as CharacterActionContext;
    const fin = await ddFinDuTest(supabase, { ctx: gaz, worldId: "w", campaignId: "c", check: { kind: "ability_check", actionId: "str" }, targetId: null, text: "je passe sous la porte", tier: undefined });
    expect(fin && "dc" in fin ? fin.dc : null).toBe(5);
  });
});
