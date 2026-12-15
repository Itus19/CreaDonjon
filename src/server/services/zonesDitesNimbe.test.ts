import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { planActivation } from "@/src/core/rules/activation";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { coupsDuMoment, enPleinSoleilDansLesZones, pointADistance } from "@/src/core/rules/zones";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

vi.mock("server-only", () => ({}));
const { zonesDesLignes, zonesDitesPour, campDeLaLigne } = await import("./zonesLecture");

/**
 * V4-149 — à la table sans plan : le MJ dit une goule « Dans l'aura d'Aldric » ;
 * le Nimbe sacré la frappe au début de son tour et la met en plein soleil. Le
 * paladin Neutralisé, le Nimbe s'éteint (sur le plan comme à la main).
 */

const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
const nimbe = () => {
  const r = planActivation({
    actorId: "aldric", resources: [{ key: "holy-nimbus", max: 1 }], used: {}, budget: null, currentTurn: "aldric", round: 1, locale: "fr",
    block: zActivationBlockData.parse(PLAYABLE["devotion-holy-nimbus"]!.activation), activationId: "holy-nimbus", targetIds: ["aldric"],
    ctx: { actors: { aldric: { conditions: [], features: [], numbers: { proficiency: 6, "ability.cha": 5 } } } },
    rng: { nextInt: () => 0 },
  });
  if (!r.ok) throw new Error(r.reason);
  return r.plan.applied[0]!;
};
const ligne = (p: Partial<CombatParticipantRow> & { id: string }): CombatParticipantRow =>
  ({ entity_id: null, is_ally: false, conditions: [], pos_x: null, pos_y: null, in_aura_of: [], label: p.id, ...p }) as unknown as CombatParticipantRow;
const pcs = new Set(["aldric"]);

function dusPour(lignes: CombatParticipantRow[], cible: CombatParticipantRow) {
  const scene = zonesDesLignes([nimbe()], lignes, pcs);
  const zones = zonesDitesPour(scene, cible, lignes, pcs);
  return { zones, dus: coupsDuMoment({ zones, creature: { id: `participant:${cible.id}`, team: campDeLaLigne(cible, pcs), pos: pointADistance(0) }, moment: "turn_start", campDe: scene.campDe, dejaFrappe: () => false }) };
}

describe("V4-149 — le Nimbe sacré dit à la main, sans plan", () => {
  const paladin = ligne({ id: "l-aldric", entity_id: "aldric", is_ally: true });

  it("la goule dite dans l'aura d'Aldric est frappée et en plein soleil ; l'autre, non", () => {
    const goule = ligne({ id: "l-goule", in_aura_of: ["l-aldric"] });
    const autre = ligne({ id: "l-goule2" });
    const lignes = [paladin, goule, autre];
    const dite = dusPour(lignes, goule);
    expect(dite.dus).toHaveLength(1);
    expect(enPleinSoleilDansLesZones(dite.zones, pointADistance(0))).toBe(true);
    expect(dusPour(lignes, autre).dus).toEqual([]);
  });

  it("Aldric Neutralisé : plus rien", () => {
    const goule = ligne({ id: "l-goule", in_aura_of: ["l-aldric"] });
    const lignes = [{ ...paladin, conditions: ["incapacitated"] } as CombatParticipantRow, goule];
    expect(dusPour(lignes, goule).dus).toEqual([]);
  });

  it("tous deux posés sur le plan : la pastille ne compte plus, le plan décide", () => {
    const pose = { ...paladin, pos_x: 0, pos_y: 0 } as CombatParticipantRow;
    const goule = ligne({ id: "l-goule", in_aura_of: ["l-aldric"], pos_x: 20, pos_y: 0 });
    expect(dusPour([pose, goule], goule).dus).toEqual([]);
  });
});
