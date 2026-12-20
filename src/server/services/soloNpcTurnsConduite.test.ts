import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { zEffectsBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { effectToRow, instantiateDurableEffect } from "@/src/core/rules/durableEffects";

/**
 * V4-114 (C18) — la conduite imposée au tour des PNJ : l'ordre d'Injonction
 * passe avant le but de combat et le moral, la Confusion se tire au d10 par
 * le serveur. La base est simulée ; le dé suit la file `des` (10 ensuite).
 */

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));

type Ligne = { id: string; entity_id: string; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: null; pos_y: null; stealth_total?: number | null };
let lignes: Ligne[] = [];
let zone: "engaged" | "near" = "engaged";
let but: "arreter" | "survivre" | "vaincre" = "vaincre";
let traits: { name: string; text: string }[] = [];
const epee = { name: "Épée longue", text: "Melee Attack Roll: +4, reach 1.5 m. Hit: 6 (1d8 + 2) slashing damage." };
/** V4-198 : ses actions (un sort d'illusion en plus, pour couvrir sa fuite). */
let actionsDuGarde: { name: string; text: string }[] = [epee];
let effetsEnBase: Record<string, unknown>[] = [];
const effetsPoses: { bearer: unknown; payload: unknown }[] = [];
const effetsRetires: string[] = [];
let effetsAppliques: { action: string; who?: string; key?: string }[] = [];
/** V4-180 : ce qui est au sol dans la scène, et la dernière scène écrite. */
let auSol: { entityId: string; itemId: string; label: string; locationId: string; room: string | null }[] | undefined;
/** V4-198 : les usages par jour des PNJ que garde la scène. */
let usagesPnj: Record<string, { retour: number; cles: Record<string, number> }> | undefined;
let sceneEcrite: { auSol?: unknown[]; illusions?: { lanceurId: string; sortCle: string; dd: number; locationId: string }[]; usagesPnj?: Record<string, { retour: number; cles: Record<string, number> }> } | null = null;

vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: lignes.filter((l) => !l.is_ally).map((l) => ({ entityId: l.entity_id, zone })),
    time: { day: 1, hour: 12, minute: 0 },
    combatMinds: { combatId: "c1", agresseurId: "pj", cibleId: "garde", esprits: Object.fromEntries(lignes.filter((l) => !l.is_ally).map((l) => [l.entity_id, { but, protege: null, mod: 0, etat: "combat", testes: ["half_hp", "outnumbered", "ally_down"] }])) },
    ...(auSol ? { auSol } : {}),
    ...(usagesPnj ? { usagesPnj } : {}),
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
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[]) =>
    ids.filter((id) => id !== "pj").map((id) => ({
      entity_id: id,
      data: {
        __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 12 }, hp: { value: 11 }, speed: "9 m",
        abilities: { str: 12, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, traits, actions: actionsDuGarde, reactions: [], legendary_actions: [],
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
      features: [],
      passives: { perception: { value: 10 } },
      abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
      savingThrows: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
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
vi.mock("@/src/server/services/bottesDesPnj", () => ({
  armesAvecBottes: async () => [
    { noms: ["Longsword", "Épée longue"], botte: "sap" },
    { noms: ["Greatsword", "Épée à deux mains"], botte: "graze" },
    { noms: ["Warhammer", "Marteau de guerre"], botte: "push" },
    { noms: ["Maul", "Maillet d'armes"], botte: "topple" },
    { noms: ["Longbow", "Arc long"], botte: "slow" },
  ],
}));
// V4-198 : un PNJ aux sorts bornés lit la mécanique de ses sorts et ce que le personnage en a reconnu ; ici, rien.
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: async () => new Map() }));
vi.mock("@/src/server/services/npcSpellCasting", async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), chargerSortsDesPnj: async () => new Map() }));
vi.mock("@/src/server/services/tableSettings", async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), readTableSettings: async () => ({}) }));
let des: number[] = [];
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: (max: number) => Math.min(max - 1, (des.shift() ?? 10) - 1) } }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

const pj = (): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 20, hp_max: 20, ac: 13, conditions: [], pos_x: null, pos_y: null });
const garde = (): Ligne => ({ id: "p-garde", entity_id: "garde", label: "le garde", is_ally: false, initiative: 10, display_order: 1, hp_current: 11, hp_max: 11, ac: 12, conditions: [], pos_x: null, pos_y: null });
const jouer = () => jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });

const SORTS = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/spell-effects-2024.json"), "utf-8")) as Record<string, { payload?: unknown }>;
/** L'effet que le sort `cle` a posé sur le garde (ligne `active_effects` simulée), lancé par Ysolde. */
function poseSurLeGarde(cle: string, effet: string, label: string) {
  const def = zEffectsBlockData.parse(SORTS[cle]!.payload).durable_effects.find((d) => d.id === effet)!;
  const e = instantiateDurableEffect(def, { bearer: "participant:p-garde", source: "pj", activationId: `cast:${cle}`, round: 1, currentTurn: "p-pj", repeatSaveDc: 13 });
  const row = effectToRow({ ...e, label }, cle);
  return { id: `eff-${cle}`, entity_id: null, combat_participant_id: "p-garde", ...row };
}

beforeEach(() => {
  zone = "engaged";
  but = "vaincre";
  traits = [];
  des = [];
  effetsEnBase = [];
  effetsPoses.length = 0;
  effetsRetires.length = 0;
  effetsAppliques = [];
  auSol = undefined;
  sceneEcrite = null;
  actionsDuGarde = [epee];
  usagesPnj = undefined;
});

describe("V4-114 — Injonction au tour du garde", () => {
  it("« Fuis » : il s'enfuit, quel que soit son but de combat, et l'ordre suivi s'efface", async () => {
    zone = "near";
    lignes = [pj(), garde()];
    effetsEnBase = [poseSurLeGarde("command", "command-flee", "Injonction")];
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("le garde obéit à l'ordre « Fuis » d'Ysolde et s'enfuit.");
    expect(faits).not.toContain("Épée longue");
    expect(faits).not.toContain("moral");
    expect(effetsRetires).toContain("eff-command");
  });

  it("V4-198 : il sait Illusion mineure : il couvre sa fuite d'un bruit de pas, que le personnage croit", async () => {
    zone = "near";
    lignes = [pj(), garde()];
    actionsDuGarde = [epee, { name: "Spellcasting", text: "The guard casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 12): At Will: Minor Illusion" }];
    effetsEnBase = [poseSurLeGarde("command", "command-flee", "Injonction")];
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("le garde lance Illusion mineure pour couvrir sa fuite : des pas qui s'éloignent dans la direction opposée.");
    expect(faits).toContain("s'enfuit");
    expect(sceneEcrite?.illusions).toEqual([expect.objectContaining({ lanceurId: "garde", sortCle: "minor-illusion", dd: 12, locationId: "cour" })]);
  });

  it("V4-198 : il sait Image silencieuse et ne peut frapper personne : il s'entoure d'une pile de caisses et s'y cache", async () => {
    zone = "near";
    lignes = [pj(), garde()];
    actionsDuGarde = [{ name: "Spellcasting", text: "The guard casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 12): At Will: Silent Image" }];
    des = [20];
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("le garde lance un sort : une pile de caisses apparaît, et il disparaît derrière");
    expect(effetsAppliques).toContainEqual(expect.objectContaining({ action: "apply_condition", who: "participant:p-garde", key: "hidden" }));
    expect(sceneEcrite?.illusions).toEqual([expect.objectContaining({ lanceurId: "garde", sortCle: "silent-image", dd: 12 })]);
  });

  it("V4-198 : son Image silencieuse 1/jour, lancée plus tôt, ne revient qu'après son repos long", async () => {
    zone = "near";
    lignes = [pj(), garde()];
    actionsDuGarde = [{ name: "Spellcasting", text: "The guard casts one of the following spells, using Intelligence as the spellcasting ability (spell save DC 12): 1/Day Each: Silent Image" }];
    des = [20];
    expect((await jouer()).join(" ")).toContain("une pile de caisses");
    const ecrits = sceneEcrite?.usagesPnj?.garde;
    expect(ecrits).toMatchObject({ cles: { "spell:silent-image": 1 } });
    usagesPnj = { garde: ecrits! };
    const faits = (await jouer()).join(" ");
    expect(faits).not.toContain("une pile de caisses");
    // Sans routine connue, il dort la nuit : ses sorts lui reviennent à l'aube.
    expect(ecrits!.retour % (24 * 60)).toBe(6 * 60);
    // Son retour passé : il a dormi depuis, l'image revient.
    usagesPnj = { garde: { retour: ecrits!.retour - 2 * 24 * 60, cles: { "spell:silent-image": 1 } } };
    des = [20];
    expect((await jouer()).join(" ")).toContain("une pile de caisses");
  });

  it("« À terre » : il se jette à terre ; son tour s'arrête là", async () => {
    lignes = [pj(), garde()];
    effetsEnBase = [poseSurLeGarde("command", "command-grovel", "Injonction")];
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("le garde obéit à l'ordre « À terre » d'Ysolde et se jette à terre ; son tour s'arrête là.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-garde", key: "prone" });
    expect(faits).not.toContain("Épée longue");
  });

  it("« Lâche » : ses armes tombent à ses pieds et la scène le retient ; son tour s'arrête là (V4-180)", async () => {
    lignes = [pj(), garde()];
    effetsEnBase = [poseSurLeGarde("command", "command-drop", "Injonction")];
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("Les armes du garde tombent à ses pieds.");
    expect(faits).not.toContain("Épée longue");
    expect(sceneEcrite?.auSol).toEqual([{ entityId: "garde", itemId: "armes-du-pnj", label: "ses armes", locationId: "cour", room: null }]);
  });

  it("au tour suivant, il ramasse ses armes d'une interaction gratuite, puis frappe (V4-180)", async () => {
    lignes = [pj(), garde()];
    auSol = [
      { entityId: "garde", itemId: "armes-du-pnj", label: "ses armes", locationId: "cour", room: null },
      { entityId: "pj", itemId: "i1", label: "Dague", locationId: "cour", room: null },
    ];
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("le garde ramasse ses armes (interaction gratuite).");
    expect(faits).toContain("Épée longue");
    // Ce que le personnage a lâché reste au sol.
    expect(sceneEcrite?.auSol).toEqual([{ entityId: "pj", itemId: "i1", label: "Dague", locationId: "cour", room: null }]);
  });

  it("sans ordre, il frappe comme avant", async () => {
    lignes = [pj(), garde()];
    expect((await jouer()).join(" ")).toContain("Épée longue");
  });
});

describe("V4-114 — Confusion au tour du garde", () => {
  it("d10 = 4 : il ne bouge pas et ne fait rien ; l'effet reste (il dure)", async () => {
    lignes = [pj(), garde()];
    effetsEnBase = [poseSurLeGarde("confusion", "confusion", "Confusion")];
    des = [4];
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("le garde, sous Confusion (d10 : 4), ne bouge pas et ne fait rien de son tour.");
    expect(faits).not.toContain("Épée longue");
    expect(effetsRetires).not.toContain("eff-confusion");
  });

  it("d10 = 7 : il frappe au hasard la créature à son contact", async () => {
    lignes = [pj(), garde()];
    effetsEnBase = [poseSurLeGarde("confusion", "confusion", "Confusion")];
    des = [7, 1];
    const faits = (await jouer()).join(" ");
    expect(faits).toContain("le garde, sous Confusion (d10 : 7), frappe au hasard la créature à son contact : Ysolde.");
    expect(faits).toContain("Épée longue");
  });
});

describe("V4-114 — Domination au tour du garde", () => {
  const sergent = (): Ligne => ({ ...garde(), id: "p-sergent", entity_id: "sergent", label: "le sergent", initiative: 5, display_order: 2, hp_current: 40, hp_max: 40 });
  it("il se bat pour le camp d'Ysolde : il frappe le sergent, qui se retrouve seul contre deux", async () => {
    lignes = [pj(), garde(), sergent()];
    effetsEnBase = [poseSurLeGarde("dominate-person", "dominate-person", "Domination")];
    const faits = await jouer();
    const dit = faits.join(" ");
    expect(dit).toContain("le garde, sous l'emprise d'Ysolde (Domination), se bat pour son camp.");
    expect(faits.find((f) => f.startsWith("le garde") && f.includes("Épée longue"))).toContain("le sergent");
    // Le garde passé dans l'autre camp, le sergent est en infériorité numérique : son moral se teste.
    expect(faits.find((f) => f.startsWith("le sergent"))).toContain("perd courage");
    expect(effetsRetires).not.toContain("eff-dominate-person");
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));
