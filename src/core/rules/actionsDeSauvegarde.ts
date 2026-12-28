import type { Rng } from "../dice/rng";
import { evaluate } from "../formula/evaluate";
import type { Ability } from "./abilities";
import { runEffectList } from "./effectList";
import { degatsDeFormule, formuleDeDegats, typeDeDegatsFr, type ActionDeFiche, type NpcDamage } from "./npcRolls";
import type { ZoneDeSort } from "./npcSpells";
import { degatsAvecDerobade, type Esquive } from "./roublard";
import { feetToMeters } from "./spellForm";
import type { AggravationDEtat } from "./durableEffects";
import type { EffectNode } from "./triggers";
import type { FormulaNode } from "../formula/ast";
import type { CreatureActionPlay } from "../schemas/rule-blocks/creatureBlocks";

/**
 * V4-104 — les actions de créature à sauvegarde (souffles, toiles, crachats),
 * lues dans le texte du SRD 2024 comme les attaques (`npcAttackFromAction`) :
 * « Dexterity Saving Throw: DC 13, each creature in a 15-foot Cone.
 * Failure: 22 (4d10) Fire damage. Success: Half damage. »
 *
 * Elles sont surtout celles qu'une ressource de créature borne (recharge 5-6,
 * « x par jour », brique A6) : sans elles, la ressource ne servait à rien en
 * solo. Elles s'exécutent par la charge d'effets commune (`runEffectList`,
 * ADR 0152 §2), une sauvegarde par cible, les dés du serveur (règle 8). Les
 * dégâts se lancent UNE fois pour toutes les cibles, comme le veulent les
 * règles d'une zone. Ce qui ne se lit pas sans doute (« First Failure »,
 * durées en tours, sauvegarde répétée) n'est pas joué : `null`.
 */

export interface NpcSaveAction {
  name: string;
  ability: Ability;
  dc: number;
  /** La zone, en pieds (lue par `areaTargetsInScene`) ; `null` : une seule créature. */
  zone: ZoneDeSort | null;
  /** Les dégâts d'un échec ; `null` : aucun. */
  failDamage: NpcDamage | null;
  /** V4-184 : des dégâts d'un autre type en plus (« 6 (1d4 + 4) Piercing damage plus 13 (3d8) Necrotic damage » : Morsure du vampire). */
  failDamagePlus?: NpcDamage;
  /** L'état d'un échec (clé SRD), sans durée en tours ; `null` : aucun. */
  failCondition: string | null;
  /** « Success: Half damage ». */
  halfOnSuccess: boolean;
  /**
   * V4-176 : l'état se secoue par une sauvegarde refaite à la fin de chacun des tours de la cible (« repeats the
   * save at the end of each of its turns ») ; seulement lu avec l'option `repetee` (l'appelant tient l'état par un effet qui dure).
   */
  repetee?: true;
  /**
   * V4-184 : l'état ne dure que jusqu'à la fin (ou au début) du prochain tour de la créature (« until the end of the
   * mummy's next turn ») ; seulement lu avec l'option `tours` (l'appelant le tient par un effet qui finit avec ce tour).
   */
  jusquAuProchainTour?: true;
  /** V4-184 : une réussite immunise la cible contre cette capacité de cette créature pour 24 heures. */
  immunite?: true;
  /** V4-184 : un échec repousse la cible de tant de mètres, droit loin de la créature (Souffle répulsif) ; lu avec l'option `poussee`. */
  pousse?: number;
  /** V4-184 : la sauvegarde refaite ratée aggrave l'état (« Second Failure »), au lieu qu'il dure. */
  aggrave?: AggravationDEtat;
  /** V4-184 : la créature qui voit son reflet dans sa zone fait aussi la sauvegarde (Regard pétrifiant du basilic, de la méduse). */
  reflet?: true;
  /** V4-184 : les états posés avec `failCondition` (« While Poisoned, the target has the Paralyzed condition » : Tentacules du chtuul). */
  etatsLies?: string[];
  /** V4-184 : la sauvegarde refaite réussit d'office au bout de ces rounds (« After 1 minute, it succeeds automatically »). */
  rounds?: number;
  /** V4-184 : la seule cible possible est une créature que la créature empoigne (« one creature Grappled by the chuul »). */
  surSaProie?: true;
  /**
   * V4-184 : la cible est une créature qu'elle tient par ces états, à cette portée en mètres (« one creature within 30
   * feet that is Charmed or Grappled by the aboleth » : Dévorer les souvenirs).
   */
  proies?: { etats: string[]; portee: number; /** V4-184 : l'état, d'où qu'il vienne (« that has the Grappled … condition » : vampire). */ quiconque?: true };
  /** V4-184 : l'état tient tant que dure la concentration de la créature (Chant envoûtant de la harpie). */
  concentration?: true;
  /** V4-184 : seulement ses ennemis (« each enemy in a 500-foot Emanation ») : ses alliés dans la zone ne sont pas pris. */
  ennemisSeulement?: true;
}

/** V4-176 : ce que l'appelant sait jouer en plus. `repetee` : un état tenu par un effet qui dure, sauvegarde refaite en fin de tour. */
export interface OptionsDeLecture {
  repetee?: boolean;
  /** V4-184 : un état jusqu'au prochain tour de la créature, tenu par un effet qui finit avec ce tour. */
  tours?: boolean;
  /** V4-184 : « is pushed up to N feet straight away from », quand l'appelant joue la poussée. */
  poussee?: boolean;
}

const ABILITY_BY_NAME: Readonly<Record<string, Ability>> = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };
const TETE = /^(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+),\s*([\s\S]+?)\.\s+Failure:\s*([\s\S]+?)(?:\s+Success:\s*([\s\S]+?))?(?:\s+Failure or Success:[\s\S]*)?$/i;
const ZONE = /(\d+)-foot(?:-long|-radius)?(?:,\s*\d+-foot-?\s*wide)?\s+(Cone|Line|Sphere|Cube|Emanation|Cylinder)\b/i;
const DEGATS = /^\d+\s+\((\d+)d(\d+)(?:\s*([+\-−])\s*(\d+))?\)\s+([A-Za-z]+) damage/i;
const ETAT = /the target has the (\w+) condition/i;

/** V4-60 (ADR 0160) — l'action à sauvegarde que décrit la fiche en briques (`play`), sinon son texte (anglais, puis français). */
export function npcSaveActionFromAction(action: ActionDeFiche, options: OptionsDeLecture = {}): NpcSaveAction | null {
  const jouee = action.play ? npcSaveActionFromPlay(action.name, action.play) : null;
  return jouee ?? npcSaveActionFromText(action, options);
}

/** La moitié d'une formule, arrondie à l'inférieur, telle que l'écrit une branche « Réussite : demi-dégâts ». */
export function moitie(f: FormulaNode): FormulaNode {
  return { op: "floor", args: [{ op: "div", args: [f, { op: "num", value: 2 }] }] };
}

/** V4-60 — la sauvegarde de `play` : l'effet `saving_throw` et ses deux branches, la zone de `targets`. `null` sans sauvegarde jouable. */
export function npcSaveActionFromPlay(name: string, play: CreatureActionPlay): NpcSaveAction | null {
  const effet = play.effects?.find((e) => e.action === "saving_throw");
  if (!effet || effet.action !== "saving_throw" || effet.dc.op !== "num") return null;
  const coup = (effet.on_fail ?? []).find((e) => e.action === "deal_damage");
  const failDamage = coup?.action === "deal_damage" ? degatsDeFormule(coup.amount, coup.damage_type ?? "") : null;
  const etat = (effet.on_fail ?? []).find((e) => e.action === "apply_condition");
  const failCondition = etat?.action === "apply_condition" ? etat.key : null;
  if (!failDamage && !failCondition) return null;
  const demi = (effet.on_pass ?? []).find((e) => e.action === "deal_damage");
  return {
    name,
    ability: effet.ability as Ability,
    dc: effet.dc.value,
    zone: play.targets?.kind === "area" && play.targets.area ? play.targets.area : null,
    failDamage,
    failCondition,
    halfOnSuccess: demi?.action === "deal_damage" && demi.amount.op === "floor",
  };
}

const CARAC_FR: Readonly<Record<string, Ability>> = { force: "str", dextérité: "dex", constitution: "con", intelligence: "int", sagesse: "wis", charisme: "cha" };
const TETE_FR = /^JS (Force|Dextérité|Constitution|Intelligence|Sagesse|Charisme)\s*:\s*DD (\d+),\s*([\s\S]+?)\.\s+Échec\s*:\s*([\s\S]+?)(?:\s+Réussite\s*:\s*([\s\S]+?))?(?:\s+Échec ou réussite\s*:[\s\S]*)?$/i;
const ZONE_FR = /\b(Cône|Ligne|Sphère|Cube|Émanation|Cylindre)\s+de\s+(\d+(?:,\d+)?)\s*m\b/i;
const FORME_FR: Readonly<Record<string, ZoneDeSort["shape"]>> = { cône: "cone", ligne: "line", sphère: "sphere", cube: "cube", émanation: "emanation", cylindre: "cylinder" };
const DEGATS_FR = /^\d+\s+\((\d+)d(\d+)(?:\s*([+\-−])\s*(\d+))?\)\s+dégâts\s+((?:de |d['’])?[a-zà-ÿ]+)/i;

/** V4-60 — « JS Dextérité : DD 21, chaque créature dans un Cône de 18 m. Échec : 59 (17d6) dégâts de feu. Réussite : demi-dégâts. » */
function npcSaveActionFromFrench(action: { name: string; text: string }): NpcSaveAction | null {
  const m = TETE_FR.exec(action.text.trim());
  if (!m) return null;
  if (/répète (?:le|son) jet|jusqu['’]à la fin|premier échec/i.test(action.text)) return null;
  const z = ZONE_FR.exec(m[3]!);
  const shape = z ? FORME_FR[z[1]!.toLowerCase()] : undefined;
  const zone: ZoneDeSort | null =
    z && shape
      ? { shape, size: Number(z[2]!.replace(",", ".")), origin: shape === "cone" || shape === "line" || shape === "emanation" ? "self" : "point", ...(shape === "line" ? { width: 1.5 } : {}) }
      : null;
  const d = DEGATS_FR.exec(m[4]!.trim());
  const type = d ? typeDeDegatsFr(d[5]!) : null;
  const signe = d && (d[3] === "-" || d[3] === "−") ? -1 : 1;
  const failDamage: NpcDamage | null = d && type ? { count: Number(d[1]), faces: Number(d[2]), bonus: d[4] ? signe * Number(d[4]) : 0, type } : null;
  if (!failDamage) return null;
  return {
    name: action.name,
    ability: CARAC_FR[m[1]!.toLowerCase()]!,
    dc: Number(m[2]),
    zone,
    failDamage,
    failCondition: null,
    halfOnSuccess: /^demi-dégâts/i.test((m[5] ?? "").trim()),
  };
}

/**
 * V4-184 — la pétrification en deux temps (Regard pétrifiant du basilic et de la méduse, Souffle pétrifiant de la
 * gorgone) : « First Failure: The target has the Restrained condition and repeats the save at the end of its next turn
 * if it is still Restrained, ending the effect on itself on a success. Second Failure: The target has the Petrified
 * condition instead of the Restrained condition. » La phrase du reflet (le basilic qui se voit) n'est pas jouée.
 */
const PETRIFICATION =
  /^(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+),\s*([^.]+?)\.\s+(?:[\s\S]*?\s)?First Failure: The target has the (\w+) condition and repeats the save at the end of its next turn if it is still \w+, ending the effect on itself on a success\.\s*Second Failure: The target has the (\w+) condition instead of the \w+ condition\.?$/i;

function petrificationDuTexte(action: { name: string; text: string }): NpcSaveAction | null {
  const m = PETRIFICATION.exec(action.text.replace(/\s+/g, " ").trim());
  if (!m) return null;
  const z = ZONE.exec(m[3]!);
  const shape = z ? (z[2]!.toLowerCase() as ZoneDeSort["shape"]) : null;
  const zone: ZoneDeSort | null =
    z && shape ? { shape, size: feetToMeters(Number(z[1])), origin: shape === "cone" || shape === "line" || shape === "emanation" ? "self" : "point", ...(shape === "line" ? { width: 1.5 } : {}) } : null;
  return {
    name: action.name,
    ability: ABILITY_BY_NAME[m[1]!.toLowerCase()]!,
    dc: Number(m[2]),
    zone,
    failDamage: null,
    failCondition: m[4]!.toLowerCase(),
    halfOnSuccess: false,
    repetee: true,
    aggrave: { conditions: [m[5]!.toLowerCase()], repeat: false, rounds: null, endsOnDamage: false },
    ...(/sees its reflection in the/i.test(m[0]) ? { reflet: true as const } : {}),
  };
}

/** 24 heures, en rounds de 6 secondes. */
const ROUNDS_PAR_JOUR = 14400;
const PETRIFICATION_A_LA_TOUCHE =
  /If the target is a creature, it is subjected to the following effect\.\s*(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+)\.\s*First Failure: The target has the (\w+) condition\.\s*The target repeats the save at the end of its next turn if it is still \w+, ending the effect on itself on a success\.\s*Second Failure: The target has the (\w+) condition, instead of the \w+ condition, for 24 hours\.?/i;

/**
 * V4-184 — la touche qui pétrifie en deux temps (Morsure pétrifiante de la cocatrice) : « If the target is a creature,
 * it is subjected to the following effect. Constitution Saving Throw: DC 11. First Failure: … Restrained … Second
 * Failure: … Petrified …, for 24 hours. » Une sauvegarde sur une seule cible, tenue comme celle d'un regard ; l'état
 * aggravé dure 24 heures. `null` : l'attaque ne le dit pas.
 */
export function petrificationALaTouche(action: { name: string; text: string }): NpcSaveAction | null {
  const m = PETRIFICATION_A_LA_TOUCHE.exec(action.text.replace(/\s+/g, " "));
  if (!m) return null;
  return {
    name: action.name,
    ability: ABILITY_BY_NAME[m[1]!.toLowerCase()]!,
    dc: Number(m[2]),
    zone: null,
    failDamage: null,
    failCondition: m[3]!.toLowerCase(),
    halfOnSuccess: false,
    repetee: true,
    aggrave: { conditions: [m[4]!.toLowerCase()], repeat: false, rounds: ROUNDS_PAR_JOUR, endsOnDamage: false },
  };
}

/** L'action à sauvegarde lue dans son texte : la forme anglaise du SRD 2024, sinon sa traduction officielle. */
export function npcSaveActionFromText(action: { name: string; text: string }, options: OptionsDeLecture = {}): NpcSaveAction | null {
  // V4-184 : l'échec en deux temps qui pétrifie, quand l'appelant tient l'état par un effet qui dure (sauvegarde refaite).
  if (options.repetee === true) {
    const petrifie = petrificationDuTexte(action);
    if (petrifie) return petrifie;
  }
  const m = TETE.exec(action.text.trim());
  if (!m) return npcSaveActionFromFrench(action);
  const echec = m[4]!;
  // V4-176 : un état seul que la cible secoue à la fin de chacun de ses tours, quand l'appelant sait le tenir.
  const repetee = options.repetee === true && /repeats the save,? (?:at the end of each of its turns, )?ending the effect on itself on a success|At the end of each of its turns, the target repeats the save/i.test(echec) && !/until the end of|first failure/i.test(action.text);
  // V4-184 : un état jusqu'à la fin (ou au début) du prochain tour de la créature, quand l'appelant sait le tenir ; ni
  // sauvegarde refaite, ni échec en deux temps, ni autre durée (« until the end of its turn », « for 1 minute »).
  const jusquAuProchainTour =
    !repetee &&
    options.tours === true &&
    /the target has the \w+ condition until the (?:end|start) of (?:the [\w' -]+?'s|its) next turn\.?/i.test(echec) &&
    !/repeats the save|first failure|failure by \d|until the end of its turn|for 1 minute|moves the target/i.test(action.text);
  // Échec en deux temps, sauvegarde répétée, durée en tours : l'effet qui dure le dira (V4-105), pas une lecture à moitié.
  if (!repetee && !jusquAuProchainTour && /repeats the save|until the end of|first failure/i.test(action.text)) return null;
  const z = ZONE.exec(m[3]!);
  const type = z ? z[2]!.toLowerCase() : null;
  // V4-55 : la zone est une `EffectArea` en mètres, comme celle d'un sort.
  const shape = type as ZoneDeSort["shape"] | null;
  const zone: ZoneDeSort | null =
    z && shape
      ? { shape, size: feetToMeters(Number(z[1])), origin: shape === "cone" || shape === "line" || shape === "emanation" ? "self" : "point", ...(shape === "line" ? { width: 1.5 } : {}) }
      : null;
  const d = DEGATS.exec(echec);
  const signe = d && (d[3] === "-" || d[3] === "−") ? -1 : 1;
  const failDamage: NpcDamage | null = d ? { count: Number(d[1]), faces: Number(d[2]), bonus: d[4] ? signe * Number(d[4]) : 0, type: d[5]!.toLowerCase() } : null;
  const plus = d ? /^\s*plus\s+\d+\s+\((\d+)d(\d+)(?:\s*([+\-−])\s*(\d+))?\)\s+([A-Za-z]+) damage/i.exec(echec.slice(d[0].length)) : null;
  const failDamagePlus: NpcDamage | null = plus ? { count: Number(plus[1]), faces: Number(plus[2]), bonus: plus[4] ? (plus[3] === "-" || plus[3] === "−" ? -1 : 1) * Number(plus[4]) : 0, type: plus[5]!.toLowerCase() } : null;
  // V4-184 : « The target is pushed up to 60 feet straight away from the dragon and has the Prone condition. »
  const pousse = options.poussee === true ? /^The target is pushed up to (\d+) feet straight away from the [\w' -]+?(?: and has the (\w+) condition)?\.?$/i.exec(echec.trim()) : null;
  const etat = pousse ? null : ETAT.exec(echec);
  const failCondition = pousse ? (pousse[2]?.toLowerCase() ?? null) : etat ? etat[1]!.toLowerCase() : null;
  if (pousse && !failCondition && !d) {
    return { name: action.name, ability: ABILITY_BY_NAME[m[1]!.toLowerCase()]!, dc: Number(m[2]), zone, failDamage: null, failCondition: null, halfOnSuccess: false, pousse: feetToMeters(Number(pousse[1])) };
  }
  if (!failDamage && !failCondition) return null;
  // V4-176 : seulement un état seul ; des dégâts avec l'état répété ne se lisent pas encore.
  if (repetee && (failDamage || !failCondition)) return null;
  // V4-184 : l'état lié (« While Poisoned, the target has the Paralyzed condition »), la minute, la proie empoignée.
  const lie = repetee && failCondition ? new RegExp(`While ${failCondition},? the target has the (\\w+) condition`, "i").exec(echec) : null;
  const uneMinute = repetee && /After 1 minute, it succeeds automatically/i.test(echec);
  const surSaProie = repetee && /^one creature Grappled by the [\w' -]+$/i.test(m[3]!.trim());
  const proies = /^one creature within (\d+) feet that is (\w+(?: or \w+)*) by the [\w' -]+$/i.exec(m[3]!.trim());
  // V4-184 : « one creature within 5 feet that is willing or that has the Grappled, Incapacitated, or Restrained condition » (vampire) ; « willing » n'est pas joué.
  const tenue = proies ? null : /^one creature within (\d+) feet that is willing or that has the ((?:\w+, )*\w+,? or \w+) condition$/i.exec(m[3]!.trim());
  return {
    name: action.name,
    ability: ABILITY_BY_NAME[m[1]!.toLowerCase()]!,
    dc: Number(m[2]),
    zone,
    failDamage,
    failCondition,
    halfOnSuccess: /^half damage/i.test((m[5] ?? "").trim()),
    ...(repetee ? { repetee: true as const } : {}),
    ...(lie ? { etatsLies: [lie[1]!.toLowerCase()] } : {}),
    ...(uneMinute ? { rounds: 10 } : {}),
    ...(surSaProie ? { surSaProie: true as const } : {}),
    ...(proies ? { proies: { etats: proies[2]!.toLowerCase().split(/ or /), portee: feetToMeters(Number(proies[1])) } } : {}),
    ...(tenue ? { proies: { etats: tenue[2]!.toLowerCase().split(/,? or |, /), portee: feetToMeters(Number(tenue[1])), quiconque: true as const } } : {}),
    ...(failDamagePlus ? { failDamagePlus } : {}),
    ...(/^each enemy\b/i.test(m[3]!.trim()) ? { ennemisSeulement: true as const } : {}),
    ...(jusquAuProchainTour ? { jusquAuProchainTour: true as const } : {}),
    ...(jusquAuProchainTour && /^The target is immune to this/i.test((m[5] ?? "").trim()) ? { immunite: true as const } : {}),
    ...(pousse ? { pousse: feetToMeters(Number(pousse[1])) } : {}),
  };
}

/** Les dégâts moyens d'un échec, pour la tactique (0 sans dégâts). */
export function moyenneSauvegarde(a: NpcSaveAction): number {
  const moy = (d: NpcDamage | null | undefined) => (d ? (d.count * (d.faces + 1)) / 2 + d.bonus : 0);
  return moy(a.failDamage) + moy(a.failDamagePlus);
}

/** La charge d'effets de l'action, dégâts déjà lancés (`degats`) : une sauvegarde, ses deux branches. */
export function effetsDeSauvegarde(a: NpcSaveAction, degats: number, degatsPlus = 0): EffectNode[] {
  const de = (d: NpcDamage | null | undefined, n: number): EffectNode[] => (d && n > 0 ? [{ action: "deal_damage", who: "target", amount: { op: "num", value: n }, damage_type: d.type }] : []);
  // V4-184 : les dégâts en plus (`failDamagePlus`), lancés à part, suivent leur propre type.
  const dommage = (n: number, m = 0): EffectNode[] => [...de(a.failDamage, n), ...de(a.failDamagePlus, m)];
  return [
    {
      action: "saving_throw",
      who: "target",
      ability: a.ability,
      dc: { op: "num", value: a.dc },
      on_fail: [...dommage(degats, degatsPlus), ...(a.failCondition ? [a.failCondition, ...(a.etatsLies ?? [])].map((key) => ({ action: "apply_condition" as const, who: "target", key })) : [])],
      on_pass: a.halfOnSuccess ? dommage(Math.floor(degats / 2), Math.floor(degatsPlus / 2)) : [],
    },
  ];
}

export interface IssueDeSauvegarde {
  id: string;
  /** V4-153 : le d20 gardé (0 quand l'échec est d'office), pour la fenêtre de réaction du personnage. */
  roll: number;
  /** V4-153 : ratée d'office par un état (Paralysé), sans dé : aucune réaction n'y change rien. */
  automatic?: true;
  total: number;
  passed: boolean;
  degats: number;
  etats: string[];
}

/**
 * Joue l'action contre ses cibles : les dégâts lancés une fois, puis une
 * sauvegarde par cible avec son bonus (`sauvegardes`, absents : +0).
 */
/** L'avantage et le désavantage de chaque caractéristique ; les deux s'annulent (règle 2024). */
function issuesDesSauvegardes(avantage: readonly Ability[], desavantage: readonly Ability[]): Partial<Record<Ability, "advantage" | "disadvantage">> {
  const issues: Partial<Record<Ability, "advantage" | "disadvantage">> = {};
  for (const a of avantage) if (!desavantage.includes(a)) issues[a] = "advantage";
  for (const a of desavantage) if (!avantage.includes(a)) issues[a] = "disadvantage";
  return issues;
}

export function resoudreSauvegardePnj(
  a: NpcSaveAction,
  cibles: readonly {
    id: string;
    sauvegardes: Partial<Record<Ability, number>>;
    /** V4-66 : sauvegardes avec l'avantage (Esquiver). */ avantage?: readonly Ability[];
    /** V4-184 : sauvegardes avec le désavantage (Souffle affaiblissant) ; avec l'avantage aussi, le jet est normal. */ desavantage?: readonly Ability[];
    /** V4-125 : Esquive totale, et les états qui l'empêchent (Neutralisé). V4-118 (H1) : ou ses caractéristiques. */ evasion?: Esquive;
    conditions?: readonly string[];
  }[],
  rng: Rng,
): { degatsLances: number; /** V4-184 : les dégâts lancés par type (deux avec `failDamagePlus`). */ parts: { type: string; amount: number }[]; issues: IssueDeSauvegarde[] } {
  const base = a.failDamage ? Math.max(0, evaluate(formuleDeDegats(a.failDamage), {}, rng, "roll").value) : 0;
  const plus = a.failDamagePlus ? Math.max(0, evaluate(formuleDeDegats(a.failDamagePlus), {}, rng, "roll").value) : 0;
  const degatsLances = base + plus;
  const actors = Object.fromEntries(
    cibles.map((c) => [
      c.id,
      {
        conditions: [...(c.conditions ?? [])],
        features: [],
        numbers: Object.fromEntries(Object.entries(c.sauvegardes).map(([k, v]) => [`save.${k}`, v])),
        ...(c.avantage?.length || c.desavantage?.length ? { saveOutcomes: issuesDesSauvegardes(c.avantage ?? [], c.desavantage ?? []) } : {}),
        ...(c.evasion ? { evasion: c.evasion } : {}),
      },
    ]),
  );
  const r = runEffectList({
    effects: effetsDeSauvegarde(a, base, plus),
    durableEffects: [],
    actorId: "pnj",
    targetIds: cibles.map((c) => c.id),
    ctx: { actors: { ...actors, pnj: { conditions: [], features: [], numbers: {} } } },
    originId: a.name,
    currentTurn: null,
    round: null,
    rng,
  });
  if (!r.ok) throw new Error(`Action de PNJ « ${a.name} » : ${r.detail}`);
  const issues = cibles.map((c): IssueDeSauvegarde => {
    const jet = r.effects.find((e) => e.action === "saving_throw" && e.who === c.id);
    return {
      id: c.id,
      roll: jet?.action === "saving_throw" ? jet.roll : 0,
      ...(jet?.action === "saving_throw" && jet.automatic ? { automatic: true as const } : {}),
      total: jet?.action === "saving_throw" ? jet.total : 0,
      passed: jet?.action === "saving_throw" ? jet.passed : false,
      degats: r.effects.reduce((s, e) => s + (e.action === "deal_damage" && e.who === c.id ? e.amount : 0), 0),
      etats: r.effects.flatMap((e) => (e.action === "apply_condition" && e.who === c.id ? [e.key] : [])),
    };
  });
  const parts = [...(a.failDamage ? [{ type: a.failDamage.type, amount: base }] : []), ...(a.failDamagePlus ? [{ type: a.failDamagePlus.type, amount: plus }] : [])];
  return { degatsLances, parts, issues };
}

/**
 * V4-153 — l'issue d'une cible quand une réaction a changé sa sauvegarde
 * après coup (Contre-charme, Indomptable) : les dégâts déjà lancés pour toute
 * la zone (`degatsLances`, on ne relance rien) et l'état d'un échec, refaits
 * pour `passed`. `derobade` : Esquive totale, avec les états de la cible.
 */
export function issueDeSauvegardeRefaite(
  a: NpcSaveAction,
  degatsLances: number,
  passed: boolean,
  derobade?: { conditions: readonly string[]; /** V4-118 (H1) : les caractéristiques protégées ; absent : la Dextérité. */ evasion?: Esquive; /** V4-247 (Cercle de pouvoir) */ reussiteSansDegats?: boolean },
): { degats: number; etats: string[] } {
  const degats = a.failDamage
    ? degatsAvecDerobade({ degats: degatsLances, reussie: passed, moitieSurReussite: a.halfOnSuccess, ability: a.ability, evasion: derobade === undefined ? false : (derobade.evasion ?? true), conditions: derobade?.conditions ?? [], ...(derobade?.reussiteSansDegats ? { reussiteSansDegats: true } : {}) })
    : 0;
  return { degats, etats: !passed && a.failCondition ? [a.failCondition, ...(a.etatsLies ?? [])] : [] };
}
