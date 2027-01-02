import { z } from "zod";
import { FACONS_DE_NAITRE } from "../../worldgen/longevite";
import { upgradeBlockData } from "./blockVersions";
import { zFormulaNode, zLocalized, zModifier, zQuantity, zReference, zAura, zPatch } from "./primitives";
import { zCharacterRulesBlockData, zMulticlassPrerequisites } from "./characterRules";
import { zChoicesBlockData, zGrantedSpell } from "./choices";
import { zTrigger } from "../../rules/triggers";
import { SKILLS } from "../../rules/abilities";
import { zGiftBlockData, zOriginBlockData } from "./birthBlocks";
import { zCreatureTemplateBlockData } from "./creatureTemplate";
import { TAILLES } from "../../rules/tailles";
import { zMagieDeCompetence } from "./magicBlocks";
import { zActivationBlockData, zCoverageBlockData, zRuleResourcesBlockData } from "./playable";
import { SAVE_OUTCOMES, zDurableEffect } from "./effectVocabulary";
import { zCreatureActionPlay, zCreatureEntryId, zCreatureUsage } from "./creatureBlocks";
import { zCreatureSpeeds } from "../../rules/vitessesCreature";
import { zFeatBlockData, zPrerequisitesBlockData } from "./featBlocks";
import { zRollOptionsBlockData } from "./rollOptions";
import { zDependenceBlockData, zSubstanceBlockData } from "./substance";

/**
 * Catalogue V1 des blocs de regles (specs/regles-blocs.md §5). Cinq blocs
 * plus l'echappatoire couvrent 90% du SRD ; le reste (weapon, armor,
 * stat_block, ...) vient quand un cas concret le reclame — regle des trois.
 *
 * V1-D1 (12 aout) : le cas concret est arrive — le reste du SRD (armes,
 * armures, objets, monstres, classes) n'a encore que l'echappatoire
 * `custom_table` pour se representer. Onze blocs de plus, tous batis sur les
 * memes primitives et les memes six mises en page (aucun septieme layout,
 * aucun composant d'affichage nouveau — specs/regles-blocs.md §4). Ce ticket
 * ne touche pas l'import (`scripts/ingest-srd.ts`, V1-D2) : les fiches
 * restent "incompletes" pour ces types tant que l'import ne les remplit pas,
 * exactement comme weapon/stat_block le sont deja aujourd'hui.
 */

export const BLOCK_TYPES = [
  "description",
  "spell_casting",
  "effects",
  "scaling",
  "class_progression",
  "custom_table",
  "weapon",
  "armor",
  "item_properties",
  "charges",
  "stat_block",
  "traits",
  "actions",
  "legendary_actions",
  "prerequisites",
  "class_basics",
  "spellcasting_progression",
  "subclass_slot",
  "background",
  "condition_effects",
  "subclass_features",
  // V4-57 (ADR 0155) : sorts accordés d'office, par niveau.
  "granted_spells",
  // V3.1-206 : une sous-classe qui lance des sorts (tiers de lanceur).
  "subclass_spellcasting",
  // V3.1-207 : une sauvegarde qui échoue d'office (Mante de majesté).
  "forced_save_failures",
  "species_traits",
  "class_equipment",
  "modifiers",
  "triggers",
  "character_rules",
  "choices",
  // V3.1-129 (ADR 0060) : la fondation des règles jouables.
  "resources",
  "activation",
  // V4-211 (ADR 0190) : les options au jet.
  "roll_options",
  "coverage",
  // V3.1-217 (ADR 0102) : le système monétaire, sur la fiche « Pièces de monnaie ».
  "currency_system",
  // V4-56 : l'identité d'un don (catégorie, reprise).
  "feat",
  // V4-218 : une dose et ce qu'elle fait ; la table des degrés de dépendance.
  "substance",
  "dependence",
  // V4-420 : une langue du jeu de règles.
  "language",
  // V5-20 : une compétence des règles sans classes.
  "skill",
  // V5-25 : un don ou une tare, et l'origine d'une entité sans classe.
  "gift",
  "origin",
  // V5-44 : ce qu'un gabarit ou un trait d'élite change à une créature.
  "creature_template",
] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

// --- description (layout: prose) ---------------------------------------
// Segments narratifs. Le modele complet des segments porteurs de visibilite
// (wiki-liens-et-personnages.md) s'applique aux entites ; pour une fiche de
// regle importee du SRD, chaque segment est public par construction (aucun
// n'a de raison d'etre cache au moment de l'import).
export const zDescriptionBlockData = z.object({
  segments: z.array(z.object({ text: z.string() })),
  // Reference de page (V1-D5, specs/ruleset-personnel.md §1) : pour une
  // fiche d'un ruleset `personal_reference`, jamais de prose recopiee d'un
  // ouvrage sous droits — seulement "Voir tel manuel, page N." La distinction
  // qui commande tout : la mecanique se saisit, la prose se reference.
  // Optionnel et generique (pas reserve au personal_reference) : rien n'y
  // force la valeur a un ouvrage precis, cote schema.
  page_ref: z.string().optional(),
});
export type DescriptionBlockData = z.infer<typeof zDescriptionBlockData>;

// --- spell_casting et effects (V4-55, version 2) : `spellBlocks.ts` ---------
export { zSpellCastingBlockData, zEffectsBlockData, type SpellCastingBlockData, type EffectsBlockData } from "./spellBlocks";
import { zSpellCastingBlockData, zEffectsBlockData } from "./spellBlocks";

// --- scaling (layout: progression_table, specs/regles-blocs.md §6) -----
export const zScalingRule = z.object({
  kind: z.literal("delta_per_step"),
  target: z.string(),
  per_step: zFormulaNode,
});
export const zScalingBlockData = z.object({
  axis: z.enum(["slot_level", "character_level", "uses", "custom"]),
  base: z.number(),
  rule: zScalingRule.nullable(),
  // La table prime quand elle est presente (progression irreguliere) ;
  // c'est la forme que produit l'import SRD, dont les paliers sont deja
  // enumeres explicitement dans la donnee source (damage_at_slot_level).
  table: z.record(z.string(), z.string()).nullable(),
});
export type ScalingBlockData = z.infer<typeof zScalingBlockData>;

// --- class_progression (layout: progression_table, specs/regles-blocs.md §7) ---
export const zProgressionColumn = z.object({
  key: z.string(),
  label: zLocalized,
  kind: z.enum(["level", "formula", "grants", "value"]),
  formula: zFormulaNode.optional(),
});
export const zProgressionRow = z.record(z.string(), z.unknown());
export const zClassProgressionBlockData = z.object({
  max_level: z.number().int().positive(),
  columns: z.array(zProgressionColumn),
  rows: z.array(zProgressionRow),
});
export type ClassProgressionBlockData = z.infer<typeof zClassProgressionBlockData>;

// --- custom_table (layout: table) — l'echappatoire, des le premier jour ---
export const zCustomTableBlockData = z.object({
  columns: z.array(z.string()),
  rows: z.array(z.record(z.string(), z.unknown())),
});
export type CustomTableBlockData = z.infer<typeof zCustomTableBlockData>;

// --- weapon (layout: key_values, V1-D1) ---------------------------------
// Miroir du contrat de `parseWeaponData` (src/core/rules/srdMapping.ts),
// qui lisait ces memes faits depuis `custom_table` faute de bloc dedie —
// desormais un vrai bloc type, la lecture depuis `custom_table` devient
// l'exception plutot que la regle une fois l'import migre (V1-D2).
export const zWeaponBlockData = z.object({
  category: z.enum(["simple", "martial"]),
  is_ranged: z.boolean(),
  damage: z.object({ dice: zFormulaNode, type: z.string().optional() }),
  // Degats a deux mains si la propriete `versatile` est presente.
  versatile_damage: zFormulaNode.optional(),
  // `kind: "rule"`, `key: "weapon-property-<index>"` — meme prefixe anti-collision que l'import (V1-C12).
  properties: z.array(zReference),
  // `key: "weapon-mastery-<index>"` (V1-D7, retour utilisateur) — meme motif de prefixe anti-collision
  // que `properties` ci-dessus (l'index brut, ex. "slow", percute le sort Lenteur sans lui).
  // Optionnel au niveau du schema (toute arme 2024 en a une, verifie contre les 38 armes de la SRD,
  // mais rien ne garantit qu'une arme maison future en porte une).
  mastery: zReference.optional(),
  range: z.object({ normal: zQuantity, long: zQuantity.optional() }).optional(),
  weight: zQuantity.optional(),
  cost: zQuantity.optional(),
});
export type WeaponBlockData = z.infer<typeof zWeaponBlockData>;

// --- armor (layout: key_values, V1-D1) ----------------------------------
// Miroir du contrat de `parseArmorData` (src/core/rules/srdMapping.ts).
export const zArmorBlockData = z.object({
  category: z.enum(["light", "medium", "heavy", "shield"]),
  base_ac: z.number().int(),
  dex_bonus: z.boolean(),
  max_dex_bonus: z.number().int().optional(),
  strength_minimum: z.number().int().optional(),
  stealth_disadvantage: z.boolean().optional(),
  weight: zQuantity.optional(),
  cost: zQuantity.optional(),
});
export type ArmorBlockData = z.infer<typeof zArmorBlockData>;

// --- item_properties (layout: key_values, V1-D1) ------------------------
// Bloc unique partage par les trois entry_type "objet" (item, magic_item,
// mount — V1-D7, retour utilisateur explicite : "un bloc d'objet qui va
// pour tout les objets") : chaque champ optionnel n'apparait que sur les
// fiches concernees, jamais un bloc different par categorie. Champs ajoutes
// en V1-D7 : `attunement_restriction` (SRD `limited-to`, ex. "Nain ou
// creature en Harmonie avec une Ceinture de force naine" — 23 objets sur
// 262 en portent une, jusque-la perdue), `capacity` (uniquement les
// montures — texte brut deja mis en forme cote SRD, ex. "450 lb.", jamais
// reparse), `contents` (paquetages d'aventurier, reference vers chaque
// objet inclus, meme forme que `background.equipment_options[].items`).
// Recherche faite avant d'ecrire ce bloc : aucun champ "longueur"/"largeur"/
// "capacite de contenant" structure dans le SRD (une echelle "10 pieds de
// haut" ou un sac "jusqu'a 30 livres" ne vivent que dans le texte libre de
// description) — pas de champ invente pour une donnee qui n'existe nulle
// part de facon structuree.
// V4-132 : les anciens champs `damage` et `save` (sept pièces d'équipement
// jetées ou posées, V1-D7) sont devenus une activation de la fiche (ADR 0157
// point 6) ; une ancienne fiche qui les porte encore se relit, le schéma
// (non strict) les ignore.
/** V4-59 (ADR 0157) : ce qu'une fiche d'objet reçoit quand on l'obtient — l'arme ou l'armure de base (Arme +1), ou le sort (Parchemin de sort). */
export const ITEM_RECEIVES = ["weapon", "armor", "spell"] as const;
export type ItemReceives = (typeof ITEM_RECEIVES)[number];

/**
 * V4-59 (ADR 0157) : la restriction d'harmonisation que le moteur sait juger — des classes (clés de règle), ou
 * « un lanceur de sorts ». Une restriction qu'il ne sait pas juger reste dans `attunement_restriction`, le libellé.
 */
export const zAttunementBy = z
  .object({ classes: z.array(z.string().min(1)).min(1).optional(), spellcaster: z.literal(true).optional() })
  .refine((a) => a.classes !== undefined || a.spellcaster !== undefined, { message: "Une restriction d'harmonisation dit au moins des classes ou « lanceur de sorts »." });
export type AttunementBy = z.infer<typeof zAttunementBy>;

export const zItemPropertiesBlockData = z.object({
  weight: zQuantity.optional(),
  cost: zQuantity.optional(),
  rarity: z.string().optional(),
  /** V3.1-53 : objet vendu par lot (20 flèches) ; `weight` et `cost` sont ceux du lot entier. */
  bundle_size: z.number().int().min(2).optional(),
  requires_attunement: z.boolean().optional(),
  attunement_restriction: z.string().optional(),
  attunement_by: zAttunementBy.optional(),
  receives: z.enum(ITEM_RECEIVES).optional(),
  category: z.string().optional(),
  capacity: z.string().optional(),
  contents: z.array(z.object({ ref: zReference.optional(), label: z.string(), quantity: z.number().int().positive() })).optional(),
  /** V4-89 : la liste « Artisanat » d'un outil — les clés des objets qu'il sert à fabriquer (SRD, `craft`). */
  crafts: z.array(z.string().min(1)).optional(),
});
export type ItemPropertiesBlockData = z.infer<typeof zItemPropertiesBlockData>;

// --- charges (layout: key_values, V1-D1) --------------------------------
// Optionnel : seuls les objets rechargeables (baguettes, batons) en ont.
// Jamais dans REQUIRED_BLOCKS — la plupart des objets n'en ont pas, un
// bloc absent ici n'est pas une lacune.
export const zChargesBlockData = z.object({
  max: z.number().int().positive(),
  regain: z.string().optional(),
  depleted_effect: z.string().optional(),
});
export type ChargesBlockData = z.infer<typeof zChargesBlockData>;

// --- stat_block (layout: key_values, V1-D1) -----------------------------
export const zStatBlockAbilities = z.object({
  str: z.number().int(),
  dex: z.number().int(),
  con: z.number().int(),
  int: z.number().int(),
  wis: z.number().int(),
  cha: z.number().int(),
});
/**
 * V4-117 (brique C15, ADR 0152) — le profil d'une créature convoquée dont les
 * nombres suivent le niveau de l'emplacement ou ceux du lanceur : « CA 14 +
 * niveau du sort », « bonus égal à votre modificateur d'attaque des sorts ».
 * Formules du parser fermé (règle 7), lues par `creatureProfile` au lancer ;
 * le résultat ne vit que dans la ligne de combat (règle 16). Les nombres fixes
 * de la fiche valent au niveau `base_level`, pour tout lecteur qui ignore ce
 * champ.
 */
/**
 * V4-121 (brique C15, variantes) — une forme au choix du lanceur (air, terre,
 * eau…) : elle remplace la CA ou les PV de la formule commune, ajoute des
 * modes de déplacement, des résistances et des immunités, impose un type de
 * dégâts, et garde pour elle les traits et actions qu'elle nomme (une entrée
 * qu'aucune variante ne nomme est commune).
 */
export const zCreatureVariant = z
  .object({
    id: z.string().min(1).max(40),
    label: z.string().min(1).max(80),
    armor_class: zFormulaNode.optional(),
    hit_points: zFormulaNode.optional(),
    /** V4-60 : les modes qu'ajoute la forme, typés comme ceux de la fiche. */
    speed: zCreatureSpeeds.optional(),
    damage_resistances: z.array(z.string()).max(12).optional(),
    damage_immunities: z.array(z.string()).max(12).optional(),
    condition_immunities: z.array(z.string()).max(12).optional(),
    traits: z.array(z.string().min(1)).max(12).optional(),
    actions: z.array(z.string().min(1)).max(12).optional(),
    damage_type: z.string().min(1).max(40).optional(),
    /** V4-197 (Asservissement) : des PV temporaires à la convocation, en formule des nombres du lanceur. */
    temp_hp: zFormulaNode.optional(),
    /**
     * V4-197 (Asservissement) : la première touche de chaque tour sur une créature qui porte un effet du maître dont
     * l'`id` commence par `effect_prefix` (`hex-` : son maléfice) inflige les dés de ce sort en plus, de ce type.
     */
    bonus_vs_marked: z
      .object({ effect_prefix: z.string().min(1).max(40), dice: z.object({ count: z.number().int().min(1).max(10), faces: z.number().int().min(2).max(12) }).strict(), damage_type: z.string().min(1).max(40) })
      .strict()
      .optional(),
  })
  .strict();
export type CreatureVariant = z.infer<typeof zCreatureVariant>;

export const zCreatureProfileFormulas = z
  .object({
    base_level: z.number().int().min(0).max(9),
    armor_class: zFormulaNode.optional(),
    hit_points: zFormulaNode.optional(),
    proficiency_bonus: zFormulaNode.optional(),
    attack_bonus: zFormulaNode.optional(),
    save_dc: zFormulaNode.optional(),
    multiattack_count: zFormulaNode.optional(),
    variants: z
      .array(zCreatureVariant)
      .max(8)
      .refine((v) => new Set(v.map((x) => x.id)).size === v.length, { message: "Deux variantes ont le même identifiant." })
      .optional(),
  })
  .strict();
export type CreatureProfileFormulas = z.infer<typeof zCreatureProfileFormulas>;

/**
 * V5-43 : le danger d'une créature dans un jeu sans classes. Calculé à la lecture comme `xp`, jamais stocké (règle 16).
 * `face` : ce qu'elle est pour le personnage (ou le groupe) de `against`, avec le nombre de rounds pour la coucher et
 * celui qu'il lui faut pour le coucher (`null` : jamais).
 */
export const zDangerDUneCreature = z.object({
  attack: z.number().int(),
  damage_per_round: z.number().int(),
  face: z
    .object({
      danger: z.enum(["harmless", "easy", "even", "dangerous", "deadly"]),
      against: z.string().nullable(),
      falls_in: z.number().int().nullable(),
      fells_in: z.number().int().nullable(),
    })
    .optional(),
});
export type DangerDUneCreature = z.infer<typeof zDangerDUneCreature>;

export const zStatBlockBlockData = z.object({
  size: z.string(),
  creature_type: z.string(),
  alignment: z.string().optional(),
  armor_class: z.number().int(),
  hit_points: z.number().int(),
  hit_dice: z.string(),
  /** V4-60 (ADR 0160), version 2 : une `Quantity` en mètres par mode (`vitessesCreature.ts`) ; la version 1 était un texte par mode. */
  speed: zCreatureSpeeds,
  abilities: zStatBlockAbilities,
  saving_throws: z.array(z.object({ ability: z.string(), bonus: z.number().int() })).optional(),
  skills: z.array(z.object({ name: z.string(), bonus: z.number().int() })).optional(),
  damage_vulnerabilities: z.array(z.string()).optional(),
  damage_resistances: z.array(z.string()).optional(),
  damage_immunities: z.array(z.string()).optional(),
  condition_immunities: z.array(z.string()).optional(),
  senses: z.record(z.string(), z.string()).optional(),
  languages: z.string().optional(),
  challenge_rating: z.number(),
  proficiency_bonus: z.number().int(),
  // Optionnel : jamais stocke a l'extraction initiale (V1-D3b), injecte a la
  // lecture depuis `ruleset_entries.source_raw.xp` (V1-E3, retour utilisateur
  // — le SRD porte cette valeur pour chaque monstre, elle manquait a
  // l'affichage). Jamais une valeur inventee si absente de la source.
  xp: z.number().optional(),
  danger: zDangerDUneCreature.optional(),
  profile_formulas: zCreatureProfileFormulas.optional(),
});
export type StatBlockBlockData = z.infer<typeof zStatBlockBlockData>;

// --- traits (layout: key_values, V1-D1) ---------------------------------
// Aptitudes speciales d'un monstre (ex. Pack Tactics) — jamais dans
// REQUIRED_BLOCKS : beaucoup de creatures de faible FP n'en ont aucune,
// un bloc absent n'est pas une lacune.
// V4-60 (ADR 0160) : `id` stable (gardé par la traduction) et l'usage borné
// d'un trait (« Legendary Resistance (3/Day) »). Ce que le trait fait passe par
// les blocs communs `modifiers` et `triggers`, jamais par un champ du trait.
/**
 * V4-258 : `passive`, ce que le trait fait durer sur une créature convoquée, avec les briques des effets qui durent
 * (une zone qui la suit et frappe au début du tour des autres, à la touche ou quand elle tombe ; un modificateur).
 * Posé sur sa ligne de combat à la convocation, avec les nombres du lanceur (`passifsDuConvoque`).
 */
export const zTraitEntry = z.object({ id: zCreatureEntryId.optional(), name: z.string(), description: z.string(), usage: zCreatureUsage.optional(), passive: z.array(zDurableEffect).min(1).max(3).optional() });
export const zTraitsBlockData = z.object({ traits: z.array(zTraitEntry) });
export type TraitsBlockData = z.infer<typeof zTraitsBlockData>;

// --- actions (layout: key_values, V1-D1) --------------------------------
export const zActionEntry = z.object({
  /** V4-60 : la clé du nom anglais du SRD, sans mention d'usage ; une traduction la garde, une multiattaque la cite. */
  id: zCreatureEntryId.optional(),
  name: z.string(),
  description: z.string(),
  attack_bonus: z.number().int().optional(),
  damage: z.array(z.object({ dice: zFormulaNode, type: z.string().optional() })).optional(),
  /** V4-60 (ADR 0160) : ce que l'action fait en jeu, en briques communes (`creatureBlocks.ts`). Absent : lue dans le texte, si elle s'y lit. */
  play: zCreatureActionPlay.optional(),
});
export type ActionEntry = z.infer<typeof zActionEntry>;
export const zActionsBlockData = z.object({ actions: z.array(zActionEntry) });
export type ActionsBlockData = z.infer<typeof zActionsBlockData>;

// --- legendary_actions (layout: key_values, V1-E4b) ---------------------
// Meme forme que `actions` (le SRD porte les memes champs `attack_bonus`/
// `damage` sur une action legendaire qui attaque directement, ex. "Tail
// Swipe" d'un dragon) — jamais dans REQUIRED_BLOCKS, la plupart des
// monstres n'en ont aucune.
// V4-60 : « Legendary Action Uses: 3 (4 in Lair) » — rendues au début de chaque tour de la créature.
export const zLegendaryActionsBlockData = z.object({
  actions: z.array(zActionEntry),
  uses: z.object({ count: z.number().int().min(1).max(10), lair_count: z.number().int().min(1).max(10).optional() }).strict().optional(),
});
export type LegendaryActionsBlockData = z.infer<typeof zLegendaryActionsBlockData>;

// --- prerequisites (layout: chips) et feat (layout: chips), V4-56 -----------
// V4-56 : les prérequis deviennent des conditions lues par le moteur (v2), et
// le don reçoit son bloc d'identité (catégorie, reprise) : `featBlocks.ts`.
export { zPrerequisitesBlockData, zFeatBlockData, type PrerequisitesBlockData, type FeatBlockData } from "./featBlocks";

// --- modifiers (layout: key_values) --------------------------------------
// Generalisation du moteur de fiche derivee (retour utilisateur : "un don
// maison qui affecte reellement la fiche, pas seulement du texte") — jusque
// la, `resolvedRuleset.ts` ne lisait des `Modifier[]` que pour Espece/
// Historique, codes en dur par mapper SRD (`mapSpeciesModifiers`/
// `mapBackgroundModifiers`) ; toute aptitude generique (`entry_type:
// "feature"`, dons compris, meme "Vigilant" du SRD) resolvait `modifiers:
// []`. Ce bloc est le chemin generique : n'importe quelle fiche `feature`
// peut desormais en porter un, lu par `resolvedRuleset.ts` et transforme en
// vrais `Modifier[]` via `resolveDeclaredModifiers` (src/core/rules/sheet.ts),
// qui attache source/etiquette/couche selon la provenance de la feature —
// jamais stockes ici (`zModifier` ne porte que cible/effet/valeur).
/**
 * V4-197 — une arme que la règle donne sans objet du sac (Lames psychiques) :
 * ses dés, son type, ses propriétés, sa portée de lancer en mètres, sa botte
 * (`mastery_free` : jouée sans la maîtriser). `extra` : l'attaque en plus par
 * une action Bonus, après une attaque avec elle ce tour (la seconde lame,
 * 1d4 ; le modificateur de caractéristique s'ajoute, à la différence d'une
 * arme Légère).
 */
export const zArmeDAptitude = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/, "identifiant en kebab-case"),
  label: zLocalized,
  damage_dice: z.string().regex(/^\d*d\d+$/, "des dés simples : 1d6"),
  damage_type: z.string().min(1).max(30),
  properties: z.array(z.string().min(1).max(30)).max(10),
  category: z.enum(["simple", "martial"]).optional(),
  thrown_m: z.object({ normal: z.number().positive(), long: z.number().positive() }).optional(),
  mastery: z.string().min(1).max(20).optional(),
  mastery_free: z.literal(true).optional(),
  extra: z.object({ label: zLocalized, damage_dice: z.string().regex(/^\d*d\d+$/, "des dés simples : 1d4") }).optional(),
});
export type ArmeDAptitude = z.infer<typeof zArmeDAptitude>;

export const zModifiersBlockData = z.object({
  modifiers: z.array(zModifier),
  /** V3.1-168 (ADR 0077) : les auras qu'étend la règle (Aura de protection), et ses retouches d'autres règles (Aura étendue). */
  auras: z.array(zAura).optional(),
  patches: z.array(zPatch).optional(),
  /** V4-197 : les armes que donne la règle (Lames psychiques). */
  weapons: z.array(zArmeDAptitude).max(4).optional(),
});
export type ModifiersBlockData = z.infer<typeof zModifiersBlockData>;

// --- triggers (layout: key_values, V3-A2) --------------------------------
// LE MAGASIN DE DECLENCHEURS. Pas de table nouvelle : un declencheur est
// une donnee de regle, donc un BLOC TYPE, exactement comme `modifiers` l'est
// pour le moteur de fiche. Il herite ainsi de tout ce qui existe deja —
// chaine de rulesets, surcharges (`ruleset_overrides`), homebrew,
// traductions, editeur — alors qu'une table `triggers` aurait exige de
// reconstruire chacune de ces quatre choses.
//
// `ruleset_entry_blocks.block_type` est un `text` SANS contrainte CHECK
// (migration 20260729204001) : ajouter un type de bloc ne demande donc
// AUCUNE migration. Verifie avant d'en ecrire une.
export const zTriggersBlockData = z.object({ triggers: z.array(zTrigger) });
export type TriggersBlockData = z.infer<typeof zTriggersBlockData>;

// --- class_basics (layout: key_values, V1-D1) ---------------------------
export const zClassBasicsBlockData = z.object({
  hit_die: z.number().int().positive(),
  saving_throw_proficiencies: z.array(z.string()),
  armor_proficiencies: z.array(z.string()).optional(),
  weapon_proficiencies: z.array(z.string()).optional(),
  tool_proficiencies: z.array(z.string()).optional(),
  /** V3.1-115 (ADR 0046) : prérequis de multiclassage structurés, lus du SRD. */
  multiclass_prerequisites: zMulticlassPrerequisites.optional(),
  /** V3.1-115 : les caractéristiques à privilégier, dans l'ordre (« Répartir pour un clerc »). */
  suggested_abilities: z.array(z.enum(["str", "dex", "con", "int", "wis", "cha"])).optional(),
  /** V3.1-113 (ADR 0045) : `pact` — magie de pacte, réserve séparée. Absent : emplacements ordinaires. */
  spellcasting_kind: z.enum(["slots", "pact"]).optional(),
  /** V3.1-113 : poids dans la table du multiclassé, et l'arrondi de la moitié (2024 : supérieur ; 2014 : inférieur). Absent : ne compte pas. */
  caster_weight: z.object({ fraction: z.enum(["full", "half", "third"]), rounding: z.enum(["up", "down"]) }).optional(),
  /**
   * V4-63, PR 7 : les compétences à choisir à la création (« 2 parmi … »), clés `Skill`.
   * Absent : le moteur lit le choix des données d'origine du SRD (`proficiency_choices`).
   */
  skill_choices: z.object({ count: z.number().int().positive(), options: z.array(z.string()).min(1) }).optional(),
});
export type ClassBasicsBlockData = z.infer<typeof zClassBasicsBlockData>;

// --- spellcasting_progression (layout: key_values, V1-D1) ---------------
// Optionnel : seules les classes qui incantent en ont (pas Guerrier/Barbare
// en base SRD) — jamais dans REQUIRED_BLOCKS pour `class`.
export const zSpellcastingInfoEntry = z.object({ name: z.string(), description: z.string() });
export const zSpellcastingProgressionBlockData = z.object({
  ability: z.string(),
  starts_at_level: z.number().int().positive(),
  info: z.array(zSpellcastingInfoEntry),
});
export type SpellcastingProgressionBlockData = z.infer<typeof zSpellcastingProgressionBlockData>;

// --- subclass_slot (layout: key_values, V1-D1) --------------------------
// A quel niveau et sous quel nom une classe choisit sa sous-classe
// (ex. "Tradition arcanique" au niveau 2 pour le Magicien).
export const zSubclassSlotBlockData = z.object({
  label: z.string(),
  chosen_at_level: z.number().int().positive(),
  options: z.array(zReference).optional(),
});
export type SubclassSlotBlockData = z.infer<typeof zSubclassSlotBlockData>;

// --- background (layout: key_values, V1-D7) -----------------------------
// Donnees mecaniques d'un historique : valeurs de caracteristique, don
// accorde, maitrises, equipement de depart. Le don est une vraie reference
// (`zReference`, kind "rule", categorie SRD "Feats" -> entry_type
// "feature") pour permettre un affichage resolu (nom + description reprise
// de sa propre fiche, cf. resolveFeatDetail dans rules.ts) — c'est le seul
// champ de premier niveau qui pointe vers une fiche existante. Les
// maitrises de competence/outil n'ont PAS d'entree dediee dans ce systeme
// (categorie "Skills" absente de CATEGORY_ENTRY_TYPE, scripts/ingest-srd.ts) :
// simples libelles, meme choix que `class_basics.tool_proficiencies` deja
// en place.
//
// `equipment_options` (V1-D7, sur retour utilisateur — remplace un premier
// jet en texte libre) reprend fidelement la forme du SRD (toujours "choisir
// A ou B", chaque option une liste d'objets + un montant d'or optionnel) :
// chaque objet EST une reference (`kind: "rule"`) des qu'il correspond a une
// vraie fiche Objet/Arme importee (le cas courant, verifie sur les 4
// historiques), pour un rendu en encadres inspire de l'onglet Inventaire de
// la fiche jouable (meme langage visuel, demande explicite) avec liens
// resolus plutot qu'un texte fige. `label` reste toujours rempli en repli
// (jamais de reference : un choix de categorie, ex. "un type de boite de
// jeux" pour le Soldat, qui ne designe aucun objet precis).
export const zBackgroundEquipmentItem = z.object({
  ref: zReference.optional(),
  label: z.string(),
  quantity: z.number().int().positive(),
  // Membres reels d'une categorie SRD ("au choix" — ex. Symbole sacre :
  // Amulette/Embleme/Reliquaire), retour utilisateur V2-G1. Present
  // uniquement quand `ref` est absent (jamais les deux a la fois) : le SRD
  // structure deja `Equipment-Categories[].equipment` comme une vraie liste
  // de fiches Objet/Arme importees, jamais un texte fige seul.
  category_options: z.array(zReference).optional(),
});
export const zBackgroundEquipmentOption = z.object({
  label: z.string(),
  items: z.array(zBackgroundEquipmentItem),
  gold: zQuantity.optional(),
});
export const zBackgroundBlockData = z.object({
  ability_scores: z.array(z.string()).length(3),
  feat: zReference,
  skill_proficiencies: z.array(z.string()),
  tool_proficiency: z.string().optional(),
  equipment_options: z.array(zBackgroundEquipmentOption).min(1),
});
export type BackgroundEquipmentItem = z.infer<typeof zBackgroundEquipmentItem>;
export type BackgroundEquipmentOption = z.infer<typeof zBackgroundEquipmentOption>;
export type BackgroundBlockData = z.infer<typeof zBackgroundBlockData>;

// --- condition_effects (layout: key_values, V1-D7) ----------------------
// Effets d'une condition (ex. Neutralisé, Vitesse 0 pour Agrippé), un
// nom + un texte par effet — meme forme que `traits` (aptitudes de
// monstre), mais type distinct plutot que reutilise (sur retour explicite
// de l'utilisateur : un futur formulaire MJ "creer une condition" doit
// rester nomme comme tel, pas comme "creer des aptitudes"). Toujours
// requis (REQUIRED_BLOCKS.condition) : une condition sans aucun effet
// n'a pas de sens, contrairement aux aptitudes de monstre qui sont
// legitimement absentes pour beaucoup de creatures.
export const zConditionEffectEntry = z.object({ name: z.string(), description: z.string() });
export const zConditionEffectsBlockData = z.object({
  effects: z.array(zConditionEffectEntry),
  /**
   * V4-56 : l'état en briques communes — un effet qui dure (`zDurableEffect`,
   * V4-105 : états inclus, restrictions D8, jets subis D9, lien à la source D10).
   * Absent : l'état n'est que décrit (Assourdi, Épuisement : `ETATS_EN_ATTENTE`).
   */
  effect: zDurableEffect.optional(),
});
export type ConditionEffectsBlockData = z.infer<typeof zConditionEffectsBlockData>;

// --- subclass_features (version 2 : V4-57, ADR 0155) ---------------------
// Les aptitudes d'une sous-classe, par niveau de CLASSE : des renvois vers
// des fiches `feature`, exactement comme la colonne `features` de
// `class_progression`. Le nom, le texte et la mécanique (modificateurs,
// choix, sorts accordés, ressources, activations, déclencheurs) vivent sur
// la fiche de l'aptitude, jamais ici : une seule fiche par aptitude, que la
// sous-classe vienne du SRD, du contenu personnel ou d'une création maison.
// Version 1 (V1-D7 à V4-56) : les aptitudes en ligne, `{name, level,
// description, modifiers?, spells?, grants?}` ; relue par
// `subclassFeaturesV1ToV2` (`src/core/rules/subclass.ts`).
export const zSubclassFeatureRef = z.object({
  /** Clé de la fiche `feature`. */
  feature: z.string().min(1),
  /** Niveau de classe où la sous-classe l'accorde. */
  level: z.number().int().min(1).max(20),
});
/**
 * V4-57 — une colonne propre (dés de supériorité, dés psioniques) : même
 * forme que les colonnes chiffrées de `class_progression`. Une ressource la
 * lit par `column.<clé>` comme une colonne de sa classe ; `kind: "die"` dit
 * que la valeur est le nombre de faces d'un dé (8 : « d8 »).
 */
export const zSubclassColumn = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]*$/, "clé en snake_case"),
  label: zLocalized,
  kind: z.enum(["value", "die"]),
});
export const zSubclassFeaturesBlockData = z
  .object({
    features: z.array(zSubclassFeatureRef).min(1),
    columns: z.array(zSubclassColumn).optional(),
    /** Une ligne par niveau de classe où une colonne change ; la dernière atteinte vaut. */
    rows: z.array(z.object({ level: z.number().int().min(1).max(20), values: z.record(z.string(), z.number()) })).optional(),
  })
  .superRefine((d, ctx) => {
    const cles = new Set((d.columns ?? []).map((c) => c.key));
    (d.rows ?? []).forEach((r, i) => {
      for (const k of Object.keys(r.values)) if (!cles.has(k)) ctx.addIssue({ code: "custom", path: ["rows", i, "values", k], message: "colonne inconnue" });
    });
  });
export type SubclassFeatureRef = z.infer<typeof zSubclassFeatureRef>;
export type SubclassColumn = z.infer<typeof zSubclassColumn>;
export type SubclassFeaturesBlockData = z.infer<typeof zSubclassFeaturesBlockData>;

// --- granted_spells (V4-57, ADR 0155) -------------------------------------
// Les sorts qu'une fiche accorde d'office, par niveau : les sorts toujours
// préparés d'un domaine, d'un serment ou d'un cercle, ou les sorts fixes
// d'un don. `at_level` est le niveau de la CLASSE qui accorde la fiche
// (aptitude de classe ou de sous-classe), le niveau du personnage sinon
// (don, trait). Un sort choisi n'est pas ici : c'est un choix (`choices`).
export const zGrantedSpellsBlockData = z.object({ spells: z.array(zGrantedSpell).min(1) });
export type GrantedSpellsBlockData = z.infer<typeof zGrantedSpellsBlockData>;

// --- subclass_spellcasting (V3.1-206) -----------------------------------
// Une sous-classe qui donne l'incantation à une classe qui ne l'a pas
// (Arnaqueur arcanique, Chevalier occulte) : caractéristique, poids dans la
// table du multiclassé (2024 : le tiers, arrondi à l'inférieur), et sa propre
// table d'emplacements par niveau de CLASSE. `counts[i]` : les emplacements du
// niveau i + 1, comme une ligne de `multiclass_spell_slots`. Seules les lignes
// qui changent ont à figurer : la dernière atteinte vaut.
export const zSubclassSpellcastingBlockData = z.object({
  ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]),
  caster_weight: z.object({ fraction: z.enum(["full", "half", "third"]), rounding: z.enum(["up", "down"]) }),
  /** V3.1-211 : la liste de sorts où choisir (clé de classe : « wizard » pour l'Arnaqueur arcanique). Absente : rien à choisir. */
  spell_list: z.string().min(1).optional(),
  slots: z
    .array(
      z.object({
        level: z.number().int().min(1).max(20),
        counts: z.array(z.number().int().nonnegative()).max(9),
        /** V3.1-211 : sorts mineurs et sorts préparés à ce niveau ; absents : ceux de la ligne d'avant. */
        cantrips: z.number().int().nonnegative().optional(),
        prepared: z.number().int().nonnegative().optional(),
      })
    )
    .refine((rows) => new Set(rows.map((r) => r.level)).size === rows.length, { message: "Deux lignes pour le même niveau." }),
});
export type SubclassSpellcastingBlockData = z.infer<typeof zSubclassSpellcastingBlockData>;

// --- forced_save_failures (V3.1-207) ------------------------------------
// « Une créature Charmée par vous rate automatiquement son jet de sauvegarde
// contre toute injonction que vous lancez » : des sorts (clés), l'état que
// porte la cible, et s'il doit venir de la lanceuse. Porté par la fiche de
// l'aptitude ; le moteur le lit quand la lanceuse impose une sauvegarde.
// V3.1-191 : la règle s'élargit (Embuscade magique) — `outcome` : échec d'office
// (défaut, les règles déjà écrites) ou désavantage ; la condition porte sur la
// cible (`target_condition`, « par vous » avec `imposed_by_caster`) ou sur la
// lanceuse (`caster_condition`) ; sans `spells`, tous les sorts de la lanceuse.
export const zForcedSaveFailuresBlockData = z.object({
  failures: z.array(
    z
      .object({
        spells: z.array(z.string().min(1)).min(1).optional(),
        target_condition: z.string().min(1).optional(),
        caster_condition: z.string().min(1).optional(),
        imposed_by_caster: z.boolean(),
        /** V4-105 : la même forme que les sauvegardes changées d'office d'un état (brique D9, `SAVE_OUTCOMES`). */
        outcome: z.enum(SAVE_OUTCOMES).optional(),
        /** V4-197 (Adversité diminuée) : la lanceuse porte cet effet qui dure (son `id` : une forme prise par action). */
        caster_effect: z.string().min(1).optional(),
        /** V4-197 : la cible, une adversaire, se tient dans l'aura de cette règle de la lanceuse (retouches comprises). */
        within_own_aura: z.string().min(1).optional(),
        /** V4-197 : vaut aussi contre les options de Conduit divin (une activation qui dépense `channel-divinity`). */
        channel_divinity: z.literal(true).optional(),
        /** V4-197 (Fragilisation occulte) : la cible porte cet effet qui dure (son `id`), posé par la lanceuse. */
        target_effect: z.string().min(1).optional(),
        /**
         * V4-197 (Auréole) : seulement contre un sort qui inflige l'un de ces types de dégâts. Avec `channel_divinity`,
         * `spells` nomme alors les activations de Conduit divin visées (Radiance de l'aube).
         */
        spell_damage_types: z.array(z.string().min(1)).min(1).max(13).optional(),
        /**
         * V4-197 (Embuscade magique, « pendant ce tour ») : l'état de la lanceuse (`caster_condition`) se lit au lancer et
         * tient pour les sauvegardes suivantes contre ce sort pendant ce tour, même si le sort l'a fait tomber.
         */
        for_the_turn: z.literal(true).optional(),
      })
      .refine((r) => r.target_condition !== undefined || r.caster_condition !== undefined || r.caster_effect !== undefined || r.within_own_aura !== undefined || r.target_effect !== undefined, {
        message: "Une condition est requise : un état ou un effet de la cible, un état ou un effet de la lanceuse, ou son aura.",
      })
  ),
});
export type ForcedSaveFailuresBlockData = z.infer<typeof zForcedSaveFailuresBlockData>;

// --- language (layout: chips, V4-420) -----------------------------------
/** Une langue du jeu de règles : `species`, l'espèce qui la parle entre soi ; `rare`, personne ne la parle entre soi, elle s'apprend. */
export const zLanguageBlockData = z.object({ rare: z.boolean().optional(), species: z.string().min(1).max(120).optional() });
export type LanguageBlockData = z.infer<typeof zLanguageBlockData>;

// --- skill (layout: chips, V5-20 à V5-22, ADR 0221) ---------------------
/** Les quatre compétences de fond : Vigueur, Réflexes, Volonté, Puissance (specs/regles-sans-classes.md §2.4). */
export const SKILL_CORES = ["vigor", "reflexes", "will", "power"] as const;
export type SkillCore = (typeof SKILL_CORES)[number];
/** `channeling` (V5-30) : elle tient la réserve de magie que déclare le bloc `resources` de sa fiche, quand la magie vient du monde. `faith` (V5-34) : la Ferveur. `pact` (V5-35) : le Lien de Pacte. */
export const ROLES_DE_COMPETENCE = ["shield", "armor", "unarmed", "channeling", "faith", "pact"] as const;
const zCle = z.string().min(1).max(120);
/**
 * Une technique : une aptitude du ruleset, citée par sa clé, jamais recopiée (règle 18). `tiers` dit à quels niveaux de
 * la compétence elle vaut, et le niveau de classe que ses formules lisent alors (« 1d6 tous les deux niveaux »).
 */
const zTechnique = z.object({
  feature: zCle,
  tiers: z
    .array(z.object({ level: z.number().int().min(1).max(100), class_level: z.number().int().min(1).max(20), columns: z.record(zCle, z.number().finite()).optional() }))
    .min(1)
    .max(20),
});
/**
 * Une compétence du ruleset. `core` : elle est l'une des quatre de fond ; `trains` : la compétence de fond qui reçoit un
 * quart de ses heures. `checks` : les tests du SRD qu'elle couvre ; `weapons` : les armes de son groupe.
 */
export const zSkillBlockData = z.object({
  family: zCle,
  core: z.enum(SKILL_CORES).optional(),
  trains: z.enum(SKILL_CORES).optional(),
  checks: z.array(z.enum(SKILLS)).max(18).optional(),
  weapons: z.array(zCle).max(100).optional(),
  roles: z.array(z.enum(ROLES_DE_COMPETENCE)).max(5).optional(),
  /** Le niveau au-delà duquel un livre n'apprend plus rien (les armes, le corps : 3). */
  book_max: z.number().int().min(0).max(100).optional(),
  techniques: z.array(zTechnique).max(40).optional(),
  /** V5-47 : les débuts des métiers qui en vivent (« forger »), comme sur une origine. */
  trades: z.array(z.string().min(2).max(40)).max(40).optional(),
  /** V5-50 : les outils (clés du SRD) qu'elle apprend à employer : son niveau s'ajoute au test, et elle permet de fabriquer avec. */
  tools: z.array(zCle).max(40).optional(),
  /** V5-31 : ce qu'elle apporte à la magie composée : un élément, une intention, ou le puits. */
  magic: zMagieDeCompetence.optional(),
});
export type SkillBlockData = z.infer<typeof zSkillBlockData>;

// --- species_traits (layout: key_values, V1-D7) --------------------------
// Traits d'une espece, ou d'une sous-espece (ascendance/lignee/heritage
// choisis au sein d'une espece, ex. "Ascendance draconique (Noir)") : la
// 5.2.1 ne porte pas d'entry_type distinct pour les secondes, contrairement
// a Classe/Sous-classe — seule la presence de `source_raw.species` (lue
// cote service, RuleEntrySummary.parentSpeciesKey) les distingue. Chaque
// trait EST une reference (`kind: "rule"`, categorie SRD "Traits" ->
// entry_type "feature", meme fiche que celles deja utilisees par les
// monstres) plutot qu'un nom+texte duplique : resolu a la lecture
// (ResolvedSpeciesTraitsBlockData, rules.ts), meme motif que
// `weapon.properties`. `creature_type`/`sizes`/`speed`/`lifespan` optionnels :
// absents pour une sous-espece (elle n'a pas sa propre taille/vitesse/
// esperance de vie, juste des traits supplementaires).
//
// `sizes` (V1-D7, retour utilisateur : "certaines especes peuvent avoir
// plusieurs tailles possibles, ex. Humain") — tableau plutot qu'un champ
// unique : Humain et Tieffelin ont chacun le choix entre Moyenne et Petite
// (texte officiel verifie dans srd-5.2.1-fr.txt, ex. Humain : « M (moyenne,
// entre 1,20 m et 2,10 m) ou P (petite, de 60 cm a 1,20 m) »). `range` vient
// exclusivement du texte source francais (jamais du JSON anglais source,
// verifie incomplet sur ce point precis : `Species.human.size` n'y vaut que
// "Medium", sans le second choix pourtant present dans le texte officiel).
//
// `lifespan` (V1-D7, retour utilisateur) — absent du SRD (aucune mention
// d'esperance de vie dans le texte officiel des deux editions, verifie) :
// valeurs de reference fournies directement par l'utilisateur, jamais
// "official_srd" comme le reste de ce bloc — memes valeurs mixtes officiel/
// invente qu'un `background` (feat officiel + lore invente sur la meme ligne
// de traduction).
// `size` (V4-58) : la taille lue par le moteur ; absente, le moteur lit le libellé (« Medium », « Petite »).
export const zSpeciesSizeOption = z.object({ label: z.string(), range: z.string().optional(), size: z.enum(TAILLES).optional() });
export const zSpeciesTraitsBlockData = z.object({
  /**
   * V4-58 : une fiche de lignage (Drow, Gnome des roches, Ancêtre draconique
   * rouge) nomme son espèce ; le personnage qui la choisit reçoit les traits
   * de l'espèce puis les siens, et la taille ou la vitesse de l'espèce quand
   * la fiche n'en dit pas.
   */
  lineage_of: zReference.optional(),
  creature_type: z.string().optional(),
  sizes: z.array(zSpeciesSizeOption).optional(),
  speed: zQuantity.optional(),
  lifespan: z.string().optional(),
  /** V4-41 : l'âge adulte, en années ; absent, un cinquième de la vie. */
  adult_age: z.number().int().min(1).max(5_000).optional(),
  /** V4-387 : ce que ses naissances ont de particulier ; absent, rien. */
  births: z.enum(FACONS_DE_NAITRE).optional(),
  traits: z.array(zReference),
  /** V5-25 : les dons et les tares de l'espèce, par leur clé, hors du budget de naissance. Lus sans classe seulement. */
  gifts: z.array(z.string().min(1).max(120)).max(20).optional(),
});
export type SpeciesTraitsBlockData = z.infer<typeof zSpeciesTraitsBlockData>;

// --- class_equipment (layout: key_values, V2-G1) ------------------------
// Equipement de depart d'une classe (retour utilisateur : "il manque les
// objets de depart dans la fiche de regle des classes", point 9 de la
// passe V2-G1) — le SRD porte deux champs distincts, contrairement a un
// historique qui n'a qu'un unique choix "A ou B" :
//
//   - `fixed` (`starting_equipment`) : objets TOUJOURS accordes, sans
//     choix (ex. le Grimoire du Magicien). Absent pour une classe qui n'a
//     que des choix (verifie : le Magicien 2024 n'a AUCUN `starting_equipment`,
//     seulement des `starting_equipment_options`).
//   - `choices` (`starting_equipment_options`) : plusieurs choix
//     INDEPENDANTS l'un de l'autre (ex. Magicien 2014 : "baton de combat OU
//     dague", PUIS separement "besace a composants OU focaliseur", PUIS
//     "sac d'erudit OU sac d'explorateur" — trois choix, pas un seul).
//     Chaque choix reutilise `zBackgroundEquipmentOption` (memes objets,
//     memes references resolues, meme `gold` optionnel) : un choix de
//     classe n'est jamais qu'un historique avec un nombre d'options
//     different, la meme forme suffit sans variante.
export const zClassEquipmentChoice = z.object({ options: z.array(zBackgroundEquipmentOption).min(1) });
export const zClassEquipmentBlockData = z.object({
  fixed: z.array(zBackgroundEquipmentItem),
  choices: z.array(zClassEquipmentChoice),
});
export type ClassEquipmentChoice = z.infer<typeof zClassEquipmentChoice>;
export type ClassEquipmentBlockData = z.infer<typeof zClassEquipmentBlockData>;

// --- currency_system (V3.1-217, ADR 0102) ---------------------------------
// Les pièces d'un monde : clé (une des cinq SRD, ou maison en snake_case),
// libellé, valeur en pièces de cuivre, rôle (courante ou réserve), et l'ordre
// de casse des réserves. Sans ce bloc, le système par défaut du noyau
// (`DEFAULT_CURRENCY_SYSTEM`) s'applique.
export const zCurrencyCoin = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]*$/, "clé en snake_case"),
  label: z.object({ fr: z.string().min(1), en: z.string().min(1) }),
  value_cp: z.number().int().positive(),
  role: z.enum(["common", "reserve"]),
});
export const zCurrencySystemBlockData = z
  .object({
    coins: z.array(zCurrencyCoin).min(1),
    break_order: z.array(z.string()),
  })
  .superRefine((sys, ctx) => {
    const keys = sys.coins.map((c) => c.key);
    if (new Set(keys).size !== keys.length) ctx.addIssue({ code: "custom", path: ["coins"], message: "deux pièces portent la même clé" });
    if (!sys.coins.some((c) => c.role === "common")) ctx.addIssue({ code: "custom", path: ["coins"], message: "il faut au moins une pièce courante" });
    if (!sys.coins.some((c) => c.role === "common" && c.value_cp === 1)) ctx.addIssue({ code: "custom", path: ["coins"], message: "il faut une pièce courante de valeur 1 pour rendre la monnaie" });
    const reserves = new Set(sys.coins.filter((c) => c.role === "reserve").map((c) => c.key));
    sys.break_order.forEach((k, i) => {
      if (!reserves.has(k)) ctx.addIssue({ code: "custom", path: ["break_order", i], message: "l'ordre de casse ne cite que des réserves" });
    });
    if (new Set(sys.break_order).size !== sys.break_order.length) ctx.addIssue({ code: "custom", path: ["break_order"], message: "une réserve citée deux fois" });
  });
export type CurrencySystemBlockData = z.infer<typeof zCurrencySystemBlockData>;

// --- Enveloppe commune (specs/regles-blocs.md §2) -----------------------
export const zBlockDisplay = z.object({
  label: z.string(),
  layout: z.enum(["key_values", "progression_table", "formula_list", "prose", "chips", "table"]),
  collapsed: z.boolean().optional(),
});

const DATA_SCHEMA_BY_BLOCK_TYPE = {
  description: zDescriptionBlockData,
  spell_casting: zSpellCastingBlockData,
  effects: zEffectsBlockData,
  scaling: zScalingBlockData,
  class_progression: zClassProgressionBlockData,
  custom_table: zCustomTableBlockData,
  weapon: zWeaponBlockData,
  armor: zArmorBlockData,
  item_properties: zItemPropertiesBlockData,
  charges: zChargesBlockData,
  stat_block: zStatBlockBlockData,
  traits: zTraitsBlockData,
  actions: zActionsBlockData,
  legendary_actions: zLegendaryActionsBlockData,
  prerequisites: zPrerequisitesBlockData,
  class_basics: zClassBasicsBlockData,
  spellcasting_progression: zSpellcastingProgressionBlockData,
  subclass_slot: zSubclassSlotBlockData,
  background: zBackgroundBlockData,
  condition_effects: zConditionEffectsBlockData,
  subclass_features: zSubclassFeaturesBlockData,
  granted_spells: zGrantedSpellsBlockData,
  subclass_spellcasting: zSubclassSpellcastingBlockData,
  forced_save_failures: zForcedSaveFailuresBlockData,
  species_traits: zSpeciesTraitsBlockData,
  class_equipment: zClassEquipmentBlockData,
  modifiers: zModifiersBlockData,
  triggers: zTriggersBlockData,
  character_rules: zCharacterRulesBlockData,
  choices: zChoicesBlockData,
  resources: zRuleResourcesBlockData,
  activation: zActivationBlockData,
  roll_options: zRollOptionsBlockData,
  coverage: zCoverageBlockData,
  currency_system: zCurrencySystemBlockData,
  feat: zFeatBlockData,
  substance: zSubstanceBlockData,
  dependence: zDependenceBlockData,
  language: zLanguageBlockData,
  skill: zSkillBlockData,
  gift: zGiftBlockData,
  origin: zOriginBlockData,
  creature_template: zCreatureTemplateBlockData,
} satisfies Record<BlockType, z.ZodTypeAny>;

/** Registre : le moteur demande le schema Zod d'un block_type et recoit une forme garantie. */
/**
 * `undefined` quand le type n'est pas au catalogue. La signature le DIT
 * plutot que de le cacher : un `block_type` venu de la base n'est qu'une
 * chaine, et le caster en `BlockType` faisait mentir le typage — jusqu'a ce
 * qu'un `.parse` de `undefined` fasse tomber la resolution de toute la
 * fiche sur un message incomprehensible (constate le 21 septembre 2026, sur
 * une surcharge `add_block` sans `block_type`).
 *
 * Un appelant qui doit TOLERER l'inconnu passe par `isBlockType` et ecarte
 * le bloc en le signalant. Un appelant pour qui l'inconnu est une faute
 * utilise `validateBlockData`, qui leve une erreur nommant le type.
 */
export function dataSchemaForBlockType(blockType: BlockType): z.ZodTypeAny | undefined {
  return DATA_SCHEMA_BY_BLOCK_TYPE[blockType];
}

/**
 * Valide la donnee d'un bloc dont le type vient de la BASE ou d'un import —
 * donc d'une simple chaine, jamais d'un type TypeScript.
 *
 * Rend un resultat plutot que de lever : les deux chemins de resolution
 * d'une fiche doivent pouvoir ecarter UN bloc fautif en le signalant, sans
 * faire tomber l'entree entiere. Fonction pure, d'ou sa presence ici : la
 * meme decision se prenait a deux endroits de `rules.ts`, et un seul des
 * deux aurait fini par diverger.
 */
export function parseBlockData(
  blockType: string,
  data: unknown,
  /** V4-61 (ADR 0152 §7) : la version écrite en base ; la donnée est relue jusqu'à la version courante avant d'être validée. */
  schemaVersion = 1
): { ok: true; blockType: BlockType; data: unknown } | { ok: false; reason: string } {
  if (!isBlockType(blockType)) return { ok: false, reason: "type de bloc inconnu" };
  const relu = upgradeBlockData(blockType, schemaVersion, data);
  if (!relu.ok) return { ok: false, reason: relu.reason };
  const parsed = dataSchemaForBlockType(blockType)!.safeParse(relu.data);
  if (parsed.success) return { ok: true, blockType, data: parsed.data };
  return {
    ok: false,
    reason: parsed.error.issues.map((i) => `${i.path.join(".") || "(racine)"} : ${i.message}`).join(" ; "),
  };
}

/** Garde de type pour un `block_type` venu de la base ou d'un import (bloc de regle). */
export function isBlockType(value: string): value is BlockType {
  return Object.prototype.hasOwnProperty.call(DATA_SCHEMA_BY_BLOCK_TYPE, value);
}

export function validateBlockData(blockType: BlockType, data: unknown) {
  const schema = dataSchemaForBlockType(blockType);
  if (!schema) throw new Error(`Type de bloc inconnu : "${blockType}".`);
  return schema.parse(data);
}
