import { avantageContreInsaisissable } from "./roublard";
import type { ButDeCombat } from "./combatMinds";
/**
 * ADR 0121, V3.2-73 — Les attaques d'un PNJ à fiche allégée (bloc `statblock`,
 * ADR 0118), lues dans le texte de ses actions tel que le SRD 2024 l'écrit :
 * « Melee Attack Roll: +3, reach 5 ft. Hit: 4 (1d6 + 1) Slashing damage. »
 *
 * Le bonus d'attaque et les dés viennent de la fiche, jamais de l'IA
 * (règle 8). Les dés se lancent côté serveur ; ici, seulement la lecture.
 * Une action qui n'est pas un jet d'attaque (Attaques multiples, une
 * sauvegarde) ne donne rien : le tour du PNJ ne la propose pas encore.
 *
 * Les jets de compétence et de sauvegarde des PNJ (V3.2-52) sont en fin de
 * fichier.
 */

import { SKILL_ABILITIES, type Ability, type Skill } from "./abilities";
import type { FormulaNode } from "../formula/ast";
import { runEffectList } from "./effectList";
import type { EffectNode, ResolvedEffect, TriggerActorState } from "./triggers";

export interface NpcDamage {
  /** 0 avec `faces` 0 : des dégâts fixes (« Hit: 1 Bludgeoning damage »). */
  count: number;
  faces: number;
  bonus: number;
  /** En minuscules, en anglais comme dans le SRD : `slashing`, `piercing`… */
  type: string;
}

export interface NpcAttack {
  name: string;
  melee: boolean;
  ranged: boolean;
  attackBonus: number;
  damage: NpcDamage[];
  /**
   * V4-104 — ce que la touche fait en plus des dégâts, en effets du vocabulaire
   * commun : un état sans condition ni durée (« The target has the Grappled
   * condition »), une sauvegarde simple. Absent : rien. Un effet sous condition
   * (« If the target is a Large or smaller creature… ») attend le filtre de
   * cible de V4-107 et n'est pas joué.
   */
  onHit?: EffectNode[];
}

const JET = /(Melee or Ranged|Melee|Ranged) Attack Roll:\s*([+\-−]\s*\d+)/i;
const DES = /\((\d+)d(\d+)(?:\s*([+\-−])\s*(\d+))?\)\s*([A-Za-z]+) damage/gi;
const FIXES = /Hit:\s*(\d+)\s+([A-Za-z]+) damage/i;

const entier = (s: string): number => Number(s.replace(/\s/g, "").replace("−", "-"));

const ABILITY_BY_NAME: Readonly<Record<string, Ability>> = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };
const ETAT_SEUL = /^(?:The target|It) has the (\w+) condition(?: \(escape DC \d+\))?\.?$/;
const SAUVEGARDE = /^(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+)\.?$/;
const ECHEC_DEGATS = /^Failure: \d+ \((\d+)d(\d+)(?:\s*([+\-−])\s*(\d+))?\) ([A-Za-z]+) damage\.?$/;
const ECHEC_ETAT = /^Failure: The target has the (\w+) condition\.?$/;

/** Les dés d'une partie de dégâts, en formule : `1d6 + 2`, `4` (dégâts fixes). */
export function formuleDeDegats(d: NpcDamage): FormulaNode {
  const des: FormulaNode | null = d.count > 0 ? { op: "dice", count: d.count, faces: d.faces } : null;
  if (!des) return { op: "num", value: d.bonus };
  if (d.bonus === 0) return des;
  return d.bonus > 0 ? { op: "add", args: [des, { op: "num", value: d.bonus }] } : { op: "sub", args: [des, { op: "num", value: -d.bonus }] };
}

/**
 * V4-104 — les phrases qui suivent les dégâts d'un « Hit: », en effets sur la
 * cible. Seulement ce qui se lit sans doute : un état posé sans condition ni
 * durée, une sauvegarde dont l'échec inflige des dégâts ou pose un état sans
 * durée. Le reste (sous condition, durées, échecs en deux temps) n'est pas joué.
 */
function effetsALaTouche(text: string): EffectNode[] {
  const apres = text.split(/Hit:/i)[1];
  if (!apres) return [];
  const phrases = apres.split(/(?<=\.)\s+(?=[A-Z])/).slice(1).map((p) => p.trim());
  const out: EffectNode[] = [];
  for (let i = 0; i < phrases.length; i++) {
    const etat = ETAT_SEUL.exec(phrases[i]!);
    if (etat) {
      out.push({ action: "apply_condition", who: "target", key: etat[1]!.toLowerCase() });
      continue;
    }
    const sauvegarde = SAUVEGARDE.exec(phrases[i]!);
    const suite = phrases[i + 1] ?? "";
    if (!sauvegarde) continue;
    const ability = ABILITY_BY_NAME[sauvegarde[1]!.toLowerCase()]!;
    const dc: FormulaNode = { op: "num", value: Number(sauvegarde[2]) };
    const degats = ECHEC_DEGATS.exec(suite);
    const etatEchec = ECHEC_ETAT.exec(suite);
    if (degats) {
      const signe = degats[3] === "-" || degats[3] === "−" ? -1 : 1;
      const d: NpcDamage = { count: Number(degats[1]), faces: Number(degats[2]), bonus: degats[4] ? signe * Number(degats[4]) : 0, type: degats[5]!.toLowerCase() };
      out.push({ action: "saving_throw", who: "target", ability, dc, on_fail: [{ action: "deal_damage", who: "target", amount: formuleDeDegats(d), damage_type: d.type }] });
    } else if (etatEchec) {
      out.push({ action: "saving_throw", who: "target", ability, dc, on_fail: [{ action: "apply_condition", who: "target", key: etatEchec[1]!.toLowerCase() }] });
    }
    i++;
  }
  return out;
}

/** V4-104 (brique C2) — l'attaque d'un PNJ comme effet du vocabulaire commun : le jet, puis ses dégâts et ce que la touche fait. */

export function effetDAttaque(attack: NpcAttack): EffectNode {
  return {
    action: "attack",
    who: "target",
    reach: attack.melee ? "melee" : "ranged",
    source: "weapon",
    bonus: { op: "num", value: attack.attackBonus },
    on_hit: [
      ...attack.damage.map((d): EffectNode => ({ action: "deal_damage", who: "target", amount: formuleDeDegats(d), damage_type: d.type })),
      ...(attack.onHit ?? []),
    ],
  };
}

export function npcAttackFromAction(action: { name: string; text: string }): NpcAttack | null {
  const jet = JET.exec(action.text);
  if (!jet) return null;
  const portee = jet[1]!.toLowerCase();
  const damage: NpcDamage[] = [];
  for (const m of action.text.matchAll(DES)) {
    const signe = m[3] === "-" || m[3] === "−" ? -1 : 1;
    damage.push({ count: Number(m[1]), faces: Number(m[2]), bonus: m[4] ? signe * Number(m[4]) : 0, type: m[5]!.toLowerCase() });
  }
  if (damage.length === 0) {
    const fixes = FIXES.exec(action.text);
    if (fixes) damage.push({ count: 0, faces: 0, bonus: Number(fixes[1]), type: fixes[2]!.toLowerCase() });
  }
  const onHit = effetsALaTouche(action.text);
  return {
    name: action.name,
    melee: portee !== "ranged",
    ranged: portee !== "melee",
    attackBonus: entier(jet[2]!),
    damage,
    ...(onHit.length > 0 ? { onHit } : {}),
  };
}

export function npcAttacks(actions: readonly { name: string; text: string }[]): NpcAttack[] {
  return actions.map(npcAttackFromAction).filter((a): a is NpcAttack => a !== null);
}

/** Les types de dégâts du SRD en mots, pour le fait que lit le récit. */
export const DAMAGE_TYPE_LABELS_FR: Record<string, string> = {
  slashing: "tranchants",
  piercing: "perforants",
  bludgeoning: "contondants",
  poison: "de poison",
  fire: "de feu",
  cold: "de froid",
  lightning: "de foudre",
  acid: "d'acide",
  necrotic: "nécrotiques",
  radiant: "radiants",
  psychic: "psychiques",
  thunder: "de tonnerre",
  force: "de force",
};

/**
 * ADR 0121, point 5 — La tactique fixe du tour d'un PNJ : frapper un ennemi
 * qu'il peut atteindre, la personne qui joue d'abord (c'est l'histoire qu'on
 * raconte), avec l'attaque qui fait le plus de dégâts en moyenne. Au contact
 * ou proche (≤ 9 m, un déplacement), le corps à corps ; loin, à distance ;
 * loin sans arme à distance, il s'approche ; sans attaque, il esquive.
 * Le choix par l'IA dans une liste fermée viendra par-dessus (V3.2-73, suite).
 */
export type ZoneCombat = "engaged" | "near" | "far";

export type ActionPnj =
  | { kind: "attack"; attack: NpcAttack; targetId: string; /** Il s'est rapproché pour frapper au corps à corps. */ approche: boolean }
  | { kind: "approach" }
  | { kind: "dodge" };

export function moyenneDegats(attack: NpcAttack): number {
  return attack.damage.reduce((s, d) => s + (d.count * (d.faces + 1)) / 2 + d.bonus, 0);
}

export function tactiqueDuPnj(params: {
  zone: ZoneCombat;
  attaques: readonly NpcAttack[];
  /**
   * Les ennemis encore au combat ; `joueur` : la personne qui joue ; `pv` :
   * ses PV ; `menace` : celui qui menace ce que le PNJ défend (l'agresseur
   * pour la défense, la cible pour l'attaque).
   */
  ennemis: readonly { id: string; joueur: boolean; pv?: number; menace?: boolean }[];
  /** ADR 0122 : son but oriente la cible ; sans but, il veut vaincre. */
  but?: ButDeCombat;
}): ActionPnj {
  if (params.ennemis.length === 0) return { kind: "dodge" };
  const but = params.but ?? "vaincre";
  const joueur = params.ennemis.find((e) => e.joueur);
  const menace = params.ennemis.find((e) => e.menace);
  const plusFaible = [...params.ennemis].sort((a, b) => (a.pv ?? Infinity) - (b.pv ?? Infinity))[0];
  const choisi =
    but === "piller" ? plusFaible : but === "arreter" || but === "defendre" || but === "survivre" ? (menace ?? joueur) : joueur;
  const cible = (choisi ?? params.ennemis[0]!).id;
  const meilleure = (lot: NpcAttack[]) => [...lot].sort((a, b) => moyenneDegats(b) - moyenneDegats(a))[0];
  const melee = meilleure(params.attaques.filter((a) => a.melee));
  const distance = meilleure(params.attaques.filter((a) => a.ranged));
  // Qui veut survivre ne va pas au-devant des coups : il se défend au contact, sinon il esquive.
  if (but === "survivre") return params.zone === "engaged" && melee ? { kind: "attack", attack: melee, targetId: cible, approche: false } : { kind: "dodge" };
  if (params.zone !== "far" && melee) return { kind: "attack", attack: melee, targetId: cible, approche: params.zone === "near" };
  if (distance) return { kind: "attack", attack: distance, targetId: cible, approche: false };
  if (melee) return { kind: "approach" };
  return { kind: "dodge" };
}

export interface AttaquePnjResolue {
  naturel: number;
  total: number;
  /** `null` : CA inconnue, pas de verdict (on ne l'invente pas). */
  touche: boolean | null;
  critique: boolean;
  degats: number;
  /** Le détail des dés, pour le journal : « 1d6+1 (4) ». */
  detail: string;
  /** V4-104 : les états que la touche pose sur la cible (clés SRD : `grappled`, `prone`…). */
  etats: string[];
  /** V4-104 : les sauvegardes que la touche a imposées, pour le journal. */
  sauvegardes: { ability: string; dc: number; total: number; passed: boolean }[];
}

/**
 * Le jet d'attaque d'un PNJ et ses dégâts, règles 2024 : un 20 naturel touche
 * et double les dés, un 1 naturel rate, quelle que soit la CA. Les dés
 * viennent de `rng` (serveur : `serverRng`) ; les dégâts ne sont jamais négatifs.
 *
 * V4-104 (ADR 0152 §2) : l'attaque est l'effet « jet d'attaque » (`effetDAttaque`),
 * exécuté par `runEffectList` comme tout effet. `sauvegardes` : les bonus de la
 * cible, pour les sauvegardes que la touche impose (absents : +0).
 */
export function resoudreAttaquePnj(
  attack: NpcAttack,
  ac: number | null,
  rng: { nextInt(max: number): number },
  sauvegardes: Partial<Record<Ability, number>> = {},
  /** V4-70 : deux d20, le plus bas (Sapé) ou le plus haut ; absent, un seul. Se combine avec celui des états. */
  avantage: "normal" | "advantage" | "disadvantage" = "normal",
  /** V4-105 (D9) : ce que les états font à cette attaque et aux sauvegardes de la cible (`situationDAttaque`, `sauvegardeSelonEtats`). */
  etats: Pick<TriggerActorState, "attacksAgainst" | "saveOutcomes"> & {
    /** V4-125 (Insaisissable) : la cible et ses états ; l'avantage final redevient normal (`avantageContreInsaisissable`). */
    insaisissable?: { conditions: readonly string[] };
  } = {},
): AttaquePnjResolue {
  const numbers: Record<string, number> = Object.fromEntries(Object.entries(sauvegardes).map(([k, v]) => [`save.${k}`, v]));
  if (ac !== null) numbers["ac"] = ac;
  // L'avantage choisi (Sapé, V4-70) et celui des états (V4-105) s'annulent s'ils s'opposent ; l'effet `attack` lance les deux d20.
  const desEtats = etats.attacksAgainst?.advantage ?? "normal";
  const combineBrut = avantage === "normal" ? desEtats : desEtats === "normal" || desEtats === avantage ? avantage : "normal";
  const combine = etats.insaisissable ? avantageContreInsaisissable(combineBrut, { elusive: true, conditions: etats.insaisissable.conditions }) : combineBrut;
  const attacksAgainst = { critOnHit: false, noCrit: false, ...etats.attacksAgainst, advantage: combine };
  const r = runEffectList({
    effects: [effetDAttaque(attack)],
    durableEffects: [],
    actorId: "pnj",
    targetIds: ["cible"],
    ctx: { actors: { pnj: { conditions: [], features: [], numbers: {} }, cible: { conditions: [], features: [], numbers, attacksAgainst, ...(etats.saveOutcomes ? { saveOutcomes: etats.saveOutcomes } : {}) } } },
    originId: attack.name,
    currentTurn: null,
    round: null,
    rng,
  });
  // Une liste construite ici, sans référence ni effet qui dure : un refus serait un défaut du moteur.
  if (!r.ok) throw new Error(`Attaque de PNJ « ${attack.name} » : ${r.detail}`);
  const jet = r.effects[0] as Extract<ResolvedEffect, { action: "attack" }>;
  const coups = r.effects.filter((e): e is Extract<ResolvedEffect, { action: "deal_damage" }> => e.action === "deal_damage");
  const morceaux = attack.damage.map((d, i) => {
    const nombre = d.count * (jet.critical ? 2 : 1);
    const montant = coups[i]?.amount ?? 0;
    return nombre > 0 ? `${nombre}d${d.faces}${d.bonus ? (d.bonus > 0 ? `+${d.bonus}` : d.bonus) : ""} (${montant})` : `${d.bonus}`;
  });
  return {
    naturel: jet.natural,
    total: jet.total,
    touche: jet.hit,
    critique: jet.critical,
    degats: Math.max(0, coups.reduce((s, c) => s + c.amount, 0)),
    detail: jet.hit ? morceaux.join(" + ") : "",
    etats: r.effects.flatMap((e) => (e.action === "apply_condition" ? [e.key] : [])),
    sauvegardes: r.effects.flatMap((e) => (e.action === "saving_throw" ? [{ ability: e.ability, dc: e.dc, total: e.total, passed: e.passed }] : [])),
  };
}

/**
 * V3.2-52 — Les actions qu'un PNJ peut tenter hors attaque, en liste fermée :
 * la narration en choisit une (et un palier de difficulté), jamais un nombre
 * (règle 8) ; le moteur lance le dé avec la fiche du PNJ. Une action absente
 * de la liste ne se joue pas : on l'ajoute ici, pas dans le prompt.
 */
export type JetPnj = { kind: "skill"; key: Skill; label: string } | { kind: "save"; key: Ability; label: string };

export const NPC_CHECK_ACTIONS = {
  soulever: { kind: "skill", key: "athletics", label: "soulever" },
  pousser: { kind: "skill", key: "athletics", label: "pousser" },
  grimper: { kind: "skill", key: "athletics", label: "grimper" },
  courir: { kind: "skill", key: "athletics", label: "courir" },
  nager: { kind: "skill", key: "athletics", label: "nager" },
  sauter: { kind: "skill", key: "athletics", label: "sauter" },
  esquiver: { kind: "skill", key: "acrobatics", label: "esquiver" },
  garder_equilibre: { kind: "skill", key: "acrobatics", label: "garder l'équilibre" },
  se_cacher: { kind: "skill", key: "stealth", label: "se cacher" },
  escamoter: { kind: "skill", key: "sleight_of_hand", label: "escamoter" },
  reperer: { kind: "skill", key: "perception", label: "repérer" },
  jauger: { kind: "skill", key: "insight", label: "jauger quelqu'un" },
  fouiller: { kind: "skill", key: "investigation", label: "fouiller" },
  mentir: { kind: "skill", key: "deception", label: "mentir" },
  convaincre: { kind: "skill", key: "persuasion", label: "convaincre" },
  intimider: { kind: "skill", key: "intimidation", label: "intimider" },
  calmer_animal: { kind: "skill", key: "animal_handling", label: "calmer un animal" },
  soigner: { kind: "skill", key: "medicine", label: "soigner" },
  pister: { kind: "skill", key: "survival", label: "pister" },
  se_souvenir: { kind: "skill", key: "history", label: "se souvenir" },
  resister_poison: { kind: "save", key: "con", label: "résister (Constitution)" },
  resister_esprit: { kind: "save", key: "wis", label: "résister (Sagesse)" },
  echapper: { kind: "save", key: "dex", label: "échapper (Dextérité)" },
} as const satisfies Record<string, JetPnj>;
export type NpcCheckAction = keyof typeof NPC_CHECK_ACTIONS;
export const NPC_CHECK_ACTION_KEYS = Object.keys(NPC_CHECK_ACTIONS) as [NpcCheckAction, ...NpcCheckAction[]];

/** Les noms de compétence d'une fiche (« Skill: Perception », « Discrétion »), en anglais ou en français, vers la clé `Skill`. */
const NOMS_DE_COMPETENCE: Readonly<Record<string, Skill>> = {
  acrobaties: "acrobatics",
  dressage: "animal_handling",
  arcanes: "arcana",
  athletisme: "athletics",
  tromperie: "deception",
  histoire: "history",
  perspicacite: "insight",
  medecine: "medicine",
  representation: "performance",
  escamotage: "sleight_of_hand",
  discretion: "stealth",
  survie: "survival",
};

function cleDeCompetence(nom: string): Skill | null {
  const net = nom
    .replace(/^skill:\s*/i, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (net in SKILL_ABILITIES) return net as Skill;
  return NOMS_DE_COMPETENCE[net] ?? null;
}

const modificateur = (valeur: number): number => Math.floor((valeur - 10) / 2);

/**
 * Le modificateur du jet, lu sur la fiche allégée : le bonus de compétence ou
 * de sauvegarde quand la fiche le porte (il est déjà total dans le SRD),
 * sinon le modificateur de la caractéristique.
 */
export function modificateurJetPnj(
  fiche: { abilities: Record<Ability, number>; skills?: Record<string, number>; saving_throws?: Partial<Record<Ability, number>> },
  jet: JetPnj
): number {
  if (jet.kind === "save") return fiche.saving_throws?.[jet.key] ?? modificateur(fiche.abilities[jet.key]);
  for (const [nom, bonus] of Object.entries(fiche.skills ?? {})) if (cleDeCompetence(nom) === jet.key) return bonus;
  return modificateur(fiche.abilities[SKILL_ABILITIES[jet.key]]);
}

/**
 * Un test de PNJ, règles 2024 : d20 + modificateur contre le DD ; ni le 20 ni
 * le 1 ne décident seuls. V4-105 : `selonEtats` (`sauvegardeSelonEtats`,
 * `testSelonEtats`) — ratée d'office sans lancer de dé (Paralysé contre une
 * sauvegarde de Force), ou deux d20 dont on garde le meilleur, le pire.
 */
export function resoudreJetPnj(
  mod: number,
  dc: number,
  rng: { nextInt(max: number): number },
  selonEtats: "fail" | "advantage" | "disadvantage" | "normal" | null = null
): { naturel: number; total: number; reussi: boolean; automatique?: true } {
  if (selonEtats === "fail") return { naturel: 0, total: 0, reussi: false, automatique: true };
  const premier = rng.nextInt(20) + 1;
  const deux = selonEtats === "advantage" || selonEtats === "disadvantage";
  const second = deux ? rng.nextInt(20) + 1 : premier;
  const naturel = selonEtats === "advantage" ? Math.max(premier, second) : selonEtats === "disadvantage" ? Math.min(premier, second) : premier;
  const total = naturel + mod;
  return { naturel, total, reussi: total >= dc };
}

/**
 * V3.2-82 — Les jets opposés (règles 2024) : quand le personnage ment à un
 * PNJ, se cache de lui ou lui fait les poches, la cible lance son propre jet
 * et son total devient le DD. Les autres compétences gardent le palier du
 * classement : ici, seulement les oppositions que les règles nomment.
 */
const OPPOSITIONS: Partial<Record<Skill, JetPnj>> = {
  deception: { kind: "skill", key: "insight", label: "Perspicacité" },
  stealth: { kind: "skill", key: "perception", label: "Perception" },
  sleight_of_hand: { kind: "skill", key: "perception", label: "Perception" },
};

/** Le jet que la cible oppose à cette compétence du personnage, ou `null`. */
export function jetOppose(skill: Skill): JetPnj | null {
  return OPPOSITIONS[skill] ?? null;
}

/** Le DD d'un jet opposé : le total du PNJ (dé du serveur + modificateur de sa fiche), ou `null` sans opposition. */
export function ddOppose(
  fiche: Parameters<typeof modificateurJetPnj>[0],
  skill: Skill,
  rng: { nextInt(max: number): number },
  /** V4-105 : l'avantage ou le désavantage que ses états donnent à ce test (`testSelonEtats`). */
  avantage: "normal" | "advantage" | "disadvantage" = "normal"
): number | null {
  const jet = jetOppose(skill);
  if (!jet) return null;
  return resoudreJetPnj(modificateurJetPnj(fiche, jet), 0, rng, avantage).total;
}

/** V3.2-118, repris par V4-105 : lu dans le profil d'états (`etats.ts`, brique D8). */
export { empecheDAgir } from "./etats";
