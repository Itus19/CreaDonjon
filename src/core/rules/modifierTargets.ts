import { ABILITIES, BONUS_ACTION_OPTIONS, PASSIVE_SKILLS, SENSES, SKILLS, SPECIAL_SPEEDS, type Ability, type ModifierOp, type Sense, type Skill, type SpecialSpeed } from "./sheet";
import { SPELL_DAMAGE_TYPES, SPELL_SCHOOLS } from "../schemas/rule-blocks/spellBlocks";
import { SRD_CONDITION_KEYS } from "./etats";
import { WORLD_CAPABILITIES } from "./capacitesDeMonde";

/** V4-171 : les listes de sorts des classes lanceuses (`classes` du bloc `spell_casting`). */
export const LISTES_DE_SORTS = ["bard", "cleric", "druid", "paladin", "ranger", "sorcerer", "warlock", "wizard"] as const;

/**
 * Catalogue FERME des cibles qu'un modificateur declare (bloc `modifiers`,
 * specs/regles-blocs.md) peut viser — jamais une chaine libre saisie par
 * l'utilisateur (CLAUDE.md, "l'utilisateur ne voit jamais de JSON"). Chaque
 * entree correspond a une cible reellement lue par `characterSheet()`
 * (src/core/rules/sheet.ts) : proposer une cible ici que le moteur ignore
 * (ex. "initiative", jamais calculee — voir DerivedSheet) serait une
 * promesse non tenue. Pur — aucune etiquette FR ici, elles vivent dans
 * `src/i18n/fr.ts` (CLAUDE.md regle 11) et se composent a l'affichage.
 */
export type ModifierTargetCategory =
  | "ac"
  | "speed"
  /** V4-195 (Résistance, le sort mineur) : des dégâts d'un type réduits d'un dé. */
  | "damage_reduction"
  | "hp_max"
  | "ability"
  | "save"
  | "skill"
  /** V3.1-155 (ADR 0074) : cibles de jet et cibles nouvelles. */
  | "attack"
  | "damage"
  | "crit"
  | "speed_special"
  | "sense"
  | "prof"
  | "ac_unarmored"
  /** V3.1-178 : une valeur passive seule (Perception, Intuition, Investigation). */
  | "passive"
  /** V3.1-164 (ADR 0076) : attaques par action, actions permises en action bonus. */
  | "attacks"
  | "bonus_action"
  /** V3.1-168 (ADR 0077) : résistance, vulnérabilité, immunité à un type de dégâts. */
  | "defense"
  /** V3.1-180 (ADR 0078) : lumière émise (mètres) ; étiquettes qui ne peuvent pas viser (M15). */
  | "light"
  | "untargetable"
  /** L'initiative, un test de Dextérité : bonus (Vigilant), avantage (Athlète accompli). */
  | "initiative"
  /** ADR 0119 : le plancher de chaque dé de dégâts (Armes à deux mains). */
  | "die_min"
  /** Combat à deux armes : le modificateur aux dégâts de l'attaque en plus d'une arme Légère. */
  | "light_extra"
  /** V4-70 (Survivant) : l'avantage aux jets contre la mort, et le plus petit d20 qui vaut un 20. */
  | "death_save"
  /** V4-125 : Esquive totale, Insaisissable (des drapeaux lus par le moteur). */
  | "defense_trait"
  | "cover"
  /** V4-125 (Monte-en-l'air) : le saut calculé avec la Dextérité. */
  | "jump"
  | "jump_bonus"
  /** V4-125 (Utilisation d'objets magiques) : le nombre d'objets harmonisés à la fois. */
  | "attunement"
  /** V4-130 (Savoir primal) : une compétence tentée avec la Force. */
  | "skill_str"
  /** V4-130 (Rage aveugle) : un état qui ne prend pas. */
  | "condition_immunity"
  /** V4-134 : le DD des sauvegardes de sort (Sorcellerie innée : +1). */
  | "spell_dc"
  /** V4-167 (Fureur élémentaire améliorée) : des mètres de portée en plus pour les sorts mineurs (`porteeDuSortMineur`). */
  | "spell_range"
  /** V4-110 (E12) : une capacité de monde, étiquette fermée (`capacitesDeMonde.ts`). */
  | "world"
  /** V4-171 : les soins renforcés (Domaine de la Vie), des drapeaux lus par `castSpell` et l'activation. */
  | "heal"
  /** V4-172 : le dé d'Arts martiaux (faces), posé sans armure ni bouclier. */
  | "martial_arts"
  /** V4-195 (Crosse des druides) : le gourdin ou le bâton tenu frappe par la caractéristique d'incantation, avec ce dé. */
  | "spell_weapon";

export interface ModifierTargetOption {
  target: string;
  category: ModifierTargetCategory;
  ability?: Ability;
  skill?: Skill;
  /** V3.1-155 : arme ou sort, pour une attaque, des dégâts ou une plage de critique. */
  kind?: "weapon" | "spell";
  /** V3.1-155 : type de dégâts (`damage.spell.fire`). */
  damageType?: string;
  /** V4-129 : école de magie du sort (`damage.spell.school.evocation`, Évocation améliorée). */
  school?: string;
  speed?: SpecialSpeed;
  sense?: Sense;
}

export const MODIFIER_TARGET_OPTIONS: readonly ModifierTargetOption[] = [
  { target: "ac", category: "ac" },
  { target: "speed", category: "speed" },
  { target: "hp.max", category: "hp_max" },
  ...ABILITIES.map((a): ModifierTargetOption => ({ target: `ability.${a}`, category: "ability", ability: a })),
  ...ABILITIES.map((a): ModifierTargetOption => ({ target: `save.${a}`, category: "save", ability: a })),
  ...SKILLS.map((s): ModifierTargetOption => ({ target: `skill.${s}`, category: "skill", skill: s })),
  // V3.1-155 (ADR 0074) — lues par `characterSheet()` et `rollBonus()`.
  { target: "save", category: "save" },
  { target: "attack", category: "attack" },
  { target: "attack.weapon", category: "attack", kind: "weapon" },
  { target: "attack.spell", category: "attack", kind: "spell" },
  // V4-130 : une attaque d'arme faite avec cette caractéristique (Témérité : la Force).
  ...ABILITIES.map((a): ModifierTargetOption => ({ target: `attack.weapon.${a}`, category: "attack", kind: "weapon", ability: a })),
  { target: "damage", category: "damage" },
  { target: "damage.weapon", category: "damage", kind: "weapon" },
  { target: "damage.spell", category: "damage", kind: "spell" },
  // V4-195 (Malédiction) : des dés en plus sur une cible d'un sort qui la blesse, lus cible par cible (`desSurLaCibleDuSort`).
  { target: "damage.spell_target", category: "damage", kind: "spell" },
  ...ABILITIES.map((a): ModifierTargetOption => ({ target: `damage.weapon.${a}`, category: "damage", kind: "weapon", ability: a })),
  ...SPELL_DAMAGE_TYPES.map((t): ModifierTargetOption => ({ target: `damage.spell.${t}`, category: "damage", kind: "spell", damageType: t })),
  ...SPELL_SCHOOLS.map((sc): ModifierTargetOption => ({ target: `damage.spell.school.${sc.toLowerCase()}`, category: "damage", kind: "spell", school: sc })),
  // V4-167 : les dégâts d'un sort mineur (Incantation surpuissante du druide).
  { target: "damage.spell.cantrip", category: "damage", kind: "spell" },
  // V4-171 : les sorts mineurs d'une liste de classe seulement (Incantation puissante du clerc, du druide).
  ...LISTES_DE_SORTS.map((l): ModifierTargetOption => ({ target: `damage.spell.cantrip.${l}`, category: "damage", kind: "spell" })),
  { target: "crit_range", category: "crit" },
  { target: "crit_range.weapon", category: "crit", kind: "weapon" },
  ...SPECIAL_SPEEDS.map((sp): ModifierTargetOption => ({ target: `speed.${sp}`, category: "speed_special", speed: sp })),
  ...SENSES.map((se): ModifierTargetOption => ({ target: `sense.${se}`, category: "sense", sense: se })),
  { target: "prof.weapon.simple", category: "prof" },
  { target: "prof.weapon.martial", category: "prof" },
  { target: "prof.armor.light", category: "prof" },
  { target: "prof.armor.medium", category: "prof" },
  { target: "prof.armor.heavy", category: "prof" },
  { target: "prof.armor.shield", category: "prof" },
  { target: "ac.unarmored", category: "ac_unarmored" },
  { target: "ac.unarmored_no_shield", category: "ac_unarmored" },
  // V5-31 : sans classes, un niveau qui compte parmi les défenses tant qu'on ne porte pas d'armure.
  { target: "ac.unarmored_defense", category: "ac_unarmored" },
  ...PASSIVE_SKILLS.map((s): ModifierTargetOption => ({ target: `passive.${s}`, category: "passive", skill: s })),
  { target: "attacks_per_action", category: "attacks" },
  // V4-137 : Lame assoiffée, Lame dévorante — avec l'arme de pacte seulement.
  { target: "attacks_per_action.pact", category: "attacks" },
  // V4-195 (Lenteur) : une seule attaque par action Attaque.
  { target: "attacks_per_action.one", category: "attacks" },
  // V4-195 (Lenteur) : la chance, en pourcentage, qu'un sort à composante somatique échoue.
  { target: "spell_failure.somatic", category: "spell_dc" },
  { target: "extra_action.limited", category: "attacks" },
  ...BONUS_ACTION_OPTIONS.map((a): ModifierTargetOption => ({ target: `action_as_bonus.${a}`, category: "bonus_action" })),
  ...(["resist", "vulnerable", "immune"] as const).flatMap((d) =>
    SPELL_DAMAGE_TYPES.map((t): ModifierTargetOption => ({ target: `${d}.${t}`, category: "defense", damageType: t }))
  ),
  ...SPELL_DAMAGE_TYPES.map((t): ModifierTargetOption => ({ target: `damage_reduction.${t}`, category: "damage_reduction", damageType: t })),
  { target: "light.bright", category: "light" },
  { target: "light.dim", category: "light" },
  // `immune.spell.<clé>` vise un sort précis : il se saisit en données, pas dans cette liste fermée.
  { target: "untargetable.divination", category: "untargetable" },
  { target: "initiative", category: "initiative" },
  // V4-126 : Réflexes de voleur, un second tour au round 1 à l'Initiative moins la valeur.
  { target: "initiative.second_turn", category: "initiative" },
  { target: "spell_dc", category: "spell_dc" },
  { target: "spell_range.cantrip", category: "spell_range" },
  { target: "die_min.weapon", category: "die_min", kind: "weapon" },
  { target: "light_extra.ability_damage", category: "light_extra", kind: "weapon" },
  { target: "death_save", category: "death_save" },
  { target: "death_save.crit_range", category: "death_save" },
  { target: "evasion", category: "defense_trait" },
  // V4-118 (H1) : l'Esquive totale sur une autre caractéristique (une règle maison) ; `evasion` seule vaut la Dextérité.
  ...ABILITIES.map((a): ModifierTargetOption => ({ target: `evasion.${a}`, category: "defense_trait", ability: a })),
  // V4-118 (H3, H5) : échanger l'Initiative (Vigilant) ; la moitié des dégâts d'un sort raté (Sort mineur appuyé : `.cantrip`).
  // `damage.spell.key.<clé>` (H2) vise un sort précis : comme `immune.spell.<clé>`, il se saisit en données.
  { target: "initiative.swap", category: "defense_trait" },
  { target: "spell_miss.half_damage", category: "defense_trait" },
  { target: "spell_miss.half_damage.cantrip", category: "defense_trait" },
  { target: "attacks_against.no_advantage", category: "defense_trait" },
  // V4-118 (H10) : ignorer l'abri partiel et important d'une cible (toute attaque, arme à distance, attaque de sort).
  { target: "cover.ignore", category: "defense_trait" },
  { target: "cover.ignore.ranged_weapon", category: "defense_trait" },
  { target: "cover.ignore.spell_attack", category: "defense_trait" },
  // V4-197 (Omniprésence) : un Croc-en-jambe de Frappe malicieuse vise aussi une seconde créature (lu par le moteur).
  { target: "cunning_strike.trip_second_target", category: "defense_trait" },
  // V4-197 (Vengeur implacable) : l'attaque d'Opportunité qui touche arrête la cible, puis le porteur bouge.
  { target: "opportunity_hit.speed_zero", category: "defense_trait" },
  { target: "opportunity_hit.move_half", category: "defense_trait" },
  // V4-197 (Ange vengeur) : un vol stationnaire, qui ne fait pas tomber (lu par le moteur).
  { target: "fly.hover", category: "defense_trait" },
  // V4-197 (Révélation incarnée : Déplacement sinueux) : se dégager d'une empoignade pour 1,50 m de déplacement, sans jet.
  { target: "escape.by_movement", category: "defense_trait" },
  /** V4-197 (Vision ombreuse) : dans les Ténèbres, Invisible pour qui ne le voit que par sa vision dans le noir. */
  { target: "sight.unseen_by_darkvision", category: "defense_trait" },
  // V4-197 (Rossée de racines) : à son tour, une arme lourde ou polyvalente au corps à corps joue aussi cette botte.
  { target: "weapon_mastery.extra.push", category: "defense_trait" },
  { target: "weapon_mastery.extra.topple", category: "defense_trait" },
  // V4-197 (Rossée de racines) : à son tour, l'allonge d'une arme lourde ou polyvalente grandit de ces mètres.
  { target: "reach.own_turn.heavy_versatile", category: "defense_trait" },
  // V4-197 (Harmonisation élémentaire) : l'allonge des attaques à mains nues grandit de ces mètres.
  { target: "reach.unarmed", category: "defense_trait" },
  // V4-197 (Voie du Cœur sauvage : Loup, Lion) : les attaques des autres autour du porteur, à ces mètres (`fauvesDuCoup.ts`).
  { target: "ally_attacks.advantage_near_bearer", category: "defense_trait" },
  { target: "enemy_attacks.disadvantage_vs_others", category: "defense_trait" },
  // V4-197 (Invocation de réplique) : l'Avantage mesuré depuis l'objet de sort du porteur (fauvesDuCoup.ts).
  { target: "self_attacks.advantage_with_own_object", category: "defense_trait" },
  { target: "party_attacks.advantage_near_own_object", category: "defense_trait" },
  { target: "spell_origin.own_object", category: "defense_trait" },
  { target: "jump.dex", category: "jump" },
  { target: "attunement_slots", category: "attunement" },
  // V4-130 : Sens du danger, Puissance indomptable (des drapeaux lus par le moteur), Savoir primal, Rage aveugle.
  { target: "danger_sense", category: "defense_trait" },
  // V4-152 : l'abri reçu d'une règle (2 partiel, 5 important), le plus fort l'emporte.
  { target: "cover", category: "cover" },
  { target: "indomitable_might", category: "defense_trait" },
  // V4-173 : Cauchemar de la horde, Infatigable, Chasseur implacable (des drapeaux lus par le moteur).
  { target: "opportunity_attacks_against.disadvantage", category: "defense_trait" },
  { target: "short_rest.exhaustion", category: "defense_trait" },
  { target: "concentration_kept.hunters-mark", category: "defense_trait" },
  ...SKILLS.map((s): ModifierTargetOption => ({ target: `skill_str.${s}`, category: "skill_str", skill: s })),
  ...SRD_CONDITION_KEYS.map((c): ModifierTargetOption => ({ target: `immune_condition.${c}`, category: "condition_immunity" })),
  // V4-110 : les capacités de monde, chacune lue par un seul module (`LECTEUR_DE_CAPACITE`).
  ...WORLD_CAPABILITIES.map((c): ModifierTargetOption => ({ target: c, category: "world" })),
  // V4-171 : Disciple de la Vie, Guérisseur béni, Guérison suprême.
  { target: "heal.slot_bonus", category: "heal" },
  { target: "heal.self_on_others", category: "heal" },
  { target: "heal.max_dice", category: "heal" },
  { target: "heal.received_max", category: "heal" },
  // V4-172 : le dé d'Arts martiaux et Frappes renforcées (des dégâts de force à mains nues).
  { target: "martial_arts.die", category: "martial_arts" },
  // V4-195 (Crosse des druides) : le dé de dégâts du gourdin ou du bâton (faces, puis nombre de dés).
  { target: "spell_weapon.die", category: "spell_weapon" },
  { target: "spell_weapon.count", category: "spell_weapon" },
  // V4-195 (Modification d'apparence) : la frappe à mains nues d'une arme naturelle, par type ; la valeur est le dé (faces).
  ...(["bludgeoning", "piercing", "slashing"] as const).map((t): ModifierTargetOption => ({ target: `natural_weapon.${t}`, category: "spell_weapon" })),
  // V4-197 (Dégâts bardiques) : le dé de la frappe à mains nues, par la Dextérité.
  ...(["bludgeoning", "piercing", "slashing"] as const).map((t): ModifierTargetOption => ({ target: `unarmed_strike.${t}`, category: "spell_weapon" })),
  { target: "empowered_strikes", category: "defense_trait" },
  // V4-197 (Attaque supplémentaire de la Vaillance) : un sort mineur d'une action à la place d'une attaque.
  { target: "attack_action.cantrip", category: "defense_trait" },
  // V4-197 (Magie de guerre) : une attaque d'arme par l'action Bonus après un sort d'une action.
  { target: "bonus_attack.after_action_spell", category: "defense_trait" },
  // V4-197 (Magie de guerre améliorée) : un sort jusqu'à ce niveau à la place de deux attaques de l'action Attaque.
  { target: "attack_action.spell_two_attacks", category: "defense_trait" },
  // V4-197 (Arme occulte) : le porteur ne peut être désarmé tant qu'il n'est pas Neutralisé.
  { target: "disarm.immune", category: "defense_trait" },
  // V4-401 (adamantium) : aucun coup critique contre le porteur.
  { target: "critical_against.never", category: "defense_trait" },
  // V4-197 (Formes du cercle) : le FP maximal de la Forme sauvage (le tiers du niveau de Druide).
  { target: "wild_shape.cr_max", category: "defense_trait" },
  // V4-197 (Radiance lunaire) : chaque attaque de la forme peut infliger des dégâts radiants (une jumelle radiante).
  { target: "wild_shape.radiant", category: "defense_trait" },
  // V4-197 (Forme stellaire : Dragon) : le d20 compte au moins cette valeur (tests d'Intelligence, de Sagesse, Concentration).
  { target: "d20_floor.check.str", category: "defense_trait" },
  { target: "d20_floor.check.dex", category: "defense_trait" },
  { target: "d20_floor.check.con", category: "defense_trait" },
  { target: "d20_floor.check.int", category: "defense_trait" },
  { target: "d20_floor.check.wis", category: "defense_trait" },
  { target: "d20_floor.check.cha", category: "defense_trait" },
  { target: "d20_floor.concentration", category: "defense_trait" },
  // V4-197 (Maître télékinétique) : une attaque par l'action Bonus pendant la Concentration sur un sort de l'aptitude.
  { target: "bonus_attack.while_concentrating", category: "defense_trait" },
  { target: "unarmed_strike.after_bardic_inspiration", category: "defense_trait" },
  { target: "jump.double", category: "jump" },
  // V4-197 (Athlète d'exception) : des pieds de plus aux sauts en longueur et en hauteur.
  { target: "jump.bonus", category: "jump_bonus" },
  { target: "speed_halved", category: "defense_trait" },
  // V4-195 (Hâte) : la Vitesse doublée.
  { target: "speed_doubled", category: "defense_trait" },
];

/** Effets valides pour une categorie de cible — ex. la maitrise/l'expertise n'ont de sens que sur une sauvegarde ou une competence, jamais sur la CA. */
export const OPS_BY_TARGET_CATEGORY: Record<ModifierTargetCategory, readonly ModifierOp[]> = {
  ac: ["add", "set", "min"],
  speed: ["add", "set"],
  damage_reduction: ["add"],
  hp_max: ["add", "set"],
  ability: ["add", "set"],
  save: ["add", "proficiency", "advantage", "disadvantage"],
  skill: ["add", "proficiency", "expertise", "advantage", "disadvantage"],
  attack: ["add", "advantage", "disadvantage"],
  damage: ["add"],
  crit: ["set"],
  speed_special: ["add", "set", "max"],
  // V4-197 (Artiste des ombres) : `add`, une portée en plus de celle qu'on a déjà (ou à partir de rien).
  sense: ["set", "max", "add"],
  prof: ["proficiency"],
  ac_unarmored: ["set"],
  // L'avantage et le désavantage passent par la compétence (`skill.<clé>`), qui les répercute en ±5.
  passive: ["add"],
  attacks: ["set", "max"],
  bonus_action: ["set"],
  defense: ["set"],
  light: ["set", "max"],
  untargetable: ["set"],
  initiative: ["add", "advantage", "disadvantage"],
  die_min: ["set"],
  light_extra: ["set"],
  death_save: ["advantage", "set"],
  defense_trait: ["set"],
  cover: ["max"],
  jump: ["set"],
  jump_bonus: ["add"],
  attunement: ["set", "max"],
  skill_str: ["set"],
  condition_immunity: ["set"],
  spell_dc: ["add"],
  spell_range: ["add"],
  world: ["set", "max"],
  heal: ["set"],
  martial_arts: ["set", "max"],
  spell_weapon: ["set", "max"],
};

/** `add`/`set`/`min`/`max` portent un montant ; les quatre autres (avantage, desavantage, maitrise, expertise) sont des drapeaux, jamais de valeur associee (meme distinction que `Modifier.value` dans sheet.ts, optionnel). */
export function modifierOpNeedsValue(op: ModifierOp): boolean {
  return op === "add" || op === "set" || op === "min" || op === "max";
}

export function modifierTargetOption(target: string): ModifierTargetOption | undefined {
  return MODIFIER_TARGET_OPTIONS.find((o) => o.target === target);
}
