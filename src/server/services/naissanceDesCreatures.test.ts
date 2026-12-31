import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/** V5-46 — la base est simulée : on vérifie ce qui se lit, et quand rien ne se lit. */
vi.mock("server-only", () => ({}));
const lues: string[] = [];
let cles: string[] = [];
const BLOC = { size: "Medium", creature_type: "Beast", armor_class: 12, hit_points: 11, hit_dice: "2d8", speed: { walk: { value: 12, unit: "m" } }, abilities: { str: 14, dex: 15, con: 12, int: 3, wis: 12, cha: 6 }, challenge_rating: 0.25, proficiency_bonus: 2, xp: 50 };
vi.mock("@/src/server/services/jeuSansClasses", () => ({ piecesDeCreature: async () => (lues.push("gabarits"), cles) }));
vi.mock("@/src/server/services/rules", () => ({
  walkRulesetChain: async () => [{ rulesetId: "perso", isOfficialBase: false }],
  getRuleEntryForWorld: async (_s: unknown, _w: string, key: string) => (lues.push(key), { blocks: [{ blockType: "stat_block", data: BLOC }] }),
  resolveEntryBlocksInRulesetBatch: async () =>
    new Map([["balafre", { name: "Balafré", blocksByType: new Map<string, unknown>([["creature_template", { kind: "template", epithet: { m: "balafré", f: "balafrée" }, weight: 1, challenge_steps: 1 }], ["description", { segments: [{ text: "Des marques partout." }] }]]) }]]),
}));
const { faireNaitre, oublierLesGabarits } = await import("./naissanceDesCreatures");
const loup = { key: "wolf", xp: 50, nom: "Loup" };
const naitre = (graine: number, terre = {}) => faireNaitre({} as SupabaseClient<Database>, { worldId: "w", rulesetId: "perso", tirage: [1, 2, 3].map((k) => ({ ...loup, label: `Loup ${k}` })), naissance: { terre }, graine });

beforeEach(() => {
  lues.length = 0;
  cles = ["balafre"];
  oublierLesGabarits();
});

describe("faire naître une rencontre", () => {
  it("assemble celle qui mène d'après les fiches du ruleset, avec ce qu'on en voit", async () => {
    const nees = (await Promise.all(Array.from({ length: 40 }, (_, g) => naitre(g, { empreinte: { niveau: "strong", teinte: "fire" } })))).filter((x) => x !== null);
    expect(nees.length).toBeGreaterThan(15);
    expect(nees.length).toBeLessThan(40);
    expect(nees[0]!.tirage.map((c) => c.label)).toEqual(["Loup balafré", "Loup"]);
    expect(nees[0]!.tirage[0]!.key).toBe("wolf--balafre");
    expect(nees[0]!.pieces[0]!.vue).toBe("Des marques partout.");
    // Les gabarits ne se lisent qu'une fois.
    expect(lues.filter((x) => x === "gabarits")).toHaveLength(1);
  });
  it("en terre ordinaire, la plupart des rencontres ne lisent rien ; sans gabarit, aucune ne change", async () => {
    for (let g = 0; g < 40; g++) {
      const avant = lues.length;
      if (!(await naitre(g)) && lues.length === avant) lues.push("rien");
    }
    expect(lues.filter((x) => x === "rien").length).toBeGreaterThan(25);
    cles = [];
    oublierLesGabarits();
    for (let g = 0; g < 40; g++) expect(await naitre(g, { empreinte: { niveau: "strong", teinte: "fire" } })).toBeNull();
  });
});
