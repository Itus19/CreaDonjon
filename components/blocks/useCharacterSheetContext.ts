"use client";

import { useMemo } from "react";
import { armureDeLaLigne, objetAssemble } from "@/src/core/butin/objetAssemble";
import { objetsDesPanoplies } from "@/src/core/butin/panoplies";
import type { CharacterBlockData } from "@/src/core/schemas/blocks/character";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import type { CurrencySystem } from "@/src/core/rules/currency";
import type { SpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import type { FicheAvecOptions } from "@/src/core/rules/optionsAuJet";
import { characterSheet, choixParRegle, fabriqueTenu, leMeilleurSeul, resolveDeclaredModifiers, type Ability, type ActiveEffect, type CharacterBuild, type DerivedSheet, type EquippedItem, type ResolvedFeature } from "@/src/core/rules/sheet";
import { routeSkillChoices } from "@/src/core/rules/skillChoiceRouting";
import { armorAcModifier, mapChosenSkillModifiers, type ArmorData, type ItemCost, type WeaponData } from "@/src/core/rules/srdMapping";
import { asiApplies, asiModifiers, parseAsiChoice, withImplicitAsiFeat } from "@/src/core/rules/abilityScoreImprovement";
import {
  backgroundAbilityBonusModifiers,
  isValidBackgroundAbilityBonusChoice,
  parseBackgroundAbilityBonusChoice,
} from "@/src/core/rules/backgroundAbilityBonus";
import { contenancesDuSac, poidsPorteAvecContenants, totalCarriedWeight } from "@/src/core/rules/encumbrance";
import { resolveChoices, type ChoiceSource, type FeatChoiceData, type OpenChoice } from "@/src/core/rules/choices";
import { useResolvedRuleset, type ObjetMagiqueVue, type RemainingChoiceView, type TraitGrantView } from "./useResolvedRuleset";
import { useReferenceChips, type ResolvedChipView } from "./useReferenceChips";
import { itemLabel, itemRef } from "./inventoryItem";
import { effetsDeLObjet } from "@/src/core/rules/objetEquipable";
import { rulesetSelectionFromBlocks } from "@/lib/resolvedRuleset/selection";
import type { ResolvedRuleset } from "@/src/core/rules/sheet";
import type { LangueDuJeu } from "@/src/core/rules/languesDesRegles";

export interface CharacterSheetContext {
  ruleset: ResolvedRuleset;
  /** Les regles resolues sont arrivees (V3.1-26). Tant que c'est faux, `sheet` est calcule sur des regles VIDES (CA 11, jamais la vraie) : a ne pas afficher. */
  rulesetPret: boolean;
  /** V3.2-281 : la lecture des regles a echoue ; `sheet` reste calcule sur des regles vides, a ne pas afficher non plus. */
  rulesetEchec: boolean;
  remainingChoices: RemainingChoiceView[];
  proficiencies: TraitGrantView[];
  languages: TraitGrantView[];
  equipment: Record<string, ArmorData | null>;
  weaponByKey: Record<string, WeaponData | null>;
  weight: Record<string, number | null>;
  cost: Record<string, ItemCost | null>;
  spellLevels: Record<string, number | null>;
  /** V4-211 : ce que ses règles et ses sorts proposent de cocher à un jet, par fiche, et ses réponses citées par la clé de la fiche. */
  fichesAuJet: FicheAvecOptions[];
  choixDesFiches: Readonly<Record<string, unknown>> | undefined;
  classSelections: { key: string; level: number }[];
  isMonk: boolean;
  equippedItems: EquippedItem[];
  /** V4-59 : les fiches magiques du sac (ce qu'un objet reçoit, la puce « Choisir le sort »). */
  objetsMagiques: Record<string, ObjetMagiqueVue>;
  build: CharacterBuild;
  sheet: DerivedSheet;
  traits: ResolvedFeature[];
  /** Onglet Traits (V1-C9) : chips resolus des memes traits, pour un lien + resume vers leur fiche de regle. */
  traitChips: Map<string, ResolvedChipView>;
  /** Libelle de source d'un trait pour affichage — nom traduit de l'espece/l'historique/la classe qui l'accorde. */
  traitSourceLabel: (f: ResolvedFeature) => string;
  /** Choix de competences non resolus, indexes par option (V1-C4 suite) — memes cles que la liste fixe de competences. */
  skillChoices: Map<string, RemainingChoiceView>;
  /** Meme motif que `skillChoices`, pour les choix de langues (V1-C7). */
  languageChoices: Map<string, RemainingChoiceView>;
  /** Langues fixes + langues choisies (V1-C7), une seule liste pour l'affichage. */
  allLanguages: TraitGrantView[];
  /** V4-420 : toutes les langues du jeu de règles, pour les offrir et les nommer. */
  gameLanguages: LangueDuJeu[];
  /** Chips des objets d'inventaire references par une regle (onglet Inventaire/Actions) — nom traduit + lien de fiche. */
  itemChips: Map<string, ResolvedChipView>;
  /** Armes equipees dont la fiche de regle resout reellement (onglet Actions) — memes criteres que l'affichage attaque/degats. */
  equippedWeapons: InventoryItem[];
  /** Chips espece/historique/classes/sous-classes (en-tete) — nom traduit + lien de fiche pour chaque champ d'identite. */
  buildChips: Map<string, ResolvedChipView>;
  /** Chips des options de maitrise d'armes (onglet Actions) — nom traduit + lien de fiche pour chaque arme eligible. */
  weaponMasteryChips: Map<string, ResolvedChipView>;
  /** Cles d'armes actuellement maitrisees (onglet Actions) — pour la botte disponible sur une arme equipee. */
  masteredWeaponKeys: Set<string>;
  /** Niveaux ou chaque classe accorde une amelioration de caracteristique, par cle de classe (V2-G1, montee de niveau accompagnee). */
  asiGrantedLevels: Record<string, number[]>;
  /** Les trois caracteristiques de l'historique choisi (V2-G7, bonus +2/+1) — `null` si aucun historique choisi ou sans donnee de caracteristiques. */
  backgroundAbilityScores: Ability[] | null;
  /** V3.1-49 : les choix accordés ouverts (cascade comprise), leurs fiches et les dons désignables — le chemin de création les range. */
  openChoices: OpenChoice[];
  choiceSources: ChoiceSource[];
  featCatalog: Record<string, FeatChoiceData>;
  /** Ce qu'une expertise peut viser (compétences maîtrisées hors expertise). */
  proficientSkills: string[];
  /** V3.1-219 (ADR 0102) : le système monétaire du monde. */
  currencySystem: CurrencySystem;
}

/**
 * Cle de reference reelle d'un trait (V1-C9). Les bundles espece/historique
 * portent une cle synthetique identique a leur source (`species:tiefling`),
 * pas une cle `ruleset_entries` — on retire le prefixe pour retomber sur la
 * vraie cle resolvable (`tiefling`). Aptitudes de classe et dons accordes
 * portent deja leur vraie cle dans `f.key` (`f.key !== f.source` alors).
 */
function traitRefKey(f: ResolvedFeature): string {
  return f.key === f.source && f.source.includes(":") ? f.source.slice(f.source.indexOf(":") + 1) : f.key;
}

/** Cle d'un choix d'ASI : `"<classe>.l<niveau>.asi"` (V2-G1, montee de niveau accompagnee — meme convention que les autres cles de `character.choices`). */
const ASI_CHOICE_KEY = /^(.+)\.l(\d+)\.asi$/;

function asiChoiceLabel(choiceKey: string, ruleset: ResolvedRuleset): string {
  const match = ASI_CHOICE_KEY.exec(choiceKey);
  if (!match) return "Amélioration de caractéristique";
  const [, classKey, level] = match;
  const className = ruleset.classes[classKey]?.label ?? classKey;
  return `Amélioration de caractéristique (${className} niv. ${level})`;
}

/** Six 10 par defaut (aucun modificateur) — jamais affiche tel quel : `InventoryPanel` gate ses lignes Attaquer/Degats derriere `showAttackInfo`, jamais deduit de ce defaut. */
const DEFAULT_ABILITY_SCORES = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

/**
 * Assemble la fiche derivee d'un personnage (V1-C18) : extrait de
 * `PlayableCharacterSheet` (ou cette meme sequence vivait inline avant ce
 * ticket) pour etre reutilisable ailleurs — `InventoryBlockEditor` en a
 * besoin pour afficher les memes lignes Attaquer/Degats et la meme barre de
 * charge que l'onglet Inventaire de la fiche, sans dupliquer le calcul (le
 * moteur `characterSheet` empile 7 couches de modificateurs — une deuxieme
 * implementation, meme approximative, diverge tot ou tard). Verbatim de la
 * logique d'origine, aucun changement de comportement pour un vrai `character`.
 *
 * `character` optionnel (V1-C18) : un bloc d'inventaire autonome peut vivre
 * sur une entite sans fiche de personnage (boutique, coffre) — les regles
 * des hooks interdisent d'appeler ce hook conditionnellement, donc l'absence
 * se gere ici, pas chez l'appelant. Sans personnage, `classes`/`choices`
 * sont vides et les caracteristiques valent 10 (aucun modificateur) ; ces
 * valeurs ne doivent jamais s'afficher comme un vrai calcul (voir
 * `InventoryPanel.showAttackInfo`).
 */
export function useCharacterSheetContext(
  worldSlug: string,
  character: CharacterBlockData | undefined,
  inventory: InventoryBlockData | undefined,
  spellcasting: SpellcastingBlockData | undefined,
  /** V3.1-131 : les effets qui durent portés par le personnage (fiche du serveur), pour la couche 7 — sinon la CA affichée ignorerait « +1 CA ». */
  activeEffects: readonly ActiveEffect[] = [],
  /** V5-51 : la partie se joue sans liens à nouer (fiche du serveur) : porter un objet suffit à en avoir les effets. */
  sansLien = false
): CharacterSheetContext {
  // V3.1-62 (ADR 0056) : la meme fonction construit cette selection cote
  // serveur, pour la reponse partie avec la page — memes cles des deux cotes.
  const selection = useMemo(() => rulesetSelectionFromBlocks(character, inventory, spellcasting), [character, inventory, spellcasting]);
  const { species: speciesKey, classes: classSelections } = selection;
  const characterClasses = useMemo(() => character?.classes ?? [], [character]);
  const isMonk = classSelections.some((c) => c.key === "monk");

  const {
    ruleset,
    remainingChoices,
    proficiencies,
    languages,
    gameLanguages,
    equipment,
    weaponByKey,
    weight,
    cost,
    spellLevels,
    spellRollOptions,
    asiGrantedLevels,
    backgroundAbilityScores: rawBackgroundAbilityScores,
    choiceSources,
    choicePresets,
    featCatalog,
    currencySystem,
    artefacts,
    objetsMagiques,
    pret: rulesetPret,
    echec: rulesetEchec,
  } = useResolvedRuleset(worldSlug, selection);
  const backgroundAbilityScores = (rawBackgroundAbilityScores as Ability[] | null) ?? null;

  // V4-196 : ce que contient un Sac sans fond ne pèse pas (même calcul que le serveur, `characterActions`).
  const carriedWeight = useMemo(() => {
    const items = inventory?.items ?? [];
    const contenances = contenancesDuSac(items, objetsMagiques);
    return Object.keys(contenances).length === 0 ? totalCarriedWeight(items, weight) : poidsPorteAvecContenants(items, weight, inventory?.containers ?? [], contenances).total;
  }, [inventory, weight, objetsMagiques]);

  const abilitiesBase = character?.abilities.base ?? DEFAULT_ABILITY_SCORES;
  const dexScore = abilitiesBase.dex;
  const dexMod = Math.floor((dexScore - 10) / 2);

  const equippedItems: EquippedItem[] = useMemo(
    () => [
      ...(inventory?.items ?? []).map((item) => {
        const ref = itemRef(item);
        // AG-19 : un artéfact agit par son bloc « Objet équipable », comme côté serveur.
        const artefact = ref?.kind === "entity" ? artefacts[ref.id] : undefined;
        if (artefact) return effetsDeLObjet({ id: item.id, label: artefact.name, equipped: item.equipped ?? false, attuned: sansLien || (item.attuned ?? false) }, artefact.data);
        const armorBrute = ref?.kind === "rule" ? equipment[ref.key] : null;
        const armor = armorBrute ? armureDeLaLigne(armorBrute, item) : null;
        // V4-59 (ADR 0157) : la fiche magique posée sur la base, sinon celle de l'objet — comme côté serveur.
        const cleMagique = item.magic?.kind === "rule" ? item.magic.key : ref?.kind === "rule" ? ref.key : null;
        const magie = cleMagique ? objetsMagiques[cleMagique] : undefined;
        const source = `item:${item.id}`;
        // V4-401 : la matière, la facture et les traits d'un objet assemblé, comme côté serveur.
        const assemble = objetAssemble(item, { source, label: itemLabel(item), arme: ref?.kind === "rule" ? (weaponByKey[ref.key] ?? null) : null, armure: armor !== null });
        return {
          key: item.id,
          label: itemLabel(item),
          equipped: item.equipped ?? false,
          modifiers: [
            ...(armor ? [armorAcModifier(armor, dexMod, source, itemLabel(item))] : []),
            ...leMeilleurSeul([...(assemble?.modifiers ?? []), ...(magie ? resolveDeclaredModifiers(magie.modifiers, source, itemLabel(item), 6) : [])], () => true),
          ],
          // V3.1-155 : la CA sans armure (Barbare, Moine) dépend de ce que le personnage porte.
          ...(armor ? { armorCategory: armor.category } : {}),
          ...(assemble?.equipement ?? {}),
          ...(magie?.requiresAttunement || assemble?.equipement.requiresAttunement ? { requiresAttunement: true, attuned: sansLien || (item.attuned ?? false) } : {}),
          // V4-197 (Carte stellaire) : un objet fabriqué tenu en main garde les sorts qu'il accorde.
          ...fabriqueTenu(item),
        };
      }),
      // V4-411 : l'effet d'ensemble des panoplies, d'après les pièces portées, comme côté serveur.
      ...objetsDesPanoplies(inventory?.items ?? []),
    ],
    [inventory, equipment, weaponByKey, dexMod, artefacts, objetsMagiques, sansLien]
  );

  // V3.1-116 : les choix accordés, résolus ici avec les réponses du
  // personnage (aucun aller-retour par réponse). Sans catalogue de sorts :
  // l'aperçu prend un sort choisi tel quel, le serveur le valide.
  const characterLevel = Math.max(1, characterClasses.reduce((sum, c) => sum + c.level, 0));
  const grantedChoicesInput: Parameters<typeof resolveChoices>[0] = {
    sources: choiceSources,
    // V3.1-118 : un personnage d'avant, avec son +2 déjà posé, a choisi le don d'amélioration.
    choices: withImplicitAsiFeat(character?.choices ?? {}),
    presets: choicePresets,
    characterLevel,
    classLevels: Object.fromEntries(
      characterClasses.filter((c) => c.class.kind === "rule" && c.class.key).map((c) => [(c.class as { kind: "rule"; key: string }).key, c.level])
    ),
    feats: featCatalog,
    // V3.1-49 : une expertise choisie ne vaut que sur une compétence maîtrisée par ailleurs.
    otherFeatures: [
      ...Object.values(ruleset.features),
      ...remainingChoices.map((choice) => ({
        key: `choice:${choice.id}`,
        label: choice.label,
        source: "choice",
        modifiers: mapChosenSkillModifiers((character?.choices[choice.id] as string[] | undefined) ?? [], choice.id, choice.label),
      })),
    ],
  };
  const grantedChoices = resolveChoices(grantedChoicesInput);
  const grantedChoiceKeys = new Set(grantedChoices.open.map((c) => c.key));

  const choiceFeatures: Record<string, ResolvedFeature> = {};
  const choiceFeatureKeys: string[] = [];
  for (const feature of grantedChoices.features) {
    choiceFeatures[feature.key] = feature;
    choiceFeatureKeys.push(feature.key);
  }
  for (const choice of remainingChoices) {
    if (grantedChoiceKeys.has(choice.id)) continue;
    const chosen = (character?.choices[choice.id] as string[] | undefined) ?? [];
    const key = `choice:${choice.id}`;
    choiceFeatures[key] = { key, label: choice.label, source: "choice", modifiers: mapChosenSkillModifiers(chosen, choice.id, choice.label) };
    choiceFeatureKeys.push(key);
  }

  // Amelioration de caracteristique (V2-G1, montee de niveau accompagnee) :
  // un choix d'ASI vit dans `character.choices` comme n'importe quel autre
  // choix, mais n'a pas de `RemainingChoice` correspondant (il n'est jamais
  // "restant" — l'etape qui le propose disparait des qu'il est fait), donc
  // une boucle a part plutot qu'un branchement dans celle du dessus. Meme
  // hook pour la fiche jouable et les deux assistants : un personnage deja
  // monte de niveau affiche son bonus partout, pas seulement pendant la
  // montee elle-meme.
  for (const [choiceKey, rawValue] of Object.entries(character?.choices ?? {})) {
    if (!choiceKey.endsWith(".asi")) continue;
    // V3.1-118 : un autre don a été pris à ce niveau, le +2 / +1+1 ne compte pas.
    if (!asiApplies(character?.choices ?? {}, choiceKey)) continue;
    const asi = parseAsiChoice(rawValue);
    if (!asi) continue;
    const key = `choice:${choiceKey}`;
    const label = asiChoiceLabel(choiceKey, ruleset);
    choiceFeatures[key] = { key, label, source: `asi:${choiceKey}`, modifiers: asiModifiers(asi, `asi:${choiceKey}`, label) };
    choiceFeatureKeys.push(key);
  }

  // Bonus de caracteristique de l'historique (V2-G7, regle 2024 "+2/+1") :
  // meme motif que l'ASI ci-dessus (choix hors `remainingChoices`, cle fixe
  // dans `character.choices`), mais recalcule ici plutot que par un aller-retour
  // serveur — `backgroundAbilityScores` circule deja via `useResolvedRuleset`
  // (il ne depend que de l'historique choisi), donc valider et appliquer le
  // choix localement evite d'ajouter `choices` a la cle de cache de l'appel
  // HTTP (qui redeclencherait un fetch a chaque choix non lie, ASI compris).
  const backgroundAbilityChoice = parseBackgroundAbilityBonusChoice(character?.choices["background.ability_bonus"]);
  if (backgroundAbilityChoice && isValidBackgroundAbilityBonusChoice(backgroundAbilityChoice, backgroundAbilityScores ?? [])) {
    const key = "choice:background.ability_bonus";
    const label = "Bonus de caractéristique de l'historique";
    choiceFeatures[key] = {
      key,
      label,
      source: "background.ability_bonus",
      modifiers: backgroundAbilityBonusModifiers(backgroundAbilityChoice, "background.ability_bonus", label),
    };
    choiceFeatureKeys.push(key);
  }

  const build: CharacterBuild = {
    species: speciesKey ?? "",
    classes: characterClasses
      .filter((c) => c.class.kind === "rule" && c.class.key)
      .map((c) => ({
        key: (c.class as { kind: "rule"; key: string }).key,
        level: c.level,
        subclass: c.subclass?.kind === "rule" ? c.subclass.key : undefined,
        hpRolls: c.hp_rolls,
      })),
    abilities: { assigned: abilitiesBase },
    featureKeys: [...Object.keys(ruleset.features), ...choiceFeatureKeys],
    // V3.1-158 : un type de dégâts choisi (Affinité élémentaire) vise sa cible, comme côté serveur.
    ...(character?.choices ? { choices: character.choices } : {}),
  };

  const sheet = characterSheet(
    build,
    // V3.1-115 : les regles de personnage du ruleset (plafond, charge) suivent la reponse deja chargee.
    { classes: ruleset.classes, features: { ...ruleset.features, ...choiceFeatures }, characterRules: ruleset.characterRules, proficiencyKeys: proficiencies.map((p) => p.key) },
    equippedItems,
    [...activeEffects],
    carriedWeight
  );

  // V4-56 : les dons choisis, jugés avec ce que la fiche dit du personnage (prérequis, reprise). Un don
  // refusé n'est pas retenu : l'étape reste à faire et dit pourquoi (`open[].refused`).
  const judgedChoices = grantedChoices.open.some((c) => c.from.kind === "feat" && c.chosen.length > 0)
    ? resolveChoices({ ...grantedChoicesInput, prerequisiteFacts: sheet.prerequisiteFacts })
    : grantedChoices;

  const traits = Object.values(ruleset.features);

  const traitRefs = useMemo(() => traits.map((f) => ({ kind: "rule" as const, key: traitRefKey(f) })), [traits]);
  const traitChips = useReferenceChips(worldSlug, traitRefs);

  function traitSourceLabel(f: ResolvedFeature): string {
    if (f.source.startsWith("class:")) return ruleset.classes[f.source.slice(6)]?.label ?? f.source;
    return ruleset.features[f.source]?.label ?? f.source;
  }

  // V3.1-4 : plusieurs choix peuvent proposer la meme competence (classe et
  // trait d'espece) ; le choix d'une competence depend de ce qui est deja coche.
  const choicesSoFar = character?.choices;
  const skillChoices = useMemo(
    () => routeSkillChoices(remainingChoices.filter((c) => c.kind === "skill"), choicesSoFar ?? {}),
    [remainingChoices, choicesSoFar]
  );

  const languageChoices = useMemo(() => {
    const map = new Map<string, RemainingChoiceView>();
    for (const choice of remainingChoices) {
      if (choice.kind !== "language") continue;
      for (const option of choice.options) {
        if (!map.has(option)) map.set(option, choice);
      }
    }
    return map;
  }, [remainingChoices]);

  const allLanguages = useMemo(() => {
    const chosenGrants: TraitGrantView[] = [];
    for (const choice of new Set(languageChoices.values())) {
      const chosen = (character?.choices[choice.id] as string[] | undefined) ?? [];
      const source = choice.label.replace(/ — langues$/, "");
      for (const key of chosen) {
        chosenGrants.push({ key, name: gameLanguages.find((l) => l.key === key)?.name ?? key, source });
      }
    }
    return [...languages, ...chosenGrants];
  }, [languages, gameLanguages, languageChoices, character?.choices]);

  const inventoryRefs = useMemo(
    () => (inventory?.items ?? []).map(itemRef).filter((r): r is BlockReference => r !== null),
    [inventory]
  );
  const itemChips = useReferenceChips(worldSlug, inventoryRefs);

  const equippedWeapons = useMemo(
    () =>
      (inventory?.items ?? []).filter((item) => {
        if (!item.equipped) return false;
        const ref = itemRef(item);
        return ref?.kind === "rule" && Boolean(weaponByKey[ref.key]);
      }),
    [inventory, weaponByKey]
  );

  // Options du choix de maitrise d'armes (retour utilisateur, V2-G1 — editable
  // sur la fiche jouable, pas seulement a la creation, cf. `assembleResolvedRuleset`
  // : "Whenever you finish a Long Rest, you can change..."), traduites en noms
  // affichables comme `itemChips` — memes cles de fiche d'arme, jamais un
  // lexique statique (ce ne sont pas des codes fermes comme skill/langue).
  const weaponMasteryRefs = useMemo(
    () =>
      remainingChoices
        .filter((c) => c.kind === "weapon_mastery")
        .flatMap((c) => c.options)
        .map((key): BlockReference => ({ kind: "rule", key })),
    [remainingChoices]
  );
  const weaponMasteryChips = useReferenceChips(worldSlug, weaponMasteryRefs);

  // Armes actuellement maitrisees (retour utilisateur, V2-G1) : croise les
  // options de chaque choix de maitrise d'armes avec ce qui est reellement
  // choisi (`character.choices`) — sert a l'onglet Actions pour afficher la
  // botte disponible sur une arme equipee, sans dupliquer cette logique.
  const masteredWeaponKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const choice of remainingChoices) {
      if (choice.kind !== "weapon_mastery") continue;
      const chosen = (character?.choices[choice.id] as string[] | undefined) ?? [];
      for (const key of chosen) keys.add(key);
    }
    return keys;
  }, [remainingChoices, character?.choices]);

  const buildRefs = useMemo(() => {
    const refs: BlockReference[] = [];
    if (character?.species) refs.push(character.species);
    refs.push(...(character?.ancestries ?? []));
    if (character?.background) refs.push(character.background);
    for (const c of characterClasses) {
      if (c.class.kind === "rule" && c.class.key) refs.push(c.class);
      if (c.subclass) refs.push(c.subclass);
    }
    return refs;
  }, [character, characterClasses]);
  const buildChips = useReferenceChips(worldSlug, buildRefs);

  // V4-211 : les options au jet de ses règles, puis de ses sorts (`useOptionsAuJet`).
  const fichesAuJet = [...sheet.features, ...Object.entries(spellRollOptions).map(([key, rollOptions]) => ({ key, rollOptions }))].filter((f) => (f.rollOptions?.length ?? 0) > 0);
  const choixDesFiches = choixParRegle(character?.choices, sheet.features);

  return {
    ruleset,
    rulesetPret,
    rulesetEchec,
    remainingChoices,
    // V3.1-50 : un outil choisi (le jeu du Soldat) est une maîtrise comme une autre.
    proficiencies: [...proficiencies, ...grantedChoices.tools.map((tool) => ({ key: tool.key, name: tool.key, source: tool.source }))],
    languages,
    equipment,
    weaponByKey,
    weight,
    cost,
    spellLevels,
    fichesAuJet,
    choixDesFiches,
    classSelections,
    isMonk,
    equippedItems,
    objetsMagiques,
    build,
    sheet,
    traits,
    traitChips,
    traitSourceLabel,
    skillChoices,
    languageChoices,
    allLanguages,
    gameLanguages,
    itemChips,
    equippedWeapons,
    buildChips,
    weaponMasteryChips,
    masteredWeaponKeys,
    asiGrantedLevels,
    backgroundAbilityScores,
    openChoices: judgedChoices.open,
    choiceSources,
    featCatalog,
    proficientSkills: grantedChoices.proficientSkills,
    currencySystem,
  };
}
