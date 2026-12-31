import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";

/**
 * V3.2-50 — La base est simulée ; on vérifie le câblage : quel PNJ, quelles
 * facettes écrites (pour qui, liées à quel tour), quelle phrase pour la
 * narration. Le choix des facettes lui-même est testé dans `facetReveal.test.ts`.
 */

let admin = true;
let presents: { entityId: string }[] = [];
let lieu: string | null = null;
let positions: { locationId: string; room: null; at: Record<string, { x: number; y: number }> } | undefined;
let connues = new Set<string>();
const ecrites: { entityId: string; facets: string[]; userId: string | null | undefined; sourceEventId: string | null | undefined }[] = [];

const statblock = {
  __v: 1,
  size: "medium",
  creature_type: "humanoïde",
  alignment: "neutre",
  ac: { value: 11 },
  hp: { value: 9, hit_dice: "2d8" },
  speed: "9 m",
  abilities: { str: 14, dex: 12, con: 11, int: 10, wis: 13, cha: 10 },
  traits: [],
  actions: [{ name: "Gourdin", text: "Corps à corps : +4." }],
  reactions: [],
  legendary_actions: [],
  defenses: { damage_vulnerabilities: ["fire"], condition_immunities: ["charmé"] },
};
let reconnait = false;
vi.mock("@/src/server/services/reconnaitUneCreature", () => ({ reconnaitUneCreature: async () => reconnait }));
const inventaire = {
  __v: 1,
  items: [
    { id: "pnj-0", qty: 1, equipped: true, label: "Tablier" },
    { id: "pnj-1", qty: 1, equipped: true, concealed: true, conceal_dc: 13, label: "Couteau" },
  ],
  containers: [],
  currency: { pp: 0, gp: 0, ep: 0, sp: 3, cp: 4 },
};

vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: async () => admin }));
vi.mock("@/src/server/repos/sceneStates", () => ({ getSceneState: async () => ({ present: presents, locationId: lieu, positions }) }));
vi.mock("@/src/core/rules/scenePresence", async (orig) => ({
  ...(await orig<typeof import("@/src/core/rules/scenePresence")>()),
  presentsIci: (scene: { present: unknown[] }) => scene.present,
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypesForEntities: async (_s: unknown, ids: string[]) => [
    { entity_id: "mabelle", block_type: "statblock", data: statblock },
    { entity_id: "mabelle", block_type: "inventory", data: inventaire },
    {
      entity_id: "mabelle",
      block_type: "personality",
      data: { __v: 1, poles: [{ key: "empathy_hardness", value: -60 }], aspirations: [{ id: "asp-1", text: "Venger son frère", horizon: "life", intensity: 3, visibility: { level: "gm", scopeId: null } }] },
    },
    { entity_id: "mabelle", block_type: "text", data: { __v: 1, segments: [{ id: "s2", blockType: "paragraph", visibility: { level: "gm", scopeId: null }, content: [{ t: "text", v: "Un serpent tatoué sur l'avant-bras." }], align: "left", concealed: { dc: 15 } }] } },
    { entity_id: "taverne", block_type: "text", data: { __v: 1, segments: [{ id: "intrigue-1-lettre", blockType: "paragraph", visibility: { level: "gm", scopeId: null }, content: [{ t: "text", v: "Une lettre cachetée sous une latte." }], align: "left", concealed: { dc: 10 } }] } },
    // V4-96 : une crypte et sa fosse cachée, dans l'espace principal.
    { entity_id: "crypte", block_type: "traps", data: { __v: 1, traps: [{ id: "fosse", cle: "hidden-pit", palier: 1, piece: null, objet: null, etat: "arme", declenchements: 0 }] } },
  ].filter((b) => ids.includes(b.entity_id)),
}));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: async () => new Map([["mabelle", connues]]) }));
const participants: Record<string, { id: string; combat_id: string; entity_id: string | null }> = {
  bandit: { id: "bandit", combat_id: "combat-1", entity_id: "mabelle" },
  loup: { id: "loup", combat_id: "combat-1", entity_id: null },
  ailleurs: { id: "ailleurs", combat_id: "combat-2", entity_id: "mabelle" },
};
vi.mock("@/src/server/repos/combats", () => ({
  getCombatParticipantById: async (_s: unknown, id: string) => participants[id] ?? null,
  getCombatById: async (_s: unknown, id: string) => ({ id, campaign_id: id === "combat-1" ? "c" : "autre" }),
}));
vi.mock("@/src/server/repos/entities", () => ({ listEntitiesByIds: async (_s: unknown, ids: string[]) => ids.map((id) => ({ id, name: id === "mabelle" ? "Mabelle" : "la taverne" })) }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({
  revealFacets: async (_s: unknown, p: { entityId: string; facets: string[]; userId?: string | null; sourceEventId?: string | null }) => {
    ecrites.push({ entityId: p.entityId, facets: p.facets, userId: p.userId, sourceEventId: p.sourceEventId });
    return { revealed: p.facets.filter((f) => !connues.has(f)) };
  },
  nameInventoryItems: async (_s: unknown, p: { items: { id: string; label?: string; qty: number }[] }) => p.items.map((i) => ({ id: i.id, name: i.label ?? "objet", qty: i.qty })),
}));

let sortVu: { key: string; nom: string; niveau: number; dd: number } | null = null;
vi.mock("@/src/server/services/npcSpellCasting", () => ({ sortAReconnaitreChez: async () => sortVu }));

const { revealAcFromAttack, revealCluesFromCheck } = await import("./checkClues");
const { planDepuisBlocs, presDe } = await import("./scenePlan");
const { clueSpot } = await import("@/src/core/rules/searchReach");
const supabase = {} as SupabaseClient<Database>;
const base = { campaignId: "c", world: { id: "w", slug: "monde" }, locale: "fr" as const, actorEntityId: "pj", callerId: "u", eventId: "ev-7" };
const perception = (total: number, target: string | null = "entity:mabelle", verdict: "success" | "fail" = "success") => ({
  intent: { kind: "skill_check", action_id: "perception", target_id: target },
  check: { total, dc: 12, verdict },
});

beforeEach(() => {
  admin = true;
  presents = [];
  lieu = null;
  positions = undefined;
  connues = new Set();
  ecrites.length = 0;
  sortVu = null;
});

describe("revealCluesFromCheck — V3.2-50", () => {
  it("Perception réussie sur Mabelle : son couteau et sa Force, écrits pour qui a lancé, liés au tour", async () => {
    const out = await revealCluesFromCheck(supabase, { ...base, detail: perception(13) });
    expect(ecrites).toEqual([{ entityId: "mabelle", facets: ["ability:str", "item:pnj-1"], userId: "u", sourceEventId: "ev-7" }]);
    expect(out).toEqual({ facts: ["Indices découverts sur Mabelle : Force 14 (+2), Couteau (caché)."], revealed: 2 });
  });

  it("V5-46 : un savoir au palier 5 dit aussi ce qui la blesse", async () => {
    const etude = { ...perception(16), intent: { kind: "skill_check", action_id: "history", target_id: "entity:mabelle" } };
    expect((await revealCluesFromCheck(supabase, { ...base, detail: etude })).facts[0]).toContain("Rien trouvé");
    reconnait = true;
    const out = await revealCluesFromCheck(supabase, { ...base, detail: etude });
    reconnait = false;
    expect(ecrites.at(-1)?.facets).toEqual(["defenses"]);
    expect(out.facts[0]).toContain("vulnérabilité aux dégâts de feu, immunité aux états charmé");
  });

  it("un jet raté ne révèle rien, et se dit comme une fouille vide", async () => {
    const rate = await revealCluesFromCheck(supabase, { ...base, detail: perception(8, "entity:mabelle", "fail") });
    expect(ecrites).toHaveLength(0);
    connues = new Set(["ability:str", "item:pnj-1"]);
    const vide = await revealCluesFromCheck(supabase, { ...base, detail: perception(13) });
    expect(rate).toEqual(vide);
    expect(rate.facts[0]).toContain("Rien trouvé sur Mabelle");
  });

  it("sans cible, le seul PNJ de la pièce est visé ; à plusieurs, personne", async () => {
    presents = [{ entityId: "pj" }, { entityId: "mabelle" }];
    expect((await revealCluesFromCheck(supabase, { ...base, detail: perception(13, null) })).revealed).toBe(2);
    ecrites.length = 0;
    presents = [{ entityId: "mabelle" }, { entityId: "ourse" }];
    expect((await revealCluesFromCheck(supabase, { ...base, detail: perception(13, null) })).revealed).toBe(0);
  });

  it("V3.2-109 — sans cible et sans personne dans la pièce, le jet fouille le lieu lui-même", async () => {
    presents = [{ entityId: "pj" }];
    lieu = "taverne";
    const fouille = { intent: { kind: "skill_check", action_id: "investigation", target_id: null }, check: { total: 12, dc: 10, verdict: "success" as const } };
    const out = await revealCluesFromCheck(supabase, { ...base, detail: fouille });
    expect(ecrites[0]).toMatchObject({ entityId: "taverne", facets: ["mark:intrigue-1-lettre"] });
    expect(out.facts[0]).toContain("indice : Une lettre cachetée");
    // V3.2-112 : l'indice d'intrigue revient pour ouvrir une offre de quête.
    expect(out.intrigueClues).toEqual([{ seed: 1, text: "Une lettre cachetée sous une latte." }]);
  });

  describe("V3.2-126 — la zone fouillée dans la pièce", () => {
    const fouille = { intent: { kind: "skill_check", action_id: "investigation", target_id: null }, check: { total: 12, dc: 10, verdict: "success" as const } };
    const scene = { present: [{ entityId: "pj" }], locationId: "taverne" } as unknown as SceneState;
    const lu = () => planDepuisBlocs([{ block_type: "text", display_order: 0, data: { __v: 1, segments: [] } }], scene);
    const spot = () => clueSpot(lu().plan, lu().seed, "intrigue-1-lettre");
    /** Le coin du plan le plus loin de l'indice. */
    const loin = () => {
      const { plan } = lu();
      const s = spot().point;
      return [{ x: 0, y: 0 }, { x: plan.width, y: 0 }, { x: 0, y: plan.depth }, { x: plan.width, y: plan.depth }]
        .sort((a, b) => Math.hypot(b.x - s.x, b.y - s.y) - Math.hypot(a.x - s.x, a.y - s.y))[0]!;
    };

    beforeEach(() => {
      presents = [{ entityId: "pj" }];
      lieu = "taverne";
    });

    it("« ici », à côté de l'indice : trouvé, avec son repère", async () => {
      positions = { locationId: "taverne", room: null, at: { pj: spot().point } };
      const out = await revealCluesFromCheck(supabase, { ...base, detail: fouille, text: "je fouille" });
      expect(ecrites[0]).toMatchObject({ entityId: "taverne", facets: ["mark:intrigue-1-lettre"] });
      if (spot().landmark) expect(out.facts[0]).toContain(`indice ${presDe(spot().landmark)} : Une lettre`);
    });

    it("« ici », à plus de 3 m : rien trouvé, quel que soit le jet", async () => {
      const p = loin();
      expect(Math.hypot(p.x - spot().point.x, p.y - spot().point.y)).toBeGreaterThan(3);
      positions = { locationId: "taverne", room: null, at: { pj: p } };
      const out = await revealCluesFromCheck(supabase, { ...base, detail: { ...fouille, check: { total: 30, dc: 10, verdict: "success" as const } }, text: "je fouille" });
      expect(ecrites).toEqual([]);
      expect(out.facts[0]).toContain("Rien trouvé");
    });

    it("toute la pièce : trouvé de n'importe où", async () => {
      positions = { locationId: "taverne", room: null, at: { pj: loin() } };
      await revealCluesFromCheck(supabase, { ...base, detail: fouille, text: "je fouille toute la pièce" });
      expect(ecrites[0]).toMatchObject({ facets: ["mark:intrigue-1-lettre"] });
    });

    it("sans position connue, la fouille couvre tout le lieu, comme avant les plans", async () => {
      positions = undefined;
      await revealCluesFromCheck(supabase, { ...base, detail: fouille, text: "je fouille" });
      expect(ecrites[0]).toMatchObject({ facets: ["mark:intrigue-1-lettre"] });
    });
  });

  it("V3.2-116 — la fouille ne dépasse pas le lieu où l'on est : l'indice d'un autre lieu reste caché", async () => {
    presents = [{ entityId: "pj" }];
    lieu = "quai";
    const fouille = { intent: { kind: "skill_check", action_id: "investigation", target_id: null }, check: { total: 12, dc: 10, verdict: "success" as const } };
    const out = await revealCluesFromCheck(supabase, { ...base, detail: fouille });
    expect(ecrites).toEqual([]);
    expect(out.intrigueClues).toBeUndefined();
  });

  it("Investigation : la bourse en pièces courantes", async () => {
    const out = await revealCluesFromCheck(supabase, { ...base, detail: { ...perception(13), intent: { kind: "skill_check", action_id: "investigation", target_id: "entity:mabelle" } } });
    expect(out.facts[0]).toContain("bourse : ");
  });

  it("un couteau mieux caché que le jet ne se trouve pas, même jet réussi", async () => {
    const out = await revealCluesFromCheck(supabase, { ...base, detail: { intent: { kind: "skill_check", action_id: "investigation", target_id: "entity:mabelle" }, check: { total: 12, dc: 10, verdict: "success" } } });
    expect(ecrites[0]!.facets).toEqual(["purse"]);
    expect(out.facts[0]).not.toContain("Couteau");
  });

  it("une action libre ou une attaque n'est pas un jet d'observation", async () => {
    expect((await revealCluesFromCheck(supabase, { ...base, detail: { intent: { kind: "free" }, check: null } })).revealed).toBe(0);
  });

  it("réservé au MJ du monde, seul à lire la fiche", async () => {
    admin = false;
    expect((await revealCluesFromCheck(supabase, { ...base, detail: perception(13) })).revealed).toBe(0);
  });

  it("V3.2-81 — une fouille qui atteint la difficulté d'un signe dissimulé le révèle, avec son texte", async () => {
    const fouille = (total: number) => ({ intent: { kind: "skill_check", action_id: "investigation", target_id: "entity:mabelle" }, check: { total, dc: 10, verdict: "success" as const } });
    await revealCluesFromCheck(supabase, { ...base, detail: fouille(14) });
    expect(ecrites[0]!.facets).not.toContain("mark:s2");
    ecrites.length = 0;
    const out = await revealCluesFromCheck(supabase, { ...base, detail: fouille(15) });
    expect(ecrites[0]!.facets).toContain("mark:s2");
    expect(out.facts[0]).toContain("signe distinctif : Un serpent tatoué sur l'avant-bras.");
  });
});

describe("revealCluesFromCheck — V3.2-86, en combat", () => {
  it("une Perception réussie sur le participant « Bandit » révèle les facettes de sa fiche", async () => {
    const out = await revealCluesFromCheck(supabase, { ...base, detail: perception(13, "participant:bandit") });
    expect(ecrites).toEqual([{ entityId: "mabelle", facets: ["ability:str", "item:pnj-1"], userId: "u", sourceEventId: "ev-7" }]);
    expect(out.revealed).toBe(2);
  });

  it("un participant sans fiche (une créature anonyme) ne révèle rien, sans erreur", async () => {
    expect(await revealCluesFromCheck(supabase, { ...base, detail: perception(13, "participant:loup") })).toEqual({ facts: [], revealed: 0 });
  });

  it("un participant d'un combat d'une autre partie ne révèle rien", async () => {
    expect(await revealCluesFromCheck(supabase, { ...base, detail: perception(13, "participant:ailleurs") })).toEqual({ facts: [], revealed: 0 });
    expect(ecrites).toHaveLength(0);
  });
});

describe("revealAcFromAttack — V3.2-62", () => {
  const attaque = (target: string | null, ac: number | null = 11) => ({ intent: { kind: "weapon_attack", action_id: "epee", target_id: target }, ac, verdict: "hit" });
  const params = { campaignId: "c", worldId: "w", actorEntityId: "pj", callerId: "u", eventId: "ev-9" };

  it("une attaque contre Mabelle retient sa CA, pour qui a lancé, liée au tour", async () => {
    expect(await revealAcFromAttack(supabase, { ...params, detail: attaque("entity:mabelle") })).toBe(true);
    expect(ecrites).toEqual([{ entityId: "mabelle", facets: ["ac"], userId: "u", sourceEventId: "ev-9" }]);
  });

  it("en combat, un participant se lit comme son entité ; une créature anonyme ne révèle rien", async () => {
    await revealAcFromAttack(supabase, { ...params, detail: attaque("participant:bandit") });
    await revealAcFromAttack(supabase, { ...params, detail: attaque("participant:loup") });
    expect(ecrites.map((e) => e.entityId)).toEqual(["mabelle"]);
  });

  it("sans CA connue, sans cible ou pour qui n'est pas MJ du monde : rien", async () => {
    await revealAcFromAttack(supabase, { ...params, detail: attaque("entity:mabelle", null) });
    await revealAcFromAttack(supabase, { ...params, detail: attaque(null) });
    admin = false;
    await revealAcFromAttack(supabase, { ...params, detail: attaque("entity:mabelle") });
    expect(ecrites).toHaveLength(0);
  });
});

describe("revealCluesFromCheck — V3.2-63, la Perspicacité lit la psyché", () => {
  const perspicacite = (total: number) => ({ intent: { kind: "skill_check", action_id: "insight", target_id: "entity:mabelle" }, check: { total, dc: 12, verdict: "success" as const } });

  it("à 5 de marge, l'aspiration cachée la plus forte est découverte, liée au tour, et dite à la narration", async () => {
    const out = await revealCluesFromCheck(supabase, { ...base, detail: perspicacite(17) });
    expect(ecrites[0]!.facets).toEqual(expect.arrayContaining(["pole:empathy_hardness", "aspiration:asp-1"]));
    expect(ecrites[0]!.sourceEventId).toBe("ev-7");
    expect(out.facts[0]).toContain("aspire en secret à : Venger son frère");
  });

  it("à peine réussi : son tempérament, pas encore l'aspiration", async () => {
    await revealCluesFromCheck(supabase, { ...base, detail: perspicacite(12) });
    expect(ecrites[0]!.facets).toContain("pole:empathy_hardness");
    expect(ecrites[0]!.facets).not.toContain("aspiration:asp-1");
  });
});

describe("revealCluesFromCheck — V3.2-147, reconnaître un sort vu", () => {
  const arcanes = (total: number, verdict: "success" | "fail" = "success") => ({ intent: { kind: "skill_check", action_id: "arcana", target_id: "entity:mabelle" }, check: { total, dc: 18, verdict } });

  it("un jet d'Arcanes réussi nomme le sort, lié au tour", async () => {
    sortVu = { key: "fireball", nom: "Boule de feu", niveau: 3, dd: 18 };
    const out = await revealCluesFromCheck(supabase, { ...base, detail: arcanes(19) });
    expect(ecrites).toEqual([{ entityId: "mabelle", facets: ["spell:fireball"], userId: "u", sourceEventId: "ev-7" }]);
    expect(out.facts).toEqual(["Le personnage reconnaît le sort que Mabelle a lancé : Boule de feu (niveau 3)."]);
  });

  it("raté : rien n'est écrit, et le nom ne sort pas", async () => {
    sortVu = { key: "fireball", nom: "Boule de feu", niveau: 3, dd: 18 };
    const out = await revealCluesFromCheck(supabase, { ...base, detail: arcanes(12, "fail") });
    expect(ecrites).toEqual([]);
    expect(JSON.stringify(out)).not.toMatch(/Boule|fireball|niveau/);
  });
});

describe("V4-96 — une fouille remarque un piège", () => {
  const fouille = (action: "investigation" | "perception", total: number, verdict: "success" | "fail" = "success") => ({
    intent: { kind: "skill_check", action_id: action, target_id: null },
    check: { total, dc: 15, verdict },
  });
  beforeEach(() => {
    presents = [{ entityId: "pj" }];
    lieu = "crypte";
  });

  it("Investigation 15 : la fosse cachée est remarquée, et comment la neutraliser, sans son DD", async () => {
    const out = await revealCluesFromCheck(supabase, { ...base, detail: fouille("investigation", 15), text: "j'examine le sol" });
    expect(ecrites).toEqual([{ entityId: "crypte", facets: ["trap:fosse--fosse"], userId: "u", sourceEventId: "ev-7" }]);
    expect(out.facts[0]).toContain("piège (fosse cachée) : le couvercle de la fosse");
    expect(out.facts[0]).toContain("caler une pointe de fer");
    expect(out.facts[0]).not.toMatch(/DD|15/);
  });

  it("14, ou un jet raté : « rien trouvé », comme dans une pièce sans piège", async () => {
    const court = await revealCluesFromCheck(supabase, { ...base, detail: fouille("investigation", 14) });
    const rate = await revealCluesFromCheck(supabase, { ...base, detail: fouille("investigation", 3, "fail") });
    expect(ecrites).toHaveLength(0);
    expect(court).toEqual(rate);
    expect(rate.facts[0]).toContain("Rien trouvé");
  });
});

describe("revealCluesFromCheck — V4-184, la Perspicacité perce un métamorphe déguisé", () => {
  const perspicacite = (total: number) => ({ intent: { kind: "skill_check", action_id: "insight", target_id: "entity:mabelle" }, check: { total, dc: 12, verdict: "success" as const } });
  const avant = { creature_type: statblock.creature_type, actions: statblock.actions };
  const deguiser = () => Object.assign(statblock, { creature_type: "Fiend", skills: { Deception: 9 }, actions: [...avant.actions, { name: "Shape-Shift", text: "The succubus shape-shifts into a Medium or Small Humanoid, or it returns to its true form." }] });
  const remettre = () => {
    Object.assign(statblock, avant);
    delete (statblock as { skills?: unknown }).skills;
  };

  it("à 19 (10 + Tromperie 9), sa vraie nature est percée et dite à la narration", async () => {
    deguiser();
    try {
      const out = await revealCluesFromCheck(supabase, { ...base, detail: perspicacite(19) });
      expect(ecrites[0]!.facets).toContain("nature");
      expect(out.facts[0]).toContain("nature : un fiélon sous une forme d'emprunt");
    } finally {
      remettre();
    }
  });

  it("à 18, elle reste cachée", async () => {
    deguiser();
    try {
      await revealCluesFromCheck(supabase, { ...base, detail: perspicacite(18) });
      expect(ecrites[0]?.facets ?? []).not.toContain("nature");
    } finally {
      remettre();
    }
  });
});
