import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { instantiateDurableEffect } from "@/src/core/rules/durableEffects";
import { marqueDeReconnaissance } from "@/src/core/rules/solPiege";
import { figerZone } from "@/src/core/rules/zones";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

vi.mock("server-only", () => ({}));
const ecrits: { id: string; conditions: unknown }[] = [];
vi.mock("@/src/server/repos/combats", async (orig) => ({
  ...(await orig<object>()),
  updateCombatParticipant: vi.fn(async (_s: unknown, id: string, patch: { conditions: unknown }) => {
    ecrits.push({ id, conditions: patch.conditions });
  }),
}));
const lu = vi.hoisted(() => ({ effets: [] as unknown[] }));
vi.mock("@/src/server/services/zonesLecture", async (orig) => {
  const vrai = await orig<typeof import("./zonesLecture")>();
  return { ...vrai, lireLesZones: vi.fn(async (_s: unknown, p: { lignes: CombatParticipantRow[]; pcEntityIds: ReadonlySet<string> }) => vrai.zonesDesLignes(lu.effets as never, p.lignes, p.pcEntityIds)) };
});
const { zonesDesLignes } = await import("./zonesLecture");
const { chercherLeSolPiege, reconnaissancesALaPoseDesZones, zonesCacheesA } = await import("./solPiegeTable");

/** V4-195 — Croissance d'épines : le sol piégé, reconnu par qui le voit apparaître, puis par qui le cherche. */
const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
const epines = () => {
  const bloc = zActivationBlockData.parse(PLAYABLE["spike-growth"]!.activation);
  const def = bloc.durable_effects[0]!;
  return { ...instantiateDurableEffect(def, { activationId: def.id, bearer: "druide", source: "druide", locale: "fr", round: 1, currentTurn: "druide" }), instanceId: "e-epines", ruleKey: "spike-growth", zone: figerZone(def.zone!, { spell_save_dc: 15 }) };
};
const ligne = (p: Partial<CombatParticipantRow> & { id: string }): CombatParticipantRow =>
  ({ entity_id: null, is_ally: false, conditions: [], pos_x: null, pos_y: null, in_aura_of: [], label: p.id, summoned_by: null, rule_key: null, source_rule_key: null, ...p }) as unknown as CombatParticipantRow;
const pcs = new Set(["druide", "voleuse"]);
const druide = ligne({ id: "l-druide", label: "Maëlle", entity_id: "druide", is_ally: true, pos_x: 0, pos_y: 0 });
const voleuse = ligne({ id: "l-voleuse", label: "Sacha", entity_id: "voleuse", is_ally: true, pos_x: 3, pos_y: 0, conditions: ["blinded"] as never });
const gobelin = ligne({ id: "l-gob", pos_x: 20, pos_y: 0 });
const objet = (conditions: string[]) => ligne({ id: "l-epines", label: "Croissance d'épines", summoned_by: "l-druide", rule_key: "spike-growth", source_rule_key: "spike-growth", pos_x: 12, pos_y: 0, conditions: conditions as never });
const supabase = {} as never;

describe("V4-195 — Croissance d'épines, le sol piégé", () => {
  it("la zone se camoufle : DD du lanceur, Perception ou Survie", () => {
    expect(epines().zone.camouflaged).toEqual({ dc: 15, skills: ["perception", "survival"] });
  });
  it("à la pose, qui la voit apparaître la sait piégée ; une créature aveuglée, non ; une fois seulement", async () => {
    ecrits.length = 0;
    const lignes = [druide, voleuse, gobelin, objet([])];
    await reconnaissancesALaPoseDesZones(supabase, { campaignId: "c", lignes, pcEntityIds: pcs, callerIsGm: true, objetId: "l-epines", scene: zonesDesLignes([epines()], lignes, pcs) });
    expect(ecrits).toEqual([{ id: "l-epines", conditions: [marqueDeReconnaissance("l-druide"), marqueDeReconnaissance("l-gob")] }]);
    const deja = [druide, voleuse, gobelin, objet([marqueDeReconnaissance("l-druide")])];
    await reconnaissancesALaPoseDesZones(supabase, { campaignId: "c", lignes: deja, pcEntityIds: pcs, callerIsGm: true, objetId: "l-epines", scene: zonesDesLignes([epines()], deja, pcs) });
    expect(ecrits).toHaveLength(1);
  });
  it("l'écran de qui ne l'a pas reconnue ne reçoit pas la zone", () => {
    const lignes = [druide, voleuse, gobelin, objet([marqueDeReconnaissance("l-druide")])];
    expect(zonesCacheesA([epines()], lignes, pcs, [voleuse])).toEqual(new Set(["e-epines"]));
    expect(zonesCacheesA([epines()], lignes, pcs, [druide])).toEqual(new Set());
  });
  it("Chercher avec Perception ou Survie, au DD, la fait reconnaître ; autrement, rien", async () => {
    ecrits.length = 0;
    lu.effets = [epines()];
    const lignes = [druide, voleuse, gobelin, objet([marqueDeReconnaissance("l-druide")])];
    const p = { campaignId: "c", combatId: "k", lignes, pcEntityIds: pcs, callerIsGm: true, ligne: voleuse };
    expect(await chercherLeSolPiege(supabase, { ...p, skill: "perception", total: 14 })).toEqual([]);
    expect(await chercherLeSolPiege(supabase, { ...p, skill: "insight", total: 25 })).toEqual([]);
    expect(await chercherLeSolPiege(supabase, { ...p, skill: "survival", total: 15 })).toEqual(["Croissance d'épines"]);
    expect(ecrits).toEqual([{ id: "l-epines", conditions: [marqueDeReconnaissance("l-druide"), marqueDeReconnaissance("l-voleuse")] }]);
  });
});
