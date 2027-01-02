import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { soucheDeLUnique } from "@/src/core/rules/creatureUnique";
import { emptyScene, type SceneState } from "@/src/core/rules/scene";

/** V3.2-227 — la base est simulée ; on vérifie ce qui naît, ce qui entre dans la scène, et le combat. */
const base = {
  scene: emptyScene("route") as SceneState,
  pages: [] as string[],
  blocs: 0,
  participants: [] as { id: string; isAlly: boolean; initiative?: number }[],
  advantages: [] as string[],
  combatOuvert: false,
};

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => true }));
vi.mock("@/src/server/services/campaigns", () => ({ getCampaign: async () => ({ rulesetId: "rs" }) }));
vi.mock("@/src/server/services/encounters", () => ({
  getEncounterBudgetTableForRuleset: async () => ({ rows: [{ level: 1, low: 50, moderate: 75, high: 100 }, { level: 6, low: 600, moderate: 1000, high: 1400 }], isFallback: false }),
}));
vi.mock("@/src/server/services/rules", () => ({
  getRuleEntryForWorld: async (_s: unknown, _w: string, key: string) => ({
    blocks: [
      {
        blockType: "stat_block",
        data: { size: "medium", creature_type: "beast", alignment: "unaligned", armor_class: 13, hit_points: 11, hit_dice: "2d8+2", speed: { walk: 40 }, abilities: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 }, challenge_rating: 0.25, key },
      },
    ],
  }),
}));
vi.mock("@/src/core/rules/srdMapping", () => ({
  statblockFromMonsterBlocks: () => ({ __v: 1, abilities: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 }, skills: { stealth: 4 } }),
}));
vi.mock("@/src/server/services/entities", () => ({
  createImportedEntities: async (_s: unknown, p: { items: { name: string }[] }) => {
    base.pages.push(...p.items.map((i) => i.name));
    return p.items.map((i) => ({ id: `id-${i.name}`, slug: i.name, name: i.name }));
  },
}));
vi.mock("@/src/server/repos/entities", () => ({ searchEntitiesInWorld: async () => [] }));
vi.mock("@/src/server/repos/blocks", () => ({ listBlocksForEntity: async () => [], updateBlockWithVersionCheck: async () => null }));
vi.mock("@/src/server/repos/worldExport", () => ({
  insertImportedBlocks: async (_s: unknown, rows: unknown[]) => {
    base.blocs += rows.length;
  },
}));
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => base.scene,
  putSceneState: async (_s: unknown, p: { state: SceneState }) => {
    base.scene = p.state;
  },
}));
vi.mock("@/src/server/services/discoveries", () => ({ discoverEntity: async () => undefined }));
vi.mock("@/src/server/repos/combats", () => ({
  listCombatsForCampaign: async () => [],
  insertCombat: async () => ({ id: "combat" }),
  updateCombatParticipant: async (_s: unknown, id: string, patch: { initiative: number }) => {
    const p = base.participants.find((x) => x.id === id);
    if (p) p.initiative = patch.initiative;
  },
}));
vi.mock("@/src/server/services/aLInitiative", () => ({ jouerALInitiative: async () => [] }));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "session" }));
vi.mock("@/src/server/services/combats", () => ({
  addEntityParticipant: async (_s: unknown, p: { entityId: string; isAlly: boolean }) => {
    base.participants.push({ id: p.entityId, isAlly: p.isAlly });
    return { id: p.entityId };
  },
  initiativeForParticipant: async () => ({ mod: 2, advantage: "normal" }),
  setCombatStatus: async () => {
    base.combatOuvert = true;
  },
}));

const demandees: string[] = [];
let assemblee = false;
vi.mock("@/src/server/services/naissanceDesCreatures", () => ({
  faireNaitre: async (_s: unknown, p: { tirage: { key: string; xp: number; nom: string; label: string }[]; naissance: { parmi?: readonly unknown[] } }) => {
    demandees.push(p.tirage[0]!.key);
    if (!assemblee) return null;
    return { tirage: [{ ...p.tirage[0]!, key: "wolf--essai", nom: "Loup balafré", label: "Loup balafré", espece: "wolf" }], pieces: [{ vue: "Elle a des marques." }] };
  },
}));

const { faireSurgirLaRencontre } = await import("./embuscade");
const supabase = {} as SupabaseClient<Database>;
const params = (perceptionPassive: number, attaque = true) => ({
  worldId: "w",
  campaignId: "c",
  callerId: "u",
  pcEntityId: "pj",
  locale: "fr" as const,
  genre: "bete" as const,
  terrain: "forest" as const,
  danger: "normal" as const,
  pays: { betes: [{ key: "wolf", xp: 50, nom: "Loup", espece: "wolf" }], contree: "s1", joursParAn: 365 },
  seed: 12,
  pcLevel: 1,
  perceptionPassive,
  attaque,
});

beforeEach(() => {
  base.scene = emptyScene("route");
  base.pages = [];
  base.blocs = 0;
  base.participants = [];
  base.combatOuvert = false;
});

describe("faireSurgirLaRencontre (V3.2-227)", () => {
  it("fait naître les créatures avec leur fiche, les met dans la scène et ouvre le combat contre le personnage", async () => {
    const r = await faireSurgirLaRencontre(supabase, params(10));
    expect(base.pages.length).toBeGreaterThan(0);
    expect(base.blocs).toBe(base.pages.length);
    expect(base.scene.present.map((p) => p.entityId)).toEqual(r.creatures);
    expect(r.combat).toBe(true);
    expect(base.combatOuvert).toBe(true);
    expect(base.participants[0]).toMatchObject({ id: "pj", isAlly: true });
    expect(base.participants.slice(1).every((p) => !p.isAlly && p.initiative !== undefined)).toBe(true);
    expect(base.scene.activeCombatId).toBe("combat");
    expect(Object.values(base.scene.combatMinds?.esprits ?? {}).every((e) => e.but === "vaincre")).toBe(true);
  });

  it("V4-78 : la scène retient les bêtes et leur contrée ; hors de mesure, la bête passe son chemin", async () => {
    const r = await faireSurgirLaRencontre(supabase, params(10));
    expect(base.scene.betes).toEqual({ contree: "s1", joursParAn: 365, creatures: r.creatures.map((entityId) => ({ entityId, espece: "wolf" })) });
    const ours = await faireSurgirLaRencontre(supabase, { ...params(10), pays: { betes: [{ key: "polar-bear", xp: 450, nom: "Ours polaire" }], contree: "s1", joursParAn: 365 } });
    expect(ours).toEqual({ faits: ["La bête observe un moment, puis s'éloigne."], creatures: [], noms: [], combat: false });
  });

  it("une Perception passive très haute n'est jamais surprise", async () => {
    const r = await faireSurgirLaRencontre(supabase, params(40));
    expect(r.faits.some((f) => f.includes("Pris par surprise"))).toBe(false);
  });

  it("une Perception passive très basse l'est toujours", async () => {
    const r = await faireSurgirLaRencontre(supabase, params(0));
    expect(r.faits.some((f) => f.includes("Pris par surprise"))).toBe(true);
  });

  it("sans attaque, elles sont là, sans combat", async () => {
    const r = await faireSurgirLaRencontre(supabase, params(10, false));
    expect(r.combat).toBe(false);
    expect(base.combatOuvert).toBe(false);
    expect(base.scene.present.length).toBeGreaterThan(0);
  });

  it("V4-240 : les créatures d'une menace sont gardées dans la scène, avec sa page", async () => {
    const r = await faireSurgirLaRencontre(supabase, { ...params(10), genre: "menace", menace: { blockId: "m", aLaSource: true, creatures: [{ key: "zombie", xp: 50, nom: "Zombie" }] } });
    expect(r.creatures.length).toBeGreaterThan(0);
    expect(base.scene.menace).toEqual({ blockId: "m", aLaSource: true, creatures: r.creatures });
    await faireSurgirLaRencontre(supabase, { ...params(10), genre: "menace" });
    expect(base.pages).toHaveLength(r.creatures.length);
  });

  it("V4-216 : des brigands sur la route d'une bande sont ses gens ; son chef garde son nom et sa page", async () => {
    const bande = { id: "bande:780:v", genre: "brigands" as const, graine: 5, effectif: 40, chefs: ["Aude"], chef: "Aude", chefsTues: 0, repaire: "un moulin abandonné", ville: "Ostral" };
    const avecChef = async () => {
      for (let seed = 0; seed < 400; seed++) {
        base.scene = { ...emptyScene("route"), ...(base.scene.chefsDeBande ? { chefsDeBande: base.scene.chefsDeBande } : {}) };
        base.pages = [];
        const r = await faireSurgirLaRencontre(supabase, { ...params(10, false), genre: "brigands", pcLevel: 6, seed, bande });
        if (r.noms.includes("Aude")) return r;
      }
      throw new Error("aucun chef tiré");
    };
    const un = await avecChef();
    expect(base.scene.bandeCroisee).toMatchObject({ id: bande.id, chef: "Aude", effectif: 40, creatures: un.creatures, chefId: "id-Aude" });
    expect(base.pages).toContain("Aude");
    const deux = await avecChef();
    expect(base.pages).not.toContain("Aude");
    expect(deux.creatures).toContain("id-Aude");
    expect(deux.creatures).toHaveLength(deux.noms.length);
  });

  it("V5-46 : sur une terre connue, celle qui mène peut naître assemblée ; sa page dit ce qu'on en voit, la réserve garde son espèce", async () => {
    demandees.length = 0;
    assemblee = true;
    const r = await faireSurgirLaRencontre(supabase, { ...params(10), naissance: { terre: {} } });
    expect(r.noms).toEqual(["Loup balafré"]);
    expect(r.faits[0]).toContain("Loup balafré : Elle a des marques.");
    expect(base.scene.betes?.creatures).toEqual([{ entityId: r.creatures[0], espece: "wolf" }]);
    // La fiche du MJ, et ce que chacun voit.
    expect(base.blocs).toBe(2);
    // Des brigands sont des gens ; sans terre connue, rien ne change.
    await faireSurgirLaRencontre(supabase, { ...params(10), genre: "brigands", naissance: { terre: {} } });
    await faireSurgirLaRencontre(supabase, params(10));
    expect(demandees).toEqual(["wolf"]);
    assemblee = false;
  });

  it("V5-45 : une créature unique prend la place de la rencontre, seule ; aucune réserve n'en pâtit", async () => {
    const souche = soucheDeLUnique(3);
    const unique = { unique: { id: "unique:x", cause: "cursed_place" as const, siteId: "v", annee: 1, lieuId: null, souche }, titre: "Vharn, le serpent de cendre", origine: "Née d'une terre maudite." };
    const forte = { ...params(10), genre: "menace" as const, lieu: [{ key: "zombie", xp: 450, nom: "Zombie" }], pcLevel: 6 };
    const r = await faireSurgirLaRencontre(supabase, { ...forte, unique });
    expect(r.noms).toEqual([unique.titre]);
    expect(r.combat).toBe(true);
    expect(base.scene.uniques?.["unique:x"]).toMatchObject({ entityId: r.creatures[0], cle: expect.stringMatching(/^unique-/) });
    expect(base.pages).toEqual([unique.titre]);
    expect(base.blocs).toBe(3);
    // Trop peu de danger pour elle : la rencontre reste ce qu'elle était ; seule dans son lieu, personne.
    base.scene = emptyScene("route");
    const faible = { ...params(10), genre: "menace" as const, lieu: [{ key: "zombie", xp: 25, nom: "Zombie" }] };
    expect((await faireSurgirLaRencontre(supabase, { ...faible, unique })).noms[0]).toMatch(/^Zombie/);
    expect((await faireSurgirLaRencontre(supabase, { ...faible, unique: { ...unique, seule: true } })).creatures).toEqual([]);
  });
});
