import type { Rng } from "../dice/rng";
import type { FormulaNode } from "../formula/ast";
import { evaluate, type TraceStep } from "../formula/evaluate";
import { formatFormulaNode } from "../formula/format";
import { parseFormula } from "../formula/parser";
import { doubleDiceCounts } from "../formula/doubleDice";
import type { BonusDie } from "./sheet";
import type { Ability } from "./abilities";
import { PROPRIETE_ARTS_MARTIAUX } from "./moine";

/** V3.1-156 (ADR 0074) : les dés de bonus de la fiche, ajoutés à l'arbre du jet — lancés par le serveur, gardés au détail et dans l'historique. */
function withBonusDice(ast: FormulaNode, dice: readonly BonusDie[] | undefined): FormulaNode {
  let out = ast;
  // V4-195 : un dé `soustrait` (Imprécation) se retire du jet.
  for (const d of dice ?? []) out = { op: d.soustrait ? "sub" : "add", args: [out, { op: "dice", count: d.count, faces: d.faces }] };
  return out;
}

/**
 * `resolveAction` (specs/fiche-personnage-interactive.md §2, specs/regles-couche.md
 * §4.5) : le moteur derriere les boutons d'attaque/degats de la fiche
 * jouable (V1-B5). Malgre ce que la spec affirme, ce module n'existait pas
 * avant ce ticket — verifie par grep avant d'ecrire quoi que ce soit.
 *
 * Perimetre volontairement etroit : jet d'attaque (d20 + modificateurs,
 * avantage/desavantage), jet de degats (formule + modificateur, critique),
 * et jet de test/sauvegarde/initiative (V2-M11, volet de lancer de des —
 * meme d20+modificateur qu'une attaque mais jamais de critique, RAW 5e
 * 2024 ne prevoit pas de reussite/echec critique sur un simple test). Un
 * systeme d'"intentions" generique pour toute action imaginable serait une
 * abstraction pour un besoin qui n'existe pas encore — ces fonctions
 * couvrent exactement ce que V1-B5/V2-M11 affichent.
 */

export type AdvantageState = "normal" | "advantage" | "disadvantage";

export interface AttackRollInput {
  abilityMod: number;
  proficiencyBonus: number;
  proficient: boolean;
  /** Bonus fixe supplementaire (arme magique, etc.), 0 par defaut. */
  bonus?: number;
  advantage: AdvantageState;
  /** V3.1-156 : dés de bonus de la fiche (Bénédiction). */
  bonusDice?: readonly BonusDie[];
  /** V3.1-156 : le plus petit d20 naturel qui fait un critique (20 par défaut). */
  critRange?: number;
}

export interface AttackRollResult {
  total: number;
  isCritical: boolean;
  isCriticalFail: boolean;
  trace: TraceStep[];
  /** Pour la persistance dans `dice_rolls` (ast/expression, SCHEMA.md §14) — jamais recalcule a partir du texte. */
  ast: FormulaNode;
  expression: string;
}

function d20Notation(advantage: AdvantageState): string {
  if (advantage === "advantage") return "2d20kh1";
  if (advantage === "disadvantage") return "2d20kl1";
  return "1d20";
}

/**
 * Jet d'attaque : un d20 (normal, avantage ou desavantage — jamais empiles,
 * cf. specs/wiki-liens-et-personnages.md §B4) plus modificateurs.
 */
export function resolveAttackRoll(input: AttackRollInput, rng: Rng): AttackRollResult {
  const modifier = input.abilityMod + (input.proficient ? input.proficiencyBonus : 0) + (input.bonus ?? 0);
  const ast = withBonusDice(parseFormula(`${d20Notation(input.advantage)} + {mod}`), input.bonusDice);
  const { value, trace } = evaluate(ast, { mod: modifier }, rng, "roll");
  // Le de d20 (garde=1 dans les deux cas d'avantage/desavantage) est
  // toujours le premier pas de trace, avant le modificateur : sa valeur EST
  // le naturel obtenu, structure fixe garantie par le gabarit ci-dessus.
  const natural = trace[0]?.value ?? 0;
  return {
    total: value,
    isCritical: natural >= (input.critRange ?? 20),
    isCriticalFail: natural === 1,
    trace,
    ast,
    expression: formatFormulaNode(ast),
  };
}

export interface CheckRollInput {
  /** Somme deja faite des `sources` de `sheet.ts` (caracteristique + maitrise/expertise le cas echeant) — ce module ne connait rien de leur provenance. */
  modifier: number;
  advantage: AdvantageState;
  /** V3.1-156 : dés de bonus de la fiche (Bénédiction sur une sauvegarde). */
  bonusDice?: readonly BonusDie[];
}

export interface CheckRollResult {
  total: number;
  trace: TraceStep[];
  ast: FormulaNode;
  expression: string;
}

/**
 * Test de caracteristique, de competence, sauvegarde ou initiative : meme
 * d20+modificateur qu'une attaque (`resolveAttackRoll`), jamais de
 * critique — distinct malgre la ressemblance plutot que de forcer l'appelant
 * a ignorer `isCritical`/`isCriticalFail`, qui n'ont pas de sens ici.
 */
export function resolveCheckRoll(input: CheckRollInput, rng: Rng): CheckRollResult {
  const ast = withBonusDice(parseFormula(`${d20Notation(input.advantage)} + {mod}`), input.bonusDice);
  const { value, trace } = evaluate(ast, { mod: input.modifier }, rng, "roll");
  return { total: value, trace, ast, expression: formatFormulaNode(ast) };
}

export interface DamageRollInput {
  /** Ex. "1d6", ou une formule composee comme "1d6+1d4" (sort a plusieurs sources de degats). */
  formula: string;
  abilityMod?: number;
  bonus?: number;
  /** Double le NOMBRE de des, jamais le modificateur — regle standard. */
  critical: boolean;
  /** V3.1-156 : dés de bonus de la fiche ; doublés au critique comme les autres dés. */
  bonusDice?: readonly BonusDie[];
  /** ADR 0119 — chaque dé compte au moins cette valeur (Armes à deux mains : les 1 et 2 comptent 3). */
  dieMin?: number | null;
  /** V3.2-117 : les variables de la formule (`{spell_mod}` d'un soin du SRD). */
  refs?: Readonly<Record<string, number>>;
  /** V4-129 (Surcharge) : chaque dé donne sa plus haute valeur ; la trace le montre. */
  maximize?: boolean;
}

/** V4-129 — un tirage qui rend toujours la plus haute face. */
const AU_MAXIMUM: Rng = { nextInt: (n) => n - 1 };

export interface DamageRollResult {
  total: number;
  trace: TraceStep[];
  ast: FormulaNode;
  expression: string;
  /** Les dés de l'arme seuls (doublés au critique) et leur somme, pour une formule simple (`1d8`) : Sauvagerie martiale les relance. */
  weaponDice?: { count: number; faces: number; sum: number; min?: number };
}

/**
 * ADR 0119 — un Rng dont chaque dé vaut au moins `min` (« considérer les 1 et
 * 2 comme des 3 »). Sans plancher, le Rng tel quel. Les dés se lancent tous
 * par `nextInt(faces)` puis `+ 1` (`src/core/formula`).
 */
export function flooredRng(rng: Rng, min: number | null | undefined): Rng {
  if (!min || min <= 1) return rng;
  return { nextInt: (n) => Math.max(rng.nextInt(n), min - 1) };
}

function simpleDiceOf(node: FormulaNode): { count: number; faces: number } | null {
  return node.op === "dice" && typeof node.count === "number" && typeof node.faces === "number" && !node.keep ? { count: node.count, faces: node.faces } : null;
}

/**
 * Sauvagerie martiale — les dés d'une arme à formule simple (`1d8`), pour un
 * jet de dégâts dont on connaît la somme des dés (le naturel du solo) et la
 * borne haute (`die_max`, doublée au critique). Une formule composée : `null`.
 */
export function weaponDiceForRoll(formula: string, dieMax: number, sum: number): { count: number; faces: number; sum: number } | null {
  // La formule de l'arme a déjà été lue pour poser la demande (`die_max`) : une formule illisible lève ici aussi.
  const simple = simpleDiceOf(parseFormula(formula));
  if (!simple) return null;
  const critique = dieMax === simple.count * simple.faces * 2;
  return { count: simple.count * (critique ? 2 : 1), faces: simple.faces, sum };
}

/** Jet de degats : la formule fournie (double sur critique), plus un modificateur fixe hors des des. */
export function resolveDamageRoll(input: DamageRollInput, rng: Rng): DamageRollResult {
  const arme = parseFormula(input.formula);
  let ast = withBonusDice(arme, input.bonusDice);
  if (input.critical) ast = doubleDiceCounts(ast);
  // Une formule d'arme simple (`1d8`) : ses dés sont le terme le plus à gauche, évalué en premier — la première ligne de la trace.
  const base = simpleDiceOf(arme);
  const simple = base ? { count: base.count * (input.critical ? 2 : 1), faces: base.faces } : null;
  const min = input.dieMin && input.dieMin > 1 ? input.dieMin : null;
  const avecArme = (r: { value: number; trace: TraceStep[] }) => (simple && r.trace[0] ? { weaponDice: { ...simple, sum: r.trace[0].value, ...(min ? { min } : {}) } } : {});
  const des = input.maximize ? AU_MAXIMUM : flooredRng(rng, min);

  const flatBonus = (input.abilityMod ?? 0) + (input.bonus ?? 0);
  if (flatBonus === 0) {
    const r = evaluate(ast, input.refs ?? {}, des, "roll");
    return { total: r.value, trace: r.trace, ast, expression: formatFormulaNode(ast), ...avecArme(r) };
  }
  const withBonus: FormulaNode = { op: "add", args: [ast, { op: "ref", name: "mod" }] };
  const r = evaluate(withBonus, { ...(input.refs ?? {}), mod: flatBonus }, des, "roll");
  return { total: r.value, trace: r.trace, ast: withBonus, expression: formatFormulaNode(withBonus), ...avecArme(r) };
}

/**
 * L'attaque en plus d'une arme Légère : le modificateur de caractéristique ne
 * s'ajoute pas à ses dégâts, sauf s'il est négatif — ou si Combat à deux armes
 * l'y ajoute (`addsAbility`).
 */
export function lightExtraDamageMod(abilityMod: number, addsAbility: boolean): number {
  return addsAbility ? abilityMod : Math.min(0, abilityMod);
}

/**
 * Caracteristique utilisee pour une attaque d'arme (regle standard) : Dex
 * pour une arme a distance, le meilleur de Force/Dex si `finesse`, Force
 * sinon. V4-137 : l'arme de pacte (propriété `pact`) peut prendre le Charisme
 * à la place, quand il vaut mieux.
 */
export function weaponAttackAbilityMod(
  properties: readonly string[],
  isRanged: boolean,
  strMod: number,
  dexMod: number,
  chaMod?: number,
  /** V4-195 : les modificateurs de la fiche (Crosse des druides). */
  mods?: Partial<Record<Ability, number>>,
): number {
  const ability = weaponAttackAbility(properties, isRanged, strMod, dexMod, chaMod, mods);
  return ability === "cha" ? chaMod! : ability === "dex" ? dexMod : ability === "str" ? strMod : (mods?.[ability] ?? strMod);
}

/** V3.1-156 : la caractéristique de l'attaque d'arme (même règle que `weaponAttackAbilityMod`) — `damage.weapon.str` (la Rage) en dépend. */
export function weaponAttackAbility(
  properties: readonly string[],
  isRanged: boolean,
  strMod: number,
  dexMod: number,
  chaMod?: number,
  /** V4-195 : les modificateurs de la fiche, pour une arme qui porte `ability:<car>` (Crosse des druides : la caractéristique d'incantation). */
  mods?: Partial<Record<Ability, number>>,
): Ability {
  // V4-172 : une arme de Moine sous Arts martiaux (Attaques lestes) se lit comme Finesse.
  const ordinaire: "str" | "dex" = isRanged ? "dex" : properties.includes("finesse") || properties.includes(PROPRIETE_ARTS_MARTIAUX) ? (dexMod > strMod ? "dex" : "str") : "str";
  let meilleure: Ability = ordinaire;
  let valeur = ordinaire === "dex" ? dexMod : strMod;
  // V4-137 (Pacte de la lame) : « vous pouvez utiliser votre modificateur de Charisme à la place ».
  if (chaMod !== undefined && properties.includes("pact") && chaMod > valeur) {
    meilleure = "cha";
    valeur = chaMod;
  }
  // V4-195 (Crosse des druides) : « votre caractéristique d'incantation plutôt que la Force », quand elle vaut mieux.
  for (const p of properties) {
    if (!p.startsWith("ability:")) continue;
    const a = p.slice("ability:".length) as Ability;
    const m = mods?.[a];
    if (m !== undefined && m > valeur) {
      meilleure = a;
      valeur = m;
    }
  }
  return meilleure;
}

/** V4-195 — les modificateurs de caractéristique d'une fiche, pour `weaponAttackAbility`. */
export function modsDeLaFiche(abilities: Readonly<Record<Ability, { mod: number }>>): Record<Ability, number> {
  return Object.fromEntries(Object.entries(abilities).map(([a, v]) => [a, v.mod])) as Record<Ability, number>;
}

/** V3.1-156 : l'avantage choisi au jet et celui que donne la fiche s'annulent s'ils s'opposent, jamais ne s'empilent. */
export function combineAdvantage(choisi: AdvantageState, fiche: AdvantageState): AdvantageState {
  if (fiche === "normal") return choisi;
  if (choisi === "normal") return fiche;
  return choisi === fiche ? choisi : "normal";
}

/**
 * V4-107 — les dés de bonus d'un autre type que celui du jet (Marque du
 * chasseur : 1d6 de force sur un coup d'épée tranchant) se lancent à part,
 * pour que la Résistance ou l'Immunité de la cible les traite selon leur type.
 * Un dé sans type, ou du type du jet, reste avec le jet.
 */
export function separerDesTypes(dice: readonly BonusDie[], typeDuJet: string | undefined): { avecLeJet: BonusDie[]; aPart: BonusDie[] } {
  const memeType = (d: BonusDie) => d.damageType === undefined || (typeDuJet !== undefined && d.damageType.toLowerCase() === typeDuJet.toLowerCase());
  return { avecLeJet: dice.filter(memeType), aPart: dice.filter((d) => !memeType(d)) };
}

/** Les dégâts à part, un total par type, lancés par le `Rng` du serveur (doublés au critique). */
export function resolveTypedBonusDice(dice: readonly BonusDie[], critical: boolean, rng: Rng): { damageType: string; roll: DamageRollResult }[] {
  const parType = new Map<string, BonusDie[]>();
  for (const d of dice) if (d.damageType) parType.set(d.damageType, [...(parType.get(d.damageType) ?? []), d]);
  return [...parType].map(([damageType, des]) => {
    const [premier, ...reste] = des;
    const de: FormulaNode = { op: "dice", count: premier!.count, faces: premier!.faces };
    let ast: FormulaNode = withBonusDice(premier!.soustrait ? { op: "sub", args: [{ op: "num", value: 0 }, de] } : de, reste);
    if (critical) ast = doubleDiceCounts(ast);
    const r = evaluate(ast, {}, rng, "roll");
    return { damageType, roll: { total: r.value, trace: r.trace, ast, expression: formatFormulaNode(ast) } };
  });
}
