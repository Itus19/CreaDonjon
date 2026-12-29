import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { ConvoqueEnScene } from "@/src/core/rules/scene";

/**
 * V4-123 — une créature convoquée au tour des PNJ (sans plan, par zones). La
 * base est simulée. Elle joue juste après son maître : l'ordre reçu (attaquer
 * le garde), sinon l'action Esquiver ; à 0 PV, sa ligne quitte le combat.
 */

type Ligne = { id: string; entity_id: string | null; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: null; pos_y: null };
let lignes: Ligne[] = [];
const zone: "engaged" | "near" = "engaged";
const but = "vaincre";
const effetsEnBase: never[] = [];
const effetsPoses: { bearer: unknown; payload: unknown }[] = [];
const effetsRetires: string[] = [];
let effetsAppliques: { action: string; who?: string; key?: string }[] = [];
let convoques: ConvoqueEnScene[] = [];
let sceneEcrite: { convoques?: ConvoqueEnScene[]; compagnons?: Record<string, { pv: number | null; mortA?: number }> } | null = null;
let compagnons: Record<string, { entityId: string; cle: string; pv: number | null }> | undefined;
const supprimees: string[] = [];

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));

vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: lignes.filter((l) => !l.is_ally && l.entity_id).map((l) => ({ entityId: l.entity_id, zone })),
    time: { day: 1, hour: 12, minute: 0 },
    combatMinds: { combatId: "c1", agresseurId: "pj", cibleId: "garde", esprits: Object.fromEntries(lignes.filter((l) => !l.is_ally && l.entity_id).map((l) => [l.entity_id, { but, protege: null, mod: 0, etat: "combat", testes: ["half_hp", "outnumbered", "ally_down"] }])) },
    convoques,
    compagnons,
  }),
  putSceneState: async (_s: unknown, p: { state: NonNullable<typeof sceneEcrite> }) => {
    sceneEcrite = p.state;
  },
}));
vi.mock("@/src/server/services/soloRollWindow", () => ({
  fenetreSurAttaqueDePnj: async () => ({ kind: "continue", touche: true }),
  fenetreSurDegatsDePnj: async (_s: unknown, p: { degats: number }) => ({ kind: "continue", degats: p.degats, names: null }),
  fenetreSurTestDePnj: async (_s: unknown, p: { total: number; dc: number }) => ({ kind: "continue", reussi: p.total >= p.dc, names: null }),
  fenetreSurSauvegardeDuPj: async (_s: unknown, p: { total: number; dc: number }) => ({ kind: "continue", reussi: p.total >= p.dc, names: null }),
}));
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: "c1", status: "running", round: 1 }),
  listCombatParticipants: async () => lignes,
  updateCombat: async () => undefined,
  updateCombatParticipant: async () => ({}),
  deleteCombatParticipant: async (_s: unknown, id: string) => {
    supprimees.push(id);
  },
}));
const epee = { name: "Épée", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 5 (1d6 + 2) slashing damage." };
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => id !== "pj" && id !== null).map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 11 }, speed: "9 m",
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, traits: [], actions: [epee], reactions: [], legendary_actions: [],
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
      proficiencyBonus: 2,
      abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
      concentrationKept: [], features: [], savingThrows: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
    },
  }),
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async () => ({ id: "e1" }), nextEventSeq: async () => 1 }));
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => effetsEnBase,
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

const pj: Ligne = { id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 20, hp_max: 20, ac: 13, conditions: [], pos_x: null, pos_y: null };
const esprit = (hp = 60): Ligne => ({ id: "p-esprit", entity_id: null, label: "Esprit draconique", is_ally: true, initiative: 20, display_order: 0.5, hp_current: hp, hp_max: 60, ac: 20, conditions: [], pos_x: null, pos_y: null });
const garde: Ligne = { id: "p-garde", entity_id: "garde", label: "le garde", is_ally: false, initiative: 10, display_order: 1, hp_current: 100, hp_max: 100, ac: 12, conditions: [], pos_x: null, pos_y: null };
const saignee = { name: "Saignée", melee: true, ranged: false, attackBonus: 8, damage: [{ count: 1, faces: 6, bonus: 10, type: "piercing" }] };
const convoque = (ordre?: { cibleId: string | null }): ConvoqueEnScene => ({ combatId: "c1", participantId: "p-esprit", maitreId: "pj", noms: ["Esprit draconique", "dragon"], attaques: [saignee], parTour: 3, ...(ordre ? { ordre } : {}) });

beforeEach(() => {
  effetsPoses.length = 0;
  effetsRetires.length = 0;
  supprimees.length = 0;
  effetsAppliques = [];
  sceneEcrite = null;
  compagnons = undefined;
});

describe("V4-123 — la créature convoquée au tour des PNJ", () => {
  it("avec l'ordre d'attaquer le garde, elle fait ses trois Saignées à +8, juste après son maître", async () => {
    lignes = [pj, esprit(), garde];
    convoques = [convoque({ cibleId: "p-garde" })];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    const saignees = faits.filter((f) => f.startsWith("Esprit draconique attaque le garde avec Saignée : 18 (dé : 10) contre CA 12 — touché."));
    expect(saignees).toHaveLength(3);
    expect(faits.findIndex((f) => f.startsWith("Esprit draconique"))).toBeLessThan(faits.findIndex((f) => f.startsWith("le garde")));
    expect(effetsAppliques.filter((e) => e.action === "deal_damage" && e.who === "participant:p-garde")).toHaveLength(3);
  });

  it("sans ordre, elle prend l'action Esquiver", async () => {
    lignes = [pj, esprit(), garde];
    convoques = [convoque()];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits).toContain("Esprit draconique, sans ordre, prend l'action Esquiver.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-esprit", key: "dodging" });
  });

  it("à 0 PV, elle disparaît : sa ligne est supprimée, la scène l'oublie", async () => {
    lignes = [pj, esprit(0), garde];
    convoques = [convoque({ cibleId: "p-garde" })];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits).toContain("Esprit draconique tombe à 0 point de vie et disparaît.");
    expect(supprimees).toEqual(["p-esprit"]);
    expect(sceneEcrite?.convoques).toBeUndefined();
  });
});

describe("V4-197 — le compagnon primitif au tour des PNJ", () => {
  const bete = (hp = 30): Ligne => ({ ...esprit(hp), id: "p-bete", entity_id: "bete", label: "Bête des roches", hp_max: 30 });
  const frappe = { name: "Frappe", melee: true, ranged: false, attackBonus: 5, damage: [{ count: 1, faces: 8, bonus: 4, type: "piercing" }] };
  const appel = (ordre?: ConvoqueEnScene["ordre"], parTour = 1): ConvoqueEnScene => ({ combatId: "c1", participantId: "p-bete", maitreId: "pj", noms: ["Bête des roches"], attaques: [frappe], parTour, compagnon: true, ...(ordre ? { ordre } : {}) });

  it("sur ordre, elle frappe (deux fois avec la Fureur bestiale, en force si l'ordre le dit), puis l'ordre tombe", async () => {
    lignes = [pj, bete(), garde];
    compagnons = { pj: { entityId: "bete", cle: "bete-des-roches", pv: null } };
    convoques = [appel({ cibleId: "p-garde", force: true }, 2)];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.filter((f) => f.startsWith("Bête des roches attaque le garde avec Frappe"))).toHaveLength(2);
    expect(effetsAppliques.filter((e) => e.action === "deal_damage" && e.who === "participant:p-garde")).toHaveLength(2);
    expect(sceneEcrite?.convoques?.[0]?.ordre).toBeUndefined();
  });

  it("sans ordre, elle esquive ; son maître Neutralisé, elle attaque d'elle-même", async () => {
    lignes = [pj, bete(), garde];
    compagnons = { pj: { entityId: "bete", cle: "bete-des-roches", pv: null } };
    convoques = [appel()];
    expect(await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).toContain("Bête des roches, sans ordre, prend l'action Esquiver.");
    lignes = [{ ...pj, conditions: ["stunned"] }, bete(), garde];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.some((f) => f.startsWith("Bête des roches attaque le garde avec Frappe"))).toBe(true);
  });

  it("sur l'ordre de charger, sa frappe prend les dés de l'élan et renverse sa cible", async () => {
    lignes = [pj, bete(), garde];
    compagnons = { pj: { entityId: "bete", cle: "bete-des-roches", pv: null } };
    convoques = [{ ...appel({ cibleId: "p-garde", charge: true }), charge: { minM: 6, des: { count: 1, faces: 6 }, renverseJusqua: "large" } }];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    // Le dé du serveur vaut toujours 10 : elle touche, avec deux dés (1d8 + 1d6 de l'élan) et le bonus : 10 + 10 + 4.
    expect(faits).toContain("Bête des roches charge le garde, qui tombe À terre.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-garde", key: "prone" });
    expect(effetsAppliques).toContainEqual(expect.objectContaining({ action: "deal_damage", who: "participant:p-garde", amount: 24 }));
  });

  it("blessée, elle garde ses PV ; à 0 PV, elle meurt sans quitter le combat et peut être ramenée", async () => {
    lignes = [pj, bete(12), garde];
    compagnons = { pj: { entityId: "bete", cle: "bete-des-roches", pv: null } };
    convoques = [appel()];
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(sceneEcrite?.compagnons?.pj?.pv).toBe(12);
    lignes = [pj, bete(0), garde];
    const faits = await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(faits.some((f) => f.startsWith("Bête des roches tombe à 0 point de vie : la bête meurt."))).toBe(true);
    expect(supprimees).toEqual([]);
    expect(sceneEcrite?.compagnons?.pj?.mortA).toBe(12 * 60 + 24 * 60);
    expect(sceneEcrite?.convoques).toBeUndefined();
  });
});

describe("V4-184 — l'action bonus de la monture d'outre-monde", () => {
  const monture = (): Ligne => ({ ...esprit(), id: "p-monture", label: "Monture d'outre-monde (fiélon)" });
  const regard = { kind: "regard" as const, nom: "Regard fiélon", cle: "monture:regard-fielon", ability: "wis" as const, dc: 13, portee: 18, etat: "frightened" as const };
  const contact = { kind: "soin" as const, nom: "Contact guérisseur", cle: "monture:contact-guerisseur", count: 2, faces: 8, bonus: 2, portee: 1.5 };
  const appel = (bonus: ConvoqueEnScene["bonus"]): ConvoqueEnScene => ({ combatId: "c1", participantId: "p-monture", maitreId: "pj", noms: ["monture"], attaques: [saignee], parTour: 1, ordre: { cibleId: "p-garde" }, bonus });
  it("fiélonne : le Regard sur sa cible, Effrayé jusqu'à la fin du prochain tour du maître", async () => {
    lignes = [pj, monture(), garde];
    convoques = [appel([regard])];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("Monture d'outre-monde (fiélon) darde son Regard fiélon sur le garde (action bonus ; sauvegarde de Sagesse : 10 (dé : 10) contre DD 13) : le garde prend peur (Effrayé)");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-garde", key: "frightened" });
    expect(effetsPoses[0]).toMatchObject({ bearer: { participantId: "p-garde" }, duration: { untilTurnEnd: { actor: "pj", left: 2 } } });
    expect(faits).toContain("attaque le garde avec Saignée");
  });
  it("céleste : le Contact guérisseur sur son maître tombé à la moitié de ses PV", async () => {
    lignes = [{ ...pj, hp_current: 8 }, monture(), garde];
    convoques = [appel([contact])];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("pose son Contact guérisseur sur Ysolde (action bonus) : 22 points de vie rendus.");
    expect(effetsAppliques).toContainEqual({ action: "heal", who: "participant:p-pj", amount: 22 });
  });
  it("son maître encore en forme : pas de soin", async () => {
    lignes = [pj, monture(), garde];
    convoques = [appel([contact])];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("Contact guérisseur");
  });
});

describe("V4-197 (Convocation de fée) — la Foulée féerique de l'esprit, sans plan", () => {
  const fee = (): Ligne => ({ ...esprit(), id: "p-fee", label: "Esprit féerique (rieuse)" });
  const foulee = (humeur: "furibonde" | "rieuse" | "espiegle") => ({ kind: "foulee" as const, nom: "Foulée féerique", cle: "foulee-feerique", portee: 9, humeur, dc: 13 });
  const appel = (humeur: "furibonde" | "rieuse" | "espiegle"): ConvoqueEnScene => ({ combatId: "c1", participantId: "p-fee", maitreId: "pj", noms: ["esprit"], attaques: [saignee], parTour: 1, ordre: { cibleId: "p-garde" }, bonus: [foulee(humeur)] });
  it("furibonde : l'avantage à sa prochaine attaque du tour", async () => {
    lignes = [pj, fee(), garde];
    convoques = [appel("furibonde")];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("use de sa Foulée féerique (action bonus) : elle se téléporte près du garde.");
    expect(faits).toContain("furibonde : avantage");
  });
  it("rieuse : le garde rate sa sauvegarde de Sagesse et est Charmé par le maître, 1 minute ou jusqu'aux dégâts", async () => {
    lignes = [pj, fee(), garde];
    convoques = [appel("rieuse")];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("Rieuse, elle charme le garde d'un éclat de rire (sauvegarde de Sagesse : 10 (dé : 10) contre DD 13) : Charmé par Ysolde et par elle");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-garde", key: "charmed" });
    expect(effetsPoses[0]).toMatchObject({ bearer: { participantId: "p-garde" }, duration: { remainingRounds: 10 } });
  });
  it("espiègle, sans plan : le cube de ténèbres reste au récit", async () => {
    lignes = [pj, fee(), garde];
    convoques = [appel("espiegle")];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("Espiègle, elle emplit de ténèbres magiques un cube de 3 m tout près d'elle");
    expect(effetsPoses).toEqual([]);
  });
});

describe("V4-248 — les Griffes du slaad bloquent les soins", () => {
  const marque = "soins_bloques:p-esprit";
  const griffes = { ...saignee, name: "Griffes", soinsBloques: true as const };
  const appel = (ordre: boolean): ConvoqueEnScene => ({ ...convoque(ordre ? { cibleId: "p-garde" } : undefined), attaques: [griffes], parTour: 2 });
  const surLeGarde = () => effetsAppliques.filter((e) => e.who === "participant:p-garde" && e.key === marque).map((e) => e.action);
  const jouer = () => jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });

  it("deux touches ne posent qu'une marque", async () => {
    lignes = [pj, esprit(), garde];
    convoques = [appel(true)];
    const faits = await jouer();
    expect(surLeGarde()).toEqual(["apply_condition"]);
    expect(faits).toContain("le garde ne peut plus regagner de points de vie avant le début du prochain tour d'Esprit draconique.");
  });
  it("au round suivant, la marque tombe au début de son tour ; une nouvelle touche la repose", async () => {
    lignes = [pj, esprit(), { ...garde, conditions: [marque] }];
    convoques = [appel(true)];
    await jouer();
    expect(surLeGarde()).toEqual(["remove_condition", "apply_condition"]);
  });
  it("sans nouvelle touche, elle tombe seulement", async () => {
    lignes = [pj, esprit(), { ...garde, conditions: [marque] }];
    convoques = [appel(false)];
    await jouer();
    expect(surLeGarde()).toEqual(["remove_condition"]);
  });
  it("sa source n'est plus en jeu : la marque tombe quand même", async () => {
    lignes = [pj, { ...garde, conditions: [marque] }];
    convoques = [];
    await jouer();
    expect(surLeGarde()).toEqual(["remove_condition"]);
  });
  it("un allié ne gaspille pas son soin sur qui ne peut pas en recevoir", async () => {
    const monture: Ligne = { ...esprit(), id: "p-monture", label: "Monture d'outre-monde (céleste)" };
    const slaad: Ligne = { ...garde, id: "p-slaad", entity_id: "slaad", label: "le slaad", initiative: 5 };
    lignes = [{ ...pj, hp_current: 8, conditions: ["soins_bloques:p-slaad"] }, monture, slaad];
    convoques = [{ combatId: "c1", participantId: "p-monture", maitreId: "pj", noms: ["monture"], attaques: [saignee], parTour: 1, ordre: { cibleId: "p-slaad" }, bonus: [{ kind: "soin", nom: "Contact guérisseur", cle: "monture:contact-guerisseur", count: 2, faces: 8, bonus: 2, portee: 1.5 }] }];
    await jouer();
    expect(effetsAppliques.some((e) => e.action === "heal")).toBe(false);
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
