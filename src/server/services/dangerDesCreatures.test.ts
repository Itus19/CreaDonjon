import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { StatBlockBlockData } from "@/src/core/schemas/rule-blocks";

/** V5-43 — le danger d'une créature comparé à qui la regarde. */
vi.mock("server-only", () => ({}));

let sien: string | null = null;
let fiches: Record<string, number> = {};
let lues: string[][] = [];
vi.mock("@/src/server/repos/campaigns", () => ({ getClaimedCharacterEntityId: async () => sien, listClaimedCharacterEntityIds: async () => Object.keys(fiches) }));
vi.mock("@/src/server/repos/entities", () => ({ getEntityById: async (_s: unknown, id: string) => ({ name: id.toUpperCase() }) }));
vi.mock("@/lib/supabase/server", () => ({ getAuthUser: async () => ({ id: "u" }) }));
vi.mock("@/src/server/services/campaignSummary", () => ({ listCampaigns: async () => [{ id: "c" }] }));
vi.mock("@/src/server/services/worlds", () => ({ getWorldBySlug: async () => ({ id: "m" }) }));
vi.mock("@/src/server/services/compagnonsAFiche", () => ({
  profilsDesCompagnonsAFiche: async (_s: unknown, p: { entityIds: string[] }) => {
    lues.push(p.entityIds);
    const coup = { name: "Épée", melee: true, ranged: false, attackBonus: 7, damage: [{ count: 1, faces: 8, bonus: 2, type: "slashing" }] };
    return new Map(p.entityIds.map((id) => [id, { profil: { statblock: { hp: { value: fiches[id] }, ac: { value: 18 } }, attaques: [coup], multiattaque: { options: [{ steps: [{ attacks: ["Épée"], count: 2 }] }] } } }]));
  },
}));
let entree: unknown = null;
vi.mock("@/src/server/services/rules", () => ({ getRuleEntryPageData: async () => entree }));

const { comparerLeDanger, ficheDeRegleAvecDanger, nombresDuPersonnage } = await import("./dangerDesCreatures");
const supabase = {} as SupabaseClient<Database>;
const ogre = { armor_class: 11, hit_points: 68, danger: { attack: 6, damage_per_round: 13 } } as unknown as StatBlockBlockData;
const p = { campaignId: "c", userId: "u", locale: "fr" as const };

beforeEach(() => {
  sien = "aldric";
  fiches = { aldric: 40, brune: 40 };
  lues = [];
});

describe("le danger comparé", () => {
  it("qui joue se compare à son personnage, nommé", async () => {
    const r = await comparerLeDanger(supabase, ogre, p);
    expect(lues).toEqual([["aldric"]]);
    // Deux coups à 6,5 qui touchent 85 % du temps : 68 PV en 7 rounds ; l'ogre touche 45 % du temps à 13 : 40 PV en 7.
    expect(r.danger?.face).toEqual({ danger: "even", against: "ALDRIC", falls_in: 7, fells_in: 7 });
  });
  it("qui mène se compare au groupe", async () => {
    sien = null;
    expect((await comparerLeDanger(supabase, ogre, p)).danger?.face).toEqual({ danger: "harmless", against: null, falls_in: 4, fells_in: 14 });
  });
  it("sans personnage, le danger reste en nombres", async () => {
    sien = null;
    fiches = {};
    expect(await comparerLeDanger(supabase, ogre, p)).toEqual(ogre);
  });
  it("dans un jeu à classes, la fiche ne change pas et rien ne se lit", async () => {
    entree = { blocks: [{ blockType: "stat_block", data: { armor_class: 11, hit_points: 68 } }] };
    expect(await ficheDeRegleAvecDanger(supabase, "monde", "ogre", "fr")).toBe(entree);
    expect(lues).toEqual([]);
  });
  it("dans un jeu sans classes, la fiche de règle porte la comparaison", async () => {
    entree = { blocks: [{ blockType: "stat_block", data: ogre }, { blockType: "actions", data: {} }] };
    const lue = await ficheDeRegleAvecDanger(supabase, "monde", "ogre", "fr");
    expect((lue?.blocks[0]?.data as StatBlockBlockData).danger?.face?.against).toBe("ALDRIC");
  });
  it("le round d'un personnage compte ses attaques", () => {
    const coup = { name: "A", melee: true, ranged: false, attackBonus: 5, damage: [{ count: 0, faces: 0, bonus: 4, type: "x" }] };
    expect(nombresDuPersonnage({ statblock: { hp: { value: 9 }, ac: { value: 12 } }, attaques: [coup], multiattaque: null } as unknown as Parameters<typeof nombresDuPersonnage>[0])).toEqual({ pv: 9, ca: 12, attaque: 5, degatsParRound: 4 });
  });
});
