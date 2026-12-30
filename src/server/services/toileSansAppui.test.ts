import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { instantiateDurableEffect } from "@/src/core/rules/durableEffects";
import { marqueDEffondrement } from "@/src/core/rules/toileSansAppui";
import { figerZone } from "@/src/core/rules/zones";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

vi.mock("server-only", () => ({}));
const ecrits: { id: string; conditions: unknown }[] = [];
const retires: string[] = [];
vi.mock("@/src/server/repos/combats", async (orig) => ({
  ...(await orig<object>()),
  updateCombatParticipant: vi.fn(async (_s: unknown, id: string, patch: { conditions: unknown }) => {
    ecrits.push({ id, conditions: patch.conditions });
  }),
}));
vi.mock("@/src/server/repos/activeEffects", async (orig) => ({
  ...(await orig<object>()),
  deleteFeatureEffect: vi.fn(async (_s: unknown, id: string) => {
    retires.push(id);
  }),
}));
const lu = vi.hoisted(() => ({ effets: [] as unknown[] }));
vi.mock("@/src/server/services/zonesLecture", async (orig) => {
  const vrai = await orig<typeof import("./zonesLecture")>();
  return { ...vrai, lireLesZones: vi.fn(async (_s: unknown, p: { lignes: CombatParticipantRow[]; pcEntityIds: ReadonlySet<string> }) => vrai.zonesDesLignes(lu.effets as never, p.lignes, p.pcEntityIds)) };
});
vi.mock("@/src/server/services/combatForms", () => ({ endFormsAndSummons: vi.fn(async () => undefined) }));
const { zonesDesLignes } = await import("./zonesLecture");
const { appuiDesZonesPosees, effondrerLesZonesDe } = await import("./toileEnFeu");

/** V4-195 — la Toile d'araignée posée au-dessus du vide s'effondre au début du prochain tour du lanceur. */
const PLAYABLE = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")) as Record<string, { activation?: unknown }>;
const toile = () => {
  const bloc = zActivationBlockData.parse(PLAYABLE["web"]!.activation);
  const def = bloc.durable_effects.find((d) => d.id === "web")!;
  return { ...instantiateDurableEffect(def, { activationId: "web", bearer: "mage", source: "mage", locale: "fr", round: 1, currentTurn: "mage" }), instanceId: "e-toile", ruleKey: "web", zone: figerZone(def.zone!, { spell_save_dc: 14 }) };
};
const ligne = (p: Partial<CombatParticipantRow> & { id: string }): CombatParticipantRow =>
  ({ entity_id: null, is_ally: false, conditions: [], pos_x: null, pos_y: null, in_aura_of: [], label: p.id, summoned_by: null, rule_key: null, source_rule_key: null, ...p }) as unknown as CombatParticipantRow;
const pcs = new Set(["mage"]);
const mage = ligne({ id: "l-mage", label: "Ysolde", entity_id: "mage", is_ally: true, pos_x: 0, pos_y: 0 });
const objet = (conditions: string[]) => ligne({ id: "l-toile", label: "Toile d'araignée", summoned_by: "l-mage", rule_key: "web", source_rule_key: "web", pos_x: 6, pos_y: 6, conditions: conditions as never });
/** Du vide partout sous le cube et autour. */
const gouffre = Array.from({ length: 64 }, (_, n) => ({ c: n % 8, r: Math.floor(n / 8), k: "void" as const }));
const supabase = {} as never;

describe("V4-195 — la toile sans appui", () => {
  it("la zone de la Toile cherche un appui", () => {
    expect(toile().zone.needs_support).toBe(true);
  });
  it("posée sur le sol, elle tient et rien ne s'écrit", async () => {
    ecrits.length = 0;
    const lignes = [mage, objet([])];
    const scene = zonesDesLignes([toile()], lignes, pcs);
    expect(await appuiDesZonesPosees(supabase, { campaignId: "c", combat: { obstacles: [] }, lignes, pcEntityIds: pcs, callerIsGm: true, objetId: "l-toile", scene })).toEqual([]);
    expect(ecrits).toEqual([]);
  });
  it("au-dessus du vide, elle s'effondre : la marque nomme le lanceur ; reposée sur un appui, la marque part", async () => {
    ecrits.length = 0;
    const lignes = [mage, objet([])];
    const scene = zonesDesLignes([toile()], lignes, pcs);
    const phrases = await appuiDesZonesPosees(supabase, { campaignId: "c", combat: { obstacles: gouffre }, lignes, pcEntityIds: pcs, callerIsGm: true, objetId: "l-toile", scene });
    expect(phrases[0]).toContain("prochain tour de Ysolde");
    expect(ecrits).toEqual([{ id: "l-toile", conditions: [marqueDEffondrement("l-mage")] }]);
    const marquee = [mage, objet([marqueDEffondrement("l-mage")])];
    const contreUnMur = gouffre.map((o) => (o.c === 6 && o.r === 3 ? { ...o, k: "wall" as const } : o));
    const tient = await appuiDesZonesPosees(supabase, { campaignId: "c", combat: { obstacles: contreUnMur }, lignes: marquee, pcEntityIds: pcs, callerIsGm: true, objetId: "l-toile", scene: zonesDesLignes([toile()], marquee, pcs) });
    expect(tient[0]).toContain("trouve un appui");
    expect(ecrits[1]).toEqual({ id: "l-toile", conditions: [] });
  });
  it("au début du tour du lanceur, la toile marquée prend fin ; au tour d'un autre, rien", async () => {
    retires.length = 0;
    lu.effets = [toile()];
    const lignes = [mage, objet([marqueDEffondrement("l-mage")])];
    expect(await effondrerLesZonesDe(supabase, { campaignId: "c", combatId: "k", lignes, pcEntityIds: pcs, callerIsGm: true, ligneId: "l-gobelin" })).toEqual([]);
    expect(retires).toEqual([]);
    const fin = await effondrerLesZonesDe(supabase, { campaignId: "c", combatId: "k", lignes, pcEntityIds: pcs, callerIsGm: true, ligneId: "l-mage" });
    expect(fin[0]).toContain("s'effondre faute d'appui");
    expect(retires).toEqual(["e-toile"]);
  });
});
