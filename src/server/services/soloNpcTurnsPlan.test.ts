import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";

/**
 * V3.2-127 — Le tour des PNJ sur le plan de la pièce. La base est simulée :
 * on vérifie qu'un PNJ au corps à corps trop loin s'approche sans frapper,
 * qu'un tireur à découvert gagne un abri, que le mobilier abrite la cible
 * d'un PNJ, et que les places gagnées s'écrivent.
 */

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
// V4-70 : le début du tour du personnage a ses propres lectures, hors de ce que ces tests simulent.
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));

const glyph = { char: "=", ink: "#a0703c", ground: "#2b1d12" };
/** Une cour de 30 × 10 m ; un muret (abri demi) au milieu. */
const cour: SpacePlan = {
  width: 30,
  depth: 10,
  exits: [{ to: "dehors", side: "south", at: 14, width: 1.5 }],
  furniture: [{ id: "un-muret-1", landmark: "un muret", x: 14, y: 3, w: 1, d: 4, blocksSight: false, cover: "half", glyph }],
  unplaced: [],
};
let plan: SpacePlan | null = cour;

type Ligne = { id: string; entity_id: string; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: number | null; pos_y: number | null };
let lignes: Ligne[] = [];
let actions: Record<string, { name: string; text: string }[]> = {};
const positionsEcrites: { id: string; position: unknown }[] = [];
let roundsAvances = 0;

let enPause: Record<string, unknown> | undefined;
const scenesEcrites: Record<string, unknown>[] = [];
vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: lignes.filter((l) => !l.is_ally).map((l) => ({ entityId: l.entity_id, zone: "far" })),
    time: { day: 1, hour: 12, minute: 0 },
    ...(enPause ? { npcEnPause: enPause } : {}),
  }),
  putSceneState: async (_s: unknown, p: { state: Record<string, unknown> }) => {
    scenesEcrites.push(p.state);
  },
}));
/** V3.2-221 : la fenêtre de réaction du personnage touché (Bouclier) ; par défaut, aucune réaction possible. */
let reaction: { kind: "window"; windowId: string } | { kind: "continue"; touche: boolean } = { kind: "continue", touche: true };
vi.mock("@/src/server/services/soloRollWindow", () => ({
  fenetreSurAttaqueDePnj: async () => reaction,
  fenetreSurDegatsDePnj: async (_s: unknown, p: { degats: number }) => ({ kind: "continue", degats: p.degats, names: null }),
  fenetreSurTestDePnj: async (_s: unknown, p: { total: number; dc: number }) => ({ kind: "continue", reussi: p.total >= p.dc, names: null }),
  fenetreSurSauvegardeDuPj: async (_s: unknown, p: { total: number; dc: number }) => ({ kind: "continue", reussi: p.total >= p.dc, names: null }),
}));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", status: "running", round: 1 }),
  listCombatParticipants: async () => lignes,
  updateCombat: async () => {
    roundsAvances += 1;
  },
  updateCombatParticipant: async (_s: unknown, id: string, patch: { position?: { x: number; y: number }; initiative?: number; conditions?: unknown }) => {
    positionsEcrites.push({ id, position: patch.position });
    // V4-184 : une ligne entrée pendant le passage (arbre animé) revient avec son rang, ses marques et sa place.
    const nee = nees.find((x) => x.id === id);
    if (!nee) return {};
    return { ...nee, ...(patch.initiative !== undefined ? { initiative: patch.initiative } : {}), ...(patch.conditions ? { conditions: patch.conditions } : {}), ...(patch.position ? { pos_x: patch.position.x, pos_y: patch.position.y } : {}) };
  },
  insertCombatParticipant: async (_s: unknown, p: { entityId: string | null; label: string; isAlly: boolean; displayOrder: number; hpMax: number | null; ac: number | null }) => {
    const ligne: Ligne = { id: `nee-${nees.length + 1}`, entity_id: p.entityId ?? "", label: p.label, is_ally: p.isAlly, initiative: 0, display_order: p.displayOrder, hp_current: p.hpMax ?? 0, hp_max: p.hpMax ?? 0, ac: p.ac ?? 10, conditions: [], pos_x: null, pos_y: null };
    nees.push(ligne);
    return ligne;
  },
}));
/** V4-184 : les lignes que le passage fait entrer (arbres animés). */
const nees: Ligne[] = [];
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => actions[id]).map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: "medium", creature_type: "humanoïde", alignment: "neutre", ac: { value: 12 }, hp: { value: 11, hit_dice: "2d8" }, speed: "9 m",
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, traits: [], actions: actions[id], reactions: [], legendary_actions: [],
      },
    })),
}));
vi.mock("@/src/server/services/scenePlan", () => ({ planDeLaPiece: async () => (plan ? { plan, spaceKey: "cour" } : null) }));
/** V4-184 : les retouches du plan (la grille rongée par l'oxydeur). */
const retouches: unknown[] = [];
vi.mock("@/src/server/services/retouchesDuPlan", () => ({
  ajouterRetouchesAuPlan: async (_s: unknown, p: unknown) => {
    retouches.push(p);
    return { ok: true };
  },
}));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: (rows: Ligne[]) => [...rows].sort((a, b) => b.initiative - a.initiative),
  endCombat: async () => undefined,
  patchCombatParticipant: async (_s: unknown, p: { participantId: string; patch: { resourcesUsed?: unknown } }) => {
    usagesEcrits.push({ id: p.participantId, resourcesUsed: p.patch.resourcesUsed });
  },
}));
const usagesEcrits: { id: string; resourcesUsed: unknown }[] = [];
let effetsAppliques: unknown[] = [];
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async (_s: unknown, p: { effects: unknown[] }) => {
    effetsAppliques = p.effects;
    return { changes: [] };
  },
}));
/** V4-104 : la fiche du personnage, pour ses sauvegardes (toutes à +0). */
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({ sheet: { speed: { value: 30 }, concentrationKept: [], features: [], situationalModifiers: [], savingThrows: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])) } }),
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
// V4-184 : le personnage envoûté porte des états ; ses sauvegardes refaites ne sont pas jouées ici.
vi.mock("@/src/server/services/repeatSaves", () => ({ rollRepeatSavesAtTurnEnd: async () => [] }));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async () => undefined, nextEventSeq: async () => 1 }));
vi.mock("@/src/server/repos/activeEffects", () => ({ listFeatureEffectsForBearers: async () => [] }));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration: null }), applyRuntimeStateChange: async () => undefined }));
/** Un dé qui fait toujours 10 : une attaque à +4 fait 14. */
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

const pj = (x: number, y: number): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 20, hp_max: 20, ac: 13, conditions: [], pos_x: x, pos_y: y });
const pnj = (id: string, x: number, y: number): Ligne => ({ id: `p-${id}`, entity_id: id, label: id, is_ally: false, initiative: 10, display_order: 1, hp_current: 11, hp_max: 11, ac: 12, conditions: [], pos_x: x, pos_y: y });
const epee = { name: "Épée", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 5 (1d6 + 2) slashing damage." };
const arc = { name: "Arc court", text: "Ranged Attack Roll: +4, range 24 m. Hit: 5 (1d6 + 2) piercing damage." };

beforeEach(() => {
  plan = cour;
  positionsEcrites.length = 0;
  nees.length = 0;
  scenesEcrites.length = 0;
  roundsAvances = 0;
  enPause = undefined;
  reaction = { kind: "continue", touche: true };
  usagesEcrits.length = 0;
  effetsAppliques = [];
});

describe("le tour des PNJ sur le plan (V3.2-127)", () => {
  it("au corps à corps, trop loin : il s'approche de sa vitesse, sans frapper, et sa place s'écrit", async () => {
    lignes = [pj(1, 8), pnj("garde", 28, 8)];
    actions = { garde: [epee] };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits[0]).toMatch(/^garde s'approche/);
    expect(faits.join(" ")).not.toContain("attaque");
    expect(positionsEcrites).toHaveLength(1);
    expect(positionsEcrites[0]!.id).toBe("p-garde");
  });

  it("à portée de sa vitesse : il va au contact et frappe", async () => {
    lignes = [pj(10, 8), pnj("garde", 16, 8)];
    actions = { garde: [epee] };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits[0]).toMatch(/^garde s'approche \(.+ m\) et attaque Ysolde avec Épée : 14 \(dé : 10\) contre CA 13 — touché/);
  });

  it("V4-184 : un téléport en action bonus saute en ligne droite par-dessus une grille qu'on ne traverse pas à pied", async () => {
    plan = { ...cour, furniture: [{ id: "grille-1", landmark: "une grille", x: 14, y: 0, w: 0.5, d: 10, blocksSight: false, cover: "none" as never, glyph }] };
    lignes = [pj(17, 5), pnj("mage", 11, 5)];
    actions = { mage: [epee, { name: "Teleport", text: "The mage teleports up to 30 feet to an unoccupied space it can see.", play: { cost: "bonus", moves: { metres: 9, teleport: true } } } as never] };
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("mage utilise Teleport (action bonus) : il se téléporte");
    expect(faits).toContain("attaque Ysolde avec Épée");
  });

  it("un tireur à découvert gagne un abri, puis tire", async () => {
    lignes = [pj(2, 5), pnj("archer", 18, 9.5)];
    actions = { archer: [arc] };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits[0]).toMatch(/^archer se met à l'abri \(abri demi, .+ m\) et attaque Ysolde avec Arc court/);
  });

  it("la cible d'un PNJ derrière le muret a +2 à la CA", async () => {
    // Le personnage s'abrite derrière le muret ; l'archer, déjà à l'abri derrière lui aussi, tire par-dessus.
    lignes = [pj(13.5, 5), pnj("archer", 25, 5)];
    actions = { archer: [arc] };
    plan = { ...cour, furniture: [...cour.furniture, { ...cour.furniture[0]!, id: "un-muret-2", x: 22, y: 3 }] };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits[0]).toContain("contre CA 15 (abri : +2) — rat");
  });

  it("sans plan, le combat se joue par zones, comme avant", async () => {
    plan = null;
    lignes = [pj(1, 8), pnj("garde", 28, 8)];
    actions = { garde: [epee] };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    // Zone lue dans la scène : loin, sans arme à distance, il s'approche ; rien ne s'écrit sur le plan.
    expect(faits[0]).toBe("garde s'approche.");
    expect(positionsEcrites).toEqual([]);
  });
});

describe("une réaction pendant le tour des PNJ (V3.2-221)", () => {
  it("un coup qui touche le personnage arrête le tour : rien n'est infligé, le round ne finit pas, le coup attend dans la scène", async () => {
    lignes = [pj(10, 8), { ...pnj("gobelin", 11, 8), initiative: 15 }, pnj("loup", 9, 8)];
    actions = { gobelin: [epee], loup: [epee] };
    reaction = { kind: "window", windowId: "w1" };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.join(" ")).toContain("gobelin");
    expect(faits.join(" ")).toContain("peut réagir");
    expect(faits.join(" ")).not.toContain("loup");
    expect(roundsAvances).toBe(0);
    expect(scenesEcrites.at(-1)?.npcEnPause).toMatchObject({ pnjParticipantId: "p-gobelin", total: 14, ca: 13 });
  });

  it("à la reprise, Bouclier change le coup en raté, puis les suivants jouent avec +5 à la CA", async () => {
    lignes = [pj(10, 8), { ...pnj("gobelin", 11, 8), initiative: 15 }, pnj("loup", 9, 8)];
    actions = { gobelin: [epee], loup: [epee] };
    enPause = { combatId: "c1", pnjParticipantId: "p-gobelin", naturel: 10, total: 14, degats: 5, critique: false, ca: 13, phrase: "gobelin attaque Ysolde avec Épée : 14 (dé : 10) contre CA 13", types: "tranchants" };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-gobelin", touche: false, bonusCaPj: 5 } });
    expect(faits[0]).toBe("gobelin attaque Ysolde avec Épée : 14 (dé : 10) contre CA 13 — raté.");
    expect(faits.join(" ")).toMatch(/loup .*attaque Ysolde avec Épée : 14 \(dé : 10\) contre CA 18 — raté/);
    expect(roundsAvances).toBe(1);
    expect(scenesEcrites.at(-1)?.npcEnPause).toBeUndefined();
  });
});

/** V4-104 — la multiattaque, les états posés à la touche et les capacités bornées par leurs usages. */
describe("la multiattaque et les usages d'une créature en solo (V4-104)", () => {
  const ours = [
    { name: "Multiattack", text: "The bear makes one Bite attack and one Claw attack." },
    { name: "Bite", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 7 (1d8 + 3) Piercing damage." },
    { name: "Claw", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 5 (1d4 + 3) Slashing damage. The target has the Prone condition." },
  ];

  it("l'ours au contact joue sa Morsure puis sa Griffe, et la Griffe met le personnage À terre", async () => {
    lignes = [pj(10, 8), pnj("ours", 11, 8)];
    actions = { ours };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits[0]).toMatch(/^ours attaque Ysolde avec Bite : 15 \(dé : 10\) contre CA 13 — touché\. Dégâts : 13 perforants\.$/);
    expect(faits[1]).toMatch(/^ours attaque Ysolde avec Claw : 15 \(dé : 10\) contre CA 13 — touché\. Dégâts : 13 tranchants\. Ysolde est à terre\.$/);
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "prone" });
  });

  it("une réaction sur la Morsure met le tour en pause ; la Griffe attend, puis se joue à la reprise", async () => {
    lignes = [pj(10, 8), pnj("ours", 11, 8)];
    actions = { ours };
    reaction = { kind: "window", windowId: "w1" };
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    const pause = scenesEcrites.at(-1)?.npcEnPause as Record<string, unknown>;
    expect(pause).toMatchObject({ pnjParticipantId: "p-ours", suite: ["Claw"], abri: 0 });

    enPause = pause;
    reaction = { kind: "continue", touche: true };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-ours", touche: false, bonusCaPj: 5 } });
    expect(faits[0]).toMatch(/Bite .* — raté\.$/);
    expect(faits[1]).toMatch(/^ours attaque Ysolde avec Claw : 15 \(dé : 10\) contre CA 18 — raté\.$/);
  });

  it("l'araignée géante tisse d'abord sa Toile (recharge 5-6) : sauvegarde ratée, Entravé, l'usage se dépense", async () => {
    lignes = [pj(10, 8), pnj("araignee", 11, 8)];
    actions = {
      araignee: [
        { name: "Bite", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 7 (1d8 + 3) Piercing damage plus 7 (2d6) Poison damage." },
        { name: "Web (Recharge 5-6)", text: "Dexterity Saving Throw: DC 13, one creature the spider can see within 60 feet. Failure: The target has the Restrained condition until the web is destroyed." },
      ],
    };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits[0]).toBe("araignee utilise Web.");
    expect(faits[1]).toBe("Ysolde rate sa sauvegarde de Dextérité (10 contre DD 13) : entravé.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "restrained" });
    expect(usagesEcrits).toEqual([{ id: "p-araignee", resourcesUsed: { web: 1 } }]);
  });

  it("la Toile dépensée : l'araignée mord, et le d6 du début de tour est lancé", async () => {
    lignes = [pj(10, 8), { ...pnj("araignee", 11, 8), resources_used: { web: 1 } } as Ligne];
    actions = {
      araignee: [
        { name: "Bite", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 7 (1d8 + 3) Piercing damage plus 7 (2d6) Poison damage." },
        { name: "Web (Recharge 6)", text: "Dexterity Saving Throw: DC 13, one creature the spider can see within 60 feet. Failure: The target has the Restrained condition until the web is destroyed." },
      ],
    };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    // Le dé simulé fait toujours 10 : hors de la plage « 6 », la Toile reste dépensée.
    expect(faits[0]).toMatch(/^araignee attaque Ysolde avec Bite/);
    expect(usagesEcrits).toEqual([{ id: "p-araignee", resourcesUsed: { web: 1 } }]);
  });
});

describe("V4-65 — le PNJ qui quitte l'allonge du personnage en se déplaçant sur le plan", () => {
  it("un tireur au contact qui gagne un abri : le tour s'arrête, le personnage peut le frapper au passage", async () => {
    lignes = [pj(8, 5), pnj("archer", 9, 5)];
    actions = { archer: [arc] };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.at(-1)).toBe("archer quitte l'allonge de Ysolde sans se désengager : Ysolde peut le frapper au passage.");
    const pause = scenesEcrites.at(-1)?.npcEnPause as Record<string, unknown>;
    expect(pause).toMatchObject({ pnjParticipantId: "p-archer", opportunite: true, cibleId: "p-pj", suite: ["Arc court"] });
    expect(pause.vers).toBeDefined();
    // Rien ne bouge avant la réponse, et le round ne passe pas.
    expect(positionsEcrites).toEqual([]);
    expect(roundsAvances).toBe(0);
  });

  it("la reprise : il fait son pas, puis tire", async () => {
    lignes = [pj(2, 5), pnj("archer", 3, 5)];
    actions = { archer: [arc] };
    enPause = { combatId: "c1", pnjParticipantId: "p-archer", naturel: 0, total: 0, degats: 0, critique: false, ca: 0, phrase: " se met à l'abri (abri demi, 11 m) et", types: "", opportunite: true, vers: { x: 13.5, y: 5 }, cibleId: "p-pj", suite: ["Arc court"] };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-archer", touche: false, bonusCaPj: 0, opportunite: { frappe: false, faits: [] } } });
    expect(faits[0]).toMatch(/^archer se met à l'abri \(abri demi, 11 m\) et attaque Ysolde avec Arc court/);
    expect(positionsEcrites).toContainEqual({ id: "p-archer", position: { x: 13.5, y: 5 } });
    expect(scenesEcrites.at(-1)?.npcEnPause).toBeUndefined();
  });

  it("abattu par la frappe au passage : il ne bouge plus", async () => {
    lignes = [pj(2, 5), { ...pnj("archer", 3, 5), hp_current: 0 }];
    actions = { archer: [arc] };
    enPause = { combatId: "c1", pnjParticipantId: "p-archer", naturel: 0, total: 0, degats: 0, critique: false, ca: 0, phrase: " se met à l'abri (abri demi, 11 m) et", types: "", opportunite: true, vers: { x: 13.5, y: 5 }, cibleId: "p-pj", suite: ["Arc court"] };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-archer", touche: false, bonusCaPj: 0, opportunite: { frappe: true, faits: ["Ysolde frappe archer au passage : touché."] } } });
    expect(faits[0]).toBe("Ysolde frappe archer au passage : touché.");
    expect(faits.join(" ")).not.toContain("attaque Ysolde");
    expect(positionsEcrites.find((p) => p.id === "p-archer")).toBeUndefined();
  });

  it("restée sans réponse : il ne s'enfuit pas, il rejoue son tour", async () => {
    lignes = [pj(2, 5), pnj("archer", 20, 5)];
    actions = { archer: [arc] };
    enPause = { combatId: "c1", pnjParticipantId: "p-archer", naturel: 0, total: 0, degats: 0, critique: false, ca: 0, phrase: "", types: "", opportunite: true, vers: { x: 13.5, y: 5 }, cibleId: "p-pj", suite: ["Arc court"] };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits).not.toContain("archer s'enfuit.");
    expect(faits.join(" ")).toContain("attaque Ysolde avec Arc court");
  });
});

describe("V4-184 — la Marche des arbres de la dryade (action bonus)", () => {
  const arbre = (id: string, x: number) => ({ id, landmark: "un arbre", x, y: 8, w: 1, d: 1, blocksSight: true, cover: "three_quarters" as const, glyph });
  const dryade = [
    { name: "Vine Lash", text: "Melee Attack Roll: +6, reach 10 ft. Hit: 5 (1d4 + 3) Slashing damage." },
    { name: "Tree Stride", text: "If within 5 feet of a Large or bigger tree, the dryad teleports to an unoccupied space within 5 feet of a second Large or bigger tree that is within 60 feet of the previous tree.", play: { cost: "bonus" } },
  ] as unknown as { name: string; text: string }[];

  it("au pied d'un arbre, loin du personnage : elle ressort d'un autre arbre près de lui", async () => {
    plan = { ...cour, furniture: [arbre("un-arbre-1", 27), arbre("un-arbre-2", 11)] };
    lignes = [pj(5, 8.5), pnj("dryade", 28.5, 8.5)];
    actions = { dryade };
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("dryade entre dans un arbre et ressort d'un autre arbre (Tree Stride, action bonus).");
    const place = positionsEcrites.find((p) => p.id === "p-dryade")?.position as { x: number } | undefined;
    expect(place?.x).toBeLessThan(13);
  });
  it("sans arbre à son contact : elle marche", async () => {
    plan = { ...cour, furniture: [arbre("un-arbre-2", 11)] };
    lignes = [pj(5, 8.5), pnj("dryade", 28.5, 8.5)];
    actions = { dryade };
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("Tree Stride");
  });
});

describe("V4-184 — le Chant envoûtant de la harpie : l'envoûté marche vers elle", () => {
  const harpie = [
    { name: "Claw", text: "Melee Attack Roll: +3, reach 5 ft. Hit: 6 (2d4 + 1) Slashing damage." },
    {
      name: "Luring Song",
      text: "The harpy sings a magical melody, which lasts until the harpy's Concentration ends on it. Wisdom Saving Throw: DC 11, each Humanoid and Giant in a 300-foot Emanation originating from the harpy when the song starts. Failure: The target has the Charmed condition until the song ends and repeats the save at the end of each of its turns. While Charmed, the target has the Incapacitated condition and ignores the Luring Song of other harpies. If the target is more than 5 feet from the harpy, the target moves on its turn toward the harpy by the most direct route, trying to get within 5 feet of the harpy. It doesn't avoid Opportunity Attacks; however, before moving into damaging terrain (such as lava or a pit) and whenever it takes damage from a source other than the harpy, the target repeats the save. Success: The target is immune to this harpy's Luring Song for 24 hours.",
    },
  ] as unknown as { name: string; text: string }[];
  it("le personnage envoûté, loin d'elle : il marche de toute sa Vitesse vers la harpie", async () => {
    plan = { ...cour, furniture: [] };
    lignes = [{ ...pj(5, 8.5), conditions: ["charmed", "incapacitated", "attire_par:p-harpie"] }, { ...pnj("harpie", 28.5, 8.5), concentration: { label: "Luring Song" } } as Ligne];
    actions = { harpie };
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toMatch(/Luring Song \(envoûtement\) : harpie attire Ysolde de 8,8 m\./);
  });
});

describe("V4-184 — l'Animation des arbres du sylvanien", () => {
  const arbre = (id: string, x: number) => ({ id, landmark: "un arbre", x, y: 8, w: 1, d: 1, blocksSight: true, cover: "three_quarters" as const, glyph });
  const sylvanien = [
    { name: "Slam", text: "Melee Attack Roll: +10, reach 5 ft. Hit: 16 (3d6 + 6) Bludgeoning damage." },
    {
      name: "Animate Trees (1/Day)",
      text: "The treant magically animates up to two trees it can see within 60 feet of itself. Each tree uses the Treant stat block, except it has Intelligence and Charisma scores of 1, it can't speak, and it lacks this action. The tree takes its turn immediately after the treant on the same Initiative count, and it obeys the treant.",
      play: { cost: "action", usage: { kind: "per_day", times: 1 } },
    },
  ] as unknown as { name: string; text: string }[];
  it("deux arbres du plan s'animent et jouent juste après lui", async () => {
    plan = { ...cour, furniture: [arbre("un-arbre-1", 15), arbre("un-arbre-2", 20), arbre("un-arbre-3", 40)] };
    lignes = [pj(25, 8.5), pnj("sylvanien", 5, 8.5)];
    actions = { sylvanien };
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("sylvanien anime 2 arbres (Animate Trees) : arbre animé 1 et arbre animé 2 se mettent en marche et jouent juste après sylvanien.");
    expect(nees).toHaveLength(2);
    expect(faits).toMatch(/arbre animé 1 (s'approche|attaque)/);
    expect(usagesEcrits).toContainEqual({ id: "p-sylvanien", resourcesUsed: expect.objectContaining({ "animate-trees": 1 }) });
  });
});

describe("V4-184 — la Destruction de métal de l'oxydeur", () => {
  const grille = { id: "une-grille-1", landmark: "une grille", x: 8, y: 6, w: 1, d: 5, blocksSight: false, cover: "half" as const, glyph };
  const oxydeur = [
    { name: "Bite", text: "Melee Attack Roll: +3, reach 5 ft. Hit: 5 (1d8 + 1) Piercing damage." },
    { name: "Destroy Metal", text: "The rust monster touches a nonmagical metal object within 5 feet of itself that isn't being worn or carried. The touch destroys a 1-foot Cube of the object." },
  ];
  it("la grille entre lui et le personnage : il la ronge", async () => {
    retouches.length = 0;
    plan = { ...cour, furniture: [grille] };
    lignes = [pj(12, 8.5), pnj("oxydeur", 7, 8.5)];
    actions = { oxydeur };
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("oxydeur ronge une grille (Destroy Metal) : le métal tombe en rouille et ouvre un passage vers Ysolde.");
    expect(retouches).toContainEqual(expect.objectContaining({ spaceKey: "cour", edits: [{ kind: "break", id: "une-grille-1" }] }));
  });
  it("au contact du personnage : il mord", async () => {
    retouches.length = 0;
    plan = { ...cour, furniture: [grille] };
    lignes = [pj(7, 10), pnj("oxydeur", 7, 8.5)];
    actions = { oxydeur };
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("ronge");
    expect(retouches).toHaveLength(0);
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
