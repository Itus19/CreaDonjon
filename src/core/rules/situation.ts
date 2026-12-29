import type { ModifierCondition, Situation } from "../schemas/rule-blocks/primitives";
import type { FormulaNode } from "../formula/ast";
import { cleDansLesDefinitions, combinerTous, profilDEtats, SRD_CONDITION_EFFECTS, type Avantage, type DefinitionsDEtats } from "./etats";
import { CONTACT_METRES, distance, type Point } from "./geometry";
import { effectBranches, type EffectNode } from "./triggers";
import type { Ability } from "./abilities";
import type { DamageDefenses, DerivedSheet } from "./sheet";

/**
 * V4-106 — briques E6 (la sauvegarde contre une source) et E7 (l'avantage
 * selon la situation). Un modificateur peut porter une condition (`if`,
 * `ModifierCondition`) : il ne joue qu'au jet où elle est vraie. La fiche
 * (`characterSheet`) les met de côté (`situationalModifiers`) ; ce module les
 * lit au moment du jet, avec les faits que le serveur établit (le plan ou les
 * zones, la lumière, la source de la sauvegarde). Module PUR.
 *
 * Un fait que le serveur ne sait pas établir est faux : le modificateur ne
 * joue pas (on ne donne pas un avantage qu'on ne peut pas justifier).
 */

export interface FaitsDuJet {
  situations: readonly Situation[];
  /** Les états du porteur ; absent : inconnus. */
  porteur?: readonly string[];
  /** Les états de la cible de son attaque ; absent : inconnus. */
  cible?: readonly string[];
  /** Les états que la sauvegarde évite ou termine (`save_vs_condition`). */
  etatsEnJeu?: readonly string[];
  /** V4-107 (B5) : les effets qui durent que le porteur a posés sur la cible (leur `id` de fiche) ; absent : aucun connu. */
  marques?: readonly string[];
  /** V4-124 : les états du ruleset (leur fiche) ; absent : le SRD. */
  definitions?: DefinitionsDEtats;
  /** V4-149 : le type de la créature qui impose la sauvegarde (clés du SRD) ; absent : inconnu. */
  typesDeSource?: readonly string[];
  /** V4-95 : le type et les sous-types de la cible de l'attaque (`etiquettesDeCreature`) ; absent : inconnus. */
  typesDeCible?: readonly string[];
}

/** La condition d'un modificateur est-elle vraie pour ce jet ? Les états se comparent par leur clé (« Empoisonné » = `poisoned`). */
export function conditionVaut(c: ModifierCondition, f: FaitsDuJet): boolean {
  switch (c.op) {
    case "and":
      return c.args.every((a) => conditionVaut(a, f));
    case "or":
      return c.args.some((a) => conditionVaut(a, f));
    case "not":
      return !conditionVaut(c.args[0], f);
    case "has_condition": {
      // Les états inclus comptent : Étourdi est aussi Neutralisé.
      const etats = c.who === "self" ? f.porteur : f.cible;
      return etats !== undefined && avecInclus(etats, f.definitions).includes(cleDansLesDefinitions(c.key, f.definitions ?? SRD_CONDITION_EFFECTS));
    }
    case "situation":
      return f.situations.includes(c.key);
    case "save_vs_condition":
      return (f.etatsEnJeu ?? []).some((e) => cleDansLesDefinitions(e, f.definitions ?? SRD_CONDITION_EFFECTS) === cleDansLesDefinitions(c.key, f.definitions ?? SRD_CONDITION_EFFECTS));
    case "save_vs_creature_type":
      return (f.typesDeSource ?? []).some((t) => c.types.includes(t.toLowerCase()));
    case "target_creature_type":
      return (f.typesDeCible ?? []).some((t) => c.types.includes(t.toLowerCase()));
    case "target_bears_effect":
      return (f.marques ?? []).includes(c.key);
    case "has_feature":
      // V4-173 : figée au calcul de la fiche ; encore là, le porteur n'a pas de fiche de personnage (un PNJ).
      return false;
  }
}

/**
 * V4-173 — fige les conditions `has_feature` d'un modificateur avec les règles du porteur (`clesDesAptitudes`) :
 * elles ne changent pas d'un jet à l'autre. Rend la condition restante, `true` (toujours vraie : le modificateur
 * n'a plus de condition) ou `false` (jamais : il disparaît).
 */
export function figerAptitudes(c: ModifierCondition, aptitudes: readonly string[]): ModifierCondition | boolean {
  switch (c.op) {
    case "has_feature":
      return aptitudes.includes(c.key);
    case "not": {
      const a = figerAptitudes(c.args[0], aptitudes);
      return typeof a === "boolean" ? !a : { op: "not", args: [a] };
    }
    case "and":
    case "or": {
      const args = c.args.map((a) => figerAptitudes(a, aptitudes));
      const neutre = c.op === "and";
      if (args.some((a) => a === !neutre)) return !neutre;
      const restes = args.filter((a): a is ModifierCondition => typeof a !== "boolean");
      return restes.length === 0 ? neutre : restes.length === 1 ? restes[0]! : { op: c.op, args: restes };
    }
    default:
      return c;
  }
}

/**
 * V4-107 (B5) — les marques que `source` a posées sur un porteur : les `id` de
 * fiche de ses effets actifs dont il est la source. Rend aussi la situation
 * `target_marked_by_self` quand il y en a une.
 */
export function marquesDe(effets: readonly { effectId: string; source: string }[], source: string): { marques: string[]; situations: Situation[] } {
  const marques = [...new Set(effets.filter((e) => e.source === source).map((e) => e.effectId))];
  return { marques, situations: marques.length > 0 ? ["target_marked_by_self"] : [] };
}

/** V4-107 (B5) : une liste de modificateurs demande-t-elle une marque ? Le serveur ne lit les effets de la cible que dans ce cas. */
export function lisLesMarques(mods: readonly { if?: ModifierCondition }[]): boolean {
  const lit = (c: ModifierCondition): boolean =>
    c.op === "target_bears_effect" || (c.op === "situation" && c.key === "target_marked_by_self") || ((c.op === "and" || c.op === "or" || c.op === "not") && c.args.some(lit));
  return mods.some((m) => m.if !== undefined && lit(m.if));
}

/** V4-197 : une liste de modificateurs demande-t-elle cette situation ? Le serveur ne l'établit que dans ce cas (l'ordre du combat). */
export function litLaSituation(mods: readonly { if?: ModifierCondition }[], cle: Situation): boolean {
  const lit = (c: ModifierCondition): boolean => (c.op === "situation" && c.key === cle) || ((c.op === "and" || c.op === "or" || c.op === "not") && c.args.some(lit));
  return mods.some((m) => m.if !== undefined && lit(m.if));
}

/** V4-95 : une liste de modificateurs demande-t-elle le type de la cible ? Le serveur ne lit son bloc de stats que dans ce cas. */
export function lisLeTypeDeLaCible(mods: readonly { if?: ModifierCondition }[]): boolean {
  const lit = (c: ModifierCondition): boolean => c.op === "target_creature_type" || ((c.op === "and" || c.op === "or" || c.op === "not") && c.args.some(lit));
  return mods.some((m) => m.if !== undefined && lit(m.if));
}

/** Les clés des états portés, ceux qu'ils incluent compris (Paralysé → Neutralisé). */
function avecInclus(etats: readonly string[], definitions?: DefinitionsDEtats): string[] {
  return profilDEtats({ conditions: etats.map((key) => ({ key, sourceId: null })), ...(definitions ? { definitions } : {}) }).etats;
}

/** D'où vient une sauvegarde : un sort (donc un effet magique), un autre effet magique, les états qu'elle évite ou finit, une source que le porteur voit. */
export interface SourceDeSauvegarde {
  sort?: boolean;
  magique?: boolean;
  etats?: readonly string[];
  sourceVue?: boolean;
  /** V4-149 : le type de la créature qui l'impose (`fiend`, `undead`), quand le serveur le connaît. */
  typesDeCreature?: readonly string[];
}

/** Les faits d'une sauvegarde, d'après sa source et les états du porteur. */
export function faitsDeSauvegarde(src: SourceDeSauvegarde, porteur?: readonly string[], definitions?: DefinitionsDEtats): FaitsDuJet {
  const situations: Situation[] = [];
  if (src.sort) situations.push("save_vs_spell");
  if (src.sort || src.magique) situations.push("save_vs_magic");
  if (src.sourceVue) situations.push("save_vs_seen_source");
  return {
    situations,
    ...(porteur ? { porteur } : {}),
    etatsEnJeu: src.etats ?? [],
    ...(definitions ? { definitions } : {}),
    ...(src.typesDeCreature && src.typesDeCreature.length > 0 ? { typesDeSource: [...src.typesDeCreature] } : {}),
  };
}

/** Les états que pose l'échec d'une sauvegarde (`apply_condition`), branches imbriquées comprises : ceux qu'elle évite. */
export function etatsEnJeuDeLaSauvegarde(effet: { on_fail?: readonly EffectNode[] }): string[] {
  const out: string[] = [];
  const parcourir = (liste: readonly EffectNode[]) => {
    for (const e of liste) {
      if (e.action === "apply_condition" && !out.includes(e.key)) out.push(e.key);
      for (const b of effectBranches(e)) parcourir(b);
    }
  };
  parcourir(effet.on_fail ?? []);
  return out;
}

/** Un modificateur tel que le jet le lit : déclaré (fiche de règle, trait de créature) ou résolu (fiche d'un personnage). */
export interface ModificateurEnSituation {
  target: string;
  op: string;
  value?: number | FormulaNode;
  if?: ModifierCondition;
  label?: string;
}

/**
 * Ce que les modificateurs EN SITUATION font à un jet : l'avantage ou le
 * désavantage (un de chaque, quel qu'en soit le nombre, s'annulent), le
 * bonus chiffré, et les règles qui ont joué, pour le journal. `cibles` : les
 * cibles du jet (`["save", "save.dex"]`, `["attack", "attack.weapon"]`). Un
 * modificateur sans condition n'est pas lu ici : la fiche l'applique déjà.
 */
export function jetEnSituation(mods: readonly ModificateurEnSituation[], cibles: readonly string[], faits: FaitsDuJet): { avantage: Avantage; bonus: number; raisons: string[] } {
  const avantages: Avantage[] = [];
  let bonus = 0;
  const raisons: string[] = [];
  for (const m of mods) {
    if (!m.if || !cibles.includes(m.target) || !conditionVaut(m.if, faits)) continue;
    if (m.op === "advantage" || m.op === "disadvantage") avantages.push(m.op);
    else if (m.op === "add" && typeof m.value === "number") bonus += m.value;
    else continue;
    if (m.label && !raisons.includes(m.label)) raisons.push(m.label);
  }
  return { avantage: combinerTous(...avantages), bonus, raisons };
}

/**
 * Les traits de créature du SRD qui sont des modificateurs en situation, lus
 * par leur nom (anglais du SRD ou français), comme `robustesseDesTraits` et
 * `maitriseLesArmes` : les fiches de monstre n'ont que le texte de leurs
 * traits tant que V4-60 ne les écrit pas en briques. Donnée fermée.
 */
const TRAITS_EN_SITUATION: readonly { noms: readonly string[]; modifiers: readonly ModificateurEnSituation[] }[] = [
  {
    // « Advantage on saving throws against spells and other magical effects » (34 monstres du SRD).
    noms: ["magic resistance", "resistance a la magie"],
    modifiers: [{ target: "save", op: "advantage", if: { op: "situation", key: "save_vs_magic" } }],
  },
  {
    // « Advantage on an attack roll against a creature if at least one of its allies is within 5 feet of the creature and the ally doesn't have the Incapacitated condition » (16).
    noms: ["pack tactics", "tactique de meute"],
    modifiers: [{ target: "attack", op: "advantage", if: { op: "situation", key: "ally_adjacent_to_target" } }],
  },
  {
    // « While in sunlight, Disadvantage on ability checks and attack rolls » (5).
    noms: ["sunlight sensitivity", "sensibilite au soleil"],
    modifiers: [
      { target: "attack", op: "disadvantage", if: { op: "situation", key: "in_sunlight" } },
      { target: "check", op: "disadvantage", if: { op: "situation", key: "in_sunlight" } },
    ],
  },
];

const nomNet = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Les modificateurs en situation que portent les traits d'une créature, chacun étiqueté du nom du trait. */
export function modificateursDesTraits(traits: readonly { name: string }[] | undefined): ModificateurEnSituation[] {
  const out: ModificateurEnSituation[] = [];
  for (const t of traits ?? []) {
    // V4-258 : une fiche de créature à formes dit la forme entre parenthèses (« Résistance à la magie (diable) »).
    const net = nomNet(t.name).replace(/ ?\([^)]*\)$/, "");
    const connu = TRAITS_EN_SITUATION.find((x) => x.noms.includes(net));
    if (connu) out.push(...connu.modifiers.map((m) => ({ ...m, label: t.name })));
  }
  return out;
}

/**
 * V4-190 — une de ces règles lit-elle le soleil sur ce type de jet (Sensibilité au soleil) ? Le serveur ne cherche
 * le soleil (météo, pastille, Nimbe sacré) qu'alors : rien n'est lu pour une créature qui n'y est pas sensible.
 */
export function litLeSoleil(mods: readonly ModificateurEnSituation[], cibles: readonly string[]): boolean {
  return mods.some((m) => cibles.includes(m.target) && m.if?.op === "situation" && m.if.key === "in_sunlight");
}

/**
 * V4-190 — un test de créature, au soleil ou non : l'avantage que ses règles en tirent (le désavantage de la
 * Sensibilité au soleil) et leur nom pour le journal. Partagé par tous les tests de créature, en solo et à la table.
 */
export function testAuSoleil(mods: readonly ModificateurEnSituation[], enSoleil: boolean): { avantage: Avantage; raisons: string[] } {
  const r = jetEnSituation(mods, ["check"], { situations: enSoleil ? ["in_sunlight"] : [] });
  return { avantage: r.avantage, raisons: r.raisons };
}

/**
 * Un allié du porteur, non Neutralisé, est-il au contact de la cible (1,5 m
 * sur le plan) ? `null` : la position de la cible est inconnue. Un allié sans
 * position ne compte pas.
 */
export function allieAuContact(cible: Point | null, allies: readonly { pos: Point | null; conditions: readonly string[] }[], definitions?: DefinitionsDEtats): boolean | null {
  if (!cible) return null;
  return allies.some((a) => a.pos !== null && distance(a.pos, cible) <= CONTACT_METRES + 1e-9 && !avecInclus(a.conditions, definitions).includes("incapacitated"));
}

/**
 * E6 — ce que les modificateurs en situation de la fiche d'un personnage font
 * à une de ses sauvegardes (`save`, `save.<car>`) : l'avantage ou le
 * désavantage, le bonus chiffré, les règles qui ont joué.
 */
/**
 * V4-247 (Cercle de pouvoir) — la cible `save.success_no_damage` : dans sa situation (contre un sort, un effet magique),
 * une sauvegarde réussie qui ne réduirait les dégâts que de moitié n'en inflige aucun. L'échec, lui, ne change pas.
 */
export const CIBLE_REUSSITE_SANS_DEGATS = "save.success_no_damage";

export function reussiteSansDegatsEnSituation(mods: readonly ModificateurEnSituation[], faits: FaitsDuJet): boolean {
  return mods.some((m) => m.target === CIBLE_REUSSITE_SANS_DEGATS && m.op === "set" && m.value !== 0 && m.if !== undefined && conditionVaut(m.if, faits));
}

export function sauvegardeEnSituation(sheet: Pick<DerivedSheet, "situationalModifiers">, ability: Ability, faits: FaitsDuJet): { avantage: Avantage; bonus: number; raisons: string[] } {
  return jetEnSituation(sheet.situationalModifiers, ["save", `save.${ability}`], faits);
}

/**
 * V4-173 (ex-V4-141) — un test de compétence qui vise une créature (chercher une
 * créature cachée, pister) : les modificateurs en situation de la fiche pour
 * `skill.<compétence>` et `check.<car>`, avec les faits de la cible (les marques
 * que le personnage lui a posées : l'Avantage de la Marque du chasseur).
 */
export function testEnSituation(sheet: Pick<DerivedSheet, "situationalModifiers">, skill: string, ability: Ability, faits: FaitsDuJet): { avantage: Avantage; bonus: number; raisons: string[] } {
  return jetEnSituation(sheet.situationalModifiers, [`skill.${skill}`, `check.${ability}`], faits);
}

/**
 * L'issue d'une sauvegarde selon ses états (`sauvegardeSelonEtats` : ratée
 * d'office, avantage, désavantage, `null`), complétée de l'avantage en
 * situation. L'échec d'office l'emporte ; un avantage et un désavantage s'annulent.
 */
export function issueAvecSituation(issue: "fail" | "advantage" | "disadvantage" | null, avantage: Avantage): "fail" | "advantage" | "disadvantage" | null {
  if (issue === "fail") return "fail";
  const r = combinerTous(issue ?? "normal", avantage);
  return r === "normal" ? null : r;
}

/**
 * V4-133 — les défenses aux dégâts d'une fiche dans une situation : celles de
 * la fiche, et les Résistances, Vulnérabilités, Immunités en situation dont la
 * condition est vraie (Forme ombreuse : Résistance dans la pénombre ou les
 * ténèbres). Lues au moment d'appliquer les dégâts, comme un jet.
 */
export function defensesEnSituation(sheet: Pick<DerivedSheet, "damageDefenses" | "situationalModifiers">, f: FaitsDuJet): DamageDefenses {
  const actifs = sheet.situationalModifiers.filter((m) => m.if && (m.value ?? 1) > 0 && conditionVaut(m.if, f));
  const avec = (base: readonly string[], prefixe: string) => [...new Set([...base, ...actifs.filter((m) => m.target.startsWith(prefixe)).map((m) => m.target.slice(prefixe.length))])].sort();
  return {
    resist: avec(sheet.damageDefenses.resist, "resist."),
    vulnerable: avec(sheet.damageDefenses.vulnerable, "vulnerable."),
    immune: avec(sheet.damageDefenses.immune, "immune.").filter((t) => !t.startsWith("spell.")),
  };
}

/**
 * V4-107 — une valeur passive contre une cible précise (la Perception passive
 * d'une rôdeuse contre la proie de sa Marque, cachée) : l'avantage en
 * situation vaut +5, le désavantage −5 (règle 2024), sauf si le jet de la
 * compétence l'a déjà (`etatDuJet`, compté dans la valeur passive).
 */
export function passiveEnSituation(
  passive: { value: number; rollState: "advantage" | "disadvantage" | "normal" },
  mods: readonly ModificateurEnSituation[],
  skill: string,
  ability: string,
  faits: FaitsDuJet,
): number {
  const { avantage } = jetEnSituation(mods, [`passive.${skill}`, `skill.${skill}`, `check.${ability}`], faits);
  const total = combinerTous(passive.rollState, avantage);
  const decalage = (etat: Avantage) => (etat === "advantage" ? 5 : etat === "disadvantage" ? -5 : 0);
  return passive.value - decalage(passive.rollState) + decalage(total);
}
