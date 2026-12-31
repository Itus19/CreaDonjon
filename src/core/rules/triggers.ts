import { CIELS, type Ciel } from "../weather/cielAppele";
import { z } from "zod";
import type { Rng } from "../dice/rng";
import type { FormulaNode } from "../formula/ast";
import { evaluate } from "../formula/evaluate";
import { doubleDiceCounts } from "../formula/doubleDice";
import { SITUATIONS, zFormulaNode, type Situation } from "../schemas/rule-blocks/primitives";
import { BUDGET_KINDS, type BudgetKind } from "./actionBudget";
import type { Modifier } from "./sheet";
import { brancheAvecDerobade, type Esquive } from "./roublard";
import { REVEAL_EFFECT_KINDS, type RevealEffectKind } from "./reveler";
import { TAILLES, type Taille } from "./tailles";
import { RAISE_UNITS, type RaiseUnit } from "./relever";
import { EFFECT_TAGS } from "./dissiper";
import { DE_DE_TABLE_MAX, erreurDePlages, TABLE_ENTREES_MAX, tableSansRemiseCle, tirerSansRemise, tirerSurTable } from "./tableTiree";
import { lancerUnDeDeBonus } from "../dice/roll";
import { FERMETURES, OPERATIONS_SUR_OBJET, type Fermeture, type OperationSurObjet } from "./objetDuMonde";
import { SENS_D_ILLUSION, type SensDIllusion } from "./illusion";
import { DESTINATIONS_LOINTAINES, type DestinationLointaine } from "./voyageLointain";

/**
 * V3-A1 — Les declencheurs, en donnees (specs/moteur-de-jeu.md §4).
 *
 * Module PUR : aucun import de `next`, `react` ni `@supabase` (regle ESLint
 * de CLAUDE.md). Aucune I/O, aucun `Math.random()` — le RNG est injecte.
 *
 * Le pari de ce fichier : une regle comme « la concentration se rompt quand
 * on subit des degats » doit s'ecrire ENTIEREMENT en donnees. Le mot
 * "concentration" n'apparait nulle part ici, et c'est le test qui compte
 * (`triggers.test.ts`, cas dore n° 1). Si une regle exige d'ajouter du code
 * specifique dans ce fichier, le mecanisme est mauvais — et la spec §3
 * demande d'en tenir le compte : a la troisieme, on rouvre la question.
 */

/** Vocabulaire FERME (spec §4). Ajouter un evenement est une decision consignee en ADR, jamais un ajout a la volee. */
export const TRIGGER_EVENTS = [
  "turn_start",
  "turn_end",
  "round_start",
  "round_end",
  "attack_hit",
  "attack_miss",
  "damage_taken",
  "damage_dealt",
  "save_passed",
  "save_failed",
  // ADR 0028 : le jeu hors combat n'emettait rien. Strictement symetriques
  // de `save_passed`/`save_failed`, et leur producteur existe deja
  // (`rollAbilityCheck`, `rollSkillCheck`).
  "check_passed",
  "check_failed",
  "condition_applied",
  "condition_removed",
  "spell_cast",
  "movement",
  "short_rest",
  "long_rest",
  "enters_area",
  "dies",
  // V4-109 (brique A10, ADR 0153) : tomber à 0 PV sans être tué sur le coup, distinct de « meurt ».
  // Les deux faces, comme `damage_taken`/`damage_dealt` : celui qui tombe, celui qui l'y fait tomber.
  "drops_to_zero",
  "reduces_to_zero",
  // V4-133 (ADR 0161) : le sujet vient de payer une action, une action Bonus ou une Réaction
  // (« aussitôt après que vous avez entrepris une action » : Fusion avec l'ombre).
  "action_taken",
  // V4-197 (Voile psychique, ADR 0180) : le sujet vient d'imposer une sauvegarde à une autre créature.
  "forced_save",
] as const;
export type TriggerEvent = (typeof TRIGGER_EVENTS)[number];

/** Trois zones abstraites, jamais une grille tactique (spec §6). */
export const TRIGGER_ZONES = ["engaged", "near", "far"] as const;
export type TriggerZone = (typeof TRIGGER_ZONES)[number];

/** V4-113 (brique C11) : pousser (`away`) ou attirer (`toward`) de `metres` au plus, depuis `from` (`self` : le porteur). */
export interface ForcedMove {
  metres: number;
  direction: "away" | "toward";
  from: string;
  max_size?: "tiny" | "small" | "medium" | "large" | "huge" | "gargantuan";
  /** V4-197 (Poussée télékinétique) : la direction est au choix (`metres` au plus, n'importe où) ; `direction` reste la place par défaut. */
  free_direction?: true;
}

/** V4-113 (brique C12) : où arrive la téléportation — un point vu, ou un lieu décrit sans le voir (Porte dimensionnelle). */
/** V4-247 (Portail arcanique) : `linked_object`, par l'un des deux objets du sort, à côté de l'autre (`portail.ts`). */
export const TELEPORT_TARGETS = ["seen", "described", "linked_object"] as const;
export type TeleportTarget = (typeof TELEPORT_TARGETS)[number];
const ZONE_RANK: Record<TriggerZone, number> = { engaged: 0, near: 1, far: 2 };

/** Les quatre bornes obligatoires de la spec §4. Sans elles, deux regles qui se repondent bloquent la partie. */
export const TRIGGER_LIMITS = {
  maxChainDepth: 4,
  maxTriggersPerEvent: 32,
  maxEffectsPerTrigger: 8,
} as const;

// ---------------------------------------------------------------------------
// Conditions
// ---------------------------------------------------------------------------

/**
 * Le `if` d'un declencheur.
 *
 * DECISION : type SEPARE de `FormulaNode`, qui reste purement numerique.
 * La spec dit « le `if` est un noeud d'AST, etendu de quelques operations
 * booleennes » ; le prendre au pied de la lettre obligerait `evaluate()` a
 * renvoyer `number | boolean`, donc a toucher un evaluateur, un formateur et
 * un parseur deja eprouves, pour le seul benefice d'un type commun. Ici les
 * feuilles NUMERIQUES restent de vrais `FormulaNode` evalues par
 * `evaluate()` sans la moindre modification : c'est bien « aucune grammaire
 * nouvelle » du cote des nombres, et zero risque du cote des formules.
 */
export type ConditionNode =
  | { op: "and"; args: ConditionNode[] }
  | { op: "or"; args: ConditionNode[] }
  | { op: "not"; args: [ConditionNode] }
  | { op: "eq"; args: [FormulaNode, FormulaNode] }
  | { op: "gte"; args: [FormulaNode, FormulaNode] }
  | { op: "lte"; args: [FormulaNode, FormulaNode] }
  | { op: "has_condition"; who: string; key: string }
  | { op: "has_feature"; who: string; key: string }
  /**
   * ADR 0028 — interroge les etiquettes de l'EVENEMENT, la ou
   * `has_condition`/`has_feature` interrogent un acteur. Sans lui, un
   * `check_failed` ne dirait pas quelle competence, un `spell_cast` quel
   * sort, un `condition_applied` quelle condition : `FiredEvent` ne porte
   * que des nombres, et aucun operateur ne lisait de chaine.
   */
  | { op: "event_has"; key: string }
  /**
   * V4-106 (E6, E7) — une situation du jet ou une sauvegarde contre un état,
   * le vocabulaire des modificateurs en situation (`ModifierCondition`,
   * primitives.ts). Un déclencheur les lit dans les étiquettes de l'événement
   * (`situation:<clé>`, `save_vs_condition:<état>`), comme `event_has`.
   */
  | { op: "situation"; key: Situation }
  | { op: "save_vs_condition"; key: string }
  /**
   * V4-107 (B5) — `who` porte l'effet qui dure `key` (son `id` de fiche) que
   * `from` lui a posé (absent : n'importe qui). Lu dans les marques de l'acteur
   * (`TriggerActorState.marks`), que l'appelant remplit.
   */
  | { op: "bears_effect"; who: string; key: string; from?: string }
  | { op: "in_range"; who: string; of: string; zone: TriggerZone };

// ---------------------------------------------------------------------------
// Effets
// ---------------------------------------------------------------------------

/** V4-107 (D7) : quand un effet peut changer de porteur : toujours, ou seulement si le porteur actuel est tombé. */
export const TRANSFER_WHEN = ["any", "down"] as const;
export type TransferWhen = (typeof TRANSFER_WHEN)[number];

/** V4-114 (G4) : une entrée de table tirée, ses faces (bornes comprises) et ses effets. */
export interface RollTableEntry {
  from: number;
  to: number;
  label: string;
  effects: EffectNode[];
  /** V4-118 (H13) : tirée d'une table sans remise, l'entrée revient quand même (une carte qui retourne dans le jeu). */
  returns?: true;
}

/** V4-104 (brique C2) : corps à corps ou à distance ; d'arme ou de sort. */
export const ATTACK_REACHES = ["melee", "ranged"] as const;
/** V4-55, V4-112 (C16) — ce qu'un effet `reveal` peut révéler : `reveler.ts`. */
export { REVEAL_KINDS, type RevealKind } from "./reveler";
export const ATTACK_SOURCES = ["weapon", "spell"] as const;
export type AttackReach = (typeof ATTACK_REACHES)[number];
export type AttackSource = (typeof ATTACK_SOURCES)[number];

/**
 * V4-122 — les formes au choix d'une convocation (Appel de familier) : une
 * liste fermée de fiches, et peut-être « toute autre créature de ce type et
 * de FP au plus `cr_max` ».
 */
export const zCreatureChoices = z
  .object({
    keys: z
      .array(z.string().min(1).max(200))
      .min(1)
      .max(40)
      .refine((k) => new Set(k).size === k.length, { message: "Une forme apparaît deux fois." }),
    other: z.object({ creature_type: z.string().min(1).max(40), cr_max: z.number().min(0).max(30) }).strict().optional(),
  })
  .strict();
export type CreatureChoices = z.infer<typeof zCreatureChoices>;

/** Vocabulaire d'effets FERME (spec §4), meme discipline que les evenements. */
/** V4-116 (G1) : l'effet sur un objet du monde, sans formule (le même résolu). */
export type MindEffectNode =
  /** V5-40 — effacer un souvenir : la cible oublie une chose qu'elle sait de qui lance (celle que la phrase nomme, sinon la dernière apprise). */
  | { action: "forget"; who: string }
  /** V5-40 — commander au ciel : le temps qu'il fait sur le lieu, le temps que dure le sort (`cielAppele.ts`). */
  | { action: "call_weather"; who: string; sky: Ciel };
export type ObjectEffectNode = {
  action: "object_effect";
  who: string;
  op: OperationSurObjet;
  releases?: Fermeture[];
  suppress_minutes?: number;
  magic?: true;
  max_size_m?: number;
  noise_m?: number;
};

/**
 * V5-41 (`specs/poignees-du-temps-et-de-la-matiere.md`) — le temps et la
 * matière, sans formule (les mêmes résolus) : `who` prend `years` années ; le
 * combat revient au début du tour précédent de `who` ; `pounds` livres de la
 * denrée `from` de son sac deviennent des lots de `to`.
 */
export type TimeMatterNode =
  | { action: "age"; who: string; years: number }
  | { action: "rewind_round"; who: string }
  | { action: "transmute"; who: string; from: string; to: string; pounds: number };

/** V4-116 (G3) : le voyage lointain, sans formule (le même résolu). */
export type TravelFarNode = { action: "travel_far"; who: string; to: DestinationLointaine; travelers: number; familiarity?: true };

export type EffectNode =
  | {
      action: "saving_throw";
      who: string;
      ability: string;
      dc: FormulaNode;
      on_fail?: EffectNode[];
      on_pass?: EffectNode[];
      /** V4-180 (Domination) : la cible a l'Avantage si le lanceur ou ses alliés la combattent (lu par le lanceur, en combat). */
      advantage_if_fighting?: true;
      /** V4-195 (Discours captivant) : la cible que le lanceur ou ses compagnons combattent réussit d'office (lu par l'appelant, issue `success`). */
      success_if_fighting?: true;
      /**
       * V4-247 (Amis) : la cible qui porte déjà cet effet (son `id`), posé par le même lanceur, réussit d'office
       * (« si le sort l'a visée dans les dernières 24 heures ») ; lu par l'appelant, qui connaît ses effets.
       */
      success_if_bears?: string;
      /** V4-193 (Frappe piégeuse) : la cible de cette taille ou plus a l'Avantage ; lu dans son nombre `size` (rang de `TAILLES`). */
      advantage_if_size_at_least?: Taille;
      /**
       * V4-195 (Couteau de glace) : le jet s'étend aux créatures à `splash_m` mètres de la cible.
       * L'exécuteur ne le lit pas (il ne connaît pas le plan) : le lancer solo le joue à part (`eclatsDuSort`).
       */
      splash_m?: number;
      /** V4-247 (Flèche de foudre) : l'explosion vise les voisines seules ; la cible n'en fait pas la sauvegarde. */
      splash_skips_target?: true;
    }
  /**
   * V4-104 (brique C2) — un jet d'attaque de celui qui agit contre `who`.
   * Le bonus se lit dans les nombres de l'attaquant ; la CA, dans ceux de la
   * cible (`ac`). Un 20 naturel touche et double les dés de `on_hit`, un 1
   * naturel rate. Sans CA connue, aucun verdict ni aucune branche.
   */
  | { action: "attack"; who: string; reach: AttackReach; source: AttackSource; bonus: FormulaNode; on_hit?: EffectNode[]; on_miss?: EffectNode[] }
  | { action: "apply_modifier"; who: string; modifier: Modifier }
  | { action: "apply_condition"; who: string; key: string }
  /** V4-151 : `reaction` — la cible n'en sort qu'en dépensant sa Réaction (Mot de pouvoir guérisseur et À terre), si elle l'a encore. */
  | { action: "remove_condition"; who: string; key: string; reaction?: true }
  /**
   * V4-191 : `except_creature_types` — ces dégâts épargnent les créatures de ces types (Traversée des
   * enfers : « si elle n'est pas un Fiélon ») ; retirés par l'exécuteur quand le type de la cible est connu.
   */
  | {
      action: "deal_damage";
      who: string;
      amount: FormulaNode;
      damage_type?: string;
      except_creature_types?: string[];
      ignore_resistance?: true;
      /**
       * V4-118 (H4) : `amount` est UNE réserve, lancée une fois et répartie entre les cibles (`runEffectList`) :
       * selon les parts que le lanceur a choisies, sinon dans l'ordre jusqu'à `max_per_target`, sinon à parts égales.
       */
      pool?: true;
      /** V4-118 (H4) : ce qu'une cible prend au plus de la réserve (formule lue avec les nombres du lanceur). */
      max_per_target?: FormulaNode;
      /** V4-197 : qui agit regagne autant de PV que ces dégâts. */
      drain?: true;
      /**
       * V4-247 (Glas) : le montant sur une cible blessée (PV sous le maximum), à la place de `amount` ; PV inconnus :
       * `amount`. Lu avec le profil de la cible (`sansDegatsEpargnes`), qui le retire de l'effet.
       */
      amount_if_wounded?: FormulaNode;
    }
  /** V4-151 : `full` — tous les points de vie rendus (Mot de pouvoir guérisseur), lus dans les nombres de `who` ; inconnus : `amount`. */
  | {
      action: "heal";
      who: string;
      amount: FormulaNode;
      full?: boolean;
      /** V4-171 (Survivance) : jamais au-delà de la moitié du maximum de `who` (ses nombres `hp.*` ; inconnus, sans plafond). */
      up_to_half?: true;
      /** V4-197 (Chevauchée mécanique) : jamais au-delà de ce qui manque à `who` ; d'une réserve, le reste va aux suivantes. */
      up_to_missing?: true;
      /** V4-197 (Vengeance aveuglante) : la moitié du maximum de PV de `who` (ses nombres `hp.max`) ; inconnu : `amount`. */
      half_of_max?: true;
      /** V4-197 (Chevauchée mécanique) : comme `temp_hp.split` et `chosen`, un total partagé, réparti après le tirage. */
      split?: true;
      chosen?: true;
      /** V4-171 (Survivance) : `amount` est UNE réserve, lancée une fois et répartie entre les cibles dans l'ordre (`runEffectList`). */
      pool?: true;
    }
  /**
   * V4-151 (brique « selon les points de vie de la cible ») — `who` à `max`
   * points de vie ou moins : `on_under`, sinon `on_over` (Mot de pouvoir
   * mortel 100, étourdissant 150). Les PV se lisent dans les nombres de `who`
   * (`hp.current`) ; inconnus, aucune branche : on ne les invente pas.
   */
  | { action: "hp_threshold"; who: string; max: FormulaNode; on_under?: EffectNode[]; on_over?: EffectNode[] }
  /** V4-151 — `who` meurt, sans jet ni dégâts typés (Mot de pouvoir mortel) : se résout en dégâts mortels (PJ : mort sur le coup). */
  | { action: "kill"; who: string }
  /** V4-195 — `who`, à 0 PV et pas mort, devient Stable (Stabilisation) : trois réussites aux jets contre la mort. */
  | { action: "stabilize"; who: string }
  /** ADR 0095 (V3.1-204) — des PV temporaires : on garde le plus grand des deux, jamais la somme. */
  /** V4-197 (Châtiment d'exaltation) : `split`, une réserve lancée une fois et partagée à parts égales entre les cibles (`runEffectList`). */
  | { action: "temp_hp"; who: string; amount: FormulaNode; split?: true; /** V4-197 (esquisse A) : le partage se choisit après le jet (à la table : un compteur par cible). */ chosen?: true; /** V4-197 (Vitalité de l'arbre) : tombent avec cet effet durable du donneur. */ ends_with?: string }
  | { action: "spend_resource"; who: string; key: string; amount: FormulaNode }
  | { action: "move"; who: string; zone: TriggerZone }
  /**
   * V4-113 (brique C11) — le DÉPLACEMENT FORCÉ : `who` poussé (`away`) ou attiré
   * (`toward`) de `forced.metres` au plus en ligne droite depuis `forced.from`
   * (`self` : le porteur). Ni attaque d'opportunité, ni mouvement dépensé, ni
   * événement `movement` ; s'arrête sur un obstacle. `max_size` : seulement une
   * cible de cette taille ou moins (« Large or smaller »). La place vient du
   * service (`pousserSurLePlan`) ; sans plan, le tour lit les zones.
   */
  | { action: "move"; who: string; forced: ForcedMove }
  /**
   * V4-113 (brique C12) — la TÉLÉPORTATION de `who` (soi, ou une créature
   * consentante) à `range_m` au plus ; ni attaque d'opportunité ni mouvement
   * dépensé. `to` : un point vu (défaut) ou un lieu décrit (Porte
   * dimensionnelle : sans le voir ; arrivée occupée = 4d6 de force et échec).
   * `swap_with` : échange de places avec cette créature (à portée).
   * `companions` : autant de créatures consentantes à 1,5 m qui suivent.
   * L'arrivée vient du serveur (point choisi à la table, place choisie en solo).
   */
  | {
      action: "teleport";
      who: string;
      range_m: number;
      range_formula?: FormulaNode;
      to?: TeleportTarget;
      swap_with?: string;
      companions?: number;
      companions_within_m?: number;
      /** V4-197 (Foulée d'ombre) : l'arrivée doit être dans l'une de ces lumières (lue au point, les zones de ténèbres comprises). */
      to_lighting?: ("bright" | "dim" | "dark")[];
    }
  /** ADR 0029 — accorde (montant positif) ou retire (negatif) du budget d'action. */
  | { action: "grant_budget"; who: string; kind: BudgetKind; amount: FormulaNode; /** V3.1-165 (ADR 0076) : une action qui ne paie pas l'action Magie (Sursaut d'action). */ not_magic?: boolean }
  /** ADR 0050 — accorde une Inspiration heroique, dans la limite du maximum (« Ingenieux », V3.1-5). */
  | { action: "grant_inspiration"; who: string }
  /** V4-247 (Chaudron bouillonnant de Tasha) : un objet de règle (sa clé) qui apparaît dans le sac de `who`, marqué comme venu de la règle. */
  | { action: "give_item"; who: string; item: string }
  /**
   * ADR 0060 §3 — pose un effet qui DURE, décrit par son identifiant dans le
   * bloc `activation` de la même fiche (`durable_effects`). L'évaluateur ne
   * l'interprète pas : il le restitue tel quel, et c'est l'activation
   * (`activation.ts`) qui l'instancie avec son porteur et sa source.
   */
  | {
      action: "apply_effect";
      who: string;
      effect: string;
      /**
       * V4-195 (Agrandissement/rapetissement) : une cible non consentante (`unwilling` dans son état, dit par
       * l'appelant) fait ce jet d'abord ; réussi, rien n'est posé. Qui consent ne lance rien.
       */
      unwilling_save?: { ability: string; dc: FormulaNode };
    }
  /**
   * V3.1-164 (ADR 0076) — lance un sort par son activation ; sans emplacement si `free` (Compagnon sauvage). Le service le joue.
   * V4-59 (ADR 0157) : depuis un objet — `level` (niveau lancé, lit `amount`), `dc` et `attack_bonus` fixes (lisent `spell.level`),
   * `on_class_list` (sort de la liste d'une classe du personnage), `too_high_check` (DD du test quand le sort dépasse ce qu'il sait lancer).
   * `spell` vaut `@inscribed` pour le sort que porte la ligne d'inventaire (Parchemin de sort).
   */
  | {
      action: "cast_spell";
      who: string;
      spell: string;
      free: boolean;
      level?: FormulaNode;
      dc?: FormulaNode;
      attack_bonus?: FormulaNode;
      on_class_list?: boolean;
      too_high_check?: FormulaNode;
      /** V4-197 (Bénédiction du dieu de la guerre) : le sort lancé ainsi se passe de concentration… */
      no_concentration?: true;
      /** …et dure au plus ce nombre de rounds (1 minute = 10). */
      max_rounds?: number;
    }
  /** V3.1-182 (ADR 0078) — prendre une forme (bloc de stats `form`) ; le service la pose sur la ligne de combat. */
  | { action: "transform"; who: string; form: string; mode: "overlay" | "replace" }
  /** V3.1-182 — invoquer `count` créatures (bloc de stats `creature`) ; le service les ajoute au combat, pilotées par la joueuse. */
  | {
      action: "summon";
      who: string;
      creature: string;
      count?: FormulaNode;
      /** V4-121 : la variante du profil (air, terre…), choisie par la variante de l'activation. */
      variant?: string;
      /**
       * V4-122 : la créature se choisit au lancer parmi ces formes (`creature` est
       * la forme par défaut) ; `other` admet aussi toute créature de ce type et de
       * FP au plus `cr_max` (« une autre bête de FP 0 »). Le service remplace
       * `creature` par le choix vérifié avant la résolution (`avecLaCreatureChoisie`).
       */
      creature_choices?: CreatureChoices;
      /** V4-122 : une seule à la fois — la créature déjà convoquée par cette règle est renvoyée (le familier remplacé). */
      replaces?: boolean;
      /** V4-197 (Invocation de réplique) : un objet de sort posé à `placement_m` au plus, puis déplacé de `per_turn_m` par tour. */
      object_move?: { placement_m: number; per_turn_m: number };
    }
  /** V3.1-182 — regagner des utilisations d'une ressource (recharge sur événement) ; `all` : toutes. */
  /** V4-109 (A13) : `up_to`, regagner jusqu'à en avoir au moins ce nombre (Inspiration supérieure : deux). */
  | { action: "restore_resource"; who: string; key: string; amount?: FormulaNode; all?: boolean; up_to?: FormulaNode }
  /**
   * V4-197 (Égide arcanique) : remplir le réservoir `key` du porteur (`reservoir.ts`) : `set` le pose à `amount`, `add`
   * l'augmente, jamais au-delà de `max` (formules lues avec les nombres de la source). Le service l'écrit.
   */
  | { action: "fill_reservoir"; who: string; key: string; mode: "set" | "add"; amount: FormulaNode; max: FormulaNode }
  | { action: "roll"; label: string; formula: FormulaNode }
  /**
   * V4-114 (brique G4) — la table tirée : le serveur lance `die`, et les
   * effets de l'entrée désignée s'enchaînent dans la foulée (Sac à malices :
   * la créature qui sort du sac). Remplace « le MJ décide » quand le SRD
   * donne une table (`tableTiree.ts`).
   */
  | {
      action: "roll_table";
      label: string;
      die: number;
      entries: RollTableEntry[];
      without_replacement?: true;
      /**
       * V4-197 (Chaos maîtrisé) : quand la condition tient (lue sur qui agit), deux dés et l'un au choix ; rien ne
       * s'applique avant ce choix. Le dé gardé revient par `TriggerContext.tableChoices` (vérifié par le serveur).
       */
      choice_if?: ConditionNode;
    }
  /**
   * V4-55, V4-112 (brique C16) — révéler ce qui est caché autour de `who`, à
   * `range_m` mètres : la magie (Détection de la magie), des créatures par type
   * (Détection du mal et du bien), les poisons et maladies. Le service fait la
   * liste, le noyau garde ce que le sort perçoit (`reveler.ts`).
   */
  | { action: "reveal"; who: string; what: RevealEffectKind; range_m: number; creature_types?: string[] }
  /**
   * V4-112 (brique C17) — relever un mort : morte depuis au plus `within`, avec
   * `hp` PV (`full_hp` : tous), un malus aux Tests d20 qui baisse par repos long.
   * Le service dit qui est mort et depuis quand ; le noyau tranche (`relever.ts`).
   */
  | {
      action: "raise_dead";
      who: string;
      within: { amount: number; unit: RaiseUnit };
      hp?: FormulaNode;
      full_hp?: true;
      penalty?: number;
      not_undead?: true;
      restores_body?: true;
      no_body_needed?: true;
    }
  /**
   * V4-112 (brique C20) — mettre fin aux effets qui durent sur `who` : les sorts
   * de niveau au plus `max_level` (au-delà, un test `check_bonus` contre 10 +
   * le niveau), ceux d'une étiquette (`curse`), ceux qui imposent un état ;
   * `which: "one"` : un seul (les Restaurations). Le noyau tranche (`dissiper.ts`).
   */
  | { action: "end_effect"; who: string; spells?: { max_level: FormulaNode; check_bonus?: FormulaNode }; tags?: string[]; conditions?: string[]; which: "all" | "one" }
  /**
   * V4-116 (brique G1) — un effet sur un objet du monde que la phrase nomme
   * (« la porte ») : ouvrir (Déblocage : une fermeture, ou un Verrou magique
   * réprimé `suppress_minutes`), verrouiller (`magic` : Verrou magique),
   * réparer (Réparation, `max_size_m`), briser. `objetDuMonde.ts`.
   */
  | ObjectEffectNode
  | MindEffectNode
  /**
   * V4-116 (brique G2) — une illusion posée dans la scène (Illusion mineure,
   * Image silencieuse) avec le DD `dc` : une Étude (Investigation) contre ce DD
   * la perce, toucher une image aussi. `illusion.ts`.
   */
  /**
   * V4-196 : `appearance`, ce qu'elle montre quand la règle le dit (une lame du
   * Tarot fantasmagorique) plutôt que la phrase ; `until_dispelled`, elle tient
   * jusqu'à dissipation (un objet, sans durée de sort).
   */
  | { action: "create_illusion"; who: string; sense: SensDIllusion; size_m: number; dc: FormulaNode; see_through?: true; appearance?: string; until_dispelled?: true }
  /**
   * V4-195 (Glyphe de garde) — poser un piège de la fiche `trap` (`pieges-2024.json`) dans le lieu où se tient le
   * lanceur, avec ses chiffres : le DD de ses sorts (`dc`), le type de dégâts choisi et le nombre de d8 (`dice`,
   * selon l'emplacement). Le service l'écrit dans le bloc « Pièges » du lieu, réservé au MJ.
   */
  | { action: "set_trap"; who: string; trap: string; dc: FormulaNode; damage_type: string; dice: FormulaNode; /** V4-195 (Glyphe à sort) : le glyphe range un sort que la phrase nomme. */ stores_spell?: true }
  /**
   * V4-116 (brique G3) — le voyage lointain du groupe (`travelers` voyageurs au
   * plus, lanceur compris) : vers un lieu connu (`familiarity` : la table de
   * Téléportation), un autre plan, ou le sanctuaire désigné. `voyageLointain.ts`.
   */
  | TravelFarNode
  | TimeMatterNode
  /**
   * V4-107 (D7) — déplacer l'effet qui dure `effect` que celui qui agit a posé
   * vers `who` (la Marque du chasseur, le Maléfice) ; `when_bearer: "down"` :
   * seulement si son porteur actuel est tombé à 0 PV. Le service déplace la
   * ligne (`transfererEffet`), le temps restant compris.
   */
  | { action: "transfer_effect"; who: string; effect: string; when_bearer: TransferWhen }
  | { action: "narrate_hint"; text: string };

/** Ce que l'evaluateur RESTITUE : le meme effet, formules deja resolues en nombres. L'appelant applique, il ne calcule plus. */
export type ResolvedEffect =
  | {
      action: "saving_throw";
      who: string;
      ability: string;
      dc: number;
      roll: number;
      total: number;
      passed: boolean;
      /** V4-105 (D9) : ratée d'office par un état (Paralysé : Force, Dextérité), sans dé. */
      automatic?: boolean;
      /** V4-115 (F3) : ratée, puis réussie par une Résistance légendaire de la cible, que l'appelant décompte. */
      legendary_resistance?: true;
      /** V4-184 : ratée, puis réussie par l'Élan d'ingéniosité de cette source (son bonus est dans `total`). */
      ingenuity?: string;
    }
  /** `by` : l'attaquant ; `ac` et `hit` valent `null` quand la CA de la cible est inconnue (on ne l'invente pas). */
  | {
      action: "attack";
      who: string;
      by: string;
      reach: AttackReach;
      source: AttackSource;
      natural: number;
      total: number;
      ac: number | null;
      hit: boolean | null;
      critical: boolean;
      /** V4-105 (D9) : l'avantage ou le désavantage qu'ont donné les états (absent : aucun). */
      advantage?: "advantage" | "disadvantage";
    }
  | { action: "apply_modifier"; who: string; modifier: Modifier }
  | { action: "apply_condition"; who: string; key: string }
  /** V4-151 : `reaction` — la cible n'en sort qu'en dépensant sa Réaction (Mot de pouvoir guérisseur et À terre), si elle l'a encore. */
  | { action: "remove_condition"; who: string; key: string; reaction?: true }
  | {
      action: "deal_damage";
      who: string;
      amount: number;
      damage_type?: string;
      /**
       * V4-197 (Égide projetée) : un réservoir d'un autre acteur (`who`, sa clé de ressource `key`) prend ces dégâts à la
       * place de la cible, après ses défenses à elle ; le reste passe.
       */
      absorbed_by?: { who: string; key: string };
      /** V4-197 (Résistance aux sorts) : des dégâts d'un sort ; une défense `spell` (la Résistance aux dégâts des sorts) les réduit. */
      from_spell?: true;
      /** V3.1-105 : un coup critique — deux échecs pour un PJ déjà à 0 PV. */
      critical?: boolean;
      /** V4-133 (Défenses surmontées) : les types de dégâts dont la Résistance de la cible ne joue pas. */
      ignore_resistance?: readonly string[];
      /** V4-109 (A10) : la chute à 0 PV déjà tranchée par l'appelant (le tour des PNJ) ; le tour la suit sans trancher deux fois. */
      at_zero?: { stays: boolean; text: string | null; depense: string | null; /** V4-130 : les PV gardés (Rage implacable) ; 1 par défaut. */ pv?: number; /** V4-138 : l'entité qui paie la ressource (Présent des sauveurs : l'occultiste) ; absente, celle qui tombe. */ depensePar?: string };
      /** V4-151 : une mort (Mot de pouvoir mortel), pas des dégâts — le montant vide les PV et passe le maximum. */
      lethal?: true;
      /** V4-118 (H4) : la part de la cible dans une réserve de dégâts ; l'appelant peut la retenir pour la faire choisir (la table). */
      pool?: true;
      /** V4-93 (Assommer) : le coup de corps à corps qui mettrait à 0 PV laisse la cible à 1 PV, Inconsciente. */
      knock_out?: true;
      /** V4-197 (Bastion de loi) : le tour des PNJ du solo a déjà dépensé le jeton de réduction de la cible pour ce coup. */
      token_spent?: true;
      /** V4-197 (Bouffée : drain nécrotique) : les dégâts d'un drain ; la liste d'effets rend autant de PV à qui agit. */
      drain?: true;
      /** V4-114 : qui porte le coup (sa clé : `participant:<id>` ou son entité), pour les fins « du camp de la source » (Suggestion) ; absent : l'acteur de l'appel. */
      by?: string;
    }
  /** V4-151 : le seuil lu ; `hp` et `under` valent `null` quand les PV de la cible sont inconnus (aucune branche suivie). */
  | { action: "hp_threshold"; who: string; max: number; hp: number | null; under: boolean | null }
  | { action: "heal"; who: string; amount: number }
  | { action: "stabilize"; who: string }
  | { action: "temp_hp"; who: string; amount: number }
  | { action: "spend_resource"; who: string; key: string; amount: number }
  | { action: "move"; who: string; zone: TriggerZone }
  | { action: "move"; who: string; forced: ForcedMove }
  | { action: "teleport"; who: string; range_m: number; to?: TeleportTarget; swap_with?: string; companions?: number; companions_within_m?: number; to_lighting?: ("bright" | "dim" | "dark")[] }
  | { action: "grant_budget"; who: string; kind: BudgetKind; amount: number; not_magic?: boolean }
  | { action: "grant_inspiration"; who: string }
  /** V4-247 (Chaudron bouillonnant de Tasha) : un objet de règle (sa clé) qui apparaît dans le sac de `who`, marqué comme venu de la règle. */
  | { action: "give_item"; who: string; item: string }
  | { action: "apply_effect"; who: string; effect: string }
  | { action: "cast_spell"; who: string; spell: string; free: boolean; no_concentration?: true; max_rounds?: number }
  | { action: "transform"; who: string; form: string; mode: "overlay" | "replace" }
  /**
   * V4-117 : `caster_numbers`, les nombres du lanceur au moment du lancer
   * (`slot.level` compris), pour le profil en formules de la créature
   * (`creatureProfile`). Lus une fois par le service, jamais stockés.
   */
  | { action: "summon"; who: string; creature: string; count: number; caster_numbers: Record<string, number>; variant?: string; /** V4-122 */ replaces?: boolean; /** V4-197 */ object_move?: { placement_m: number; per_turn_m: number } }
  | { action: "restore_resource"; who: string; key: string; amount?: number; all?: boolean; up_to?: number }
  | { action: "fill_reservoir"; who: string; key: string; mode: "set" | "add"; amount: number; max: number }
  | { action: "roll"; label: string; value: number }
  /** V4-114 (G4) : le dé lancé et l'entrée qu'il désigne (`null` : aucune, table mal formée). */
  | {
      action: "roll_table";
      label: string;
      die: number;
      roll: number;
      entry: string | null;
      /** V4-118 (H13) : sans remise, ce qui est tiré désormais (`key` dans les usages, `mask` : un bit par entrée) ; `empty` : plus rien à tirer. */
      drawn?: { key: string; mask: number; empty?: true };
      /** V4-197 (Chaos maîtrisé) : les deux dés et leurs entrées, en attente du choix ; aucune entrée n'est jouée. */
      choice?: { rolls: [number, number]; entries: [string | null, string | null] };
    }
  | { action: "reveal"; who: string; what: RevealEffectKind; range_m: number; creature_types?: string[] }
  /** V4-112 (C17) : les PV rendus résolus (`"max"` : tous) ; le service vérifie la mort et le délai (`verdictDeRelevee`). */
  | {
      action: "raise_dead";
      who: string;
      within: { amount: number; unit: RaiseUnit };
      hp: number | "max";
      penalty?: number;
      not_undead?: true;
      restores_body?: true;
      no_body_needed?: true;
    }
  /** V4-112 (C20) : le niveau et le bonus du test résolus ; le service lit les effets de la cible et appelle `dissiper`. */
  | { action: "end_effect"; who: string; spells?: { max_level: number; check_bonus: number | null }; tags?: string[]; conditions?: string[]; which: "all" | "one" }
  /** V4-116 (G1, G3) : sans formule, rendus tels quels. */
  | ObjectEffectNode
  | MindEffectNode
  | TravelFarNode
  | TimeMatterNode
  /** V4-116 (G2) : le DD résolu avec les nombres du lanceur. */
  | { action: "create_illusion"; who: string; sense: SensDIllusion; size_m: number; dc: number; see_through?: true; appearance?: string; until_dispelled?: true }
  /** V4-195 (Glyphe de garde) : le DD et le nombre de d8 résolus avec les nombres du lanceur. */
  | { action: "set_trap"; who: string; trap: string; dc: number; damage_type: string; dice: number; stores_spell?: true; /** Le niveau d'emplacement du glyphe, figé à la pose (glyphe à sort). */ level?: number }
  /**
   * V4-107 (D7) — déplacer l'effet qui dure `effect` que celui qui agit a posé
   * vers `who` (la Marque du chasseur, le Maléfice) ; `when_bearer: "down"` :
   * seulement si son porteur actuel est tombé à 0 PV. Le service déplace la
   * ligne (`transfererEffet`), le temps restant compris.
   */
  | { action: "transfer_effect"; who: string; effect: string; when_bearer: TransferWhen }
  | { action: "narrate_hint"; text: string };

export interface Trigger {
  id: string;
  when: { event: TriggerEvent; subject?: string };
  if?: ConditionNode;
  then: EffectNode[];
  /**
   * DECISION (question laissee ouverte par la spec, tranchee ici) : l'ordre
   * de deux declencheurs sur le meme evenement est une priorite entiere
   * DECROISSANTE, et a egalite l'ordre de declaration. Meme mecanisme que
   * les couches de modificateurs de `sheet.ts` — un seul concept d'ordre
   * dans le moteur, pas deux.
   */
  priority?: number;
}

// ---------------------------------------------------------------------------
// Schema Zod
// ---------------------------------------------------------------------------

const zZone = z.enum(TRIGGER_ZONES);

const zForcedMove = z.object({
  metres: z.number().positive().max(300),
  direction: z.enum(["away", "toward"]),
  from: z.string().min(1),
  max_size: z.enum(["tiny", "small", "medium", "large", "huge", "gargantuan"]).optional(),
  free_direction: z.literal(true).optional(),
});

export const zCondition: z.ZodType<ConditionNode> = z.lazy(() =>
  z.union([
    z.object({ op: z.literal("and"), args: z.array(zCondition).min(1) }),
    z.object({ op: z.literal("or"), args: z.array(zCondition).min(1) }),
    z.object({ op: z.literal("not"), args: z.tuple([zCondition]) }),
    z.object({ op: z.literal("eq"), args: z.tuple([zFormulaNode, zFormulaNode]) }),
    z.object({ op: z.literal("gte"), args: z.tuple([zFormulaNode, zFormulaNode]) }),
    z.object({ op: z.literal("lte"), args: z.tuple([zFormulaNode, zFormulaNode]) }),
    z.object({ op: z.literal("has_condition"), who: z.string().min(1), key: z.string().min(1) }),
    z.object({ op: z.literal("has_feature"), who: z.string().min(1), key: z.string().min(1) }),
    z.object({ op: z.literal("event_has"), key: z.string().min(1) }),
    z.object({ op: z.literal("situation"), key: z.enum(SITUATIONS) }),
    z.object({ op: z.literal("save_vs_condition"), key: z.string().min(1) }),
    z.object({ op: z.literal("bears_effect"), who: z.string().min(1), key: z.string().min(1), from: z.string().min(1).optional() }),
    z.object({ op: z.literal("in_range"), who: z.string().min(1), of: z.string().min(1), zone: zZone }),
  ]),
);

const zModifier: z.ZodType<Modifier> = z.object({
  target: z.string().min(1),
  op: z.enum(["add", "set", "min", "max", "advantage", "disadvantage", "proficiency", "expertise"]),
  value: z.number().optional(),
  source: z.string().min(1),
  label: z.string().min(1),
  layer: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6), z.literal(7)]),
  stacking: z.enum(["stack", "highest", "unique"]).optional(),
});

export const zEffect: z.ZodType<EffectNode> = z.lazy(() =>
  z.union([
    z.object({
      action: z.literal("saving_throw"),
      who: z.string().min(1),
      ability: z.string().min(1),
      dc: zFormulaNode,
      on_fail: z.array(zEffect).max(TRIGGER_LIMITS.maxEffectsPerTrigger).optional(),
      on_pass: z.array(zEffect).max(TRIGGER_LIMITS.maxEffectsPerTrigger).optional(),
      advantage_if_fighting: z.literal(true).optional(),
      success_if_fighting: z.literal(true).optional(),
      success_if_bears: z.string().min(1).max(60).optional(),
      advantage_if_size_at_least: z.enum(TAILLES).optional(),
      splash_m: z.number().positive().max(30).optional(),
      splash_skips_target: z.literal(true).optional(),
    }),
    z.object({
      action: z.literal("attack"),
      who: z.string().min(1),
      reach: z.enum(ATTACK_REACHES),
      source: z.enum(ATTACK_SOURCES),
      bonus: zFormulaNode,
      on_hit: z.array(zEffect).max(TRIGGER_LIMITS.maxEffectsPerTrigger).optional(),
      on_miss: z.array(zEffect).max(TRIGGER_LIMITS.maxEffectsPerTrigger).optional(),
    }),
    z.object({ action: z.literal("apply_modifier"), who: z.string().min(1), modifier: zModifier }),
    z.object({ action: z.literal("apply_condition"), who: z.string().min(1), key: z.string().min(1) }),
    z.object({ action: z.literal("remove_condition"), who: z.string().min(1), key: z.string().min(1), reaction: z.literal(true).optional() }),
    z
      .object({
        action: z.literal("deal_damage"),
        who: z.string().min(1),
        amount: zFormulaNode,
        damage_type: z.string().min(1).optional(),
        except_creature_types: z.array(z.string().min(1).max(40)).min(1).max(14).optional(),
        /** V4-197 (Armes envenimées) : la Résistance de la cible à CE type de dégâts ne joue pas. */
        ignore_resistance: z.literal(true).optional(),
        /** V4-118 (H4) : des dégâts à réserve, répartis entre les cibles. */
        pool: z.literal(true).optional(),
        max_per_target: zFormulaNode.optional(),
        /** V4-197 (Bouffée : drain nécrotique) : qui agit regagne autant de PV que ces dégâts (le jet, avant les défenses de la cible). */
        drain: z.literal(true).optional(),
        amount_if_wounded: zFormulaNode.optional(),
      })
      .refine((e) => !e.ignore_resistance || e.damage_type !== undefined, { message: "« ignore la Résistance » demande un type de dégâts." })
      .refine((e) => !e.max_per_target || e.pool, { message: "Un plafond par cible demande des dégâts à réserve." }),
    z.object({ action: z.literal("heal"), who: z.string().min(1), amount: zFormulaNode, full: z.boolean().optional(), up_to_half: z.literal(true).optional(), up_to_missing: z.literal(true).optional(), half_of_max: z.literal(true).optional(), pool: z.literal(true).optional(), split: z.literal(true).optional(), chosen: z.literal(true).optional() }),
    z.object({
      action: z.literal("hp_threshold"),
      who: z.string().min(1),
      max: zFormulaNode,
      on_under: z.array(zEffect).max(TRIGGER_LIMITS.maxEffectsPerTrigger).optional(),
      on_over: z.array(zEffect).max(TRIGGER_LIMITS.maxEffectsPerTrigger).optional(),
    }),
    z.object({ action: z.literal("kill"), who: z.string().min(1) }),
    z.object({ action: z.literal("stabilize"), who: z.string().min(1) }),
    z.object({
      action: z.literal("temp_hp"),
      who: z.string().min(1),
      amount: zFormulaNode,
      split: z.literal(true).optional(),
      chosen: z.literal(true).optional(),
      /** V4-197 (Vitalité de l'arbre) : ces PV temporaires tombent quand l'effet durable de cet id, porté par qui les donne, prend fin. */
      ends_with: z.string().min(1).max(60).optional(),
    }),
    z.object({
      action: z.literal("spend_resource"),
      who: z.string().min(1),
      key: z.string().min(1),
      amount: zFormulaNode,
    }),
    z.object({ action: z.literal("move"), who: z.string().min(1), zone: zZone }),
    z.object({ action: z.literal("move"), who: z.string().min(1), forced: zForcedMove }),
    z.object({
      action: z.literal("teleport"),
      who: z.string().min(1),
      range_m: z.number().positive().max(1000),
      /** V4-197 (Téléportation psychique : 3 m × un dé) : la portée lancée par le moteur, qui remplace `range_m` (le plafond écrit). */
      range_formula: zFormulaNode.optional(),
      to: z.enum(TELEPORT_TARGETS).optional(),
      swap_with: z.string().min(1).optional(),
      companions: z.number().int().min(1).max(10).optional(),
      /** V4-197 (Partage sélène) : la distance des compagnons au départ comme à l'arrivée ; absente : 1,5 m. */
      companions_within_m: z.number().positive().max(30).optional(),
      to_lighting: z.array(z.enum(["bright", "dim", "dark"])).min(1).max(3).optional(),
    }),
    z.object({
      action: z.literal("grant_budget"),
      who: z.string().min(1),
      kind: z.enum(BUDGET_KINDS),
      amount: zFormulaNode,
      not_magic: z.boolean().optional(),
    }),
    z.object({ action: z.literal("grant_inspiration"), who: z.string().min(1) }),
    z.object({ action: z.literal("give_item"), who: z.string().min(1), item: z.string().min(1).max(80) }),
    z.object({ action: z.literal("apply_effect"), who: z.string().min(1), effect: z.string().min(1), unwilling_save: z.object({ ability: z.string().min(1), dc: zFormulaNode }).optional() }),
    z.object({
      action: z.literal("cast_spell"),
      who: z.string().min(1),
      spell: z.string().min(1),
      free: z.boolean(),
      level: zFormulaNode.optional(),
      dc: zFormulaNode.optional(),
      attack_bonus: zFormulaNode.optional(),
      on_class_list: z.boolean().optional(),
      too_high_check: zFormulaNode.optional(),
      no_concentration: z.literal(true).optional(),
      max_rounds: z.number().int().positive().max(14400).optional(),
    }),
    z.object({ action: z.literal("transform"), who: z.string().min(1), form: z.string().min(1), mode: z.enum(["overlay", "replace"]) }),
    z.object({
      action: z.literal("summon"),
      who: z.string().min(1),
      creature: z.string().min(1),
      count: zFormulaNode.optional(),
      variant: z.string().min(1).max(40).optional(),
      creature_choices: zCreatureChoices.optional(),
      replaces: z.boolean().optional(),
      object_move: z.object({ placement_m: z.number().min(0).max(300), per_turn_m: z.number().min(0).max(300) }).strict().optional(),
    }),
    z
      .object({ action: z.literal("restore_resource"), who: z.string().min(1), key: z.string().min(1), amount: zFormulaNode.optional(), all: z.boolean().optional(), up_to: zFormulaNode.optional() })
      .refine((e) => [e.all === true, e.amount !== undefined, e.up_to !== undefined].filter(Boolean).length === 1, { message: "Regagner : un nombre, « tout » ou « jusqu'à en avoir », et seulement l'un des trois." }),
    z.object({ action: z.literal("fill_reservoir"), who: z.string().min(1), key: z.string().regex(/^[a-z0-9-]{1,60}$/), mode: z.enum(["set", "add"]), amount: zFormulaNode, max: zFormulaNode }),
    z.object({ action: z.literal("roll"), label: z.string().min(1), formula: zFormulaNode }),
    z
      .object({ action: z.literal("reveal"), who: z.string().min(1), what: z.enum(REVEAL_EFFECT_KINDS), range_m: z.number().positive().max(1500), creature_types: z.array(z.string().min(1).max(40)).min(1).max(14).optional() })
      .refine((e) => e.creature_types === undefined || e.what === "creatures", { message: "Des types de créature ne se révèlent qu'avec « créatures »." }),
    z
      .object({
        action: z.literal("raise_dead"),
        who: z.string().min(1),
        within: z.object({ amount: z.number().positive().max(1000), unit: z.enum(RAISE_UNITS) }),
        hp: zFormulaNode.optional(),
        full_hp: z.literal(true).optional(),
        penalty: z.number().int().min(1).max(10).optional(),
        not_undead: z.literal(true).optional(),
        restores_body: z.literal(true).optional(),
        no_body_needed: z.literal(true).optional(),
      })
      .refine((e) => (e.hp !== undefined) !== (e.full_hp === true), { message: "Relever : des PV en nombre, ou tous ses PV, et seulement l'un des deux." }),
    z
      .object({
        action: z.literal("end_effect"),
        who: z.string().min(1),
        spells: z.object({ max_level: zFormulaNode, check_bonus: zFormulaNode.optional() }).optional(),
        tags: z.array(z.enum(EFFECT_TAGS)).min(1).optional(),
        conditions: z.array(z.string().min(1)).min(1).optional(),
        which: z.enum(["all", "one"]),
      })
      .refine((e) => e.spells !== undefined || e.tags !== undefined || e.conditions !== undefined, { message: "Mettre fin à un effet : par niveau de sort, par étiquette ou par état." }),
    z
      .object({
        action: z.literal("object_effect"),
        who: z.string().min(1),
        op: z.enum(OPERATIONS_SUR_OBJET),
        releases: z.array(z.enum(FERMETURES)).min(1).max(3).optional(),
        suppress_minutes: z.number().int().positive().max(1440).optional(),
        magic: z.literal(true).optional(),
        max_size_m: z.number().positive().max(30).optional(),
        noise_m: z.number().positive().max(1500).optional(),
      })
      .refine((e) => (e.suppress_minutes === undefined && e.releases === undefined) || e.op === "open", { message: "Défaire une fermeture ou réprimer un verrou : seulement pour ouvrir." })
      .refine((e) => e.magic === undefined || e.op === "lock", { message: "Un verrou magique : seulement pour verrouiller." })
      .refine((e) => e.max_size_m === undefined || e.op === "repair", { message: "Une taille de dégradation : seulement pour réparer." }),
    z.object({
      action: z.literal("create_illusion"),
      who: z.string().min(1),
      sense: z.enum(SENS_D_ILLUSION),
      size_m: z.number().positive().max(60),
      dc: zFormulaNode,
      see_through: z.literal(true).optional(),
      appearance: z.string().min(1).max(200).optional(),
      until_dispelled: z.literal(true).optional(),
    }),
    z.object({ action: z.literal("age"), who: z.string().min(1), years: z.number().int().min(1).max(1000) }),
    z.object({ action: z.literal("rewind_round"), who: z.string().min(1) }),
    z.object({ action: z.literal("transmute"), who: z.string().min(1), from: z.string().min(1).max(120), to: z.string().min(1).max(120), pounds: z.number().int().min(1).max(10_000) }),
    z.object({
      action: z.literal("travel_far"),
      who: z.string().min(1),
      to: z.enum(DESTINATIONS_LOINTAINES),
      travelers: z.number().int().min(1).max(20),
      familiarity: z.literal(true).optional(),
    }).refine((e) => e.familiarity === undefined || e.to === "known_place", { message: "La table de familiarité ne vaut que pour un lieu connu." }),
    z.object({
      action: z.literal("set_trap"),
      who: z.string().min(1),
      trap: z.string().regex(/^[a-z0-9-]{1,40}$/),
      dc: zFormulaNode,
      damage_type: z.string().regex(/^[a-z]{1,20}$/),
      dice: zFormulaNode,
      stores_spell: z.literal(true).optional(),
    }),
    z.object({ action: z.literal("transfer_effect"), who: z.string().min(1), effect: z.string().min(1), when_bearer: z.enum(TRANSFER_WHEN) }),
    z.object({ action: z.literal("forget"), who: z.string().min(1) }),
    z.object({ action: z.literal("call_weather"), who: z.string().min(1), sky: z.enum(CIELS) }),
    z.object({ action: z.literal("narrate_hint"), text: z.string().min(1) }),
    z
      .object({
        action: z.literal("roll_table"),
        label: z.string().min(1).max(80),
        die: z.number().int().min(2).max(DE_DE_TABLE_MAX),
        entries: z
          .array(
            z.object({
              from: z.number().int().min(1),
              to: z.number().int().min(1),
              label: z.string().min(1).max(80),
              effects: z.array(zEffect).max(TRIGGER_LIMITS.maxEffectsPerTrigger),
              returns: z.literal(true).optional(),
            }),
          )
          .min(2)
          .max(40), // V4-196 : le Tarot fantasmagorique a 33 entrées ; sans remise, trente au plus (ci-dessous).
        without_replacement: z.literal(true).optional(),
        choice_if: zCondition.optional(),
      })
      .superRefine((e, ctx) => {
        const erreur = erreurDePlages(e.die, e.entries);
        if (erreur) ctx.addIssue({ code: "custom", message: erreur });
        // Le tirage sans remise garde un bit par entrée dans un entier sûr.
        if (e.without_replacement && e.entries.length > TABLE_ENTREES_MAX) ctx.addIssue({ code: "custom", message: `sans remise, ${TABLE_ENTREES_MAX} entrées au plus` });
      }),
  ]),
);

export const zTrigger: z.ZodType<Trigger> = z.object({
  id: z.string().min(1),
  when: z.object({ event: z.enum(TRIGGER_EVENTS), subject: z.string().min(1).optional() }),
  if: zCondition.optional(),
  then: z.array(zEffect).min(1).max(TRIGGER_LIMITS.maxEffectsPerTrigger),
  priority: z.number().int().optional(),
});

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

export interface TriggerActorState {
  conditions: readonly string[];
  features: readonly string[];
  /** Valeurs referencables par un `ref` de formule, ex. `save.con`, `hp.current`. */
  numbers: Readonly<Record<string, number>>;
  zone?: TriggerZone;
  /** V3.1-156 (ADR 0074) : dés de bonus aux sauvegardes, par caractéristique (Bénédiction : `wis` → [1d4]). */
  saveDice?: Readonly<Record<string, readonly { count: number; faces: number }[]>>;
  /**
   * V4-105 (D9) : ce que les états de ce porteur et de l'assaillant font à
   * l'attaque contre lui, calculé par l'appelant (`situationDAttaque`,
   * `etats.ts`) : l'avantage, le critique d'office au contact, aucun critique.
   */
  attacksAgainst?: { advantage: "normal" | "advantage" | "disadvantage"; critOnHit: boolean; noCrit: boolean };
  /** V4-105 (D9) : ses sauvegardes changées par ses états (`sauvegardeSelonEtats`), par caractéristique. */
  /** V4-195 : `success`, réussie d'office (Discours captivant contre qui on combat). */
  saveOutcomes?: Readonly<Partial<Record<string, "fail" | "advantage" | "disadvantage" | "success">>>;
  /** V4-195 : ce porteur ne consent pas à l'effet qu'on lui pose (`apply_effect.unwilling_save`). Dit par l'appelant. */
  unwilling?: boolean;
  /** V4-125 (Esquive totale) : une sauvegarde de Dextérité pour moitié n'inflige rien sur une réussite, la moitié sur un échec (`brancheAvecDerobade`). V4-118 (H1) : ou la liste des caractéristiques qu'elle protège. */
  evasion?: Esquive;
  /** V4-247 (Cercle de pouvoir) : contre cet effet magique, une sauvegarde pour moitié réussie n'inflige rien. Dit par l'appelant. */
  reussiteSansDegats?: boolean;
  /** V4-107 (B5) : les effets qui durent qu'il porte, avec leur source (`bears_effect`). Absent : aucun connu. */
  marks?: readonly { effect: string; source: string }[];
  /**
   * V4-115 (F3) : les Résistances légendaires qui lui restent aujourd'hui. Une sauvegarde ratée devient une
   * réussite tant qu'il en reste (la règle des PNJ : il l'emploie toujours) ; le résolu le dit, l'appelant décompte.
   */
  legendaryResistance?: number;
  /**
   * V4-184 — l'Élan d'ingéniosité d'une créature proche (sphinx merveilleux, `source`) : une sauvegarde ratée que
   * `bonus` ferait réussir réussit, tant que la source en a encore (`left`, sa réaction comprise) dans ce lot ; le
   * résolu le dit (`ingenuity`), l'appelant décompte.
   */
  ingenuity?: { source: string; bonus: number; left: number };
}

export interface TriggerContext {
  actors: Readonly<Record<string, TriggerActorState>>;
  /** V4-118 (H13) : les entrées déjà tirées des tables sans remise, par clé (`tableSansRemiseCle`), un bit par entrée. */
  tablesDrawn?: Readonly<Record<string, number>>;
  /** V4-197 (Chaos maîtrisé) : le dé gardé d'un double tirage, par libellé de table ; le serveur l'a vérifié parmi ceux qu'il a lancés. */
  tableChoices?: Readonly<Record<string, number>>;
}

export interface FiredEvent {
  event: TriggerEvent;
  /** Acteur concerne, ex. "self". Un declencheur qui precise `when.subject` ne part que pour celui-la. */
  subject: string;
  /** Donnees de l'evenement, deja prefixees `event.` pour etre lisibles par un `ref`. */
  data?: Readonly<Record<string, number>>;
  /**
   * ADR 0028 — ce que l'evenement EST, en chaines, lu par `event_has`.
   * Convention de prefixes (`skill:`, `ability:`, `spell:`, `condition:`) :
   * une convention, pas une contrainte de type. V3-A5 offrira une liste
   * deroulante, jamais un champ libre.
   */
  tags?: readonly string[];
}

/** Les bornes sont des erreurs de RUN : elles arretent tout, parce que la terminaison est en jeu. */
export type TriggerErrorCode = "chain_depth_exceeded" | "too_many_triggers";

export interface TriggerFailure {
  triggerId: string;
  reason: string;
}

export interface TriggerRunResult {
  effects: ResolvedEffect[];
  /** Une ligne par declencheur parti, dans l'ordre. */
  trace: string[];
  /**
   * V3-A2 : un declencheur qui echoue est journalise, JAMAIS silencieux, et
   * n'interrompt pas le tour. Une regle maison mal formee (un acteur qui
   * n'est pas dans la scene, une reference inconnue) ne doit pas figer une
   * partie en cours — elle doit se voir. C'est l'inverse d'un `catch` muet,
   * que CLAUDE.md interdit : l'erreur est conservee et rendue a l'appelant.
   */
  failures: TriggerFailure[];
  error?: { code: TriggerErrorCode; message: string };
}

/**
 * Un effet qui EST un evenement relance la chaine. Table fermee et
 * deliberement courte : c'est elle qui rend le chainage possible sans
 * qu'aucun appelant n'ait a reinjecter quoi que ce soit, et c'est donc elle
 * qu'il faut relire avant d'ajouter un effet.
 */
function followUpEvent(effect: ResolvedEffect): FiredEvent | null {
  switch (effect.action) {
    case "deal_damage":
      return { event: "damage_taken", subject: effect.who, data: { "event.damage": effect.amount } };
    // V4-104 : les mêmes événements qu'une attaque d'arme (`eventsForAttack`), pour l'attaquant. Sans verdict, rien.
    case "attack":
      return effect.hit === null ? null : { event: effect.hit ? "attack_hit" : "attack_miss", subject: effect.by, data: { "event.attack_total": effect.total, "event.natural": effect.natural } };
    case "apply_condition":
      return { event: "condition_applied", subject: effect.who };
    case "remove_condition":
      return { event: "condition_removed", subject: effect.who };
    case "move":
      // V4-113 : un déplacement forcé n'est pas un mouvement de la créature (pas d'attaque d'opportunité, pas de Lame retentissante).
      return "forced" in effect ? null : { event: "movement", subject: effect.who };
    default:
      return null;
  }
}

const SELF = "self";

/**
 * Remplace l'alias `"self"` par le porteur, partout ou un acteur est nomme :
 * `when.subject`, les `who`/`of` des conditions et des effets, branches de
 * sauvegarde comprises. Les formulaires et les donnees SRD ecrivent `self` ;
 * le contexte, lui, nomme ses acteurs par leur identifiant. Sans cette
 * traduction, une condition sur `self` echouait (« acteur absent ») et un
 * effet sur `self` ne trouvait personne a qui s'appliquer.
 */
export function bindSelf(trigger: Trigger, bearer: string): Trigger {
  if (bearer === SELF) return trigger;
  const swap = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(swap);
    if (value === null || typeof value !== "object") return value;
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value)) {
      out[key] = (key === "who" || key === "of" || key === "subject" || key === "from" || key === "swap_with") && v === SELF ? bearer : swap(v);
    }
    return out;
  };
  return swap(trigger) as Trigger;
}

function actor(ctx: TriggerContext, who: string): TriggerActorState {
  const found = ctx.actors[who];
  if (!found) throw new Error(`Acteur "${who}" absent de la scene.`);
  return found;
}

/** Contexte numerique d'un `ref` : les donnees de l'evenement, plus les valeurs du sujet. */
function refContext(ctx: TriggerContext, fired: FiredEvent): Record<string, number> {
  const subject = ctx.actors[fired.subject];
  return { ...(subject?.numbers ?? {}), ...(fired.data ?? {}) };
}

function evalNumber(node: FormulaNode, ctx: TriggerContext, fired: FiredEvent, rng: Rng): number {
  return evaluate(node, refContext(ctx, fired), rng, "roll").value;
}

function evalCondition(node: ConditionNode, ctx: TriggerContext, fired: FiredEvent, rng: Rng): boolean {
  switch (node.op) {
    case "and":
      return node.args.every((a) => evalCondition(a, ctx, fired, rng));
    case "or":
      return node.args.some((a) => evalCondition(a, ctx, fired, rng));
    case "not":
      return !evalCondition(node.args[0], ctx, fired, rng);
    case "eq":
      return evalNumber(node.args[0], ctx, fired, rng) === evalNumber(node.args[1], ctx, fired, rng);
    case "gte":
      return evalNumber(node.args[0], ctx, fired, rng) >= evalNumber(node.args[1], ctx, fired, rng);
    case "lte":
      return evalNumber(node.args[0], ctx, fired, rng) <= evalNumber(node.args[1], ctx, fired, rng);
    case "has_condition":
      return actor(ctx, node.who).conditions.includes(node.key);
    case "has_feature":
      return actor(ctx, node.who).features.includes(node.key);
    case "event_has":
      return (fired.tags ?? []).includes(node.key);
    case "situation":
      return (fired.tags ?? []).includes(`situation:${node.key}`);
    case "save_vs_condition":
      return (fired.tags ?? []).includes(`save_vs_condition:${node.key}`);
    case "bears_effect":
      return portEffet(actor(ctx, node.who), node.key, node.from === undefined ? undefined : node.from);
    case "in_range": {
      // Sans grille tactique : deux acteurs sont "a portee" d'une bande quand
      // tous deux s'y trouvent. `near` couvre donc engaged ET near — c'est ce
      // que veut dire une aura de paladin. V3-A4, qui tiendra le vrai
      // `SceneState`, pourra affiner ; la semantique est ici, pas ailleurs.
      const a = actor(ctx, node.who).zone;
      const b = actor(ctx, node.of).zone;
      if (!a || !b) return false;
      const limit = ZONE_RANK[node.zone];
      return ZONE_RANK[a] <= limit && ZONE_RANK[b] <= limit;
    }
  }
}

/** V4-107 (B5) : l'acteur porte-t-il l'effet `key`, posé par `from` (absent : par n'importe qui) ? */
export function portEffet(acteur: Pick<TriggerActorState, "marks">, key: string, from?: string): boolean {
  return (acteur.marks ?? []).some((m) => m.effect === key && (from === undefined || m.source === from));
}

/** Les branches d'un effet (sauvegarde : échec, réussite ; attaque, V4-104 : touché, raté), pour qui parcourt une liste. */
export function effectBranches(e: EffectNode): readonly (readonly EffectNode[])[] {
  if (e.action === "saving_throw") return [e.on_fail ?? [], e.on_pass ?? []];
  if (e.action === "attack") return [e.on_hit ?? [], e.on_miss ?? []];
  if (e.action === "hp_threshold") return [e.on_under ?? [], e.on_over ?? []];
  if (e.action === "roll_table") return e.entries.map((x) => x.effects);
  return [];
}

/** V4-104 : le critique double les dés des dégâts de la branche, sous-branches comprises ; rien d'autre ne change. */
function critEffects(effects: readonly EffectNode[]): EffectNode[] {
  return effects.map((e): EffectNode => {
    switch (e.action) {
      case "deal_damage":
        return { ...e, amount: doubleDiceCounts(e.amount) };
      case "saving_throw":
        return { ...e, ...(e.on_fail ? { on_fail: critEffects(e.on_fail) } : {}), ...(e.on_pass ? { on_pass: critEffects(e.on_pass) } : {}) };
      case "hp_threshold":
        return { ...e, ...(e.on_under ? { on_under: critEffects(e.on_under) } : {}), ...(e.on_over ? { on_over: critEffects(e.on_over) } : {}) };
      default:
        return e;
    }
  });
}

/** Un d20 lancé par le moteur ; avec l'avantage ou le désavantage, deux, et le meilleur ou le pire. */
function d20(rng: Rng, avantage: "normal" | "advantage" | "disadvantage"): number {
  const a = rng.nextInt(20) + 1;
  if (avantage === "normal") return a;
  const b = rng.nextInt(20) + 1;
  return avantage === "advantage" ? Math.max(a, b) : Math.min(a, b);
}

/** Resout un effet. Renvoie l'effet resolu, plus les effets a enchainer dans la FOULEE (branches d'un jet de sauvegarde). */
function resolveEffect(
  effect: EffectNode,
  ctx: TriggerContext,
  fired: FiredEvent,
  rng: Rng,
  /** V4-115 : les Résistances légendaires déjà employées dans ce lot, par porteur ; V4-184 : les Élans, par source (`elan:`). */
  resistances: Map<string, number> = new Map(),
): { resolved: ResolvedEffect; branch: EffectNode[] } {
  switch (effect.action) {
    case "saving_throw": {
      const dc = evalNumber(effect.dc, ctx, fired, rng);
      // Le de est lance ICI, par le moteur. Jamais par un modele (CLAUDE.md regle 8).
      const porteur = actor(ctx, effect.who);
      const issue = porteur.saveOutcomes?.[effect.ability];
      // V4-105 (D9) : ratée d'office, sans dé (Paralysé, Étourdi, Inconscient : Force et Dextérité).
      // V4-115 (F3) : ratée, une Résistance légendaire qui reste la change en réussite.
      const resiste = (): boolean => {
        const employees = resistances.get(effect.who) ?? 0;
        if ((porteur.legendaryResistance ?? 0) <= employees) return false;
        resistances.set(effect.who, employees + 1);
        return true;
      };
      // V4-195 (Discours captivant) : réussie d'office, sans dé ; la branche de réussite part seule.
      if (issue === "success") {
        return {
          resolved: { action: "saving_throw", who: effect.who, ability: effect.ability, dc, roll: 0, total: 0, passed: true, automatic: true },
          branch: brancheAvecDerobade(effect, true, porteur),
        };
      }
      if (issue === "fail") {
        if (resiste()) {
          return {
            resolved: { action: "saving_throw", who: effect.who, ability: effect.ability, dc, roll: 0, total: 0, passed: true, automatic: true, legendary_resistance: true },
            branch: brancheAvecDerobade(effect, true, porteur),
          };
        }
        return {
          resolved: { action: "saving_throw", who: effect.who, ability: effect.ability, dc, roll: 0, total: 0, passed: false, automatic: true },
          branch: effect.on_fail ?? [],
        };
      }
      // V4-193 : l'Avantage d'une grande cible (Frappe piégeuse : taille G ou plus), si sa taille est connue.
      const parSaTaille = effect.advantage_if_size_at_least !== undefined && (porteur.numbers["size"] ?? -1) >= TAILLES.indexOf(effect.advantage_if_size_at_least);
      const selonEtats = issue === "advantage" || issue === "disadvantage" ? issue : "normal";
      const roll = d20(rng, parSaTaille ? (selonEtats === "disadvantage" ? "normal" : "advantage") : selonEtats);
      const bonus = porteur.numbers[`save.${effect.ability}`] ?? 0;
      // V3.1-156 : les dés de bonus de la cible, lancés ici aussi par le moteur.
      let desBonus = 0;
      for (const d of porteur.saveDice?.[effect.ability] ?? []) desBonus += lancerUnDeDeBonus(d, rng).total;
      const total = roll + bonus + desBonus;
      const rate = total < dc;
      const legendaire = rate && resiste();
      // V4-184 : l'Élan d'ingéniosité d'un sphinx proche, quand il change l'issue ; partagé entre ses protégés (clé `elan:`).
      const elan = porteur.ingenuity;
      const employesParElan = elan ? (resistances.get(`elan:${elan.source}`) ?? 0) : 0;
      const parElan = rate && !legendaire && elan !== undefined && employesParElan < elan.left && total + elan.bonus >= dc;
      if (parElan) resistances.set(`elan:${elan!.source}`, employesParElan + 1);
      const passed = !rate || legendaire || parElan;
      return {
        resolved: {
          action: "saving_throw",
          who: effect.who,
          ability: effect.ability,
          dc,
          roll,
          total: parElan ? total + elan!.bonus : total,
          passed,
          ...(legendaire ? { legendary_resistance: true as const } : {}),
          ...(parElan ? { ingenuity: elan!.source } : {}),
        },
        // V4-125 : Esquive totale change la branche d'une sauvegarde de Dextérité pour moitié.
        branch: brancheAvecDerobade(effect, passed, porteur),
      };
    }
    case "attack": {
      // Le d20 est lancé ICI, par le moteur (règle absolue 8).
      // V4-105 (D9) : l'avantage des états (deux d20, le meilleur ou le pire), le critique d'office au contact, ou jamais.
      const situation = actor(ctx, effect.who).attacksAgainst;
      const avantage = situation?.advantage ?? "normal";
      const natural = d20(rng, avantage);
      const total = natural + evalNumber(effect.bonus, ctx, fired, rng);
      const ac = actor(ctx, effect.who).numbers["ac"];
      const hit = natural === 20 ? true : natural === 1 ? false : ac === undefined ? null : total >= ac;
      const critical = hit === true && !situation?.noCrit && (natural === 20 || situation?.critOnHit === true);
      return {
        resolved: {
          action: "attack",
          who: effect.who,
          by: fired.subject,
          reach: effect.reach,
          source: effect.source,
          natural,
          total,
          ac: ac ?? null,
          hit,
          critical,
          ...(avantage !== "normal" ? { advantage: avantage } : {}),
        },
        branch: hit === null ? [] : hit ? (critical ? critEffects(effect.on_hit ?? []) : (effect.on_hit ?? [])) : (effect.on_miss ?? []),
      };
    }
    case "teleport": {
      // V4-197 : une portée lancée (3 m × le dé psionique), jamais au-delà du plafond écrit.
      if (!effect.range_formula) return { resolved: effect as ResolvedEffect, branch: [] };
      const { range_formula, ...reste } = effect;
      return { resolved: { ...reste, range_m: Math.max(0, Math.min(effect.range_m, evalNumber(range_formula, ctx, fired, rng))) }, branch: [] };
    }
    case "deal_damage":
      return {
        resolved: {
          action: "deal_damage",
          who: effect.who,
          amount: evalNumber(effect.amount, ctx, fired, rng),
          ...(effect.damage_type ? { damage_type: effect.damage_type } : {}),
          ...(effect.ignore_resistance && effect.damage_type ? { ignore_resistance: [effect.damage_type] } : {}),
          ...(effect.drain ? { drain: true as const } : {}),
          ...(effect.pool ? { pool: true as const } : {}),
        },
        branch: [],
      };
    case "heal": {
      // V4-151 : « tous ses points de vie » — le manque de la cible, lu dans ses nombres ; inconnu, la formule écrite.
      const n = actor(ctx, effect.who).numbers;
      const manque = effect.full && n["hp.max"] !== undefined && n["hp.current"] !== undefined ? Math.max(0, n["hp.max"] - n["hp.current"]) : effect.half_of_max && n["hp.max"] !== undefined ? Math.floor(n["hp.max"] / 2) : null;
      // V4-195 (Lueur d'espoir) : la cible qui porte `heal.received_max` (ses nombres) reçoit le maximum des dés.
      const montant = manque ?? ((n["heal.received_max"] ?? 0) > 0 ? evaluate(effect.amount, refContext(ctx, fired), rng, "max").value : evalNumber(effect.amount, ctx, fired, rng));
      // V4-171 (Survivance) : la moitié du maximum, au plus ; PV inconnus, rien n'est plafonné (on ne les invente pas).
      const pvConnus = n["hp.max"] !== undefined && n["hp.current"] !== undefined;
      const plafond = !pvConnus ? null : effect.up_to_half ? Math.max(0, Math.floor(n["hp.max"]! / 2) - n["hp.current"]!) : effect.up_to_missing ? Math.max(0, n["hp.max"]! - n["hp.current"]!) : null;
      return { resolved: { action: "heal", who: effect.who, amount: plafond === null ? montant : Math.min(montant, plafond) }, branch: [] };
    }
    case "hp_threshold": {
      const max = evalNumber(effect.max, ctx, fired, rng);
      const hp = actor(ctx, effect.who).numbers["hp.current"];
      if (hp === undefined) return { resolved: { action: "hp_threshold", who: effect.who, max, hp: null, under: null }, branch: [] };
      const under = hp <= max;
      return { resolved: { action: "hp_threshold", who: effect.who, max, hp, under }, branch: under ? (effect.on_under ?? []) : (effect.on_over ?? []) };
    }
    case "kill": {
      // Mourir n'est pas subir des dégâts : rien d'un type, donc ni Résistance ni Immunité. Le montant vide les PV
      // temporaires et les PV, et passe le maximum : un PJ meurt sur le coup (dégâts massifs), un monstre tombe à 0.
      const n = actor(ctx, effect.who).numbers;
      if (n["hp.current"] === undefined || n["hp.max"] === undefined) {
        return { resolved: { action: "narrate_hint", text: "La cible meurt (ses points de vie sont inconnus du moteur : à la table de l'appliquer)." }, branch: [] };
      }
      return { resolved: { action: "deal_damage", who: effect.who, amount: n["hp.current"] + (n["hp.temp"] ?? 0) + n["hp.max"], lethal: true }, branch: [] };
    }
    case "stabilize":
      return { resolved: { action: "stabilize", who: effect.who }, branch: [] };
    case "temp_hp":
      return { resolved: { action: "temp_hp", who: effect.who, amount: Math.max(0, evalNumber(effect.amount, ctx, fired, rng)) }, branch: [] };
    case "spend_resource":
      return {
        resolved: {
          action: "spend_resource",
          who: effect.who,
          key: effect.key,
          amount: evalNumber(effect.amount, ctx, fired, rng),
        },
        branch: [],
      };
    case "grant_budget":
      return {
        resolved: {
          action: "grant_budget",
          who: effect.who,
          kind: effect.kind,
          amount: evalNumber(effect.amount, ctx, fired, rng),
          ...(effect.not_magic ? { not_magic: true } : {}),
        },
        branch: [],
      };
    case "grant_inspiration":
      return { resolved: { action: "grant_inspiration", who: effect.who }, branch: [] };
    case "give_item":
      return { resolved: { action: "give_item", who: effect.who, item: effect.item }, branch: [] };
    case "summon":
      return {
        resolved: {
          action: "summon",
          who: effect.who,
          creature: effect.creature,
          count: Math.max(1, Math.trunc(effect.count ? evalNumber(effect.count, ctx, fired, rng) : 1)),
          caster_numbers: refContext(ctx, fired),
          ...(effect.variant ? { variant: effect.variant } : {}),
          ...(effect.replaces ? { replaces: true } : {}),
          ...(effect.object_move ? { object_move: effect.object_move } : {}),
        },
        branch: [],
      };
    case "restore_resource":
      return {
        resolved: effect.all
          ? { action: "restore_resource", who: effect.who, key: effect.key, all: true }
          : effect.up_to
            ? { action: "restore_resource", who: effect.who, key: effect.key, up_to: Math.max(0, Math.trunc(evalNumber(effect.up_to, ctx, fired, rng))) }
            : { action: "restore_resource", who: effect.who, key: effect.key, amount: Math.max(0, evalNumber(effect.amount ?? { op: "num", value: 0 }, ctx, fired, rng)) },
        branch: [],
      };
    case "fill_reservoir":
      return {
        resolved: { action: "fill_reservoir", who: effect.who, key: effect.key, mode: effect.mode, amount: Math.max(0, Math.trunc(evalNumber(effect.amount, ctx, fired, rng))), max: Math.max(0, Math.trunc(evalNumber(effect.max, ctx, fired, rng))) },
        branch: [],
      };
    case "roll":
      return { resolved: { action: "roll", label: effect.label, value: evalNumber(effect.formula, ctx, fired, rng) }, branch: [] };
    case "raise_dead": {
      // V4-112 (C17) : les PV rendus ; la mort et le délai se vérifient au service, qui sait depuis quand (`verdictDeRelevee`).
      const { hp, within, penalty, not_undead, restores_body, no_body_needed } = effect;
      return {
        resolved: {
          action: "raise_dead",
          who: effect.who,
          within,
          hp: hp === undefined ? "max" : Math.max(1, Math.trunc(evalNumber(hp, ctx, fired, rng))),
          ...(penalty !== undefined ? { penalty } : {}),
          ...(not_undead ? { not_undead } : {}),
          ...(restores_body ? { restores_body } : {}),
          ...(no_body_needed ? { no_body_needed } : {}),
        },
        branch: [],
      };
    }
    case "roll_table": {
      // V4-114 (G4) : le dé est lancé ICI, par le moteur (règle 8) ; l'entrée désignée se joue dans la foulée.
      if (!effect.without_replacement) {
        // V4-197 (Chaos maîtrisé) : le dé gardé joue son entrée ; sinon, deux dés et rien avant le choix.
        const garde = ctx.tableChoices?.[effect.label];
        if (garde !== undefined) {
          const entree = effect.entries.find((e) => e.from <= garde && garde <= e.to) ?? null;
          return { resolved: { action: "roll_table", label: effect.label, die: effect.die, roll: garde, entry: entree?.label ?? null }, branch: entree ? [...entree.effects] : [] };
        }
        if (effect.choice_if && evalCondition(effect.choice_if, ctx, fired, rng)) {
          const a = tirerSurTable(effect.die, effect.entries, rng);
          const b = tirerSurTable(effect.die, effect.entries, rng);
          return {
            resolved: { action: "roll_table", label: effect.label, die: effect.die, roll: a.roll, entry: null, choice: { rolls: [a.roll, b.roll], entries: [a.entree?.label ?? null, b.entree?.label ?? null] } },
            branch: [],
          };
        }
        const { roll, entree } = tirerSurTable(effect.die, effect.entries, rng);
        return { resolved: { action: "roll_table", label: effect.label, die: effect.die, roll, entry: entree?.label ?? null }, branch: entree ? [...entree.effects] : [] };
      }
      // V4-118 (H13) : sans remise, le dé ne désigne qu'une entrée qui reste ; ce lot voit ses propres tirages (deux cartes de suite).
      const key = tableSansRemiseCle(effect.label);
      const masque = resistances.get(key) ?? ctx.tablesDrawn?.[key] ?? 0;
      const t = tirerSansRemise(effect.die, effect.entries, masque, rng);
      resistances.set(key, t.masque);
      return {
        resolved: { action: "roll_table", label: effect.label, die: effect.die, roll: t.roll, entry: t.entree?.label ?? null, drawn: { key, mask: t.masque, ...(t.entree ? {} : { empty: true as const }) } },
        branch: t.entree ? [...t.entree.effects] : [],
      };
    }
    case "create_illusion":
      // V4-116 (G2) : le DD de sauvegarde des sorts du lanceur, lu dans ses nombres.
      return { resolved: { ...effect, dc: Math.max(1, Math.trunc(evalNumber(effect.dc, ctx, fired, rng))) }, branch: [] };
    case "set_trap":
      // V4-195 (Glyphe de garde) : le DD des sorts et les dés selon l'emplacement, lus dans les nombres du lanceur (bornés).
      return {
        resolved: {
          ...effect,
          dc: Math.min(40, Math.max(1, Math.trunc(evalNumber(effect.dc, ctx, fired, rng)))),
          dice: Math.min(20, Math.max(1, Math.trunc(evalNumber(effect.dice, ctx, fired, rng)))),
          // V4-195 (Glyphe à sort) : le niveau d'emplacement du glyphe, qui borne le sort rangé.
          ...(effect.stores_spell
            ? { level: Math.trunc(evalNumber({ op: "ref", name: "slot.level" }, ctx, fired, rng)) }
            : {}),
        },
        branch: [],
      };
    case "end_effect": {
      // V4-112 (C20) : le niveau d'emplacement et le bonus d'incantation, lus dans les nombres de qui agit.
      const { spells, ...reste } = effect;
      return {
        resolved: {
          ...reste,
          ...(spells
            ? { spells: { max_level: Math.trunc(evalNumber(spells.max_level, ctx, fired, rng)), check_bonus: spells.check_bonus ? Math.trunc(evalNumber(spells.check_bonus, ctx, fired, rng)) : null } }
            : {}),
        },
        branch: [],
      };
    }
    case "apply_effect": {
      // V4-195 : la cible non consentante sauvegarde d'abord ; l'effet n'est posé que sur un échec.
      if (effect.unwilling_save && ctx.actors[effect.who]?.unwilling) {
        return resolveEffect(
          { action: "saving_throw", who: effect.who, ability: effect.unwilling_save.ability, dc: effect.unwilling_save.dc, on_fail: [{ action: "apply_effect", who: effect.who, effect: effect.effect }] },
          ctx,
          fired,
          rng,
          resistances,
        );
      }
      return { resolved: { action: "apply_effect", who: effect.who, effect: effect.effect }, branch: [] };
    }
    default:
      return { resolved: effect, branch: [] };
  }
}

/**
 * V3.1-129 (ADR 0060) — résout une liste d'effets dans l'ordre, branches de
 * sauvegarde comprises, SANS relancer de chaîne de déclencheurs : c'est le
 * chemin d'une activation, qui part d'un clic et non d'un événement. Même
 * `resolveEffect` que `runTriggers` : un seul vocabulaire, un seul moteur.
 * Une erreur (acteur absent, référence inconnue) remonte à l'appelant.
 */
export function resolveEffectList(effects: readonly EffectNode[], ctx: TriggerContext, fired: FiredEvent, rng: Rng): ResolvedEffect[] {
  const out: ResolvedEffect[] = [];
  const pending: EffectNode[] = [...effects];
  // ADR 0095 (V3.1-204) : le résultat d'un dé lancé se relit dans les effets qui suivent (`event.last_roll`) —
  // « le double du nombre obtenu sur le dé ». Le dé est lancé une fois, par le générateur injecté (règle 8).
  let courant = fired;
  const resistances = new Map<string, number>();
  while (pending.length > 0) {
    const { resolved, branch } = resolveEffect(pending.shift()!, ctx, courant, rng, resistances);
    out.push(resolved);
    if (resolved.action === "roll") courant = { ...courant, data: { ...(courant.data ?? {}), "event.last_roll": resolved.value } };
    pending.unshift(...branch);
  }
  return out;
}

/**
 * Fait partir les declencheurs qu'un evenement reveille, et suit la chaine
 * que leurs effets provoquent.
 *
 * Termine TOUJOURS : les bornes de `TRIGGER_LIMITS` en font une propriete de
 * construction, pas une esperance. Depasser une borne renvoie une erreur
 * explicite avec les effets deja resolus — jamais une boucle, jamais un
 * echec muet.
 */
export function runTriggers(params: {
  event: FiredEvent;
  triggers: readonly Trigger[];
  ctx: TriggerContext;
  rng: Rng;
  /**
   * Le PORTEUR des regles, que `"self"` designe (cle d'acteur de `ctx`). Par
   * defaut, le sujet de l'evenement initial — vrai pour un personnage, dont
   * on ne charge que les propres regles. A preciser quand le porteur n'est
   * pas ce sujet (la bascule d'un tour de combat, ou l'evenement de fin de
   * tour concerne un autre participant).
   */
  self?: string;
}): TriggerRunResult {
  const { ctx, rng } = params;
  const triggers = params.triggers.map((t) => bindSelf(t, params.self ?? params.event.subject));
  const effects: ResolvedEffect[] = [];
  const trace: string[] = [];
  const failures: TriggerFailure[] = [];

  const queue: { fired: FiredEvent; depth: number }[] = [{ fired: params.event, depth: 1 }];

  while (queue.length > 0) {
      const { fired, depth } = queue.shift()!;

      if (depth > TRIGGER_LIMITS.maxChainDepth) {
        return {
          effects,
          trace,
          failures,
          error: {
            code: "chain_depth_exceeded",
            message: `Chaine de declencheurs interrompue : profondeur maximale ${TRIGGER_LIMITS.maxChainDepth} depassee sur l'evenement "${fired.event}".`,
          },
        };
      }

      const matching = triggers.filter(
        (t) => t.when.event === fired.event && (t.when.subject === undefined || t.when.subject === fired.subject),
      );
      if (matching.length > TRIGGER_LIMITS.maxTriggersPerEvent) {
        return {
          effects,
          trace,
          failures,
          error: {
            code: "too_many_triggers",
            message: `${matching.length} declencheurs sur "${fired.event}", maximum ${TRIGGER_LIMITS.maxTriggersPerEvent}.`,
          },
        };
      }

      // Priorite decroissante, ordre de declaration a egalite : `sort` est
      // stable depuis ES2019, l'index n'a donc pas a etre porte a la main.
      const ordered = [...matching].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));

      // Un meme declencheur ne part qu'une fois PAR EVENEMENT emis. Il peut
      // reparaitre plus bas dans la chaine : c'est la profondeur qui borne
      // le ping-pong, et c'est ce que demande le cas dore n° 2.
      const firedHere = new Set<string>();

      for (const trigger of ordered) {
        if (firedHere.has(trigger.id)) continue;
        firedHere.add(trigger.id);

        // Chaque declencheur est isole : ce qui tombe ici ne fait tomber que
        // lui. Les effets deja resolus par CE declencheur avant l'echec sont
        // conserves — ils correspondent a des des deja lances, les effacer
        // serait mentir sur ce qui s'est passe.
        try {
          if (trigger.if && !evalCondition(trigger.if, ctx, fired, rng)) continue;
          trace.push(`${fired.event} -> ${trigger.id} (profondeur ${depth})`);

          const pending: EffectNode[] = [...trigger.then];
          while (pending.length > 0) {
            const { resolved, branch } = resolveEffect(pending.shift()!, ctx, fired, rng);
            effects.push(resolved);
            pending.unshift(...branch);

            const next = followUpEvent(resolved);
            if (next) queue.push({ fired: next, depth: depth + 1 });
          }
        } catch (err) {
          const reason = err instanceof Error ? err.message : String(err);
          failures.push({ triggerId: trigger.id, reason });
          trace.push(`${fired.event} -> ${trigger.id} ECHEC : ${reason}`);
        }
      }
  }

  return { effects, trace, failures };
}

/** V4-118 (H13) : ce que les tables sans remise d'un lot ont tiré, par clé des usages (le dernier masque de chaque table). */
export function tiragesDesTables(effects: readonly ResolvedEffect[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of effects) if (e.action === "roll_table" && e.drawn) out[e.drawn.key] = e.drawn.mask;
  return out;
}
