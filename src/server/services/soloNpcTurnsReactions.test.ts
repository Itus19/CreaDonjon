import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";

/**
 * V4-150 — le personnage réagit aux dégâts et aux tests d'un PNJ pendant le tour des PNJ (Mots cinglants,
 * Esquive instinctive). V4-153 : et à la sauvegarde qu'une capacité du PNJ lui impose (Contre-charme). La base est simulée ; la fenêtre aussi : on vérifie que le tour s'arrête au bon endroit,
 * que la pause garde de quoi reprendre, et que la reprise applique les dégâts ou l'issue modifiés.
 */

vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));

type Ligne = { id: string; entity_id: string; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: null; pos_y: null };
let lignes: Ligne[] = [];
let zone: "engaged" | "near" = "engaged";
let but: "arreter" | "survivre" | "vaincre" = "arreter";
let effetsEnBase: { id: string; entity_id: null; combat_participant_id: string; source_key: string; payload: unknown }[] = [];
const effetsPoses: { bearer: unknown; payload: unknown }[] = [];
const effetsRetires: string[] = [];
let effetsAppliques: { action: string; who?: string; key?: string; amount?: number }[] = [];
let pauseEcrite: Record<string, unknown> | undefined;
let pauseEnBase: Record<string, unknown> | undefined;
let fenetreDegats: "window" | "continue" = "continue";
let fenetreTest: "window" | "continue" = "continue";
let fenetreSauvegarde: "window" | "continue" | "reaction" = "continue";
const appels: { degats?: number; total?: number; conditions?: readonly string[] }[] = [];

vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: lignes.filter((l) => !l.is_ally).map((l) => ({ entityId: l.entity_id, zone })),
    time: { day: 1, hour: 12, minute: 0 },
    ...(pauseEnBase ? { npcEnPause: pauseEnBase } : {}),
    combatMinds: { combatId: "c1", agresseurId: "pj", cibleId: "garde", esprits: Object.fromEntries(lignes.filter((l) => !l.is_ally).map((l) => [l.entity_id, { but, protege: null, mod: 0, etat: "combat", testes: ["half_hp", "outnumbered", "ally_down"] }])) },
  }),
  putSceneState: async (_s: unknown, p: { state: { npcEnPause?: Record<string, unknown> } }) => {
    pauseEcrite = p.state.npcEnPause;
  },
}));
vi.mock("@/src/server/services/soloRollWindow", () => ({
  fenetreSurAttaqueDePnj: async () => ({ kind: "continue", touche: true }),
  fenetreSurDegatsDePnj: async (_s: unknown, p: { degats: number }) => {
    appels.push({ degats: p.degats });
    return fenetreDegats === "window" ? { kind: "window", windowId: "w1" } : { kind: "continue", degats: p.degats, names: null };
  },
  fenetreSurTestDePnj: async (_s: unknown, p: { total: number; dc: number }) => {
    appels.push({ total: p.total });
    return fenetreTest === "window" ? { kind: "window", windowId: "w2" } : { kind: "continue", reussi: p.total >= p.dc, names: null };
  },
  fenetreSurSauvegardeDuPj: async (_s: unknown, p: { total: number; dc: number; conditions: readonly string[] }) => {
    appels.push({ total: p.total, conditions: p.conditions });
    if (fenetreSauvegarde === "window") return { kind: "window", windowId: "w3" };
    // Une réaction jouée d'office qui fait passer la sauvegarde.
    if (fenetreSauvegarde === "reaction") return { kind: "continue", reussi: true, names: "Contre-charme" };
    return { kind: "continue", reussi: p.total >= p.dc, names: null };
  },
}));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", status: "running", round: 1 }),
  listCombatParticipants: async () => lignes,
  updateCombat: async () => undefined,
  updateCombatParticipant: async () => ({}),
}));
const epee = { name: "Épée", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 5 (1d6 + 2) slashing damage." };
/** V4-153 : une capacité bornée qui effraie (sauvegarde de Sagesse DD 13). */
const regard = { name: "Regard terrifiant (1/Day)", text: "Wisdom Saving Throw: DC 13, one creature the guard can see within 30 feet. Failure: The target has the Frightened condition." };
let actionsDuGarde: { name: string; text: string }[] = [epee];
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => id !== "pj").map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 11 }, speed: "9 m",
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, traits: [], actions: actionsDuGarde, reactions: [], legendary_actions: [],
      },
    })),
  updateBlockWithVersionCheck: async () => true,
}));
vi.mock("@/src/server/services/scenePlan", () => ({ planDeLaPiece: async () => null }));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: (rows: Ligne[]) => [...rows].sort((a, b) => b.initiative - a.initiative),
  endCombat: async () => undefined,
  patchCombatParticipant: async () => undefined,
}));
vi.mock("@/src/server/services/targetedRoll", () => ({
  applyResolvedEffects: async (_s: unknown, p: { effects: typeof effetsAppliques }) => {
    effetsAppliques = p.effects;
    return { changes: [] };
  },
}));
/** La fiche du personnage : Force +0, maîtrise +2 (DD de lutte 10), sauvegardes à +0. */
vi.mock("@/src/server/services/characterActions", () => ({
  resolveCharacterActionContext: async () => ({
    sheet: {
      size: { value: "medium", sources: [] },
      proficiencyBonus: 2,
      modifiers: [],
      situationalModifiers: [],
      features: [],
      abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
      concentrationKept: [], savingThrows: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
    },
  }),
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async () => ({ id: "e1" }), nextEventSeq: async () => 1 }));
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => effetsEnBase,
  updateFeatureEffect: async () => undefined,
  insertFeatureEffect: async (_s: unknown, p: { bearer: unknown; payload: unknown }) => {
    effetsPoses.push(p);
  },
  deleteFeatureEffect: async (_s: unknown, id: string) => {
    effetsRetires.push(id);
  },
}));
vi.mock("@/src/server/services/runtimeState", () => ({ getEntityRuntimeState: async () => ({ concentration: null }), applyRuntimeStateChange: async () => undefined }));
vi.mock("@/src/server/services/effectExpiry", () => ({ expireFeatureEffects: async () => [] }));
vi.mock("@/src/server/services/repeatSaves", () => ({ rollRepeatSavesAtTurnEnd: async () => [] }));
vi.mock("@/src/server/services/concentrationDesPnj", () => ({ jetsDeConcentration: async () => [] }));
/** Un dé qui fait toujours 10. */
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

const pj = (conditions: string[] = []): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 20, hp_max: 20, ac: 13, conditions, pos_x: null, pos_y: null });
const garde = (conditions: string[] = []): Ligne => ({ id: "p-garde", entity_id: "garde", label: "le garde", is_ally: false, initiative: 10, display_order: 1, hp_current: 11, hp_max: 11, ac: 12, conditions, pos_x: null, pos_y: null });

/** L'effet qui tient l'empoignade de `cible` par `source`, tel que `poserEtatAvecSource` l'écrit. */
function prise(cible: string, source: string) {
  const effet: ActiveDurableEffect = {
    instanceId: `etat_pose:grappled:participant:${cible}`, effectId: "etat_pose:grappled", activationId: "etat_pose:grappled", label: "grappled",
    bearer: `participant:${cible}`, source: `participant:${source}`, conditions: ["grappled"], modifiers: [], concentration: false, endsOn: [],
    remainingRounds: null, untilTurnEnd: null, untilRest: false, tokenGrants: null, tokenUsesLeft: 0, startedRound: 1,
  };
  const row = effectToRow(effet, "etat_pose:grappled");
  return { id: `eff-${cible}`, entity_id: null, combat_participant_id: cible, source_key: row.source_key, payload: row.payload };
}

beforeEach(() => {
  zone = "engaged";
  but = "vaincre";
  effetsEnBase = [];
  effetsPoses.length = 0;
  effetsRetires.length = 0;
  effetsAppliques = [];
  pauseEcrite = undefined;
  pauseEnBase = undefined;
  fenetreDegats = "continue";
  fenetreTest = "continue";
  fenetreSauvegarde = "continue";
  actionsDuGarde = [epee];
  appels.length = 0;
});

describe("V4-150 — réagir aux dégâts d'un PNJ", () => {
  it("le coup porte : la fenêtre sur les dégâts s'ouvre, le tour s'arrête sans rien appliquer, la pause garde les dégâts", async () => {
    fenetreDegats = "window";
    lignes = [pj(), garde()];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(appels).toHaveLength(1);
    expect(faits.join(" ")).toContain("Ysolde peut réagir");
    expect(effetsAppliques.filter((e) => e.action === "deal_damage")).toEqual([]);
    expect(pauseEcrite).toMatchObject({ pnjParticipantId: "p-garde", surLesDegats: true, degats: appels[0]!.degats });
  });

  it("la reprise applique les dégâts réduits par la réaction", async () => {
    lignes = [pj(), garde()];
    pauseEnBase = { combatId: "c1", pnjParticipantId: "p-garde", naturel: 10, total: 14, degats: 12, critique: false, ca: 13, phrase: "le garde attaque Ysolde avec Épée : 14 (dé : 10) contre CA 13 — touché", types: "tranchant", surLesDegats: true };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-garde", touche: true, bonusCaPj: 0, degats: 5 } });
    expect(faits.join(" ")).toContain("Dégâts : 5 tranchant (12 avant la réaction)");
    expect(effetsAppliques).toContainEqual(expect.objectContaining({ action: "deal_damage", who: "participant:p-pj", amount: 5 }));
    // Pas de seconde fenêtre sur les mêmes dégâts.
    expect(appels).toEqual([]);
  });

  it("V4-248 : le coup qui bloque les soins les bloque aussi après la réaction", async () => {
    actionsDuGarde = [{ name: "Griffes", text: `${epee.text} The target can't regain Hit Points until the start of the guard's next turn.` }];
    fenetreDegats = "window";
    lignes = [pj(), garde()];
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(pauseEcrite).toMatchObject({ action: "Griffes" });
    expect(effetsAppliques.filter((e) => e.action === "apply_condition")).toEqual([]);
    pauseEnBase = pauseEcrite;
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-garde", touche: true, bonusCaPj: 0, degats: 5 } });
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "soins_bloques:p-garde" });
  });

  it("sans réaction possible, le coup s'applique d'un trait", async () => {
    lignes = [pj(), garde()];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.join(" ")).toContain("Dégâts : ");
    expect(effetsAppliques.some((e) => e.action === "deal_damage" && e.who === "participant:p-pj")).toBe(true);
    expect(pauseEcrite).toBeUndefined();
  });
});

describe("V4-150 — réagir au dégagement d'un PNJ empoigné par le personnage", () => {
  it("son test réussi ouvre la fenêtre ; la prise tient tant que le personnage n'a pas répondu", async () => {
    fenetreTest = "window";
    but = "survivre";
    lignes = [pj(), garde(["grappled"])];
    effetsEnBase = [prise("p-garde", "p-pj")];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(appels).toEqual([{ total: 11 }]);
    expect(faits.join(" ")).toContain("le garde tente de se dégager (Athlétisme : 11 contre DD 10)… Ysolde peut réagir.");
    expect(effetsRetires).toEqual([]);
    expect(pauseEcrite).toMatchObject({ pnjParticipantId: "p-garde", degagement: true });
  });

  it("la reprise : raté après la réaction, la prise tient ; réussi, il se dégage", async () => {
    but = "survivre";
    lignes = [pj(), garde(["grappled"])];
    effetsEnBase = [prise("p-garde", "p-pj")];
    const pause = { combatId: "c1", pnjParticipantId: "p-garde", naturel: 10, total: 11, degats: 0, critique: false, ca: 0, phrase: "le garde tente de se dégager (prise de Ysolde) : Athlétisme : 11 contre DD 10", types: "", degagement: true };
    pauseEnBase = pause;
    let faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-garde", touche: true, bonusCaPj: 0, reussi: false } });
    expect(faits.join(" ")).toContain("— raté après la réaction de Ysolde.");
    expect(effetsRetires).toEqual([]);
    pauseEnBase = pause;
    faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-garde", touche: true, bonusCaPj: 0, reussi: true } });
    expect(faits.join(" ")).toContain("— réussi : le garde se dégage.");
    expect(effetsRetires).toEqual(["eff-p-garde"]);
  });
});

describe("V4-153 — réagir à la sauvegarde qu'une capacité d'un PNJ impose", () => {
  it("la sauvegarde ratée ouvre la fenêtre avec l'état en jeu ; rien n'est posé, la pause garde de quoi refaire l'issue", async () => {
    fenetreSauvegarde = "window";
    actionsDuGarde = [epee, regard];
    lignes = [pj(), garde()];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(appels).toEqual([{ total: 10, conditions: ["frightened"] }]);
    expect(faits.join(" ")).toContain("Ysolde rate sa sauvegarde de Sagesse (10 contre DD 13)… Ysolde peut réagir.");
    expect(effetsAppliques.filter((e) => e.action === "apply_condition" && e.key === "frightened")).toEqual([]);
    expect(pauseEcrite).toMatchObject({ pnjParticipantId: "p-garde", sauvegardeDuPj: { ability: "wis", dc: 13, etat: "frightened", degatsLances: 0 } });
  });

  it("la reprise : réussie après le Contre-charme, aucun état ; ratée encore, l'état est posé", async () => {
    actionsDuGarde = [epee, regard];
    lignes = [pj(), garde()];
    const pause = {
      combatId: "c1", pnjParticipantId: "p-garde", naturel: 10, total: 10, degats: 0, critique: false, ca: 0, phrase: "Ysolde rate sa sauvegarde de Sagesse (10 contre DD 13)", types: "",
      sauvegardeDuPj: { nom: "Regard terrifiant", ability: "wis", dc: 13, degatsLances: 0, typeDegats: null, etat: "frightened", moitie: false },
    };
    pauseEnBase = pause;
    let faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-garde", touche: true, bonusCaPj: 0, reussi: true } });
    expect(faits.join(" ")).toContain("Ysolde réussit finalement sa sauvegarde de Sagesse contre Regard terrifiant.");
    expect(effetsAppliques.some((e) => e.action === "apply_condition" && e.key === "frightened")).toBe(false);
    pauseEnBase = pause;
    faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-garde", touche: true, bonusCaPj: 0, reussi: false } });
    expect(faits.join(" ")).toContain("même après sa réaction");
    expect(effetsAppliques).toContainEqual(expect.objectContaining({ action: "apply_condition", who: "participant:p-pj", key: "frightened" }));
  });

  it("une réaction jouée d'office fait passer la sauvegarde : le tour continue, sans état", async () => {
    fenetreSauvegarde = "reaction";
    actionsDuGarde = [epee, regard];
    lignes = [pj(), garde()];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.join(" ")).toContain("Ysolde réussit sa sauvegarde de Sagesse après Contre-charme.");
    expect(effetsAppliques.some((e) => e.action === "apply_condition" && e.key === "frightened")).toBe(false);
    expect(pauseEcrite).toBeUndefined();
  });
});

describe("V4-154 — réagir à la sauvegarde qu'impose la touche d'un PNJ", () => {
  const morsure = { name: "Morsure", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 4 (1d4 + 2) Piercing damage. Constitution Saving Throw: DC 12. Failure: The target has the Poisoned condition." };

  it("la touche, puis la sauvegarde ratée : la fenêtre s'ouvre avec l'état en jeu ; rien n'est appliqué, la pause garde l'issue d'une réussite", async () => {
    fenetreSauvegarde = "window";
    actionsDuGarde = [morsure];
    lignes = [pj(), garde()];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(appels).toEqual([{ total: 10, conditions: ["poisoned"] }]);
    expect(faits.join(" ")).toContain("Ysolde rate sa sauvegarde de Constitution (10 contre DD 12)… Ysolde peut réagir.");
    expect(effetsAppliques.filter((e) => e.who === "participant:p-pj")).toEqual([]);
    expect(pauseEcrite).toMatchObject({ pnjParticipantId: "p-garde", etats: ["poisoned"], sauvegardeDuCoup: { ability: "con", dc: 12, etats: [] } });
  });

  it("la reprise : réussie, les dégâts sans l'état ; ratée, l'état est posé", async () => {
    actionsDuGarde = [morsure];
    lignes = [pj(), garde()];
    const pause = {
      combatId: "c1", pnjParticipantId: "p-garde", naturel: 10, total: 14, degats: 4, critique: false, ca: 13, phrase: "le garde attaque Ysolde avec Morsure : 14 (dé : 10) contre CA 13 — touché", types: "perforant",
      etats: ["poisoned"], sauvegardeDuCoup: { ability: "con", dc: 12, total: 10, degats: 4, etats: [] },
    };
    pauseEnBase = pause;
    let faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-garde", touche: true, bonusCaPj: 0, reussi: true } });
    expect(faits.join(" ")).toContain("Ysolde réussit finalement sa sauvegarde de Constitution.");
    expect(effetsAppliques).toContainEqual(expect.objectContaining({ action: "deal_damage", who: "participant:p-pj", amount: 4 }));
    expect(effetsAppliques.some((e) => e.action === "apply_condition" && e.key === "poisoned")).toBe(false);
    pauseEnBase = pause;
    faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-garde", touche: true, bonusCaPj: 0, reussi: false } });
    expect(faits.join(" ")).toContain("même après sa réaction");
    expect(effetsAppliques).toContainEqual(expect.objectContaining({ action: "apply_condition", who: "participant:p-pj", key: "poisoned" }));
  });
});

describe("V4-154 — réagir à la sauvegarde qu'impose un sort de PNJ", () => {
  it("la reprise : réussie, aucun état ni effet ; ratée, l'état est posé et tenu par la concentration du lanceur", async () => {
    lignes = [pj(), garde()];
    const pause = {
      combatId: "c1", pnjParticipantId: "p-garde", naturel: 10, total: 10, degats: 0, critique: false, ca: 0, phrase: "Ysolde rate sa sauvegarde de Sagesse (10 contre DD 13)", types: "",
      sortDuPnj: { sortKey: "hold-person", nom: "Immobilisation de personne", etats: ["paralyzed"], concentration: true, repete: { ability: "wis", dc: 13 }, lanceurId: "p-garde", degatsSiReussi: 0 },
    };
    pauseEnBase = pause;
    let faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-garde", touche: true, bonusCaPj: 0, reussi: true } });
    expect(faits.join(" ")).toContain("Ysolde réussit finalement sa sauvegarde contre Immobilisation de personne.");
    expect(effetsAppliques.some((e) => e.action === "apply_condition" && e.key === "paralyzed")).toBe(false);
    expect(effetsPoses).toEqual([]);
    pauseEnBase = pause;
    faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-garde", touche: true, bonusCaPj: 0, reussi: false } });
    expect(faits.join(" ")).toContain("même après sa réaction");
    expect(effetsAppliques).toContainEqual(expect.objectContaining({ action: "apply_condition", who: "participant:p-pj", key: "paralyzed" }));
    expect(effetsPoses).toHaveLength(1);
    expect(effetsPoses[0].bearer).toEqual({ entityId: "pj" });
  });
  it("un Contresort raté : le sort part, son état est posé sur ceux qui ont raté et tenu par la concentration", async () => {
    lignes = [pj(), garde()];
    pauseEnBase = {
      combatId: "c1", pnjParticipantId: "p-garde", naturel: 0, total: 0, degats: 0, critique: false, ca: 0, phrase: "", types: "",
      reactionPj: {
        kind: "contresort", regle: "counterspell", label: "Contresort",
        sort: { nom: "Immobilisation de personne", cle: "hold-person", degats: {}, faits: ["le garde lance Immobilisation de personne sur Ysolde."], usage: true, concentration: "Immobilisation de personne", etats: { ratees: ["p-pj"], etats: ["paralyzed"], concentration: true, repete: { ability: "wis", dc: 13 } } },
      },
    };
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-garde", touche: true, bonusCaPj: 0, reaction: { reagi: true, annule: false, faits: ["Le Contresort échoue."] } } });
    expect(effetsAppliques).toContainEqual(expect.objectContaining({ action: "apply_condition", who: "participant:p-pj", key: "paralyzed" }));
    expect(effetsPoses).toHaveLength(1);
  });
  it("V4-195 — un Contresort raté contre un sort d'attaque : une réplique d'Image miroir le prend", async () => {
    const { effectToRow, instantiateDurableEffect } = await import("@/src/core/rules/durableEffects");
    const { zDurableEffect } = await import("@/src/core/schemas/rule-blocks/effectVocabulary");
    const MIROIR = zDurableEffect.parse({ id: "mirror-image", label: { fr: "Image miroir" }, conditions: [], modifiers: [], duration: { unit: "minute", amount: 1 }, concentration: false, ends_on: [], token: null, duplicates: 3 });
    const row = effectToRow(instantiateDurableEffect(MIROIR, { bearer: "pj", source: "pj", activationId: "mirror-image", currentTurn: null, round: 1 }), "mirror-image");
    effetsEnBase = [{ id: "fx1", entity_id: "pj", combat_participant_id: null, ...row } as never];
    lignes = [pj(), garde()];
    pauseEnBase = {
      combatId: "c1", pnjParticipantId: "p-garde", naturel: 0, total: 0, degats: 0, critique: false, ca: 0, phrase: "", types: "",
      reactionPj: {
        kind: "contresort", regle: "counterspell", label: "Contresort",
        sort: { nom: "Rayon ardent", cle: "scorching-ray", degats: { "p-pj": 7 }, faits: ["le garde lance Rayon ardent sur Ysolde."], usage: true, attaqueSurLePj: true },
      },
    };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-garde", touche: true, bonusCaPj: 0, reaction: { reagi: true, annule: false, faits: ["Le Contresort échoue."] } } });
    expect(faits.join(" ")).toContain("une réplique de Ysolde prend le coup");
    expect(effetsAppliques.some((e) => e.action === "deal_damage" && e.who === "participant:p-pj")).toBe(false);
  });
  it("V4-197 — Voleur de sorts réussi : le sort n'a aucun effet sur le personnage, mais l'usage part", async () => {
    lignes = [pj(), garde()];
    pauseEnBase = {
      combatId: "c1", pnjParticipantId: "p-garde", naturel: 0, total: 0, degats: 0, critique: false, ca: 0, phrase: "", types: "",
      reactionPj: {
        kind: "contresort", regle: "arnaqueur-voleur", label: "Voleur de sorts",
        sort: { nom: "Immobilisation de personne", cle: "hold-person", degats: {}, faits: ["le garde lance Immobilisation de personne sur Ysolde."], usage: true, concentration: "Immobilisation de personne", etats: { ratees: ["p-pj"], etats: ["paralyzed"], concentration: true, repete: { ability: "wis", dc: 13 } }, niveau: 2, carac: "wis" },
      },
    };
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj", reprise: { pnjParticipantId: "p-garde", touche: true, bonusCaPj: 0, reaction: { reagi: true, annule: true, seulSurSoi: true, faits: ["Le sort n'a aucun effet sur Ysolde."] } } });
    expect(faits.join(" ")).toContain("aucun effet sur Ysolde");
    expect(faits.join(" ")).not.toContain("lance Immobilisation de personne sur Ysolde");
    expect(effetsAppliques.some((e) => e.action === "apply_condition" && e.key === "paralyzed")).toBe(false);
    expect(effetsPoses).toEqual([]);
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
