import type { Ability, DerivedSheet, Skill, SkillResult } from "./sheet";
import { combinerTous, type Avantage } from "./etats";
import { sensDuDangerJoue, totalIndomptable } from "./barbare";

/**
 * V4-130 — ce que la FICHE donne à un jet de test ou de sauvegarde du
 * personnage, au-delà de son bonus : l'avantage ou le désavantage de ses
 * règles (la Rage aux tests et sauvegardes de Force, Athlète accompli), le
 * Sens du danger (Dextérité, pas Neutralisé), et le plancher de Puissance
 * indomptable. Avant, seul le bonus était lu : l'avantage de la fiche ne
 * comptait qu'à l'initiative et à la concentration. Pur : les services du solo
 * et de la table l'appellent là où ils lancent le dé.
 */

type FicheDeJet = Pick<DerivedSheet, "savingThrows" | "abilityChecks" | "skills" | "dangerSense" | "indomitableMight" | "abilities">;

/** L'avantage qu'une sauvegarde reçoit de la fiche, les états du personnage connus (Sens du danger). */
export function avantageDeSauvegardeDeLaFiche(fiche: FicheDeJet, ability: Ability, conditions: readonly string[]): Avantage {
  const danger = sensDuDangerJoue({ sensDuDanger: fiche.dangerSense, caracteristique: ability, conditions }) ? "advantage" : "normal";
  return combinerTous(fiche.savingThrows[ability].rollState, danger);
}

/** L'avantage qu'un test de caractéristique ou de compétence reçoit de la fiche. */
export function avantageDeTestDeLaFiche(fiche: FicheDeJet, test: { kind: "ability"; key: Ability } | { kind: "skill"; key: Skill }): Avantage {
  return test.kind === "ability" ? fiche.abilityChecks[test.key].rollState : fiche.skills[test.key].rollState;
}

/**
 * V5-27 — ce que les dons, l'équipement et les effets ajoutent à une compétence
 * lancée par son nom : ce qui change TOUS les tests du SRD qu'elle couvre. Un
 * bonus à un seul de ses tests ne vaut que pour celui-là.
 */
export function supplementsDeLaCompetence(fiche: FicheDeJet, tests: readonly Skill[] = []): { chips: SkillResult["sources"]; dice: SkillResult["dice"]; avantage: Avantage } {
  const lus = tests.map((t) => fiche.skills[t]);
  const [premier, ...autres] = lus;
  if (!premier) return { chips: [], dice: [], avantage: "normal" };
  const partout = <T>(liste: (r: SkillResult) => readonly T[]): T[] => liste(premier).filter((x) => autres.every((r) => liste(r).some((y) => JSON.stringify(y) === JSON.stringify(x))));
  return {
    // Sans classes, la première source est le niveau de la compétence, déjà compté.
    chips: partout((r) => r.sources.slice(1)),
    dice: partout((r) => r.dice),
    avantage: autres.every((r) => r.rollState === premier.rollState) ? premier.rollState : "normal",
  };
}

/** La caractéristique d'un test de compétence telle que la fiche le fait (Savoir primal : la Force, pendant la Rage). */
function caracteristiqueDuTest(fiche: FicheDeJet, test: { kind: "ability"; key: Ability } | { kind: "skill"; key: Skill } | { kind: "save"; key: Ability }, gouvernante: Ability | null): Ability | null {
  if (test.kind !== "skill") return test.key;
  const sources = fiche.skills[test.key].sources;
  return sources.some((s) => s.label.includes("Savoir primal")) ? "str" : gouvernante;
}

/** Puissance indomptable : le total d'un test ou d'une sauvegarde de Force ne descend pas sous la valeur de Force. */
export function totalDeLaFiche(
  fiche: FicheDeJet,
  test: { kind: "ability"; key: Ability } | { kind: "skill"; key: Skill; ability: Ability } | { kind: "save"; key: Ability },
  total: number,
): number {
  const carac = caracteristiqueDuTest(fiche, test, test.kind === "skill" ? test.ability : null);
  return carac === "str" ? totalIndomptable(total, fiche.abilities.str.score, fiche.indomitableMight) : total;
}

/**
 * L'issue d'une sauvegarde selon les états (ratée d'office, avantage,
 * désavantage, ou rien), complétée par ce que la fiche donne : une sauvegarde
 * ratée d'office le reste ; sinon les deux se combinent (et s'annulent).
 */
export function issueAvecLaFiche(issue: "fail" | "advantage" | "disadvantage" | null, fiche: Avantage): "fail" | "advantage" | "disadvantage" | null {
  if (issue === "fail") return "fail";
  const etat = combinerTous(issue ?? "normal", fiche);
  return etat === "normal" ? null : etat;
}
