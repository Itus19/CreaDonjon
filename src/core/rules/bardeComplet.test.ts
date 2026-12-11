import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Rng } from "../dice/rng";
import { validateBlockData } from "../schemas/rule-blocks/blocks";
import { zActivationBlockData, zRuleResourcesBlockData, type Activation } from "../schemas/rule-blocks/playable";
import { budgetDeSortsDeClasse, listesDuBudget } from "./budgetSorts";
import { coverageOf, playedByEngineCode } from "./coverage";
import { applyRollOperations, eligibleReactions, stillFailed, EMPTY_TURN_USAGE, type PendingRoll, type ReactionCandidate } from "./rollWindow";
import { characterSheet, type ResolvedRuleset } from "./sheet";
import type { TriggerActorState, TriggerContext } from "./triggers";

/**
 * V4-145 — le barde complet : les règles saisies à la main se lisent comme le
 * moteur les lira après l'import (`ingest-srd.ts`), et font ce que dit le SRD 5.2.1.
 */

const lire = (fichier: string) => JSON.parse(readFileSync(resolve(process.cwd(), `data/srd/${fichier}`), "utf-8")) as Record<string, Record<string, unknown>>;
const PLAYABLE = lire("playable-2024.json");
const CHOICES = lire("choices-2024.json");
const GRANTED = lire("granted-spells-2024.json");

const bloc = (cle: string) => zActivationBlockData.parse((PLAYABLE[cle] as { activation: unknown }).activation);
const act = (cle: string, id: string): Activation => bloc(cle).activations.find((a) => a.id === id)!;
const ressources = (cle: string) => zRuleResourcesBlockData.parse((PLAYABLE[cle] as { resources: unknown }).resources).resources;

function des(...valeurs: number[]): Rng {
  let i = 0;
  return { nextInt: () => valeurs[i++] ?? 0 };
}
const acteur = (numbers: Record<string, number> = {}, conditions: string[] = []): TriggerActorState => ({ numbers, conditions, features: [] }) as unknown as TriggerActorState;
// Barde de niveau 14 : le dé d'inspiration est un d10.
const NOMBRES_BARDE = { "class.level": 14, "ability.cha": 4 };
const ctx: TriggerContext = { actors: { barde: acteur(NOMBRES_BARDE), allie: acteur(), ogre: acteur() } };
const equipes = { barde: "pj", allie: "pj", ogre: "monstres" };
const INSPIRATION = [{ key: "bardic-inspiration", max: 4 }];
const candidat = (cle: string, a: Activation, used: Record<string, number> = {}): ReactionCandidate => ({
  actorId: "barde", ruleKey: cle, activation: a, resources: INSPIRATION, used, usage: EMPTY_TURN_USAGE, ownTurnIndex: 0,
});
const jet = (p: Partial<PendingRoll>): PendingRoll => ({ kind: "check", roller: "barde", target: null, natural: 8, total: 12, critRange: 20, ac: null, dc: 15, acBonus: 0, damage: null, ...p });
const eligibles = (roll: PendingRoll, c: ReactionCandidate[]) => eligibleReactions({ roll, candidates: c, ctx, teams: equipes, stamp: "1:1", rng: des() }).choices;

describe("les fiches de règle du barde se lisent ; chaque lacune restante nomme son ticket", () => {
  it("Inspiration bardique et Contre-charme : plus de lacune ; Mots cinglants : le test d'un monstre à la table, V4-156", () => {
    expect(PLAYABLE["bard-bardic-inspiration"]!.coverage).toBeUndefined();
    expect(PLAYABLE["bard-countercharm"]!.coverage).toBeUndefined();
    const gaps = (PLAYABLE["lore-cutting-words"]!.coverage as { gaps: { missing: string }[] }).gaps;
    expect(gaps.every((g) => g.missing.includes("V4-156"))).toBe(true);
    for (const a of bloc("lore-cutting-words").activations) expect(a.trigger).toMatchObject({ subject: "enemy", sees_roller: true, range: { value: 18 } });
    expect(act("lore-cutting-words", "cutting-words-check").trigger).toMatchObject({ roll: "check", when: "succeeded" });
  });

  it("Source d'inspiration : la même clé, rendue au repos court, regagnée par un emplacement de niveau 1 ou plus", () => {
    expect(ressources("bard-font-of-inspiration")).toEqual([expect.objectContaining({ key: "bardic-inspiration", recharge: "short_rest", regain: { kind: "slot", min_level: 1 } })]);
  });

  it("Expertise (2 puis 9), Maîtrises supplémentaires (3 compétences) : des choix", () => {
    expect(validateBlockData("choices", { grants: CHOICES["bard-expertise"]!.grants })).toMatchObject({ grants: [{ count: 2, from: { expertise: true } }, { count: 2, at_level: 9 }] });
    expect(validateBlockData("choices", { grants: CHOICES["lore-bonus-proficiencies"]!.grants })).toMatchObject({ grants: [{ count: 3, from: { kind: "skill" } }] });
  });

  it("Verbe de la création : les deux mots de pouvoir toujours préparés au niveau 20 ; la seconde cible reste une lacune nommée", () => {
    expect(validateBlockData("granted_spells", { spells: GRANTED["bard-words-of-creation"]!.spells })).toMatchObject({
      spells: [{ key: "power-word-heal", at_level: 20, always_prepared: true }, { key: "power-word-kill", at_level: 20, always_prepared: true }],
    });
    const gaps = (PLAYABLE["bard-words-of-creation"]!.coverage as { gaps: { text: string; missing: string }[] }).gaps;
    expect(gaps).toHaveLength(1);
    expect(gaps[0]!.missing).toContain("V4-151");
  });

  it("Incantation et Secrets magiques sont joués en code ; une fiche sans brique ni lacune le devient", () => {
    expect(playedByEngineCode("bard-spellcasting")).toBe(true);
    expect(playedByEngineCode("bard-magical-secrets")).toBe(true);
    expect(coverageOf({ category: "feature", blockTypes: ["activation"], gaps: [] }).state).toBe("playable");
  });
});

describe("Compétence hors pair (Savoir 14)", () => {
  const test = act("lore-peerless-skill", "peerless-skill-check");
  const attaque = act("lore-peerless-skill", "peerless-skill-attack");

  it("proposée sur son propre test ou sa propre attaque ratés, pas sur une sauvegarde ni un jet réussi", () => {
    expect(eligibles(jet({}), [candidat("lore-peerless-skill", test)])).toHaveLength(1);
    expect(eligibles(jet({ kind: "attack", target: "ogre", ac: 15, dc: null }), [candidat("lore-peerless-skill", attaque)])).toHaveLength(1);
    expect(eligibles(jet({ kind: "save" }), [candidat("lore-peerless-skill", test), candidat("lore-peerless-skill", attaque)])).toEqual([]);
    expect(eligibles(jet({ total: 16 }), [candidat("lore-peerless-skill", test)])).toEqual([]);
    // Plus d'Inspiration : rien.
    expect(eligibles(jet({}), [candidat("lore-peerless-skill", test, { "bardic-inspiration": 4 })])).toEqual([]);
  });

  it("le d10 du barde de niveau 14 s'ajoute ; rate encore : l'utilisation est rendue (refund_if_failed)", () => {
    expect(test.refund_if_failed).toBe(true);
    const reussi = applyRollOperations(jet({}), [{ actorId: "barde", operations: test.roll_operations!, numbers: NOMBRES_BARDE }], des(4)).roll;
    expect(reussi.total).toBe(17);
    expect(stillFailed(reussi)).toBe(false);
    const rate = applyRollOperations(jet({}), [{ actorId: "barde", operations: test.roll_operations!, numbers: NOMBRES_BARDE }], des(1)).roll;
    expect(stillFailed(rate)).toBe(true);
  });
});

describe("Mots cinglants (Savoir 3) sur un test réussi", () => {
  const motsTest = act("lore-cutting-words", "cutting-words-check");

  it("le test réussi d'un ogre vu : proposés ; le d10 retiré peut le faire rater", () => {
    const sienne = jet({ roller: "ogre", total: 16 });
    expect(eligibles(sienne, [candidat("lore-cutting-words", motsTest)])).toHaveLength(1);
    const apres = applyRollOperations(sienne, [{ actorId: "barde", operations: motsTest.roll_operations!, numbers: NOMBRES_BARDE }], des(4)).roll;
    expect(apres.total).toBe(11);
    expect(stillFailed(apres)).toBe(true);
  });

  it("un ogre Invisible n'est pas vu : rien n'est proposé", () => {
    const invisible: TriggerContext = { actors: { ...ctx.actors, ogre: acteur({}, ["invisible"]) } };
    expect(eligibleReactions({ roll: jet({ roller: "ogre", total: 16 }), candidates: [candidat("lore-cutting-words", motsTest)], ctx: invisible, teams: equipes, stamp: "1:1", rng: des() }).choices).toEqual([]);
  });
});

describe("Contre-charme (Barde 7)", () => {
  const contre = act("bard-countercharm", "countercharm");
  const sauvegarde = (p: Partial<PendingRoll> = {}) => jet({ kind: "save", roller: "allie", natural: 4, total: 9, dc: 14, conditions: ["charmed"], ...p });

  it("la sauvegarde ratée d'un allié ou la sienne contre Charmé ou Effrayé : proposé, une Réaction ; contre le poison : non", () => {
    expect(contre.cost.action).toBe("reaction");
    expect(eligibles(sauvegarde(), [candidat("bard-countercharm", contre)])).toHaveLength(1);
    expect(eligibles(sauvegarde({ roller: "barde", conditions: ["frightened"] }), [candidat("bard-countercharm", contre)])).toHaveLength(1);
    expect(eligibles(sauvegarde({ conditions: ["poisoned"] }), [candidat("bard-countercharm", contre)])).toEqual([]);
  });

  it("la relance a l'Avantage : le meilleur des deux d20", () => {
    const { roll } = applyRollOperations(sauvegarde(), [{ actorId: "barde", operations: contre.roll_operations!, numbers: NOMBRES_BARDE }], des(1, 13));
    expect(roll.natural).toBe(14);
    expect(roll.total).toBe(19);
    expect(stillFailed(roll)).toBe(false);
  });
});

describe("Source d'inspiration sur la fiche calculée", () => {
  const ruleset: ResolvedRuleset = {
    classes: { bard: { key: "bard", label: "Barde", hitDie: 8, savingThrowProficiencies: ["dex", "cha"] } },
    features: {
      "bard-bardic-inspiration": { key: "bard-bardic-inspiration", label: "Inspiration bardique", source: "class:bard", modifiers: [], resources: ressources("bard-bardic-inspiration") },
      "bard-font-of-inspiration": { key: "bard-font-of-inspiration", label: "Source d'inspiration", source: "class:bard", modifiers: [], resources: ressources("bard-font-of-inspiration") },
    },
  };
  it("niveau 5 : Charisme +3, trois utilisations, au repos court, un emplacement en rend une", () => {
    const sheet = characterSheet({ species: "human", classes: [{ key: "bard", level: 5 }], abilities: { assigned: { str: 8, dex: 14, con: 12, int: 10, wis: 10, cha: 16 } }, featureKeys: ["bard-bardic-inspiration", "bard-font-of-inspiration"] }, ruleset, [], []);
    expect(sheet.resources).toEqual([expect.objectContaining({ key: "bardic-inspiration", max: 3, recharge: "short_rest", regain: { kind: "slot", min_level: 1 } })]);
  });
});

describe("Secrets magiques (Barde 10)", () => {
  const blocs = (niveau: number) => [
    { blockType: "spellcasting_progression", data: { ability: "cha", starts_at_level: 1, info: [] } },
    { blockType: "class_progression", data: { rows: [{ level: niveau, spellcasting_cantrips_known: 4, spellcasting_prepared_spells: 15, spellcasting_spell_slots_level_5: 2 }] } },
  ];
  const carac = { str: 8, dex: 14, con: 12, int: 10, wis: 10, cha: 18 };

  it("avant le niveau 10, la liste du barde seule ; dès le 10, celles du clerc, du druide et du magicien aussi", () => {
    expect(listesDuBudget(budgetDeSortsDeClasse("bard", "Barde", 9, carac, blocs(9))!)).toEqual(["bard"]);
    expect(listesDuBudget(budgetDeSortsDeClasse("bard", "Barde", 10, carac, blocs(10))!)).toEqual(["bard", "cleric", "druid", "wizard"]);
    // Une autre classe n'y gagne rien.
    expect(listesDuBudget(budgetDeSortsDeClasse("cleric", "Clerc", 10, carac, blocs(10))!)).toEqual(["cleric"]);
  });
});
