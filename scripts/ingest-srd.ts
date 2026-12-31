// Import du SRD (P0-08) : charge data/srd/srd-2014.json et data/srd/srd-2024.json vers
// rulesets + ruleset_entries + ruleset_entry_blocks, sur le projet
// Supabase configure par NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY.
//
// Lancement : npm run ingest:srd
//
// Le contournement du verrou is_official_base est explicite et localise
// dans les fonctions Postgres app.import_upsert_ruleset / app.import_srd_entries
// (migration 20260730180001, renvois derives ajoutes en 20260802110001) et
// app.import_prune_stale_entries (migration 20260802100001) : ce script ne
// fait jamais de set_config lui-meme, il appelle des RPC qui l'encapsulent.

import { readFileSync } from "node:fs";
import { valeurDeClasseDArmure } from "../lib/import/classeDArmure";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  type BackgroundEquipmentItem,
  type BackgroundEquipmentOption,
  type BlockType,
  type EntryType,
  validateBlockData,
} from "../src/core/schemas/rule-blocks";
import { parseFormula } from "../src/core/formula";
import { effectsV1ToV2, spellCastingV1ToV2, zEffectsV1, zSpellCastingV1 } from "../src/core/rules/spellForm";
import { carteDuSort } from "../src/core/rules/carteDuSort";
import { zEffectsBlockData, zSpellCastingBlockData } from "../src/core/schemas/rule-blocks/spellBlocks";
import { zEffectArea } from "../src/core/schemas/rule-blocks/effectVocabulary";
import { FEAT_CATEGORIES, parsePrerequisiteText, type Prerequisite } from "../src/core/schemas/rule-blocks/featBlocks";
import { ABILITIES, type Ability } from "../src/core/rules/abilities";
import { attunementByFromSrd } from "../src/core/rules/objetQuiLance";
import { SRD_CONDITION_EFFECTS } from "../src/core/rules/etats";
import type { FormulaNode } from "../src/core/formula/ast";
import { actionJouee, idDeCreature, jeuDesChamps, jeuDuTexte, usageDesChamps } from "../src/core/rules/actionDeCreature";
import { usageDuNom } from "../src/core/rules/creatureRecharge";
import { ajouterActionsTraduites, type EntreeTraduite } from "../src/core/rules/traductionCreature";
import { vitessesDuTexte } from "../src/core/rules/vitessesCreature";
import type { CreatureActionCost, CreatureSpellcasting } from "../src/core/schemas/rule-blocks/creatureBlocks";
import type { ActionEntry } from "../src/core/schemas/rule-blocks/blocks";
import { extractDerivedRefs, type DerivedRef } from "../src/core/rules/refs";
import {
  mapClassCore,
  mapMulticlassPrerequisites,
  mapSuggestedAbilities,
  orderFromStandardArray,
  parseArmorData,
  parseItemCost,
  parseItemWeight,
  parseWeaponData,
  srdHealing,
} from "../src/core/rules/srdMapping";

interface ConversionFailure {
  rulesetFile: string;
  category: string;
  entryKey: string;
  entryName: string;
  message: string;
}


/**
 * Fiches officielles ecrites par un script d'auteur a part, jamais par ce
 * fichier : protegees de l'elagage. Ces scripts reecrivent aussi des blocs
 * que l'import recree ; ils se rejouent donc apres chaque import (rappel
 * affiche en fin de script).
 */
/**
 * V3.1-173 : `--only=Skills,Conditions` n'importe que ces catégories. Rien
 * d'autre n'est écrit : ni la fiche des règles de personnage, ni la purge
 * des fiches obsolètes (elle supprimerait tout ce qui n'est pas dans le lot).
 * Sert à ajouter une catégorie sans réécrire tout le SRD contre la vraie base.
 */
const ONLY_CATEGORIES: Set<string> | null = (() => {
  const arg = process.argv.find((a) => a.startsWith("--only="));
  return arg ? new Set(arg.slice("--only=".length).split(",").map((c) => c.trim()).filter(Boolean)) : null;
})();

const CLES_ECRITES_HORS_IMPORT = ["encounter-budget", "commerce", "lifestyle-expenses"];
const SCRIPTS_A_REJOUER = [
  "scripts/write-encounter-budget-2024.ts",
  "scripts/write-commerce-2024.ts",
  "scripts/write-lifestyle-expenses-2024.ts",
];
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  throw new Error(
    "NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent etre definies (voir .env.local)."
  );
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// --------------------------------------------------------------------
// Types minimaux des donnees SRD brutes utilisees par ce script (le reste
// des champs traverse tel quel vers le bloc custom_table).
// --------------------------------------------------------------------

type SrdRecord = Record<string, unknown>;

interface EntryBlock {
  block_type: BlockType;
  display: { label: string; layout: string; collapsed?: boolean };
  data: unknown;
  display_order?: number;
}

interface TransformedEntry {
  entry_key: string;
  entry_type: EntryType;
  ai_digest: string;
  source_attribution: string;
  // Objet JSON source integral (specs/outils-mj.md §1) : le generateur de
  // rencontres et le suivi d'initiative (V2) auront besoin de champs (CR,
  // XP, CA, PV...) non encore transformes en blocs. Le garder maintenant
  // evite un reimport complet le jour ou on en a besoin.
  source_raw: SrdRecord;
  blocks: EntryBlock[];
  // Renvois derives de la structure des blocs (V1-A3, SCHEMA.md §9.3) —
  // recalcules a chaque import, jamais les renvois `declared` (voir
  // app.import_srd_entries, migration 20260802110001).
  refs: DerivedRef[];
}

interface SrdVersionConfig {
  file: string;
  baseSystem: "dnd_srd_51" | "dnd_srd_52";
  rulesetName: string;
  sourceAttribution: string;
  /**
   * srd-2024.json n'est pas un document autonome : c'est un jeu de
   * modifications/ajouts par rapport a 2014 (indique par l'utilisateur,
   * confirme par les donnees — pas de categorie "Spells" du tout, "Monsters"
   * reduit a 3 entrees). Quand ce champ est present, le jeu de donnees
   * complet est reconstruit en partant de `file` de base et en appliquant
   * les entrees de ce fichier par-dessus, index par index (voir
   * buildMergedDataset).
   */
  mergeWithBaseFile?: string;
}

const SRD_VERSIONS: SrdVersionConfig[] = [
  {
    file: "data/srd/srd-2014.json",
    baseSystem: "dnd_srd_51",
    rulesetName: "SRD 5.1 (2014)",
    sourceAttribution: "SRD 5.1",
  },
  {
    file: "data/srd/srd-2024.json",
    baseSystem: "dnd_srd_52",
    rulesetName: "SRD 5.2.1 (2024)",
    sourceAttribution: "SRD 5.2.1",
    mergeWithBaseFile: "data/srd/srd-2014.json",
  },
];

/**
 * Categories renommees entre 2014 et 2024 : meme concept, cle differente.
 * Utilise pour aligner les deux jeux de donnees lors de la fusion.
 */
const CATEGORY_RENAMES_2014_TO_2024: Record<string, string> = {
  Races: "Species",
  Subraces: "Subspecies",
};

/**
 * Index 2014 (categorie cible post-renommage -> index) a exclure de la base
 * avant fusion : mergeByIndex ne peut reconnaitre un remplacement que si les
 * DEUX jeux de donnees partagent le meme `index` (ex. cloaker/cloaker). Sans
 * cette exclusion, un concept consolide ou retire en 2024 reste visible sous
 * ruleset 5.2.1 avec sa mecanique 2014 — silencieusement, la meme classe de
 * bug a chaque fois. Chaque entree ci-dessous verifiee mot pour mot dans
 * data/srd/fr-source/srd-5.2.1-fr.txt avant d'etre ajoutee, jamais une
 * famille exclue en bloc sur la seule absence de surcharge 2024 (V1-D3b,
 * dix-septieme passe : une premiere tentative d'exclure "toutes les
 * Invocations occultes" a ete corrigee a temps — 25 des ~40 avaient en fait
 * deja un nom francais verifie, preuve qu'elles existent bien en 2024 sous
 * un sous-titre propre, seule une partie du catalogue avait ete verifiee
 * absente lors d'une passe anterieure).
 */
const SUPERSEDED_2014_INDICES: Record<string, Set<string>> = {
  // V1-D3b sixieme passe : lignages d'espece.
  //  - high-elf / rock-gnome : doublon confirme, le contenu 2024 existe bel
  //    et bien mais sous elven-lineage-high-elf / gnomish-lineage-rock-gnome.
  //  - half-elf / half-orc / hill-dwarf / lightfoot-halfling : aucun
  //    equivalent 2024 sous quelque cle que ce soit (retrait de contenu
  //    confirme par lecture directe du chapitre Especes, ligne 8291-8438 :
  //    Halfelin et Nain n'ont plus de table de sous-lignage, Demi-elfe/
  //    Demi-orc n'apparaissent nulle part).
  Species: new Set(["half-elf", "half-orc"]),
  Subspecies: new Set(["high-elf", "rock-gnome", "hill-dwarf", "lightfoot-halfling"]),
  // V1-D3b dix-septieme passe : aptitudes consolidees en une seule fiche
  // generique en 2024 (verifie par lecture directe du chapitre de classe
  // concerne, jamais par la seule absence de surcharge) ou par famille dont
  // le mecanisme par couleur a disparu (Sorcellerie draconique 2024, deja
  // confirme au point 10 neuvieme passe).
  Features: new Set([
    "bardic-inspiration-d6", "bardic-inspiration-d8", "bardic-inspiration-d10", "bardic-inspiration-d12",
    "channel-divinity-1-rest", "channel-divinity-2-rest", "channel-divinity-3-rest",
    "destroy-undead-cr-1-2-or-below", "destroy-undead-cr-1-or-below", "destroy-undead-cr-2-or-below",
    "destroy-undead-cr-3-or-below", "destroy-undead-cr-4-or-below",
    "natural-explorer-1-terrain-type", "natural-explorer-2-terrain-types", "natural-explorer-3-terrain-types",
    "brutal-critical-1-die", "brutal-critical-2-dice", "brutal-critical-3-dice",
    "song-of-rest-d6", "song-of-rest-d8", "song-of-rest-d10", "song-of-rest-d12",
    "dragon-ancestor",
    "dragon-ancestor-black---acid-damage", "dragon-ancestor-blue---lightning-damage",
    "dragon-ancestor-brass---fire-damage", "dragon-ancestor-bronze---lightning-damage",
    "dragon-ancestor-copper---acid-damage", "dragon-ancestor-gold---fire-damage",
    "dragon-ancestor-green---poison-damage", "dragon-ancestor-red---fire-damage",
    "dragon-ancestor-silver---cold-damage", "dragon-ancestor-white---cold-damage",
    // V4-69 : les fiches d'aptitude de classe 2014 que la fusion n'avait pas remplacees
    // (la cle 2024 differe : `rage` contre `barbarian-rage`). Chacune a ete classee
    // doublon ou retiree, verifiee contre data/srd/fr-source/srd-5.2.1-fr.txt et
    // le jeu 2024 ; le tableau est dans docs/audit/2026-12-09-fiches-2014-triees.md.
    // Ne figurent PAS ici les 29 options gardees (metamagie, invocations occultes,
    // pactes) : elles existent en 2024, leur texte 2014 est a reecrire en V4-57.
    // V4-136 : les invocations et pactes 2014 gardés jusqu'ici, remplacés par les Manifestations
    // occultes 2024 sous les mêmes clés (data/srd/invocations-2024.json, catégorie Feats).
    "eldritch-invocation-agonizing-blast", "eldritch-invocation-armor-of-shadows", "eldritch-invocation-ascendant-step",
    "eldritch-invocation-devils-sight", "eldritch-invocation-eldritch-spear", "eldritch-invocation-fiendish-vigor",
    "eldritch-invocation-gaze-of-two-minds", "eldritch-invocation-lifedrinker", "eldritch-invocation-mask-of-many-faces",
    "eldritch-invocation-master-of-myriad-forms", "eldritch-invocation-misty-visions", "eldritch-invocation-one-with-shadows",
    "eldritch-invocation-otherworldly-leap", "eldritch-invocation-repelling-blast", "eldritch-invocation-thirsting-blade",
    "eldritch-invocation-visions-of-distant-realms", "eldritch-invocation-whispers-of-the-grave", "eldritch-invocation-witch-sight",
    "pact-of-the-blade", "pact-of-the-chain", "pact-of-the-tome",
    // barbarian
    "barbarian-ability-score-improvement-1", "barbarian-ability-score-improvement-2",
    "barbarian-ability-score-improvement-3", "barbarian-ability-score-improvement-4",
    "barbarian-ability-score-improvement-5", "danger-sense", "fast-movement", "feral-instinct", "frenzy",
    "indomitable-might", "intimidating-presence", "mindless-rage", "persistent-rage", "primal-champion",
    "primal-path", "primal-path-improvement-1", "primal-path-improvement-2", "primal-path-improvement-3",
    "rage", "reckless-attack", "relentless-rage", "retaliation",
    // bard
    "additional-magical-secrets", "bard-ability-score-improvement-1", "bard-ability-score-improvement-2",
    "bard-ability-score-improvement-3", "bard-ability-score-improvement-4",
    "bard-ability-score-improvement-5", "bard-college", "bard-college-improvement-1",
    "bard-college-improvement-2", "bard-expertise-1", "bard-expertise-2", "bonus-proficiencies",
    "countercharm", "cutting-words", "font-of-inspiration", "jack-of-all-trades", "magical-secrets-1",
    "magical-secrets-2", "magical-secrets-3", "peerless-skill", "spellcasting-bard", "superior-inspiration",
    // cleric
    "blessed-healer", "bonus-proficiency", "channel-divinity-preserve-life", "channel-divinity-turn-undead",
    "cleric-ability-score-improvement-1", "cleric-ability-score-improvement-2",
    "cleric-ability-score-improvement-3", "cleric-ability-score-improvement-4",
    "cleric-ability-score-improvement-5", "disciple-of-life", "divine-domain", "divine-domain-improvement-1",
    "divine-domain-improvement-2", "divine-domain-improvement-3", "divine-domain-improvement-4",
    "divine-intervention", "divine-intervention-improvement", "divine-strike", "domain-spells-1",
    "domain-spells-2", "domain-spells-3", "domain-spells-4", "domain-spells-5", "spellcasting-cleric",
    "supreme-healing",
    // druid
    "archdruid", "beast-spells", "bonus-cantrip", "circle-of-the-land", "circle-of-the-land-arctic",
    "circle-of-the-land-coast", "circle-of-the-land-desert", "circle-of-the-land-forest",
    "circle-of-the-land-grassland", "circle-of-the-land-mountain", "circle-of-the-land-swamp",
    "circle-spells-1", "circle-spells-2", "circle-spells-3", "circle-spells-4",
    "druid-ability-score-improvement-1", "druid-ability-score-improvement-2",
    "druid-ability-score-improvement-3", "druid-ability-score-improvement-4",
    "druid-ability-score-improvement-5", "druid-circle", "druid-circle-improvement-1",
    "druid-circle-improvement-2", "druid-circle-improvement-3", "druid-lands-stride", "druid-timeless-body",
    "druidic", "natural-recovery", "natures-sanctuary", "natures-ward", "spellcasting-druid",
    "wild-shape-cr-1-2-or-below-no-flying-speed", "wild-shape-cr-1-4-or-below-no-flying-or-swim-speed",
    "wild-shape-cr-1-or-below",
    // fighter
    "action-surge-1-use", "action-surge-2-uses", "additional-fighting-style", "extra-attack-1",
    "extra-attack-2", "extra-attack-3", "fighter-ability-score-improvement-1",
    "fighter-ability-score-improvement-2", "fighter-ability-score-improvement-3",
    "fighter-ability-score-improvement-4", "fighter-ability-score-improvement-5",
    "fighter-ability-score-improvement-6", "fighter-ability-score-improvement-7",
    "fighter-fighting-style-archery", "fighter-fighting-style-defense", "fighter-fighting-style-dueling",
    "fighter-fighting-style-great-weapon-fighting", "fighter-fighting-style-protection",
    "fighter-fighting-style-two-weapon-fighting", "improved-critical", "indomitable-1-use",
    "indomitable-2-uses", "indomitable-3-uses", "martial-archetype", "martial-archetype-improvement-1",
    "martial-archetype-improvement-2", "martial-archetype-improvement-3", "martial-archetype-improvement-4",
    "remarkable-athlete", "second-wind", "superior-critical", "survivor",
    // monk
    "deflect-missiles", "diamond-soul", "empty-body", "flurry-of-blows", "ki", "ki-empowered-strikes",
    "martial-arts", "monastic-tradition", "monastic-tradition-improvement-1",
    "monastic-tradition-improvement-2", "monastic-tradition-improvement-3",
    "monk-ability-score-improvement-1", "monk-ability-score-improvement-2",
    "monk-ability-score-improvement-3", "monk-ability-score-improvement-4",
    "monk-ability-score-improvement-5", "monk-timeless-body", "patient-defense", "perfect-self",
    "purity-of-body", "quivering-palm", "slow-fall", "step-of-the-wind", "stillness-of-mind",
    "stunning-strike", "tongue-of-the-sun-and-moon", "tranquility", "unarmored-movement-1",
    "unarmored-movement-2", "wholeness-of-body",
    // paladin
    "aura-improvements", "aura-of-courage", "aura-of-devotion", "aura-of-protection", "channel-divinity",
    "channel-divinity-sacred-weapon", "channel-divinity-turn-the-unholy", "cleansing-touch", "divine-health",
    "divine-sense", "divine-smite", "fighting-style-defense", "fighting-style-dueling",
    "fighting-style-great-weapon-fighting", "fighting-style-protection", "holy-nimbus",
    "improved-divine-smite", "lay-on-hands", "oath-spells", "paladin-ability-score-improvement-1",
    "paladin-ability-score-improvement-2", "paladin-ability-score-improvement-3",
    "paladin-ability-score-improvement-4", "paladin-ability-score-improvement-5", "purity-of-spirit",
    "sacred-oath", "sacred-oath-improvement-1", "sacred-oath-improvement-2", "sacred-oath-improvement-3",
    "spellcasting-paladin",
    // ranger
    "defensive-tactics", "defensive-tactics-escape-the-horde", "defensive-tactics-multiattack-defense",
    "defensive-tactics-steel-will", "favored-enemy-1-type", "favored-enemy-2-types",
    "favored-enemy-3-enemies", "feral-senses", "foe-slayer", "hide-in-plain-sight", "hunters-prey",
    "hunters-prey-colossus-slayer", "hunters-prey-giant-killer", "hunters-prey-horde-breaker", "multiattack",
    "multiattack-volley", "multiattack-whirlwind-attack", "primeval-awareness",
    "ranger-ability-score-improvement-1", "ranger-ability-score-improvement-2",
    "ranger-ability-score-improvement-3", "ranger-ability-score-improvement-4",
    "ranger-ability-score-improvement-5", "ranger-archetype", "ranger-archetype-improvement-1",
    "ranger-archetype-improvement-2", "ranger-archetype-improvement-3", "ranger-fighting-style-archery",
    "ranger-fighting-style-defense", "ranger-fighting-style-dueling",
    "ranger-fighting-style-two-weapon-fighting", "ranger-lands-stride", "spellcasting-ranger",
    "superior-hunters-defense", "superior-hunters-defense-evasion",
    "superior-hunters-defense-stand-against-the-tide", "superior-hunters-defense-uncanny-dodge", "vanish",
    // rogue
    "blindsense", "cunning-action", "elusive", "fast-hands", "reliable-talent",
    "rogue-ability-score-improvement-1", "rogue-ability-score-improvement-2",
    "rogue-ability-score-improvement-3", "rogue-ability-score-improvement-4",
    "rogue-ability-score-improvement-5", "rogue-ability-score-improvement-6", "rogue-expertise-1",
    "rogue-expertise-2", "roguish-archetype", "roguish-archetype-improvement-1",
    "roguish-archetype-improvement-2", "roguish-archetype-improvement-3", "second-story-work",
    "slippery-mind", "sneak-attack", "stroke-of-luck", "supreme-sneak", "thiefs-reflexes", "thieves-cant",
    "uncanny-dodge", "use-magic-device",
    // sorcerer
    "draconic-presence", "draconic-resilience", "dragon-wings", "elemental-affinity",
    "flexible-casting-converting-spell-slot", "flexible-casting-creating-spell-slots", "font-of-magic",
    "metamagic-1", "metamagic-2", "metamagic-3", "sorcerer-ability-score-improvement-1",
    "sorcerer-ability-score-improvement-2", "sorcerer-ability-score-improvement-3",
    "sorcerer-ability-score-improvement-4", "sorcerer-ability-score-improvement-5", "sorcerous-origin",
    "sorcerous-origin-improvement-1", "sorcerous-origin-improvement-2", "sorcerous-origin-improvement-3",
    "sorcerous-restoration", "spellcasting-sorcerer",
    // warlock
    "dark-ones-blessing", "dark-ones-own-luck", "eldritch-invocation-beast-speech",
    "eldritch-invocation-beguiling-influence", "eldritch-invocation-bewitching-whispers",
    "eldritch-invocation-book-of-ancient-secrets", "eldritch-invocation-chains-of-carceri",
    "eldritch-invocation-dreadful-word", "eldritch-invocation-eldritch-sight",
    "eldritch-invocation-eyes-of-the-rune-keeper", "eldritch-invocation-minions-of-chaos",
    "eldritch-invocation-mire-the-mind", "eldritch-invocation-sculptor-of-flesh",
    "eldritch-invocation-sign-of-ill-omen", "eldritch-invocation-thief-of-five-fates",
    "eldritch-invocation-voice-of-the-chain-master", "eldritch-invocations", "eldritch-master",
    "fiendish-resilience", "hurl-through-hell", "mystic-arcanum-6th-level", "mystic-arcanum-7th-level",
    "mystic-arcanum-8th-level", "mystic-arcanum-9th-level", "otherworldly-patron",
    "otherworldly-patron-improvement-1", "otherworldly-patron-improvement-2",
    "otherworldly-patron-improvement-3", "pact-boon", "pact-magic", "warlock-ability-score-improvement-1",
    "warlock-ability-score-improvement-2", "warlock-ability-score-improvement-3",
    "warlock-ability-score-improvement-4", "warlock-ability-score-improvement-5",
    // wizard
    "arcane-recovery", "arcane-tradition", "arcane-tradition-improvement-1", "arcane-tradition-improvement-2",
    "arcane-tradition-improvement-3", "empowered-evocation", "evocation-savant", "overchannel",
    "potent-cantrip", "sculpt-spells", "signature-spell", "spell-mastery", "spellcasting-wizard",
    "wizard-ability-score-improvement-1", "wizard-ability-score-improvement-2",
    "wizard-ability-score-improvement-3", "wizard-ability-score-improvement-4",
    "wizard-ability-score-improvement-5",
  ]),
  // V1-D3b dix-huitieme passe (volet Objet) : trois motifs distincts, chacun
  // confirme par lecture directe de data/srd/fr-source/srd-5.2.1-fr.txt avant
  // exclusion — jamais sur la seule absence de surcharge JSON (celle-ci s'est
  // revelee a plusieurs reprises incomplete par rapport au texte officiel
  // reellement publie, ex. la table "Montures et vehicules" existe en clair
  // dans le texte mais n'a aucune trace dans data/srd/srd-2024.json ; ces
  // entrees-la sont un vrai trou de contenu, pas un phantome, et restent hors
  // de cette liste) :
  //  - doublon d'index confirme (mergeByIndex ne l'a pas reconnu car WotC a
  //    change l'index entre editions, ex. cartographers-tools/2014 vs
  //    cartographer-tools/2024) : le nouvel index a deja son propre
  //    ruleset_entries verifie et traduit ailleurs.
  //  - variante par couleur/tier consolidee en une seule fiche generique avec
  //    table de conversion interne (Ceinturon/Potion de force de geant,
  //    Anneau/Potion de resistance, Ecailles de dragon, Gemme elementaire,
  //    Manuel des golems, Corne de Valhalla, Parchemin de sort par niveau,
  //    Tapis volant par taille, Pierre de bonne fortune, tiers de Potion de
  //    guerison) : verifie table par table, jamais suppose par famille —
  //    a distinguer des familles qui ONT une sous-fiche individuelle malgre
  //    un index JSON partage (Pierre d'Ioun, Anneau de commandement
  //    elementaire, Sac a malices, Figurine merveilleuse, Plume magique :
  //    verifiees a l'identique et confirmees NON exclues, chacune garde son
  //    propre sous-titre en gras dans le texte).
  //  - contenu mineur reellement absent du texte 2024 (confirme par recherche
  //    directe, aucune trace nulle part) : petits objets de remplissage 2014
  //    sans equivalent (craie, savon, sablier...), et Barde par type
  //    d'armure individuel, remplace par une regle generique a prix/poids
  //    calcules (x4 prix, x2 poids de l'armure equivalente, ligne 9801-9807).
  Equipment: new Set([
    // V1-D3b vingt-deuxieme passe (volet Arme, decouvert en verifiant
    // Classe/Condition/Armure/Arme/Historique) : meme motif que
    // cartographer-tools/dungeoneer-pack en dix-neuvieme passe, l'ordre des
    // mots de l'index a change (crossbow-heavy -> heavy-crossbow) sans rien
    // changer au contenu — chaque fiche 2024 reelle deja traduite sous le
    // meme nom francais exact (Arbalete lourde/legere/de poing).
    "crossbow-heavy", "crossbow-light", "crossbow-hand",
    // V1-D3b vingt-quatrieme passe (volet Objet, montures/vehicules) : les
    // 24 fiches reelles du meme chapitre ont ete importees (voir
    // scripts/data/new-mounts-vehicles-2024-en.json) — celles-ci, en
    // revanche, confirmees absentes des tables "Mounts and Other Animals"/
    // "Tack, Harness, and Drawn Vehicles" de srd-5.2.1-en.txt (verifie ligne
    // 6780-6873) : donkey n'apparait plus dans la table des montures
    // (seulement Camel/Elephant/Horse/Mastiff/Mule/Pony/Warhorse, 8 entrees
    // exactement) ; saddle-pack et saddlebags ont disparu du texte entier
    // (recherche "saddlebag" ne trouve plus qu'une mention du Sac a dos
    // pouvant en tenir lieu, ligne 6566 — plus de fiche a part entiere).
    "donkey", "saddle-pack", "saddlebags",
    // V1-D3b vingt-cinquieme passe (residu Objet, dernier lot) : deux motifs
    // distincts, chacun verifie contre srd-5.2.1-en.txt (liste complete des
    // 131 objets generiques 2024) puis contre le texte francais avant
    // exclusion.
    //  - doublon d'index confirme par recoupement cout/poids/quantite EXACT
    //    (meme motif que cartographer-tools/heavy-crossbow) : 2024 a
    //    simplifie l'intitule ("Wooden staff"->"Staff", "Crossbow bolt"->
    //    "Bolts", "Blowgun needle"->"Needles", "Sling bullet"->"Bullets,
    //    Sling", "Playing Card Set"->"Playing Cards", "Dice Set"->"Dice",
    //    "Jug or pitcher"->"Jug", "Flask or tankard"->"Flask") — chaque
    //    fiche 2024 reelle deja traduite sous le nom francais deja etabli.
    "wooden-staff", "crossbow-bolt", "blowgun-needle", "sling-bullet",
    "playing-card-set", "dice-set", "jug-or-pitcher", "flask-or-tankard",
    //  - confirme reellement absent : aucune occurrence dans la liste
    //    complete des objets generiques 2024 ni dans une recherche directe
    //    du texte francais (marteau/masse/petit couteau/pierre a aiguiser/
    //    balance de marchand/encensoir/bloc d'encens, zero resultat).
    "hammer", "hammer-sledge", "small-knife", "whetstone", "scale-merchants",
    "censer", "block-of-incense",
    "abacus", "acid-vial", "alchemists-fire-flask", "alms-box", "antitoxin-vial", "arrow",
    "ball-bearings-bag-of-1000",
    "barding-breastplate", "barding-chain-mail", "barding-chain-shirt", "barding-half-plate",
    "barding-hide", "barding-leather", "barding-padded", "barding-plate", "barding-ring-mail",
    "barding-scale-mail", "barding-splint", "barding-studded-leather",
    "bit-and-bridle", "cartographers-tools", "chain-10-feet", "chalk-1-piece", "clothes-costume",
    "diplomats-pack", "dungeoneers-pack", "fishing-tackle", "holy-water-flask", "hourglass",
    "ink-1-ounce-bottle", "ladder-10-foot", "little-bag-of-sand", "mess-kit", "mirror-steel",
    "oil-flask", "paper-one-sheet", "parchment-one-sheet", "perfume-vial", "pick-miners", "piton",
    "poison-basic-vial", "pole-10-foot", "rations-1-day", "robes", "rope-hempen-50-feet",
    "rope-silk-50-feet", "sealing-wax", "signet-ring", "soap", "spike-iron", "string-10-feet",
    "tent-two-person", "totem", "vestments",
  ]),
  "Magic-Items": new Set([
    // V1-D3b vingt-cinquieme passe : aucune occurrence de "Restorative
    // Ointment"/"Onguent reparateur"/"Onguent restaurateur" ni dans le JSON
    // ni dans le texte francais — confirme reellement absent, pas une
    // simple absence de correspondance.
    "restorative-ointment",
    "belt-of-giant-strength-cloud", "belt-of-giant-strength-fire", "belt-of-giant-strength-frost",
    "belt-of-giant-strength-hill", "belt-of-giant-strength-stone", "belt-of-giant-strength-storm",
    "carpet-of-flying-3x5", "carpet-of-flying-4x6", "carpet-of-flying-5x7", "carpet-of-flying-6x9",
    "dragon-scale-mail-black", "dragon-scale-mail-blue", "dragon-scale-mail-brass",
    "dragon-scale-mail-bronze", "dragon-scale-mail-copper", "dragon-scale-mail-gold",
    "dragon-scale-mail-green", "dragon-scale-mail-red", "dragon-scale-mail-silver",
    "dragon-scale-mail-white",
    "elemental-gem-air", "elemental-gem-earth", "elemental-gem-fire", "elemental-gem-water",
    "horn-of-valhalla-brass", "horn-of-valhalla-bronze", "horn-of-valhalla-iron", "horn-of-valhalla-silver",
    "manual-of-golems-clay", "manual-of-golems-flesh", "manual-of-golems-iron", "manual-of-golems-stone",
    "potion-of-giant-strength-cloud", "potion-of-giant-strength-fire", "potion-of-giant-strength-frost",
    "potion-of-giant-strength-hill", "potion-of-giant-strength-stone", "potion-of-giant-strength-storm",
    "potion-of-healing", "potion-of-healing-common", "potion-of-healing-greater",
    "potion-of-healing-superior", "potion-of-healing-supreme",
    "potion-of-resistance-acid", "potion-of-resistance-cold", "potion-of-resistance-fire",
    "potion-of-resistance-force", "potion-of-resistance-lightning", "potion-of-resistance-necrotic",
    "potion-of-resistance-poison", "potion-of-resistance-psychic", "potion-of-resistance-radiant",
    "potion-of-resistance-thunder",
    "ring-of-resistance-acid", "ring-of-resistance-cold", "ring-of-resistance-fire",
    "ring-of-resistance-force", "ring-of-resistance-lightning", "ring-of-resistance-necrotic",
    "ring-of-resistance-poison", "ring-of-resistance-psychic", "ring-of-resistance-radiant",
    "ring-of-resistance-thunder",
    "spell-scroll-1st", "spell-scroll-2nd", "spell-scroll-3rd", "spell-scroll-4th", "spell-scroll-5th",
    "spell-scroll-6th", "spell-scroll-7th", "spell-scroll-8th", "spell-scroll-9th",
    "spell-scroll-cantrip", "stone-of-good-luck-luckstone",
  ]),
  // V1-D3b vingtieme passe (volet Monstre) : sur les ~40 candidats, seuls ces
  // 12 sont confirmes absents du texte 2024 apres recherche directe dans
  // data/srd/fr-source/srd-5.2.1-fr.txt (chapitre Bestiaire, ligne 26545+) —
  // aucune trace, sous aucun nom alternatif plausible teste. Les 28 autres
  // candidats (formes de lycanthrope/vampire, familles Gobelin/Gobelours/
  // Hobgobelin par role, Gros-bras, Incube/Succube, Demi-dragon, Piranha et
  // ses nuees, Nuee de serpents venimeux, Tapis etrangleur...) se sont averes
  // REELS : nommement confirmes comme fiches de statistiques a part entiere
  // dans le texte officiel, simplement absents de data/srd/srd-2024.json (le
  // meme trou methodologique deja trouve pour Objet — Montures et vehicules
  // — mais a une echelle bien plus grande ici). Ne jamais les purger : ce
  // sont des fiches a importer, pas des fantomes a supprimer (V1-D3b, point
  // d'etape).
  Monsters: new Set([
    "drow", "duergar", "lizardfolk", "tribal-warrior", "deep-gnome-svirfneblin",
    "giant-rat-diseased", "minotaur", "orc",
    "swarm-of-wasps", "swarm-of-centipedes", "swarm-of-spiders", "swarm-of-beetles",
    // V1-D3b vingt-troisieme passe : les ~30 fiches reelles importees depuis
    // le texte anglais (voir extraction dediee, scripts/data/new-monsters-2024-en.json)
    // rendent ces fantomes 2014 reellement superflus desormais — impossible
    // avant, faute de remplacement reel en base. Chaque remplacement
    // confirme individuellement (nom francais deja verifie + mecanique
    // recoupee), jamais suppose par famille.
    "werewolf-wolf", "werewolf-human", "werewolf-hybrid",
    "werebear-bear", "werebear-human", "werebear-hybrid",
    "wererat-rat", "wererat-human", "wererat-hybrid",
    "wereboar-boar", "wereboar-human", "wereboar-hybrid",
    "weretiger-tiger", "weretiger-human", "weretiger-hybrid",
    "vampire-vampire", "vampire-mist", "vampire-bat",
    "goblin", "bugbear", "hobgoblin", "thug", "succubus-incubus",
    "quipper", "swarm-of-quippers", "swarm-of-poisonous-snakes", "rug-of-smothering",
  ]),
  // V1-D3b vingt-et-unieme passe (volet Sous-classe) : cas le plus simple des
  // quatre categories purgees — doublon d'index confirme pour les 9, WotC
  // ayant systematiquement rallonge l'index 2024 d'un qualificatif (domain,
  // patron, sorcery, of-the-berserker...) sans creer de nouveau concept.
  // Chaque paire verifiee : le nom francais deja traduit du cote 2014
  // correspond thematiquement a la fiche 2024 reelle deja traduite
  // separement (ex. life -> Domaine de la Vie == life-domain -> Domaine de
  // la Vie), jamais suppose par la seule ressemblance de nom.
  Subclasses: new Set([
    "lore", "life", "fiend", "evocation", "open-hand", "draconic",
    "berserker", "land", "devotion",
  ]),
  // V4-69 : niveaux de sous-classe 2014 dont l'index 2024 a change (`life-3`
  // contre `life-1`). Rester les rangeait dans la progression de la classe
  // avec les aptitudes 2014 ci-dessus, desormais exclues.
  Levels: new Set([
    "life-1", "life-2", "life-8", "land-2", "devotion-18", "draconic-1", "draconic-6", "draconic-14", "draconic-18", "fiend-1", "fiend-6", "fiend-10", "fiend-14", "evocation-2", "evocation-6", "evocation-10", "evocation-14",
  ]),
};

/**
 * Fusionne deux tableaux d'objets SRD par leur `index` stable : les
 * elements de `overrides` remplacent entierement ceux de `base` partageant
 * le meme index (jamais un merge champ par champ — une revision 2024 d'un
 * sort est un texte complet, pas un patch), les elements de base sans
 * correspondance sont conserves tels quels, et les elements de overrides
 * sans correspondance sont ajoutes. `excludedBaseIndices` retire des elements
 * de base AVANT la fusion (SUPERSEDED_2014_INDICES) : un remplacement
 * confirme sous une cle differente, jamais une simple absence de recoupement.
 */
function mergeByIndex(base: SrdRecord[], overrides: SrdRecord[], excludedBaseIndices?: Set<string>): SrdRecord[] {
  const byIndex = new Map<string, SrdRecord>();
  for (const item of base) {
    if (excludedBaseIndices?.has(String(item.index))) continue;
    byIndex.set(String(item.index), item);
  }
  for (const item of overrides) byIndex.set(String(item.index), item);
  return [...byIndex.values()];
}

/**
 * Reconstruit un jeu de donnees SRD 2024 complet : base 2014 + surcharges
 * et ajouts 2024, categorie par categorie (avec alignement des renommages).
 */
function buildMergedDataset(
  base: Record<string, SrdRecord[]>,
  overrides: Record<string, SrdRecord[]>
): Record<string, SrdRecord[]> {
  const merged: Record<string, SrdRecord[]> = {};

  for (const [baseCategory, baseItems] of Object.entries(base)) {
    const targetCategory = CATEGORY_RENAMES_2014_TO_2024[baseCategory] ?? baseCategory;
    merged[targetCategory] = mergeByIndex(
      baseItems,
      overrides[targetCategory] ?? [],
      SUPERSEDED_2014_INDICES[targetCategory]
    );
  }

  const handledTargets = new Set(Object.keys(merged));
  for (const [category, items] of Object.entries(overrides)) {
    if (!handledTargets.has(category)) merged[category] = items;
  }

  return merged;
}

// --------------------------------------------------------------------
// Categories reference/enum du SRD : utilisees par d'autres entrees
// (ecole de magie d'un sort, propriete d'une arme...) mais ne sont pas,
// elles-memes, des ruleset_entries — aucun entry_type ferme (SCHEMA.md §9)
// ne leur correspond, et ce ne sont pas des regles qu'on consulte comme un
// sort ou un monstre. Ecarte deliberement (regle des trois) plutot que
// d'elargir le schema pour un besoin qui n'existe pas encore.
//
// `Weapon-Properties` a quitte cette liste (V1-C12, sur retour utilisateur) :
// besoin reel des qu'un joueur veut savoir ce que "finesse"/"legere" veulent
// dire depuis la fiche d'un objet — chaque entree porte un vrai `desc` SRD
// (verifie), importee comme `Traits`/`Feats` (`entry_type: "feature"`, meme
// motif). `Weapon-Mastery-Properties` l'a rejointe (V1-D7, retour utilisateur
// explicite : "il manque les bottes d'armes dans un bloc a part") — meme
// motif exact, chaque entree porte elle aussi un vrai `desc` SRD.
// --------------------------------------------------------------------
const SKIPPED_CATEGORIES = new Set([
  "Ability-Scores",
  "Alignments",
  "Damage-Types",
  "Equipment-Categories",
  "Languages",
  "Levels", // consomme via Classes pour class_progression, pas importe seul
  "Magic-Schools",
  "Proficiencies",
  // V3.1-173 : « Skills » est importé (fiches de règle `skill-<clé>`), pour
  // que l'assistant de création et la fiche expliquent chaque compétence.
]);

// --------------------------------------------------------------------
// Utilitaires de transformation
// --------------------------------------------------------------------

function truncateForDigest(text: string, maxChars = 480): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > maxChars ? `${clean.slice(0, maxChars - 1)}…` : clean;
}

/** Cherche une prose exploitable dans les formes rencontrees dans le SRD (desc: string[] | string, description: string). */
function extractProse(entry: SrdRecord): string | null {
  const desc = entry.desc;
  if (Array.isArray(desc)) return desc.join("\n\n");
  if (typeof desc === "string" && desc.trim() !== "") return desc;
  const description = entry.description;
  if (typeof description === "string" && description.trim() !== "") return description;
  return null;
}

/**
 * Repli du digest quand `extractProse` ne trouve rien (`ai_digest`, colonne
 * de contexte IA, jamais traduite — voir docs/SCHEMA.md §9.1) : espece et
 * historique n'ont aucune prose narrative dans les donnees SRD elles-memes
 * (verifie sur les deux editions, `data/srd/srd-2014.json` et
 * `srd-2024.json`) — sans ce repli, `digestSource` retombait sur
 * `entry.name`, produisant un digest du type "Half-Elf (species) — Half-Elf"
 * (nom repete, aucune information). Reste invisible tant qu'aucun tour
 * d'affichage ne le montre en permanence — c'etait le cas jusqu'a V1-C9
 * (fiche jouable, onglet Traits), qui l'affiche desormais toujours, pas
 * seulement en infobulle.
 *
 * Construit un resume factuel a partir des memes champs structures que
 * `src/core/rules/srdMapping.ts` (`ability_bonuses`, `speed`, `traits`,
 * `starting_proficiencies`/`proficiencies`, `feat`, `feature`) — pas une
 * reutilisation directe de ces fonctions, qui produisent des `Modifier[]`
 * numeriques pour le moteur, pas du texte. Les deux editions n'ont pas le
 * meme jeu de champs (2014 espece a `ability_bonuses`, 2024 non ; 2014
 * historique a `feature.desc`, 2024 a `feat` a la place) — chaque partie est
 * donc optionnelle, silencieusement omise si absente plutot que supposee.
 */
function fallbackDigestFacts(entryType: EntryType, entry: SrdRecord): string | null {
  if (entryType === "species") {
    const parts: string[] = [];

    const speed = entry.speed;
    if (typeof speed === "number") parts.push(`Speed ${speed} ft.`);

    const bonuses = entry.ability_bonuses;
    if (Array.isArray(bonuses) && bonuses.length > 0) {
      const names = (bonuses as { ability_score?: { name?: string }; bonus?: number }[])
        .filter((b) => typeof b.ability_score?.name === "string" && typeof b.bonus === "number")
        .map((b) => `${b.ability_score!.name} +${b.bonus}`);
      if (names.length > 0) parts.push(`Ability bonuses: ${names.join(", ")}.`);
    }

    const traits = entry.traits;
    if (Array.isArray(traits) && traits.length > 0) {
      const names = (traits as { name?: string }[]).map((t) => t.name).filter((n): n is string => typeof n === "string");
      if (names.length > 0) parts.push(`Traits: ${names.join(", ")}.`);
    }

    return parts.length > 0 ? parts.join(" ") : null;
  }

  if (entryType === "background") {
    const parts: string[] = [];

    const proficiencies = entry.starting_proficiencies ?? entry.proficiencies;
    if (Array.isArray(proficiencies) && proficiencies.length > 0) {
      const names = (proficiencies as { name?: string }[]).map((p) => p.name).filter((n): n is string => typeof n === "string");
      if (names.length > 0) parts.push(`Proficiencies: ${names.join(", ")}.`);
    }

    const feature = entry.feature as { name?: string } | undefined;
    if (typeof feature?.name === "string") parts.push(`Feature: ${feature.name}.`);

    const feat = entry.feat as { name?: string } | undefined;
    if (typeof feat?.name === "string") parts.push(`Grants the ${feat.name} feat.`);

    return parts.length > 0 ? parts.join(" ") : null;
  }

  return null;
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

interface FeatureDedup {
  /** entry_key original (specifique a une classe) -> entry_key canonique. Identite si l'entree n'a pas de doublon. */
  canonicalKeyByOriginalKey: Map<string, string>;
  /** Une entree brute par groupe canonique, index reecrit sur la cle canonique. */
  canonicalEntries: SrdRecord[];
}

/**
 * La categorie Features du SRD modelise chaque aptitude generique une fois
 * par classe et par niveau : "Ability Score Improvement" apparait ainsi 63
 * fois (2014 seul), texte strictement identique, seul l'index differe
 * (barbarian-ability-score-improvement-1, fighter-..., etc). Ce n'est pas une
 * erreur d'import, c'est la structure meme de la donnee source — mais le
 * wiki ne doit afficher qu'une seule fiche pour un seul mecanisme.
 *
 * Le regroupement se fait sur (nom, texte) strictement identiques, jamais
 * sur le nom seul : "Divine Domain feature" apparait aussi plusieurs fois
 * mais avec un contenu reellement distinct par classe (ou par palier) — ce
 * n'est pas un doublon, et cette regle le laisse intact (groupe a un seul
 * membre, cle inchangee).
 */
function dedupeFeatures(items: SrdRecord[]): FeatureDedup {
  const groups = new Map<string, SrdRecord[]>();
  for (const item of items) {
    const name = String(item.name ?? "");
    const prose = extractProse(item) ?? "";
    const groupKey = `${name}::${prose}`;
    const group = groups.get(groupKey);
    if (group) group.push(item);
    else groups.set(groupKey, [item]);
  }

  const canonicalKeyByOriginalKey = new Map<string, string>();
  const canonicalEntries: SrdRecord[] = [];
  const usedKeys = new Set(items.map((item) => String(item.index)));

  for (const groupItems of groups.values()) {
    const representative = groupItems[0];
    const originalKey = String(representative.index);

    if (groupItems.length === 1) {
      canonicalKeyByOriginalKey.set(originalKey, originalKey);
      canonicalEntries.push(representative);
      continue;
    }

    const baseSlug = slugify(String(representative.name ?? originalKey));
    let canonicalKey = baseSlug;
    let suffix = 2;
    while (usedKeys.has(canonicalKey)) {
      canonicalKey = `${baseSlug}-${suffix++}`;
    }
    usedKeys.add(canonicalKey);
    for (const item of groupItems) {
      canonicalKeyByOriginalKey.set(String(item.index), canonicalKey);
    }
    // V4-134 : la fiche fusionnée garde toutes ses classes (`classes[]`, lu par le relevé par classe),
    // pas seulement celle du premier membre : la Faveur épique du moine est celle du barbare.
    const classes = [...new Map(groupItems.map((it) => [String((it.class as { index?: unknown } | undefined)?.index ?? ""), it.class] as const)).entries()]
      .filter(([index]) => index !== "")
      .map(([, c]) => c);
    canonicalEntries.push({ ...representative, index: canonicalKey, ...(classes.length > 1 ? { classes } : {}) });
  }

  return { canonicalKeyByOriginalKey, canonicalEntries };
}

function descriptionBlock(text: string): EntryBlock {
  const data = { segments: [{ text }] };
  validateBlockData("description", data);
  return {
    block_type: "description",
    display: { label: "Description", layout: "prose" },
    data,
    display_order: 100,
  };
}

/** L'echappatoire (specs/regles-blocs.md §5) : rien de la donnee source n'est perdu, meme sans schema type dedie. */
function customTableBlock(entry: SrdRecord): EntryBlock {
  const rows = Object.entries(entry)
    .filter(([key]) => key !== "url")
    .map(([field, value]) => ({
      field,
      value: typeof value === "string" || typeof value === "number" || typeof value === "boolean"
        ? String(value)
        : JSON.stringify(value),
    }));
  const data = { columns: ["field", "value"], rows };
  validateBlockData("custom_table", data);
  return {
    block_type: "custom_table",
    display: { label: "Donnees brutes (SRD)", layout: "table", collapsed: true },
    data,
    display_order: 900,
  };
}

/**
 * Parse une notation de des SRD ("8d6", "3d4 + 3"...) en FormulaNode. Le SRD
 * contient parfois du texte libre a cette place (rare) ; un echec de parsing
 * n'est pas fatal, l'effet reste alors sans formule plutot que de faire
 * echouer toute l'entree — c'est a l'appelant de le consigner.
 */
function tryParseDiceFormula(text: string) {
  try {
    return parseFormula(text);
  } catch {
    return undefined;
  }
}

function spellBlocks(entry: SrdRecord): EntryBlock[] {
  const blocks: EntryBlock[] = [];

  const spellCastingData = {
    level: Number(entry.level ?? 0),
    school: String((entry.school as SrdRecord | undefined)?.name ?? "unknown"),
    casting_time: String(entry.casting_time ?? ""),
    range: String(entry.range ?? ""),
    components: Array.isArray(entry.components) ? (entry.components as string[]) : [],
    material: typeof entry.material === "string" ? entry.material : undefined,
    duration: String(entry.duration ?? ""),
    concentration: Boolean(entry.concentration),
    ritual: Boolean(entry.ritual),
  };
  zSpellCastingV1.parse(spellCastingData);
  blocks.push({
    block_type: "spell_casting",
    display: { label: "Incantation", layout: "key_values" },
    data: spellCastingData,
    display_order: 200,
  });

  const damage = entry.damage as SrdRecord | undefined;
  if (damage) {
    const damageType = (damage.damage_type as SrdRecord | undefined)?.name;

    // Deux formes de montee en puissance existent dans le SRD, mutuellement
    // exclusives : les sorts avec emplacement (damage_at_slot_level, indexee
    // par niveau d'emplacement, palier de base = niveau du sort) et les tours
    // de magie (damage_at_character_level, indexee par niveau de personnage,
    // palier de base = niveau 1). Avant cette version, seule la premiere
    // etait lue : un tour de magie comme Fire Bolt n'avait donc aucune
    // progression du tout.
    const slotLevels = damage.damage_at_slot_level as Record<string, string> | undefined;
    const charLevels = damage.damage_at_character_level as Record<string, string> | undefined;

    const baseLevelKey = slotLevels ? String(entry.level ?? 0) : "1";
    const baseFormulaText = slotLevels?.[baseLevelKey] ?? charLevels?.[baseLevelKey];

    // `dc`/`attack_type` (retour utilisateur, boutons d'action des sorts) —
    // mutuellement exclusifs dans le SRD (verifie sur les 339 sorts de la
    // 5.2.1 : jamais les deux a la fois sur un meme sort), jamais devine
    // quand absent (sort a sauvegarde/attaque non modelise autrement, ex.
    // Sommeil n'a ni l'un ni l'autre malgre un effet reel).
    const dc = entry.dc as SrdRecord | undefined;
    const dcAbility = (dc?.dc_type as SrdRecord | undefined)?.index;
    const attackType = entry.attack_type;

    const effectsData = {
      effects: [
        {
          id: "e1",
          damage_type: typeof damageType === "string" ? damageType : undefined,
          formula: baseFormulaText ? tryParseDiceFormula(baseFormulaText) : undefined,
          save: typeof dcAbility === "string" ? { ability: dcAbility, effect_on_success: String(dc?.dc_success ?? "") } : undefined,
          attack: attackType === "melee" || attackType === "ranged" ? { range: attackType } : undefined,
        },
      ],
    };
    zEffectsV1.parse(effectsData);
    blocks.push({
      block_type: "effects",
      display: { label: "Effets", layout: "formula_list" },
      data: effectsData,
      display_order: 300,
    });

    if (slotLevels && Object.keys(slotLevels).length > 0) {
      const scalingData = {
        axis: "slot_level" as const,
        base: Number(entry.level ?? 0),
        rule: null,
        table: slotLevels,
      };
      validateBlockData("scaling", scalingData);
      blocks.push({
        block_type: "scaling",
        display: { label: "Montée en puissance", layout: "progression_table" },
        data: scalingData,
        display_order: 400,
      });
    } else if (charLevels && Object.keys(charLevels).length > 0) {
      const scalingData = {
        axis: "character_level" as const,
        base: 1,
        rule: null,
        table: charLevels,
      };
      validateBlockData("scaling", scalingData);
      blocks.push({
        block_type: "scaling",
        display: { label: "Montée en puissance", layout: "progression_table" },
        data: scalingData,
        display_order: 400,
      });
    }
  }

  // V3.2-117 : un sort de soin (Soins, Mot de guérison) — formule sans type de dégâts, que `spellGenre` lit comme un soin.
  const healing = damage ? null : srdHealing(entry);
  const healFormula = healing ? tryParseDiceFormula(healing.baseText) : undefined;
  if (healing && healFormula) {
    const effectsData = { effects: [{ id: "e1", formula: healFormula }] };
    zEffectsV1.parse(effectsData);
    blocks.push({ block_type: "effects", display: { label: "Effets", layout: "formula_list" }, data: effectsData, display_order: 300 });
    const scalingData = { axis: "slot_level" as const, base: Number(entry.level ?? 0), rule: null, table: healing.table };
    validateBlockData("scaling", scalingData);
    blocks.push({ block_type: "scaling", display: { label: "Montée en puissance", layout: "progression_table" }, data: scalingData, display_order: 400 });
  }

  return blocks;
}

/**
 * Libelles FR des colonnes dynamiques de `class_progression` (V1-D7, sur
 * retour utilisateur implicite — decouvertes non traduites, ex.
 * "cantrips_known" affiche tel quel comme en-tete de colonne). Cles
 * derivees de `class_specific`/`spellcasting` (5e-bits), enumerees en
 * verifiant les 12 classes de base des deux editions — completee au besoin
 * si une classe maison en introduit une nouvelle (repli sur la cle brute).
 */
const CLASS_SPECIFIC_COLUMN_LABELS_FR: Record<string, string> = {
  bardic_inspiration_die: "De d'Inspiration bardique",
  channel_divinity_charges: "Utilisations de Conduit divin",
  eldritch_invocations: "Invocations occultes",
  favored_enemies: "Ennemis jures",
  focus_points: "Points de Credo",
  martial_arts_die: "De d'Arts martiaux",
  rage_count: "Rages",
  rage_damage_bonus: "Bonus aux degats de Rage",
  second_wind_uses: "Utilisations de Second souffle",
  sneak_attack: "Attaque sournoise",
  sorcery_points: "Points de Sorcellerie",
  unarmored_movement_bonus: "Bonus de Deplacement sans armure",
  weapon_mastery: "Maitrise des armes",
  weapon_mastery_melee_only: "Maitrise corps a corps seulement",
  wild_shape_uses: "Utilisations de Forme sauvage",
};
const SPELLCASTING_COLUMN_LABELS_FR: Record<string, string> = {
  cantrips_known: "Sorts mineurs connus",
  prepared_spells: "Sorts prepares",
};

/** Table de progression generique a partir de Levels (§7 de regles-blocs.md), colonnes derivees des cles rencontrees plutot que codees en dur par classe. */
function classProgressionBlock(
  classIndex: string,
  levels: SrdRecord[],
  remapFeatureKey: Map<string, string>,
  sourceAttribution: string
): EntryBlock {
  // V4-57 : les niveaux d'une sous-classe (`lore-3`) appartiennent à sa fiche (`subclass_features`), pas à la table de la classe.
  const rawLevels = levels
    .filter((l) => (l.class as SrdRecord | undefined)?.index === classIndex && !l.subclass)
    .sort((a, b) => Number(a.level) - Number(b.level));

  // Complements SRD 2024 UNIQUEMENT (retour utilisateur, V2-G1) pour la
  // maitrise d'armes, un par classe concernee — deux trous reels du SRD,
  // jamais devines, chacun verifie contre le texte officiel de la capacite
  // "Weapon Mastery" :
  // - Paladin/Rodeur/Roublard : `class_specific` ne porte JAMAIS
  //   `weapon_mastery`, contrairement a Barbare/Guerrier — leur texte de
  //   capacite ne mentionne d'ailleurs aucune progression (invariant "deux"
  //   du niveau 1 au niveau 20, jamais un palier comme Barbare/Guerrier).
  // - Barbare : `weapon_mastery_melee_only` — son texte de capacite
  //   restreint SPECIFIQUEMENT ce choix aux armes de corps-a-corps, alors
  //   qu'il reste maitre des armes a distance en general (elles sont dans
  //   sa liste de maitrise generale, "Armes courantes, Armes de guerre").
  //   Un fait sur la CAPACITE, jamais sur l'arme elle-meme (qui porte deja
  //   son propre `is_ranged`, insuffisant pour l'exprimer).
  // Injecte ici plutot qu'en aval (resolvedRuleset.ts) : les cinq classes
  // suivent alors EXACTEMENT le meme chemin de lecture
  // (`class_progression`), aucun repli special-case necessaire cote
  // serveur. Garde `sourceAttribution === "SRD 5.2.1"` explicite : la
  // maitrise d'armes n'existe pas du tout sous 2014, un Barbare/Paladin
  // 2014 (meme `classIndex`) ne doit jamais en heriter. Copie plutot que
  // mutation de `lvl` : `levels` reste la donnee source brute,
  // potentiellement relue ailleurs.
  const WEAPON_MASTERY_PATCH: Record<string, SrdRecord> = {
    barbarian: { weapon_mastery_melee_only: true },
    paladin: { weapon_mastery: 2 },
    ranger: { weapon_mastery: 2 },
    rogue: { weapon_mastery: 2 },
  };
  const weaponMasteryPatch = sourceAttribution === "SRD 5.2.1" ? WEAPON_MASTERY_PATCH[classIndex] : undefined;
  const ownLevels: SrdRecord[] =
    weaponMasteryPatch === undefined
      ? rawLevels
      : rawLevels.map((lvl) => ({
          ...lvl,
          class_specific: { ...((lvl.class_specific as SrdRecord | undefined) ?? {}), ...weaponMasteryPatch },
        }));

  const classSpecificKeys = new Set<string>();
  const spellcastingKeys = new Set<string>();
  for (const lvl of ownLevels) {
    for (const k of Object.keys((lvl.class_specific as SrdRecord | undefined) ?? {})) {
      classSpecificKeys.add(k);
    }
    for (const k of Object.keys((lvl.spellcasting as SrdRecord | undefined) ?? {})) {
      spellcastingKeys.add(k);
    }
  }

  const columns = [
    { key: "level", label: { fr: "Niveau", en: "Level" }, kind: "level" as const },
    { key: "prof_bonus", label: { fr: "Bonus de maitrise", en: "Proficiency bonus" }, kind: "value" as const },
    { key: "features", label: { fr: "Aptitudes", en: "Features" }, kind: "grants" as const },
    ...[...classSpecificKeys].map((k) => ({
      key: `class_specific_${k}`,
      label: { fr: CLASS_SPECIFIC_COLUMN_LABELS_FR[k] ?? k, en: k },
      kind: "value" as const,
    })),
    ...[...spellcastingKeys].map((k) => {
      const slotMatch = k.match(/^spell_slots_level_(\d)$/);
      const fr = slotMatch ? `Emplacements niv. ${slotMatch[1]}` : (SPELLCASTING_COLUMN_LABELS_FR[k] ?? k);
      return { key: `spellcasting_${k}`, label: { fr, en: k }, kind: "value" as const };
    }),
  ];

  const rows = ownLevels.map((lvl) => {
    const row: Record<string, unknown> = {
      level: lvl.level,
      prof_bonus: lvl.prof_bonus,
      features: Array.isArray(lvl.features)
        ? (lvl.features as SrdRecord[]).map((f) => {
            const key = String(f.index);
            return { feature: remapFeatureKey.get(key) ?? key };
          })
        : [],
    };
    const classSpecific = (lvl.class_specific as SrdRecord | undefined) ?? {};
    for (const k of classSpecificKeys) row[`class_specific_${k}`] = classSpecific[k];
    const spellcasting = (lvl.spellcasting as SrdRecord | undefined) ?? {};
    for (const k of spellcastingKeys) row[`spellcasting_${k}`] = spellcasting[k];
    return row;
  });

  const data = { max_level: 20, columns, rows };
  validateBlockData("class_progression", data);
  return {
    block_type: "class_progression",
    display: { label: "Progression", layout: "progression_table" },
    data,
    display_order: 200,
  };
}

// --------------------------------------------------------------------
// Blocs V1-D1 (weapon, armor, item_properties, stat_block, actions, traits,
// prerequisites, class_basics, spellcasting_progression, subclass_slot) —
// V1-D2 les alimente reellement depuis les donnees SRD. `charges` en est
// volontairement absent : le SRD ne porte cette information qu'en prose
// libre dans `desc` (ex. Cube of Force, "starts with 36 charges, and it
// regains 1d20 expended charges daily at dawn"), jamais en champ structure
// — un parseur regex serait fragile et donnerait de fausses valeurs
// silencieusement, pire qu'une absence honnete. Reste attachable a la main,
// entree par entree, comme prevu des V1-D1.
//
// Deux familles de retour : les blocs *requis* pour leur entry_type
// (weapon/armor/stat_block/actions/class_basics/subclass_slot) leve une
// exception quand la donnee source est reellement incoherente (ex. arme
// sans categorie simple/martiale identifiable) — ca fait echouer l'entree
// et remonte dans le rapport (« zero echec silencieux »). Les blocs
// optionnels (traits/prerequisites/spellcasting_progression, et les blocs
// requis quand l'absence est une propriete legitime de l'entree, ex. le
// Filet sans dgats ou la Grenouille sans action) renvoient simplement
// `null` : l'entree reste "incomplete" pour ce type de bloc, comportement
// attendu du registre REQUIRED_BLOCKS, pas une erreur.
// --------------------------------------------------------------------

function quantity(value: number, unit: string) {
  return { value, unit };
}

/** SRD 2014 : `weapon_category` ("Simple"/"Martial"). SRD 2024 : ce champ disparait, remplace par `equipment_categories`. */
function resolveWeaponCategory(entry: SrdRecord): "simple" | "martial" | null {
  const direct = String(entry.weapon_category ?? "");
  if (/simple/i.test(direct)) return "simple";
  if (/martial/i.test(direct)) return "martial";
  const categories = entry.equipment_categories;
  if (Array.isArray(categories)) {
    const names = (categories as SrdRecord[]).map((c) => String(c.name ?? ""));
    if (names.some((n) => /simple/i.test(n))) return "simple";
    if (names.some((n) => /martial/i.test(n))) return "martial";
  }
  return null;
}

/**
 * `null` si l'entree n'a pas de degats exploitables (ex. le Filet, arme au
 * sens du SRD mais sans `damage` — sa mecanique vit entierement dans sa
 * propriete `special`) : l'entree reste alors "incomplete", pas un echec.
 */
function weaponBlock(entry: SrdRecord): EntryBlock | null {
  const weapon = parseWeaponData(entry);
  if (!weapon) return null;

  const category = resolveWeaponCategory(entry);
  if (!category) {
    throw new Error(`weapon : categorie simple/martiale introuvable pour "${String(entry.name)}"`);
  }
  const damageDice = tryParseDiceFormula(weapon.damageDice);
  if (!damageDice) {
    throw new Error(`weapon : degats "${weapon.damageDice}" illisibles comme formule pour "${String(entry.name)}"`);
  }
  const versatileDamage = weapon.versatileDamageDice ? tryParseDiceFormula(weapon.versatileDamageDice) : undefined;

  // Le filet mis a part, `throw_range` (portee de lancer) prime sur `range`
  // (allonge au corps a corps) quand les deux existent : c'est le nombre
  // qu'un joueur utilise reellement pour attaquer avec une arme de jet.
  const throwRange = entry.throw_range as { normal?: number; long?: number } | undefined;
  const meleeOrShotRange = entry.range as { normal?: number; long?: number } | undefined;
  const rangeSource = typeof throwRange?.normal === "number" ? throwRange : meleeOrShotRange;
  const range =
    typeof rangeSource?.normal === "number"
      ? { normal: quantity(rangeSource.normal, "ft"), long: typeof rangeSource.long === "number" ? quantity(rangeSource.long, "ft") : undefined }
      : undefined;

  const cost = parseItemCost(entry);
  const weight = parseItemWeight(entry);

  // Botte d'arme (V1-D7, retour utilisateur) : mecanique 2024 uniquement,
  // absente du SRD 5.1 — `entry.mastery` y est simplement absent, `mastery`
  // reste `undefined` pour ces armes plutot qu'une erreur.
  const masteryRaw = entry.mastery as SrdRecord | undefined;
  const masteryIndex = typeof masteryRaw?.index === "string" ? masteryRaw.index : undefined;

  const data = {
    category,
    is_ranged: weapon.isRanged,
    damage: { dice: damageDice, type: weapon.damageType ?? undefined },
    versatile_damage: versatileDamage,
    properties: weapon.properties.map((p) => ({ kind: "rule" as const, key: `weapon-property-${p}` })),
    mastery: masteryIndex ? { kind: "rule" as const, key: `weapon-mastery-${masteryIndex}` } : undefined,
    range,
    weight: weight !== null ? quantity(weight, "lb") : undefined,
    cost: cost ? quantity(cost.quantity, cost.unit) : undefined,
  };
  validateBlockData("weapon", data);
  return { block_type: "weapon", display: { label: "Arme", layout: "key_values" }, data, display_order: 150 };
}

function armorBlock(entry: SrdRecord): EntryBlock | null {
  const armor = parseArmorData(entry);
  if (!armor) return null;

  const category = armor.category.toLowerCase();
  if (category !== "light" && category !== "medium" && category !== "heavy" && category !== "shield") {
    throw new Error(`armor : categorie inconnue "${armor.category}" pour "${String(entry.name)}"`);
  }

  const armorClass = entry.armor_class as { max_bonus?: number } | undefined;
  const strMinimum = typeof entry.str_minimum === "number" && entry.str_minimum > 0 ? entry.str_minimum : undefined;
  const cost = parseItemCost(entry);
  const weight = parseItemWeight(entry);

  const data = {
    category,
    base_ac: armor.base,
    dex_bonus: armor.dexBonus,
    max_dex_bonus: typeof armorClass?.max_bonus === "number" ? armorClass.max_bonus : undefined,
    strength_minimum: strMinimum,
    stealth_disadvantage: entry.stealth_disadvantage === true ? true : undefined,
    weight: weight !== null ? quantity(weight, "lb") : undefined,
    cost: cost ? quantity(cost.quantity, cost.unit) : undefined,
  };
  validateBlockData("armor", data);
  return { block_type: "armor", display: { label: "Armure", layout: "key_values" }, data, display_order: 150 };
}


/**
 * V3-A6 — Declencheurs ecrits a la main pour les regles SRD qui en ont.
 *
 * Le JSON du SRD ne porte AUCUNE mecanique de declenchement : elle est en
 * prose (« au debut de chacun de ses tours... »). `data/srd/triggers-2024.json`
 * la traduit dans le vocabulaire ferme, entree par entree.
 *
 * Lu ici plutot que pose par un script a part : l'import RECREE les blocs
 * de chaque entree a chaque passage (`app.import_srd_entries`), donc un
 * bloc ajoute hors import serait efface au prochain `npm run ingest:srd` —
 * le piege qui vaut deja a `encounter-budget` d'etre rejoue a la main.
 */
const SRD_TRIGGERS: Record<string, { triggers?: unknown[] }> = JSON.parse(
  readFileSync(resolve(process.cwd(), "data/srd/triggers-2024.json"), "utf-8")
);

/**
 * V3.1-115 (ADR 0046) — Les regles de personnage de chaque ruleset officiel
 * (`data/srd/character-rules.json`, par `base_system`) : le SRD ne les porte
 * qu'en prose. Elles deviennent la fiche `character-rules`, recreee a chaque
 * import comme les autres ; une variante les surcharge champ par champ.
 */
const SRD_CHARACTER_RULES: Record<string, { character_rules?: unknown }> = JSON.parse(
  readFileSync(resolve(process.cwd(), "data/srd/character-rules.json"), "utf-8")
);
const CHARACTER_RULES_KEY = "character-rules";

function characterRulesEntry(baseSystem: string, sourceAttribution: string): TransformedEntry {
  const data = SRD_CHARACTER_RULES[baseSystem]?.character_rules;
  if (!data) throw new Error(`data/srd/character-rules.json : aucune regle de personnage pour ${baseSystem}`);
  validateBlockData("character_rules", data);
  return {
    entry_key: CHARACTER_RULES_KEY,
    entry_type: "rule",
    ai_digest: "Regles de personnage du ruleset : plafonds, generation des caracteristiques, charge, revente, table du multiclasse.",
    source_attribution: sourceAttribution,
    source_raw: { index: CHARACTER_RULES_KEY, name: "Character Rules" },
    blocks: [{ block_type: "character_rules", display: { label: "Règles de personnage", layout: "key_values" }, data: data as SrdRecord, display_order: 100 }],
    refs: [],
  };
}

function triggersBlock(entryKey: string): EntryBlock | null {
  const authored = SRD_TRIGGERS[entryKey];
  if (!authored?.triggers || authored.triggers.length === 0) return null;
  const data = { triggers: authored.triggers };
  // Valide ICI : une regle mal ecrite doit arreter l'import, jamais partir
  // en base pour y etre rejetee silencieusement a la lecture.
  validateBlockData("triggers", data);
  return { block_type: "triggers", display: { label: "Déclencheurs", layout: "key_values" }, data, display_order: 200 };
}

/**
 * V3.1-121 — Effets passifs ecrits a la main (`data/srd/modifiers-2024.json`),
 * meme raison et meme forme que les declencheurs ci-dessus : le SRD ne les
 * dit qu'en prose, et un bloc pose hors import serait efface au prochain
 * passage.
 */
const SRD_MODIFIERS: Record<string, { modifiers?: unknown[]; auras?: unknown[]; patches?: unknown[] }> = JSON.parse(
  readFileSync(resolve(process.cwd(), "data/srd/modifiers-2024.json"), "utf-8")
);

function modifiersBlock(entryKey: string): EntryBlock | null {
  const authored = SRD_MODIFIERS[entryKey];
  if (!authored) return null;
  const vide = (l: unknown[] | undefined) => !l || l.length === 0;
  if (vide(authored.modifiers) && vide(authored.auras) && vide(authored.patches)) return null;
  // V3.1-171 (ADR 0077) : les auras et retouches voyagent dans le même bloc que les modificateurs.
  const data = {
    modifiers: authored.modifiers ?? [],
    ...(vide(authored.auras) ? {} : { auras: authored.auras }),
    ...(vide(authored.patches) ? {} : { patches: authored.patches }),
  };
  validateBlockData("modifiers", data);
  return { block_type: "modifiers", display: { label: "Modificateurs", layout: "key_values" }, data, display_order: 190 };
}

/**
 * V3.1-116 — Choix accordes ecrits a la main (`data/srd/choices-2024.json`,
 * ADR 0046), meme raison que les effets passifs ci-dessus. Propres au SRD
 * 2024 : sous 2014, « Sens aiguises » accorde Perception sans choix, et
 * aucun historique n'accorde de don. Seules les fiches de trait, de don,
 * d'historique et d'aptitude de classe (V3.1-49 : Expertise, Argot des
 * voleurs) les recoivent : un index ne designe jamais autre chose.
 */
const SRD_CHOICES: Record<string, { grants?: unknown[]; presets?: Record<string, string[]> }> = JSON.parse(
  readFileSync(resolve(process.cwd(), "data/srd/choices-2024.json"), "utf-8")
);
// V4-58 : une fiche de lignage (Subspecies) porte la caractéristique d'incantation de ses sorts.
const CHOICE_CATEGORIES = new Set(["Traits", "Feats", "Backgrounds", "Features", "Subspecies"]);

/** Les clés d'origine (une par classe) qu'une aptitude fusionnée regroupe sous sa clé canonique, triées. */
function clesOriginales(remap: ReadonlyMap<string, string>, canonique: string): string[] {
  return [...remap.entries()].filter(([origine, cle]) => cle === canonique && origine !== canonique).map(([origine]) => origine).sort();
}

function choicesBlock(category: string, entryIndex: string, baseSystem: string): EntryBlock | null {
  if (baseSystem !== "dnd_srd_52" || !CHOICE_CATEGORIES.has(category)) return null;
  const authored = SRD_CHOICES[entryIndex];
  if (!authored?.grants) return null;
  const data = { grants: authored.grants, ...(authored.presets ? { presets: authored.presets } : {}) };
  validateBlockData("choices", data);
  return { block_type: "choices", display: { label: "Choix", layout: "key_values" }, data, display_order: 195 };
}

/**
 * V3.1-133 (ADR 0059, 0060) — Briques jouables ecrites a la main
 * (`data/srd/playable-2024.json`) : ressources declarees, activation, et ce
 * qui reste en texte (`coverage`). Meme raison que les declencheurs : le SRD
 * ne dit qu'en prose ce qu'une aptitude coute et produit, et un bloc pose
 * hors import serait efface au prochain passage. Propres au SRD 2024.
 */
const SRD_PLAYABLE: Record<string, { resources?: unknown; activation?: unknown; coverage?: unknown }> = JSON.parse(
  readFileSync(resolve(process.cwd(), "data/srd/playable-2024.json"), "utf-8")
);
const PLAYABLE_DISPLAY = {
  resources: { label: "Ressources", order: 210 },
  activation: { label: "Activations", order: 220 },
  coverage: { label: "Couverture", order: 230 },
} as const;

function playableBlocks(category: string, entryIndex: string, baseSystem: string): EntryBlock[] {
  // V3.1-167 : un index peut désigner un sort ET un équipement (« shield ») ; l'équipement ordinaire ne se joue pas.
  if (baseSystem !== "dnd_srd_52" || entryIndex.startsWith("_") || category === "Equipment") return [];
  // V4-118 (H6) : une sous-espèce et son trait partagent parfois l'index (« gnomish-lineage-rock-gnome ») ; la brique va au trait.
  if (category === "Species" || category === "Subspecies") return [];
  const authored = SRD_PLAYABLE[entryIndex];
  if (!authored) return [];
  const blocks: EntryBlock[] = [];
  for (const type of ["resources", "activation", "coverage"] as const) {
    const data = authored[type];
    if (data === undefined) continue;
    // Valide ICI : une brique mal ecrite arrete l'import (meme regle que les declencheurs).
    const valide = validateBlockData(type, data) as SrdRecord;
    blocks.push({ block_type: type, display: { label: PLAYABLE_DISPLAY[type].label, layout: "key_values" }, data: valide, display_order: PLAYABLE_DISPLAY[type].order });
  }
  return blocks;
}

/**
 * V3.1-113 — Incantation des classes (`data/srd/class-spellcasting.json`,
 * ADR 0045) : poids dans la table du multiclasse et magie de pacte, par
 * `base_system` (l'arrondi des demi-lanceurs differe entre 2014 et 2024).
 * Fusionnee dans le bloc `class_basics`.
 */
const SRD_CLASS_SPELLCASTING: Record<string, Record<string, Record<string, unknown>>> = JSON.parse(
  readFileSync(resolve(process.cwd(), "data/srd/class-spellcasting.json"), "utf-8")
);

function mergeClassSpellcasting(category: string, entryIndex: string, baseSystem: string, blocks: EntryBlock[]): void {
  if (category !== "Classes") return;
  const authored = SRD_CLASS_SPELLCASTING[baseSystem]?.[entryIndex];
  if (!authored) return;
  const block = blocks.find((b) => b.block_type === "class_basics");
  if (!block) throw new Error(`class-spellcasting.json : ${entryIndex} n'a pas de bloc class_basics`);
  Object.assign(block.data as Record<string, unknown>, authored);
  validateBlockData("class_basics", block.data);
}

/**
 * V3.1-52 — Ordre complet des caracteristiques par classe
 * (`data/srd/standard-array-2024.json`, tableau « Standard Array by Class »
 * du SRD 5.2.1) : remplace la seule caracteristique principale dans
 * `suggested_abilities`. Propre au SRD 2024. Une classe saisie mais jamais
 * rencontree arrete l'import (elle serait sinon ignoree en silence).
 */
const SRD_STANDARD_ARRAY: Record<string, unknown> = JSON.parse(
  readFileSync(resolve(process.cwd(), "data/srd/standard-array-2024.json"), "utf-8")
);
const mergedStandardArray = new Set<string>();

function mergeStandardArray(category: string, entryIndex: string, baseSystem: string, blocks: EntryBlock[]): void {
  if (category !== "Classes" || baseSystem !== "dnd_srd_52") return;
  const row = SRD_STANDARD_ARRAY[entryIndex];
  if (!row || typeof row !== "object") return;
  const block = blocks.find((b) => b.block_type === "class_basics");
  if (!block) throw new Error(`standard-array-2024.json : ${entryIndex} n'a pas de bloc class_basics`);
  (block.data as Record<string, unknown>).suggested_abilities = orderFromStandardArray(row as Record<string, number>);
  validateBlockData("class_basics", block.data);
  mergedStandardArray.add(entryIndex);
}

/**
 * V3.1-110 — Restriction de cible des sorts (`data/srd/spell-targets.json`,
 * ADR 0044), par `base_system` : posee sur le premier effet du sort. Un sort
 * sans bloc `effects` (Charme-personne n'a pas de degats) en recoit un, avec
 * sa sauvegarde si le SRD la declare. Un sort saisi mais jamais rencontre
 * arrete l'import (verifie a la fin de chaque edition) : il serait sinon
 * ignore en silence.
 */
const SRD_SPELL_TARGETS: Record<string, Record<string, Record<string, unknown>>> = JSON.parse(
  readFileSync(resolve(process.cwd(), "data/srd/spell-targets.json"), "utf-8")
);
const mergedSpellTargets = new Set<string>();

function mergeSpellTargets(category: string, item: SrdRecord, baseSystem: string, blocks: EntryBlock[]): void {
  if (category !== "Spells") return;
  const entryIndex = String(item.index);
  const target = SRD_SPELL_TARGETS[baseSystem]?.[entryIndex];
  if (!target) return;
  // V4-114 : une charge saisie entière (forme 2, `spell-effects-2024.json` « payload ») porte déjà son filtre de cible
  // (`targets.filter`) ; l'immunité à l'état posé est tranchée par l'état lui-même. Rien à fusionner sur un premier effet.
  if (baseSystem === "dnd_srd_52" && SRD_SPELL_EFFECTS[entryIndex]?.payload !== undefined) {
    mergedSpellTargets.add(`${baseSystem}/${entryIndex}`);
    return;
  }
  let block = blocks.find((b) => b.block_type === "effects");
  if (!block) {
    const dc = item.dc as SrdRecord | undefined;
    const dcAbility = (dc?.dc_type as SrdRecord | undefined)?.index;
    block = {
      block_type: "effects",
      display: { label: "Effets", layout: "formula_list" },
      data: {
        effects: [
          { id: "e1", save: typeof dcAbility === "string" ? { ability: dcAbility, effect_on_success: String(dc?.dc_success ?? "") } : undefined },
        ],
      },
      display_order: 300,
    };
    blocks.push(block);
  }
  const effects = (block.data as { effects: Record<string, unknown>[] }).effects;
  // V3.2-118 : `repeat_save` n'est pas une restriction de cible ; il va sur l'effet lui-même.
  const { repeat_save: repeatSave, ...cible } = target;
  effects[0] = { ...effects[0], target: cible, ...(repeatSave ? { repeat_save: repeatSave } : {}) };
  zEffectsV1.parse(block.data);
  mergedSpellTargets.add(`${baseSystem}/${entryIndex}`);
}

/**
 * V3.2-213 — Les briques des sorts que le JSON du SRD ne decrit pas
 * (`data/srd/spell-effects-2024.json`, ADR 0059) : energie au choix, rebond,
 * PV temporaires, detection, effet decrit. `effect` remplace le premier effet
 * du bloc `effects` (cree s'il manque), `scaling` la montee en puissance.
 * Propre au SRD 2024. Un sort saisi mais jamais rencontre arrete l'import.
 */
const SRD_SPELL_EFFECTS: Record<string, { effect?: Record<string, unknown>; payload?: unknown; scaling?: Record<string, string>; scaling_axis?: "slot_level" | "character_level"; area?: unknown }> = JSON.parse(
  readFileSync(resolve(process.cwd(), "data/srd/spell-effects-2024.json"), "utf-8")
);
const mergedSpellEffects = new Set<string>();

/**
 * La montée en puissance saisie (`scaling`) remplace celle du SRD : par l'emplacement, ou, V4-194, par le niveau
 * du personnage pour un sort mineur (`scaling_axis`, Éruption ensorcelée). Une charge entière (`payload`) la reçoit aussi.
 */
function poserLaMonteeSaisie(authored: { scaling?: Record<string, string>; scaling_axis?: "slot_level" | "character_level" }, blocks: EntryBlock[]): void {
  if (!authored.scaling) return;
  const scalingData = { axis: authored.scaling_axis ?? ("slot_level" as const), base: Number(Object.keys(authored.scaling)[0] ?? 1), rule: null, table: authored.scaling };
  validateBlockData("scaling", scalingData);
  const others = blocks.filter((b) => b.block_type !== "scaling");
  blocks.length = 0;
  blocks.push(...others, { block_type: "scaling", display: { label: "Montée en puissance", layout: "progression_table" }, data: scalingData, display_order: 400 });
}

function mergeSpellEffects(category: string, entryIndex: string, baseSystem: string, blocks: EntryBlock[]): void {
  if (category !== "Spells" || baseSystem !== "dnd_srd_52" || entryIndex.startsWith("_")) return;
  const authored = SRD_SPELL_EFFECTS[entryIndex];
  // V4-195 (Motif hypnotique) : la zone que la source du SRD ne donne pas (`area`, en mètres) va dans `spell_casting`.
  if (authored?.area !== undefined) {
    const casting = blocks.find((b) => b.block_type === "spell_casting");
    if (!casting) throw new Error(`spell-effects-2024.json : ${entryIndex} a une zone saisie mais pas de bloc spell_casting`);
    casting.data = { ...(casting.data as Record<string, unknown>), area: zEffectArea.parse(authored.area) };
  }
  // V4-151 : une charge entière déjà dans la forme 2 (le seuil de points de vie des mots de pouvoir), que la forme 1 ne sait pas dire.
  // Elle remplace tout le bloc `effects` ; la relecture v1 → v2 la laisse telle quelle.
  if (authored?.payload !== undefined) {
    const data = validateBlockData("effects", authored.payload);
    const others = blocks.filter((b) => b.block_type !== "effects");
    blocks.length = 0;
    blocks.push(...others, { block_type: "effects", display: { label: "Effets", layout: "formula_list" }, data, display_order: 300 });
    poserLaMonteeSaisie(authored, blocks);
    mergedSpellEffects.add(entryIndex);
    return;
  }
  if (!authored?.effect) return;
  const { formula, ...rest } = authored.effect;
  const parsed = typeof formula === "string" ? tryParseDiceFormula(formula) : undefined;
  if (typeof formula === "string" && !parsed) throw new Error(`spell-effects-2024.json : formule illisible pour ${entryIndex} : ${formula}`);
  const effect = { id: "e1", ...rest, ...(parsed ? { formula: parsed } : {}) };
  let block = blocks.find((b) => b.block_type === "effects");
  if (!block) {
    block = { block_type: "effects", display: { label: "Effets", layout: "formula_list" }, data: { effects: [] }, display_order: 300 };
    blocks.push(block);
  }
  const effects = (block.data as { effects: Record<string, unknown>[] }).effects;
  effects[0] = effect;
  zEffectsV1.parse(block.data);
  poserLaMonteeSaisie(authored, blocks);
  mergedSpellEffects.add(entryIndex);
}

/**
 * V4-117 (brique C15) — Les créatures convoquées du SRD 2024 dont le profil
 * suit le niveau du sort (`data/srd/summoned-creatures-2024.json`) : le SRD
 * les imprime dans la fiche du sort, `srd-2024.json` ne les a pas. Ajoutées
 * aux monstres, dans la même forme ; `profile_formulas` va dans leur bloc
 * `stat_block`, la traduction française est posée après l'import. Propres au
 * SRD 2024.
 */
interface SummonedCreatureSource {
  record: SrdRecord;
  profile_formulas: Record<string, string | number>;
  fr: { name: string; blocks: { description?: unknown; traits?: { traits: { name: string; description: string }[] }; actions?: { actions: { name: string; description: string }[] } } };
}
const SRD_SUMMONED_CREATURES: Record<string, SummonedCreatureSource> = Object.fromEntries(
  Object.entries(JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/summoned-creatures-2024.json"), "utf-8")) as Record<string, unknown>).filter(
    ([key]) => !key.startsWith("_")
  ) as [string, SummonedCreatureSource][]
);

/**
 * V4-136 — Les 28 Manifestations occultes du SRD 5.2.1 (`data/srd/invocations-2024.json`) :
 * `srd-2024.json` n'en porte que l'annonce. Ajoutées aux dons (catégorie `eldritch-invocation`),
 * leurs prérequis écrits en conditions (`class_level`, `feat`), la traduction française posée
 * après l'import. Elles remplacent les 21 fiches 2014 gardées sous les mêmes clés
 * (`SUPERSEDED_2014_INDICES.Features`). Propres au SRD 2024.
 */
interface InvocationSource {
  record: SrdRecord;
  prerequisites: Prerequisite[];
  fr: { name: string; description: string };
}
const SRD_INVOCATIONS: Record<string, InvocationSource> = Object.fromEntries(
  Object.entries(JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/invocations-2024.json"), "utf-8")) as Record<string, unknown>).filter(
    ([key]) => !key.startsWith("_")
  ) as [string, InvocationSource][]
);

function invocationRecords(baseSystem: string): SrdRecord[] {
  return baseSystem === "dnd_srd_52" ? Object.values(SRD_INVOCATIONS).map((c) => c.record) : [];
}

function invocationPrerequisitesBlock(entry: SrdRecord): EntryBlock | null {
  const authored = SRD_INVOCATIONS[String(entry.index)];
  if (!authored || authored.prerequisites.length === 0) return null;
  const data = { all: authored.prerequisites };
  validateBlockData("prerequisites", data);
  return { block_type: "prerequisites", display: { label: "Prérequis", layout: "chips" }, data, display_order: 120 };
}

function summonedCreatureRecords(baseSystem: string): SrdRecord[] {
  return baseSystem === "dnd_srd_52" ? Object.values(SRD_SUMMONED_CREATURES).map((c) => c.record) : [];
}

function mergeSummonProfile(category: string, entryIndex: string, baseSystem: string, blocks: EntryBlock[]): void {
  if (category !== "Monsters" || baseSystem !== "dnd_srd_52") return;
  const authored = SRD_SUMMONED_CREATURES[entryIndex];
  if (!authored) return;
  const stat = blocks.find((b) => b.block_type === "stat_block");
  if (!stat) throw new Error(`summoned-creatures-2024.json : ${entryIndex} sans bloc stat_block`);
  const formulas: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(authored.profile_formulas)) {
    if (key === "base_level") formulas[key] = value;
    else if (typeof value === "string") formulas[key] = parseFormula(value);
    else throw new Error(`summoned-creatures-2024.json : ${entryIndex}.${key} n'est pas une formule`);
  }
  stat.data = validateBlockData("stat_block", { ...(stat.data as SrdRecord), profile_formulas: formulas }) as SrdRecord;
}

/**
 * La traduction officielle d'une créature convoquée : la traduction remplace
 * le bloc entier à la lecture, donc les actions gardent leurs dégâts et leur
 * bonus (ceux du bloc anglais), avec le nom et le texte français.
 */
function summonedCreatureTranslation(entry: TransformedEntry): { name: string; blocks: Record<string, unknown> } | null {
  const authored = SRD_SUMMONED_CREATURES[entry.entry_key];
  if (!authored) return null;
  const blocks: Record<string, unknown> = {};
  if (authored.fr.blocks.description) blocks.description = authored.fr.blocks.description;
  if (authored.fr.blocks.traits) blocks.traits = validateBlockData("traits", authored.fr.blocks.traits);
  const en = entry.blocks.find((b) => b.block_type === "actions")?.data as { actions: SrdRecord[] } | undefined;
  const fr = authored.fr.blocks.actions?.actions;
  if (en && fr) {
    if (fr.length !== en.actions.length) throw new Error(`summoned-creatures-2024.json : ${entry.entry_key}, ${fr.length} actions en français pour ${en.actions.length}`);
    blocks.actions = validateBlockData("actions", { actions: en.actions.map((a, i) => ({ ...a, name: fr[i].name, description: fr[i].description })) });
  }
  return { name: authored.fr.name, blocks };
}

/**
 * V4-55 — La fiche de sort en version 2 (ADR 0152) : une fois les briques
 * fusionnées en forme 1 (SRD, `spell-targets.json`, `spell-effects-2024.json`),
 * `spell_casting` et `effects` passent par la même relecture que la base
 * (`spellCastingV1ToV2`, `effectsV1ToV2`), avec le tableau brut et
 * l'incantation comme blocs voisins. Une seule conversion, donc un sort
 * importé et un sort relu ont exactement la même forme. L'attaque de sort
 * attend l'effet `attack` (V4-104) : elle arrête l'import tant qu'il manque.
 */
function finalizeSpellBlocks(category: string, blocks: EntryBlock[]): void {
  if (category !== "Spells") return;
  const siblings = new Map<string, unknown>(blocks.map((b) => [b.block_type, b.data]));
  const casting = blocks.find((b) => b.block_type === "spell_casting");
  if (casting) {
    casting.data = validateBlockData("spell_casting", spellCastingV1ToV2(casting.data, siblings));
  }
  const effects = blocks.find((b) => b.block_type === "effects");
  if (effects) {
    effects.data = validateBlockData("effects", effectsV1ToV2(effects.data, siblings));
  }
}

/**
 * V4-192 — un sort à effet qui dure (Bénédiction) saisi dans `spell-effects-2024.json` se joue en solo par
 * sa charge ; la table ne le montre que s'il porte un bloc `activation`. Sa carte se déduit de la charge
 * et de l'incantation (`carteDuSort`), une seule saisie. Une activation écrite à la main l'emporte.
 */
function poserLaCarteDuSort(category: string, entryIndex: string, name: string, baseSystem: string, blocks: EntryBlock[]): void {
  if (category !== "Spells" || baseSystem !== "dnd_srd_52" || !mergedSpellEffects.has(entryIndex)) return;
  if (blocks.some((b) => b.block_type === "activation")) return;
  const casting = zSpellCastingBlockData.safeParse(blocks.find((b) => b.block_type === "spell_casting")?.data);
  const effets = zEffectsBlockData.safeParse(blocks.find((b) => b.block_type === "effects")?.data);
  if (!casting.success || !effets.success) return;
  const carte = carteDuSort({ key: entryIndex, label: { en: name }, casting: casting.data, effets: effets.data });
  if (!carte) return;
  const data = validateBlockData("activation", carte) as SrdRecord;
  blocks.push({ block_type: "activation", display: { label: PLAYABLE_DISPLAY.activation.label, layout: "key_values" }, data, display_order: PLAYABLE_DISPLAY.activation.order });
}

function assertSpellEffectsMerged(baseSystem: string): void {
  if (baseSystem !== "dnd_srd_52") return;
  const missing = Object.keys(SRD_SPELL_EFFECTS).filter((key) => !key.startsWith("_") && !mergedSpellEffects.has(key));
  if (missing.length > 0) throw new Error(`spell-effects-2024.json : sorts introuvables : ${missing.join(", ")}`);
}

function assertStandardArrayMerged(baseSystem: string): void {
  if (baseSystem !== "dnd_srd_52") return;
  const missing = Object.keys(SRD_STANDARD_ARRAY).filter((key) => !key.startsWith("_") && !mergedStandardArray.has(key));
  if (missing.length > 0) throw new Error(`standard-array-2024.json : classes introuvables : ${missing.join(", ")}`);
}

function assertSpellTargetsMerged(baseSystem: string): void {
  const missing = Object.keys(SRD_SPELL_TARGETS[baseSystem] ?? {}).filter((key) => !mergedSpellTargets.has(`${baseSystem}/${key}`));
  if (missing.length > 0) throw new Error(`spell-targets.json : sorts introuvables dans ${baseSystem} : ${missing.join(", ")}`);
}

/**
 * V4-57 (ADR 0155) — Sorts accordés d'office par une aptitude (sorts du
 * domaine, du serment, du patron), écrits à la main d'après leur table
 * (`data/srd/granted-spells-2024.json`) : le SRD ne les porte qu'en prose.
 * Même raison que les modificateurs : un bloc posé hors import serait
 * effacé au prochain passage. Propres au SRD 2024.
 */
const SRD_GRANTED_SPELLS: Record<string, { spells?: unknown[] }> = JSON.parse(
  readFileSync(resolve(process.cwd(), "data/srd/granted-spells-2024.json"), "utf-8")
);

function grantedSpellsBlock(category: string, entryIndex: string, baseSystem: string): EntryBlock | null {
  // V4-58 : une fiche de lignage (Subspecies) accorde aussi ses sorts par niveau.
  // V4-136 : un don aussi (Manifestations occultes : armure du mage, appel de familier sans emplacement).
  if (baseSystem !== "dnd_srd_52" || (category !== "Features" && category !== "Subspecies" && category !== "Feats") || entryIndex.startsWith("_")) return null;
  const authored = SRD_GRANTED_SPELLS[entryIndex];
  if (!authored?.spells) return null;
  const data = { spells: authored.spells };
  validateBlockData("granted_spells", data);
  return { block_type: "granted_spells", display: { label: "Sorts toujours préparés", layout: "table" }, data, display_order: 185 };
}

/**
 * V4-211 (brique A14, ADR 0190) — Ce qu'une règle propose de cocher au moment d'un jet (Témérité, Métamagie…),
 * écrit à la main d'après le texte (`data/srd/roll-options-2024.json`). Une fiche saisie mais jamais rencontrée
 * arrête l'import complet : ses pastilles manqueraient à l'écran sans un mot. Propre au SRD 2024.
 */
const SRD_ROLL_OPTIONS: Record<string, { options?: unknown[] }> = JSON.parse(
  readFileSync(resolve(process.cwd(), "data/srd/roll-options-2024.json"), "utf-8")
);
const mergedRollOptions = new Set<string>();

function rollOptionsBlock(category: string, entryIndex: string, baseSystem: string): EntryBlock | null {
  // Un index peut désigner aussi un équipement ou une sous-espèce (V3.1-167, V4-118) : seules les fiches qui se jouent.
  if (baseSystem !== "dnd_srd_52" || !["Features", "Feats", "Traits", "Spells"].includes(category) || entryIndex.startsWith("_")) return null;
  const authored = SRD_ROLL_OPTIONS[entryIndex];
  if (!authored?.options) return null;
  const data = validateBlockData("roll_options", { options: authored.options }) as SrdRecord;
  mergedRollOptions.add(entryIndex);
  return { block_type: "roll_options", display: { label: "Options au jet", layout: "key_values" }, data, display_order: 222 };
}

function assertRollOptionsMerged(baseSystem: string): void {
  if (baseSystem !== "dnd_srd_52") return;
  const missing = Object.keys(SRD_ROLL_OPTIONS).filter((k) => !k.startsWith("_") && !mergedRollOptions.has(k));
  if (missing.length > 0) throw new Error(`roll-options-2024.json : fiches introuvables dans ${baseSystem} : ${missing.join(", ")}`);
}

/**
 * Tous les champs du schema sont optionnels (V1-D1) : `null` seulement si
 * aucun n'a pu etre rempli, pour eviter un bloc "present" mais vide de sens
 * (qui masquerait a tort le signal "regle incomplete").
 */
/**
 * V4-59 (ADR 0157) — ce que font les objets magiques du SRD 2024, écrit à la main d'après le texte
 * (`data/srd/objets-2024.json`) : charges, « lance un sort », bonus, et ce que la fiche reçoit à l'obtention.
 */
const SRD_OBJETS: Record<string, { receives?: string; resources?: unknown[]; activation?: unknown; modifiers?: { modifiers: unknown[] } }> = JSON.parse(
  readFileSync(resolve(process.cwd(), "data/srd/objets-2024.json"), "utf-8")
);

/** V4-132 — les objets jetés ou posés du SRD 5.1 (2014), selon leurs règles de 2014 (`data/srd/objets-2014.json`). */
const SRD_OBJETS_2014: typeof SRD_OBJETS = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/objets-2014.json"), "utf-8"));

function objetBlocks(index: string, edition: "2014" | "2024" = "2024"): EntryBlock[] {
  const authored = index.startsWith("_") ? undefined : (edition === "2014" ? SRD_OBJETS_2014 : SRD_OBJETS)[index];
  if (!authored) return [];
  const blocks: EntryBlock[] = [];
  if (authored.resources) {
    const data = validateBlockData("resources", { resources: authored.resources }) as SrdRecord;
    blocks.push({ block_type: "resources", display: { label: PLAYABLE_DISPLAY.resources.label, layout: "key_values" }, data, display_order: PLAYABLE_DISPLAY.resources.order });
  }
  if (authored.activation) {
    const data = validateBlockData("activation", authored.activation) as SrdRecord;
    blocks.push({ block_type: "activation", display: { label: PLAYABLE_DISPLAY.activation.label, layout: "key_values" }, data, display_order: PLAYABLE_DISPLAY.activation.order });
  }
  if (authored.modifiers) {
    const data = validateBlockData("modifiers", authored.modifiers) as SrdRecord;
    blocks.push({ block_type: "modifiers", display: { label: "Modificateurs", layout: "key_values" }, data, display_order: 190 });
  }
  return blocks;
}

function itemPropertiesBlock(entry: SrdRecord, sourceAttribution: string): EntryBlock | null {
  const cost = parseItemCost(entry);
  const weight = parseItemWeight(entry);
  const rarityRaw = entry.rarity as SrdRecord | undefined;
  const rarity = typeof rarityRaw?.name === "string" ? rarityRaw.name : undefined;

  const descArr = Array.isArray(entry.desc) ? (entry.desc as unknown[]) : typeof entry.desc === "string" ? [entry.desc] : [];
  const firstLine = typeof descArr[0] === "string" ? (descArr[0] as string) : "";
  // V4-59 : le SRD 2024 le dit dans `attunement` ; le 2014, dans la première ligne de la description.
  const requiresAttunement = entry.attunement === true || /requires attunement/i.test(firstLine) ? true : undefined;

  const gearCategory = entry.gear_category as SrdRecord | undefined;
  const equipmentCategory = entry.equipment_category as SrdRecord | undefined;
  const category =
    (typeof gearCategory?.name === "string" ? gearCategory.name : undefined) ??
    (typeof equipmentCategory?.name === "string" ? equipmentCategory.name : undefined);

  // Champs ajoutes en V1-D7 (bloc unique pour item/magic_item/mount, retour
  // utilisateur) : `limited-to` (23 objets sur 262, ex. "Nain ou creature en
  // Harmonie avec une Ceinture de force naine"), `capacity` (uniquement les
  // montures, texte SRD deja mis en forme, ex. "450 lb.", jamais reparse),
  // `contents` (paquetages d'aventurier — chaque objet inclus EST une
  // reference, meme motif que `background.equipment_options[].items`).
  const attunementRestriction = typeof entry["limited-to"] === "string" ? (entry["limited-to"] as string) : undefined;
  const capacity = typeof entry.capacity === "string" ? (entry.capacity as string) : undefined;
  const rawContents = Array.isArray(entry.contents) ? (entry.contents as SrdRecord[]) : [];
  const contents = rawContents
    .map((c) => {
      const item = c.item as SrdRecord | undefined;
      const index = item?.index;
      const name = item?.name;
      if (typeof index !== "string" || typeof name !== "string" || typeof c.quantity !== "number") return null;
      return { ref: { kind: "rule" as const, key: index }, label: name, quantity: c.quantity };
    })
    .filter((c): c is { ref: { kind: "rule"; key: string }; label: string; quantity: number } => c !== null);

  // V4-89 : la liste « Artisanat » d'un outil (SRD 2024, `craft`), lue par la fabrication.
  const crafts = Array.isArray(entry.craft)
    ? [...new Set((entry.craft as SrdRecord[]).map((c) => c.index).filter((i): i is string => typeof i === "string"))]
    : [];

  // V4-59 (ADR 0157) : la restriction lisible par le moteur, et ce que la fiche reçoit à l'obtention.
  const attunementBy = attunementByFromSrd(attunementRestriction);
  const recoit = sourceAttribution === "SRD 5.2.1" && typeof entry.index === "string" ? SRD_OBJETS[entry.index]?.receives : undefined;

  const data = {
    weight: weight !== null ? quantity(weight, "lb") : undefined,
    cost: cost ? quantity(cost.quantity, cost.unit) : undefined,
    rarity,
    // V3.1-53 : un lot (20 fleches pour 1 po et 1 lb) ; poids et prix restent ceux du lot.
    bundle_size: typeof entry.quantity === "number" && entry.quantity > 1 ? entry.quantity : undefined,
    requires_attunement: requiresAttunement,
    attunement_restriction: attunementRestriction,
    attunement_by: attunementBy ?? undefined,
    receives: recoit,
    category,
    capacity,
    contents: contents.length > 0 ? contents : undefined,
    crafts: crafts.length > 0 ? crafts : undefined,
  };
  if (
    !data.weight &&
    !data.cost &&
    !data.rarity &&
    !data.requires_attunement &&
    !data.attunement_restriction &&
    !data.receives &&
    !data.category &&
    !data.capacity &&
    !data.contents &&
    !data.crafts
  )
    return null;

  validateBlockData("item_properties", data);
  return { block_type: "item_properties", display: { label: "Proprietes", layout: "key_values" }, data, display_order: 150 };
}

/** Chaine ou reference {index,name} -> libelle exploitable ; `null` si aucun des deux. */
function stringOrNameList(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out = (raw as unknown[])
    .map((v) => {
      if (typeof v === "string") return v;
      const named = v as SrdRecord;
      return typeof named?.name === "string" ? named.name : null;
    })
    .filter((v): v is string => typeof v === "string");
  return out.length > 0 ? out : undefined;
}

/** `null` si un des faits obligatoires du schema est absent — n'arrive jamais sur le SRD reel (verifie : 334/334 monstres 2014, 3/3 2024), un declencheur serait un vrai probleme de donnee. */
function statBlockBlock(entry: SrdRecord): EntryBlock | null {
  const acEntries = entry.armor_class as SrdRecord[] | undefined;
  const ac = Array.isArray(acEntries) && typeof acEntries[0]?.value === "number" ? (acEntries[0].value as number) : undefined;
  if (ac === undefined) throw new Error(`stat_block : CA introuvable pour "${String(entry.name)}"`);
  if (typeof entry.hit_points !== "number") throw new Error(`stat_block : PV introuvables pour "${String(entry.name)}"`);
  if (typeof entry.hit_dice !== "string") throw new Error(`stat_block : de de vie introuvable pour "${String(entry.name)}"`);

  const abilityFields = { str: entry.strength, dex: entry.dexterity, con: entry.constitution, int: entry.intelligence, wis: entry.wisdom, cha: entry.charisma };
  for (const [key, value] of Object.entries(abilityFields)) {
    if (typeof value !== "number") throw new Error(`stat_block : caracteristique ${key} introuvable pour "${String(entry.name)}"`);
  }

  // V4-60 (ADR 0160) : les vitesses typées, en mètres, lues une fois ici.
  const speedRaw = entry.speed as SrdRecord | undefined;
  const speed = vitessesDuTexte(speedRaw && typeof speedRaw === "object" ? speedRaw : {});

  const sensesRaw = entry.senses as SrdRecord | undefined;
  const senses: Record<string, string> = {};
  if (sensesRaw && typeof sensesRaw === "object") {
    for (const [k, v] of Object.entries(sensesRaw)) senses[k] = String(v);
  }

  // `proficiencies` d'un monstre porte le bonus deja total (ex. {value: 6,
  // proficiency: {index: "skill-stealth"}}), pas un modificateur brut a
  // combiner plus tard — forme differente de `proficiencies` sur une classe.
  const savingThrows: { ability: string; bonus: number }[] = [];
  const skills: { name: string; bonus: number }[] = [];
  const profRaw = entry.proficiencies;
  if (Array.isArray(profRaw)) {
    for (const p of profRaw as SrdRecord[]) {
      const prof = p.proficiency as SrdRecord | undefined;
      const idx = typeof prof?.index === "string" ? prof.index : undefined;
      const bonus = typeof p.value === "number" ? p.value : undefined;
      if (!idx || bonus === undefined) continue;
      if (idx.startsWith("saving-throw-")) savingThrows.push({ ability: idx.replace("saving-throw-", ""), bonus });
      else if (idx.startsWith("skill-")) skills.push({ name: typeof prof?.name === "string" ? prof.name : idx, bonus });
    }
  }

  const data = {
    size: String(entry.size ?? ""),
    creature_type: String(entry.type ?? ""),
    alignment: typeof entry.alignment === "string" ? entry.alignment : undefined,
    armor_class: ac,
    hit_points: entry.hit_points,
    hit_dice: entry.hit_dice,
    speed,
    abilities: abilityFields as Record<"str" | "dex" | "con" | "int" | "wis" | "cha", number>,
    saving_throws: savingThrows.length > 0 ? savingThrows : undefined,
    skills: skills.length > 0 ? skills : undefined,
    damage_vulnerabilities: stringOrNameList(entry.damage_vulnerabilities),
    damage_resistances: stringOrNameList(entry.damage_resistances),
    damage_immunities: stringOrNameList(entry.damage_immunities),
    condition_immunities: stringOrNameList(entry.condition_immunities),
    senses: Object.keys(senses).length > 0 ? senses : undefined,
    languages: typeof entry.languages === "string" ? entry.languages : undefined,
    challenge_rating: typeof entry.challenge_rating === "number" ? entry.challenge_rating : 0,
    proficiency_bonus: typeof entry.proficiency_bonus === "number" ? entry.proficiency_bonus : 2,
  };
  validateBlockData("stat_block", data);
  return { block_type: "stat_block", display: { label: "Caractéristiques", layout: "key_values" }, data, display_order: 150 };
}

/**
 * V4-60 (ADR 0160) — les entrées d'action d'un monstre : texte, `id` stable
 * (clé du nom anglais) et briques (`play`), lues une fois dans le texte du SRD
 * 2024 (`jeuDuTexte`), à défaut dans les champs structurés du SRD 2014
 * (`jeuDesChamps`). Le texte reste, la traduction ne remplace que les mots.
 */
function actionEntries(raw: SrdRecord[], cost: CreatureActionCost, incantationDeBase?: CreatureSpellcasting): ActionEntry[] {
  const lues = raw
    .map((a) => {
      const name = String(a.name ?? "");
      const description = extractProse(a) ?? "";
      if (!name || !description) return null;
      const damageRaw = Array.isArray(a.damage) ? (a.damage as SrdRecord[]) : [];
      const damage = damageRaw
        .map((d) => {
          const dice = typeof d.damage_dice === "string" ? tryParseDiceFormula(d.damage_dice) : undefined;
          if (!dice) return null;
          const damageType = d.damage_type as SrdRecord | undefined;
          const type = typeof damageType?.name === "string" ? damageType.name : undefined;
          return { dice, type };
        })
        .filter((d): d is { dice: FormulaNode; type: string | undefined } => d !== null);
      return { a, name, description, damage };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
  const voisines = lues.map((x) => ({ id: idDeCreature(x.name), name: x.name }));
  return lues.map(({ a, name, description, damage }) => {
    const duTexte = jeuDuTexte({ name, text: description }, voisines, cost, incantationDeBase);
    const play = actionJouee(duTexte) ? duTexte : jeuDesChamps(a, duTexte);
    return {
      id: idDeCreature(name),
      name,
      description,
      attack_bonus: typeof a.attack_bonus === "number" ? a.attack_bonus : undefined,
      damage: damage.length > 0 ? damage : undefined,
      play,
    };
  });
}

/** `null` sans action listee (4 monstres du SRD 2014 : Grenouille, Hippocampe, Choqueur, Brume de vampire) — l'entree reste "incomplete", fidele a la donnee source. V4-60 : les réactions du SRD 2014 (Parade) rejoignent les actions, avec leur coût. */
function actionsBlock(entry: SrdRecord): EntryBlock | null {
  const raw = entry.actions;
  if (!Array.isArray(raw)) return null;
  // V4-184 : une action bonus ou une réaction qui lance un sort « using the same spellcasting ability as Spellcasting »
  // (Foulée brumeuse du mage, du géant des nuages) reprend la caractéristique et le DD de l'incantation de la fiche.
  const principales = actionEntries(raw as SrdRecord[], "action");
  const base = principales.find((a) => a.play?.spellcasting && /^spellcasting\b/i.test(a.name))?.play?.spellcasting;
  const actions = [
    ...(base ? actionEntries(raw as SrdRecord[], "action", base) : principales),
    ...(Array.isArray(entry.bonus_actions) ? actionEntries(entry.bonus_actions as SrdRecord[], "bonus", base) : []),
    ...(Array.isArray(entry.reactions) ? actionEntries(entry.reactions as SrdRecord[], "reaction", base) : []),
  ];
  if (actions.length === 0) return null;

  const data = { actions };
  validateBlockData("actions", data);
  return { block_type: "actions", display: { label: "Actions", layout: "key_values" }, data, display_order: 350 };
}

/**
 * `null` sans action legendaire listee (la grande majorite des monstres) —
 * jamais requis, voir REQUIRED_BLOCKS. Meme forme et meme logique que
 * `actionsBlock` (V1-E4b, retour utilisateur : "il manque les actions
 * legendaires") : le SRD porte les memes champs `attack_bonus`/`damage` sur
 * `entry.legendary_actions` que sur `entry.actions` (verifie sur Aboleth,
 * "Psychic Drain" a un `damage` sans `attack_bonus`). V4-60 : le coût
 * légendaire de chaque action, et les utilisations par round.
 */
function legendaryActionsBlock(entry: SrdRecord): EntryBlock | null {
  const raw = entry.legendary_actions;
  if (!Array.isArray(raw)) return null;
  const actions = actionEntries(raw as SrdRecord[], "legendary");
  if (actions.length === 0) return null;
  const uses = utilisationsLegendaires(entry);
  const data = { actions, ...(uses ? { uses } : {}) };
  validateBlockData("legendary_actions", data);
  return { block_type: "legendary_actions", display: { label: "Actions legendaires", layout: "key_values" }, data, display_order: 360 };
}

/** « Legendary Action Uses: 3 (4 in Lair) » quand la donnée le dit ; sinon les 3 utilisations du SRD 2014, s'il y a des actions légendaires. */
function utilisationsLegendaires(entry: SrdRecord): { count: number; lair_count?: number } | undefined {
  const texte = typeof entry.legendary_desc === "string" ? entry.legendary_desc : "";
  const m = /Legendary Action Uses:\s*(\d+)(?:\s*\((\d+) in Lair\))?/i.exec(texte) ?? /can take (\d+) legendary actions/i.exec(texte);
  if (!m) return undefined;
  return { count: Number(m[1]), ...(m[2] ? { lair_count: Number(m[2]) } : {}) };
}

/** `null` sans aptitude speciale listee (beaucoup de creatures de faible FP n'en ont aucune) — jamais requis, voir REQUIRED_BLOCKS. */
function traitsBlock(entry: SrdRecord): EntryBlock | null {
  const raw = entry.special_abilities;
  if (!Array.isArray(raw)) return null;
  // V4-60 : `id` stable et usage borné (« Legendary Resistance (3/Day, or 4/Day in Lair) »).
  const traits = (raw as SrdRecord[])
    .map((t) => {
      const name = String(t.name ?? "");
      const usage = usageDuNom(name) ?? usageDesChamps(t);
      return { id: idDeCreature(name), name, description: extractProse(t) ?? "", ...(usage ? { usage } : {}) };
    })
    .filter((t) => t.name && t.description);
  if (traits.length === 0) return null;

  const data = { traits };
  validateBlockData("traits", data);
  return { block_type: "traits", display: { label: "Aptitudes speciales", layout: "key_values" }, data, display_order: 340 };
}

/**
 * Decoupe `entry.description` (Condition, prose libre "While you have the
 * X condition, you experience the following effect(s).\n**Titre.**
 * texte...") en effets nommes (V1-D7, sur retour utilisateur explicite :
 * "il n'y a pas de bloc de description, mais ca reste des blocs de
 * conditions... il faut creer un bloc de conditions"). La phrase d'intro
 * (premiere ligne) est ecartee : pur remplissage, deja implicite par le
 * titre de la fiche elle-meme. Le bloc `description` (repli generique,
 * `transformEntry`) reste present a cote de celui-ci — pas pour la prose
 * SRD (redondante avec les effets ci-dessous), mais comme support du lore
 * invente ecrit a la main (meme motif qu'Historique/background, sur
 * nouveau retour utilisateur : une phrase courte, parfois amusante, avant
 * le bloc mecanique). `null` si aucune ligne ne correspond au motif
 * "**Titre.** texte" (fiche source inattendue, jamais silencieusement vide).
 */
function conditionEffectsBlock(entry: SrdRecord): EntryBlock | null {
  const prose = extractProse(entry);
  if (!prose) return null;

  const effects = prose
    .split("\n")
    .slice(1)
    .map((line) => {
      const match = line.match(/^\*\*([^*]+?)\.?\*\*\s*([\s\S]*)$/);
      if (!match) return null;
      return { name: match[1], description: match[2] };
    })
    .filter((e): e is { name: string; description: string } => e !== null && e.name !== "" && e.description !== "");
  if (effects.length === 0) return null;

  // V4-56 : les briques de l'état (V4-105) rejoignent sa fiche ; la prose reste pour l'affichage détaillé.
  const effect = SRD_CONDITION_EFFECTS[String(entry.index)];
  const data = { effects, ...(effect ? { effect } : {}) };
  validateBlockData("condition_effects", data);
  return { block_type: "condition_effects", display: { label: "Effets", layout: "key_values" }, data, display_order: 150 };
}

function isAbilityKey(value: string): value is Ability {
  return (ABILITIES as readonly string[]).includes(value);
}

/**
 * `null` sans prerequis (l'immense majorite des dons) — jamais requis. Trois
 * formes dans le SRD : 2014 (`[{ability_score, minimum_score}]`), 2024
 * (`{minimum_level?, feature_named?}`) et, en plus, `prerequisite_options`
 * (une caracteristique parmi plusieurs). V4-56 : rendues en conditions.
 */
function prerequisitesBlock(entry: SrdRecord): EntryBlock | null {
  // V4-56 : des conditions lues par le moteur (`prerequisites` v2), plus des textes.
  const raw = entry.prerequisites;
  const all: Prerequisite[] = [];

  const abilityOf = (p: SrdRecord): { ability: Ability; min: number } | null => {
    const index = (p.ability_score as SrdRecord | undefined)?.index;
    return typeof index === "string" && isAbilityKey(index) && typeof p.minimum_score === "number" ? { ability: index, min: p.minimum_score } : null;
  };

  if (Array.isArray(raw)) {
    // SRD 2014 : une liste de minimums de caractéristique, tous exigés.
    for (const p of raw as SrdRecord[]) {
      const a = abilityOf(p);
      if (a) all.push({ kind: "ability", any: [a] });
    }
  } else if (raw && typeof raw === "object") {
    const p = raw as SrdRecord;
    if (typeof p.minimum_level === "number") all.push({ kind: "level", min: p.minimum_level });
    if (typeof p.feature_named === "string") all.push(parsePrerequisiteText(p.feature_named));
  }
  // SRD 2024 : « Force ou Dextérité 13 » (Lutteur), une option parmi plusieurs.
  const options = (entry.prerequisite_options as SrdRecord | undefined)?.from as SrdRecord | undefined;
  if (Array.isArray(options?.options)) {
    const any = (options.options as SrdRecord[]).map(abilityOf).filter((a): a is { ability: Ability; min: number } => a !== null);
    if (any.length > 0) all.push({ kind: "ability", any });
  }
  if (all.length === 0) return null;

  const data = { all };
  validateBlockData("prerequisites", data);
  return { block_type: "prerequisites", display: { label: "Prérequis", layout: "chips" }, data, display_order: 120 };
}

/** V4-56 : le choix qu'un don repris doit changer (Initié à la magie : une autre liste à chaque fois). */
const FEAT_DISTINCT_CHOICE: Readonly<Record<string, string>> = {
  "magic-initiate": "list",
  // V4-136 : une manifestation répétable porte sur un autre sort mineur, ou un autre don d'origine.
  "eldritch-invocation-agonizing-blast": "cantrip",
  "eldritch-invocation-eldritch-spear": "cantrip",
  "eldritch-invocation-repelling-blast": "cantrip",
  "eldritch-invocation-lessons-of-the-first-ones": "feat",
};

/** V4-56 : l'identité d'un don — sa catégorie (`type` du SRD 2024) et s'il se reprend. Le SRD 2014 ne classe pas ses dons : général. */
function featBlock(entry: SrdRecord): EntryBlock {
  const type = typeof entry.type === "string" ? entry.type : "general";
  const index = String(entry.index);
  const data = {
    category: (FEAT_CATEGORIES as readonly string[]).includes(type) ? type : "general",
    ...(entry.repeatable ? { repeatable: FEAT_DISTINCT_CHOICE[index] ? { distinct_choice: FEAT_DISTINCT_CHOICE[index] } : {} } : {}),
  };
  validateBlockData("feat", data);
  return { block_type: "feat", display: { label: "Don", layout: "chips" }, data, display_order: 110 };
}

/** armure/arme -> `armor_proficiencies`/`weapon_proficiencies`, outil -> `tool_proficiencies` ; verifie sur les 12 classes de base, 2014 et 2024. */
function classifyProficiencyIndex(index: string): "armor" | "tool" | "weapon" {
  if (/armor$/.test(index) || index === "shields") return "armor";
  if (/-kit$/.test(index) || /-tools$/.test(index) || /^tool-/.test(index)) return "tool";
  return "weapon";
}

/** `class_basics` n'echoue jamais : `mapClassCore` retombe sur un de de vie par defaut, les listes de maitrises restent vides plutot que d'empecher l'import. */
function classBasicsBlock(entry: SrdRecord): EntryBlock {
  const core = mapClassCore(entry);

  const armorProf: string[] = [];
  const weaponProf: string[] = [];
  const toolProf: string[] = [];
  const profRaw = entry.proficiencies;
  if (Array.isArray(profRaw)) {
    for (const p of profRaw as SrdRecord[]) {
      const index = p.index;
      if (typeof index !== "string" || index.startsWith("saving-throw-") || index.startsWith("skill-")) continue;
      const name = typeof p.name === "string" ? p.name : index;
      const kind = classifyProficiencyIndex(index);
      if (kind === "armor") armorProf.push(name);
      else if (kind === "tool") toolProf.push(name);
      else weaponProf.push(name);
    }
  }

  const data = {
    hit_die: core.hitDie,
    saving_throw_proficiencies: core.savingThrowProficiencies,
    armor_proficiencies: armorProf.length > 0 ? armorProf : undefined,
    weapon_proficiencies: weaponProf.length > 0 ? weaponProf : undefined,
    tool_proficiencies: toolProf.length > 0 ? toolProf : undefined,
    // V3.1-115 (ADR 0046) : prerequis de multiclassage structures et caracteristiques suggerees, lus du SRD.
    multiclass_prerequisites: mapMulticlassPrerequisites(entry),
    suggested_abilities: mapSuggestedAbilities(entry),
  };
  validateBlockData("class_basics", data);
  return { block_type: "class_basics", display: { label: "Bases de classe", layout: "key_values" }, data, display_order: 150 };
}

/** `null` pour une classe qui n'incante pas (Barbare, Guerrier de base SRD) — jamais requis, voir REQUIRED_BLOCKS. */
function spellcastingProgressionBlock(entry: SrdRecord): EntryBlock | null {
  const spellcasting = entry.spellcasting as SrdRecord | undefined;
  const ability = (spellcasting?.spellcasting_ability as SrdRecord | undefined)?.index;
  if (typeof ability !== "string") return null;

  const infoRaw = Array.isArray(spellcasting?.info) ? (spellcasting!.info as SrdRecord[]) : [];
  const info = infoRaw
    .map((i) => ({ name: String(i.name ?? ""), description: extractProse(i) ?? "" }))
    .filter((i) => i.name && i.description);
  if (info.length === 0) return null;

  const data = {
    ability,
    starts_at_level: typeof spellcasting?.level === "number" ? spellcasting.level : 1,
    info,
  };
  validateBlockData("spellcasting_progression", data);
  return { block_type: "spellcasting_progression", display: { label: "Incantation", layout: "key_values" }, data, display_order: 250 };
}

/**
 * A quel niveau une classe choisit sa sous-classe, et sous quel nom. Aucun
 * champ direct ne le donne dans le SRD ; deux heuristiques generiques,
 * verifiees contre les 12 classes de base des deux editions avant d'ecrire
 * ce code (voir le detail dans docs/BACKLOG_V1.md, V1-D2) :
 *  - 2014 porte `subclass_flavor` sur la sous-classe elle-meme (ex. "Arcane
 *    Tradition") ; le niveau est celui de la premiere aptitude de classe
 *    dont le nom correspond exactement (insensible a la casse).
 *  - 2024 n'a plus `subclass_flavor` ; la sous-classe se choisit toujours a
 *    l'aptitude dont le nom ou la cle contient "subclass" (ex. "Wizard
 *    Subclass"), et le libelle affiche reprend le nom de cette aptitude.
 */
function subclassSlotBlock(classIndex: string, subclasses: SrdRecord[], levels: SrdRecord[]): EntryBlock {
  const ownSubclasses = subclasses.filter((s) => (s.class as SrdRecord | undefined)?.index === classIndex);
  if (ownSubclasses.length === 0) {
    throw new Error(`subclass_slot : aucune sous-classe trouvee pour "${classIndex}"`);
  }
  const flavor = ownSubclasses.map((s) => s.subclass_flavor).find((f): f is string => typeof f === "string");

  const ownLevels = levels
    .filter((l) => (l.class as SrdRecord | undefined)?.index === classIndex)
    .sort((a, b) => Number(a.level) - Number(b.level));

  let chosenAtLevel: number | undefined;
  let matchedFeatureName: string | undefined;
  for (const lvl of ownLevels) {
    const features = Array.isArray(lvl.features) ? (lvl.features as SrdRecord[]) : [];
    const match = features.find((f) => {
      const name = String(f.name ?? "");
      if (flavor) return name.toLowerCase() === flavor.toLowerCase();
      return /subclass/i.test(name) || /subclass/i.test(String(f.index ?? ""));
    });
    if (match) {
      chosenAtLevel = Number(lvl.level);
      matchedFeatureName = String(match.name ?? "");
      break;
    }
  }
  if (chosenAtLevel === undefined) {
    throw new Error(`subclass_slot : niveau de choix introuvable pour "${classIndex}" (aptitude "${flavor ?? "?"}" jamais rencontree)`);
  }

  const options = ownSubclasses
    .map((s) => (typeof s.index === "string" ? { kind: "entry" as const, key: s.index } : null))
    .filter((r): r is { kind: "entry"; key: string } => r !== null);

  const data = { label: flavor ?? matchedFeatureName ?? "Sous-classe", chosen_at_level: chosenAtLevel, options };
  validateBlockData("subclass_slot", data);
  return { block_type: "subclass_slot", display: { label: "Sous-classe", layout: "key_values" }, data, display_order: 250 };
}

/**
 * V4-57 (ADR 0155) — les aptitudes d'une sous-classe, en renvois vers leurs
 * fiches : les niveaux du SRD rattachés à la sous-classe (`Levels`,
 * `subclass.index`) disent quelles aptitudes elle accorde, et à quel niveau
 * de classe. Le texte vit sur la fiche de l'aptitude (catégorie Features).
 * `null` si aucun niveau ne la cite (fiche source inattendue, signalée par
 * le bloc requis manquant, jamais silencieusement vide).
 */
function subclassFeaturesBlock(entry: SrdRecord, levels: SrdRecord[] | undefined, remapFeatureKey: Map<string, string>): EntryBlock | null {
  const index = String(entry.index);
  const features = (levels ?? [])
    .filter((l) => (l.subclass as SrdRecord | undefined)?.index === index)
    .sort((a, b) => Number(a.level) - Number(b.level))
    .flatMap((l) =>
      (Array.isArray(l.features) ? (l.features as SrdRecord[]) : []).map((f) => ({
        feature: remapFeatureKey.get(String(f.index)) ?? String(f.index),
        level: Number(l.level),
      }))
    )
    .filter((f) => f.feature && Number.isInteger(f.level) && f.level > 0);
  if (features.length === 0) return null;

  const data = { features };
  validateBlockData("subclass_features", data);
  return { block_type: "subclass_features", display: { label: "Aptitudes", layout: "progression_table" }, data, display_order: 150 };
}

/**
 * Traits d'une espece ou d'une sous-espece (V1-D7, retour utilisateur sur
 * la nidification sous-espece/espece dans la sidebar). `entry.traits`
 * porte deja des references (`{index, name}`) vers des fiches `feature`
 * existantes (categorie SRD "Traits") — jamais de nom+texte duplique ici.
 * `speciesAndSubspeciesKeys` predit le suffixe "-feature" qu'une aptitude
 * en collision avec sa propre entree espece/sous-espece recevra plus loin
 * dans l'import (ex. "giant-ancestry-clouds-jaunt", Goliath) — deterministe,
 * jamais devine (voir le calcul de l'ensemble, plus haut dans ce fichier).
 * `creature_type`/`size`/`speed` absents pour une sous-espece (elle n'en a
 * pas en propre) : `null` renvoye seulement si meme `traits` est vide,
 * jamais a cause des trois autres champs.
 */
function speciesTraitsBlock(entry: SrdRecord, speciesAndSubspeciesKeys: Set<string>): EntryBlock | null {
  const rawTraits = Array.isArray(entry.traits) ? (entry.traits as SrdRecord[]) : [];
  const traits = rawTraits
    .map((t) => {
      const index = t.index;
      if (typeof index !== "string") return null;
      const key = speciesAndSubspeciesKeys.has(index) ? `${index}-feature` : index;
      return { kind: "rule" as const, key };
    })
    .filter((r): r is { kind: "rule"; key: string } => r !== null);
  if (traits.length === 0) return null;

  // `sizes` (V1-D7, retour utilisateur) : repli minimal depuis le JSON
  // anglais source, verifie incomplet pour au moins une espece (Humain n'y
  // porte que "Medium", sans son second choix "Small" pourtant present dans
  // le texte officiel francais) — la vraie donnee (fourchette de taille par
  // categorie) vient exclusivement de la surcharge de traduction francaise,
  // jamais de ce repli. Un seul element ici, sans fourchette.
  // V4-58 : une espece a taille au choix (Tieffelin) porte `size_options` a la place de `size`.
  const sizeOptions = ((entry.size_options as { from?: { options?: { size?: unknown }[] } } | undefined)?.from?.options ?? [])
    .map((o) => o.size)
    .filter((x): x is string => typeof x === "string");
  const sizes =
    typeof entry.size === "string" ? [{ label: entry.size }] : sizeOptions.length > 0 ? sizeOptions.map((label) => ({ label })) : undefined;

  // V4-58 : une fiche de lignage nomme son espèce ; le moteur ajoute ses traits à ceux de l'espèce.
  const parent = ((entry.species ?? entry.race) as { index?: unknown } | undefined)?.index;
  const data = {
    ...(typeof parent === "string" ? { lineage_of: { kind: "rule" as const, key: parent } } : {}),
    creature_type: typeof entry.type === "string" ? entry.type.toLowerCase() : undefined,
    sizes,
    speed: typeof entry.speed === "number" ? quantity(entry.speed, "ft") : undefined,
    traits,
  };
  validateBlockData("species_traits", data);
  return { block_type: "species_traits", display: { label: "Traits", layout: "key_values" }, data, display_order: 150 };
}

/**
 * Categorie d'equipement (SRD `equipment_categories`, ex. "Gaming Sets") ->
 * libelle FR — pas de table plus large (`Equipment-Categories` n'est pas une
 * categorie importee a part, meme motif que `WEAPON_PROPERTY_LABELS_FR`).
 * Completee (V2-G1, retour utilisateur : "au choix" devient une vraie liste
 * choisissable) apres avoir scanne TOUTES les categories reellement
 * rencontrees dans un `equipment_options`/`starting_equipment_options` des
 * deux editions — plus seulement Soldat/Acolyte.
 */
const EQUIPMENT_CATEGORY_LABELS_FR: Record<string, string> = {
  "Gaming Sets": "boîte de jeux",
  "Holy Symbols": "symbole sacré",
  "Musical Instruments": "instrument de musique",
  "Martial Melee Weapons": "arme de guerre de mêlée",
  "Simple Weapons": "arme courante",
  "Simple Melee Weapons": "arme courante de mêlée",
  "Druidic Foci": "focaliseur druidique",
  "Martial Weapons": "arme de guerre",
  "Arcane Foci": "focaliseur arcanique",
  "Artisan's Tools": "outils d'artisan",
};

/**
 * `equipment_options[].from.options` (SRD 2024, V1-D7) -> options
 * structurees du bloc `background`. Chaque option est soit `option_type:
 * "multiple"` (une liste d'objets/monnaie), soit directement `"money"`
 * (option B pure, dans les 4 historiques actuels). Chaque objet devient une
 * reference `{kind:"rule", key: index}` : verifie sur les 4 historiques,
 * ces index (dague, outils de voleur, bourse...) correspondent tous a une
 * vraie fiche Objet/Arme deja importee, sans prefixe de desambiguisation
 * (contrairement aux proprietes d'arme). Deux cas sans reference precise,
 * memes libelles (EQUIPMENT_CATEGORY_LABELS_FR) : `option_type: "choice"`
 * (Soldat, "choisissez un type de boite de jeux") ET un `counted_reference`
 * dont `of.url` pointe vers `/equipment-categories/` plutot que
 * `/equipment/` (Acolyte, "Holy Symbols" — une categorie SRD, jamais
 * importee comme fiche a part, malgre la forme `counted_reference`
 * identique aux vrais objets ; distinguee par l'URL, pas par
 * `option_type`, decouvert en verifiant le rendu reel).
 */
/**
 * Membres reels d'une categorie (`category_options`, retour utilisateur
 * V2-G1) — cherches dans `categoryMembersByName` (construite une fois par
 * fichier SRD depuis `Equipment-Categories[].equipment`, deja des index de
 * vraies fiches Objet/Arme importees). `undefined` si la categorie n'a pas
 * ete trouvee : le libelle "(au choix)" reste alors seul, comme avant,
 * jamais une erreur qui ferait echouer l'import.
 */
function categoryOptionsFor(name: string, categoryMembersByName: Map<string, string[]>): BackgroundEquipmentItem["category_options"] {
  const members = categoryMembersByName.get(name);
  if (!members || members.length === 0) return undefined;
  return members.map((key) => ({ kind: "rule" as const, key }));
}

/**
 * Coeur partage par `parseBackgroundEquipmentOptions` (un seul choix "A ou
 * B" par historique) et `parseClassEquipmentChoices` (V2-G1, plusieurs choix
 * INDEPENDANTS par classe, ex. Magicien 2014 : "baton de combat OU dague",
 * PUIS separement "besace a composants OU focaliseur") — meme forme SRD
 * (`from.options`) dans les deux cas, jamais deux lectures distinctes du
 * meme JSON.
 */
function parseEquipmentOptionsFromArray(
  optionsRaw: SrdRecord[],
  categoryMembersByName: Map<string, string[]>
): BackgroundEquipmentOption[] {
  const letters = ["A", "B", "C", "D"];
  return optionsRaw.map((opt, i) => {
    const rawItems = opt.option_type === "multiple" ? (opt.items as SrdRecord[]) : [opt];
    const items: BackgroundEquipmentOption["items"] = [];
    let gold: BackgroundEquipmentOption["gold"];

    for (const raw of rawItems) {
      if (raw.option_type === "money") {
        gold = { value: Number(raw.count), unit: String(raw.unit) };
      } else if (raw.option_type === "counted_reference") {
        const of = raw.of as SrdRecord;
        const url = typeof of?.url === "string" ? of.url : "";
        if (typeof of?.index === "string" && url.includes("/equipment-categories/")) {
          const name = typeof of.name === "string" ? of.name : of.index;
          items.push({
            label: `${EQUIPMENT_CATEGORY_LABELS_FR[name] ?? name} (au choix)`,
            quantity: Number(raw.count ?? 1),
            category_options: categoryOptionsFor(name, categoryMembersByName),
          });
        } else if (typeof of?.index === "string") {
          items.push({ ref: { kind: "rule", key: of.index }, label: String(of.name ?? of.index), quantity: Number(raw.count ?? 1) });
        }
      } else if (raw.option_type === "choice") {
        const categoryName = ((raw.choice as SrdRecord | undefined)?.from as SrdRecord | undefined)?.equipment_category as
          | SrdRecord
          | undefined;
        const name = typeof categoryName?.name === "string" ? categoryName.name : undefined;
        const label = name ? `${EQUIPMENT_CATEGORY_LABELS_FR[name] ?? name} (au choix)` : "Choix libre";
        items.push({ label, quantity: 1, category_options: name ? categoryOptionsFor(name, categoryMembersByName) : undefined });
      }
    }

    return { label: letters[i] ?? String(i + 1), items, gold };
  });
}

function parseBackgroundEquipmentOptions(entry: SrdRecord, categoryMembersByName: Map<string, string[]>): BackgroundEquipmentOption[] {
  const optionsRaw = ((entry.equipment_options as SrdRecord[] | undefined)?.[0]?.from as SrdRecord | undefined)
    ?.options as SrdRecord[] | undefined;
  if (!Array.isArray(optionsRaw)) return [];
  return parseEquipmentOptionsFromArray(optionsRaw, categoryMembersByName);
}

/**
 * Equipement de depart d'une classe (V2-G1, retour utilisateur point 9) —
 * `starting_equipment` (objets TOUJOURS accordes, jamais un choix) et
 * `starting_equipment_options` (N choix INDEPENDANTS, chacun sous la meme
 * forme `from.options` qu'un historique) verifies identiques en structure
 * entre 2014 et 2024 sur les classes du SRD deja importees.
 */
function parseClassFixedEquipment(entry: SrdRecord): BackgroundEquipmentOption["items"] {
  const raw = entry.starting_equipment;
  if (!Array.isArray(raw)) return [];
  const items: BackgroundEquipmentOption["items"] = [];
  for (const row of raw as SrdRecord[]) {
    const equipment = row.equipment as SrdRecord | undefined;
    if (typeof equipment?.index !== "string") continue;
    items.push({
      ref: { kind: "rule", key: equipment.index },
      label: String(equipment.name ?? equipment.index),
      quantity: Number(row.quantity ?? 1),
    });
  }
  return items;
}

function parseClassEquipmentChoices(
  entry: SrdRecord,
  categoryMembersByName: Map<string, string[]>
): { options: BackgroundEquipmentOption[] }[] {
  const raw = entry.starting_equipment_options;
  if (!Array.isArray(raw)) return [];
  const choices: { options: BackgroundEquipmentOption[] }[] = [];
  for (const choice of raw as SrdRecord[]) {
    const optionsRaw = (choice.from as SrdRecord | undefined)?.options as SrdRecord[] | undefined;
    if (!Array.isArray(optionsRaw)) continue;
    const options = parseEquipmentOptionsFromArray(optionsRaw, categoryMembersByName);
    if (options.length > 0) choices.push({ options });
  }
  return choices;
}

/**
 * Bloc `class_equipment` (V2-G1) — `null` seulement si la classe n'a NI
 * objet fixe NI choix (jamais rencontre sur les classes reellement
 * importees, mais une classe maison pourrait ne pas encore avoir cette
 * donnee) : un bloc vide n'aurait rien a montrer, ne pas le poser plutot
 * que poser un bloc sans contenu.
 */
function classEquipmentBlock(entry: SrdRecord, categoryMembersByName: Map<string, string[]>): EntryBlock | null {
  const fixed = parseClassFixedEquipment(entry);
  const choices = parseClassEquipmentChoices(entry, categoryMembersByName);
  if (fixed.length === 0 && choices.length === 0) return null;

  const data = { fixed, choices };
  validateBlockData("class_equipment", data);
  return { block_type: "class_equipment", display: { label: "Équipement de départ", layout: "key_values" }, data, display_order: 160 };
}

/**
 * `null` quand la forme source n'est pas celle du SRD 2024 (`ability_scores`
 * + `feat` structures) — le SRD 2014 des historiques (une seule entree,
 * "acolyte", toujours ecrasee par la version 2024 de meme index avant que
 * cette fonction ne s'execute) n'a jamais cette forme. Les 4 historiques
 * reellement en base passent tous par la branche remplie ; `null` reste la
 * pour une entree maison qui n'aurait pas encore cette structure, jamais
 * une exception qui ferait echouer tout l'import.
 *
 * `skill_proficiencies` normalise vers les cles `Skill` (src/core/rules/sheet.ts,
 * "skill-sleight-of-hand" -> "sleight_of_hand") plutot que le nom anglais
 * brut : blockContentRenderer.tsx peut alors reutiliser SKILL_LABELS_FR
 * (deja complet, 18 competences) sans nouvelle table de correspondance.
 * `tool_proficiency` garde au contraire le nom anglais affichable (comme
 * `class_basics.tool_proficiencies`) : reutilise CLASS_PROFICIENCY_LABELS_FR,
 * complete au besoin plutot que duplique. Le choix d'outil libre (ex.
 * Soldat, "choisissez un type de boite de jeux") vient de
 * `proficiency_choices[0].desc` quand aucune maitrise fixe n'existe.
 */
function backgroundBlock(entry: SrdRecord, categoryMembersByName: Map<string, string[]>): EntryBlock | null {
  const abilityScoresRaw = entry.ability_scores;
  const featRaw = entry.feat as SrdRecord | undefined;
  if (!Array.isArray(abilityScoresRaw) || typeof featRaw?.index !== "string") return null;

  const abilityScores = (abilityScoresRaw as SrdRecord[])
    .map((a) => (typeof a.index === "string" ? a.index : null))
    .filter((a): a is string => a !== null);
  if (abilityScores.length !== 3) return null;

  const profRaw = Array.isArray(entry.proficiencies) ? (entry.proficiencies as SrdRecord[]) : [];
  const skillProficiencies = profRaw
    .filter((p) => typeof p.index === "string" && p.index.startsWith("skill-"))
    .map((p) => (p.index as string).replace(/^skill-/, "").replace(/-/g, "_"));
  const fixedTool = profRaw.find((p) => typeof p.index === "string" && p.index.startsWith("tool-"));
  const choiceRaw = Array.isArray(entry.proficiency_choices)
    ? (entry.proficiency_choices[0] as SrdRecord | undefined)
    : undefined;
  const fixedToolName = typeof fixedTool?.name === "string" ? fixedTool.name.replace(/^Tool: /, "") : undefined;
  const toolProficiency = fixedToolName ?? (typeof choiceRaw?.desc === "string" ? choiceRaw.desc : undefined);

  const data = {
    ability_scores: abilityScores,
    feat: { kind: "rule" as const, key: featRaw.index },
    skill_proficiencies: skillProficiencies,
    tool_proficiency: toolProficiency,
    equipment_options: parseBackgroundEquipmentOptions(entry, categoryMembersByName),
  };
  validateBlockData("background", data);
  return { block_type: "background", display: { label: "Historique", layout: "key_values" }, data, display_order: 150 };
}

// --------------------------------------------------------------------
// entry_type par categorie SRD, et split de Equipment par equipment_category
// --------------------------------------------------------------------

const CATEGORY_ENTRY_TYPE: Record<string, EntryType> = {
  Spells: "spell",
  "Magic-Items": "magic_item",
  Poisons: "item",
  Classes: "class",
  Subclasses: "subclass",
  Features: "feature",
  Feats: "feature",
  Traits: "feature",
  "Weapon-Properties": "feature",
  "Weapon-Mastery-Properties": "feature",
  Skills: "rule",
  Monsters: "monster",
  Conditions: "condition",
  Rules: "rule",
  "Rule-Sections": "rule",
  Backgrounds: "background",
  Races: "species",
  Subraces: "species",
  Species: "species",
  Subspecies: "species",
};

/**
 * 2014 porte une seule categorie (equipment_category, objet singulier),
 * 2024 en porte plusieurs (equipment_categories, tableau) — les deux formes
 * sont couvertes ici plutot que dupliquees par version de SRD.
 *
 * `mount` (V1-D7, retour utilisateur) se detecte via `vehicle_category`,
 * seul champ fiable : les huit montures achetables (cheval, mule, chameau...)
 * portent `vehicle_category: "Mounts and Other Animals"` alors que leur
 * `equipment_category` reste le generique "Mounts and Vehicles" partage avec
 * le harnachement et les vehicules a rames — verifie sur les deux editions.
 */
function equipmentEntryType(entry: SrdRecord): EntryType {
  const single = entry.equipment_category as SrdRecord | undefined;
  const multiple = entry.equipment_categories as SrdRecord[] | undefined;
  const names = [
    ...(single ? [single.name] : []),
    ...(multiple ? multiple.map((c) => c.name) : []),
  ].filter((n): n is string => typeof n === "string");

  if (entry.vehicle_category === "Mounts and Other Animals") return "mount";
  if (names.some((n) => /armor|shield/i.test(n))) return "armor";
  if (names.some((n) => /weapon/i.test(n))) return "weapon";
  return "item";
}

/**
 * Deux entrees "Equipment" sont en realite des lignes de cout de la regle
 * "Pieces de monnaie" (ecuries, fourrage), pas des objets — V1-D7, retour
 * utilisateur explicite ("ecurie par jour... plutot une regle generale de
 * cout non ?"). Exclues ici plutot que reclassees : leur contenu rejoint
 * `standard-exchange-rates` a la main (aucune fiche Objet equivalente).
 */
const EXCLUDED_SERVICE_COST_INDICES = new Set(["stabling-1-day", "animal-feed-1-day"]);

// --------------------------------------------------------------------
// Transformation d'une entree brute -> entree typee (blocs)
// --------------------------------------------------------------------

function transformEntry(
  category: string,
  entry: SrdRecord,
  sourceAttribution: string,
  levelsByCategory: SrdRecord[] | undefined,
  remapFeatureKey: Map<string, string>,
  subclassesByCategory: SrdRecord[] | undefined,
  speciesAndSubspeciesKeys: Set<string>,
  categoryMembersByName: Map<string, string[]>
): TransformedEntry {
  const entryType: EntryType = category === "Equipment" ? equipmentEntryType(entry) : CATEGORY_ENTRY_TYPE[category];

  const blocks: EntryBlock[] = [];

  const prose = extractProse(entry);
  // Condition retombe toujours sur le repli generique (V1-D7, sur retour
  // utilisateur) : sa prose SRD entiere (intro + effets en gras) devient
  // `condition_effects` plus bas, la description generique sert seulement
  // de support au lore invente ecrit a la main (meme motif qu'Historique
  // — background) — jamais le texte source brut ici, redondant avec le
  // bloc effets.
  if (prose && entryType !== "condition") {
    blocks.push(descriptionBlock(prose));
  } else if (entryType === "monster") {
    const size = entry.size;
    const type = entry.type;
    const alignment = entry.alignment;
    const ac = entry.armor_class;
    const hp = entry.hit_points;
    const hitDice = entry.hit_dice;
    const cr = entry.challenge_rating;
    blocks.push(
      descriptionBlock(
        `${String(entry.name)} — ${String(size)} ${String(type)}, ${String(alignment)}. ` +
          `CA ${valeurDeClasseDArmure(ac)}, PV ${String(hp)} (${String(hitDice)}). FP ${String(cr)}.`
      )
    );
  } else {
    blocks.push(descriptionBlock(`${String(entry.name)} — voir le tableau de donnees pour le detail.`));
  }

  if (entryType === "spell") {
    blocks.push(...spellBlocks(entry));
  }

  if (entryType === "class" && levelsByCategory) {
    blocks.push(classProgressionBlock(String(entry.index), levelsByCategory, remapFeatureKey, sourceAttribution));
    blocks.push(classBasicsBlock(entry));
    const spellcasting = spellcastingProgressionBlock(entry);
    if (spellcasting) blocks.push(spellcasting);
    if (subclassesByCategory) {
      blocks.push(subclassSlotBlock(String(entry.index), subclassesByCategory, levelsByCategory));
    }
    const classEquipment = classEquipmentBlock(entry, categoryMembersByName);
    if (classEquipment) blocks.push(classEquipment);
  }

  if (entryType === "weapon") {
    const weapon = weaponBlock(entry);
    if (weapon) blocks.push(weapon);
  }

  if (entryType === "armor") {
    const armor = armorBlock(entry);
    if (armor) blocks.push(armor);
  }

  if (entryType === "item" || entryType === "magic_item" || entryType === "mount") {
    const itemProperties = itemPropertiesBlock(entry, sourceAttribution);
    if (itemProperties) blocks.push(itemProperties);
  }
  // V4-59 (ADR 0157) : ce que fait l'objet magique, en briques (`data/srd/objets-2024.json`).
  // V4-132 : aussi les objets ordinaires jetés ou posés (Acide, Chausse-trappes…), écrits dans le même fichier.
  if ((entryType === "magic_item" || entryType === "item") && sourceAttribution === "SRD 5.2.1") blocks.push(...objetBlocks(String(entry.index)));
  // V4-132 : les mêmes objets du SRD 5.1, avec leurs règles de 2014.
  if (entryType === "item" && sourceAttribution === "SRD 5.1") blocks.push(...objetBlocks(String(entry.index), "2014"));

  if (entryType === "monster") {
    const statBlock = statBlockBlock(entry);
    if (statBlock) blocks.push(statBlock);
    const actions = actionsBlock(entry);
    if (actions) blocks.push(actions);
    const legendaryActions = legendaryActionsBlock(entry);
    if (legendaryActions) blocks.push(legendaryActions);
    const traits = traitsBlock(entry);
    if (traits) blocks.push(traits);
  }

  if (category === "Feats") {
    blocks.push(featBlock(entry));
    const prerequisites = invocationPrerequisitesBlock(entry) ?? prerequisitesBlock(entry);
    if (prerequisites) blocks.push(prerequisites);
  }

  if (entryType === "background") {
    const background = backgroundBlock(entry, categoryMembersByName);
    if (background) blocks.push(background);
  }

  if (entryType === "condition") {
    const effects = conditionEffectsBlock(entry);
    if (effects) blocks.push(effects);
  }

  // Independant du type : un declencheur peut vivre sur un poison, une
  // aptitude ou une condition. La table de `data/srd/triggers-2024.json`
  // decide, pas une liste de types ici.
  const triggers = triggersBlock(String(entry.index));
  if (triggers) blocks.push(triggers);
  const modifiers = modifiersBlock(String(entry.index));
  if (modifiers) blocks.push(modifiers);

  if (entryType === "subclass") {
    const features = subclassFeaturesBlock(entry, levelsByCategory, remapFeatureKey);
    if (features) blocks.push(features);
  }

  if (entryType === "species") {
    const speciesTraits = speciesTraitsBlock(entry, speciesAndSubspeciesKeys);
    if (speciesTraits) blocks.push(speciesTraits);
  }

  blocks.push(customTableBlock(entry));

  const digestSource = prose ?? fallbackDigestFacts(entryType, entry) ?? String(entry.name);
  const ai_digest = truncateForDigest(`${String(entry.name)} (${entryType}) — ${digestSource}`);

  // Prefixe dedie pour les proprietes d'arme (V1-C12) : leurs index bruts
  // ("light", "monk", "ammunition"...) sont des mots ordinaires qui
  // percutent presque a coup sur un sort, une classe ou un objet du meme
  // nom — le desambiguateur generique plus bas (`${cle}-${entry_type}`)
  // suffit a eviter un doublon en base, mais reste dangereux a deviner cote
  // client : `weaponData.properties` porte toujours l'index brut ("light"),
  // et sans prefixe distinct la fiche resolue a cette cle serait celle du
  // sort "Light", pas de la propriete — un lien vers le mauvais contenu,
  // pas juste une fiche manquante. Le prefixe rend la cle intrinsequement
  // sans collision possible, pas seulement corrigee apres coup. Meme motif
  // pour les bottes d'arme (V1-D7) : "slow" percuterait le sort Lenteur.
  const entryKey =
    category === "Weapon-Properties"
      ? `weapon-property-${String(entry.index)}`
      : category === "Weapon-Mastery-Properties"
        ? `weapon-mastery-${String(entry.index)}`
        : // V3.1-173 : même motif — « perception » ou « religion » percuteraient d'autres fiches.
          category === "Skills"
          ? `skill-${String(entry.index)}`
          : String(entry.index);

  return {
    entry_key: entryKey,
    entry_type: entryType,
    ai_digest,
    source_attribution: sourceAttribution,
    source_raw: entry,
    blocks,
    refs: extractDerivedRefs(blocks),
  };
}

// --------------------------------------------------------------------
// Import d'une version du SRD
// --------------------------------------------------------------------

/** V4-135 — lit `data/srd/monstres-actions-fr-2024.json` et l'ajoute à la traduction française de chaque fiche importée (`ajouterActionsTraduites`, idempotent). */
async function verserActionsTraduites(rulesetId: string, cles: ReadonlySet<string>): Promise<void> {
  const fichier = JSON.parse(readFileSync(resolve(process.cwd(), "data/srd/monstres-actions-fr-2024.json"), "utf-8")) as Record<
    string,
    { name?: string; traits?: EntreeTraduite[]; actions?: EntreeTraduite[]; bonus_actions?: EntreeTraduite[]; reactions?: EntreeTraduite[]; legendary_actions?: EntreeTraduite[] }
  >;
  const voulues = Object.keys(fichier).filter((k) => cles.has(k));
  if (voulues.length === 0) return;
  const { data: lignes, error } = await supabase.from("ruleset_entries").select("id, entry_key").eq("ruleset_id", rulesetId).in("entry_key", voulues);
  if (error) throw new Error(`actions traduites : ${error.message}`);
  const ids = (lignes ?? []).map((l) => l.id as string);
  const { data: traductions, error: trError } = await supabase.from("ruleset_entry_translations").select("entry_id, blocks").eq("locale", "fr").in("entry_id", ids);
  if (trError) throw new Error(`actions traduites : ${trError.message}`);
  const parEntree = new Map((traductions ?? []).map((t) => [t.entry_id as string, (t.blocks ?? {}) as Record<string, unknown>]));
  const sansTraduction: string[] = [];
  let creees = 0;
  for (const l of lignes ?? []) {
    const blocks = parEntree.get(l.id as string);
    const ajout = fichier[l.entry_key as string]!;
    if (!blocks) {
      // V4-139 : une créature ajoutée au bestiaire n'a pas encore de traduction ; le fichier apporte son nom.
      if (ajout.name) {
        const { error: insError } = await supabase
          .from("ruleset_entry_translations")
          .upsert({ entry_id: l.id, locale: "fr", name: ajout.name, blocks: ajouterActionsTraduites({}, ajout), source: "official_srd" }, { onConflict: "entry_id,locale" });
        if (insError) throw new Error(`actions traduites (${l.entry_key}) : ${insError.message}`);
        creees++;
      } else sansTraduction.push(l.entry_key as string);
      continue;
    }
    const { error: upError } = await supabase
      .from("ruleset_entry_translations")
      .update({ blocks: ajouterActionsTraduites(blocks, ajout) })
      .eq("entry_id", l.id)
      .eq("locale", "fr");
    if (upError) throw new Error(`actions traduites (${l.entry_key}) : ${upError.message}`);
  }
  console.log(`  actions bonus, réactions et légendaires traduites : ${(lignes ?? []).length - sansTraduction.length - creees} fiches`);
  if (creees > 0) console.log(`  créatures ajoutées, traduction créée : ${creees}`);
  if (sansTraduction.length > 0) console.log(`  sans traduction française, laissées en anglais : ${sansTraduction.join(", ")}`);
}

function readSrdFile(file: string): Record<string, SrdRecord[]> {
  const filePath = resolve(process.cwd(), file);
  return JSON.parse(readFileSync(filePath, "utf-8")) as Record<string, SrdRecord[]>;
}

interface ImportResult {
  counts: Record<EntryType, number>;
  blocksTotal: number;
  refsTotal: number;
  failures: ConversionFailure[];
}

async function importSrdVersion(config: SrdVersionConfig): Promise<ImportResult> {
  const ownData = readSrdFile(config.file);
  const raw = config.mergeWithBaseFile
    ? buildMergedDataset(readSrdFile(config.mergeWithBaseFile), ownData)
    : ownData;

  const { data: rulesetId, error: rulesetError } = await supabase.rpc("import_upsert_ruleset", {
    p_base_system: config.baseSystem,
    p_name: config.rulesetName,
  });
  if (rulesetError) throw new Error(`import_upsert_ruleset (${config.file}) : ${rulesetError.message}`);

  const levels = raw["Levels"];
  // `subclass_slot` (label + niveau de choix) doit lire les sous-classes de
  // l'edition courante, jamais le jeu fusionne : `buildMergedDataset` garde
  // par construction les entrees 2014 dont l'`index` a change en 2024 (ex.
  // barbare : "berserker" -> "path-of-the-berserker", 2014 reste present a
  // cote), et `raw["Subclasses"]` melangerait alors une sous-classe perimee
  // avec son remplacement 2024 sous le meme `class.index`. `ownData` (avant
  // fusion) ne porte que les 12 sous-classes reellement 2024 — verifie
  // couvrir les 12 classes de base avant d'ecrire ce repli.
  const subclassesForSlots = config.mergeWithBaseFile ? ownData["Subclasses"] : raw["Subclasses"];

  // Cles des especes/sous-especes (V1-D7) : necessaire pour predire quelles
  // entrees "Traits" seront desambiguisees plus bas dans cette meme passe —
  // une sous-espece et son aptitude descriptive partagent parfois le meme
  // index brut (ex. "giant-ancestry-clouds-jaunt", Goliath). Species/
  // Subspecies sont traitees avant Traits dans l'ordre du fichier source
  // (voir la boucle de desambiguation plus bas), donc l'aptitude perd
  // toujours la cle nue et recoit le suffixe "-feature" — deterministe,
  // jamais devine dans speciesTraitsBlock.
  const speciesAndSubspeciesKeys = new Set([
    ...(Array.isArray(raw["Species"]) ? raw["Species"].map((e) => String(e.index)) : []),
    ...(Array.isArray(raw["Subspecies"]) ? raw["Subspecies"].map((e) => String(e.index)) : []),
  ]);

  // Membres reels de chaque categorie d'equipement "au choix" (V2-G1, retour
  // utilisateur) — `Equipment-Categories[].equipment` (deja des index de
  // vraies fiches Objet/Arme importees ailleurs dans ce meme fichier SRD,
  // verifie sur Holy Symbols/Gaming Sets). Categorie skippee comme entry_type
  // a part (`SKIPPED_CATEGORIES`) mais `raw` la garde disponible ici.
  const equipmentCategories = raw["Equipment-Categories"];
  const categoryMembersByName = new Map<string, string[]>(
    Array.isArray(equipmentCategories)
      ? equipmentCategories
          .filter((c) => typeof c.name === "string" && Array.isArray(c.equipment))
          .map((c) => [
            c.name as string,
            (c.equipment as SrdRecord[]).map((m) => String(m.index)).filter((k) => k.length > 0),
          ])
      : []
  );

  const counts: Partial<Record<EntryType, number>> = {};
  const failures: ConversionFailure[] = [];
  let blocksTotal = 0;
  let refsTotal = 0;

  // Regroupe en amont les aptitudes generiques identiques (V1-A2) : le
  // remap doit exister avant de traiter la categorie Classes, quel que soit
  // l'ordre d'iteration des categories dans le fichier source.
  const featureItems = raw["Features"];
  const featureDedup = Array.isArray(featureItems) ? dedupeFeatures(featureItems) : undefined;
  if (featureDedup) {
    const dedupedCount = featureItems!.length - featureDedup.canonicalEntries.length;
    if (dedupedCount > 0) {
      console.log(
        `  aptitudes generiques : ${featureItems!.length} entrees -> ${featureDedup.canonicalEntries.length} fiches (${dedupedCount} doublons fusionnes)`
      );
    }
  }
  const remapFeatureKey = featureDedup?.canonicalKeyByOriginalKey ?? new Map<string, string>();

  // Deux passes : la premiere transforme tout et desambiguise les
  // collisions d'entry_key entre categories (le SRD a par exemple a la
  // fois un background et un monstre nommes "Acolyte" — meme index, types
  // differents). La cle canonique reste stable et deterministe : seule
  // l'entree en collision recoit un suffixe de type, jamais la premiere
  // rencontree dans l'ordre naturel du fichier.
  const byCategory: { category: string; entries: TransformedEntry[] }[] = [];
  const seenKeys = new Set<string>();

  for (const [category, items] of Object.entries(raw)) {
    if (SKIPPED_CATEGORIES.has(category)) continue;
    if (!Array.isArray(items)) continue;
    const isMapped = category === "Equipment" || category in CATEGORY_ENTRY_TYPE;
    if (!isMapped) continue;
    if (ONLY_CATEGORIES && !ONLY_CATEGORIES.has(category)) {
      // V4-117 : une catégorie non importée garde ses clés réservées. Sans ça, `--only=Monsters`
      // écrivait le monstre « druid » par-dessus la classe (et `--only=Spells` le sort « shield »
      // par-dessus l'armure) : la désambiguïsation ne voyait pas les catégories sautées.
      for (const item of items) if (typeof item.index === "string") seenKeys.add(item.index);
      continue;
    }

    const sourceItems =
      category === "Features" && featureDedup
        ? featureDedup.canonicalEntries
        : category === "Monsters"
          ? [...items, ...summonedCreatureRecords(config.baseSystem)]
          : category === "Feats"
            ? [...items, ...invocationRecords(config.baseSystem)]
          : items;

    const transformed: TransformedEntry[] = [];
    for (const item of sourceItems) {
      if (typeof item.index === "string" && EXCLUDED_SERVICE_COST_INDICES.has(item.index)) continue;
      try {
        const t = transformEntry(
          category,
          item,
          config.sourceAttribution,
          levels,
          remapFeatureKey,
          subclassesForSlots,
          speciesAndSubspeciesKeys,
          categoryMembersByName
        );
        // V4-133 : une aptitude fusionnée (Faveur épique, même texte dans plusieurs classes) porte sa clé canonique
        // (`epic-boon-2`) ; ses choix sont écrits sous la clé d'une de ses classes (`bard-epic-boon`).
        const choices =
          choicesBlock(category, String(item.index), config.baseSystem) ??
          (category === "Features" ? clesOriginales(remapFeatureKey, String(item.index)).map((k) => choicesBlock(category, k, config.baseSystem)).find((b) => b !== null) ?? null : null);
        if (choices) t.blocks.push(choices);
        t.blocks.push(...playableBlocks(category, String(item.index), config.baseSystem));
        const granted = grantedSpellsBlock(category, String(item.index), config.baseSystem);
        if (granted) t.blocks.push(granted);
        const auJet = rollOptionsBlock(category, String(item.index), config.baseSystem);
        if (auJet) t.blocks.push(auJet);
        mergeClassSpellcasting(category, String(item.index), config.baseSystem, t.blocks);
        mergeStandardArray(category, String(item.index), config.baseSystem, t.blocks);
        mergeSpellEffects(category, String(item.index), config.baseSystem, t.blocks);
        mergeSummonProfile(category, String(item.index), config.baseSystem, t.blocks);
        mergeSpellTargets(category, item, config.baseSystem, t.blocks);
        finalizeSpellBlocks(category, t.blocks);
        poserLaCarteDuSort(category, String(item.index), String(item.name ?? item.index), config.baseSystem, t.blocks);
        transformed.push(t);
        blocksTotal += t.blocks.length;
        refsTotal += t.refs.length;
      } catch (err) {
        failures.push({
          rulesetFile: config.file,
          category,
          entryKey: String(item.index ?? "?"),
          entryName: String(item.name ?? "?"),
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }

    for (const t of transformed) {
      if (seenKeys.has(t.entry_key)) {
        const disambiguated = `${t.entry_key}-${t.entry_type}`;
        console.warn(
          `  collision d'entry_key '${t.entry_key}' (categorie ${category}) -> renomme en '${disambiguated}'`
        );
        t.entry_key = disambiguated;
      }
      seenKeys.add(t.entry_key);
      counts[t.entry_type] = (counts[t.entry_type] ?? 0) + 1;
    }

    byCategory.push({ category, entries: transformed });
  }

  // V3.1-110 : toute restriction saisie a trouve son sort, avant d'ecrire quoi que ce soit.
  // (Pas avec `--only` : ces contrôles exigent les sorts et les classes du lot entier.)
  if (!ONLY_CATEGORIES) {
    assertSpellTargetsMerged(config.baseSystem);
    assertSpellEffectsMerged(config.baseSystem);
    assertStandardArrayMerged(config.baseSystem);
    assertRollOptionsMerged(config.baseSystem);
  }

  // V3.1-115 : la fiche des regles de personnage, absente du JSON du SRD.
  // V3.1-173 : pas avec `--only`, qui n'écrit que les catégories demandées.
  if (!ONLY_CATEGORIES) {
    const characterRules = characterRulesEntry(config.baseSystem, config.sourceAttribution);
    seenKeys.add(characterRules.entry_key);
    counts.rule = (counts.rule ?? 0) + 1;
    blocksTotal += characterRules.blocks.length;
    byCategory.push({ category: "CharacterRules", entries: [characterRules] });
  }

  // Par lots de 60 fiches : un appel pour les 334 monstres dépassait le délai d'une requête (10 décembre 2026).
  // Chaque fiche s'écrit seule dans `import_srd_entries` : découper ne change rien au résultat.
  const LOT_D_IMPORT = 60;
  for (const { category, entries } of byCategory) {
    for (let i = 0; i < entries.length; i += LOT_D_IMPORT) {
      const { error } = await supabase.rpc("import_srd_entries", {
        p_ruleset_id: rulesetId,
        p_entries: entries.slice(i, i + LOT_D_IMPORT),
      });
      if (error) {
        throw new Error(`import_srd_entries (${config.file}, ${category}, fiches ${i + 1} à ${Math.min(i + LOT_D_IMPORT, entries.length)}) : ${error.message}`);
      }
    }
  }

  // V4-136 : la traduction officielle des Manifestations occultes (aussi avec `--only=Feats`).
  const manifestations = byCategory.flatMap((c) => c.entries).filter((e) => e.entry_type === "feature" && SRD_INVOCATIONS[e.entry_key]);
  if (manifestations.length > 0) {
    const { data: ids, error: idsError } = await supabase
      .from("ruleset_entries")
      .select("id, entry_key")
      .eq("ruleset_id", rulesetId)
      .in("entry_key", manifestations.map((e) => e.entry_key));
    if (idsError) throw new Error(`manifestations occultes : ${idsError.message}`);
    for (const e of manifestations) {
      const id = ids?.find((r) => r.entry_key === e.entry_key)?.id;
      const fr = SRD_INVOCATIONS[e.entry_key].fr;
      if (!id) throw new Error(`manifestations occultes : ${e.entry_key} introuvable apres import`);
      const blocks = { description: descriptionBlock(fr.description).data };
      const { error } = await supabase
        .from("ruleset_entry_translations")
        .upsert({ entry_id: id, locale: "fr", name: fr.name, blocks, source: "official_srd" }, { onConflict: "entry_id,locale" });
      if (error) throw new Error(`manifestations occultes (${e.entry_key}) : ${error.message}`);
    }
    console.log(`  manifestations occultes traduites : ${manifestations.length}`);
  }

  // V4-117 : la traduction officielle des créatures convoquées (aussi avec `--only=Monsters`).
  const convoquees = byCategory.flatMap((c) => c.entries).filter((e) => e.entry_type === "monster" && SRD_SUMMONED_CREATURES[e.entry_key]);
  if (convoquees.length > 0) {
    const { data: ids, error: idsError } = await supabase
      .from("ruleset_entries")
      .select("id, entry_key")
      .eq("ruleset_id", rulesetId)
      .in("entry_key", convoquees.map((e) => e.entry_key));
    if (idsError) throw new Error(`creatures convoquees : ${idsError.message}`);
    for (const e of convoquees) {
      const id = ids?.find((r) => r.entry_key === e.entry_key)?.id;
      const fr = summonedCreatureTranslation(e);
      if (!id || !fr) throw new Error(`creatures convoquees : ${e.entry_key} introuvable apres import`);
      const { error } = await supabase
        .from("ruleset_entry_translations")
        .upsert({ entry_id: id, locale: "fr", name: fr.name, blocks: fr.blocks, source: "official_srd" }, { onConflict: "entry_id,locale" });
      if (error) throw new Error(`creatures convoquees (${e.entry_key}) : ${error.message}`);
    }
    console.log(`  creatures convoquees traduites : ${convoquees.length}`);
  }

  // V4-135 : les actions bonus, réactions et légendaires traduites (data/srd/monstres-actions-fr-2024.json,
  // écrit par scripts/completer-actions-monstres-2024.ts), versées dans la traduction de chaque fiche.
  if (config.file === "data/srd/srd-2024.json") {
    const monstres = byCategory.flatMap((c) => c.entries).filter((e) => e.entry_type === "monster");
    if (monstres.length > 0) await verserActionsTraduites(rulesetId, new Set(monstres.map((e) => e.entry_key)));
  }

  // V3.1-173 : avec `--only`, on s'arrête là — surtout pas de purge, qui
  // supprimerait toutes les fiches absentes de ce lot partiel.
  if (ONLY_CATEGORIES) {
    console.log(`  --only : ${[...ONLY_CATEGORIES].join(", ")} ; ni règles de personnage, ni purge.`);
    return { counts: counts as Record<EntryType, number>, blocksTotal, refsTotal, failures };
  }

  // V3.1-115 : nom francais de la fiche des regles de personnage (le SRD ne la nomme pas).
  const { data: rulesEntry, error: rulesEntryError } = await supabase
    .from("ruleset_entries")
    .select("id")
    .eq("ruleset_id", rulesetId)
    .eq("entry_key", CHARACTER_RULES_KEY)
    .single();
  if (rulesEntryError || !rulesEntry) throw new Error(rulesEntryError?.message ?? `${CHARACTER_RULES_KEY} introuvable apres import`);
  const { error: rulesNameError } = await supabase
    .from("ruleset_entry_translations")
    .upsert({ entry_id: rulesEntry.id, locale: "fr", name: "Règles de personnage", source: "official_srd" }, { onConflict: "entry_id,locale" });
  if (rulesNameError) throw new Error(rulesNameError.message);

  // Purge les entry_key qui n'existent plus dans ce jeu de donnees (ex :
  // les anciennes variantes par classe d'une aptitude generique, fusionnees
  // par dedupeFeatures) — sans ca, rejouer l'import laisserait des fiches
  // mortes en base indefiniment (blocs et traductions cascadent avec elles).
  // Les fiches officielles ecrites par un script d'auteur, hors JSON SRD
  // (CLES_ECRITES_HORS_IMPORT), ne sont jamais elaguees : le 10 octobre, un
  // reimport a ainsi efface la table de budget des rencontres, « Commerce »
  // et « Train de vie », sans que personne ne le voie.
  const { data: prunedCount, error: pruneError } = await supabase.rpc("import_prune_stale_entries", {
    p_ruleset_id: rulesetId,
    p_valid_keys: [...seenKeys, ...CLES_ECRITES_HORS_IMPORT],
  });
  if (pruneError) throw new Error(`import_prune_stale_entries (${config.file}) : ${pruneError.message}`);
  if (typeof prunedCount === "number" && prunedCount > 0) {
    console.log(`  fiches obsoletes retirees : ${prunedCount}`);
  }

  return { counts: counts as Record<EntryType, number>, blocksTotal, refsTotal, failures };
}

async function main() {
  console.log("Import SRD — aucune donnee hors data/srd/srd-2014.json / data/srd/srd-2024.json n'est consultee.\n");

  const allFailures: ConversionFailure[] = [];

  for (const config of SRD_VERSIONS) {
    console.log(`--- ${config.rulesetName} ---`);
    const { counts, blocksTotal, refsTotal, failures } = await importSrdVersion(config);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    for (const [entryType, count] of Object.entries(counts).sort()) {
      console.log(`  ${entryType.padEnd(12)} ${count}`);
    }
    console.log(`  ${"total".padEnd(12)} ${total}`);
    console.log(`  ${"blocs".padEnd(12)} ${blocksTotal}`);
    console.log(`  ${"renvois".padEnd(12)} ${refsTotal}`);
    console.log(`  ${"echecs".padEnd(12)} ${failures.length}\n`);
    allFailures.push(...failures);
  }

  if (allFailures.length > 0) {
    console.log(`--- Echecs de conversion (${allFailures.length}) ---`);
    for (const f of allFailures) {
      console.log(`  [${f.rulesetFile}] ${f.category}/${f.entryKey} ("${f.entryName}") : ${f.message}`);
    }
    process.exitCode = 1;
  } else {
    console.log("Aucun echec de conversion.");
  }
  console.log("\nA rejouer maintenant (fiches et blocs ecrits hors import) :");
  for (const script of SCRIPTS_A_REJOUER) console.log(`  npx tsx --env-file=.env.local ${script} --write`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
