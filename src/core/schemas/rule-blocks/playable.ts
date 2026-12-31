import { z } from "zod";
import { zEquipmentCondition, zFormulaNode, zLocalized } from "./primitives";
import { zCondition } from "../../rules/triggers";
import { appliedEffectIds, effectBrickPaths, EFFECT_TARGET_KINDS, zDurableEffect, zEffectList, zEffectTargets, zEffectVariant, zPassage } from "./effectVocabulary";

// V4-61 (ADR 0152) : le vocabulaire commun vit dans `effectVocabulary.ts` ; ces noms restent pour les appelants.
export { zPassage, zEndsOn, zDurableEffect, type DurableEffect, type DurableEffectDuration, type DurableEffectEnd } from "./effectVocabulary";
import { SPELL_SCHOOLS } from "./spellBlocks";

/**
 * V3.1-129 (ADR 0060) — les trois blocs de règle de la fondation des règles
 * jouables : `resources` (la ressource qu'une règle déclare), `activation`
 * (« cette règle se joue », avec ses effets qui durent) et `coverage`
 * (ce que la fiche ne sait pas encore jouer). Des données, jamais du code :
 * les effets réutilisent le vocabulaire fermé des déclencheurs (`zEffect`).
 */

// --- resources -------------------------------------------------------------

/** Même vocabulaire que les compteurs du personnage (`resourceRecharge.ts`). */
/**
 * V4-109 (brique A13) : `initiative`, rendue en entier quand on joue l'Initiative, et à tout repos
 * (Faveur du destin : « jusqu'à ce que vous jouiez l'Initiative ou terminiez un Repos court ou long »).
 */
export const RULE_RECHARGES = ["short_rest", "short_rest_one", "long_rest", "dawn", "initiative", "never"] as const;

/**
 * ADR 0095 (V3.1-204) — regagner une utilisation en dépensant autre chose :
 * une autre ressource (Magie envoûtante contre une Inspiration bardique), ou
 * un emplacement de sort d'un niveau minimal (Mante de majesté, niveau 3+).
 */
export const zResourceRegain = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("resource"), key: z.string().min(1), amount: z.number().int().min(1).max(20) }),
  z.object({ kind: z.literal("slot"), min_level: z.number().int().min(1).max(9) }),
]);
export type ResourceRegain = z.infer<typeof zResourceRegain>;

/**
 * V4-111 (brique A5) — « Si vous dépensez la dernière charge, lancez 1d20. Sur un 1, la baguette tombe en
 * cendres. » Le dé est lancé par le serveur (règle 8). Sur les 18 objets du SRD 2024 qui le disent : 14 sont
 * détruits (`destroyed`), 3 deviennent un objet ordinaire (`mundane`, avec la fiche qu'ils deviennent : un
 * bâton de combat). Le dernier (Bâton du mage) et le Bâton de surpuissance regagnent des charges sur un 20 :
 * deux cas, sous la règle des trois (`docs/briques-de-regles.md` §4), ils restent une lacune.
 */
export const zLastCharge = z.discriminatedUnion("outcome", [
  z.object({ faces: z.number().int().min(2).max(100), at_most: z.number().int().min(1).max(99), outcome: z.literal("destroyed") }),
  z.object({ faces: z.number().int().min(2).max(100), at_most: z.number().int().min(1).max(99), outcome: z.literal("mundane"), becomes: z.string().min(1) }),
]).refine((l) => l.at_most < l.faces, { message: "Le seuil doit laisser une chance d'y échapper." });
export type LastCharge = z.infer<typeof zLastCharge>;

export const zRuleResource = z.object({
  /** Unique dans le ruleset : d'autres fiches la dépensent par cette clé (Abjuration d'ennemis dépense `channel-divinity`). */
  key: z.string().min(1),
  label: zLocalized,
  /** Formule : `column.<clé>` (progression de la classe qui accorde la fiche), `class.level`, `level`, `ability.*`, `proficiency`. */
  max: zFormulaNode,
  recharge: z.enum(RULE_RECHARGES),
  /**
   * V4-104 (brique A6) : la recharge d'une capacité de créature (« Recharge 5–6 ») — au début de son tour, un d6
   * lancé par le serveur dans cette plage rend toutes les utilisations. Facultative, sans changer de version de bloc.
   */
  recharge_roll: z.object({ min: z.number().int().min(1).max(6), max: z.number().int().min(1).max(6) }).refine((r) => r.min <= r.max).optional(),
  /**
   * V4-111 (brique A5) : ce que rend une recharge, en formule lancée par le serveur (« 1d6 + 1 » d'une
   * baguette, à l'aube). Absent : tout revient. Jamais au-delà du maximum. Facultatif, sans changer de version de bloc.
   */
  recharge_amount: zFormulaNode.optional(),
  /**
   * V5-30 : ce que rend un repos court à une ressource qui ne revient en entier qu'au repos long (la réserve de magie :
   * autant de points que le niveau). Une formule sans dé, avec les mêmes noms que `max`.
   */
  short_rest_amount: zFormulaNode.optional(),
  /** V4-111 (brique A5) : dépenser la dernière charge fait lancer un dé ; à `at_most` ou moins, l'objet qui la porte est détruit. */
  last_charge: zLastCharge.optional(),
  /** ADR 0095 : regagner une utilisation en dépensant autre chose. Absent : seulement au repos. */
  regain: zResourceRegain.optional(),
  /**
   * V4-197 (Présage) : à chaque Repos long, le serveur lance un dé de ces faces et le note (`valeur:<clé>` dans l'état
   * de jeu) ; les formules le lisent (`resource.<clé>.value`). L'utilisation le dépense, le repos suivant en tire un autre.
   */
  rest_value: z.object({ faces: z.number().int().min(2).max(100) }).strict().optional(),
  /** V3.1-132 : le passage du texte de la règle dont vient la brique (surligné à côté de l'éditeur). */
  passage: zPassage.optional(),
});
export type RuleResource = z.infer<typeof zRuleResource>;

export const zRuleResourcesBlockData = z
  .object({ resources: z.array(zRuleResource) })
  .refine((d) => new Set(d.resources.map((r) => r.key)).size === d.resources.length, { message: "Deux ressources de même clé dans une fiche." });
export type RuleResourcesBlockData = z.infer<typeof zRuleResourcesBlockData>;

// --- activation ------------------------------------------------------------

/**
 * ADR 0060 §2 : `magic` est l'action « Magie » (elle se paie sur l'action du tour) ; `none`, rien.
 * V3.1-164 (ADR 0076) : `attack` remplace une attaque de l'action Attaque (Souffle).
 */
export const ACTIVATION_COSTS = ["action", "bonus", "reaction", "magic", "free", "none", "attack"] as const;
export const ACTIVATION_TARGET_KINDS = EFFECT_TARGET_KINDS;

const zActivationCost = z.object({
  action: z.enum(ACTIVATION_COSTS),
  resources: z.array(z.object({ key: z.string().min(1), amount: zFormulaNode })),
  /** V3.1-164 (ADR 0076) : un sort, son niveau de base (0 : sort mineur). Les formules lisent `slot.level`, le niveau dépensé. */
  slot: z
    .object({
      level: z.number().int().min(0).max(9),
      /**
       * V4-137 (Frappe occulte) : une aptitude qui dépense un emplacement de Magie de pacte seulement, jamais un
       * emplacement ordinaire. Sur une aptitude (pas un sort), l'emplacement se choisit à la fenêtre du jet.
       */
      pact: z.literal(true).optional(),
    })
    .optional(),
  /**
   * V4-197 (Égide arcanique) : une aptitude qui dépense un emplacement au choix, d'au moins `min_level` (ordinaire, ou
   * de pacte à son niveau) ; les formules lisent son niveau (`slot.level`). Sans choix, le plus bas qui reste.
   */
  any_slot: z.object({ min_level: z.number().int().min(1).max(9) }).strict().optional(),
  /** V3.1-182 (ADR 0078) : un objet de l'inventaire consommé (fiole, munition), par sa clé de règle. */
  consume_item: z.object({ key: z.string().min(1), count: z.number().int().min(1).max(100) }).optional(),
});
export type ActivationCost = z.infer<typeof zActivationCost>;

/** V3.1-164 (ADR 0076) : une option de lancement déclarée par une aptitude (Sort accéléré), choisie au moment de lancer un sort. */
export const zCastOption = z.object({
  id: z.string().min(1),
  label: zLocalized,
  cost: z.object({ resources: z.array(z.object({ key: z.string().min(1), amount: zFormulaNode })) }),
  changes: z.object({ action: z.enum(["action", "bonus", "reaction", "magic"]).optional() }),
  /** V4-197 (Champion des anciens : Sorts rapides) : seulement un sort dont le temps d'incantation est une action. */
  only_action_spells: z.literal(true).optional(),
  /** V4-197 (Sorcellerie psionique) : seulement ces sorts (leurs clés). */
  only_spells: z.array(z.string().min(1)).min(1).max(30).optional(),
  /** V4-197 (Sorcellerie psionique) : les ressources payent à la place de l'emplacement (au niveau du sort, `slot.level`). */
  replaces_slot: z.literal(true).optional(),
  /** V4-197 (Sorcellerie psionique) : ni composante verbale ni somatique (la matérielle reste si elle a un coût ou est détruite). */
  no_components: z.literal(true).optional(),
  /** V4-197 (Créatures fantasmagoriques) : la créature que le sort convoque n'a que la moitié de ses points de vie. */
  summon_hp: z.literal("half").optional(),
});
export type CastOption = z.infer<typeof zCastOption>;

// --- réactions (V3.1-159, ADR 0075) ------------------------------------------

/** `d20` : une attaque, une sauvegarde ou un test. */
export const REACTION_ROLLS = ["attack", "save", "check", "d20", "damage"] as const;
/**
 * Qui a lancé le jet, vu de celui qui réagit. `attack_against_self` : une attaque (ou ses dégâts) qui le vise.
 * `damage_against_self` (V4-173) : tous les dégâts qu'il subit, d'une attaque ou non (sort à sauvegarde, souffle).
 * `damage_against_familiar` (V4-138) : les dégâts que subit son familier (Engagement du maître des chaînes).
 * `damage_against_ally` (V4-197, Champ protecteur) : les dégâts que subit un allié ou soi-même, d'une attaque ou non ;
 * sa portée (`range`) se mesure jusqu'à la créature blessée.
 */
// V4-197 (Comme par hasard) : `other`, le jet d'une autre créature, alliée ou non.
export const REACTION_SUBJECTS = ["self", "attack_against_self", "damage_against_self", "damage_against_familiar", "damage_against_ally", "ally", "enemy", "any", "other"] as const;
/**
 * `rolled` : le dé est connu, l'issue pas encore. `hit`, `failed` : l'issue est connue, rien n'est appliqué.
 * `succeeded` (V4-145, Mots cinglants) : une sauvegarde ou un test réussis (sur un `d20`, une attaque qui touche compte).
 */
export const REACTION_MOMENTS = ["rolled", "hit", "failed", "succeeded", "natural", "critical"] as const;

export const zRollTrigger = z
  .object({
    on: z.literal("roll"),
    roll: z.enum(REACTION_ROLLS),
    subject: z.enum(REACTION_SUBJECTS),
    when: z.enum(REACTION_MOMENTS),
    /** Avec `when: "natural"` seulement : la valeur du d20 (Chance : 1). */
    natural: z.number().int().min(1).max(20).optional(),
    /** V3.2-269 : avec `when: "natural"`, à la place de `natural` — un d20 au plus égal à ce seuil (Savoir-faire : 9). */
    natural_at_most: z.number().int().min(1).max(19).optional(),
    /** V3.2-269 : seulement un test qui emploie une maîtrise de compétence ou d'outil (Savoir-faire). */
    proficient: z.literal(true).optional(),
    /**
     * V4-197 (Présence imposante, Évaluation tactique) : seulement un test de l'une de ces compétences (clés du moteur :
     * `persuasion`, `history`…). Le jet le dit (`PendingRoll.skill`) ; ne le disant pas, la réaction reste proposée.
     */
    skills: z.array(z.string().min(1)).min(1).max(18).optional(),
    /** V4-197 (Frappe psionique) : seulement un jet d'une arme (le jet porte ses propriétés ; un sort n'en a pas). */
    weapon_only: z.literal(true).optional(),
    /** V4-197 (Équilibre restauré) : seulement un d20 lancé avec l'Avantage ou le Désavantage. */
    advantage_state: z.literal(true).optional(),
    range: z.object({ value: z.number().positive(), unit: z.literal("m") }).optional(),
    /** V4-197 (Frappe psionique : « une cible dans un rayon de 9 m ») : `range` se mesure jusqu'à la cible du jet. */
    range_to_target: z.literal(true).optional(),
    /** Sans fenêtre : s'applique d'office (Chance). */
    automatic: z.boolean().optional(),
    /**
     * V4-125 (Attaque sournoise) : l'attaque avait l'avantage, ou un allié de
     * celui qui réagit était au contact de la cible, et elle n'avait pas le
     * désavantage. Le jet le sait (`PendingRoll.edge`) ; ne le sachant pas, on ne refuse pas.
     */
    edge: z.literal(true).optional(),
    /** V4-125 (Esquive instinctive) : « un assaillant que vous voyez » — ni Aveuglé, ni face à un Invisible ou un Caché. */
    sees_roller: z.literal(true).optional(),
    /**
     * V4-145 (Contre-charme) : une sauvegarde contre un effet qui impose l'un de ces états (clés du moteur :
     * `charmed`, `frightened`). Le jet le dit (`PendingRoll.conditions`) ; ne le disant pas, la réaction n'est pas proposée.
     */
    against_conditions: z.array(z.string().min(1)).min(1).optional(),
    /**
     * V4-173 (Pourfendeur de colosses) : la cible a perdu des points de vie (sous son maximum). Le jet le dit
     * (`PendingRoll.targetWounded`) ; ne le sachant pas, on ne refuse pas.
     */
    target_wounded: z.literal(true).optional(),
    /**
     * V4-172 (Déviation d'assaut) : des dégâts dont le type est l'un de ceux-ci (contondants, perforants, tranchants).
     * Le jet le dit (`PendingRoll.damageType`) ; ne le disant pas, la réaction reste proposée (le joueur tranche).
     */
    damage_types: z.array(z.string().min(1)).min(1).optional(),
    /**
     * V4-197 (Esprit de la vengeance) : l'auteur du jet porte cet effet qui dure (son `id`), posé par celui qui réagit
     * (le Vœu d'hostilité). Les marques des acteurs le disent (`TriggerActorState.marks`) ; ne le disant pas, non.
     */
    roller_bears_effect: z.string().min(1).optional(),
    /**
     * V4-197 (Attaque feinte) : la cible du jet porte cet effet qui dure (son `id`), posé par celui qui réagit.
     * Les marques des acteurs le disent ; ne le disant pas (aucune cible, ou marques non lues), non.
     */
    target_bears_effect: z.string().min(1).optional(),
    /**
     * V4-197 (Fente, esquisse A) : le dernier déplacement de l'auteur, à son tour, fait au moins `min_m` et finit au
     * contact de la cible (`elanDuDernierPas`). Le jet le dit (`PendingRoll.elan`) ; ne le disant pas, non.
     */
    last_move_into_contact: z.object({ min_m: z.number().positive().max(30) }).optional(),
    /**
     * V4-197 (Fureur divine) : seulement la première touche du tour : offerte une fois, elle est comptée dès que la
     * fenêtre s'ouvre, prise ou non ; il faut une limite « une fois par tour » (`limit`).
     */
    first_hit: z.literal(true).optional(),
    /**
     * V4-197 (Déluge de soins et de meurtrissure) : seulement quand le Déluge de coups de qui réagit est ouvert ce
     * tour (`moine:deluge` daté de son tour) : une frappe à mains nues qui suit le Déluge en est une. Hors combat : non.
     */
    during_flurry: z.literal(true).optional(),
  })
  .superRefine((t, ctx) => {
    const valeurs = (t.natural !== undefined ? 1 : 0) + (t.natural_at_most !== undefined ? 1 : 0);
    if (t.when === "natural" ? valeurs !== 1 : valeurs !== 0)
      ctx.addIssue({ code: "custom", message: "Le moment « natural » prend une valeur exacte ou un seuil (« au plus »), jamais les deux ; un autre moment n'en prend aucun." });
    if (t.skills && t.roll !== "check") ctx.addIssue({ code: "custom", message: "« un test de ces compétences » ne se dit que d'un test." });
    if (t.proficient && t.roll !== "check") ctx.addIssue({ code: "custom", message: "« avec une maîtrise » ne se dit que d'un test." });
    if (t.when === "hit" && t.roll !== "attack") ctx.addIssue({ code: "custom", message: "« touché » ne se dit que d'une attaque." });
    if (t.when === "critical" && t.roll !== "attack") ctx.addIssue({ code: "custom", message: "« coup critique » ne se dit que d'une attaque." });
    if (t.when === "succeeded" && t.roll === "attack") ctx.addIssue({ code: "custom", message: "Une attaque réussie se dit « touché »." });
    if (t.damage_types && t.roll !== "damage") ctx.addIssue({ code: "custom", message: "« des dégâts de ce type » ne se dit que d'un jet de dégâts." });
    if (t.against_conditions && t.roll !== "save") ctx.addIssue({ code: "custom", message: "« contre un effet qui impose un état » ne se dit que d'une sauvegarde." });
    if (t.roll === "damage" && t.when !== "rolled") ctx.addIssue({ code: "custom", message: "Un jet de dégâts n'a qu'un moment : quand il est lancé." });
    if (t.last_move_into_contact && t.roll !== "attack" && t.roll !== "damage") ctx.addIssue({ code: "custom", message: "« après un élan » ne se dit que d'une attaque ou de ses dégâts." });
    if (t.during_flurry && t.roll !== "attack" && t.roll !== "damage") ctx.addIssue({ code: "custom", message: "« pendant le Déluge de coups » ne se dit que d'une attaque ou de ses dégâts." });
    if (t.first_hit && t.roll !== "damage") ctx.addIssue({ code: "custom", message: "« la première touche du tour » ne se dit que d'un jet de dégâts." });
    if (t.target_wounded && t.roll !== "attack" && t.roll !== "damage") ctx.addIssue({ code: "custom", message: "« contre une cible blessée » ne se dit que d'une attaque ou de ses dégâts." });
    if (t.edge && t.roll !== "attack" && t.roll !== "damage") ctx.addIssue({ code: "custom", message: "« avec l'avantage ou un allié au contact » ne se dit que d'une attaque ou de ses dégâts." });
  });
export type RollTrigger = z.infer<typeof zRollTrigger>;

/**
 * V3.1-205 : « aussitôt après avoir lancé un sort d'Enchantement ou d'Illusion
 * par un emplacement de sort » (Magie envoûtante). Pas une réaction : la fiche
 * propose l'utilisation juste après le lancer, qui reste jouable au clic.
 * `schools` absent : toute école ; `with_slot` : un emplacement dépensé (pas un
 * sort mineur).
 */
export const zSpellCastTrigger = z.object({
  on: z.literal("spell_cast"),
  schools: z.array(z.enum(SPELL_SCHOOLS)).min(1).optional(),
  with_slot: z.boolean().optional(),
  /** V4-171 (Impacts bénis améliorés) : seulement après un sort mineur. */
  cantrip: z.literal(true).optional(),
  /** V4-197 : seulement après un sort qui rend des points de vie (le Calice de la Forme stellaire). */
  heals: z.literal(true).optional(),
  /** V4-197 (Bouffée de Sorcellerie sauvage) : en solo, jouée d'office après le sort ; à la table, proposée comme les autres. */
  automatic: z.literal(true).optional(),
  /** V4-197 (Bouffée de Sorcellerie sauvage) : seulement un sort de la liste de cette classe (`sorcerer`), lue sur sa fiche (`spell_casting.classes`). */
  class_list: z.string().min(1).max(40).optional(),
  /** V4-197 (Foulée des fées) : seulement après l'un de ces sorts (leurs clés : `misty-step`). */
  spells: z.array(z.string().min(1)).min(1).max(20).optional(),
  /** V4-197 (Magie envoûtante) : seulement un sort lancé par l'action (son temps d'incantation), pas l'action Bonus ni la Réaction. */
  action_cast: z.literal(true).optional(),
  /**
   * V4-197 (Âme radiante) : seulement un sort qui inflige des dégâts de l'un de ces types (`radiant`, `fire`) : celui de
   * sa formule, ou l'énergie choisie ou transmutée au lancer ; un sort sans type connu n'en propose pas.
   */
  damage_types: z.array(z.string().min(1)).min(1).max(13).optional(),
});
export type SpellCastTrigger = z.infer<typeof zSpellCastTrigger>;

/**
 * V4-109 (briques A8, A10, A13, ADR 0153) — réagir à un ÉVÉNEMENT, hors de tout jet. La même
 * fenêtre de réaction que les jets (V3.2-221), une seule forme pour toutes les réactions à un
 * événement (V4-65 : l'attaque d'opportunité est `leaves_reach` + `weapon_attack`).
 *
 * - `spell_cast` : une créature lance un sort (Contresort) ;
 * - `leaves_reach`, `enters_reach` : une créature quitte l'allonge ou y entre ;
 * - `attacked` : une créature est la cible d'une attaque (un allié, pour s'interposer) ;
 * - `damaged` : on subit des dégâts d'une créature (Représailles) ;
 * - `drops_to_zero` : on tombe à 0 PV sans être tué sur le coup (Acharnement, Robustesse de mort-vivant) ;
 * - `initiative` : on joue l'Initiative (Rage persistante, Inspiration supérieure).
 *
 * `subject` : qui fait l'événement, vu de celui qui réagit (`self` pour les trois derniers).
 * `range` : la distance entre celui qui réagit et la créature qui fait l'événement.
 * `automatic` : sans fenêtre, d'office (une ressource qui revient, rester à 1 PV).
 * `targets_self` (V4-197, Voleur de sorts) : seulement un sort qui vise celui qui réagit ou l'inclut dans sa zone.
 */
/** V4-197 (Déplacement exaltant) : `turn_ended`, une autre créature finit son tour (à `range` de celui qui réagit). */
/** V4-197 (Branches de l'arbre) : `turn_started`, une autre créature commence son tour (à `range` de celui qui réagit). */
/** V4-197 (Vengeance aveuglante) : `death_save`, on est sur le point de faire un jet contre la mort (en solo, joué avant le jet). */
export const REACTION_EVENTS = ["spell_cast", "leaves_reach", "enters_reach", "attacked", "damaged", "drops_to_zero", "initiative", "turn_ended", "turn_started", "death_save"] as const;
export type ReactionEvent = (typeof REACTION_EVENTS)[number];
export const EVENT_SUBJECTS = ["self", "ally", "enemy", "any"] as const;
export type EventSubject = (typeof EVENT_SUBJECTS)[number];
/** Les événements que l'on subit soi-même : leur sujet est toujours `self`. */
const EVENEMENTS_SUR_SOI: readonly ReactionEvent[] = ["damaged", "drops_to_zero", "initiative", "death_save"];

export const zEventTrigger = z
  .object({
    on: z.literal("event"),
    event: z.enum(REACTION_EVENTS),
    subject: z.enum(EVENT_SUBJECTS),
    range: z.object({ value: z.number().positive(), unit: z.literal("m") }).optional(),
    automatic: z.boolean().optional(),
    targets_self: z.literal(true).optional(),
  })
  .superRefine((t, ctx) => {
    if (t.targets_self && t.event !== "spell_cast") ctx.addIssue({ code: "custom", message: "« targets_self » ne vaut que pour un sort lancé." });
    // V4-197 (Revitalisation) : la chute à 0 PV d'un allié à portée, que l'on rattrape.
    const chuteDUnAllie = t.event === "drops_to_zero" && t.subject === "ally";
    // V4-197 (Vengeance aveuglante) : le jet contre la mort d'un allié à portée, que l'on relève avant.
    const mourantAllie = t.event === "death_save" && t.subject === "ally";
    if (EVENEMENTS_SUR_SOI.includes(t.event) && t.subject !== "self" && !chuteDUnAllie && !mourantAllie) ctx.addIssue({ code: "custom", message: `L'événement « ${t.event} » se subit soi-même : son sujet est « self ».` });
    if (!EVENEMENTS_SUR_SOI.includes(t.event) && t.subject === "self" && t.event !== "attacked") ctx.addIssue({ code: "custom", message: `L'événement « ${t.event} » est fait par une autre créature.` });
    if (((t.event === "drops_to_zero" && !chuteDUnAllie) || t.event === "initiative" || (t.event === "death_save" && !mourantAllie)) && t.range) ctx.addIssue({ code: "custom", message: `L'événement « ${t.event} » n'a pas de portée.` });
  });
export type EventTrigger = z.infer<typeof zEventTrigger>;

/**
 * V4-109 — ce que la réaction fait à l'événement en cours, comme `roll_operations` sur un jet.
 * - `cancel` : l'action qui déclenche est annulée, après une sauvegarde de son auteur s'il y en a une
 *   (Contresort : Constitution contre le DD de sorts ; échec, le sort se dissipe, l'emplacement n'est pas dépensé) ;
 * - `stay_at_1` : celui qui tombe à 0 PV reste à 1 PV, après une sauvegarde s'il y en a une (Robustesse de
 *   mort-vivant : Constitution, DD 5 + `event.damage`), sauf certains types de dégâts ou un coup critique ;
 * - `weapon_attack` : une attaque avec l'arme en main contre la créature qui déclenche (Représailles).
 *
 * V4-197 (Voleur de sorts) — `cancel` peut aussi : se sauvegarder avec la caractéristique d'incantation du lanceur
 * (`ability: "spellcasting"`) ; n'annuler le sort que pour celui qui réagit (`scope: "self"`) ; et, sur l'échec,
 * voler le sort (`steal_spell`) : préparé `hours` heures par celui qui réagit (niveau 1 ou plus, d'un niveau qu'il
 * peut lancer), que le lanceur ne peut plus lancer pendant ce temps.
 */
export const zEventSave = z.object({ ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]), dc: zFormulaNode });
export type EventSave = z.infer<typeof zEventSave>;
const zCancelSave = z.object({ ability: z.enum(["str", "dex", "con", "int", "wis", "cha", "spellcasting"]), dc: zFormulaNode });
export const zEventOperation = z.discriminatedUnion("op", [
  z
    .object({
      op: z.literal("cancel"),
      save: zCancelSave.optional(),
      scope: z.literal("self").optional(),
      steal_spell: z.object({ hours: z.number().int().min(1).max(24) }).optional(),
    })
    .refine((o) => !o.steal_spell || (o.scope === "self" && o.save !== undefined), { message: "Voler le sort demande une annulation pour soi (« scope: self ») après une sauvegarde." }),
  z.object({
    op: z.literal("stay_at_1"),
    save: zEventSave.optional(),
    /** V4-197 (Sentinelle impérissable) : en plus du 1 PV, des PV regagnés (formule des nombres du porteur : 3 × niveau de Paladin). */
    heal: zFormulaNode.optional(),
    unless: z.object({ damage_types: z.array(z.string().min(1)).optional(), critical: z.literal(true).optional() }).optional(),
  }),
  z.object({ op: z.literal("weapon_attack"), reach: z.literal("melee") }),
  /**
   * V4-197 (Déplacement exaltant) : celui qui réagit se déplace de la moitié de sa Vitesse, puis un allié à
   * `allies_within_m` mètres peut, par sa propre réaction, se déplacer de la moitié de la sienne ; ni l'un ni
   * l'autre ne provoque d'attaque d'Opportunité.
   */
  z.object({ op: z.literal("half_move"), allies_within_m: z.number().positive().max(36) }).strict(),
  /**
   * V4-197 (Branches de l'arbre) : la créature qui commence son tour fait la sauvegarde `save` (DD dans les nombres de
   * celui qui réagit) ; sur un échec, elle est téléportée dans un espace inoccupé à `within_m` mètres de lui (sinon le
   * plus proche), et, avec `speed_zero`, sa Vitesse tombe à 0 jusqu'à la fin de ce tour.
   */
  z.object({ op: z.literal("pull_near"), save: zEventSave, within_m: z.number().positive().max(9), speed_zero: z.literal(true).optional() }).strict(),
]);
export type EventOperation = z.infer<typeof zEventOperation>;

/** Les événements sur lesquels une opération a un sens. */
const OPERATION_EVENTS: Record<EventOperation["op"], readonly ReactionEvent[]> = {
  cancel: ["spell_cast"],
  stay_at_1: ["drops_to_zero"],
  weapon_attack: ["spell_cast", "leaves_reach", "enters_reach", "attacked", "damaged"],
  half_move: ["turn_ended"],
  pull_near: ["turn_started"],
};

/** V4-109 : le refus d'une opération qui n'a pas de sens sur l'événement visé (rester à 1 PV quand un sort est lancé). */
export function eventOperationProblems(trigger: ActivationTrigger | undefined, ops: readonly EventOperation[]): string[] {
  if (ops.length === 0) return [];
  if (!trigger || trigger.on !== "event") return ["Une opération sur l'événement demande un déclencheur « en réaction à un événement »."];
  return ops.filter((o) => !OPERATION_EVENTS[o.op].includes(trigger.event)).map((o) => `L'opération « ${o.op} » n'a pas de sens sur l'événement « ${trigger.event} ».`);
}

export const zActivationTrigger = z.union([zRollTrigger, zSpellCastTrigger, zEventTrigger]);
export type ActivationTrigger = z.infer<typeof zActivationTrigger>;

/** Les opérations sur le jet en cours. Les dés sont lancés par le serveur (règle 8). */
export const zRollOperation = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add_die"), count: zFormulaNode, faces: zFormulaNode, sign: z.union([z.literal(1), z.literal(-1)]) }),
  /** `advantage` (V4-145, Contre-charme) : la relance a l'Avantage — deux d20, le meilleur gardé. */
  z.object({ op: z.literal("reroll"), bonus: zFormulaNode.optional(), advantage: z.literal(true).optional() }),
  z.object({ op: z.literal("set_natural"), value: z.number().int().min(1).max(20) }),
  /** V4-197 (Présage) : le d20 remplacé par un nombre lu (un dé noté au Repos long : `resource.<clé>.value`). */
  z.object({ op: z.literal("replace_natural"), value: zFormulaNode }),
  /** V4-197 (Éclat protecteur) : le Désavantage imposé au jet — un second d20, le plus bas gardé. */
  z.object({ op: z.literal("impose_disadvantage") }),
  /** V4-197 (Équilibre restauré) : ni Avantage ni Désavantage — un seul d20 compte (un d20 neuf, qui vaut un jet simple). */
  z.object({ op: z.literal("straight") }),
  /**
   * V4-197 (Marée du chaos : l'Avantage « avant de lancer le d20 ») : un second d20, le plus haut gardé — la même loi
   * qu'un jet à l'Avantage. Au Désavantage, les deux s'annulent (un d20 neuf) ; déjà à l'Avantage, rien ne change.
   */
  z.object({ op: z.literal("grant_advantage") }),
  /** V3.2-269 : le d20 compte au moins `value` ; un dé plus haut reste tel quel (Savoir-faire : 10). */
  z.object({ op: z.literal("floor_natural"), value: z.number().int().min(2).max(20) }),
  z.object({ op: z.literal("ac_bonus"), value: zFormulaNode }),
  z.object({ op: z.literal("damage_multiplier"), factor: z.number().positive() }),
  /**
   * Des dégâts en plus (Attaque sournoise), doublés au critique. V4-146 (Châtiment divin) : `extra_vs`, encore
   * autant contre une cible de ces types de créature (« 1d8 de plus contre un Fiélon ou un Mort-vivant »).
   */
  z.object({
    op: z.literal("add_damage"),
    formula: zFormulaNode,
    damage_type: z.string().min(1).optional(),
    extra_vs: z.object({ creature_types: z.array(z.string().min(1)).min(1), formula: zFormulaNode }).optional(),
    /** V4-197 : seulement au premier round d'un combat (le jet le dit, `PendingRoll.firstRound` ; ne le sachant pas, rien). */
    first_round: z.literal(true).optional(),
  }),
  /**
   * V4-197 : la cible fait une sauvegarde contre `dc` ; ratée, les dégâts du jet sont multipliés par `factor`
   * (Coup meurtrier : × 2). `first_round` : seulement au premier round d'un combat.
   */
  z.object({
    op: z.literal("target_save"),
    ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]),
    dc: zFormulaNode,
    factor: z.number().positive(),
    first_round: z.literal(true).optional(),
  }),
  /** V3.1-207 : l'assaillant fait une sauvegarde contre `dc` ; échec : l'attaque rate (Majesté souveraine). */
  z.object({ op: z.literal("attacker_save"), ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]), dc: zFormulaNode }),
  /** V3.1-182 (ADR 0078) : l'attaque vise désormais celui qui réagit (s'interposer). */
  z.object({ op: z.literal("redirect") }),
  /** Sauvagerie martiale : les dés de dégâts de l'arme sont relancés, le meilleur des deux jets est gardé. */
  z.object({ op: z.literal("reroll_weapon_dice") }),
  /** V4-70 (Botte tactique) : la botte de l'arme est remplacée par celle-ci pour cette attaque (arme maîtrisée seulement). */
  z.object({ op: z.literal("replace_mastery"), mastery: z.enum(["push", "sap", "slow"]) }),
  /** V4-133 (Faveur de prouesse martiale, Visée infaillible) : l'attaque ratée touche, sans devenir un critique. */
  z.object({ op: z.literal("force_hit") }),
  /** V4-197 (Calque illusoire) : l'attaque qui touche rate (un critique aussi). */
  z.object({ op: z.literal("force_miss") }),
  /** V4-172 (Déviation d'assaut) : les dégâts totaux de l'attaque diminuent de la formule, jamais sous 0. */
  z.object({ op: z.literal("reduce_damage"), formula: zFormulaNode }),
  /**
   * V4-197 (Égide projetée) : le réservoir de celui qui réagit (`reservoir.ts`, la clé de sa règle) prend ces dégâts à la
   * place de la cible, après les défenses de la cible ; le reste passe.
   */
  z.object({ op: z.literal("reservoir_takes"), key: z.string().regex(/^[a-z0-9-]{1,60}$/) }),
  /**
   * V4-197 (Défense glorieuse, Esprit de la vengeance) : dans la même réaction, une attaque avec l'arme en main de
   * celui qui réagit contre l'auteur du jet (`against: "roller"`), jouée après le jet ; `if_missed` : seulement si
   * l'attaque visée rate finalement ; `reach: "melee"` : une arme de corps à corps.
   */
  z.object({ op: z.literal("weapon_attack"), against: z.literal("roller"), if_missed: z.literal(true).optional(), reach: z.literal("melee").optional() }),
  /**
   * V4-197 (Frappes élémentaires) : la somme du coup passe dans ce type (« au lieu de ses dégâts normaux »), gardée à
   * part comme les dégâts typés ; des dégâts sans type ajoutés ensuite la suivent. Les ajouts déjà typés ne changent pas.
   */
  z.object({ op: z.literal("convert_damage"), damage_type: z.string().min(1).max(40) }),
]);
export type RollOperation = z.infer<typeof zRollOperation>;

/** Les jets sur lesquels une opération a un sens. */
const OPERATION_ROLLS: Record<RollOperation["op"], readonly (typeof REACTION_ROLLS)[number][]> = {
  add_die: REACTION_ROLLS,
  reroll: ["attack", "save", "check", "d20"],
  set_natural: ["attack", "save", "check", "d20"],
  replace_natural: ["attack", "save", "check", "d20"],
  impose_disadvantage: ["attack", "save", "check", "d20"],
  straight: ["attack", "save", "check", "d20"],
  grant_advantage: ["attack", "save", "check", "d20"],
  floor_natural: ["attack", "save", "check", "d20"],
  ac_bonus: ["attack"],
  damage_multiplier: ["damage"],
  add_damage: ["damage"],
  target_save: ["damage"],
  attacker_save: ["attack"],
  redirect: ["attack"],
  reroll_weapon_dice: ["damage"],
  replace_mastery: ["attack"],
  force_hit: ["attack"],
  force_miss: ["attack"],
  reduce_damage: ["damage"],
  reservoir_takes: ["damage"],
  weapon_attack: ["attack"],
  convert_damage: ["damage"],
};

/** V3.1-159 : le refus d'une opération qui n'a pas de sens sur le jet visé (`ac_bonus` sur une sauvegarde). */
export function rollOperationProblems(trigger: ActivationTrigger | undefined, ops: readonly RollOperation[]): string[] {
  if (ops.length === 0) return [];
  if (!trigger || trigger.on !== "roll") return ["Une opération sur le jet demande un déclencheur « en réaction à un jet »."];
  return ops.filter((o) => !OPERATION_ROLLS[o.op].includes(trigger.roll)).map((o) => `L'opération « ${o.op} » n'a pas de sens sur un jet « ${trigger.roll} ».`);
}

export const zActivationLimit = z.object({
  per: z.enum(["turn", "round"]),
  /**
   * V4-137 : des activations de la même règle qui partagent leur limite (Buveuse de vie, un type de dégâts chacune).
   * V4-197 (Implacable) : `@nom`, une limite partagée par des activations de plusieurs règles.
   */
  group: z.string().min(1).optional(),
  /** V4-197 (Frappes effroyables) : « une seule fois par tour pour une même cible » : la limite se compte par cible du jet. */
  per_target: z.literal(true).optional(),
});

const zActivationVariant = zEffectVariant.extend({
  /** Absent : le coût de l'activation. */
  cost: zActivationCost.optional(),
  /** V3.1-159 : absent, celles de l'activation. */
  roll_operations: z.array(zRollOperation).optional(),
  /** V4-173 : la variante jouée d'office en réaction à des dégâts de ce type (Défense du chasseur supérieure). */
  damage_type: z.string().min(1).max(40).optional(),
});

export const zRemovableConditions = z.object({
  keys: z.array(z.string().min(1)).min(1).max(12),
  resource: z.string().min(1),
  cost_each: z.number().int().min(1).max(20),
  label: zLocalized.optional(),
});
export type RemovableConditions = z.infer<typeof zRemovableConditions>;

export const zActivation = z.object({
  id: z.string().min(1),
  label: zLocalized,
  requires: zCondition.optional(),
  cost: zActivationCost,
  targets: zEffectTargets,
  effects: zEffectList,
  variants: z.array(zActivationVariant).nullable(),
  /** V3.1-159 (ADR 0075) : absent, l'activation se joue au clic ; `roll`, en réaction à un jet ; `spell_cast` (V3.1-205), proposée après un sort. */
  trigger: zActivationTrigger.optional(),
  /** V3.1-159 : ce que la réaction fait au jet en cours. */
  roll_operations: z.array(zRollOperation).optional(),
  /**
   * V4-137 (Frappe occulte : À terre) : une réaction jouée enchaîne cette autre
   * activation de la même règle, sur la cible du jet, sans coût de plus. Son filtre
   * de cible (« TG ou moins ») peut la refuser : la réaction reste jouée.
   */
  follow_up: z.string().min(1).optional(),
  /**
   * V4-197 (Balayage, esquisse A) : la suite vise une AUTRE créature, à `within_m` de la cible du jet et à
   * l'allonge de l'attaquant, que le total de l'attaque aurait touchée (`autresCiblesDuCoup`). À la table, elle
   * se choisit dans la fenêtre ; en solo, la plus blessée d'office. Sans créature possible, la réaction n'est pas offerte.
   * `allies` (Manœuvre tactique) : un allié de l'auteur (`alliesDuCoup`), la cible du jet passée en seconde cible.
   * `around_m` (Terreur collective) : la cible du jet ET chaque autre créature à cette distance d'elle (`autourDeLaCible`),
   * sans choix ; sur une attaque ou ses dégâts. `seen_within_m` (Fascination détournée) : une autre créature à cette
   * distance de qui réagit (`autresEnVueDeQuiReagit`), choisie dans la fenêtre ; sur une sauvegarde. `attack_within_m`
   * (Frappe soudaine) : une nouvelle attaque, avec l'arme tenue, contre une autre créature à cette distance de la cible
   * (`autresPresDeLaCible`), choisie dans la fenêtre ; sans suite (l'attaque est la suite), sur une attaque ou ses dégâts.
   */
  /**
   * V4-197 (Charmantes défenses) : la suite vise l'auteur du jet (l'assaillant), jouée APRÈS le jet modifié par les
   * réactions ; elle lit `roll.total` (les dégâts tels qu'ils restent). Sur des dégâts subis d'une créature seulement.
   */
  follow_up_roller: z.literal(true).optional(),
  follow_up_other: z.union([z.object({ within_m: z.number().positive().max(9) }), z.object({ allies: z.literal(true) }), z.object({ around_m: z.number().positive().max(9) }), z.object({ seen_within_m: z.number().positive().max(36) }), z.object({ attack_within_m: z.number().positive().max(9) })]).optional(),
  /**
   * V4-197 (Instruction, Manœuvre tactique ; esquisse A) : l'activation vise deux créatures, un allié et un ennemi
   * (`allieEtEnnemi`), et donne à l'allié sa propre offre de réaction : attaquer l'ennemi (le dé `damage_die` en plus
   * aux dégâts), ou se déplacer de la moitié de sa Vitesse sans attaque d'Opportunité de lui. En solo, un compagnon répond d'office.
   */
  ally_offer: z.discriminatedUnion("kind", [z.object({ kind: z.literal("attack"), damage_die: zFormulaNode }), z.object({ kind: z.literal("half_move") })]).optional(),
  /**
   * V4-197 (Inspiration martiale) : ne se joue que par le jeton d'une autre règle qui l'accorde (`token.grants_also`) ;
   * le possesseur de la règle ne la joue pas lui-même (le barde vaillant ne s'inspire pas).
   */
  token_only: z.literal(true).optional(),
  /**
   * V4-247 (Chaudron bouillonnant de Tasha : « les potions non bues disparaissent si vous relancez le sort ») : jouée,
   * l'activation reprend des sacs des personnages de la partie les objets que sa règle avait fait apparaître (`give_item`).
   */
  clears_conjured: z.literal(true).optional(),
  /**
   * V4-197 (Bastion de loi : « dépenser un ou plusieurs de ces dés ») : jouée par un jeton, elle en dépense tant d'usages
   * d'un coup, et n'est offerte que s'il en reste assez ; absent : un usage.
   */
  token_uses: z.number().int().min(2).max(10).optional(),
  /**
   * V4-197 (Constellations scintillantes : « changer la constellation ») : l'effet posé qui en remplace un autre
   * (`replaces`) garde le temps qui restait à celui-ci, au lieu de repartir de sa durée entière.
   */
  keeps_replaced_duration: z.literal(true).optional(),
  /**
   * V4-197 (Foulée des fées : « chaque fois que vous lancez ce sort, l'un des effets suivants ») : jouée juste après une
   * téléportation de qui agit par l'une de ces règles (`misty-step`, ou l'aptitude qui la lance) ; sur un plan, elle
   * demande la place de départ notée à la téléportation et la consomme (une seule option par téléportation).
   */
  after_teleport: z.object({ rules: z.array(z.string().min(1)).min(1).max(10) }).strict().optional(),
  /** V4-197 (Carte stellaire : « un rite de 1 heure ») : refusée en plein combat. */
  out_of_combat: z.literal(true).optional(),
  /**
   * V4-197 (Pirouettes coordonnées) : jouée au jet d'Initiative, elle tire `formula` (le dé d'Inspiration bardique) et
   * l'ajoute à l'Initiative du personnage et de ses alliés à `allies_within_m` mètres au plus (sans plan : tous).
   */
  // V4-197 (Embuscade) : sans `allies_within_m`, le dé ne va qu'au personnage.
  initiative_bonus: z.object({ formula: zFormulaNode, allies_within_m: z.number().positive().max(36).optional() }).strict().optional(),
  /**
   * V4-197 (Châtiment d'exaltation) : « immédiatement après avoir lancé Châtiment divin » — permise seulement si le
   * personnage a joué l'une de ces règles (leurs clés) pendant son tour ; hors combat, il n'y a pas de tour : permise.
   * Foulée destructrice : `<règle>#<activation>`, une seule activation de la règle (Porté par le vent du Credo).
   */
  after_rule: z.array(z.string().min(1)).min(1).max(4).optional(),
  /**
   * V4-197 (Main guérisseuse) : jouée à la place d'une frappe du Déluge de coups (une frappe de moins ce tour) ; le Déluge
   * pas encore ouvert ce tour, l'activation l'ouvre d'abord (action Bonus et point de Credo). Hors combat : refusée.
   */
  uses_flurry_strike: z.literal(true).optional(),
  /** V4-197 (Prêtre de guerre) : payée, l'activation offre une attaque d'arme ou à mains nues ce tour, sans coût (`attaqueOfferte.ts`). */
  offers_attack: z.literal(true).optional(),
  /**
   * V4-197 (Radiance de l'aube) : jouée en combat, l'activation dissipe les zones de Ténèbres (ou de lumière) magiques
   * qui chevauchent le disque de `radius_m` autour de qui agit, quel que soit le niveau de leur sort.
   */
  dispels_zones: z.object({ what: z.enum(["magical_darkness", "magical_light"]), radius_m: z.number().positive().max(36) }).strict().optional(),
  /**
   * V4-197 (Arme occulte) : l'activation lie une arme choisie du sac au personnage (`bonded_to` sur sa ligne), `max`
   * liens au plus ; au-delà, il renonce à l'un d'eux. Refusée en combat (un rituel d'une heure).
   */
  bond_weapon: z.object({ max: z.number().int().min(1).max(4) }).strict().optional(),
  /** V4-197 (Arme occulte) : l'activation remet en main une arme liée choisie, depuis son sac ou celui d'une autre créature. */
  summon_bonded: z.literal(true).optional(),
  /** V4-109 (ADR 0153) : ce que la réaction fait à l'événement en cours. */
  event_operations: z.array(zEventOperation).optional(),
  /** V3.1-159 : une fois par tour ou par round (compté en combat seulement). */
  limit: zActivationLimit.optional(),
  /** Sens tactique : réaction à un jet raté ; si le jet rate malgré tout, son coût en ressources n'est pas dépensé. */
  refund_if_failed: z.boolean().optional(),
  /** V3.1-164 : les options que cette aptitude offre au lancer d'un sort (Métamagie). */
  cast_options: z.array(zCastOption).optional(),
  /** V3.1-182 (ADR 0078) : une quantité choisie à l'activation (Imposition des mains) — `amount` dans les formules, de 1 à `max`. */
  amount: z.object({ max: zFormulaNode, label: zLocalized.optional() }).optional(),
  /**
   * V4-146 : des états que le même geste peut aussi retirer à la cible, chacun au prix de `cost_each` de la ressource
   * (Toucher réparateur : l'Imposition des mains retire Aveuglé, Charmé… pour 5 points chacun, qui ne soignent pas).
   * Posé par une retouche de la règle qui l'accorde (`activation.<id>.removable_conditions`).
   */
  removable_conditions: zRemovableConditions.optional(),
  /** V3.1-171 (ADR 0077) : une réaction qui exige une arme (Attaque sournoise : Finesse ou À distance), lue sur l'arme du jet. */
  when: zEquipmentCondition.optional(),
  /** V3.1-132 : le passage dont vient chaque brique, par chemin (`brickPaths`) : `cost`, `targets`, `effects.0.on_fail.0`… */
  passages: z.record(z.string(), zPassage).optional(),
});
export type Activation = z.infer<typeof zActivation>;

/**
 * V3.1-132 — les chemins des briques d'une activation, dans l'ordre de
 * l'éditeur : coût, cibles, effets (branches de sauvegarde comprises), puis
 * effets des variantes. Une citation (`passages`) s'attache à l'un d'eux.
 */
export function brickPaths(a: Pick<Activation, "effects" | "variants">): string[] {
  return [
    "cost",
    "targets",
    ...effectBrickPaths("effects", a.effects),
    ...(a.variants ?? []).flatMap((v, k) => effectBrickPaths(`variants.${k}.effects`, v.effects)),
  ];
}

export const zActivationBlockData = z
  .object({
    activations: z.array(zActivation),
    durable_effects: z.array(zDurableEffect).default([]),
  })
  .superRefine((d, ctx) => {
    const effets = new Set(d.durable_effects.map((e) => e.id));
    const activations = new Set(d.activations.map((a) => a.id));
    for (const a of d.activations) {
      if (a.refund_if_failed && (a.trigger?.on !== "roll" || a.trigger.when !== "failed")) {
        ctx.addIssue({ code: "custom", message: `« ${a.id} » : « coût rendu si le jet rate encore » ne va qu'avec une réaction à un jet raté.` });
      }
      // Balayage lit le total de l'attaque ; l'ordre à un allié (Manœuvre tactique) suit aussi les dégâts d'une touche.
      const surLeJet = a.trigger?.on === "roll" && (a.trigger.roll === "attack" || (a.trigger.roll === "damage" && a.follow_up_other !== undefined && ("allies" in a.follow_up_other || "around_m" in a.follow_up_other)) || (a.trigger.roll === "save" && a.follow_up_other !== undefined && "seen_within_m" in a.follow_up_other));
      const attaqueEnSuite = a.follow_up_other !== undefined && "attack_within_m" in a.follow_up_other;
      const surLeCoup = a.trigger?.on === "roll" && (a.trigger.roll === "attack" || a.trigger.roll === "damage");
      if (attaqueEnSuite ? !surLeCoup : a.follow_up_other && (!a.follow_up || !surLeJet)) {
        ctx.addIssue({ code: "custom", message: `« ${a.id} » : une suite sur une autre créature demande une suite et une réaction à un jet d'attaque (ou à ses dégâts, pour un allié).` });
      }
      for (const ops of [a.roll_operations ?? [], ...(a.variants ?? []).map((v) => v.roll_operations ?? [])]) {
        for (const message of rollOperationProblems(a.trigger, ops)) ctx.addIssue({ code: "custom", message: `« ${a.id} » : ${message}` });
      }
      for (const message of eventOperationProblems(a.trigger, a.event_operations ?? [])) ctx.addIssue({ code: "custom", message: `« ${a.id} » : ${message}` });
      const listes = [a.effects, ...(a.variants ?? []).map((v) => v.effects)];
      for (const id of listes.flatMap(appliedEffectIds)) {
        if (!effets.has(id)) ctx.addIssue({ code: "custom", message: `L'activation « ${a.id} » pose l'effet « ${id} », que le bloc ne décrit pas.` });
      }
      const chemins = new Set(brickPaths(a));
      for (const cle of Object.keys(a.passages ?? {})) {
        if (!chemins.has(cle)) ctx.addIssue({ code: "custom", message: `Le passage « ${cle} » de « ${a.id} » ne désigne aucune brique.` });
      }
    }
    for (const e of d.durable_effects) {
      if (e.token && !activations.has(e.token.grants)) {
        ctx.addIssue({ code: "custom", message: `Le jeton de « ${e.id} » accorde « ${e.token.grants} », absente du bloc.` });
      }
    }
  });
export type ActivationBlockData = z.infer<typeof zActivationBlockData>;

// --- coverage --------------------------------------------------------------

/**
 * V3.1-212 (ADR 0100) — la brique qui manque à une lacune : un vocabulaire fermé, qui grandit par ticket.
 * Une lacune sans brique compte dans `other`.
 */
export const COVERAGE_BRICKS = [
  "timing",
  "duration",
  "choice",
  "spell_slots",
  "turn_restriction",
  "target_filter",
  "scaling",
  "area_damage",
  "equipment_condition",
  "ending_event",
  "monster_action",
  "monster_trait",
  "other",
] as const;
export type CoverageBrick = (typeof COVERAGE_BRICKS)[number];

export const zCoverageBlockData = z.object({
  gaps: z.array(z.object({ text: z.string().min(1), missing: z.string().min(1), brick: z.enum(COVERAGE_BRICKS).optional() })),
});
export type CoverageBlockData = z.infer<typeof zCoverageBlockData>;
