import { z } from "zod";
import { zAura, zFormulaNode, zLocalized, zModifier } from "./primitives";
import { EFFECT_TAGS } from "../../rules/dissiper";
import { zConductBrick } from "../../rules/conduite";
import { effectBranches, TRIGGER_EVENTS, zEffect, type EffectNode } from "../../rules/triggers";
import { TAILLES } from "../../rules/tailles";
import { SKILLS, type Skill } from "../../rules/abilities";

/**
 * V4-61 (ADR 0152) — LE vocabulaire commun de « ce que la règle fait en jeu ».
 *
 * Toute famille de fiches (aptitude, sort, objet, créature, état) dit ce
 * qu'elle fait avec ces formes, et seulement elles : qui est visé
 * (`zEffectTargets`), la liste d'effets (`zEffectList`, le `zEffect` des
 * déclencheurs), ce qui dure (`zDurableEffect`) et les variantes. Ensemble,
 * elles forment la charge d'effets (`zEffectPayload`), qu'exécute une seule
 * fonction du noyau : `runEffectList` (`rules/effectList.ts`).
 *
 * Le bloc `activation` (playable.ts) s'en sert depuis l'ADR 0060 ; le bloc
 * `effects` des sorts en prendra la forme en version 2 (V4-55). Un type
 * d'effet nouveau s'ajoute au `zEffect`, jamais ici à côté : le catalogue
 * `docs/briques-de-regles.md` décide d'abord des briques.
 */

/** V3.1-132 : une citation du texte de la règle, attachée à une brique. Facultative. */
export const zPassage = z.string().trim().min(1).max(2000);

/**
 * V3.1-132 — les chemins des briques d'une liste d'effets, dans l'ordre de
 * l'éditeur, branches comprises (sauvegarde : `on_fail`/`on_pass` ; V4-63,
 * attaque : `on_hit`/`on_miss`). Une citation (`passages`) s'attache à l'un d'eux.
 */
export function effectBrickPaths(prefix: string, effects: readonly EffectNode[]): string[] {
  return effects.flatMap((e, i) => {
    const p = `${prefix}.${i}`;
    if (e.action === "saving_throw") return [p, ...effectBrickPaths(`${p}.on_fail`, e.on_fail ?? []), ...effectBrickPaths(`${p}.on_pass`, e.on_pass ?? [])];
    if (e.action === "attack") return [p, ...effectBrickPaths(`${p}.on_hit`, e.on_hit ?? []), ...effectBrickPaths(`${p}.on_miss`, e.on_miss ?? [])];
    return [p];
  });
}

// --- qui est visé ------------------------------------------------------------

export const EFFECT_TARGET_KINDS = ["self", "creature", "ally", "enemy", "point", "area"] as const;
/** V4-55 : `cylinder` (rayon `size`, hauteur `height`) et `emanation` (autour de la source, qui la suit) rejoignent les quatre formes des aptitudes. */
export const AREA_SHAPES = ["cone", "line", "sphere", "cube", "cylinder", "emanation"] as const;

/** V5-41 : au-delà de quelques centaines de mètres, un sort composé devient une catastrophe (`catastrophe.ts`). */
export const TAILLE_DE_ZONE_MAX = 3000;

/**
 * La zone géométrique d'une fiche, en mètres (ADR 0152 §4 et §6) : posée sur
 * le plan quand l'espace en a un (ADR 0077), traduite en zones abstraites
 * sinon. C'est la primitive `Area` de `specs/regles-blocs.md` §3.
 */
export const zEffectArea = z.object({
  shape: z.enum(AREA_SHAPES),
  size: z.number().positive().max(TAILLE_DE_ZONE_MAX),
  width: z.number().positive().max(60).optional(),
  /** V4-55 : la hauteur d'un cylindre, en mètres, quand la fiche la donne. */
  height: z.number().positive().max(300).optional(),
  origin: z.enum(["self", "point"]),
  /**
   * V4-167 (Aval de la terre) : « chaque créature que vous choisissez dans la
   * zone » : qui agit garde les créatures qu'il veut parmi celles du dedans,
   * joueuse comme MJ. Absent : toute créature dans la zone est visée.
   */
  chosen: z.literal(true).optional(),
  /**
   * V4-197 (Foulée des fées) : « l'espace que vous venez de quitter » : avec `origin: "self"`, la zone part de la place
   * de départ de la dernière téléportation de qui agit (`departDeTeleportation.ts`), pas de sa place actuelle.
   */
  from_departure: z.literal(true).optional(),
});
export type EffectArea = z.infer<typeof zEffectArea>;

/** La portée, en mètres : la primitive `Range` (ADR 0152 §4). Se mesure aux distances réelles de l'ADR 0059, et d'ici là à leur lecture en zones. */
/**
 * `from: "spell_object"` (V4-107) : la portée se mesure depuis l'objet que le
 * sort a posé sur le plan (« une créature à 1,50 m de l'arme »), pas depuis
 * celui qui agit.
 */
export const zEffectRange = z.object({ value: z.number().positive(), unit: z.literal("m"), from: z.literal("spell_object").optional() });

/** Les tailles de créature, de la plus petite à la plus grande (`TAILLES`, lutte.ts). */
export const CREATURE_SIZES = ["tiny", "small", "medium", "large", "huge", "gargantuan"] as const;

/**
 * V4-107 (brique B3) — le filtre de cible, fermé, le même pour une activation,
 * un sort ou une créature : type de créature visé ou exclu (en minuscules :
 * `humanoid`, `undead`), taille maximale (« de taille G ou moins »), « blessée »
 * (PV sous le maximum), « qui a une tête », un état porté (l'un d'eux). Lu par
 * une seule fonction, `filtreDeCible` (targetRestriction.ts). Un fait inconnu
 * de la cible ne la refuse jamais : la table tranche.
 */
export const zTargetFilter = z
  .object({
    creature_types: z.array(z.string().min(1)).min(1).optional(),
    exclude_creature_types: z.array(z.string().min(1)).min(1).optional(),
    max_size: z.enum(CREATURE_SIZES).optional(),
    wounded: z.literal(true).optional(),
    /** V4-171 (Survivance) : « En péril », à la moitié de ses PV ou moins. */
    bloodied: z.literal(true).optional(),
    /** V4-247 (Châtiment du ban) : la cible n'a pas plus de ces PV (lus sur son profil ; inconnus, elle est prise). */
    hp_at_most: z.number().int().min(0).max(1000).optional(),
    has_head: z.literal(true).optional(),
    conditions: z.array(z.string().min(1)).min(1).optional(),
    /** V4-195 (Motif hypnotique, « si elle voit le motif ») : qui porte l'un de ces états n'est pas pris (`blinded`). */
    exclude_conditions: z.array(z.string().min(1)).min(1).optional(),
  });
export type TargetFilter = z.infer<typeof zTargetFilter>;

export const zEffectTargets = z
  .object({
    kind: z.enum(EFFECT_TARGET_KINDS),
    /** Nombre maximal de cibles (formule). Absent : une seule. Ignoré pour `self`. */
    count: zFormulaNode.optional(),
    range: zEffectRange.optional(),
    must_see: z.boolean().optional(),
    /** V4-195 (Souffle du dragon) : une créature (« vous touchez une créature consentante »), soi-même quand personne n'est visé, en combat aussi. */
    self_if_none: z.literal(true).optional(),
    /**
     * V4-197 (Bouffée de Sorcellerie sauvage : « une créature au hasard à 18 m ») : en combat, le moteur tire la cible
     * parmi les créatures debout à portée, le lanceur compris (`cibleAuHasard`) ; celles que nomme la demande sont ignorées.
     */
    random: z.literal(true).optional(),
    /** V3.1-168 (ADR 0077) : avec `kind: "area"`, la zone que pose le joueur sur le plan ; le moteur calcule qui est dedans. */
    area: zEffectArea.optional(),
    /**
     * V4-55, V4-107 (brique B3) — qui peut être visé : `zTargetFilter`. Une cible
     * immunisée à un état que la liste impose est refusée sans champ de plus :
     * l'état se lit dans les effets (`imposedConditions`).
     */
    filter: zTargetFilter.optional(),
  })
  .refine((t) => (t.kind === "area") === (t.area !== undefined), { message: "Une cible « zone » décrit sa zone, et seulement elle." });
export type EffectTargets = z.infer<typeof zEffectTargets>;

// --- ce que ça fait ----------------------------------------------------------

export const zEffectList = z.array(zEffect);

// --- ce qui dure -------------------------------------------------------------

/**
 * ADR 0060 §3, la primitive `Duration` (ADR 0152 §4). `until_turn_end` :
 * `whose` (porteur ou source), `which` (le tour en cours ou le prochain).
 */
export const zEffectDuration = z.union([
  z.object({
    unit: z.enum(["round", "minute", "hour", "day"]),
    amount: z.number().positive(),
    /**
     * V4-107 — la durée selon l'emplacement du sort (Marque du chasseur : 8 h
     * au 3e ou 4e niveau, 24 h à partir du 5e) : le palier le plus haut atteint
     * par `slot.level` remplace `amount`, dans la même unité.
     */
    amount_by_slot: z.array(z.object({ from_level: z.number().int().min(1).max(9), amount: z.number().positive() })).min(1).max(9).optional(),
    /**
     * V4-167 — la durée en formule, avec les nombres de la source (Forme sauvage : la moitié du niveau
     * de Druide, en heures) ; `amount` reste la valeur lue sans source (fiche, relevé).
     */
    amount_formula: zFormulaNode.optional(),
    /** V4-195 (Malédiction) — lancé à ce niveau d'emplacement ou plus haut, l'effet dure jusqu'à dissipation. */
    permanent_from_slot: z.number().int().min(1).max(9).optional(),
  }),
  /** V4-173 : `whose: "current"`, la créature dont c'est le tour quand l'effet se pose (Défense du chasseur supérieure : « jusqu'à la fin du tour en cours »). */
  z.object({ unit: z.literal("until_turn_end"), whose: z.enum(["bearer", "source", "current"]), which: z.enum(["current", "next"]) }),
  /** V4-167 : `rest: "long"`, seulement un repos long (Compagnon sauvage) ; absent : tout repos. */
  z.object({ unit: z.literal("until_rest"), rest: z.literal("long").optional() }),
  z.object({ unit: z.literal("permanent") }),
]);
export type DurableEffectDuration = z.infer<typeof zEffectDuration>;

/** Une fin sur événement : un événement du vocabulaire fermé, pour le porteur ou la source ; `dismissed` : au choix. */
export const zEndsOn = z.union([
  z.object({
    event: z.enum(TRIGGER_EVENTS),
    subject: z.enum(["bearer", "source"]),
    /** V4-114 : seulement si l'auteur de l'événement est la source ou un de ses alliés (Suggestion : « toi ou tes alliés »). */
    by: z.literal("source_side").optional(),
    /** V4-197 (Foulée d'ombre) : seulement une attaque au corps à corps (`attack_hit`, `attack_miss`). */
    melee: z.literal(true).optional(),
    /**
     * V4-247 (Duel forcé) : l'autre créature de l'événement (la cible d'un geste, l'auteur d'un coup) doit être une autre
     * que le porteur (`not_bearer` : la source attaque ou vise d'un sort un autre ennemi) ou que la source (`not_source` :
     * un allié de la source blesse le porteur). L'autre inconnue, la fin ne tombe pas.
     */
    other: z.enum(["not_bearer", "not_source"]).optional(),
  }),
  z.object({ event: z.literal("dismissed") }),
  /** V4-195 — une créature à son contact y consacre une action (Motif hypnotique : « tirer de son hébétude ») : le geste « je secoue ». */
  z.object({ event: z.literal("shaken") }),
  /** V4-197 (Rempart de force) : l'effet tombe quand celui qui l'a posé devient Neutralisé (ou pire). */
  z.object({ event: z.literal("source_incapacitated") }),
  /** V4-197 (Linceul d'ombre) : l'effet tombe quand son porteur finit son tour dans la Lumière vive (lue à sa place, les zones comprises). */
  z.object({ event: z.literal("turn_end_in_bright_light") }),
]);
export type DurableEffectEnd = z.infer<typeof zEndsOn>;

// --- les briques des états (V4-105 : D8, D9, D10) -----------------------------

/**
 * D8 — ce que le porteur ne peut plus faire, en liste FERMÉE. Lue par le
 * compte du tour (`etats.ts` : `interditParEtats`), par la concentration et
 * par le tour des PNJ. « Une seule chose par tour » (Lenteur) : l'action ou
 * l'action Bonus, pas les deux.
 */
export const ACTION_RESTRICTIONS = [
  "no_action",
  "no_bonus_action",
  "no_reaction",
  "no_movement",
  "no_speech",
  "no_spellcasting",
  "no_concentration",
  "one_thing_per_turn",
  /** V4-181 : ni attaque, d'aucune sorte (Forme gazeuse) ; les autres gestes de l'action restent permis. */
  "no_attack",
  /**
   * V4-118 (H12) : l'objet que l'effet nomme (la ligne du sac d'une malédiction, ou l'objet source `item:<id>`) ne
   * quitte pas le porteur : ni lâché, ni donné, ni vendu, ni ôté. Délivrance des malédictions (C20) lève l'effet.
   */
  "keep_item",
  /** V4-195 : ne peut se relever d'elle-même (Fou rire) ; lu par le geste « se relever ». */
  "no_stand_up",
] as const;
export type ActionRestriction = (typeof ACTION_RESTRICTIONS)[number];

/** « Au contact » : l'assaillant à 1,5 m ou moins (5 pieds), la zone « engagé » sans plan. */
export const ATTACK_RANGES = ["any", "contact", "beyond_contact"] as const;

/** Une sauvegarde changée d'office : la forme de `forced_save_failures` (V3.1-207), ramenée ici. */
export const SAVE_OUTCOMES = ["fail", "disadvantage"] as const;
export type SaveOutcome = (typeof SAVE_OUTCOMES)[number];

/**
 * D9 — les jets que subit le porteur : les attaques CONTRE lui (avantage ou
 * désavantage, selon la distance pour À terre), le critique d'office au
 * contact (Paralysé, Inconscient) ou jamais (Armure en adamantium), et ses
 * sauvegardes ratées d'office (Paralysé : Force et Dextérité).
 */
export const zRollsBrick = z
  .object({
    attacks_against: z
      .array(
        z.object({
          roll: z.enum(["advantage", "disadvantage"]),
          range: z.enum(ATTACK_RANGES),
          /** V4-192 : seulement les attaques de ces types de créature, clés du SRD (Protection contre le mal et le bien). */
          from_creature_types: z.array(z.string().min(1)).min(1).optional(),
          /** V4-195 (Flou) : sans effet contre un assaillant doté de l'un de ces sens. */
          unless_attacker_senses: z.array(z.enum(["blindsight", "truesight", "tremorsense", "darkvision"])).min(1).optional(),
        }),
      )
      .optional(),
    critical_against: z.enum(["auto_on_contact", "never"]).optional(),
    saves: z.array(z.object({ abilities: z.array(z.enum(["str", "dex", "con", "int", "wis", "cha"])).min(1), outcome: z.enum(SAVE_OUTCOMES) })).optional(),
    /** V4-247 (Voile défensif) : un dé que chaque attaque contre le porteur retire de son jet (« retire 1d4 »), lancé par le serveur. */
    dice_against: z.object({ count: z.number().int().min(1).max(4), faces: z.number().int().min(2).max(12) }).strict().optional(),
  })
  .refine((r) => (r.attacks_against?.length ?? 0) > 0 || r.critical_against !== undefined || (r.saves?.length ?? 0) > 0 || r.dice_against !== undefined, { message: "Des jets subis sans aucun jet." });
export type RollsBrick = z.infer<typeof zRollsBrick>;

/**
 * D10 — le lien à la créature qui a posé l'effet (sa source) : ne peut s'en
 * approcher (Effrayé), ne peut lui nuire (Charmé), désavantage tant qu'elle
 * est en vue (Effrayé), désavantage contre toute autre cible (Empoigné), et
 * la source a l'avantage aux tests sociaux contre le porteur (Charmé).
 */
export const zSourceLinkBrick = z
  .object({
    no_approach: z.boolean().optional(),
    no_harm: z.boolean().optional(),
    disadvantage_in_sight: z.array(z.enum(["attack", "check"])).optional(),
    others_attack_disadvantage: z.boolean().optional(),
    /** V4-195 (Malédiction) : désavantage aux attaques contre la source seule. */
    source_attack_disadvantage: z.boolean().optional(),
    source_social_advantage: z.boolean().optional(),
    /** V4-195 (Épine mentale) : le porteur ne peut se cacher de sa source, et son Invisibilité ne lui sert à rien contre elle. */
    revealed_to_source: z.boolean().optional(),
  })
  .refine((l) => l.no_approach || l.no_harm || (l.disadvantage_in_sight?.length ?? 0) > 0 || l.others_attack_disadvantage || l.source_attack_disadvantage || l.source_social_advantage || l.revealed_to_source, {
    message: "Un lien à la source sans aucun effet.",
  });
export type SourceLinkBrick = z.infer<typeof zSourceLinkBrick>;

// --- les zones qui durent et l'effet de chaque tour (V4-108 : D5, D6, D11) ---

/**
 * Quand une zone agit sur une créature : à son entrée (une fois par tour), au début ou à la fin de son tour dedans ;
 * V4-179 : `appear`, quand un mur apparaît (sa première pose sur le plan) sur la créature (Mur de feu) ;
 * V4-258 : `touched`, qui touche le porteur d'une attaque au corps à corps, ou commence son tour lié à lui par une
 * empoignade (où qu'il soit : la surface ne compte pas) ; `vanish`, quand le porteur tombe à 0 PV ou que ce qui l'a
 * convoqué prend fin, une seule fois, sur qui est dans la surface.
 */
export const ZONE_MOMENTS = ["enter", "turn_start", "turn_end", "appear", "touched", "vanish"] as const;

/**
 * D5 — ce que la zone fait à une créature : une sauvegarde (DD figé à la pose,
 * avec les nombres de la source), des dégâts (dés lancés par le serveur à
 * chaque fois, `half_on_success` : la moitié sur une réussite), des états sur
 * un échec (ou sans sauvegarde).
 */
export const zZoneHit = z
  .object({
    when: z.array(z.enum(ZONE_MOMENTS)).min(1),
    save: z.object({ ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]), dc: zFormulaNode, half_on_success: z.boolean().optional() }).optional(),
    damage: z.object({ amount: zFormulaNode, damage_type: z.string().min(1).max(30) }).optional(),
    /** V4-247 (Tempête radieuse) : d'autres dégâts, d'un autre type, sous la même sauvegarde (moitié sur la même réussite). */
    also_damage: z.object({ amount: zFormulaNode, damage_type: z.string().min(1).max(30) }).optional(),
    conditions: z.array(z.string().min(1)).optional(),
    /** V4-195 (Tempête de neige) : raté (ou sans sauvegarde), la créature frappée perd sa Concentration. */
    breaks_concentration: z.boolean().optional(),
    /** Les états ne durent que tant que la créature est dans la zone (Toile d'araignée : « tant qu'elle est dans la toile ») : en sortir les retire. */
    while_inside: z.boolean().optional(),
    /**
     * Se libérer de ses états : une action, un test (Force (Athlétisme) contre
     * le DD du sort pour la Toile) ; réussi, les états tombent.
     */
    escape: z
      .object({
        ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]),
        skill: z.string().min(1).max(30).optional(),
        dc: zFormulaNode,
        /** V4-132 (Piège à mâchoires) : chaque test raté inflige ces dégâts à la créature retenue (dés du serveur). */
        fail_damage: z.object({ amount: zFormulaNode, damage_type: z.string().min(1).max(30) }).optional(),
      })
      .optional(),
    /**
     * V4-143 — où le coup frappe, pour un mur (`wall`) : dans le mur (défaut), ou
     * près de son côté actif (Mur de feu : « à 3 m ou moins de ce côté »).
     */
    /** V4-181 : `breach`, dans la brèche d'un pan brisé (la nappe d'air glacial du Mur de glace). */
    where: z.enum(["inside", "active_side", "breach", "near"]).optional(),
    /** V4-181 : pour `where: "near"`, la distance au mur (mètres, d'un côté comme de l'autre) où le coup frappe (Mur prismatique : 6 m). */
    reach: z.number().positive().max(60).optional(),
    /** V4-181 : la couche du mur à qui ce coup appartient ; elle tombée, il ne frappe plus. */
    layer: z.string().min(1).max(40).optional(),
    /** V4-181 : seule une créature qui voit (pas Aveuglée) est prise (« une autre créature qui voit le mur »). */
    needs_sight: z.boolean().optional(),
    /**
     * V4-193 (Croissance d'épines) : un coup d'entrée qui frappe par tranche de `per_metres` mètres parcourus dans la
     * zone (« 2d4 par tranche de 1,50 m »), à chaque déplacement, y compris celui qui y entre ; jamais limité au tour.
     */
    per_metres: z.number().positive().max(30).optional(),
    /**
     * V4-181 — les états posés tiennent par un effet qui dure sur la créature : `rounds` (Aveuglé pendant 1 minute),
     * et une sauvegarde répétée (`repeat_save`) : à la fin de ses tours ou au début du tour du lanceur (`on`) ;
     * `needed` réussites la libèrent ; autant d'échecs posent `on_fail_limit` (Pétrifié) et, avec `leaves_plan`,
     * la créature quitte le plan (exilée sur un autre plan d'existence).
     */
    hold: z
      .object({
        rounds: z.number().int().positive().max(1000).optional(),
        /** V4-181 : l'état tient jusqu'à la fin du tour en cours de qui le subit (Nuage nauséabond). */
        until_turn_end: z.boolean().optional(),
        /** V4-258 (auras de début de tour) : l'état tient jusqu'au début du prochain tour de qui le subit. */
        until_next_turn_start: z.literal(true).optional(),
        /** V4-181 : ce que l'état interdit en plus (Nuage nauséabond : ni action ni action Bonus). */
        restrictions: z.array(z.enum(ACTION_RESTRICTIONS)).max(8).optional(),
        /** V4-197 (Ange vengeur) : l'état tombe aussi quand la créature subit des dégâts (« ou jusqu'à ce qu'elle subisse des dégâts »). */
        ends_on_damage: z.literal(true).optional(),
        /** V4-197 (Ange vengeur) : tant qu'il tient, les attaques contre la créature ont l'Avantage (la brique D9 de l'effet). */
        attacks_against: z.array(z.object({ roll: z.enum(["advantage", "disadvantage"]), range: z.enum(ATTACK_RANGES) })).max(2).optional(),
        repeat_save: z
          .object({
            ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]),
            dc: zFormulaNode,
            on: z.enum(["turn_end", "source_turn_start"]).optional(),
            needed: z.number().int().min(1).max(5).optional(),
            on_fail_limit: z.array(z.string().min(1)).max(4).optional(),
            leaves_plan: z.boolean().optional(),
          })
          .optional(),
      })
      .optional(),
    /** V4-181 : sur un échec, la créature est repoussée de tant de mètres le long de la ligne, loin de son départ (Bourrasque : 4,50 m). */
    push: z.object({ metres: z.number().positive().max(30) }).optional(),
    /**
     * V4-132 (Piège à mâchoires) : le coup referme la zone. Une sauvegarde
     * ratée (ou un coup sans sauvegarde) la désarme : ce coup ne frappe plus
     * personne ; la libération de la créature prise reste offerte.
     */
    springs: z.boolean().optional(),
    /**
     * V4-132 (règles 2014 : chausse-trappes, billes) : qui traverse la zone à
     * la moitié de sa Vitesse n'a pas de jet. Le pas prudent coûte double.
     */
    half_speed_safe: z.boolean().optional(),
  })
  .refine((h) => h.damage !== undefined || (h.conditions ?? []).length > 0 || h.push !== undefined, { message: "Une zone qui agit inflige des dégâts, un état ou une poussée." });

/** D6 — ce que la zone change à la scène : la vue (voilée ou nulle), l'obscurité (magique : la vision dans le noir n'y voit pas), le terrain, le silence. */
export const zZoneScene = z.object({
  obscured: z.enum(["light", "heavy"]).optional(),
  darkness: z.enum(["normal", "magical"]).optional(),
  difficult_terrain: z.boolean().optional(),
  /**
   * V4-195 (Esprits gardiens) : la Vitesse de qui est dedans est réduite de moitié. Chaque mètre y coûte deux, et
   * cela s'ajoute au terrain difficile (un mètre de terrain difficile y coûte quatre), au contraire de deux terrains.
   */
  half_speed: z.boolean().optional(),
  /** V4-195 (Tempête de neige) : les flammes exposées dans la zone s'éteignent (l'effet En feu de qui s'y trouve). */
  douses_flames: z.boolean().optional(),
  silence: z.boolean().optional(),
  /**
   * V4-181 : la zone éclaire : `bright` mètres de lumière vive, puis `dim` mètres de lumière faible au-delà,
   * comptés depuis son tracé pour un mur (Mur prismatique : 30 et 30), depuis son centre sinon.
   */
  light: z.object({ bright: z.number().min(0).max(300), dim: z.number().min(0).max(300) }).optional(),
  /** V4-181 : la zone est un gaz (brouillard, fumée, vapeurs) : un vent fort la tient à distance (Mur de vent, `wall.repels_gas`). */
  gas: z.boolean().optional(),
  /** V4-149 (Nimbe sacré) : la zone est inondée d'une Lumière vive qui est la lumière du soleil (Sensibilité au soleil). */
  sunlight: z.boolean().optional(),
  /** V4-197 (Ténèbres de l'Artiste des ombres) : celui qui a posé la zone voit au travers et dedans, sans rien d'autre. */
  source_sees: z.literal(true).optional(),
});

/**
 * V4-143 (D5, D6) — un mur : une zone en ligne (`area.shape` `line` : `size`
 * sa longueur, `width` son épaisseur) ou en anneau (`sphere`, `cylinder` ou
 * `emanation` : `size` son rayon, `width` son épaisseur), centrée sur l'objet
 * du sort. Il peut bloquer le passage (Mur de force, Mur de pierre : rien ne
 * le traverse, abri total derrière) ou la vue (Mur de feu, opaque), et n'agir
 * que d'un côté (`active_side`, choisi au lancement : gauche ou droite du
 * tracé tel qu'on le voit sur le plan, dedans ou dehors d'un anneau), jusqu'à
 * `side_reach` mètres.
 */
export const zZoneWall = z.object({
  blocks_movement: z.boolean().optional(),
  blocks_sight: z.boolean().optional(),
  active_side: z.enum(["left", "right", "inside", "outside"]).optional(),
  side_reach: z.number().positive().max(30).optional(),
  /** V4-179 : à son apparition, la créature dont il traverse l'espace est repoussée hors du mur, du côté où elle se tient (Mur de force, Mur de pierre). */
  pushes_out: z.boolean().optional(),
  /** V4-179 : l'abri qu'il donne à qui est derrière, sans bloquer le passage (Barrière de lames : Abri supérieur). */
  cover: z.enum(["half", "three_quarters"]).optional(),
  /**
   * V4-179 (esquisse A) — un mur qu'on brise : des pans de `length` mètres le
   * long du tracé, chacun avec sa CA et ses PV (Mur de pierre, Mur de glace).
   * Un pan à 0 PV est une brèche : le pas et la vue y passent. `broken_by` :
   * les sorts qui ouvrent un pan d'un coup (Désintégration).
   */
  panels: z
    .object({
      length: z.number().positive().max(30),
      ac: z.number().int().min(0).max(40),
      hp: z.number().int().positive().max(10000),
      immune: z.array(z.string().min(1).max(30)).max(15).optional(),
      resist: z.array(z.string().min(1).max(30)).max(15).optional(),
      vulnerable: z.array(z.string().min(1).max(30)).max(15).optional(),
      broken_by: z.array(z.string().min(1).max(120)).max(10).optional(),
    })
    .optional(),
  /** V4-181 : un projectile ordinaire (flèche, carreau) tiré à travers le mur rate d'office (Mur de vent). */
  blocks_projectiles: z.boolean().optional(),
  /** V4-181 (esquisse A de l'auteur) : une forme libre, posée par coudes jusqu'à la longueur de la zone (Mur de vent). */
  free_shape: z.boolean().optional(),
  /** V4-181 : son vent fort tient les gaz à distance : là où il se dresse, une zone `scene.gas` n'est plus (Mur de vent). */
  repels_gas: z.boolean().optional(),
  /**
   * V4-181 : qui ne le traverse pas, alors que d'autres passent (Mur de vent) : une créature en vol de
   * cette taille ou moins (`flying_up_to`), ou qui porte l'un de ces états (`conditions` : `forme_gazeuse`).
   */
  bars: z
    .object({
      flying_up_to: z.enum(TAILLES).optional(),
      conditions: z.array(z.string().min(1).max(40)).min(1).max(4).optional(),
    })
    .optional(),
  /** V4-181 : chaque mètre parcouru dans le mur en coûte autant (Mur d'épines : 4). */
  movement_cost: z.number().int().min(2).max(10).optional(),
  /** V4-181 : posé là où se tient une créature, le sort prend fin sans effet (Mur prismatique). */
  fails_if_occupied: z.boolean().optional(),
  /** V4-181 : les sorts et les attaques magiques à distance ne le traversent pas (couches orange et indigo du Mur prismatique). */
  blocks_spells: z.boolean().optional(),
  /**
   * V4-181 (esquisse A de l'auteur) — un mur en couches qu'on détruit une à une, dans l'ordre (Mur prismatique) :
   * chacune tombe sous assez de dégâts d'un type (`damage`) ou par un sort (`spells`) ; ses coups (`hits[].layer`)
   * et ce qu'elle arrête (`blocks`) cessent avec elle. Toutes tombées, le mur tombe. `layers_ac` : la CA du mur.
   */
  layers: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z][a-z0-9_]*$/),
        label: z.string().min(1).max(40),
        damage: z.object({ type: z.string().min(1).max(30), amount: z.number().int().positive() }).optional(),
        spells: z.array(z.string().min(1)).max(6).optional(),
        blocks: z.enum(["projectiles", "magic_ranged", "spells"]).optional(),
      }),
    )
    .min(1)
    .max(10)
    .optional(),
  layers_ac: z.number().int().min(1).max(30).optional(),
  /** V4-179 : les sorts qui font tomber le mur entier (Désintégration contre un Mur de force). */
  destroyed_by: z.array(z.string().min(1).max(120)).max(10).optional(),
});
export type ZoneWall = z.infer<typeof zZoneWall>;

/**
 * D5, D6 — une zone qui dure, portée par un effet : sa forme (`zEffectArea`,
 * sans cône, la ligne seulement pour un mur), son ancrage (`bearer` : elle suit le porteur, Esprits
 * gardiens ; `spell_object` : elle reste là où est posé l'objet du sort, la
 * Toile d'araignée, et se déplace avec lui), qui elle touche, ce qu'elle fait.
 */
/**
 * V4-193 — l'immunité d'un état contre une source de certains types seulement (Protection contre le mal et le bien,
 * Cercle magique : ni Charmé ni Effrayé par un Fiélon ou un Mort-vivant). Un état posé par une telle source n'a aucun
 * effet sur le porteur ; une autre source le pose normalement. Types en clés du SRD (`fiend`, `undead`).
 */
export const zImmuniteSelonLaSource = z.object({
  conditions: z.array(z.string().min(1).max(40)).min(1).max(8),
  creature_types: z.array(z.string().min(1).max(40)).min(1).max(14),
});
export type ImmuniteSelonLaSource = z.infer<typeof zImmuniteSelonLaSource>;

/**
 * V4-193 (Cercle magique) — une barrière par type de créature : une créature des types retenus ne peut pas entrer
 * de son plein gré dans la zone (`entering`), ou, le cercle inversé, ne peut pas en sortir (`leaving`).
 */
export const zBarriereParType = z.object({
  creature_types: z.array(z.string().min(1).max(40)).min(1).max(14),
  blocks: z.enum(["entering", "leaving"]),
  /** Franchir la barrière par téléportation ou voyage planaire demande une sauvegarde de Charisme contre ce DD. */
  teleport_save_dc: zFormulaNode.optional(),
});
export type BarriereParType = z.infer<typeof zBarriereParType>;

export const zZoneBrick = z
  .object({
    area: zEffectArea,
    anchor: z.enum(["bearer", "spell_object"]),
    /** V4-197 : la taille de la zone suit le rayon de l'aura de cette règle du porteur, retouches comprises (Ange vengeur : l'Aura de protection). */
    size_of: z.string().min(1).optional(),
    affects: z.enum(["all", "enemies", "allies"]),
    /** Le porteur lui-même (le lanceur au centre des Esprits gardiens) n'est jamais touché, sauf `self`. */
    self: z.boolean().optional(),
    /**
     * Le lanceur désigne, au lancement, les créatures que la zone épargne
     * (Esprits gardiens) : la zone touche alors tout le monde sauf elles, et
     * `affects` ne vaut plus que si rien n'a été désigné.
     */
    spare_chosen: z.boolean().optional(),
    /**
     * V4-247 (Cordon de flèches) : la zone a ce nombre de tirs (figé à la pose : l'emplacement) ; chaque coup qui
     * frappe en use un ; à zéro, plus aucun coup ne part.
     */
    ammo: zFormulaNode.optional(),
    /**
     * V4-149 (Nimbe sacré) : la zone est l'aura de son porteur. Elle s'éteint quand
     * il est Neutralisé, comme l'Aura de protection ; sans plan, une créature que le
     * MJ dit dans son aura (« Dans l'aura de… ») y est.
     */
    aura: z.literal(true).optional(),
    hits: z.array(zZoneHit).optional(),
    scene: zZoneScene.optional(),
    /**
     * V4-195 (Lumière du jour, Ténèbres) : posée, la zone dissipe celles qu'elle chevauche et qui font des Ténèbres
     * magiques (`magical_darkness`) ou de la lumière (`magical_light`), lancées au niveau `max_level` ou moins.
     */
    dispels: z.object({ what: z.enum(["magical_darkness", "magical_light"]), max_level: z.number().int().min(0).max(9) }).optional(),
    /**
     * V4-167 (Sanctuaire de dame Nature) : ce que la zone donne à chaque
     * créature qu'elle touche, tant qu'elle s'y trouve (Abri partiel,
     * Résistance), comme une aura. Une cible `{choice:…}` se résout avec les
     * choix du lanceur au moment de la pose.
     */
    modifiers: z.array(zModifier).optional(),
    /** V4-195 (Invocation d'animaux) : ce que la zone donne à son lanceur seul, tant qu'il se tient à `within_m` mètres au plus de son centre (l'Avantage aux sauvegardes de Force près de la meute). */
    source_modifiers: z.object({ within_m: z.number().positive().max(30), modifiers: z.array(zModifier).min(1) }).optional(),
    /** V4-193 (Cercle magique) : les jets subis de qui s'y trouve (le Désavantage des attaques des types retenus). */
    rolls: zRollsBrick.optional(),
    /** V4-193 (Cercle magique) : l'immunité d'état de qui s'y trouve, contre une source des types retenus. */
    condition_immunity_vs: zImmuniteSelonLaSource.optional(),
    /** V4-193 (Cercle magique) : la barrière que la zone oppose aux types retenus. */
    barrier: zBarriereParType.optional(),
    /** V4-193 (Cercle magique inversé) : `rolls` et `condition_immunity_vs` protègent qui se tient HORS de la zone. */
    protects_outside: z.literal(true).optional(),
    /** V4-143 : la zone est un mur (en ligne ou en anneau). */
    wall: zZoneWall.optional(),
    /** V4-181 : la taille de la zone selon la source, figée à la pose (Nappe de brouillard : 6 m de plus par niveau) ; remplace `area.size`. */
    area_size: zFormulaNode.optional(),
    /** V4-181 : au début de chaque tour de la source, la zone s'éloigne d'elle de tant de mètres (Brume mortelle : 3 m). */
    drift: z.object({ metres: z.number().positive().max(30), away_from: z.literal("source") }).optional(),
    /**
     * V4-181 : une ligne qui part du porteur, dans la direction que choisit le lanceur après le lancer (Bourrasque) ;
     * tant qu'elle n'est pas dirigée, elle n'est nulle part. `wind` : son vent disperse les gaz qu'elle touche
     * (`disperses_gas`), et avancer vers le porteur dedans coûte le double (`headwind`).
     */
    aimed: z.literal(true).optional(),
    wind: z.object({ disperses_gas: z.boolean().optional(), headwind: z.boolean().optional() }).optional(),
    /**
     * V4-195 (Toile d'araignée) : la zone brûle. Chaque case de `cell_m` mètres exposée au feu brûle un round, et
     * `damage` frappe qui y commence son tour ; brûlée, la case n'est plus de la zone (`toileQuiBrule.ts`). Un cube.
     */
    flammable: z.object({ cell_m: z.number().positive().max(6), damage: z.object({ amount: zFormulaNode, damage_type: z.string().min(1).max(30) }) }).optional(),
    /**
     * V4-195 (Toile d'araignée) : la zone doit s'appuyer sur un sol, un mur ou une paroi du plan ; posée sans appui
     * (au-dessus du vide ou de l'eau, rien de solide contre elle), elle s'effondre et le sort finit au début du
     * prochain tour du lanceur (`toileSansAppui.ts`). Seulement sur l'objet d'un sort.
     */
    needs_support: z.literal(true).optional(),
    /**
     * V4-195 (Croissance d'épines) : la zone se camoufle. Qui la voit apparaître la sait dangereuse ; une autre
     * créature doit Chercher et réussir un test de Sagesse avec l'une de ces compétences contre ce DD (`solPiege.ts`).
     * Le plan ne la montre à une personne qui joue que si son personnage la connaît ou s'y tient.
     */
    camouflaged: z.object({ dc: zFormulaNode, skills: z.array(z.enum(SKILLS as unknown as [Skill, ...Skill[]])).min(1) }).optional(),
  })
  .refine((z0) => z0.camouflaged === undefined || z0.anchor === "spell_object", { message: "Seule une zone posée sur l'objet d'un sort se camoufle." })
  .refine((z0) => z0.needs_support === undefined || z0.anchor === "spell_object", { message: "Seule une zone posée sur l'objet d'un sort cherche un appui." })
  .refine((z0) => z0.flammable === undefined || z0.area.shape === "cube", { message: "Une zone qui brûle par cases est un cube." })
  .refine((z0) => z0.aura === undefined || z0.anchor === "bearer", { message: "Une zone d'aura suit son porteur." })
  .refine((z0) => z0.area.shape !== "cone" && (z0.area.shape !== "line" || z0.wall !== undefined || z0.aimed === true), { message: "Une zone qui dure est une sphère, un cube, un cylindre ou une émanation ; une ligne seulement pour un mur ou une ligne dirigée." })
  .refine((z0) => z0.aimed === undefined || (z0.area.shape === "line" && z0.anchor === "bearer" && z0.wall === undefined), { message: "Une ligne dirigée part de son porteur, et n'est pas un mur." })
  .refine((z0) => z0.wall === undefined || z0.area.shape !== "cube", { message: "Un mur est une ligne ou un anneau." })
  .refine((z0) => z0.drift === undefined || (z0.anchor === "spell_object" && z0.wall === undefined), { message: "Seule une zone posée sur un objet de sort, hors mur, dérive." })
  .refine((z0) => z0.wall !== undefined || (z0.hits ?? []).every((h) => h.where === undefined), { message: "Un coup « près du côté actif » demande un mur." })
  .refine((z0) => (z0.hits ?? []).length > 0 || z0.scene !== undefined || (z0.modifiers ?? []).length > 0 || z0.rolls !== undefined || z0.condition_immunity_vs !== undefined || z0.barrier !== undefined || z0.wall !== undefined, { message: "Une zone qui dure agit, change la scène, ou donne quelque chose." });
export type ZoneBrick = z.infer<typeof zZoneBrick>;

/**
 * D11 — l'effet de chaque tour : des dégâts ou des soins au début ou à la fin de chaque tour du porteur, tant que l'effet dure.
 * V4-192 : ou des points de vie temporaires (Héroïsme : le modificateur d'incantation du lanceur au début de chaque tour).
 */
export const zPeriodicBrick = z.object({
  when: z.enum(["turn_start", "turn_end"]),
  kind: z.enum(["damage", "heal", "temp_hp"]),
  amount: zFormulaNode,
  damage_type: z.string().min(1).max(30).optional(),
  /**
   * V4-115 (brique F5) : l'effet ne joue pas si le porteur a subi des dégâts de l'un de ces types depuis le début
   * de son dernier tour (« si le troll subit des dégâts d'acide ou de feu, ce trait ne fonctionne pas à son prochain tour »).
   */
  unless_damaged_by: z.array(z.string().min(1).max(30)).min(1).max(6).optional(),
});
export type PeriodicBrick = z.infer<typeof zPeriodicBrick>;

export const zDurableEffect = z.object({
  id: z.string().min(1),
  label: zLocalized,
  conditions: z.array(z.string().min(1)),
  /** Modificateurs DÉCLARÉS : leurs valeurs sont recalculées par `characterSheet()` en couche 7, jamais figées. */
  modifiers: z.array(zModifier),
  /**
   * V4-197 (Jeu de jambes défensif) : des ajouts lancés UNE fois à la pose, avec les nombres de la source (un dé à la CA
   * jusqu'au début du tour suivant), puis gardés comme un nombre parmi les modificateurs de l'instance.
   */
  // V4-197 (Bond psi) : `max` aussi, un plancher figé (« une Vitesse de vol égale au double de votre Vitesse »).
  frozen_modifiers: z.array(z.object({ target: z.string().min(1).max(60), op: z.enum(["add", "max"]), value: zFormulaNode })).min(1).max(4).optional(),
  duration: zEffectDuration,
  /** Lié à la concentration de la source : la rompre retire l'effet. */
  concentration: z.boolean(),
  ends_on: z.array(zEndsOn),
  /** Jeton : tant que l'effet dure, son porteur dispose de l'activation `grants` ; un usage épuisé retire l'effet. */
  token: z
    .object({
      uses: z.number().int().positive(),
      /**
       * V4-197 (Bastion de loi : « autant de d8 que de points dépensés ») : le nombre d'usages, figé à la pose avec les
       * nombres de la source (`amount` compris) ; remplace `uses`, au moins 1.
       */
      uses_formula: zFormulaNode.optional(),
      /**
       * V4-107 (D7) : sans limite d'usages tant que l'effet dure (Arme spirituelle,
       * déplacer la Marque du chasseur) ; `uses` n'est alors pas décompté.
       */
      unlimited: z.boolean().optional(),
      grants: z.string().min(1),
      /**
       * V4-197 (Inspiration martiale) : d'autres activations que le jeton accorde aussi, d'une autre règle (celle de
       * la source : le dé du barde vaillant sert aussi aux dégâts et à la CA). Un usage de l'une engage le jeton.
       */
      grants_also: z.array(z.object({ rule: z.string().min(1), activation: z.string().min(1) })).max(4).optional(),
      /** V3.1-163 (ADR 0101) : des valeurs figées à la pose avec les nombres de la source (le dé du barde), lues `token.<nom>`. */
      values: z.record(z.string().regex(/^[a-z][a-z0-9_]*$/), zFormulaNode).optional(),
    })
    .nullable(),
  /** V3.1-195 : à la fin de chacun de ses tours, le porteur refait ce JS ; une réussite retire l'effet. Le DD se calcule à la pose. */
  /** V4-114 : `on: damage_taken`, refait quand le porteur subit des dégâts (Domination) ; absent : à la fin de chacun de ses tours. */
  /** V4-192 : `on: turn_start`, au début de chacun de ses tours, après l'effet de chaque tour (Châtiment de fournaise). */
  /** V4-195 (Fou rire) : `also_on_damage`, refait aussi quand le porteur subit des dégâts (en plus du moment `on`), avec l'Avantage si dit. */
  repeat_save: z
    .object({
      ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]),
      dc: zFormulaNode,
      on: z.enum(["damage_taken", "turn_start"]).optional(),
      also_on_damage: z.object({ advantage: z.literal(true).optional() }).optional(),
      /**
       * V4-195 (Malédiction) : le JS ne finit pas l'effet ; raté, il pose ces interdits jusqu'à la fin du tour en cours
       * (« au début de chacun de ses tours … ou perd son action ce tour-là »).
       */
      hold_on_fail: z.object({ restrictions: z.array(z.enum(ACTION_RESTRICTIONS)).min(1).max(8) }).optional(),
      /** V4-195 (Terreur) : refait seulement quand le porteur ne voit pas la source (« d'où elle ne vous a plus dans son champ de vision »). */
      only_if_source_unseen: z.literal(true).optional(),
    })
    .optional(),
  /** V3.1-132 : le passage dont vient l'effet. */
  passage: zPassage.optional(),
  /** V3.1-168 (ADR 0077) : tant qu'il dure, son porteur étend cette aura. */
  aura: zAura.optional(),
  /** V4-197 (Vœu d'hostilité) : une seule instance par source ; reposé sur une autre créature, il tombe de la précédente. */
  unique_per_source: z.literal(true).optional(),
  /**
   * V4-197 (Forme stellaire : « prend fin si vous réutilisez cette aptitude ») : les autres effets de la même règle
   * que celui-ci remplace sur le même porteur quand il est posé (une constellation chasse l'autre).
   */
  replaces: z.array(z.string().min(1)).min(1).max(8).optional(),
  /** V4-105 (D8) : ce que le porteur ne peut plus faire tant qu'il dure. */
  restrictions: z.array(z.enum(ACTION_RESTRICTIONS)).optional(),
  /** V4-105 (D9) : les jets contre le porteur, ses sauvegardes changées d'office. */
  rolls: zRollsBrick.optional(),
  /** V4-105 (D10) : le lien du porteur à la source de l'effet. */
  source_link: zSourceLinkBrick.optional(),
  /** V4-193 (Protection contre le mal et le bien) : l'immunité d'état du porteur, contre une source des types retenus. */
  condition_immunity_vs: zImmuniteSelonLaSource.optional(),
  /**
   * V4-193 (Frappe piégeuse) — s'en libérer : une action, un test (Force (Athlétisme) contre le DD du sort, figé à la
   * pose) ; réussi, l'effet tombe, et ses états avec lui. Comme `escape` d'un coup de zone (V4-108).
   */
  escape: z
    .object({
      ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]),
      skill: z.string().min(1).max(30).optional(),
      dc: zFormulaNode,
      /** Une autre créature à cette distance (mètres) peut aussi, par son action, tenter de libérer le porteur. */
      others_within: z.number().positive().max(9).optional(),
      /**
       * V4-195 (Détection des pensées) : réussie, la libération met aussi fin aux effets de la source qui portent ces
       * étiquettes (« en cas de réussite, le sort prend fin »).
       */
      ends_source_tags: z.array(z.enum(EFFECT_TAGS)).min(1).max(4).optional(),
    })
    .optional(),
  /** V4-108 (D5, D6) : la zone qui dure, portée par cet effet. */
  zone: zZoneBrick.optional(),
  /** V4-108 (D11) : ce que l'effet fait au porteur à chacun de ses tours. */
  periodic: z.array(zPeriodicBrick).max(4).optional(),
  /** V4-112 (C20) : ses étiquettes, liste fermée (`curse` : une malédiction, que Délivrance des malédictions lève). */
  tags: z.array(z.enum(EFFECT_TAGS)).min(1).optional(),
  /**
   * V4-187 : une lumière en cône que le porteur tourne (la lanterne sourde, ou un objet maison), en mètres : vive,
   * puis faible au-delà. Elle ne passe pas par les modificateurs `light.*` (des rayons) ; la vue la lit à part.
   */
  beam: z.object({ bright: z.number().min(0).max(300), dim: z.number().min(0).max(300) }).optional(),
  /**
   * V4-118 (brique étroite H6) — des exemplaires qui coexistent (les appareils mécaniques du gnome des roches) :
   * le porteur garde au plus `max_active` effets de cette règle qui portent ce plafond, toutes variantes comprises ;
   * un de plus fait tomber le plus ancien. Sans plafond, relancer un effet le rafraîchit au lieu de l'empiler.
   */
  max_active: z.number().int().min(1).max(10).optional(),
  /**
   * V4-118 (H6) : l'effet fabrique un petit objet, une vraie ligne du sac du porteur (l'appareil mécanique : CA 5,
   * 1 PV). La ligne naît avec l'effet et disparaît quand il prend fin (8 heures, démonté, le plus ancien sous le plafond).
   */
  // V4-197 (Carte stellaire) : `in_hand`, l'objet naît tenu à la main (la main libre).
  crafted_item: z.object({ ac: z.number().int().min(1).max(30), hp: z.number().int().min(1).max(100), in_hand: z.literal(true).optional() }).optional(),
  /**
   * V4-114 (C18) : la conduite imposée — à son tour, le porteur suit cet ordre (ou celui que la table
   * tire au début de chacun de ses tours) avant son but de combat et son moral (`conduite.ts`).
   */
  conduct: zConductBrick.optional(),
  /**
   * V4-118 (brique étroite H9) — un état à niveaux (l'Épuisement) : un niveau
   * courant qui s'empile, un malus par niveau à chaque test d20 et à la
   * Vitesse, le niveau qui tue, et ce qu'un repos long retire. Le niveau vit
   * dans l'état de jeu (`exhaustion`, borné à 6), pas dans l'effet : d'où
   * `max` au plus 6. Une variante maison change les valeurs, pas la forme.
   */
  levels: z
    .object({
      max: z.number().int().min(1).max(6),
      /** Retranché à chaque test d20 (attaque, sauvegarde, test, Initiative, jet contre la mort), par niveau. */
      d20_penalty: z.number().int().min(0).max(10),
      /** Pieds retirés à chaque Vitesse, par niveau. */
      speed_ft: z.number().int().min(0).max(30),
      /** À ce niveau, la créature meurt. Absent : aucun niveau ne tue. */
      fatal: z.number().int().min(1).max(6).optional(),
      /** Niveaux retirés par un repos long terminé (au moins 0). */
      long_rest_loss: z.number().int().min(0).max(6),
    })
    .refine((l) => l.fatal === undefined || l.fatal <= l.max, { message: "Le niveau qui tue ne dépasse pas le niveau maximal." })
    .optional(),
  /**
   * V4-195 (Image miroir) : des doubles illusoires. Chaque attaque qui touche le porteur lance un d6 par double
   * restant ; un 3 ou plus, et c'est un double qui est touché, et détruit. Le dernier détruit, l'effet tombe.
   * Un assaillant Aveuglé, ou doté de vision aveugle ou de vision véritable, n'est pas trompé (`imageMiroir.ts`).
   */
  duplicates: z.number().int().min(1).max(5).optional(),
  /**
   * V4-195 (Lien de protection) : l'effet tombe quand son porteur et sa source sont à plus de ces mètres l'un de l'autre
   * (lus sur le plan ; sans positions, il tient). `separation.ts`.
   */
  ends_beyond_m: z.number().positive().max(1000).optional(),
  /** V4-247 (Duel forcé) : le porteur ne s'éloigne pas volontairement à plus de ces mètres de la source (`laisse.ts`). */
  leash_m: z.number().positive().max(1000).optional(),
  /** V4-247 (Portail arcanique) : les deux objets que ce sort pose sont des portails liés ; qui entre dans l'un sort par l'autre. */
  linked_objects: z.literal(true).optional(),
  /** V4-197 (Rage du prédateur) : l'effet tombe quand l'effet de cet id, porté par le même porteur, prend fin (la Rage). */
  ends_with: z.string().min(1).max(60).optional(),
  /**
   * V4-247 (Couronne du dément) : l'effet tombe quand sa SOURCE ne porte plus aucun effet de cet id (la tenue du
   * lanceur, renouvelée par son action Magie à chacun de ses tours).
   */
  ends_with_source: z.string().min(1).max(60).optional(),
  /** V4-247 (Liane avide) : l'effet ne prend que sur une créature de cette taille au plus (lue sur sa fiche ; inconnue, il prend). */
  bearer_max_size: z.enum(CREATURE_SIZES).optional(),
  /**
   * V4-247 (Liane avide : « une seule créature agrippée à la fois », plus une par niveau au-delà du 4e) : la source garde
   * au plus ce nombre de porteurs de l'effet ; un de plus fait tomber le plus ancien. Lue avec les nombres de l'activation
   * (les valeurs du jeton comprises).
   */
  per_source_max: zFormulaNode.optional(),
  /**
   * V4-195 (Crosse des druides) : l'effet se lie à l'arme que le porteur tient, parmi ces clés de règle (un gourdin, un
   * bâton de combat) ; sans l'une d'elles en main, le sort ne se lance pas. Il tombe quand elle quitte la main (V4-146).
   */
  held_weapon: z.array(z.string().min(1).max(40)).min(1).max(6).optional(),
  /**
   * V4-195 (Clignotement) : à la fin de chacun de ses tours, le porteur lance 1d6 ; sur 4 à 6, il passe sur le Plan
   * Éthéré jusqu'au début de son tour suivant : les créatures de l'autre plan ne le perçoivent ni ne l'affectent
   * (`clignotement.ts`).
   */
  blink: z.literal(true).optional(),
  /**
   * V4-195 (Sanctuaire) : qui vise le porteur d'une attaque ou d'un sort nuisible fait d'abord ce JS (DD figé à la
   * pose) ; raté, il doit choisir une autre cible ou renoncer.
   */
  ward: z.object({ ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]), dc: zFormulaNode }).optional(),
  /**
   * V4-195 (Hâte) : à la fin de l'effet, quelle qu'en soit la raison, le porteur subit ces états et ces interdits
   * jusqu'à la fin de son prochain tour (la vague de léthargie : Neutralisé, Vitesse 0).
   */
  /** V4-195 (Lien de protection) : chaque fois que le porteur subit des dégâts, la source (le lanceur) en subit autant. */
  damage_link: z.object({ to: z.literal("source") }).optional(),
  /**
   * V4-195 (Malédiction) — à partir de cet emplacement, l'effet ne demande plus de Concentration (« au niveau 4,
   * plus besoin de Concentration ») ; le lanceur ne se concentre pas, l'effet ne tombe pas avec une concentration rompue.
   */
  no_concentration_from_slot: z.number().int().min(1).max(9).optional(),
  after_end: z
    .object({ label: zLocalized, conditions: z.array(z.string().min(1)).max(4), restrictions: z.array(z.enum(ACTION_RESTRICTIONS)).max(8).optional() })
    .optional(),
});
export type DurableEffect = z.infer<typeof zDurableEffect>;
/** V4-118 (H9) : l'échelle d'un état à niveaux. */
export type EchelleDEtat = NonNullable<DurableEffect["levels"]>;

// --- la charge d'effets ------------------------------------------------------

/** Une variante : la même règle, d'autres effets (une option choisie au moment de jouer). */
export const zEffectVariant = z.object({
  id: z.string().min(1),
  label: zLocalized,
  effects: zEffectList,
});

/** Les identifiants d'effets qui durent qu'une liste pose, branches de sauvegarde comprises. */
export function appliedEffectIds(effects: readonly EffectNode[]): string[] {
  return effects.flatMap((e) => {
    if (e.action === "apply_effect") return [e.effect];
    return effectBranches(e).flatMap(appliedEffectIds);
  });
}

/**
 * ADR 0152 §1 et §3 — ce qu'une règle fait, sans ce qu'elle coûte : qui est
 * visé, les effets, ce qui dure, les variantes. Le coût vit ailleurs selon la
 * famille (l'activation d'une aptitude, `spell_casting` d'un sort). Forme du
 * bloc `effects` v2 des sorts (V4-55) ; prête pour l'action d'une créature
 * (V4-104) et l'objet (V4-59).
 */
export const zEffectPayload = z
  .object({
    targets: zEffectTargets,
    effects: zEffectList,
    durable_effects: z.array(zDurableEffect).default([]),
    variants: z.array(zEffectVariant).nullable().default(null),
  })
  .superRefine((d, ctx) => {
    const decrits = new Set(d.durable_effects.map((e) => e.id));
    for (const liste of [d.effects, ...(d.variants ?? []).map((v) => v.effects)]) {
      for (const id of appliedEffectIds(liste)) {
        if (!decrits.has(id)) ctx.addIssue({ code: "custom", message: `La charge pose l'effet « ${id} », qu'elle ne décrit pas.` });
      }
    }
  });
export type EffectPayload = z.infer<typeof zEffectPayload>;
