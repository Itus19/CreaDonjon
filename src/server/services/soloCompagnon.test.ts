import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V4-197 (Compagnon primitif) — appeler la bête, la ramener, et le Repos long, en solo. La base est simulée ; la fiche
 * de créature est inventée (aucune donnée du manuel dans Git).
 */
vi.mock("server-only", () => ({}));

const pages: { name: string; statblock: { data: { ac: { value: number }; hp: { value: number }; actions: { text: string }[]; saving_throws?: Record<string, number> } } }[] = [];
const emplacements: { level: number | null }[] = [];
let utilises: Record<string, number> = {};

const fiche = {
  name: "Bête des roches",
  blocks: [
    {
      blockType: "stat_block",
      data: {
        size: "M", creature_type: "Bête", armor_class: 13, hit_points: 10, hit_dice: "d8", speed: {}, abilities: { str: 14, dex: 14, con: 15, int: 8, wis: 14, cha: 11 }, challenge_rating: 0, proficiency_bonus: 2,
        profile_formulas: {
          base_level: 0,
          armor_class: { op: "add", args: [{ op: "num", value: 13 }, { op: "ref", name: "ability.wis" }] },
          hit_points: { op: "add", args: [{ op: "num", value: 5 }, { op: "mul", args: [{ op: "num", value: 5 }, { op: "ref", name: "class.ranger.level" }] }] },
          proficiency_bonus: { op: "ref", name: "proficiency" },
          attack_bonus: { op: "ref", name: "spell_attack_bonus" },
          variants: [{ id: "ecrasante", label: "Écrasante", damage_type: "bludgeoning" }, { id: "tranchante", label: "Tranchante", damage_type: "slashing" }],
        },
      },
    },
    { blockType: "actions", data: { actions: [{ name: "Frappe", description: "Corps à corps : bonus égal à votre modificateur d'attaque des sorts. Touché : 1d8 + 2 + votre modificateur de Sagesse dégâts.", damage: [{ dice: { op: "num", value: 1 }, type: "bludgeoning" }] }] } },
  ],
};

vi.mock("@/src/server/services/rules", () => ({ getRuleEntryForWorld: async (_s: unknown, _w: string, cle: string) => (cle === "bete-des-roches" ? fiche : null) }));
vi.mock("@/src/server/services/promotion", () => ({
  promoteToEntity: async (_s: unknown, p: (typeof pages)[number]) => {
    pages.push(p);
    return { ok: true, entity: { id: `page-${pages.length}` } };
  },
}));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ spell_slots_used: utilises }) }));
vi.mock("@/src/server/services/characterActions", () => ({
  availableSlotsAt: (_c: unknown, n: number) => (n <= 2 ? 2 : 0),
  changeSpellSlotUsage: async (_s: unknown, p: { level: number | null }) => {
    emplacements.push({ level: p.level });
    return { ok: true };
  },
  resolveCharacterActionContext: async () => null,
}));

const { compagnonDuTour } = await import("./soloCompagnon");
const supabase = {} as SupabaseClient<Database>;

const abilities = Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((a) => [a, { mod: a === "wis" ? 3 : 0 }]));
const ctx = {
  entityId: "pj",
  entityName: "Ysolde",
  worldId: "w",
  characterData: { classes: [{ class: { kind: "rule", key: "ranger" }, level: 5 }] },
  sheet: {
    features: [], proficiencyBonus: 3, speed: { value: 30 }, healing: {}, abilities, savingThrows: abilities,
    spellcasting: { saveDc: 14, attackBonus: 6, ability: "wis" },
    compagnon: { creatures: ["bete-des-roches"], primalBond: true, forceDamage: false, commonAction: false, strikes: 1, markBonus: false, shareSpellsM: 0 },
  },
} as unknown as CharacterActionContext;
const scene = (s: Partial<SceneState> = {}): SceneState => ({ __v: 4, locationId: "l", present: [], time: { day: 1, hour: 12, minute: 0 }, lighting: "bright", activeCombatId: null, recentEvents: [], ...s }) as SceneState;
const tour = (texte: string, s: SceneState, reposLong = false) => compagnonDuTour(supabase, { ctx, campaignId: "camp", callerId: "u", scene: s, texte, reposLong, locale: "fr" });

beforeEach(() => {
  pages.length = 0;
  emplacements.length = 0;
  utilises = {};
});

describe("V4-197 — le compagnon primitif en solo", () => {
  it("l'appel crée sa page chiffrée avec les nombres du personnage ; il entre dans la scène et le suit", async () => {
    const r = await tour("J'appelle ma bête des roches, aux griffes tranchantes", scene());
    expect(pages[0]?.name).toBe("Bête des roches (tranchante), compagnon de Ysolde");
    expect(pages[0]?.statblock.data).toMatchObject({ ac: { value: 16 }, hp: { value: 30 }, saving_throws: { str: 5, wis: 5 } });
    expect(pages[0]?.statblock.data.actions[0]?.text).toBe("Corps à corps : +6. Touché : 1d8 + 2 + 3 dégâts.");
    expect(r.scene.compagnons?.pj).toEqual({ entityId: "page-1", cle: "bete-des-roches", variante: "tranchante", pv: null });
    expect(r.scene.present).toContainEqual(expect.objectContaining({ entityId: "page-1", disposition: "compagnon" }));
    expect(r.faits.at(-1)).toContain("CA 16, 30 PV");
  });

  it("une autre bête n'en remplace une qu'après un Repos long, qui lui rend aussi ses PV", async () => {
    const avec = scene({ compagnons: { pj: { entityId: "page-0", cle: "bete-des-roches", pv: 7 } }, present: [{ entityId: "page-0", zone: "engaged" }] as SceneState["present"] });
    const refus = await tour("J'appelle ma bête", avec);
    expect(pages).toHaveLength(0);
    expect(refus.faits[0]).toContain("après un Repos long");
    const repos = await tour("Je dors", avec, true);
    expect(repos.scene.compagnons?.pj).toMatchObject({ pv: null, remplacable: true });
    const nouvelle = await tour("J'appelle ma bête", repos.scene);
    expect(pages).toHaveLength(1);
    expect(nouvelle.scene.present.some((x) => x.entityId === "page-0")).toBe(false);
    expect(nouvelle.faits).toContain("L'ancienne bête disparaît.");
  });

  it("la ramener dans l'heure dépense le plus petit emplacement libre ; plus tard, elle ne revient pas", async () => {
    utilises = { "1": 2 };
    const morte = scene({ compagnons: { pj: { entityId: "page-0", cle: "bete-des-roches", pv: 0, mortA: 12 * 60 + 24 * 60 - 30 } } });
    const r = await tour("Je ramène ma bête à la vie", morte);
    expect(emplacements).toEqual([{ level: 2 }]);
    expect(r.scene.compagnons?.pj).toEqual({ entityId: "page-0", cle: "bete-des-roches", pv: null });
    const tard = await tour("Je ramène ma bête à la vie", scene({ compagnons: { pj: { entityId: "page-0", cle: "bete-des-roches", pv: 0, mortA: 0 } } }));
    expect(tard.faits[0]).toContain("plus d'une heure");
    expect(emplacements).toHaveLength(1);
  });
});
