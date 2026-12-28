import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { minuteDeJeu } from "@/src/core/rules/minutesDeJeu";
import { dependanceDe, type Consequence } from "@/src/core/rules/afflictions";
import { advanceSceneTime, emptyScene, type SceneState } from "@/src/core/rules/scene";
import { poserLaVie, gensDevantLui, secretDeLaCondition } from "@/src/core/rules/sceneLife";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { transformPersonalFile } from "@/src/core/rules/personalRulesImport";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";

/** Règles inventées, passées par l'import d'un ruleset personnel : le moteur n'a aucun chiffre à lui. */
const dose = (cle: string, degree: string, plus: Record<string, unknown> = {}) => ({
  index: `substance-${cle.replaceAll("_", "-")}`, name: cle, description: "Une dose.", cost: { value: 2, unit: "gp" },
  substance: {
    substance: cle, degree, ...plus,
    effect: { targets: { kind: "self" }, effects: [{ action: "apply_effect", who: "self", effect: cle }], durable_effects: [{ id: cle, label: { fr: cle, en: cle }, conditions: [], modifiers: [{ target: "check.int", op: "disadvantage" }], duration: { unit: "hour", amount: 4 }, concentration: false, ends_on: [], token: null }] },
  },
});
const degre = (dc: number, first_save_at: number, delay_days: number, successes: number, withdrawal: unknown) => ({ dc, first_save_at, delay_days, successes, withdrawal });
const FICHIER = {
  Substances: [dose("opium", "severe", { lot: { trade_good: "opium", doses: 40 } }), dose("psilocybe", "none"), dose("henbane", "none", { poison: "assassins-blood" })],
  Dependence: [{ index: "dependence", name: "Dépendance", description: "La table.", dependence: { save: "con", window_days: 7, dc_per_dose: 2, dc_per_day: 2, care_dc: 15, degrees: { mild: degre(10, 4, 3, 2, { kind: "disadvantage" }), moderate: degre(13, 3, 2, 3, { kind: "exhaustion", levels: 1, resists_rest: false }), severe: degre(16, 2, 1, 3, { kind: "exhaustion", levels: 2, resists_rest: true }) } } }],
};
const importe = transformPersonalFile(FICHIER);
const blocs = Object.fromEntries(importe.entries.map(({ entry }) => [entry.entry_key, entry.blocks.map((b) => ({ blockType: b.block_type, data: b.data }))]));

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/afflictions", () => ({ MOTEUR_DES_AFFLICTIONS: {} }));
vi.mock("@/src/server/services/afflictionsEnBase", () => ({}));
vi.mock("@/src/server/services/plantes", () => ({}));
vi.mock("@/src/server/services/turnBudgetWrite", () => ({}));
vi.mock("@/src/server/services/rules", () => ({ listRuleEntryBlocksByKeys: async () => blocs }));

const { effetDUneDose, substanceDuMonde } = await import("./substances");
const { substancesDesFiches } = await import("./reglesDesSubstances");
const { humeursDesConsommateurs, humeursIci, idsEnManque, signesDe } = await import("./consommateurs");
const supabase = {} as SupabaseClient<Database>;
const PJ = { cle: "pj", nom: "Brann", entityId: "pj", participant: null, estPj: true };
const RATE = { sauvegarde: () => 1, de: () => 1 };

describe("V4-218 — les fiches du ruleset", () => {
  it("l'import personnel rend des fiches que le moteur lit, avec leur prix et leur règle", () => {
    expect(importe.rejected).toEqual([]);
    expect(importe.entries.map((e) => e.entry.entry_type)).toEqual(["item", "item", "item", "rule"]);
    const monde = substancesDesFiches(blocs);
    expect([...monde.keys()].sort()).toEqual(["henbane", "opium", "psilocybe"]);
    expect(monde.get("opium")).toMatchObject({ nom: "Opium", prixCp: 200, dependance: { dd: 16, premierJet: 2 } });
    expect(monde.get("psilocybe")!.dependance).toBeNull();
  });

  it("sans table des degrés, une substance a son effet mais n'installe rien ; une fiche mal saisie est signalée et ignorée", () => {
    expect(substancesDesFiches({ ...blocs, dependence: [] }).get("opium")!.dependance).toBeNull();
    const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(substancesDesFiches({ "substance-opium": [{ blockType: "substance", data: { substance: "opium", degree: "énorme" } }] }).size).toBe(0);
    expect(journal).toHaveBeenCalledOnce();
    journal.mockRestore();
    expect(transformPersonalFile({ Substances: [{ index: "substance-tea", name: "Thé", description: "x", substance: { substance: "tea", degree: "mild" } }] }).rejected).toHaveLength(1);
  });

  it("une substance que le monde ne connaît pas se dit", async () => {
    expect(await substanceDuMonde(supabase, "m", "tea")).toEqual({ erreur: "Les règles de ce monde n'ont pas de fiche pour « Thé »." });
    expect(await substanceDuMonde(supabase, "m", "rien")).toEqual({ erreur: "Substance inconnue." });
  });
});

describe("V4-218 — une dose", () => {
  const monde = substancesDesFiches(blocs);
  const prendre = async (effets: ActiveDurableEffect[], maintenant: number, cle = "opium") => {
    const r = await effetDUneDose(supabase, { campaignId: "c", callerId: "u", combatId: null, porteur: PJ, effets, jets: RATE, maintenant, substance: monde.get(cle)! });
    const c: Consequence = r.consequence;
    return { ...r, effets: [...effets.filter((e) => !c.retirer.includes(e.instanceId)).map((e) => c.remplacer.find((x) => x.instanceId === e.instanceId) ?? e), ...c.poser.map((e, i) => ({ ...e, instanceId: `${maintenant}-${i}` }))] };
  };

  it("l'effet dure le temps de sa fiche, se renouvelle sans s'empiler, puis dure la moitié chez qui dépend", async () => {
    const effetDe = (l: ActiveDurableEffect[]) => l.filter((e) => e.ruleKey === "substance:opium");
    const un = await prendre([], 1000);
    expect(effetDe(un.effets).map((e) => e.remainingRounds)).toEqual([2400]);
    const deux = await prendre(un.effets, 1100);
    expect(effetDe(deux.effets)).toHaveLength(1);
    expect(dependanceDe(deux.effets, "pj", "opium")?.affliction?.dependance?.installee).toBeDefined();
    const trois = await prendre(deux.effets, 1200);
    expect(effetDe(trois.effets).map((e) => e.remainingRounds)).toEqual([1200]);
    expect(trois.consequence.faits.join(" ")).toContain("moins longtemps qu'avant");
  });

  it("une substance sans dépendance ne laisse aucune trace de plus, une toxique expose à son poison", async () => {
    expect((await prendre([], 1000, "psilocybe")).effets).toHaveLength(1);
    const r = await prendre([], 1000, "henbane");
    expect(r.consequence.degats.length + r.consequence.poser.length).toBeGreaterThan(1);
    expect(r.consequence.faits.join(" ")).toContain("poison");
  });
});

describe("V4-218 — les personnes qui consomment", () => {
  const ville: SettlementBlockData = {
    __v: 1, seed: 11, population: 12_000, zone: "ville", wealth: "correcte", biome: "temperate_deciduous_forest", peoples: [], trades: [],
    history_present: { stability: 0.8, famine: null, epidemic: null, refugees: 0, war: null, vice: { users: 0.25, weight: 0.2, laws: [0, 0, 0, 0] } },
  };
  const monde = substancesDesFiches(blocs);
  const scenes: SceneState[] = Array.from({ length: 30 }, (_, i) => poserLaVie(advanceSceneTime(emptyScene("fumerie"), i * 1440 + 13 * 60), { placeType: "smoking_den", settlement: ville, workers: [] }));

  it("certaines sont en manque ; on voit des signes, jamais la substance ni le mot", async () => {
    const toutes = scenes.flatMap((s) => humeursDesConsommateurs(s, monde));
    expect(toutes.some((h) => h.humeur === "en_manque")).toBe(true);
    expect(toutes.some((h) => h.humeur !== "en_manque")).toBe(true);
    const signes = (await Promise.all(scenes.map((scene) => humeursIci(supabase, { worldId: "m", scene })))).flatMap((h) => [...signesDe(h).values()]);
    // V4-221 : ce manque les pousse ; le récit réservé au MJ le dit sans nommer la dépendance.
    const pris = scenes.flatMap((s) => {
      const ids = idsEnManque(humeursDesConsommateurs(s, monde));
      return secretDeLaCondition(s, [], "enough", ids).map((x) => x.text);
    });
    expect(pris.some((t) => t.includes("Une dose lui manque"))).toBe(true);
    expect(signes.length).toBeGreaterThan(0);
    expect(signes.join(" ").toLowerCase()).not.toMatch(/opium|manque|dépend|drogue/);
  });

  it("personne qui ne consomme n'a de signe, et la minute compte", () => {
    const scene = scenes[3]!;
    const consomment = new Set(gensDevantLui(scene).filter((o) => o.consomme).map((o) => o.seed));
    expect(humeursDesConsommateurs(scene, monde).every((h) => consomment.has(h.graine))).toBe(true);
    expect(minuteDeJeu(scene.time)).toBeGreaterThan(3 * 1440);
  });
});
