import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-184 — la Protection du gardien protecteur et les Antennes réflexes de l'oxydeur, au coup du personnage qui touche.
 */

type Ligne = Record<string, unknown> & { id: string; entity_id: string | null; label: string; conditions: string[] };
let lignes: Ligne[] = [];
let zones: Record<string, string> = {};
const ecrits: { id: string; patch: Record<string, unknown> }[] = [];
const reactions: string[] = [];
const antennes: { prefere: unknown; dd: number }[] = [];

const FICHES: Record<string, unknown> = {
  gardien: {
    reactions: [{ name: "Protection", text: "Trigger: An attack roll hits the wearer of the guardian's amulet while the wearer is within 5 feet of the guardian. Response: The wearer gains a +5 bonus to AC, including against the triggering attack and possibly causing it to miss, until the start of the guardian's next turn." }],
  },
  oxydeur: {
    actions: [
      { name: "Multiattack", text: "The rust monster makes one Bite attack and uses Antennae twice." },
      { name: "Antennae", text: "The rust monster targets one nonmagical metal object--armor or a weapon--worn or carried by a creature within 5 feet of itself. Dexterity Saving Throw: DC 11, the creature with the object. Failure: The object takes a -1 penalty to the AC it offers (armor) or to its attack rolls (weapon)." },
    ],
    reactions: [{ name: "Reflexive Antennae", text: "Trigger: An attack roll hits the rust monster. Response: The rust monster uses Antennae." }],
  },
};

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({ activeCombatId: "c1", present: Object.entries(zones).map(([entityId, zone]) => ({ entityId, zone })) }),
}));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", status: "running", round: 2, turn_index: 0 }),
  listCombatParticipants: async () => lignes,
  updateCombatParticipant: async (_s: unknown, id: string, patch: Record<string, unknown>) => {
    ecrits.push({ id, patch });
  },
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) => ids.filter((id) => FICHES[id]).map((id) => ({ entity_id: id, data: { ...fiche(), ...(FICHES[id] as object) } })),
}));
vi.mock("@/src/server/services/definitionsDEtats", () => ({ definitionsDEtatsDeLaCampagne: async () => undefined }));
vi.mock("@/src/server/services/reactionDuParticipant", () => ({
  peutReagir: (p: Ligne) => !p.conditions.includes("incapacitated"),
  usageDe: (p: Ligne) => ({ reaction_at: (p.reaction_at as string | undefined) ?? null }),
  depenserReaction: async (_s: unknown, p: Ligne) => {
    reactions.push(p.id);
  },
}));
vi.mock("@/src/server/services/rouilleSolo", () => ({
  antennesSurLePj: async (_s: unknown, p: { prefere: unknown; dd: number; qui: string; nom: string }) => {
    antennes.push({ prefere: p.prefere, dd: p.dd });
    return { phrase: `${p.qui} : ${p.nom} sur Épée longue, sauvegarde de Dextérité ratée : Épée longue rouille.` };
  },
}));

/** Une fiche de créature minimale, valide pour `zStatblockBlockData`. */
function fiche() {
  return {
    __v: 1, size: "Large", creature_type: "Construct", ac: { value: 17 }, hp: { value: 142 }, speed: "9 m",
    abilities: { str: 18, dex: 8, con: 18, int: 7, wis: 10, cha: 3 }, traits: [], actions: [], reactions: [], legendary_actions: [],
  };
}

const { protectionDuGardien, antennesReflexes } = await import("./protectionEtAntennes");
const supabase = {} as SupabaseClient<Database>;
const ligne = (p: Partial<Ligne> & { id: string }): Ligne => ({ entity_id: null, label: p.id, conditions: [], hp_current: 10, pos_x: null, pos_y: null, ...p });

beforeEach(() => {
  zones = {};
  ecrits.length = 0;
  reactions.length = 0;
  antennes.length = 0;
});

describe("V4-184 — la Protection du gardien protecteur", () => {
  const coup = { campaignId: "camp", callerId: "u", targetId: "participant:p-mage", total: 15, naturel: 10, critRange: 20, ca: 12 };

  it("le porteur de l'amulette à 1,5 m : +5, le coup est arrêté ; réaction dépensée, marque jusqu'au tour du gardien", async () => {
    lignes = [
      ligne({ id: "p-gardien", entity_id: "gardien", label: "le gardien", pos_x: 0, pos_y: 0 }),
      ligne({ id: "p-mage", entity_id: "mage", label: "le mage", conditions: ["amulette:p-gardien"], pos_x: 1.5, pos_y: 0 }),
    ];
    const r = await protectionDuGardien(supabase, coup);
    expect(r).toEqual({ fait: "le gardien réagit (Protection) : le mage gagne +5 à la CA (17) jusqu'au prochain tour du gardien ; le coup est arrêté.", ca: 17 });
    expect(reactions).toEqual(["p-gardien"]);
    expect(ecrits).toContainEqual({ id: "p-mage", patch: { conditions: ["amulette:p-gardien", "protege_par:p-gardien:5"] } });
  });
  it("trop loin, ou un coup qui toucherait même à +5 : rien", async () => {
    lignes = [
      ligne({ id: "p-gardien", entity_id: "gardien", label: "le gardien", pos_x: 0, pos_y: 0 }),
      ligne({ id: "p-mage", entity_id: "mage", label: "le mage", conditions: ["amulette:p-gardien"], pos_x: 6, pos_y: 0 }),
    ];
    expect(await protectionDuGardien(supabase, coup)).toBeNull();
    lignes[1]!.pos_x = 1.5;
    expect(await protectionDuGardien(supabase, { ...coup, total: 18 })).toBeNull();
    expect(reactions).toEqual([]);
  });
  it("la Protection tient encore : le coup suivant est arrêté sans nouvelle réaction", async () => {
    lignes = [
      ligne({ id: "p-gardien", entity_id: "gardien", label: "le gardien", reaction_at: "2:1" }),
      ligne({ id: "p-mage", entity_id: "mage", label: "le mage", conditions: ["amulette:p-gardien", "protege_par:p-gardien:5"] }),
    ];
    expect((await protectionDuGardien(supabase, coup))?.fait).toBe("La Protection de le gardien tient encore sur le mage (+5 à la CA, 17) : le coup est arrêté.");
    expect(reactions).toEqual([]);
  });
  it("sans plan : le porteur dans la même zone que lui ; sans amulette, rien", async () => {
    zones = { gardien: "engaged", mage: "engaged" };
    lignes = [ligne({ id: "p-gardien", entity_id: "gardien", label: "le gardien" }), ligne({ id: "p-mage", entity_id: "mage", label: "le mage", conditions: ["amulette:p-gardien"] })];
    expect(await protectionDuGardien(supabase, coup)).not.toBeNull();
    lignes = [ligne({ id: "p-gardien", entity_id: "gardien", label: "le gardien" }), ligne({ id: "p-mage", entity_id: "mage", label: "le mage" })];
    expect(await protectionDuGardien(supabase, coup)).toBeNull();
  });
});

describe("V4-184 — les Antennes réflexes de l'oxydeur", () => {
  const coup = { campaignId: "camp", callerId: "u", locale: "fr" as const, targetId: "participant:p-oxydeur", pcEntityId: "pj", rulesetId: "r1", itemId: "epee", saveMod: 2, corpsACorps: true };

  it("touché au corps à corps : il ronge l'arme qui l'a frappé, sa réaction dépensée", async () => {
    lignes = [ligne({ id: "p-pj", entity_id: "pj", label: "Ysolde" }), ligne({ id: "p-oxydeur", entity_id: "oxydeur", label: "l'oxydeur" })];
    expect(await antennesReflexes(supabase, coup)).toBe("l'oxydeur réagit (Reflexive Antennae) : Antennae sur Épée longue, sauvegarde de Dextérité ratée : Épée longue rouille.");
    expect(antennes).toEqual([{ prefere: "epee", dd: 11 }]);
    expect(reactions).toEqual(["p-oxydeur"]);
  });
  it("touché de loin, ou sa réaction déjà prise : rien", async () => {
    lignes = [ligne({ id: "p-pj", entity_id: "pj", label: "Ysolde" }), ligne({ id: "p-oxydeur", entity_id: "oxydeur", label: "l'oxydeur" })];
    expect(await antennesReflexes(supabase, { ...coup, corpsACorps: false })).toBeNull();
    lignes[1]!.reaction_at = "2:0";
    expect(await antennesReflexes(supabase, coup)).toBeNull();
    expect(antennes).toEqual([]);
  });
});
