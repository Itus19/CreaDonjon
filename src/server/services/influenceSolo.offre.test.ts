import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

vi.mock("server-only", () => ({}));

const PNJ = "garde-1";
const base = {
  lignes: [] as string[],
  valeur: 0,
  metier: "Mendiant",
  lectures: [] as string[],
  scene: null as unknown,
};

vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: vi.fn(async () => []),
  listBlocksByTypesForEntities: vi.fn(async (_s: unknown, _ids: string[], types: string[]) => {
    base.lectures.push(types.join(","));
    return [{ entity_id: PNJ, block_type: "personality", data: { __v: 1, poles: [], motive: null, lines: base.lignes, routine: "journalier" } }];
  }),
  listBlocksOfTypeForWorld: vi.fn(async () => []),
}));
vi.mock("@/src/server/repos/psyche", () => ({ listAttitudesTowardTarget: vi.fn(async () => []) }));
vi.mock("@/src/server/repos/combats", () => ({ getCombatParticipantById: vi.fn(), listCombatParticipants: vi.fn(async () => []) }));
vi.mock("@/src/server/repos/activeEffects", async (orig) => ({ ...(await orig<typeof import("@/src/server/repos/activeEffects")>()), listFeatureEffectsForBearers: vi.fn(async () => []) }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: vi.fn(async () => base.scene) }));

import { emptyScene, enterScene } from "@/src/core/rules/scene";
import { conditionDuPnj, poserLaVie } from "@/src/core/rules/sceneLife";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { bonusDOffre } from "@/src/core/worldgen/condition";
import { influenceALaPose } from "./influenceSolo";

const supabase = {} as SupabaseClient<Database>;
/** Une ville où cette personne est dans la misère : la première graine qui convient. */
const villes = Array.from({ length: 200 }, (_, seed) => zSettlementBlockData.parse({ __v: 1, seed, population: 4_000, zone: "ville", wealth: "modeste", biome: "grassland" }));
const sceneDe = (settlement: (typeof villes)[number]) => poserLaVie(enterScene(emptyScene("rue", { day: 3, hour: 12, minute: 0 }), { entityId: PNJ, zone: "near" }), { placeType: "inn", settlement, workers: [] });
const bonusDans = (settlement: (typeof villes)[number]) =>
  bonusDOffre(conditionDuPnj(sceneDe(settlement).life!, 3, { entityId: PNJ, age: null, archetype: "journalier", psyche: { poles: {}, valeurs: {}, lignes: [] } }).condition);
const pauvre = villes.find((v) => bonusDans(v) >= 3)!;
const aisee = villes.find((v) => bonusDans(v) === 0)!;

const tenter = (text: string, skill: "persuasion" | "intimidation" = "persuasion") =>
  influenceALaPose(supabase, { worldId: "m", campaignId: "c", pcEntityId: "pj", npcId: PNJ, skill, text, qui: "Lia", cible: "Bran" });
const OFFRE = "Je lui offre dix pièces d'or pour qu'il me laisse entrer";

beforeEach(() => {
  base.lignes = [];
  base.lectures = [];
  base.scene = sceneDe(pauvre);
});

describe("une offre d'argent face au manque (V4-221)", () => {
  it("la même offre passe plus facilement auprès d'une personne démunie", async () => {
    const face = await tenter(OFFRE);
    base.scene = sceneDe(aisee);
    const aise = await tenter(OFFRE);
    if (face?.kind !== "test" || aise?.kind !== "test") throw new Error("deux tests attendus");
    expect(aise.dd - face.dd).toBe(bonusDans(pauvre));
    expect(face.note).toContain("DD abaissé de");
    expect(aise.note).not.toContain("DD abaissé");
  });

  it("une ligne rouge refuse net, sans jet", async () => {
    base.lignes = ["Ne jamais se laisser acheter"];
    const r = await tenter(OFFRE);
    expect(r?.kind).toBe("sans_test");
  });

  it("sans offre, ou sous la menace, rien de plus n'est lu", async () => {
    await tenter("Je lui demande de me laisser entrer");
    await tenter(OFFRE, "intimidation");
    expect(base.lectures).toEqual([]);
  });
});
