import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { effectToRow } from "@/src/core/rules/durableEffects";
import { effetDEtatsDuSort } from "@/src/core/rules/npcSpells";

/**
 * V4-142 — les actions de monstres à déclencheur au tour solo des PNJ (sans
 * plan, par zones ; la base est simulée) : le ver pourpre empoigne de sa
 * Morsure, engloutit sa proie en action bonus, la ronge au début de son tour,
 * la régurgite sous 30 dégâts venus de l'intérieur, la libère mort ; le
 * pouding noir tranché se fractionne, et la nouvelle créature joue aussitôt.
 */

// V4-124 : les états du ruleset, sans base : ceux du SRD.
vi.mock("@/src/server/services/definitionsDEtats", async () => {
  const { SRD_CONDITION_EFFECTS } = await import("@/src/core/rules/etats");
  return { definitionsDEtatsDeLaCampagne: async () => SRD_CONDITION_EFFECTS, definitionsDEtatsDuRuleset: async () => SRD_CONDITION_EFFECTS };
});
vi.mock("server-only", () => ({}));
vi.mock("@/src/server/services/debutDeTour", () => ({ debutDuTourDuPersonnage: async () => [] }));
vi.mock("@/src/server/services/hautsFaitsDObjet", () => ({ hautsFaitsDuCombat: async () => ({ faits: [], avant: [] }) }));

type Ligne = { id: string; entity_id: string; label: string; is_ally: boolean; initiative: number; display_order: number; hp_current: number; hp_max: number; ac: number; conditions: string[]; pos_x: null; pos_y: null; resources_used?: Record<string, number>; turn_usage?: unknown; source_kind?: string; rule_key?: null; combat_id?: string };
let lignes: Ligne[] = [];
/** V4-184 : l'identifiant du combat (une date de mort `zero_hp_at` le veut en UUID). */
let idDuCombat = "c1";
/** V4-184 : le round du combat lu, quand un test le fixe. */
let roundDuCombat: number | null = null;
let zone: "engaged" | "near" = "engaged";
/** V4-78 : le gibier d'une traque, et les bêtes que la scène retient. */
let proie = false;
let betes: { contree: string; joursParAn: number; creatures: { entityId: string; espece: string }[] } | undefined;
let but: "arreter" | "survivre" | "vaincre" = "vaincre";
/** V4-184 : les déclencheurs de moral déjà testés, et l'état de jeu du personnage (ses jets contre la mort). */
let testes: string[] = ["half_hp", "outnumbered", "ally_down"];
let modDeMoral = 0;
let etatDuPj: Record<string, unknown> = { concentration: null };
const changementsDuPj: unknown[] = [];
const inseres: Ligne[] = [];
const ecrits: { id: string; patch: Record<string, unknown> }[] = [];
let effetsEnBase: { id: string; entity_id: null; combat_participant_id: string; source_key: string; payload: unknown }[] = [];
const effetsPoses: { bearer: unknown; payload: unknown; duration?: unknown }[] = [];
const effetsRetires: string[] = [];
let effetsAppliques: { action: string; who?: string; key?: string }[] = [];
const scenesEcrites: { hantises?: Record<string, unknown[]> }[] = [];

vi.mock("@/src/server/repos/sceneStates", () => ({
  getSceneState: async () => ({
    activeCombatId: "c1",
    locationId: "cour",
    present: lignes.filter((l) => !l.is_ally).map((l) => ({ entityId: l.entity_id, zone })),
    time: { day: 1, hour: 12, minute: 0 },
    ...(betes ? { betes } : {}),
    combatMinds: { combatId: "c1", agresseurId: "pj", cibleId: "garde", esprits: Object.fromEntries(lignes.filter((l) => !l.is_ally).map((l) => [l.entity_id, { but, protege: null, mod: modDeMoral, etat: "combat", testes, ...(proie ? { proie: true } : {}) }])) },
  }),
  putSceneState: async (_s: unknown, p: { state: unknown }) => {
    scenesEcrites.push(p.state as { hantises?: Record<string, unknown[]> });
  },
}));
vi.mock("@/src/server/services/soloRollWindow", () => ({
  fenetreSurAttaqueDePnj: async () => ({ kind: "continue", touche: true }),
  fenetreSurDegatsDePnj: async (_s: unknown, p: { degats: number }) => ({ kind: "continue", degats: p.degats, names: null }),
  fenetreSurTestDePnj: async (_s: unknown, p: { total: number; dc: number }) => ({ kind: "continue", reussi: p.total >= p.dc, names: null }),
  fenetreSurSauvegardeDuPj: async (_s: unknown, p: { total: number; dc: number }) => fenetreDeSauvegarde ?? { kind: "continue", reussi: p.total >= p.dc, names: null },
}));
/** V4-184 : la réponse forcée de la fenêtre de sauvegarde du personnage (une réaction possible, ou jouée d'office). */
let fenetreDeSauvegarde: { kind: "window" } | { kind: "continue"; reussi: boolean; names: string } | null = null;
vi.mock("@/src/server/repos/combats", () => ({
  getCombatById: async () => ({ id: idDuCombat, status: "running", round: roundDuCombat ?? (idDuCombat === "c1" ? 1 : 3) }),
  listCombatParticipants: async () => lignes,
  updateCombat: async () => undefined,
  updateCombatParticipant: async (_s: unknown, id: string, patch: Record<string, unknown>) => {
    ecrits.push({ id, patch });
    const l = [...lignes, ...inseres].find((x) => x.id === id)!;
    return { ...l, ...(patch.hpCurrent !== undefined ? { hp_current: patch.hpCurrent } : {}), ...(patch.hpMax !== undefined ? { hp_max: patch.hpMax } : {}), ...(patch.conditions ? { conditions: patch.conditions } : {}), ...(patch.initiative !== undefined ? { initiative: patch.initiative } : {}) };
  },
  insertCombatParticipant: async (_s: unknown, p: { entityId: string; label: string; hpMax: number; hpCurrent: number; isAlly: boolean; displayOrder: number; ac: number }) => {
    const l: Ligne = { id: `p-nee-${inseres.length + 1}`, entity_id: p.entityId, label: p.label, is_ally: p.isAlly, initiative: 0, display_order: p.displayOrder, hp_current: p.hpCurrent, hp_max: p.hpMax, ac: p.ac, conditions: [], pos_x: null, pos_y: null };
    inseres.push(l);
    return l;
  },
}));
const VER_MORSURE =
  "Melee Attack Roll: +14, reach 10 ft. Hit: 22 (3d8 + 9) Piercing damage. If the target is a Large or smaller creature, it has the Grappled condition (escape DC 19), and it has the Restrained condition until the grapple ends.";
const VER_ENGLOUTIR =
  "Strength Saving Throw: DC 19, one Large or smaller creature Grappled by the worm (it can have up to three creatures swallowed at a time). Failure: The target is swallowed by the worm, and the Grappled condition ends. A swallowed creature has the Blinded and Restrained conditions, has Total Cover against attacks and other effects outside the worm, and takes 17 (5d6) Acid damage at the start of each of the worm's turns. If the worm takes 30 damage or more on a single turn from a creature inside it, the worm must succeed on a DC 21 Constitution saving throw at the end of that turn or regurgitate all swallowed creatures, each of which falls in a space within 5 feet of the worm and has the Prone condition.";
const DIVISION =
  "Trigger: While the pudding is Large or Medium and has 10+ Hit Points, it becomes Bloodied or is subjected to Lightning or Slashing damage. Response: The pudding splits into two new Black Puddings. Each new pudding is one size smaller than the original pudding and acts on its Initiative. The original pudding's Hit Points are divided evenly between the new puddings (round down).";
const FICHES: Record<string, unknown> = {
  ver: {
    __v: 1, size: "Gargantuan", creature_type: "Monstrosity", ac: { value: 18 }, hp: { value: 247 }, speed: "15 m",
    abilities: { str: 28, dex: 7, con: 22, int: 1, wis: 8, cha: 4 }, traits: [],
    actions: [{ name: "Bite", text: VER_MORSURE }, { name: "Swallow", id: "swallow", text: VER_ENGLOUTIR, play: { cost: "bonus" } }],
    reactions: [], legendary_actions: [],
  },
  pouding: {
    __v: 1, size: "Large", creature_type: "Ooze", ac: { value: 7 }, hp: { value: 68 }, speed: "6 m",
    abilities: { str: 16, dex: 5, con: 16, int: 1, wis: 6, cha: 1 }, traits: [],
    actions: [{ name: "Dissolving Pseudopod", text: "Melee Attack Roll: +5, reach 10 ft. Hit: 17 (4d6 + 3) Acid damage." }],
    reactions: [{ name: "Split", id: "split", text: DIVISION, play: { cost: "reaction" } }], legendary_actions: [],
  },
};
FICHES.champion = {
  __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 18 }, hp: { value: 200 }, speed: "9 m",
  abilities: { str: 20, dex: 10, con: 16, int: 10, wis: 10, cha: 10 }, traits: [],
  actions: [{ name: "Greatsword", text: "Melee Attack Roll: +20, reach 5 ft. Hit: 30 (3d10) Slashing damage." }],
  reactions: [], legendary_actions: [],
};
FICHES.gnoll = {
  __v: 1, size: "Medium", creature_type: "Fiend", ac: { value: 15 }, hp: { value: 27 }, speed: "9 m",
  abilities: { str: 14, dex: 12, con: 11, int: 6, wis: 10, cha: 7 }, traits: [],
  actions: [
    { name: "Rend", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 6 (1d8 + 2) Piercing damage." },
    { name: "Rampage (1/Day)", text: "Immediately after dealing damage to a creature that is already Bloodied, the gnoll moves up to half its Speed, and it makes one Rend attack.", play: { cost: "bonus", usage: { kind: "per_day", times: 1 } } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.quasit = {
  __v: 1, size: "Tiny", creature_type: "Fiend", ac: { value: 13 }, hp: { value: 25 }, speed: "12 m",
  abilities: { str: 5, dex: 17, con: 10, int: 7, wis: 10, cha: 10 }, traits: [],
  actions: [
    { name: "Rend", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 5 (1d4 + 3) Slashing damage, and the target has the Poisoned condition until the start of the quasit's next turn." },
    { name: "Scare (1/Day)", text: "Wisdom Saving Throw: DC 12, one creature within 20 feet. Failure: The target has the Frightened condition. At the end of each of its turns, the target repeats the save, ending the effect on itself on a success. After 1 minute, it succeeds automatically.", play: { cost: "action", usage: { kind: "per_day", times: 1 } } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.pretre = {
  __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 13 }, hp: { value: 38 }, speed: "9 m",
  abilities: { str: 16, dex: 10, con: 12, int: 13, wis: 16, cha: 13 }, traits: [],
  actions: [
    { name: "Mace", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 6 (1d6 + 3) Bludgeoning damage." },
    { name: "Spellcasting", text: "The priest casts one of the following spells, using Wisdom as the spellcasting ability (spell save DC 13): At Will: Light, Thaumaturgy" },
    { name: "Divine Aid (3/Day)", text: "The priest casts Bless, Sanctuary, or Lesser Restoration, using the same spellcasting ability as Spellcasting.", play: { cost: "bonus", usage: { kind: "per_day", times: 3 } } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.fanatique = {
  __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 13 }, hp: { value: 44 }, speed: "9 m",
  abilities: { str: 11, dex: 14, con: 12, int: 10, wis: 14, cha: 13 }, traits: [],
  actions: [
    { name: "Pact Blade", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 6 (1d8 + 2) Slashing damage plus 7 (2d6) Necrotic damage." },
    { name: "Spellcasting", text: "The cultist casts one of the following spells, using Wisdom as the spellcasting ability (spell save DC 12, +4 to hit with spell attacks): At Will: Light, Thaumaturgy 2/Day: Command 1/Day: Hold Person" },
    { name: "Spiritual Weapon (2/Day)", text: "The cultist casts the Spiritual Weapon spell, using the same spellcasting ability as Spellcasting.", play: { cost: "bonus", usage: { kind: "per_day", times: 2 } } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.pieuvre = {
  __v: 1, size: "Large", creature_type: "Beast", ac: { value: 11 }, hp: { value: 45 }, speed: "10 ft., Swim 60 ft.",
  abilities: { str: 17, dex: 13, con: 13, int: 5, wis: 10, cha: 4 }, traits: [],
  actions: [{ name: "Tentacles", text: "Melee Attack Roll: +5, reach 10 ft. Hit: 10 (2d6 + 3) Bludgeoning damage." }],
  reactions: [
    {
      name: "Ink Cloud (1/Day)",
      text: "Trigger: The octopus takes damage while underwater. Response: The octopus releases ink that fills a 10-foot Cube centered on itself, and the octopus moves up to its Swim Speed. The Cube is Heavily Obscured for 1 minute or until a strong current or similar effect disperses the ink.",
      play: { cost: "reaction", usage: { kind: "per_day", times: 1 } },
    },
  ],
  legendary_actions: [],
};
const REGARD = (dd: number) =>
  `Wisdom Saving Throw: DC ${dd}, one creature the mummy can see within 60 feet. Failure: The target has the Frightened condition until the end of the mummy's next turn. Success: The target is immune to this mummy's Dreadful Glare for 24 hours.`;
const momie = (dd: number) => ({
  __v: 1, size: "Medium", creature_type: "Undead", ac: { value: 11 }, hp: { value: 58 }, speed: "6 m",
  abilities: { str: 16, dex: 8, con: 15, int: 6, wis: 12, cha: 12 }, traits: [],
  actions: [
    { name: "Multiattack", text: "The mummy makes two Rotting Fist attacks and uses Dreadful Glare." },
    { name: "Rotting Fist", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 8 (1d10 + 3) Bludgeoning damage." },
    { name: "Dreadful Glare", text: REGARD(dd) },
  ],
  reactions: [], legendary_actions: [],
});
FICHES.momie = momie(11);
FICHES.momieFaible = momie(9);
FICHES.manteleur = {
  __v: 1, size: "Large", creature_type: "Aberration", ac: { value: 14 }, hp: { value: 91 }, speed: "3 m, vol 12 m",
  abilities: { str: 17, dex: 15, con: 12, int: 13, wis: 12, cha: 14 }, traits: [],
  actions: [
    { name: "Tail", text: "Melee Attack Roll: +5, reach 10 ft. Hit: 7 (1d8 + 3) Slashing damage." },
    { name: "Moan", text: "Wisdom Saving Throw: DC 13, each creature in a 60-foot Emanation originating from the cloaker. Failure: The target has the Frightened condition until the end of the cloaker's next turn. Success: The target is immune to this cloaker's Moan for the next 24 hours.", play: { cost: "bonus" } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.diable = {
  __v: 1, size: "Medium", creature_type: "Fiend", ac: { value: 15 }, hp: { value: 85 }, speed: "9 m",
  abilities: { str: 18, dex: 15, con: 18, int: 11, wis: 12, cha: 14 }, traits: [],
  actions: [{ name: "Chain", text: "Melee Attack Roll: +8, reach 10 ft. Hit: 11 (2d6 + 4) Slashing damage." }],
  reactions: [
    {
      name: "Unnerving Gaze",
      text: "Trigger: A creature the devil can see starts its turn within 30 feet of the devil and can see the devil. Response--Wisdom Saving Throw: DC 15, the triggering creature. Failure: The target has the Frightened condition until the end of its turn. Success: The target is immune to this devil's Unnerving Gaze for 24 hours.",
      play: { cost: "reaction" },
    },
  ],
  legendary_actions: [],
};
FICHES.ettercap = {
  __v: 1, size: "Medium", creature_type: "Monstrosity", ac: { value: 13 }, hp: { value: 44 }, speed: "9 m",
  abilities: { str: 14, dex: 15, con: 13, int: 7, wis: 12, cha: 8 }, traits: [],
  actions: [
    { name: "Claw", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 7 (2d4 + 2) Slashing damage." },
    { name: "Reel", text: "The ettercap pulls one creature within 30 feet of itself that is Restrained by its Web Strand up to 25 feet straight toward itself.", play: { cost: "bonus" } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.geant = {
  __v: 1, size: "Huge", creature_type: "Giant", ac: { value: 15 }, hp: { value: 149 }, speed: "12 m",
  abilities: { str: 23, dex: 9, con: 21, int: 9, wis: 10, cha: 12 }, traits: [],
  actions: [
    { name: "Frost Axe", text: "Melee Attack Roll: +9, reach 10 ft. Hit: 19 (2d12 + 6) Slashing damage." },
    { name: "War Cry (Recharge 5-6)", text: "The giant or one creature of its choice that can see or hear it gains 16 (2d10 + 5) Temporary Hit Points and has Advantage on attack rolls until the start of the giant's next turn.", play: { cost: "bonus" } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.bronze = {
  __v: 1, size: "Large", creature_type: "Dragon", ac: { value: 17 }, hp: { value: 142 }, speed: "12 m",
  abilities: { str: 21, dex: 10, con: 19, int: 14, wis: 13, cha: 17 }, traits: [],
  actions: [
    { name: "Multiattack", text: "The dragon makes three Rend attacks. It can replace one attack with a use of Repulsion Breath." },
    { name: "Rend", text: "Melee Attack Roll: +8, reach 10 ft. Hit: 16 (2d10 + 5) Slashing damage." },
    { name: "Repulsion Breath", text: "Strength Saving Throw: DC 15, each creature in a 30-foot Cone. Failure: The target is pushed up to 40 feet straight away from the dragon and has the Prone condition." },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.cuivre = {
  __v: 1, size: "Large", creature_type: "Dragon", ac: { value: 17 }, hp: { value: 119 }, speed: "12 m",
  abilities: { str: 19, dex: 12, con: 17, int: 16, wis: 13, cha: 15 }, traits: [],
  actions: [
    { name: "Multiattack", text: "The dragon makes three Rend attacks. It can replace one attack with a use of Slowing Breath." },
    { name: "Rend", text: "Melee Attack Roll: +7, reach 10 ft. Hit: 13 (2d8 + 4) Slashing damage." },
    { name: "Slowing Breath", text: "Constitution Saving Throw: DC 14, each creature in a 30-foot Cone. Failure: The target can't take Reactions; its Speed is halved; and it can take either an action or a Bonus Action on its turn, not both. This effect lasts until the end of its next turn." },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.crapaud = {
  __v: 1, size: "Large", creature_type: "Beast", ac: { value: 11 }, hp: { value: 39 }, speed: "9 m",
  abilities: { str: 15, dex: 13, con: 13, int: 2, wis: 10, cha: 3 }, traits: [],
  actions: [
    { name: "Bite", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Piercing damage plus 5 (2d4) Poison damage. If the target is a Medium or smaller creature, it has the Grappled condition (escape DC 12)." },
    { name: "Swallow", text: "The toad swallows a Medium or smaller target it is grappling. While swallowed, the target isn't Grappled but has the Blinded and Restrained conditions, and it has Total Cover against attacks and other effects outside the toad. In addition, the target takes 10 (3d6) Acid damage at the end of each of the toad's turns. The toad can have only one target swallowed at a time, and it can't use Bite while it has a swallowed target. If the toad dies, a swallowed creature is no longer Restrained and can escape from the corpse using 5 feet of movement, exiting with the Prone condition." },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.grenouille = {
  __v: 1, size: "Medium", creature_type: "Beast", ac: { value: 11 }, hp: { value: 18 }, speed: "9 m",
  abilities: { str: 12, dex: 13, con: 11, int: 2, wis: 10, cha: 3 }, traits: [],
  actions: [
    { name: "Bite", text: "Melee Attack Roll: +3, reach 5 ft. Hit: 5 (1d6 + 2) Piercing damage. If the target is a Medium or smaller creature, it has the Grappled condition (escape DC 11)." },
    { name: "Swallow", text: "The frog swallows a Small or smaller target it is grappling. While swallowed, the target isn't Grappled but has the Blinded and Restrained conditions, and it has Total Cover against attacks and other effects outside the frog. While swallowing the target, the frog can't use Bite, and if the frog dies, the swallowed target is no longer Restrained and can escape from the corpse using 5 feet of movement, exiting with the Prone condition. At the end of the frog's next turn, the swallowed target takes 5 (2d4) Acid damage. If that damage doesn't kill it, the frog disgorges it, causing it to exit Prone." },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.kraken = {
  __v: 1, size: "Gargantuan", creature_type: "Monstrosity", ac: { value: 18 }, hp: { value: 481 }, speed: "6 m",
  abilities: { str: 30, dex: 11, con: 25, int: 22, wis: 18, cha: 20 }, traits: [],
  actions: [
    { name: "Multiattack", text: "The kraken makes two Tentacle attacks and uses Fling, Lightning Strike, or Swallow." },
    // Dégâts réduits pour le test (le dé simulé fait 10 sur chaque dé) : le personnage survit aux deux tentacules et à la morsure.
    { name: "Tentacle", text: "Melee Attack Roll: +17, reach 30 ft. Hit: 5 (1d4 + 3) Bludgeoning damage. The target has the Grappled condition (escape DC 20) from one of ten tentacles, and it has the Restrained condition until the grapple ends." },
    { name: "Swallow", text: "Dexterity Saving Throw: DC 25, one creature Grappled by the kraken (it can have up to four creatures swallowed at a time). Failure: 5 (1d4 + 2) Piercing damage. If the target is Large or smaller, it is swallowed and no longer Grappled. A swallowed creature has the Restrained condition, has Total Cover against attacks and other effects outside the kraken, and takes 24 (7d6) Acid damage at the start of each of its turns. If the kraken takes 50 damage or more on a single turn from a creature inside it, the kraken must succeed on a DC 25 Constitution saving throw at the end of that turn or regurgitate all swallowed creatures, each of which falls in a space within 10 feet of the kraken with the Prone condition." },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.krakenSansGueule = {
  ...(FICHES.kraken as Record<string, unknown>),
  actions: [
    { name: "Multiattack", text: "The kraken makes two Tentacle attacks and uses Fling or Lightning Strike." },
    { name: "Tentacle", text: "Melee Attack Roll: +17, reach 30 ft. Hit: 5 (1d4 + 3) Bludgeoning damage. The target has the Grappled condition (escape DC 20) from one of ten tentacles, and it has the Restrained condition until the grapple ends." },
    { name: "Fling", text: "The kraken throws a Large or smaller creature Grappled by it to a space it can see within 60 feet of itself that isn't in the air. Dexterity Saving Throw: DC 25, the creature thrown and each creature in the destination space. Failure: 3 (1d4) Bludgeoning damage, and the target has the Prone condition. Success: Half damage only." },
  ],
};
FICHES.oxydeur = {
  ...(FICHES.kraken as Record<string, unknown>),
  name: "Rust Monster", size: "Medium", creature_type: "Monstrosity",
  actions: [
    { name: "Multiattack", text: "The rust monster makes one Bite attack and uses Antennae twice." },
    { name: "Bite", text: "Melee Attack Roll: +3, reach 5 ft. Hit: 5 (1d8 + 1) Piercing damage." },
    { name: "Antennae", text: "The rust monster targets one nonmagical metal object--armor or a weapon--worn or carried by a creature within 5 feet of itself. Dexterity Saving Throw: DC 11, the creature with the object. Failure: The object takes a -1 penalty to the AC it offers (armor) or to its attack rolls (weapon). Armor is destroyed if the penalty reduces its AC to 10, and a weapon is destroyed if its penalty reaches -5." },
  ],
};
FICHES.rukh = {
  __v: 1, size: "Gargantuan", creature_type: "Monstrosity", ac: { value: 15 }, hp: { value: 248 }, speed: "6 m, vol 36 m",
  abilities: { str: 28, dex: 10, con: 20, int: 3, wis: 10, cha: 9 }, traits: [],
  actions: [
    // Dégâts réduits pour le test : le personnage survit aux serres et à la chute.
    { name: "Talons", text: "Melee Attack Roll: +13, reach 5 ft. Hit: 3 (1d4) Slashing damage. If the target is a Huge or smaller creature, it has the Grappled condition (escape DC 19) from both talons, and it has the Restrained condition until the grapple ends." },
    { name: "Swoop (Recharge 5-6)", text: "If the roc has a creature Grappled, the roc flies up to half its Fly Speed without provoking Opportunity Attacks and drops that creature.", play: { cost: "bonus", usage: { kind: "recharge", min: 5, max: 6 } } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.araignee = {
  __v: 1, size: "Large", creature_type: "Monstrosity", ac: { value: 14 }, hp: { value: 45 }, speed: "9 m",
  abilities: { str: 15, dex: 15, con: 12, int: 6, wis: 10, cha: 6 }, traits: [],
  actions: [
    { name: "Bite", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 3 (1d4) Piercing damage." },
    { name: "Ethereal Jaunt", text: "The spider teleports from the Material Plane to the Ethereal Plane or vice versa.", play: { cost: "bonus" } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.follet = {
  __v: 1, size: "Tiny", creature_type: "Undead", ac: { value: 19 }, hp: { value: 27 }, speed: "1,5 m, vol 15 m",
  abilities: { str: 1, dex: 28, con: 10, int: 13, wis: 14, cha: 11 }, traits: [],
  actions: [
    { name: "Shock", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 3 (1d4) Lightning damage." },
    // DD 11 pour le test (le dé simulé fait 10, le personnage n'a aucun bonus) : la sauvegarde est ratée.
    { name: "Consume Life", text: "Constitution Saving Throw: DC 11, one living creature the wisp can see within 5 feet that has 0 Hit Points. Failure: The target dies, and the wisp regains 10 (3d6) Hit Points.", play: { cost: "bonus" } },
    { name: "Vanish", text: "The wisp and its light have the Invisible condition until the wisp's Concentration ends on this effect, which ends early immediately after the wisp makes an attack roll or uses Consume Life.", play: { cost: "bonus" } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.horriflamme = {
  __v: 1, size: "Large", creature_type: "Fiend", ac: { value: 13 }, hp: { value: 68 }, speed: "18 m, vol 27 m",
  abilities: { str: 18, dex: 15, con: 16, int: 10, wis: 13, cha: 15 }, traits: [],
  actions: [
    { name: "Hooves", text: "Melee Attack Roll: +6, reach 5 ft. Hit: 3 (1d4) Bludgeoning damage." },
    { name: "Ethereal Stride", text: "The nightmare and up to three willing creatures within 5 feet of it teleport to the Ethereal Plane from the Material Plane or vice versa." },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.diablotin = {
  __v: 1, size: "Tiny", creature_type: "Fiend", ac: { value: 13 }, hp: { value: 21 }, speed: "20 ft., Fly 40 ft.",
  abilities: { str: 6, dex: 17, con: 13, int: 11, wis: 12, cha: 14 }, traits: [],
  actions: [
    { name: "Sting", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 3 (1d4) Piercing damage." },
    { name: "Shape-Shift", text: "The imp shape-shifts to resemble a rat (Speed 20 ft.), a raven (20 ft., Fly 60 ft.), or a spider (20 ft., Climb 20 ft.), or it returns to its true form. Its game statistics are the same in each form, except for its Speed." },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.guenaude = {
  __v: 1, size: "Medium", creature_type: "Fiend", ac: { value: 17 }, hp: { value: 112 }, speed: "30 ft.",
  abilities: { str: 18, dex: 15, con: 16, int: 16, wis: 14, cha: 16 }, traits: [],
  actions: [
    { name: "Claw", text: "Melee Attack Roll: +7, reach 5 ft. Hit: 3 (1d4) Slashing damage." },
    { name: "Nightmare Haunting (1/Day; Requires Soul Bag)", text: "While on the Ethereal Plane, the hag casts Dream, using the same spellcasting ability as Spellcasting. If the target takes damage from the Dream spell, the target's Hit Point maximum decreases by an amount equal to that damage." },
    { name: "Spellcasting", text: "The hag casts one of the following spells, requiring no Material components and using Intelligence as the spellcasting ability (spell save DC 14): At Will: Detect Magic" },
    { name: "Shape-Shift", text: "The hag shape-shifts into a Small or Medium Humanoid, or it returns to its true form. Other than its size, its game statistics are the same in each form.", play: { cost: "bonus" } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.criard = {
  __v: 1, size: "Medium", creature_type: "Plant", ac: { value: 5 }, hp: { value: 13 }, speed: "1,5 m",
  abilities: { str: 1, dex: 1, con: 10, int: 1, wis: 3, cha: 1 }, traits: [], actions: [],
  reactions: [{ name: "Shriek", text: "Trigger: A creature or a source of Bright Light moves within 30 feet of the shrieker. Response: The shrieker emits a shriek audible within 300 feet of itself for 1 minute or until the shrieker dies." }],
  legendary_actions: [],
};
const PETRIFIE = (qui: string, dd: number) =>
  `Constitution Saving Throw: DC ${dd}, each creature in a 30-foot Cone. If the ${qui} sees its reflection in the Cone, the ${qui} must make this save. First Failure: The target has the Restrained condition and repeats the save at the end of its next turn if it is still Restrained, ending the effect on itself on a success. Second Failure: The target has the Petrified condition instead of the Restrained condition.`;
FICHES.basilic = {
  __v: 1, size: "Medium", creature_type: "Monstrosity", ac: { value: 15 }, hp: { value: 52 }, speed: "6 m",
  abilities: { str: 16, dex: 8, con: 12, int: 2, wis: 8, cha: 7 }, traits: [],
  actions: [
    { name: "Bite", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 10 (2d6 + 3) Piercing damage plus 7 (2d6) Poison damage." },
    { name: "Petrifying Gaze (Recharge 4-6)", text: PETRIFIE("basilisk", 12), play: { cost: "bonus", usage: { kind: "recharge", min: 4, max: 6 } } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.gorgone = {
  __v: 1, size: "Large", creature_type: "Construct", ac: { value: 19 }, hp: { value: 114 }, speed: "12 m",
  abilities: { str: 20, dex: 11, con: 18, int: 2, wis: 12, cha: 7 }, traits: [],
  actions: [
    { name: "Gore", text: "Melee Attack Roll: +8, reach 5 ft. Hit: 18 (2d12 + 5) Piercing damage." },
    { name: "Petrifying Breath (Recharge 5-6)", text: PETRIFIE("gorgon", 15).replace(" If the gorgon sees its reflection in the Cone, the gorgon must make this save.", ""), play: { cost: "action", usage: { kind: "recharge", min: 5, max: 6 } } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.cocatrice = {
  __v: 1, size: "Small", creature_type: "Monstrosity", ac: { value: 11 }, hp: { value: 22 }, speed: "6 m",
  abilities: { str: 6, dex: 12, con: 12, int: 2, wis: 13, cha: 5 }, traits: [],
  actions: [
    {
      name: "Petrifying Bite",
      text: "Melee Attack Roll: +3, reach 5 ft. Hit: 3 (1d4 + 1) Piercing damage. If the target is a creature, it is subjected to the following effect. Constitution Saving Throw: DC 11. First Failure: The target has the Restrained condition. The target repeats the save at the end of its next turn if it is still Restrained, ending the effect on itself on a success. Second Failure: The target has the Petrified condition, instead of the Restrained condition, for 24 hours.",
    },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.chtuul = {
  __v: 1, size: "Large", creature_type: "Aberration", ac: { value: 16 }, hp: { value: 76 }, speed: "9 m",
  abilities: { str: 19, dex: 10, con: 16, int: 5, wis: 11, cha: 5 }, traits: [],
  actions: [
    { name: "Multiattack", text: "The chuul makes two Pincer attacks and uses Paralyzing Tentacles." },
    { name: "Pincer", text: "Melee Attack Roll: +6, reach 10 ft. Hit: 9 (1d10 + 4) Bludgeoning damage. If the target is a Large or smaller creature, it has the Grappled condition (escape DC 14) from one of two pincers." },
    { name: "Paralyzing Tentacles", text: "Constitution Saving Throw: DC 13, one creature Grappled by the chuul. Failure: The target has the Poisoned condition and repeats the save at the end of each of its turns, ending the effect on itself on a success. After 1 minute, it succeeds automatically. While Poisoned, the target has the Paralyzed condition." },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.harpie = {
  __v: 1, size: "Medium", creature_type: "Monstrosity", ac: { value: 11 }, hp: { value: 38 }, speed: "6 m",
  abilities: { str: 12, dex: 13, con: 12, int: 7, wis: 10, cha: 13 }, traits: [],
  actions: [
    { name: "Claw", text: "Melee Attack Roll: +3, reach 5 ft. Hit: 6 (2d4 + 1) Slashing damage." },
    {
      name: "Luring Song",
      text: "The harpy sings a magical melody, which lasts until the harpy's Concentration ends on it. Wisdom Saving Throw: DC 11, each Humanoid and Giant in a 300-foot Emanation originating from the harpy when the song starts. Failure: The target has the Charmed condition until the song ends and repeats the save at the end of each of its turns. While Charmed, the target has the Incapacitated condition and ignores the Luring Song of other harpies. If the target is more than 5 feet from the harpy, the target moves on its turn toward the harpy by the most direct route, trying to get within 5 feet of the harpy. It doesn't avoid Opportunity Attacks; however, before moving into damaging terrain (such as lava or a pit) and whenever it takes damage from a source other than the harpy, the target repeats the save. Success: The target is immune to this harpy's Luring Song for 24 hours.",
    },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.mante = {
  __v: 1, size: "Small", creature_type: "Aberration", ac: { value: 11 }, hp: { value: 22 }, speed: "3 m, vol 9 m",
  abilities: { str: 16, dex: 12, con: 13, int: 2, wis: 10, cha: 5 }, traits: [],
  actions: [
    { name: "Crush", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 6 (1d6 + 3) Bludgeoning damage." },
    { name: "Darkness Aura (1/Day)", text: "Magical Darkness fills a 15-foot Emanation originating from the darkmantle. This effect lasts while the darkmantle maintains Concentration on it, up to 10 minutes. Darkvision can't penetrate this area, and no light can illuminate it.", play: { cost: "action", usage: { kind: "per_day", times: 1 } } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.sphinx = {
  __v: 1, size: "Large", creature_type: "Celestial", ac: { value: 17 }, hp: { value: 199 }, speed: "12 m",
  abilities: { str: 22, dex: 10, con: 20, int: 16, wis: 23, cha: 18 }, traits: [],
  actions: [
    { name: "Claw", text: "Melee Attack Roll: +12, reach 5 ft. Hit: 20 (4d6 + 6) Slashing damage." },
    { name: "Roar (3/Day)", text: "The sphinx emits a magical roar. Whenever it roars, the roar has a different effect, as detailed below (the sequence resets when it takes a Long Rest):", play: { cost: "action", usage: { kind: "per_day", times: 3 } } },
    { name: "First Roar", text: "Wisdom Saving Throw: DC 20, each enemy in a 500-foot Emanation originating from the sphinx. Failure: The target has the Frightened condition for 1 minute." },
    { name: "Second Roar", text: "Wisdom Saving Throw: DC 20, each enemy in a 500-foot Emanation originating from the sphinx. Failure: The target has the Paralyzed condition, and it repeats the save at the end of each of its turns, ending the effect on itself on a success. After 1 minute, it succeeds automatically." },
    { name: "Third Roar", text: "Constitution Saving Throw: DC 20, each enemy in a 500-foot Emanation originating from the sphinx. Failure: 44 (8d10) Thunder damage, and the target has the Prone condition. Success: Half damage only." },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.demidragon = {
  __v: 1, size: "Medium", creature_type: "Dragon", ac: { value: 18 }, hp: { value: 105 }, speed: "12 m",
  abilities: { str: 19, dex: 14, con: 16, int: 10, wis: 15, cha: 14 }, defenses: { damage_resistances: ["Froid"] },
  traits: [{ name: "Draconic Origin", text: "The half-dragon is related to a type of dragon associated with one of the following damage types (GM's choice): Acid, Cold, Fire, Lightning, or Poison. This choice affects other aspects of the stat block." }],
  actions: [
    { name: "Multiattack", text: "The half-dragon makes two Claw attacks." },
    { name: "Claw", text: "Melee Attack Roll: +7, reach 10 ft. Hit: 6 (1d4 + 4) Slashing damage plus 7 (2d6) damage of the type chosen for the Draconic Origin trait." },
    { name: "Dragon's Breath (Recharge 5-6)", text: "Dexterity Saving Throw: DC 14, each creature in a 30-foot Cone. Failure: 28 (8d6) damage of the type chosen for the Draconic Origin trait. Success: Half damage.", play: { cost: "action", usage: { kind: "recharge", min: 5, max: 6 } } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.sprite = {
  __v: 1, size: "Tiny", creature_type: "Fey", ac: { value: 15 }, hp: { value: 10 }, speed: "3 m, vol 12 m",
  abilities: { str: 3, dex: 18, con: 10, int: 14, wis: 13, cha: 11 }, traits: [],
  actions: [
    { name: "Needle Sword", text: "Melee Attack Roll: +6, reach 5 ft. Hit: 6 (1d4 + 4) Piercing damage." },
    { name: "Heart Sight", text: "Charisma Saving Throw: DC 10, one creature within 5 feet the sprite can see (Celestials, Fiends, and Undead automatically fail the save). Failure: The sprite knows the target's emotions and alignment." },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.incube = {
  __v: 1, size: "Medium", creature_type: "Fiend", ac: { value: 15 }, hp: { value: 66 }, speed: "9 m, vol 18 m",
  abilities: { str: 8, dex: 17, con: 13, int: 15, wis: 12, cha: 20 }, traits: [],
  actions: [
    { name: "Restless Touch", text: "Melee Attack Roll: +7, reach 5 ft. Hit: 15 (3d6 + 5) Psychic damage." },
    { name: "Nightmare (Recharge 6)", text: "Wisdom Saving Throw: DC 15, one creature the incubus can see within 60 feet. Failure: If the target has 20 Hit Points or fewer, it has the Unconscious condition for 1 hour, until it takes damage, or until a creature within 5 feet of it takes an action to wake it. Otherwise, the target takes 18 (4d8) Psychic damage.", play: { cost: "bonus", usage: { kind: "recharge", min: 6, max: 6 } } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.aboleth = {
  __v: 1, size: "Large", creature_type: "Aberration", ac: { value: 17 }, hp: { value: 150 }, speed: "3 m, nage 12 m",
  abilities: { str: 21, dex: 9, con: 15, int: 18, wis: 15, cha: 18 }, traits: [],
  actions: [
    { name: "Multiattack", text: "The aboleth makes two Tentacle attacks and uses either Consume Memories or Dominate Mind if available." },
    { name: "Tentacle", text: "Melee Attack Roll: +9, reach 15 ft. Hit: 12 (2d6 + 5) Bludgeoning damage. If the target is a Large or smaller creature, it has the Grappled condition (escape DC 14) from one of four tentacles." },
    { name: "Consume Memories", text: "Intelligence Saving Throw: DC 16, one creature within 30 feet that is Charmed or Grappled by the aboleth. Failure: 10 (3d6) Psychic damage." },
    { name: "Dominate Mind (2/Day)", text: "Wisdom Saving Throw: DC 16, one creature the aboleth can see within 30 feet. Failure: The target has the Charmed condition until the aboleth dies or is on a different plane of existence from the target. While Charmed, the target acts as an ally to the aboleth and is under its control while within 60 feet of it. In addition, the aboleth and the target can communicate telepathically with each other over any distance. The target repeats the save whenever it takes damage as well as after every 24 hours it spends at least 1 mile away from the aboleth, ending the effect on itself on a success.", play: { cost: "action", usage: { kind: "per_day", times: 2 } } },
  ],
  reactions: [], legendary_actions: [],
};
/** V4-184 : le sac du personnage (un miroir tenu renvoie le Regard du basilic). */
let sacDuPj: { data: { items: unknown[] } } | null = null;
vi.mock("@/src/server/services/sacEcriture", () => ({ loadInventory: async () => sacDuPj }));
/** V4-184 : les Antennes sur le sac du personnage (le sac lui-même est testé à part). */
const antennesJouees: { dd: number; saveMod: number; nom: string }[] = [];
vi.mock("@/src/server/services/rouilleSolo", () => ({
  antennesSurLePj: async (_s: unknown, p: { dd: number; saveMod: number; nom: string; qui: string }) => {
    antennesJouees.push({ dd: p.dd, saveMod: p.saveMod, nom: p.nom });
    return { phrase: `${p.qui} : ${p.nom} sur Cotte de mailles, sauvegarde de Dextérité ratée : Cotte de mailles rouille.`, ac: 15 };
  },
}));
vi.mock("@/src/server/repos/blocks", () => ({
  listBlocksByTypeForEntities: async (_s: unknown, ids: string[], type: string) => (type === "statblock" ? ids.filter((id) => FICHES[id]).map((id) => ({ entity_id: id, data: FICHES[id] })) : []),
  updateBlockWithVersionCheck: async () => true,
}));
vi.mock("@/src/server/services/scenePlan", () => ({ planDeLaPiece: async () => null }));
vi.mock("@/src/server/services/combats", () => ({
  orderParticipants: (rows: Ligne[]) => [...rows].sort((a, b) => b.initiative - a.initiative),
  endCombat: async () => undefined,
  patchCombatParticipant: async (_s: unknown, p: { participantId: string; patch: Record<string, unknown> }) => {
    ecrits.push({ id: p.participantId, patch: p.patch });
  },
  journalCombatEvent: async () => undefined,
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
      abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
      features: [],
      situationalModifiers: [],
      savingThrows: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((c) => [c, { mod: 0 }])),
    },
  }),
}));
vi.mock("@/src/server/services/sessions", () => ({ getOrOpenSessionForCampaign: async () => "s1" }));
vi.mock("@/src/server/repos/sessions", () => ({ insertSessionEvent: async () => ({ id: "e1" }), nextEventSeq: async () => 1 }));
vi.mock("@/src/server/repos/activeEffects", () => ({
  listFeatureEffectsForBearers: async () => effetsEnBase,
  listItemCurseEffectsForEntity: async () => [],
  insertFeatureEffect: async (_s: unknown, p: { bearer: unknown; payload: unknown; duration?: unknown }) => {
    effetsPoses.push(p);
  },
  deleteFeatureEffect: async (_s: unknown, id: string) => {
    effetsRetires.push(id);
  },
}));
vi.mock("@/src/server/services/runtimeState", () => ({
  getEntityRuntimeState: async () => etatDuPj,
  applyRuntimeStateChange: async (_s: unknown, p: { patch: unknown }) => {
    changementsDuPj.push(p.patch);
  },
}));
const expirations: unknown[] = [];
vi.mock("@/src/server/services/effectExpiry", () => ({
  expireFeatureEffects: async (_s: unknown, p: { events: unknown }) => {
    expirations.push(p.events);
    return [];
  },
  finirApresUneAction: async () => undefined,
}));
vi.mock("@/src/server/services/repeatSaves", () => ({ rollRepeatSavesAtTurnEnd: async () => [] }));
vi.mock("@/src/server/services/concentrationDesPnj", () => ({ jetsDeConcentration: async () => [] }));
// V4-176 : un lanceur de sorts (le prêtre) lit aussi la mécanique de ses sorts et ce que le personnage en sait.
vi.mock("@/src/server/services/bottesDesPnj", () => ({ armesAvecBottes: async () => [] }));
vi.mock("@/src/server/repos/entityFacetDiscoveries", () => ({ listFacetDiscoveries: async () => new Map() }));
vi.mock("@/src/server/services/tableSettings", () => ({ readTableSettings: async () => "not_found" }));
vi.mock("@/src/server/services/facetDiscoveries", () => ({ revealFacets: async () => undefined }));
vi.mock("@/src/server/services/npcSpellCasting", async (importOriginal) => ({ ...(await importOriginal<typeof import("./npcSpellCasting")>()), chargerSortsDesPnj: async () => new Map() }));
/** V4-224 : la scène en plein soleil, quand un test le fixe. */
let soleil = false;
vi.mock("@/src/server/services/pleinSoleil", async (orig) => ({ ...(await orig<object>()), sceneEnPleinSoleil: async () => soleil }));
/** Un dé qui fait toujours 10. */
vi.mock("@/src/server/services/rng", () => ({ serverRng: { nextInt: () => 9 } }));

const { jouerTourDesPnj } = await import("./soloNpcTurns");
const supabase = {} as SupabaseClient<Database>;

const pj = (conditions: string[] = []): Ligne => ({ id: "p-pj", entity_id: "pj", label: "Ysolde", is_ally: true, initiative: 20, display_order: 0, hp_current: 60, hp_max: 60, ac: 13, conditions, pos_x: null, pos_y: null });
const ver = (p: Partial<Ligne> = {}): Ligne => ({ id: "p-ver", entity_id: "ver", label: "le ver pourpre", is_ally: false, initiative: 10, display_order: 1, hp_current: 247, hp_max: 247, ac: 18, conditions: [], pos_x: null, pos_y: null, ...p });
const pouding = (p: Partial<Ligne> = {}): Ligne => ({ id: "p-pouding", entity_id: "pouding", label: "le pouding", is_ally: false, initiative: 10, display_order: 1, hp_current: 40, hp_max: 68, ac: 7, conditions: [], pos_x: null, pos_y: null, source_kind: "entity", combat_id: "c1", ...p });

beforeEach(() => {
  idDuCombat = "c1";
  roundDuCombat = null;
  zone = "engaged";
  but = "vaincre";
  proie = false;
  betes = undefined;
  effetsEnBase = [];
  effetsPoses.length = 0;
  effetsRetires.length = 0;
  effetsAppliques = [];
  inseres.length = 0;
  ecrits.length = 0;
  expirations.length = 0;
  antennesJouees.length = 0;
  testes = ["half_hp", "outnumbered", "ally_down"];
  modDeMoral = 0;
  etatDuPj = { concentration: null };
  changementsDuPj.length = 0;
});

describe("V4-142 — le ver pourpre avale sa proie empoignée", () => {
  it("sa Morsure empoigne et entrave (source gardée), puis il engloutit en action bonus sur une sauvegarde ratée", async () => {
    lignes = [pj(), ver()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("Ysolde est empoigné par le ver pourpre (évasion DD 19), et entravé tant que dure la prise.");
    // Le dé fait 10, Force +0 : 10 contre DD 19.
    expect(faits).toContain("le ver pourpre engloutit Ysolde (Swallow, action bonus ; sauvegarde de Force : 10 (dé : 10) contre DD 19)");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "englouti_par:p-ver" });
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "blinded" });
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-pj", key: "grappled" });
    // Englouti, il n'est plus empoigné : aucune prise à écrire.
    expect(effetsPoses).toHaveLength(0);
  });

  it("au début de son tour, ses sucs rongent l'engloutie ; à l'abri total, il ne l'attaque pas", async () => {
    lignes = [pj(["blinded", "restrained", "englouti_par:p-ver"]), ver({ resources_used: { "engloutissement:pv": 247 } })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    // Le dé simulé fait toujours 10 : 5 × 10.
    expect(faits).toContain("Ysolde, englouti par le ver pourpre, subit 50 dégâts d'acide.");
    expect(faits).not.toContain("attaque Ysolde");
  });

  it("30 dégâts portés de l'intérieur : sauvegarde de Constitution ratée, il régurgite le personnage à terre", async () => {
    lignes = [pj(["blinded", "restrained", "englouti_par:p-ver"]), ver({ hp_current: 200, resources_used: { "engloutissement:pv": 247 } })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    // Constitution 22 (+6) : 10 + 6 = 16 contre DD 21.
    expect(faits).toContain("le ver pourpre, blessé de l'intérieur, rate sa sauvegarde de Constitution : 16 (dé : 10) contre DD 21 : il régurgite Ysolde, à terre près de lui.");
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-pj", key: "englouti_par:p-ver" });
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "prone" });
  });

  it("V4-184 : un allié englouti lui porte 30 dégâts de l'intérieur pendant son tour : il le régurgite à terre", async () => {
    const champion: Ligne = { id: "p-champion", entity_id: "champion", label: "la championne", is_ally: true, initiative: 5, display_order: 2, hp_current: 200, hp_max: 200, ac: 18, conditions: ["blinded", "restrained", "englouti_par:p-ver"], pos_x: null, pos_y: null };
    modDeMoral = 5;
    lignes = [pj(), ver(), champion];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("la championne attaque le ver pourpre");
    expect(faits).toContain("le ver pourpre, blessé de l'intérieur, rate sa sauvegarde de Constitution : 16 (dé : 10) contre DD 21 : il régurgite la championne, à terre près de lui.");
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-champion", key: "englouti_par:p-ver" });
  });

  it("mort, il libère ce qu'il avait englouti", async () => {
    lignes = [pj(["blinded", "restrained", "englouti_par:p-ver"]), ver({ hp_current: 0 })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("Ysolde s'extrait du cadavre de le ver pourpre, à terre.");
  });
});

describe("V4-142 — le pouding noir tranché se fractionne", () => {
  it("deux créatures de la moitié des PV, d'une taille de moins, et la nouvelle joue à son rang", async () => {
    lignes = [pj(), pouding({ conditions: ["subi:slashing"] })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le pouding se divise (Split, réaction) : deux créatures de 20 PV chacune");
    expect(inseres).toHaveLength(1);
    expect(inseres[0]).toMatchObject({ label: "le pouding 2", hp_current: 20, hp_max: 20, entity_id: "pouding" });
    expect(ecrits).toContainEqual({ id: "p-pouding", patch: expect.objectContaining({ hpCurrent: 20, hpMax: 20, conditions: ["subi:slashing", "taille:medium"] }) });
    expect(faits).toContain("le pouding 2 attaque Ysolde");
  });

  it("le feu ne le divise pas", async () => {
    lignes = [pj(), pouding({ conditions: ["subi:fire"] })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("se divise");
    expect(inseres).toHaveLength(0);
  });
});

const gnoll = (p: Partial<Ligne> = {}): Ligne => ({ id: "p-gnoll", entity_id: "gnoll", label: "le gnoll", is_ally: false, initiative: 10, display_order: 1, hp_current: 27, hp_max: 27, ac: 15, conditions: [], pos_x: null, pos_y: null, ...p });

describe("V4-176 — le Moulinet du gnoll", () => {
  it("blessé alors qu'il était déjà En péril, le personnage reçoit une seconde Déchirure (action bonus, 1 par jour)", async () => {
    lignes = [{ ...pj(), hp_current: 30 }, gnoll()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le gnoll enchaîne (Rampage, action bonus).");
    expect(faits.match(/le gnoll attaque Ysolde avec Rend/g)).toHaveLength(2);
    expect(ecrits).toContainEqual({ id: "p-gnoll", patch: expect.objectContaining({ resourcesUsed: expect.objectContaining({ rampage: 1 }) }) });
  });

  it("une cible encore vaillante avant le coup : pas de Moulinet", async () => {
    lignes = [pj(), gnoll()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("enchaîne");
  });

  it("son Moulinet du jour déjà joué : pas de second", async () => {
    lignes = [{ ...pj(), hp_current: 30 }, gnoll({ resources_used: { rampage: 1 } })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("enchaîne");
  });
});

describe("V4-176 — l'Effroi du quasit, une sauvegarde refaite", () => {
  it("raté, le personnage est effrayé, tenu par un effet qui dure dont la sauvegarde se refait à la fin de ses tours", async () => {
    lignes = [pj(), { id: "p-quasit", entity_id: "quasit", label: "le quasit", is_ally: false, initiative: 10, display_order: 1, hp_current: 25, hp_max: 25, ac: 13, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le quasit utilise Scare.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "frightened" });
    expect(effetsPoses).toHaveLength(1);
    expect(effetsPoses[0]!.bearer).toEqual({ entityId: "pj" });
    expect(effetsPoses[0]!.payload).toMatchObject({ repeatSave: { ability: "wis", dc: 12 }, conditions: ["frightened"] });
  });
});

const pretre = (p: Partial<Ligne> = {}): Ligne => ({ id: "p-pretre", entity_id: "pretre", label: "le prêtre", is_ally: false, initiative: 10, display_order: 1, hp_current: 38, hp_max: 38, ac: 13, conditions: [], pos_x: null, pos_y: null, ...p });

describe("V4-176 — les renforts du prêtre (Aide divine, action bonus)", () => {
  it("Bénédiction sur lui et son allié : la marque, tenue par sa concentration, et le d4 à leurs attaques", async () => {
    lignes = [pj(), pretre(), gnoll({ initiative: 5 })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le prêtre lance Bénédiction (action bonus) sur lui-même, le gnoll");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-gnoll", key: "benediction:p-pretre" });
    expect(effetsPoses.map((e) => e.bearer)).toEqual([{ participantId: "p-pretre" }, { participantId: "p-gnoll" }]);
    expect(effetsPoses[0]!.payload).toMatchObject({ concentration: true, source: "participant:p-pretre" });
    expect(faits).toContain("le gnoll attaque Ysolde avec Rend (Bénédiction : +1d4)");
    expect(ecrits).toContainEqual({ id: "p-pretre", patch: expect.objectContaining({ concentration: { label: "Bénédiction" }, resourcesUsed: expect.objectContaining({ "divine-aid": 1 }) }) });
  });

  it("déjà concentré : Sanctuaire sur l'allié en péril ; qui veut le frapper rate sa sauvegarde et perd son attaque", async () => {
    lignes = [pj(), pretre({ concentration: { label: "Autre" } } as Partial<Ligne>), gnoll({ hp_current: 10, initiative: 5 })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le prêtre lance Sanctuaire (action bonus) sur le gnoll");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-gnoll", key: "sanctuaire:p-pretre:13:1" });
  });

  it("V4-184 : allié du personnage, il le bénit aussi : des modificateurs que sa fiche lit, sans marque", async () => {
    lignes = [pj(), pretre({ is_ally: true }), gnoll({ initiative: 5 })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le prêtre lance Bénédiction (action bonus) sur lui-même, Ysolde");
    const surLePj = effetsPoses.find((e) => JSON.stringify(e.bearer) === JSON.stringify({ entityId: "pj" }));
    expect(surLePj).toBeDefined();
    expect(JSON.stringify(surLePj)).toContain('"target":"attack"');
    expect(effetsAppliques).not.toContainEqual(expect.objectContaining({ who: "participant:p-pj", key: "benediction:p-pretre" }));
  });

  it("V4-184 : Restauration partielle sur l'allié paralysé au contact : l'état prend fin", async () => {
    lignes = [pj(), pretre({ concentration: { label: "Autre" } } as Partial<Ligne>), gnoll({ initiative: 5, conditions: ["paralyzed"] })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le prêtre lance Restauration partielle (action bonus) sur le gnoll");
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-gnoll", key: "paralyzed" });
  });

  it("V4-184 : Dissipation de la magie sur l'allié que tient un sort du personnage", async () => {
    // Sans Restauration partielle (qui passerait d'abord sur un allié paralysé).
    FICHES.pretreDissipe = { ...(FICHES.pretre as Record<string, unknown>), actions: [...(FICHES.pretre as { actions: { name: string }[] }).actions.filter((a) => !a.name.startsWith("Divine Aid")), { name: "Divine Aid (3/Day)", text: "The priest casts Bless, Dispel Magic, or Healing Word, using the same spellcasting ability as Spellcasting.", play: { cost: "bonus", usage: { kind: "per_day", times: 3 } } }] };
    const tenu = effetDEtatsDuSort({ sortKey: "hold-person", nom: "Immobilisation de personne", etats: ["paralyzed"], concentration: true, repete: null, lanceurId: "x", porteur: "participant:p-gnoll", round: 1 });
    effetsEnBase = [{ ...effectToRow({ ...tenu, source: "pj" }, "hold-person"), id: "e-immo", entity_id: null, combat_participant_id: "p-gnoll" } as never];
    lignes = [pj(), { ...pretre({ concentration: { label: "Autre" } } as Partial<Ligne>), entity_id: "pretreDissipe" }, gnoll({ initiative: 5, conditions: ["paralyzed"], pos_x: null })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le prêtre lance Dissipation de la magie (action bonus) sur le gnoll : Immobilisation de personne prend fin.");
    expect(expirations.flat()).toContainEqual({ kind: "ended", effectInstanceIds: [expect.any(String)] });
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-gnoll", key: "paralyzed" });
  });

  it("V4-224 : un sort de niveau 5 : le test de Sagesse du prêtre contre DD 15 ; raté, le sort tient", async () => {
    const tenu = { ...effetDEtatsDuSort({ sortKey: "hold-person", nom: "Immobilisation de personne", etats: ["paralyzed"], concentration: true, repete: null, lanceurId: "x", porteur: "participant:p-gnoll", round: 1 }), spellLevel: 5 };
    effetsEnBase = [{ ...effectToRow({ ...tenu, source: "pj" }, "hold-person"), id: "e-immo", entity_id: null, combat_participant_id: "p-gnoll" } as never];
    lignes = [pj(), { ...pretre({ concentration: { label: "Autre" } } as Partial<Ligne>), entity_id: "pretreDissipe" }, gnoll({ initiative: 5, conditions: ["paralyzed"], pos_x: null })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le prêtre lance Dissipation de la magie (action bonus) sur le gnoll : Immobilisation de personne (test : 13 (dé : 10) contre DD 15) tient.");
    expect(effetsAppliques).not.toContainEqual({ action: "remove_condition", who: "participant:p-gnoll", key: "paralyzed" });
  });

  it("V4-184 : posé au round 1, le Sanctuaire tombe au round 11 (une minute)", async () => {
    roundDuCombat = 11;
    lignes = [pj(), pretre({ concentration: { label: "Autre" } } as Partial<Ligne>), gnoll({ hp_current: 10, initiative: 5, conditions: ["sanctuaire:p-pretre:13:1"] })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("Le Sanctuaire du gnoll prend fin (une minute écoulée).");
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-gnoll", key: "sanctuaire:p-pretre:13:1" });
  });
});

const fanatique = (p: Partial<Ligne> = {}): Ligne => ({ id: "p-fan", entity_id: "fanatique", label: "le fanatique", is_ally: false, initiative: 10, display_order: 1, hp_current: 44, hp_max: 44, ac: 13, conditions: [], pos_x: null, pos_y: null, ...p });

describe("V4-184 — l'Arme spirituelle du fanatique de secte (action bonus)", () => {
  it("lancée, elle paraît et frappe aussitôt : la marque tenue par sa concentration, un usage du jour dépensé", async () => {
    lignes = [pj(), fanatique()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le fanatique lance Arme spirituelle (action bonus) : une arme de force paraît près de Ysolde");
    expect(faits).toContain("le fanatique attaque Ysolde avec Arme spirituelle");
    expect(effetsPoses[0]).toMatchObject({ bearer: { participantId: "p-fan" }, payload: expect.objectContaining({ concentration: true, conditions: ["arme_spirituelle:p-fan"] }) });
    expect(ecrits).toContainEqual({ id: "p-fan", patch: expect.objectContaining({ concentration: { label: "Arme spirituelle" }, resourcesUsed: expect.objectContaining({ "spiritual-weapon": 1 }) }) });
  });

  it("elle flotte encore : il la fait refrapper, sans nouvel usage", async () => {
    lignes = [pj(), fanatique({ conditions: ["arme_spirituelle:p-fan"] })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le fanatique fait frapper son Arme spirituelle (action bonus).");
    expect(faits).toContain("le fanatique attaque Ysolde avec Arme spirituelle");
    expect(effetsPoses).toHaveLength(0);
  });
});

const pieuvre = (p: Partial<Ligne> = {}): Ligne => ({ id: "p-pieuvre", entity_id: "pieuvre", label: "la pieuvre géante", is_ally: false, initiative: 10, display_order: 1, hp_current: 30, hp_max: 45, ac: 11, conditions: [], pos_x: null, pos_y: null, ...p });

describe("V4-184 — le Nuage d'encre de la pieuvre géante (réaction)", () => {
  it("blessée sous l'eau, elle lâche son encre et nage au loin : réaction et usage du jour dépensés", async () => {
    lignes = [pj(), pieuvre({ conditions: ["subi:slashing"] })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("la pieuvre géante lâche son Ink Cloud (réaction) : l'eau se trouble d'encre noire, et elle nage au loin (18 m).");
    expect(ecrits).toContainEqual({ id: "p-pieuvre", patch: expect.objectContaining({ turnUsage: expect.objectContaining({ reaction_at: expect.any(String) }) }) });
    expect(ecrits).toContainEqual({ id: "p-pieuvre", patch: expect.objectContaining({ resourcesUsed: expect.objectContaining({ "ink-cloud": 1 }) }) });
  });

  it("pas blessée depuis son tour : pas d'encre", async () => {
    lignes = [pj(), pieuvre()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("encre");
  });
});

const momieLigne = (entity: string, p: Partial<Ligne> = {}): Ligne => ({ id: "p-momie", entity_id: entity, label: "la momie", is_ally: false, initiative: 10, display_order: 1, hp_current: 58, hp_max: 58, ac: 11, conditions: [], pos_x: null, pos_y: null, ...p });

describe("V4-184 — le Regard effroyable de la momie, après ses attaques", () => {
  it("raté : effrayé jusqu'à la fin de son prochain tour, tenu par un effet qui finit avec ce tour", async () => {
    lignes = [pj(), momieLigne("momie")];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits.match(/la momie attaque Ysolde avec Rotting Fist/g)).toHaveLength(2);
    expect(faits).toContain("la momie utilise Dreadful Glare.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "frightened" });
    expect(effetsPoses).toHaveLength(1);
    expect(effetsPoses[0]!.bearer).toEqual({ entityId: "pj" });
    expect(effetsPoses[0]).toMatchObject({ duration: { untilTurnEnd: { actor: "participant:p-momie", left: 2 } }, payload: expect.objectContaining({ conditions: ["frightened"] }) });
  });

  it("réussi : immunisé contre son regard, et il ne le retente pas", async () => {
    lignes = [pj(), momieLigne("momieFaible")];
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "immunise:dreadful-glare:p-momie" });
    lignes = [pj(["immunise:dreadful-glare:p-momie"]), momieLigne("momie")];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("Dreadful Glare");
  });

  it("à la fin du round, la fin de son tour fait tomber ce qui ne durait que jusque-là", async () => {
    effetsEnBase = [{ id: "e1", entity_id: null, combat_participant_id: "p-momie", source_key: "x", payload: { source: "participant:p-momie" }, duration: { untilTurnEnd: { actor: "participant:p-momie", left: 1 } } } as never];
    lignes = [pj(), momieLigne("momie", { conditions: ["immunise:dreadful-glare:p-momie"] })];
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(expirations).toContainEqual([{ kind: "turn_end", actor: "participant:p-momie" }]);
  });
});

describe("V4-184 — le Gémissement du manteleur (action bonus)", () => {
  it("le personnage le rate : effrayé jusqu'à la fin du prochain tour du manteleur", async () => {
    lignes = [pj(), { id: "p-manteleur", entity_id: "manteleur", label: "le manteleur", is_ally: false, initiative: 10, display_order: 1, hp_current: 91, hp_max: 91, ac: 14, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le manteleur utilise Moan.");
    expect(effetsPoses[0]).toMatchObject({ bearer: { entityId: "pj" }, duration: { untilTurnEnd: { actor: "participant:p-manteleur", left: 2 } } });
  });
});

describe("V4-184 — le Regard troublant du diable des chaînes, juste avant le tour du personnage", () => {
  it("raté : effrayé jusqu'à la fin de son tour ; la réaction du diable est dépensée", async () => {
    lignes = [pj(), { id: "p-diable", entity_id: "diable", label: "le diable", is_ally: false, initiative: 10, display_order: 1, hp_current: 85, hp_max: 85, ac: 15, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("Ysolde croise le regard du diable (Unnerving Gaze, réaction ; sauvegarde de Sagesse : 10 (dé : 10) contre DD 15)");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "frightened" });
    expect(effetsPoses[0]).toMatchObject({ bearer: { entityId: "pj" }, duration: { untilTurnEnd: { actor: "participant:p-diable", left: 2 } } });
    expect(ecrits).toContainEqual({ id: "p-diable", patch: expect.objectContaining({ turnUsage: expect.objectContaining({ reaction_at: expect.any(String) }) }) });
  });

  it("immunisé par une réussite d'avant : rien", async () => {
    lignes = [pj(["immunise:unnerving-gaze:p-diable"]), { id: "p-diable", entity_id: "diable", label: "le diable", is_ally: false, initiative: 10, display_order: 1, hp_current: 85, hp_max: 85, ac: 15, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("Unnerving Gaze");
    expect(effetsPoses).toHaveLength(0);
  });
});

describe("V4-184 — Ramener de l'ettercap (action bonus)", () => {
  it("le personnage entravé à distance est tiré vers lui", async () => {
    zone = "near";
    lignes = [pj(["restrained"]), { id: "p-ettercap", entity_id: "ettercap", label: "l'ettercap", is_ally: false, initiative: 10, display_order: 1, hp_current: 44, hp_max: 44, ac: 13, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("Reel (action bonus) : l'ettercap attire Ysolde");
  });

  it("pas entravé : rien", async () => {
    zone = "near";
    lignes = [pj(), { id: "p-ettercap", entity_id: "ettercap", label: "l'ettercap", is_ally: false, initiative: 10, display_order: 1, hp_current: 44, hp_max: 44, ac: 13, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("Reel");
  });
});

describe("V4-184 — le Cri de guerre du géant du givre (action bonus)", () => {
  it("des PV temporaires et l'avantage à ses attaques ; l'avantage de son cri d'avant tombe d'abord", async () => {
    lignes = [pj(), { id: "p-geant", entity_id: "geant", label: "le géant", is_ally: false, initiative: 10, display_order: 1, hp_current: 149, hp_max: 149, ac: 15, conditions: ["cri_de_guerre:p-geant"], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le géant pousse son War Cry (action bonus) : il gagne 25 points de vie temporaires");
    expect(effetsAppliques).toContainEqual({ action: "temp_hp", who: "participant:p-geant", amount: 25 });
    expect(faits).toContain("le géant attaque Ysolde avec Frost Axe (cri de guerre : avantage)");
    expect(ecrits).toContainEqual({ id: "p-geant", patch: expect.objectContaining({ resourcesUsed: expect.objectContaining({ "war-cry": 1 }) }) });
  });
});

describe("V4-184 — le Souffle répulsif du jeune dragon de bronze (dans sa multiattaque)", () => {
  it("deux Griffures, puis le souffle à la place de la troisième", async () => {
    lignes = [pj(), { id: "p-bronze", entity_id: "bronze", label: "le dragon", is_ally: false, initiative: 10, display_order: 1, hp_current: 142, hp_max: 142, ac: 17, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits.match(/avec Rend/g)?.length).toBe(2);
    expect(faits).toContain("le dragon utilise Repulsion Breath");
    expect(faits).toContain("Ysolde rate sa sauvegarde de Force (10 contre DD 15) : à terre. Repulsion Breath : Ysolde recule de 12 m.");
  });

  it("le personnage déjà à terre : ses trois Griffures", async () => {
    lignes = [pj(["prone"]), { id: "p-bronze", entity_id: "bronze", label: "le dragon", is_ally: false, initiative: 10, display_order: 1, hp_current: 142, hp_max: 142, ac: 17, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("Repulsion Breath");
  });
});

describe("V4-184 — le Souffle de lenteur du jeune dragon de cuivre, et le réveil au contact", () => {
  it("deux Griffures, puis le souffle : la marque et l'effet tenu (Vitesse divisée, pas de réaction, jusqu'à la fin de son prochain tour)", async () => {
    lignes = [pj(), { id: "p-cuivre", entity_id: "cuivre", label: "le dragon", is_ally: false, initiative: 10, display_order: 1, hp_current: 119, hp_max: 119, ac: 17, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits.match(/avec Rend/g)?.length).toBe(2);
    expect(faits).toContain("Ysolde rate sa sauvegarde de Constitution (10 contre DD 14) : ralenti par le souffle.");
    const pose = effetsPoses.find((e) => JSON.stringify(e.payload).includes("ralenti_par_souffle")) as { payload: Record<string, unknown> } | undefined;
    expect(pose?.payload).toEqual(expect.objectContaining({ restrictions: ["no_reaction", "one_thing_per_turn"] }));
  });

  it("un allié endormi par un souffle, à son contact : il le secoue au lieu d'attaquer", async () => {
    lignes = [
      pj(),
      { id: "p-cuivre", entity_id: "cuivre", label: "le dragon", is_ally: false, initiative: 10, display_order: 1, hp_current: 119, hp_max: 119, ac: 17, conditions: [], pos_x: null, pos_y: null },
      { id: "p-dort", entity_id: "geant", label: "le géant", is_ally: false, initiative: 5, display_order: 2, hp_current: 149, hp_max: 149, ac: 15, conditions: ["unconscious"], pos_x: null, pos_y: null },
    ];
    const sommeil = effetDEtatsDuSort({ sortKey: "sleep-breath", nom: "Sleep Breath", etats: ["incapacitated"], concentration: false, repete: { ability: "con", dc: 11 }, lanceurId: "p-x", porteur: "participant:p-dort", round: 1, aggrave: { conditions: ["unconscious"], repeat: false, rounds: 10, endsOnDamage: true } });
    const endormi = { ...sommeil, conditions: ["unconscious"], endsOn: [{ event: "damage_taken" as const, subject: "bearer" as const }], repeatSave: undefined };
    effetsEnBase = [{ ...effectToRow(endormi, "sleep-breath"), id: "e-sommeil", entity_id: null, combat_participant_id: "p-dort" } as never];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le dragon secoue le géant, qui se réveille.");
    expect(faits).not.toContain("avec Rend");
    expect(expirations).toContainEqual([{ kind: "ended", effectInstanceIds: ["e-sommeil"] }]);
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-dort", key: "unconscious" });
  });
});

describe("V4-184 — un PNJ affaibli par un Souffle affaiblissant", () => {
  it("son attaque au corps à corps : le désavantage et le malus aux dégâts", async () => {
    lignes = [pj(), { id: "p-ettercap", entity_id: "ettercap", label: "l'ettercap", is_ally: false, initiative: 10, display_order: 1, hp_current: 44, hp_max: 44, ac: 13, conditions: ["affaibli_par_souffle"], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("(affaibli : désavantage, -2 aux dégâts)");
    expect(faits).toContain("Dégâts : 20 tranchants"); // 22 sans le malus (dé de test : 10)
  });
});

describe("V4-184 — la grenouille et le crapaud géants, ventre plein", () => {
  it("le crapaud garde le personnage : il ne l'attaque pas, et ses sucs à la fin de son tour", async () => {
    lignes = [pj(["blinded", "restrained", "englouti_par:p-crapaud"]), { id: "p-crapaud", entity_id: "crapaud", label: "le crapaud", is_ally: false, initiative: 10, display_order: 1, hp_current: 39, hp_max: 39, ac: 11, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("attaque Ysolde");
    // Le dé simulé fait toujours 10 : 3 × 10.
    expect(faits).toContain("Ysolde, englouti par le crapaud, subit 30 dégâts d'acide.");
    expect(faits).not.toContain("recrache");
  });

  it("la grenouille ronge une fois, au tour d'après, puis recrache, à terre, ce qui a survécu", async () => {
    lignes = [
      pj(),
      { id: "p-gnome", entity_id: "gnome", label: "le gnome", is_ally: true, initiative: 15, display_order: 1, hp_current: 30, hp_max: 30, ac: 12, conditions: ["blinded", "restrained", "englouti_par:p-grenouille"], pos_x: null, pos_y: null },
      { id: "p-grenouille", entity_id: "grenouille", label: "la grenouille", is_ally: false, initiative: 10, display_order: 2, hp_current: 18, hp_max: 18, ac: 11, conditions: [], pos_x: null, pos_y: null },
      // Deux autres grenouilles, sans fiche lue : la première ne se sent pas en infériorité numérique (pas de test de moral).
      { id: "p-g2", entity_id: "g2", label: "une grenouille", is_ally: false, initiative: 9, display_order: 3, hp_current: 18, hp_max: 18, ac: 11, conditions: [], pos_x: null, pos_y: null },
      { id: "p-g3", entity_id: "g3", label: "une autre grenouille", is_ally: false, initiative: 8, display_order: 4, hp_current: 18, hp_max: 18, ac: 11, conditions: [], pos_x: null, pos_y: null },
    ];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le gnome, englouti par la grenouille, subit 20 dégâts d'acide.");
    expect(faits).toContain("la grenouille recrache le gnome, à terre près de lui.");
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-gnome", key: "englouti_par:p-grenouille" });
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-gnome", key: "prone" });
  });
});

describe("V4-184 — le kraken engloutit dans sa multiattaque", () => {
  it("ses tentacules empoignent, puis il mord et engloutit sur une sauvegarde ratée ; l'engloutie n'est pas aveuglée", async () => {
    lignes = [pj(), { id: "p-kraken", entity_id: "kraken", label: "le kraken", is_ally: false, initiative: 10, display_order: 1, hp_current: 481, hp_max: 481, ac: 18, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits.match(/avec Tentacle/g)?.length).toBe(2);
    expect(faits).toContain("le kraken referme sa gueule sur Ysolde : 12 dégâts perforants.");
    expect(faits).toContain("le kraken engloutit Ysolde (Swallow, dans sa multiattaque ; sauvegarde de Dextérité : 10 (dé : 10) contre DD 25) : Ysolde n'est plus empoigné, mais entravé,");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "englouti_par:p-kraken" });
    expect(effetsAppliques).not.toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "blinded" });
  });
});

describe("V4-184 — la Projection du kraken", () => {
  it("ses tentacules empoignent, puis il lance sa proie : la prise prend fin, la chute la blesse et la jette à terre", async () => {
    lignes = [pj(), { id: "p-kraken", entity_id: "krakenSansGueule", label: "le kraken", is_ally: false, initiative: 10, display_order: 1, hp_current: 481, hp_max: 481, ac: 18, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits.match(/avec Tentacle/g)?.length).toBe(2);
    expect(faits).toContain("le kraken lance Ysolde (Fling) : Fling : Ysolde recule de");
    expect(faits).toContain("Ysolde rate sa sauvegarde de Dextérité : 10 (dé : 10) contre DD 25 : 10 dégâts contondants et à terre.");
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-pj", key: "grappled" });
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "prone" });
  });
});

describe("V4-184 — les Antennes de l'oxydeur, dans sa multiattaque", () => {
  it("après sa Morsure, deux fois sur le métal du personnage à son contact ; sa CA suit la rouille", async () => {
    const lui = pj();
    lignes = [lui, { id: "p-oxydeur", entity_id: "oxydeur", label: "l'oxydeur", is_ally: false, initiative: 10, display_order: 1, hp_current: 33, hp_max: 33, ac: 14, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("avec Bite");
    expect(antennesJouees).toEqual([{ dd: 11, saveMod: 0, nom: "Antennae" }, { dd: 11, saveMod: 0, nom: "Antennae" }]);
    expect(faits).toContain("l'oxydeur : Antennae sur Cotte de mailles");
    expect(lui.ac).toBe(15);
  });
  it("loin du personnage : pas d'Antennes", async () => {
    zone = "near";
    lignes = [pj(), { id: "p-oxydeur", entity_id: "oxydeur", label: "l'oxydeur", is_ally: false, initiative: 10, display_order: 1, hp_current: 33, hp_max: 33, ac: 14, conditions: [], pos_x: null, pos_y: null }];
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(antennesJouees).toEqual([]);
  });
});

describe("V4-184 — le Piqué du rukh (action bonus)", () => {
  it("ses serres empoignent, puis il s'élève avec sa proie et la lâche de 18 m : la prise prend fin, chute et à terre", async () => {
    lignes = [{ ...pj(), hp_current: 200, hp_max: 200 }, { id: "p-rukh", entity_id: "rukh", label: "le rukh", is_ally: false, initiative: 10, display_order: 1, hp_current: 248, hp_max: 248, ac: 15, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("avec Talons");
    expect(faits).toContain("le rukh s'élève avec Ysolde (Swoop, action bonus) et l'y lâche, à 18 m : 60 dégâts contondants et à terre.");
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-pj", key: "grappled" });
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "prone" });
  });
});

describe("V4-184 — le Saut éthéré de l'araignée de phase (action bonus)", () => {
  const araignee = (conditions: string[] = []): Ligne => ({ id: "p-araignee", entity_id: "araignee", label: "l'araignée", is_ally: false, initiative: 10, display_order: 1, hp_current: 45, hp_max: 45, ac: 14, conditions, pos_x: null, pos_y: null });
  it("sur le plan matériel : elle mord, puis s'efface dans le plan éthéré", async () => {
    lignes = [pj(), araignee()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("avec Bite");
    expect(faits).toContain("l'araignée s'efface dans le plan éthéré (Ethereal Jaunt, action bonus)");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-araignee", key: "sur_le_plan_ethere" });
  });
  it("sur le plan éthéré : elle reparaît pour mordre, et reste (son action bonus prise)", async () => {
    lignes = [pj(), araignee(["sur_le_plan_ethere"])];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("l'araignée reparaît sur le plan matériel (Ethereal Jaunt, action bonus).");
    expect(faits).toContain("avec Bite");
    expect(faits).not.toContain("s'efface");
  });
});

describe("V4-184 — le feu follet", () => {
  const follet = (conditions: string[] = [], hp = 20): Ligne => ({ id: "p-follet", entity_id: "follet", label: "le feu follet", is_ally: false, initiative: 10, display_order: 1, hp_current: hp, hp_max: 27, ac: 19, conditions, pos_x: null, pos_y: null });
  it("il frappe, puis s'éteint et disparaît (action bonus)", async () => {
    lignes = [pj(), follet()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("avec Shock");
    expect(faits).toContain("le feu follet s'éteint et disparaît (Vanish, action bonus)");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-follet", key: "invisible" });
  });
  it("invisible, il attaque avec l'avantage et reparaît", async () => {
    lignes = [pj(), follet(["invisible", "disparu"])];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("invisible : avantage, l'attaque le fait reparaître");
    expect(effetsAppliques).toContainEqual({ action: "remove_condition", who: "participant:p-follet", key: "invisible" });
  });
  it("le personnage tombé à son contact : sauvegarde de Constitution ratée, il meurt ; le feu follet regagne 3d6 PV", async () => {
    etatDuPj = { hp: 0, death_saves: { success: 1, fail: 0 }, concentration: null };
    lignes = [{ ...pj(["unconscious"]), hp_current: 0 }, follet()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le feu follet consume la vie de Ysolde (Consume Life, action bonus) : sauvegarde de Constitution : 10 (dé : 10) contre DD 11. Ysolde meurt ; le feu follet regagne 7 points de vie.");
    expect(changementsDuPj).toContainEqual({ death_saves: { success: 1, fail: 3 } });
  });
});

describe("V4-184 — la Foulée éthérée de l'horriflamme", () => {
  it("son moral lâche : il s'efface dans le plan éthéré au lieu de courir, sans attaque d'opportunité", async () => {
    testes = [];
    modDeMoral = -20;
    but = "survivre";
    lignes = [pj(), { id: "p-horri", entity_id: "horriflamme", label: "l'horriflamme", is_ally: false, initiative: 10, display_order: 1, hp_current: 20, hp_max: 68, ac: 13, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("et s'efface dans le plan éthéré (Ethereal Stride) : il quitte le combat.");
    expect(faits).not.toContain("peut le frapper au passage");
  });
});

describe("V4-184 — le Cri du criard (réaction)", () => {
  const criard = (conditions: string[] = []): Ligne => ({ id: "p-criard", entity_id: "criard", label: "le criard", is_ally: false, initiative: 10, display_order: 1, hp_current: 13, hp_max: 13, ac: 5, conditions, pos_x: null, pos_y: null });
  it("le personnage s'est approché : il hurle, une minute, sa réaction dépensée", async () => {
    lignes = [pj(), criard()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le criard pousse un cri strident (Shriek, réaction) : on l'entend à 90 m à la ronde, pendant une minute.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-criard", key: "hurle:1" });
  });
  it("il hurle encore : il ne recommence pas", async () => {
    lignes = [pj(), criard(["hurle:1"])];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("cri strident");
  });
});

describe("V4-184 — la pétrification en deux temps (basilic, gorgone)", () => {
  const ligne = (id: string, label: string, p: Partial<Ligne> = {}): Ligne => ({ id: `p-${id}`, entity_id: id, label, is_ally: false, initiative: 10, display_order: 1, hp_current: 52, hp_max: 52, ac: 15, conditions: [], pos_x: null, pos_y: null, ...p });
  it("le Regard du basilic (action bonus, Recharge) : entravé, tenu par un effet qui pétrifie si la sauvegarde refaite rate ; puis il mord", async () => {
    lignes = [pj(), ligne("basilic", "le basilic")];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le basilic utilise Petrifying Gaze.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "restrained" });
    expect(effetsPoses[0]!.payload).toMatchObject({ repeatSave: { ability: "con", dc: 12, escalate: { conditions: ["petrified"], repeat: false } }, conditions: ["restrained"] });
    expect(faits).toContain("le basilic attaque Ysolde avec Bite");
    expect(ecrits).toContainEqual({ id: "p-basilic", patch: expect.objectContaining({ resourcesUsed: expect.objectContaining({ "petrifying-gaze": 1 }) }) });
  });
  it("le personnage tient un miroir : le basilic s'y voit, fait aussi la sauvegarde et la rate", async () => {
    sacDuPj = { data: { items: [{ id: "i1", ref: { kind: "rule", key: "mirror" }, qty: 1, equipped: true }] } };
    lignes = [pj(), ligne("basilic", "le basilic")];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    sacDuPj = null;
    expect(faits).toContain("le basilic voit son reflet dans le miroir que tient Ysolde et fait aussi la sauvegarde.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-basilic", key: "restrained" });
    expect(effetsPoses.map((e) => e.bearer)).toEqual([{ entityId: "pj" }, { participantId: "p-basilic" }]);
  });
  it("un miroir rangé dans le sac ne renvoie rien", async () => {
    sacDuPj = { data: { items: [{ id: "i1", ref: { kind: "rule", key: "mirror" }, qty: 1 }] } };
    lignes = [pj(), ligne("basilic", "le basilic")];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    sacDuPj = null;
    expect(faits).not.toContain("reflet");
  });
  it("la Morsure de la cocatrice touche : sauvegarde ratée, entravé, pétrifié 24 heures si la suivante rate", async () => {
    lignes = [pj(), ligne("cocatrice", "la cocatrice", { hp_current: 22, hp_max: 22, ac: 11 })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("la cocatrice attaque Ysolde avec Petrifying Bite");
    expect(faits).toContain("la cocatrice utilise Petrifying Bite.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "restrained" });
    expect(effetsPoses[0]!.payload).toMatchObject({ repeatSave: { ability: "con", dc: 11, escalate: { conditions: ["petrified"], rounds: 14400 } } });
  });
  it("la cocatrice mord qui est déjà entravé : pas de nouvelle sauvegarde", async () => {
    lignes = [pj(["restrained"]), ligne("cocatrice", "la cocatrice", { hp_current: 22, hp_max: 22, ac: 11 })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("utilise Petrifying Bite");
  });
  it("son Regard pas rechargé : il mord seulement", async () => {
    lignes = [pj(), ligne("basilic", "le basilic", { resources_used: { "petrifying-gaze": 1 } } as Partial<Ligne>)];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("Petrifying Gaze");
  });
  it("le Souffle de la gorgone (action) : à la place de ses attaques ; pas sur qui est déjà pétrifié", async () => {
    lignes = [pj(), ligne("gorgone", "la gorgone", { hp_current: 114, hp_max: 114 })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("la gorgone utilise Petrifying Breath.");
    expect(faits).not.toContain("avec Gore");
    expect(effetsPoses[0]!.payload).toMatchObject({ repeatSave: { ability: "con", dc: 15, escalate: { conditions: ["petrified"] } } });
  });
  it("le personnage déjà pétrifié : la gorgone garde son Souffle", async () => {
    lignes = [pj(["petrified"]), ligne("gorgone", "la gorgone", { hp_current: 114, hp_max: 114 })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("Petrifying Breath");
  });
});

describe("V4-184 — les Tentacules paralysants du chtuul, dans sa multiattaque", () => {
  const chtuul = (): Ligne => ({ id: "p-chtuul", entity_id: "chtuul", label: "le chtuul", is_ally: false, initiative: 10, display_order: 1, hp_current: 76, hp_max: 76, ac: 16, conditions: [], pos_x: null, pos_y: null });
  it("ses pinces empoignent, puis ses tentacules : empoisonné et paralysé, une minute au plus, sauvegarde refaite", async () => {
    lignes = [pj(), chtuul()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("est empoigné par le chtuul");
    expect(faits).toContain("le chtuul utilise Paralyzing Tentacles.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "paralyzed" });
    const tenu = effetsPoses.find((e) => JSON.stringify(e.payload).includes("paralyzed"));
    expect(tenu!.payload).toMatchObject({ conditions: ["poisoned", "paralyzed"], repeatSave: { ability: "con", dc: 13 } });
    expect(JSON.stringify(tenu)).toContain('"remainingRounds":10');
  });
  it("personne dans ses pinces : pas de tentacules", async () => {
    lignes = [pj(), chtuul()];
    const avant = FICHES.chtuul;
    FICHES.chtuul = { ...(FICHES.chtuul as object), actions: (FICHES.chtuul as { actions: { name: string; text: string }[] }).actions.map((a) => (a.name === "Pincer" ? { ...a, text: a.text.replace(/ If the target[\s\S]*$/, "") } : a)) };
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    FICHES.chtuul = avant;
    expect(faits).not.toContain("Paralyzing Tentacles");
  });
});

describe("V4-184 — le Chant envoûtant de la harpie", () => {
  const harpie = (p: Partial<Ligne> = {}): Ligne => ({ id: "p-harpie", entity_id: "harpie", label: "la harpie", is_ally: false, initiative: 10, display_order: 1, hp_current: 38, hp_max: 38, ac: 11, conditions: [], pos_x: null, pos_y: null, ...p });
  it("elle chante : le personnage rate sa sauvegarde, charmé, neutralisé, tenu par sa concentration", async () => {
    lignes = [pj(), harpie()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("la harpie entonne une mélodie envoûtante (Luring Song, concentration).");
    expect(faits).not.toContain("avec Claw");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "incapacitated" });
    expect(effetsPoses[0]!.payload).toMatchObject({ concentration: true, conditions: ["charmed", "incapacitated", "attire_par:p-harpie"], repeatSave: { ability: "wis", dc: 11 } });
    expect(ecrits).toContainEqual({ id: "p-harpie", patch: expect.objectContaining({ concentration: { label: "Luring Song" } }) });
  });
  it("elle chante déjà : elle griffe", async () => {
    lignes = [pj(["charmed", "incapacitated", "attire_par:p-harpie"]), harpie({ concentration: { label: "Luring Song" } } as Partial<Ligne>)];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("entonne");
    expect(faits).toContain("la harpie attaque Ysolde avec Claw");
  });
  it("le personnage immunisé (sauvegarde réussie avant) : elle griffe", async () => {
    lignes = [pj(["immunise:luring-song:p-harpie"]), harpie()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("entonne");
  });
});

describe("V4-184 — l'Aura de ténèbres de la mante obscure", () => {
  const mante = (p: Partial<Ligne> = {}): Ligne => ({ id: "p-mante", entity_id: "mante", label: "la mante obscure", is_ally: false, initiative: 10, display_order: 1, hp_current: 22, hp_max: 22, ac: 11, conditions: [], pos_x: null, pos_y: null, ...p });
  it("au contact du personnage : l'aura, une zone de ténèbres magiques qui la suit, tenue par sa concentration", async () => {
    lignes = [pj(), mante()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("la mante obscure s'entoure de ténèbres magiques (Darkness Aura, 4,5 m à la ronde, concentration)");
    expect(faits).not.toContain("avec Crush");
    expect(effetsPoses[0]!.bearer).toEqual({ participantId: "p-mante" });
    expect(effetsPoses[0]!.payload).toMatchObject({ concentration: true, zone: { anchor: "bearer", scene: { darkness: "magical" } } });
    expect(ecrits).toContainEqual({ id: "p-mante", patch: expect.objectContaining({ concentration: { label: "Darkness Aura" }, resourcesUsed: expect.objectContaining({ "darkness-aura": 1 }) }) });
  });
  it("déjà dans ses ténèbres (concentrée) : elle écrase", async () => {
    lignes = [pj(), mante({ concentration: { label: "Darkness Aura" } } as Partial<Ligne>)];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("la mante obscure attaque Ysolde avec Crush");
  });
});

describe("V4-184 — les Rugissements du sphinx valeureux", () => {
  const sphinx = (p: Partial<Ligne> = {}): Ligne => ({ id: "p-sphinx", entity_id: "sphinx", label: "le sphinx", is_ally: false, initiative: 10, display_order: 1, hp_current: 199, hp_max: 199, ac: 17, conditions: [], pos_x: null, pos_y: null, ...p });
  it("premier rugissement : effrayé une minute, sans sauvegarde refaite", async () => {
    lignes = [pj(), sphinx()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le sphinx rugit (Roar : First Roar).");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "frightened" });
    expect(effetsPoses[0]!.payload).not.toHaveProperty("repeatSave");
    expect(effetsPoses[0]!.duration).toMatchObject({ remainingRounds: 10 });
    expect(ecrits).toContainEqual({ id: "p-sphinx", patch: expect.objectContaining({ resourcesUsed: expect.objectContaining({ roar: 1 }) }) });
  });
  it("deuxième rugissement : paralysé, sauvegarde refaite", async () => {
    lignes = [pj(), sphinx({ resources_used: { roar: 1 } } as Partial<Ligne>)];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le sphinx rugit (Roar : Second Roar).");
    expect(effetsPoses[0]!.payload).toMatchObject({ conditions: ["paralyzed"], repeatSave: { ability: "wis", dc: 20 } });
  });
  it("ses trois rugissements poussés : il griffe", async () => {
    lignes = [pj(), sphinx({ resources_used: { roar: 3 } } as Partial<Ligne>)];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("rugit");
    expect(faits).toContain("le sphinx attaque Ysolde avec Claw");
  });
});

describe("V4-184 — le Souffle du demi-dragon, de son Origine draconique", () => {
  it("résistant au froid : son souffle est de froid", async () => {
    lignes = [pj(), { id: "p-dd", entity_id: "demidragon", label: "le demi-dragon", is_ally: false, initiative: 10, display_order: 1, hp_current: 105, hp_max: 105, ac: 18, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toMatch(/le demi-dragon utilise Dragon's Breath \(dégâts : \d+ de froid\)/);
  });
});

describe("V4-184 — la Vue du cœur de l'esprit follet", () => {
  const follet = (): Ligne => ({ id: "p-sprite", entity_id: "sprite", label: "l'esprit follet", is_ally: false, initiative: 10, display_order: 1, hp_current: 10, hp_max: 10, ac: 15, conditions: [], pos_x: null, pos_y: null });
  it("au contact : il sonde le cœur du personnage, une fois", async () => {
    lignes = [pj(), follet()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("l'esprit follet sonde le cœur de Ysolde (Heart Sight ; sauvegarde de Charisme : 10 (dé : 10) contre DD 10), en vain.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "coeur_lu:p-sprite" });
    expect(faits).not.toContain("avec Needle Sword");
  });
  it("le cœur déjà sondé : il frappe", async () => {
    lignes = [pj(["coeur_lu:p-sprite"]), follet()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("sonde le cœur");
    expect(faits).toContain("l'esprit follet attaque Ysolde avec Needle Sword");
  });
});

describe("V4-184 — le Cauchemar de l'incube", () => {
  const incube = (): Ligne => ({ id: "p-inc", entity_id: "incube", label: "l'incube", is_ally: false, initiative: 10, display_order: 1, hp_current: 66, hp_max: 66, ac: 15, conditions: [], pos_x: null, pos_y: null });
  it("au-delà de 20 PV : 4d8 dégâts psychiques, en action bonus", async () => {
    lignes = [pj(), incube()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toMatch(/l'incube plonge Ysolde dans un cauchemar \(Nightmare, action bonus ; sauvegarde de Sagesse : \d+ \(dé : 10\) contre DD 15\) : 40 dégâts psychiques\./);
    expect(faits).toContain("l'incube attaque Ysolde avec Restless Touch");
  });
  it("à 20 PV ou moins : Inconscient une heure, tenu par un effet que des dégâts font tomber", async () => {
    lignes = [{ ...pj(), hp_current: 15 }, incube()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("sombre dans un sommeil agité pour une heure");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "unconscious" });
    expect(effetsPoses[0]).toMatchObject({ bearer: { entityId: "pj" }, duration: { remainingRounds: 600 }, payload: expect.objectContaining({ conditions: ["unconscious"], endsOn: [{ event: "damage_taken", subject: "bearer" }] }) });
  });
  it("son usage dépensé (pas rechargé) : pas de Cauchemar", async () => {
    lignes = [pj(), { ...incube(), resources_used: { nightmare: 1 } } as Ligne];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("cauchemar");
  });
});

describe("V4-184 — la Domination de l'esprit de l'aboleth", () => {
  const aboleth = (): Ligne => ({ id: "p-abo", entity_id: "aboleth", label: "l'aboleth", is_ally: false, initiative: 10, display_order: 1, hp_current: 150, hp_max: 150, ac: 17, conditions: [], pos_x: null, pos_y: null });
  it("après ses Tentacules, il domine le personnage : Charmé, l'ordre « Sers », la sauvegarde à chaque dégât", async () => {
    lignes = [pj(), aboleth()];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("l'aboleth domine l'esprit de Ysolde (Dominate Mind ; sauvegarde de Sagesse : 10 (dé : 10) contre DD 16)");
    expect(faits).not.toContain("Consume Memories");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "charmed" });
    expect(effetsPoses[0]).toMatchObject({ bearer: { entityId: "pj" }, payload: expect.objectContaining({ conditions: ["charmed"], conduct: { order: "serve" }, repeatSave: expect.objectContaining({ on: "damage_taken", dc: 16 }), endsOn: [{ event: "dies", subject: "source" }] }) });
  });
  it("ses deux usages dépensés : pas de Domination", async () => {
    lignes = [pj(), { ...aboleth(), resources_used: { "dominate-mind": 2 } } as Ligne];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("domine l'esprit");
    expect(faits).toContain("l'aboleth attaque Ysolde avec Tentacle");
  });
  it("une réaction possible sur sa sauvegarde ratée : le tour attend, rien n'est posé", async () => {
    lignes = [pj(), aboleth()];
    fenetreDeSauvegarde = { kind: "window" };
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    fenetreDeSauvegarde = null;
    expect(faits).toContain("Ysolde rate sa sauvegarde de Sagesse (10 contre DD 16)… Ysolde peut réagir.");
    expect(JSON.stringify(effetsPoses)).not.toContain("serve");
  });
  it("sa réaction la fait réussir (Indomptable) : son esprit reste libre", async () => {
    lignes = [pj(), aboleth()];
    fenetreDeSauvegarde = { kind: "continue", reussi: true, names: "Indomptable" };
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    fenetreDeSauvegarde = null;
    expect(faits).toContain("Ysolde réussit sa sauvegarde de Sagesse après Indomptable.");
    expect(JSON.stringify(effetsPoses)).not.toContain("serve");
  });
  it("ses Dominations dépensées, le personnage empoigné par un Tentacule : Dévorer les souvenirs", async () => {
    lignes = [pj(), { ...aboleth(), resources_used: { "dominate-mind": 2 } } as Ligne];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("l'aboleth utilise Consume Memories");
  });
  it("l'aboleth tombé : la Domination prend fin", async () => {
    const domine = { ...pj(), id: "p-garde", entity_id: null, label: "le garde", is_ally: false } as unknown as Ligne;
    lignes = [pj(), domine];
    const { effetDeDomination } = await import("@/src/core/rules/declencheursDeMonstre");
    const { effectToRow } = await import("@/src/core/rules/durableEffects");
    const e = effetDeDomination({ nom: "Dominate Mind (2/Day)", ability: "wis", dc: 16, portee: 9 }, { cle: "dominate-mind", porteur: "participant:p-garde", source: "participant:p-abo", round: 1 });
    effetsEnBase = [{ ...effectToRow(e, "dominate-mind"), id: "e-dom", entity_id: null, combat_participant_id: "p-garde" } as never];
    await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" });
    expect(expirations).toContainEqual([{ kind: "game_event", event: "dies", subject: "participant:p-abo" }]);
  });
});

describe("V4-184 — la Métamorphose des fiélons et la Hantise de la guenaude nocturne", () => {
  it("le diablotin fuit en corbeau, sa forme marquée", async () => {
    testes = [];
    modDeMoral = -20;
    but = "survivre";
    zone = "near";
    effetsAppliques = [];
    lignes = [pj(), { id: "p-diab", entity_id: "diablotin", label: "le diablotin", is_ally: false, initiative: 10, display_order: 1, hp_current: 5, hp_max: 21, ac: 13, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    zone = "engaged";
    expect(faits).toContain("prend la forme d'un corbeau (Shape-Shift, vol 18 m) et s'enfuit.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-diab", key: "forme:raven" });
  });
  it("la guenaude nocturne qui fuit hantera le sommeil du personnage", async () => {
    testes = [];
    modDeMoral = -20;
    but = "survivre";
    zone = "near";
    scenesEcrites.length = 0;
    lignes = [pj(), { id: "p-guen", entity_id: "guenaude", label: "la guenaude", is_ally: false, initiative: 10, display_order: 1, hp_current: 20, hp_max: 112, ac: 17, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    zone = "engaged";
    expect(faits).toContain("la guenaude");
    expect(faits).toContain("s'enfuit.");
    expect(scenesEcrites.at(-1)?.hantises).toEqual({ pj: [{ entityId: "guenaude", nom: "la guenaude", dc: 14 }] });
  });
});

FICHES.loupGarou = {
  __v: 1, size: "Medium or Small", creature_type: "Monstrosity", ac: { value: 15 }, hp: { value: 71 }, speed: "30 ft., 40 ft. (wolf form only)",
  abilities: { str: 15, dex: 14, con: 14, int: 10, wis: 11, cha: 10 }, traits: [],
  actions: [
    { name: "Multiattack", text: "The werewolf makes two attacks, using Scratch or Longbow in any combination. It can replace one attack with a Bite attack." },
    { name: "Bite (Wolf or Hybrid Form Only)", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 12 (2d8 + 3) Piercing damage." },
    { name: "Scratch", text: "Melee Attack Roll: +5, reach 5 ft. Hit: 10 (2d6 + 3) Slashing damage." },
    { name: "Longbow (Humanoid or Hybrid Form Only)", text: "Ranged Attack Roll: +4, range 150/600 ft. Hit: 11 (2d8 + 2) Piercing damage." },
    { name: "Shape-Shift", text: "The werewolf shape-shifts into a Large wolf-humanoid hybrid form or a Medium wolf, or it returns to its true humanoid form. Its game statistics, other than its size, are the same in each form.", play: { cost: "bonus" } },
  ],
  reactions: [], legendary_actions: [],
};
FICHES.hydre = {
  __v: 1, size: "Huge", creature_type: "Monstrosity", ac: { value: 15 }, hp: { value: 184 }, speed: "40 ft., Swim 40 ft.",
  abilities: { str: 20, dex: 12, con: 20, int: 2, wis: 10, cha: 7 },
  traits: [
    {
      name: "Multiple Heads",
      text: "The hydra has five heads. Whenever the hydra takes 25 damage or more on a single turn, one of its heads dies. The hydra dies if all its heads are dead. At the end of each of its turns when it has at least one living head, the hydra grows two heads for each of its heads that died since its last turn, unless it has taken Fire damage since its last turn. The hydra regains 20 Hit Points when it grows new heads.",
    },
  ],
  actions: [
    { name: "Multiattack", text: "The hydra makes as many Bite attacks as it has heads." },
    { name: "Bite", text: "Melee Attack Roll: +8, reach 10 ft. Hit: 10 (1d10 + 5) Piercing damage." },
  ],
  reactions: [], legendary_actions: [],
};

describe("V4-184 — les lycanthropes prennent leur forme hybride", () => {
  it("le loup-garou se change en hybride (action bonus, taille Grande) puis mord et griffe", async () => {
    effetsAppliques = [];
    lignes = [pj(), { id: "p-loup", entity_id: "loupGarou", label: "le loup-garou", is_ally: false, initiative: 10, display_order: 1, hp_current: 71, hp_max: 71, ac: 15, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le loup-garou prend sa forme hybride (Shape-Shift, action bonus) : taille grande.");
    expect(faits).toContain("Bite");
    expect(faits).toContain("Scratch");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-loup", key: "forme:hybrid" });
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-loup", key: "taille:large" });
  });
  it("déjà hybride, il ne se change pas une seconde fois", async () => {
    lignes = [pj(), { id: "p-loup", entity_id: "loupGarou", label: "le loup-garou", is_ally: false, initiative: 10, display_order: 1, hp_current: 71, hp_max: 71, ac: 15, conditions: ["forme:hybrid", "taille:large"], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("forme hybride");
  });
});

describe("V4-184 — les têtes de l'hydre", () => {
  it("72 dégâts au tour du personnage tuent une tête : 4 morsures, puis 2 têtes repoussent et 20 PV", async () => {
    effetsAppliques = [];
    lignes = [pj(), { id: "p-hyd", entity_id: "hydre", label: "l'hydre", is_ally: false, initiative: 10, display_order: 1, hp_current: 100, hp_max: 172, ac: 15, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("Une tête de l'hydre meurt (25 dégâts ou plus ce tour) : 4 têtes restent.");
    expect(faits.match(/Bite/g)?.length).toBe(4);
    expect(faits).toContain("2 têtes repoussent à l'hydre, qui en compte 6 et regagne 20 PV.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-hyd", key: "tetes:6:0:120" });
  });
  it("le feu subi depuis son dernier tour empêche la repousse", async () => {
    effetsAppliques = [];
    lignes = [pj(), { id: "p-hyd", entity_id: "hydre", label: "l'hydre", is_ally: false, initiative: 10, display_order: 1, hp_current: 100, hp_max: 172, ac: 15, conditions: ["subi:fire"], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("Le feu empêche les têtes de l'hydre de repousser.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-hyd", key: "tetes:4:0:100" });
  });
});

FICHES.ame = {
  __v: 1, size: "Medium", creature_type: "Undead", ac: { value: 13 }, hp: { value: 67 }, speed: "5 ft., Fly 60 ft. (hover)",
  abilities: { str: 6, dex: 16, con: 16, int: 12, wis: 14, cha: 15 }, traits: [],
  actions: [{ name: "Life Drain", text: "Melee Attack Roll: +6, reach 5 ft. Hit: 21 (4d8 + 3) Necrotic damage. If the target is a creature, its Hit Point maximum decreases by an amount equal to the damage taken." }],
  reactions: [], legendary_actions: [],
};
FICHES.vampire = {
  __v: 1, size: "Medium or Small", creature_type: "Undead", ac: { value: 16 }, hp: { value: 195 }, speed: "40 ft., Climb 40 ft.",
  abilities: { str: 18, dex: 18, con: 18, int: 17, wis: 15, cha: 18 }, traits: [],
  actions: [
    { name: "Multiattack (Vampire Form Only)", text: "The vampire makes two Grave Strike attacks and uses Bite." },
    { name: "Grave Strike (Vampire Form Only)", text: "Melee Attack Roll: +9, reach 5 ft. Hit: 8 (1d8 + 4) Bludgeoning damage plus 7 (2d6) Necrotic damage. If the target is a Large or smaller creature, it has the Grappled condition (escape DC 14) from one of two hands." },
    {
      name: "Bite (Bat or Vampire Form Only)",
      text: "Constitution Saving Throw: DC 17, one creature within 5 feet that is willing or that has the Grappled, Incapacitated, or Restrained condition. Failure: 6 (1d4 + 4) Piercing damage plus 13 (3d8) Necrotic damage. The target's Hit Point maximum decreases by an amount equal to the Necrotic damage taken, and the vampire regains Hit Points equal to that amount.",
    },
  ],
  reactions: [], legendary_actions: [],
};

describe("V4-184 — le maximum de PV qui baisse (Drain de vie, Morsure du vampire)", () => {
  it("le Drain de vie de l'âme-en-peine baisse le maximum du personnage d'autant que les dégâts, jusqu'au repos long", async () => {
    lignes = [pj(), { id: "p-ame", entity_id: "ame", label: "l'âme-en-peine", is_ally: false, initiative: 10, display_order: 1, hp_current: 67, hp_max: 67, ac: 13, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    const m = /Le maximum de points de vie d'Ysolde baisse de (\d+) \(Life Drain\) : (\d+), jusqu'à son prochain repos long\./.exec(faits);
    expect(m).not.toBeNull();
    expect(Number(m![1]) + Number(m![2])).toBe(60);
    const pose = effetsPoses.find((e) => JSON.stringify(e).includes("hp.max"));
    expect(pose?.bearer).toEqual({ entityId: "pj" });
    expect(ecrits).toContainEqual({ id: "p-pj", patch: { hpMax: Number(m![2]) } });
  });
  it("le vampire empoigne de ses Frappes, puis mord sa proie : le nécrotique baisse le maximum et le soigne", async () => {
    lignes = [{ ...pj(), hp_current: 200, hp_max: 200 }, { id: "p-vamp", entity_id: "vampire", label: "le vampire", is_ally: false, initiative: 10, display_order: 1, hp_current: 150, hp_max: 195, ac: 16, conditions: [], pos_x: null, pos_y: null }];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("Grave Strike");
    expect(faits).toContain("Bite");
    expect(faits).toMatch(/Le maximum de points de vie d'Ysolde baisse de \d+ \(Bite\)/);
    expect(faits).toContain("le vampire utilise Bite (dégâts :");
    expect(faits).toContain("perforants et nécrotiques");
    expect(faits).toMatch(/le vampire regagne \d+ PV\./);
  });

  it("Fuite brumeuse : le vampire tombé à 0 PV se fait brume et quitte le combat, une seule fois", async () => {
    FICHES.vampireBrume = {
      ...(FICHES.vampire as object),
      traits: [{ name: "Misty Escape", text: "If the vampire drops to 0 Hit Points outside its resting place, the vampire uses Shape-Shift to become mist (no action required). If it can't use ShapeShift, it is destroyed." }],
      actions: [...(FICHES.vampire as { actions: object[] }).actions, { name: "Shape-Shift", text: "If the vampire isn't in sunlight or running water, it shape-shifts into a Tiny bat (Speed 5 ft., Fly Speed 30 ft.) or a Medium cloud of mist (Speed 5 ft., Fly Speed 20 ft. [hover]), or it returns to its vampire form.", play: { cost: "bonus" } }],
    };
    const vamp: Ligne = { id: "p-vamp", entity_id: "vampireBrume", label: "le vampire", is_ally: false, initiative: 10, display_order: 1, hp_current: 0, hp_max: 195, ac: 16, conditions: [], pos_x: null, pos_y: null };
    lignes = [pj(), vamp];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le vampire tombe à 0 point de vie, mais se dissout en brume (Misty Escape) et s'échappe vers son lieu de repos : il quitte le combat.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-vamp", key: "forme:mist" });
    lignes = [pj(), { ...vamp, conditions: ["forme:mist", "taille:medium"] }];
    expect((await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ")).not.toContain("brume");
  });

  it("V4-224 : en plein soleil, pas de Métamorphose : la Fuite brumeuse le laisse détruit", async () => {
    soleil = true;
    const vamp: Ligne = { id: "p-vamp", entity_id: "vampireBrume", label: "le vampire", is_ally: false, initiative: 10, display_order: 1, hp_current: 0, hp_max: 195, ac: 16, conditions: [], pos_x: null, pos_y: null };
    lignes = [pj(), vamp];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    soleil = false;
    expect(faits).toContain("le vampire tombe à 0 point de vie en plein soleil : il ne peut pas se dissoudre en brume (Misty Escape), et il est détruit.");
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-vamp", key: "dead" });
    expect(effetsAppliques).not.toContainEqual({ action: "apply_condition", who: "participant:p-vamp", key: "forme:mist" });
  });

  it("V4-224 : dans l'eau (sa marque), pas de Métamorphose non plus : détruit", async () => {
    const { MARQUE_SOUS_L_EAU } = await import("@/src/core/rules/combatsParticuliers");
    const vamp: Ligne = { id: "p-vamp", entity_id: "vampireBrume", label: "le vampire", is_ally: false, initiative: 10, display_order: 1, hp_current: 0, hp_max: 195, ac: 16, conditions: [MARQUE_SOUS_L_EAU], pos_x: null, pos_y: null };
    lignes = [pj(), vamp];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le vampire tombe à 0 point de vie dans l'eau : il ne peut pas se dissoudre en brume (Misty Escape), et il est détruit.");
  });
});

vi.mock("@/src/server/repos/campaigns", async (orig) => ({ ...(await orig<object>()), getCampaignById: async () => ({ id: "camp", ruleset_id: "rs" }) }));
vi.mock("@/src/server/services/rules", async (orig) => ({
  ...(await orig<object>()),
  resolveEntryBlocksInRuleset: async (_s: unknown, _r: string, cle: string) =>
    cle === "specter"
      ? {
          name: "Specter",
          blocksByType: new Map<string, unknown>([
            ["stat_block", { size: "Medium", creature_type: "Undead", armor_class: 12, hit_points: 22, hit_dice: "5d8", speed: { walk: { value: 9, unit: "m" } }, abilities: { str: 1, dex: 14, con: 11, int: 10, wis: 10, cha: 11 }, challenge_rating: 1, proficiency_bonus: 2 }],
            ["actions", { actions: [{ name: "Life Drain", description: "Melee Attack Roll: +4, reach 5 ft. Hit: 7 (2d6) Necrotic damage. If the target is a creature, its Hit Point maximum decreases by an amount equal to the damage taken." }] }],
          ]),
        }
      : cle === "werebear"
        ? {
            name: "Werebear",
            blocksByType: new Map<string, unknown>([
              ["stat_block", { size: "Medium", creature_type: "Monstrosity", armor_class: 15, hit_points: 135, hit_dice: "18d8", speed: { walk: { value: 9, unit: "m" } }, abilities: { str: 19, dex: 10, con: 17, int: 11, wis: 12, cha: 12 }, challenge_rating: 5, proficiency_bonus: 3 }],
              ["actions", { actions: [{ name: "Handaxe", description: "Melee Attack Roll: +7, reach 5 ft. Hit: 10 (1d6 + 4) Slashing damage." }] }],
            ]),
          }
        : null,
}));
FICHES.ameSpectre = {
  ...(FICHES.ame as Record<string, unknown>),
  actions: [
    { name: "Life Drain", text: "Melee Attack Roll: +6, reach 5 ft. Hit: 21 (4d8 + 3) Necrotic damage. If the target is a creature, its Hit Point maximum decreases by an amount equal to the damage taken." },
    { name: "Create Specter", text: "The wraith targets a Humanoid corpse within 10 feet of itself that has been dead for no longer than 1 minute. The target's spirit rises as a Specter in the space of its corpse or in the nearest unoccupied space. The specter is under the wraith's control. The wraith can have no more than seven specters under its control at a time." },
  ],
};
FICHES.garde = { ...(FICHES.pretre as Record<string, unknown>), creature_type: "Humanoid" };

describe("V4-184 — la Création de spectre de l'âme-en-peine", () => {
  const UUID = "00000000-0000-4000-8000-000000000001";
  it("lève le garde tombé il y a un round : un spectre de son camp, qui frappe aussitôt le personnage", async () => {
    idDuCombat = UUID;
    effetsAppliques = [];
    lignes = [
      pj(),
      { id: "p-ame", entity_id: "ameSpectre", label: "l'âme-en-peine", is_ally: false, initiative: 10, display_order: 1, hp_current: 67, hp_max: 67, ac: 13, conditions: [], pos_x: null, pos_y: null },
      { id: "p-garde", entity_id: "garde", label: "le garde", is_ally: true, initiative: 5, display_order: 2, hp_current: 0, hp_max: 38, ac: 13, conditions: [], pos_x: null, pos_y: null, zero_hp_at: { combat: { id: UUID, round: 2 } } } as Ligne,
    ];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("l'âme-en-peine lève l'esprit de le garde (Create Specter) : spectre levé de le garde se dresse sur son cadavre");
    expect(inseres.at(-1)).toMatchObject({ entity_id: null, is_ally: false, hp_max: 22, ac: 12 });
    expect(faits).toMatch(/spectre levé de le garde attaque Ysolde avec Life Drain/);
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-garde", key: "spectre_leve" });
  });
  it("un corps tombé depuis plus d'une minute ne se lève pas", async () => {
    idDuCombat = UUID;
    lignes = [
      pj(),
      { id: "p-ame", entity_id: "ameSpectre", label: "l'âme-en-peine", is_ally: false, initiative: 10, display_order: 1, hp_current: 67, hp_max: 67, ac: 13, conditions: [], pos_x: null, pos_y: null },
      { id: "p-garde", entity_id: "garde", label: "le garde", is_ally: true, initiative: 5, display_order: 2, hp_current: 0, hp_max: 38, ac: 13, conditions: [], pos_x: null, pos_y: null, zero_hp_at: { time: { day: 1, hour: 11, minute: 0 } } } as Ligne,
    ];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("lève l'esprit");
  });
});

// V4-198 : le repos long des PNJ lit leur agenda complet.
vi.mock("@/src/server/repos/lifeAgenda", () => ({ listActiveAgenda: async () => [] }));

describe("V4-184 — la malédiction du lycanthrope sur le personnage", () => {
  const morsure = (dd: number) =>
    `Melee Attack Roll: +7, reach 5 ft. Hit: 17 (2d12 + 4) Piercing damage. If the target is a Humanoid, it is subjected to the following effect. Constitution Saving Throw: DC ${dd}. Failure: The target is cursed. If the cursed target drops to 0 Hit Points, it instead becomes a Werebear under the GM's control and has 10 Hit Points. Success: The target is immune to this werebear's curse for 24 hours.`;
  const ours = (dd: number) => {
    FICHES.oursGarou = {
      __v: 1, size: "Medium", creature_type: "Monstrosity", ac: { value: 15 }, hp: { value: 135 }, speed: "30 ft.",
      abilities: { str: 19, dex: 10, con: 17, int: 11, wis: 12, cha: 12 }, traits: [],
      actions: [{ name: "Bite", text: morsure(dd) }],
      reactions: [], legendary_actions: [],
    };
    return { id: "p-ours", entity_id: "oursGarou", label: "l'ours-garou", is_ally: false, initiative: 10, display_order: 1, hp_current: 135, hp_max: 135, ac: 15, conditions: [], pos_x: null, pos_y: null } as Ligne;
  };

  it("sauvegarde ratée : la malédiction gagne le personnage, un effet qui dure étiqueté curse", async () => {
    effetsPoses.length = 0;
    lignes = [pj(), ours(30)];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("La malédiction de l'ours-garou gagne Ysolde (sauvegarde de Constitution : 10 (dé : 10) contre DD 30)");
    expect(effetsPoses).toContainEqual(expect.objectContaining({ bearer: { entityId: "pj" }, payload: expect.objectContaining({ tags: ["curse"] }) }));
  });

  it("sauvegarde réussie : immunisé contre la malédiction de cet ours-garou", async () => {
    effetsPoses.length = 0;
    effetsAppliques = [];
    lignes = [pj(), ours(5)];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("Ysolde résiste à la malédiction de l'ours-garou");
    expect(effetsPoses).toHaveLength(0);
    expect(effetsAppliques).toContainEqual({ action: "apply_condition", who: "participant:p-pj", key: "immunise:lycanthropie:werebear:p-ours" });
  });

  it("déjà maudit, il tombe à 0 PV : il devient lycanthrope et sa partie s'arrête (trois échecs)", async () => {
    effetsPoses.length = 0;
    changementsDuPj.length = 0;
    etatDuPj = { concentration: null, hp: 5, death_saves: { success: 0, fail: 0 } };
    const { effetDeMalediction } = await import("@/src/core/rules/maledictionDuLycanthrope");
    const maudit = effetDeMalediction({ devient: "Werebear", nom: "Malédiction du lycanthrope (l'ours-garou)", porteur: "pj", source: "participant:p-autre", round: 1 });
    effetsEnBase = [{ ...effectToRow(maudit, maudit.effectId), id: "e-maudit", entity_id: "pj", combat_participant_id: null } as never];
    lignes = [{ ...pj(), hp_current: 5 }, ours(30)];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("Ysolde ne tombe pas : la malédiction de l'ours-garou l'emporte");
    expect(changementsDuPj).toContainEqual({ death_saves: { success: 0, fail: 3 } });
    expect(effetsPoses).toHaveLength(0);
  });
});

describe("V4-224 — les réactions d'un PNJ contre l'attaque d'un autre PNJ", () => {
  const PARADE = "Trigger: The knight is hit by a melee attack roll while holding a weapon. Response: The knight adds 2 to its AC against that attack, possibly causing it to miss.";
  const DETOUR = "Trigger: A creature the goblin can see makes an attack roll against it. Response: The goblin chooses a Small or Medium ally within 5 feet of itself. The goblin and that ally swap places, and the ally becomes the target of the attack instead.";
  const DEVIER = "Trigger: The giant is hit by a ranged attack roll and takes Bludgeoning, Piercing, or Slashing damage from it. Response: The giant reduces the damage it takes from the attack by 11 (1d10 + 6). If that damage is reduced to 0, the giant can redirect some of the attack's force. Dexterity Saving Throw: DC 17, one creature the giant can see within 60 feet. Failure: 11 (1d10 + 6) Force damage.";
  const ennemi = (id: string, label: string, ac: number, reactions: { name: string; text: string }[], p: Partial<Ligne> = {}): Ligne => {
    FICHES[id] = {
      __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: ac }, hp: { value: 40 }, speed: "9 m",
      abilities: { str: 14, dex: 10, con: 12, int: 10, wis: 10, cha: 10 }, traits: [],
      actions: [{ name: "Scimitar", text: "Melee Attack Roll: +4, reach 5 ft. Hit: 5 (1d6 + 2) Slashing damage." }],
      reactions, legendary_actions: [],
    };
    return { id: `p-${id}`, entity_id: id, label, is_ally: false, initiative: 5, display_order: 2, hp_current: 40, hp_max: 40, ac, conditions: [], pos_x: null, pos_y: null, ...p };
  };
  const allie = (actions: { name: string; text: string }[]): Ligne => {
    FICHES.ecuyer = {
      __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 14 }, hp: { value: 30 }, speed: "9 m",
      abilities: { str: 14, dex: 14, con: 12, int: 10, wis: 10, cha: 10 }, traits: [], actions, reactions: [], legendary_actions: [],
    };
    return { id: "p-ecuyer", entity_id: "ecuyer", label: "l'écuyer", is_ally: true, initiative: 15, display_order: 1, hp_current: 30, hp_max: 30, ac: 14, conditions: [], pos_x: null, pos_y: null };
  };
  const epee = [{ name: "Longsword", text: "Melee Attack Roll: +6, reach 5 ft. Hit: 7 (1d8 + 3) Slashing damage." }];

  it("la Parade du chevalier fait rater le coup de l'écuyer (16 contre CA 15 + 2)", async () => {
    lignes = [pj(), allie(epee), ennemi("chevalier", "le chevalier", 15, [{ name: "Parry", text: PARADE }])];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("l'écuyer attaque le chevalier avec Longsword : 16 (dé : 10) contre CA 15 — paré : le chevalier réagit (Parry : CA 17).");
    expect(effetsAppliques.some((e) => e.action === "deal_damage" && e.who === "participant:p-chevalier")).toBe(false);
  });

  it("le chef gobelin détourne l'attaque de l'écuyer sur un allié, le même jet relu contre lui", async () => {
    lignes = [pj(), allie(epee), ennemi("chef", "le chef gobelin", 15, [{ name: "Redirect Attack", text: DETOUR }]), ennemi("sbire", "le sbire", 12, [], { hp_current: 30, display_order: 3 })];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le chef gobelin réagit (Redirect Attack) : le sbire prend sa place et devient la cible.");
    expect(faits).toContain("l'écuyer attaque le sbire avec Longsword : 16 (dé : 10) contre CA 12 — touché");
    expect(effetsAppliques).toContainEqual(expect.objectContaining({ action: "deal_damage", who: "participant:p-sbire" }));
  });

  it("le géant de pierre dévie la flèche de l'écuyer et renvoie la force du coup", async () => {
    lignes = [pj(), allie([{ name: "Longbow", text: "Ranged Attack Roll: +6, range 150/600 ft. Hit: 7 (1d8 + 3) Piercing damage." }]), ennemi("geant", "le géant", 12, [{ name: "Deflect Missile (Recharge 5-6)", text: DEVIER }])];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("le géant réagit (Deflect Missile) : il dévie le projectile, les dégâts baissent de 16 (13 → 0).");
    expect(faits).toContain("Il renvoie la force du coup sur l'écuyer (sauvegarde de Dextérité : 12 (dé : 10) contre DD 17) : ratée, 16 dégâts de force.");
    expect(effetsAppliques).toContainEqual(expect.objectContaining({ action: "deal_damage", who: "participant:p-ecuyer", amount: 16 }));
  });
});

describe("V4-224 — un compagnon maudit par un lycanthrope", () => {
  const morsure = (dd: number) =>
    `Melee Attack Roll: +7, reach 5 ft. Hit: 17 (2d12 + 4) Piercing damage. If the target is a Humanoid, it is subjected to the following effect. Constitution Saving Throw: DC ${dd}. Failure: The target is cursed. If the cursed target drops to 0 Hit Points, it instead becomes a Werebear under the GM's control and has 10 Hit Points. Success: The target is immune to this werebear's curse for 24 hours.`;
  const ours = (dd: number): Ligne => {
    FICHES.oursGarou = {
      __v: 1, size: "Medium", creature_type: "Monstrosity", ac: { value: 15 }, hp: { value: 135 }, speed: "30 ft.",
      abilities: { str: 19, dex: 10, con: 17, int: 11, wis: 12, cha: 12 }, traits: [],
      actions: [{ name: "Bite", text: morsure(dd) }],
      reactions: [], legendary_actions: [],
    };
    return { id: "p-ours", entity_id: "oursGarou", label: "l'ours-garou", is_ally: false, initiative: 10, display_order: 2, hp_current: 135, hp_max: 135, ac: 15, conditions: [], pos_x: null, pos_y: null };
  };
  const ecuyer = (pv: number): Ligne => {
    FICHES.ecuyer = {
      __v: 1, size: "Medium", creature_type: "Humanoid", ac: { value: 14 }, hp: { value: 30 }, speed: "9 m",
      abilities: { str: 14, dex: 14, con: 12, int: 10, wis: 10, cha: 10 }, traits: [], actions: [{ name: "Longsword", text: "Melee Attack Roll: +6, reach 5 ft. Hit: 7 (1d8 + 3) Slashing damage." }], reactions: [], legendary_actions: [],
    };
    return { id: "p-ecuyer", entity_id: "ecuyer", label: "l'écuyer", is_ally: true, initiative: 5, display_order: 1, hp_current: pv, hp_max: 30, ac: 14, conditions: [], pos_x: null, pos_y: null };
  };

  it("la Morsure maudit l'écuyer : l'effet sur son entité", async () => {
    modDeMoral = 20;
    etatDuPj = { concentration: null, hp: { current: 0, max: 60, temp: 0 }, death_saves: { success: 3, fail: 0 } };
    lignes = [{ ...pj(["unconscious"]), hp_current: 0 }, ecuyer(30), ours(30)];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).toContain("La malédiction de l'ours-garou gagne l'écuyer");
    expect(effetsPoses).toContainEqual(expect.objectContaining({ bearer: { entityId: "ecuyer" }, payload: expect.objectContaining({ tags: ["curse"] }) }));
  });

  it("déjà maudit, il tombe à 0 PV : une ligne du lycanthrope du ruleset prend sa place, à 10 PV, dans l'autre camp", async () => {
    const { effetDeMalediction } = await import("@/src/core/rules/maledictionDuLycanthrope");
    const maudit = effetDeMalediction({ devient: "Werebear", nom: "Malédiction du lycanthrope (l'ours-garou)", porteur: "ecuyer", source: "participant:p-autre", round: 1 });
    effetsEnBase = [{ ...effectToRow(maudit, maudit.effectId), id: "e-maudit", entity_id: "ecuyer", combat_participant_id: null } as never];
    modDeMoral = 20;
    etatDuPj = { concentration: null, hp: { current: 0, max: 60, temp: 0 }, death_saves: { success: 3, fail: 0 } };
    lignes = [{ ...pj(["unconscious"]), hp_current: 0 }, ecuyer(5), ours(30)];
    const faits = (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
    expect(faits).not.toContain("gagne l'écuyer");
    expect(faits).toContain("l'écuyer ne tombe pas");
    expect(faits).toContain("sa ligne « l'écuyer (lycanthrope) »");
    expect(inseres).toContainEqual(expect.objectContaining({ label: "l'écuyer (lycanthrope)", hp_current: 10, hp_max: 135, ac: 15, is_ally: false }));
    expect(ecrits).toContainEqual({ id: "p-ecuyer", patch: { position: null } });
    expect(ecrits).not.toContainEqual({ id: "p-ecuyer", patch: expect.objectContaining({ hpCurrent: 10 }) });
  });
});

describe("V4-78 — les bêtes de la contrée au combat", () => {
  const cerf = (pv: number): Ligne => ({ id: "p-cerf", entity_id: "pouding", label: "Cerf", is_ally: false, initiative: 10, display_order: 1, hp_current: pv, hp_max: 4, ac: 13, conditions: [], pos_x: null, pos_y: null });
  const tour = async () => (await jouerTourDesPnj(supabase, { campaignId: "camp", callerId: "u", pcEntityId: "pj" })).join(" ");
  beforeEach(() => {
    but = "survivre";
    proie = true;
    zone = "near";
    betes = { contree: "s1", joursParAn: 365, creatures: [{ entityId: "pouding", espece: "deer" }] };
  });

  it("un gibier indemne détale à son tour au lieu de se battre", async () => {
    lignes = [pj(), cerf(4)];
    const faits = await tour();
    expect(faits).toContain("Cerf prend peur");
    expect(faits).not.toContain("attaque Ysolde");
    expect(faits).not.toContain("À dépecer");
  });

  it("abattu, il laisse une carcasse", async () => {
    lignes = [pj(), cerf(0)];
    expect(await tour()).toContain("À dépecer sur place, une heure de travail : cerf.");
  });
});
