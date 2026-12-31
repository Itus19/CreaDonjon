import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref, type FaitNarrable } from "@/src/core/plume/fait";
import type { SceneState } from "@/src/core/rules/scene";

vi.mock("server-only", () => ({}));
let scene: SceneState | null = null;
let journal: unknown[] = [];
const ecrits: SceneState[] = [];
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "sess" }));
vi.mock("@/src/server/repos/sessions", () => ({ listRecentEventsByKinds: async () => journal }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksByTypesForEntities: async () => [] }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => scene, putSceneState: async (_s: unknown, p: { state: SceneState }) => void ecrits.push(p.state) }));
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { corpsDesLignes, laisserLesCorps, poserUnCorps } from "./corpsDuCombat";

const ligne = (id: string, plus: Partial<CombatParticipantRow> = {}) => ({ id, entity_id: `page-${id}`, rule_key: null, label: id, form: null, hp_max: 10, is_ally: false, ...plus }) as CombatParticipantRow;
const AUBE = ref("participant:pj", "Aube", { estLePersonnage: true });
const coup = (id: string): FaitNarrable => ({ id: "f1", sorte: "coup", acteur: AUBE, cible: ref(`participant:${id}`, id), moyen: { cle: "slashing", nom: "Hache" }, issue: "reussite", mesures: { total: 18, dd: 12, degats: 9, part_pv: 0.9 }, texte: "…" });
const p = (plus: Partial<Parameters<typeof laisserLesCorps>[1]> = {}): Parameters<typeof laisserLesCorps>[1] => ({
  campaignId: "c", callerId: "u", pcEntityId: "page-pj", lignes: [ligne("pj"), ligne("Bran")], pv: new Map([["pj", 4], ["Bran", 0]]), faits: [coup("Bran")], sauf: new Set(), mortDit: () => false, ...plus,
});

beforeEach(() => {
  scene = { locationId: "lieu", present: [], time: { day: 5, hour: 10, minute: 0 } } as unknown as SceneState;
  journal = [];
  ecrits.length = 0;
});

describe("ce que le combat laisse sur place (V4-390)", () => {
  it("un vaincu laisse un corps, avec sa cause ; le personnage jamais", async () => {
    await laisserLesCorps({} as never, p());
    expect(ecrits).toHaveLength(1);
    expect(ecrits[0]!.blessures).toEqual([expect.objectContaining({ id: "page-Bran", nom: "Bran", mort: true, type: "slashing", locationId: "lieu", jour: 5 })]);
    expect(["gorge", "ventre"]).toContain(ecrits[0]!.blessures![0]!.zone);
  });
  it("un compagnon à terre n'est pas mort tant que le moteur ne le dit pas", async () => {
    const lignes = [ligne("pj"), ligne("Bran", { is_ally: true })];
    await laisserLesCorps({} as never, p({ lignes }));
    expect(ecrits[0]!.blessures![0]!.mort).toBe(false);
    await laisserLesCorps({} as never, p({ lignes, mortDit: () => true }));
    expect(ecrits[1]!.blessures![0]!.mort).toBe(true);
  });
  it("ne lit ni n'écrit rien pour qui est exclu ou indemne", async () => {
    await laisserLesCorps({} as never, p({ sauf: new Set(["page-Bran"]) }));
    await laisserLesCorps({} as never, p({ pv: new Map([["pj", 4], ["Bran", 10]]) }));
    expect(ecrits).toEqual([]);
  });
  it("lit la forme d'un corps sur sa ligne : une forme d'emprunt l'emporte sur la personne", async () => {
    const corps = await corpsDesLignes({} as never, [ligne("a"), ligne("b", { form: { rule_key: "wolf", label: "Loup" } }), ligne("c", { entity_id: null, label: "Aigle" })]);
    expect([corps["participant:a"]!.forme, corps["participant:b"]!.forme, corps["participant:c"]!.forme]).toEqual(["humain", "quadrupede", "oiseau"]);
  });
  it("rend l'arme qui a abattu chacun, si c'est le personnage qui a porté le dernier coup (V4-410)", async () => {
    expect(await laisserLesCorps({} as never, p())).toEqual([{ ligneId: "Bran", arme: "Hache" }]);
    const allie = { ...coup("Bran"), acteur: ref("participant:x", "Ysolde") };
    expect(await laisserLesCorps({} as never, p({ faits: [coup("Bran"), allie] }))).toEqual([]);
    expect(await laisserLesCorps({} as never, p({ pv: new Map([["pj", 4], ["Bran", 3]]) }))).toEqual([]);
  });
  it("un lieu qui n'a pas de mort n'écrit rien", async () => {
    await poserUnCorps({} as never, { campaignId: "c", callerId: "u" }, () => null);
    expect(ecrits).toEqual([]);
  });
});
