"use client";

import { composeCharacterName } from "@/src/core/rules/characterName";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { CharacterBlockData } from "@/src/core/schemas/blocks/character";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import type { SpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import { useCharacterSheetContext } from "./useCharacterSheetContext";
import EquipmentStep, { type OrDepart } from "./characterCreatorSteps/EquipmentStep";
import AbilityScoreStep, { EMPTY_ABILITY_POOL_ASSIGNMENT, type AbilityPoolAssignment } from "./characterCreatorSteps/AbilityScoreStep";
import LevelClassesStep, { type ClassEquipmentChoiceState, type ControlePrerequis } from "./characterCreatorSteps/LevelClassesStep";
import CreationHpRollStep, { type CreationHpGrant, type IntentionsPointsDeVie } from "./characterCreatorSteps/CreationHpRollStep";
import type { FoiProposee } from "@/src/core/worldgen/foisDuMonde";
import IdentityStep from "./characterCreatorSteps/IdentityStep";
import DescriptionStep from "./characterCreatorSteps/DescriptionStep";
import { descriptionRemplie, type ParagrapheDescription } from "@/src/core/entities/descriptionPersonnage";
import SpeciesStep from "./characterCreatorSteps/SpeciesStep";
import BackgroundStep, { type BackgroundEquipmentChoice } from "./characterCreatorSteps/BackgroundStep";
import SpellSelectionStep, { spellClassesAndLevel } from "./characterCreatorSteps/SpellSelectionStep";
import { sortsDejaPris } from "@/lib/ui/sortsDejaPris";
import PlayableCharacterSheet from "./PlayableCharacterSheet";
import { totalValueCp } from "@/src/core/rules/currency";
import { createCharacterFromWizardAction, type CreateCharacterFromWizardInput } from "@/app/m/[worldSlug]/mj/creation-personnage/actions";
import { overwriteCharacterFromWizardAction, type OverwriteCharacterFromWizardInput } from "@/app/m/[worldSlug]/(monde)/f/[entitySlug]/actions";
import { useWorldRuleEntries } from "./useWorldRuleEntries";
import { useRuleEntryBlocks } from "./useRuleEntryBlocks";
import EtapesCreation from "./characterCreator/EtapesCreation";
import AvantApres, { resumeFiche } from "./characterCreator/AvantApres";
import { ABILITY_LABELS as ABILITY_ABBR } from "./sheetLabels";
import EcranChoix from "./characterCreator/EcranChoix";
import ApercuDirect from "./characterCreator/ApercuDirect";
import { construireChemin, etapeDe, positionValide, voisin, type CleEtape, type SousClasseAChoisir, type SousEtape } from "@/lib/ui/cheminCreation";
import { sousEtapesNouvelles } from "@/lib/ui/progressionClasse";
import { cheminMontee, progressionsPersonnage } from "@/lib/ui/progressionsPersonnage";
import { checkMulticlassEntry, exceedsLevelCap } from "@/src/core/rules/characterRules";
import { parseAsiChoice } from "@/src/core/rules/abilityScoreImprovement";
import { SRD_LANGUAGES, type LanguageKey } from "@/src/core/rules/srdMapping";
import { DAMAGE_TYPE_LABELS_FR, LANGUAGE_LABELS_FR, SKILL_LABELS_FR, TOOL_PROFICIENCY_LABELS_FR } from "@/src/i18n/fr";
import { ABILITIES, ABILITY_LABELS as ABILITY_NAMES, type Ability, type HpGainChoice, type Skill } from "@/src/core/rules/sheet";

const EMPTY_CHARACTER: CharacterBlockData = {
  __v: 1,
  species: null,
  background: null,
  classes: [{ class: { kind: "rule", key: "" }, level: 1, subclass: null, hp_rolls: [] }],
  abilities: { method: "standard_array", base: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } },
  choices: {},
  hp_method: "fixed",
  portrait_asset_id: null,
  gender: "unspecified",
  pronouns: { sets: [] },
};

const EMPTY_INVENTORY: InventoryBlockData = {
  __v: 1,
  items: [],
  containers: [],
  currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
};

const EMPTY_SPELLCASTING: SpellcastingBlockData = {
  __v: 1,
  sources: [],
  known: [],
  prepared: [],
  slot_override: null,
};


/**
 * Assistant de creation de personnage (V2-G1, ecran MJ — sur demande
 * explicite : "d'abord un outil complet dans l'ecran MJ avant de
 * l'integrer cote monde via un bloc"). Sept etapes
 * (specs/wiki-liens-et-personnages.md §B8) : espece, classe niveau 1,
 * caracteristiques, historique, equipement de depart, choix restants
 * (liste, pas un tunnel — modifiable jusqu'au bout), apercu.
 *
 * Reutilise le meme moteur de resolution que la fiche jouable
 * (`useCharacterSheetContext`, deja independant de tout entityId — un bloc
 * d'inventaire autonome s'en sert deja) : l'apercu en direct est calcule par
 * le vrai moteur de regles, pas une approximation propre a l'assistant.
 *
 * Huitieme etape "Sorts" ajoutee en plus de §B8 (retour utilisateur) : un
 * budget de cantrips/sorts par classe incantatrice, lu directement dans son
 * `class_progression` (`SpellSelectionStep.tsx`), ecrit dans le bloc
 * `spellcasting` — separe de `character`, cree a la validation seulement si
 * au moins un sort a ete choisi.
 *
 * Etape "Identite" en tete (V3-Z1) : age, genre, pronoms — le genre y
 * quitte la rangee du nom, ou il vivait seul et sans les pronoms. Toujours
 * visible, jamais filtree, et passable sans rien remplir.
 *
 * V3.1-49 : le chemin qui se ramifie (`lib/ui/cheminCreation.ts`). Les étapes
 * à gauche avec, sous chacune, les choix qu'elle fait naître ; l'écran au
 * centre ; l'aperçu en direct à droite. L'onglet Compétences disparaît :
 * chaque choix vit sous l'étape qui l'accorde, les langues sous Identité.
 * Un choix ouvert n'empêche pas de créer. La joueuse a les mêmes droits que
 * le MJ (niveau de départ, multiclassage). La mise en page suit la largeur
 * du conteneur, pas de l'écran : la même fenêtre MJ peut être étroite.
 */
/**
 * Reutilisation depuis une fiche EXISTANTE (retour utilisateur : "Assistant
 * de creation" lance depuis une fiche) — remplace le trajet "creer une
 * nouvelle entite" par "ecraser celle-ci en place", jamais de redirection
 * (l'URL de la fiche ne change jamais, le slug est independant du nom).
 * `initialName` vient du nom ACTUEL de la fiche (jamais du bloc `character`,
 * qui n'en porte aucun) — mentionne au MJ quel personnage il s'apprete a
 * ecraser ; un bloc sans prénom ni nom le reprend dans Prénom (V3.2-183).
 */
export interface CharacterWizardEntityMode {
  entityId: string;
  expectedVersion: number;
  initialName: string;
  initialCharacter?: CharacterBlockData;
  initialInventory?: InventoryBlockData;
  initialSpellcasting?: SpellcastingBlockData;
  onCancel: () => void;
  onDone: (result: { name: string; version: number }) => void;
  /**
   * Remplace `overwriteCharacterFromWizardAction` (V3.1-83 : un PJ ouvert
   * sans fiche, réclamé à la validation puis écrit). Une action qui redirige
   * ne rend rien : `onDone` n'est alors pas appelé.
   */
  onSubmit?: (
    worldSlug: string,
    input: OverwriteCharacterFromWizardInput
  ) => Promise<{ error: string } | { ok: true; name: string; version: number } | void>;
  /** Remplace la phrase d'avertissement du bandeau (« remplace le personnage actuel… »). */
  note?: string;
}

/** Le résultat de la route `level-up` : les deux blocs réécrits, avec leur nouvelle version. */
export interface MonteeDeNiveauResultat {
  character: { id: string; data: unknown; version: number };
  spellcasting?: { id: string; data: unknown; version: number };
}

/**
 * V3.1-51 — Monter de niveau : le même assistant, réduit à ce qui change
 * (Classe, Points de vie, choix des nouveaux niveaux, Sorts, Aperçu avant →
 * après). « Valider » fait UNE écriture : la route `level-up`. Les points de vie
 * y sont des intentions (« moyenne » ou « jet » par niveau gagné), jamais des
 * valeurs : le serveur lance les dés. Remplace l'ancien assistant de montée de niveau.
 */
export interface MonteeDeNiveau {
  entityId: string;
  campaignId: string | null;
  expectedVersion: number;
  initial: { character: CharacterBlockData; inventory: InventoryBlockData; spellcasting: SpellcastingBlockData | undefined };
  /** Le MJ peut passer outre un prérequis de multiclassage (ADR 0046). Indication d'interface : le serveur le re-vérifie. */
  isWorldAdmin: boolean;
  onCancel: () => void;
  onDone: (result: MonteeDeNiveauResultat) => void;
}

export default function CharacterCreatorWizard({
  worldSlug,
  worldId,
  entityMode,
  montee,
  onCreate,
  onCancel,
  descriptionObligatoire = false,
  foi,
}: {
  worldSlug: string;
  /** Requis seulement hors `entityMode` (creation d'une nouvelle entite). */
  worldId?: string;
  entityMode?: CharacterWizardEntityMode;
  /** Monter de niveau (V3.1-51) : le même écran, en mode montée. Prime sur `entityMode` et sur la création. */
  montee?: MonteeDeNiveau;
  /**
   * Remplace `createCharacterFromWizardAction` pour la creation d'une
   * nouvelle entite (V3.1-10, ecran "Choisis ton personnage" — Nouveau PJ) :
   * l'ecran MJ cree une fiche libre, mais un joueur qui compose la sienne
   * depuis la coquille joueuse doit AUSSI la reclamer dans sa campagne et
   * repartir sur son propre ecran, jamais la fiche MJ. Ignore si
   * `entityMode` est fourni (reecriture, jamais une creation).
   */
  onCreate?: (worldSlug: string, input: CreateCharacterFromWizardInput) => Promise<{ error: string } | void>;
  /** Hors `entityMode` : un bouton « Annuler » (V3.1-83, retour au carrousel, rien n'est créé). Absent côté MJ, rien ne change. */
  onCancel?: () => void;
  /** V3.2-104 : en solo, l'étape « Description » est exigée (une phrase suffit) ; ailleurs, elle se passe. */
  descriptionObligatoire?: boolean;
  /** V4-326 : les fois du monde et celle que la page dit déjà. Absente : l'étape Identité ne la demande pas. */
  foi?: { fois: readonly FoiProposee[]; initiale?: string };
}) {
  const t = useTranslations("creation");
  // Une position du parcours : une étape (`espece`) ou un choix (`c:versatile.feat`). L'étape est gardée à part :
  // quand un choix disparaît (sa source a changé), on sait encore où revenir.
  const [position, setPosition] = useState<string>(montee ? "classe" : "ident");
  const [etapeCourante, setEtapeCourante] = useState<CleEtape>(montee ? "classe" : "ident");
  // V3.2-104 : l'étape Description n'existe qu'à la création d'une entité nouvelle (une fiche existante a déjà son bloc Texte).
  const avecDescription = !montee && !entityMode;
  const [description, setDescription] = useState<ParagrapheDescription[]>([]);
  const [foiChoisie, setFoiChoisie] = useState(foi?.initiale ?? "");
  const descriptionManquante = avecDescription && descriptionObligatoire && !descriptionRemplie(description);
  // Ouvrir la montée propose déjà UN niveau (+1 sur la première classe, le cas le plus fréquent) plutôt qu'un écran « X → X ».
  const [character, setCharacter] = useState<CharacterBlockData>(() => {
    if (montee) {
      const depart = montee.initial.character;
      return { ...depart, classes: depart.classes.map((c, i) => (i === 0 ? { ...c, level: c.level + 1 } : c)) };
    }
    const depart = entityMode?.initialCharacter ?? EMPTY_CHARACTER;
    // V3.2-183 : plus de champ « Nom affiché ». Une fiche dont le bloc n'a ni prénom ni nom reprend son nom actuel dans Prénom.
    const sansNom = !composeCharacterName(depart.given_name, depart.family_name);
    return entityMode && sansNom && entityMode.initialName.trim() ? { ...depart, given_name: entityMode.initialName.trim() } : depart;
  });
  const [inventory, setInventory] = useState<InventoryBlockData>(montee?.initial.inventory ?? entityMode?.initialInventory ?? EMPTY_INVENTORY);
  const [spellcasting, setSpellcasting] = useState<SpellcastingBlockData>(montee?.initial.spellcasting ?? entityMode?.initialSpellcasting ?? EMPTY_SPELLCASTING);
  // Niveau de chaque classe AVANT la montée, figé au montage : ce qui est acquis est verrouillé.
  const [niveauxAvant] = useState<ReadonlyMap<string, number>>(
    () =>
      new Map(
        (montee?.initial.character.classes ?? []).flatMap((c) => (c.class.kind === "rule" && c.class.key ? [[c.class.key, c.level] as [string, number]] : []))
      )
  );
  const [hpChoices, setHpChoices] = useState<Record<string, HpGainChoice[]>>({});
  const [passeOutre, setPasseOutre] = useState(false);
  const [abilityPool, setAbilityPool] = useState<AbilityPoolAssignment>(EMPTY_ABILITY_POOL_ASSIGNMENT);
  const [bgEquipmentChoice, setBgEquipmentChoice] = useState<BackgroundEquipmentChoice | null>(null);
  const [classEquipmentChoices, setClassEquipmentChoices] = useState<(ClassEquipmentChoiceState | null)[]>([]);
  // L'or du départ à haut niveau déjà versé : revenir sur l'étape ne relance pas le dé (V3.1-53).
  const [orDepart, setOrDepart] = useState<OrDepart | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function patchCharacter(fields: Partial<CharacterBlockData>) {
    setCharacter((prev) => ({ ...prev, ...fields }));
  }

  // Prechargement des sorts en arriere-plan (retour utilisateur : "l'onglet
  // sorts prend vraiment longtemps a charger") — les blocs de tous les
  // sorts du monde (jusqu'a 339 sous le SRD 2024) ne dependent d'aucun choix
  // du joueur, seulement du monde ; `useRuleEntryBlocks` (cache module-level
  // partage par cle) permet donc de lancer cette requete des l'etape 1
  // (Espece) plutot que d'attendre l'etape 7 (Sorts) — le temps reel
  // d'aller-retour reseau (~1s, base Supabase hebergee) est alors deja passe
  // pendant que le joueur choisit espece/classe/historique/equipement, et
  // `SpellSelectionStep` retrouve le resultat en cache, instantanement.
  const allEntries = useWorldRuleEntries(worldSlug);
  const allSpellKeys = allEntries.filter((e) => e.entryType === "spell").map((e) => e.key);
  const spellBlocks = useRuleEntryBlocks(worldSlug, allSpellKeys);

  // Etape "Sorts" masquee pour une classe qui n'incante jamais (retour
  // utilisateur : "un onglet adaptatif" propose puis ecarte au profit de
  // cette solution plus simple — l'onglet 7 reste dedie aux sorts, il
  // disparait juste pour Barbare/Guerrier/etc. plutot que de changer de
  // contenu selon la classe). Presence du bloc `spellcasting_progression`
  // sur la classe = meme test que `computeBudget` dans `SpellSelectionStep`,
  // sans dupliquer son calcul de budget (qui depend du niveau et n'est pas
  // necessaire ici, juste "cette classe incante-t-elle un jour ?").
  const classKeys = character.classes.filter((c) => c.class.kind === "rule" && c.class.key).map((c) => (c.class as { kind: "rule"; key: string }).key);
  // V3.1-211 : une sous-classe lanceuse (Arnaqueur arcanique) ouvre aussi l'étape — même lot de clés que `SpellSelectionStep` (cache partagé).
  const subclassKeys = character.classes.flatMap((c) => (c.subclass?.kind === "rule" && c.subclass.key ? [c.subclass.key] : []));
  const classBlocksByKey = useRuleEntryBlocks(worldSlug, [...classKeys, ...subclassKeys]);
  const hasSpellcastingClass =
    classKeys.some((key) => classBlocksByKey[key]?.some((b) => b.blockType === "spellcasting_progression")) ||
    subclassKeys.some((key) => classBlocksByKey[key]?.some((b) => b.blockType === "subclass_spellcasting" && typeof (b.data as { spell_list?: unknown })?.spell_list === "string"));

  const {
    remainingChoices,
    sheet,
    ruleset,
    weaponByKey,
    equipment,
    weight,
    cost,
    languages,
    allLanguages,
    backgroundAbilityScores,
    rulesetPret,
    openChoices,
    choiceSources,
    featCatalog,
    proficientSkills,
    asiGrantedLevels,
  } = useCharacterSheetContext(worldSlug, character, inventory, spellcasting);

  // Montée de niveau : la fiche d'AVANT, pour le « avant → après » et pour savoir quels choix sont nouveaux. Hors montée,
  // sans personnage, le hook ne charge rien. Même sélection que la fiche ouverte : ses règles sont déjà en cache.
  const avant = useCharacterSheetContext(worldSlug, montee?.initial.character, montee?.initial.inventory, montee?.initial.spellcasting);

  // Points de vie (V2-G1, retour utilisateur) : un demarrage au-dela du
  // niveau 1 (personnage OU classe multiclassee choisie directement a un
  // niveau superieur) a besoin d'un choix moyenne/jet par niveau non
  // exempte, exactement comme a la montee de niveau — seul le tout premier
  // niveau du personnage (premiere classe, niveau 1) est exempt. En montee,
  // seuls les niveaux GAGNES comptent (V3.1-51).
  const hpGrants: CreationHpGrant[] = [];
  character.classes.forEach((c, index) => {
    if (c.class.kind !== "rule" || !c.class.key) return;
    const classKey = c.class.key;
    const exemptLevel = montee ? (niveauxAvant.get(classKey) ?? 0) : index === 0 ? 1 : 0;
    if (c.level <= exemptLevel) return;
    const levels: number[] = [];
    for (let lvl = exemptLevel + 1; lvl <= c.level; lvl++) levels.push(lvl);
    hpGrants.push({
      classIndex: index,
      classKey,
      className: ruleset.classes[classKey]?.label ?? classKey,
      dieFaces: ruleset.classes[classKey]?.hitDie ?? 6,
      levels,
    });
  });

  const entryName = new Map(allEntries.map((e) => [e.key, e.name]));
  const languesFixes = new Set(languages.map((l) => l.key));
  // V3.1-174 : la sous-classe de chaque classe qui atteint son niveau (`subclass_slot.chosen_at_level`) devient une sous-étape de Classe.
  // Montée de niveau : seulement si ce niveau est franchi maintenant (une sous-classe déjà choisie ne se rouvre pas).
  const sousClasses: SousClasseAChoisir[] = character.classes.flatMap((c) => {
    if (c.class.kind !== "rule" || !c.class.key) return [];
    const classKey = c.class.key;
    const emplacement = classBlocksByKey[classKey]?.find((b) => b.blockType === "subclass_slot")?.data as { chosen_at_level?: number } | undefined;
    const niveau = emplacement?.chosen_at_level;
    if (typeof niveau !== "number" || c.level < niveau) return [];
    if (montee && (niveauxAvant.get(classKey) ?? 0) >= niveau) return [];
    const classe = ruleset.classes[classKey]?.label ?? entryName.get(classKey) ?? classKey;
    return [
      {
        classKey,
        libelle: t("sousClasse.titre", { classe }),
        source: t("sousClasse.source", { classe, n: niveau }),
        niveau,
        options: allEntries.filter((e) => e.entryType === "subclass" && e.parentClassKey === classKey).map((e) => ({ cle: e.key, libelle: e.name })),
        choisie: c.subclass?.kind === "rule" ? c.subclass.key : null,
      },
    ];
  });

  // V3.2-202 : le choix principal de chaque étape, quand il manque encore (sans lui, une étape sans sous-étape passait pour faite).
  const principalesAFaire: CleEtape[] = [
    ...(!composeCharacterName(character.given_name, character.family_name) ? (["ident"] as const) : []),
    ...(character.species?.kind !== "rule" || !character.species.key ? (["espece"] as const) : []),
    ...(!character.classes.some((c) => c.class.kind === "rule" && c.class.key) ? (["classe"] as const) : []),
    ...(character.background?.kind !== "rule" || !character.background.key ? (["histo"] as const) : []),
  ];

  const cheminComplet = construireChemin({
    restants: remainingChoices,
    ouverts: openChoices,
    sources: choiceSources,
    reponses: character.choices,
    avecPointsDeVie: hpGrants.length > 0,
    avecSorts: hasSpellcastingClass,
    langues: SRD_LANGUAGES.filter((l) => !languesFixes.has(l)),
    competencesMaitrisees: proficientSkills,
    dons: featCatalog,
    sousClasses,
    avecDescription,
    descriptionAFaire: descriptionManquante,
    principalesAFaire,
    sorts: allEntries
      .filter((e) => e.entryType === "spell")
      .map((e) => {
        const { classes, level } = spellClassesAndLevel(spellBlocks[e.key]);
        return { cle: e.key, libelle: e.name, ...(level !== null ? { niveau: level } : {}), ...(classes.length > 0 ? { listes: classes } : {}) };
      }),
  });

  // Montée : les choix qui n'existaient pas pour le personnage d'origine (niveaux gagnés, classe nouvelle).
  const cheminAvant = montee
    ? construireChemin({
        restants: avant.remainingChoices,
        ouverts: avant.openChoices,
        sources: avant.choiceSources,
        reponses: montee.initial.character.choices,
        avecPointsDeVie: false,
        avecSorts: false,
        langues: [],
        competencesMaitrisees: avant.proficientSkills,
        dons: avant.featCatalog,
      })
    : null;
  const chemin = cheminAvant
    ? cheminMontee(sousEtapesNouvelles(cheminAvant, cheminComplet), { avecPointsDeVie: hpGrants.length > 0, avecSorts: hasSpellcastingClass })
    : cheminComplet;

  // Les progressions des emplacements de l'étape Classe, et la somme des choix à faire au-delà du niveau 1.
  const progressions = progressionsPersonnage({
    classes: character.classes,
    ...(montee ? { niveauxAvant } : {}),
    blocs: classBlocksByKey,
    chemin: cheminComplet,
    niveauxAmelioration: asiGrantedLevels,
    reponses: character.choices,
    nomAptitude: (cle) => entryName.get(cle) ?? cle,
    libelleAmelioration: t("classe.amelioration"),
  });
  const ici = positionValide(chemin, position) ? position : null;
  const etapeIci = (ici && etapeDe(chemin, ici)) || etapeCourante;
  const sousIci: SousEtape | undefined = ici?.startsWith("c:")
    ? chemin.etapes.flatMap((e) => e.sous).find((s) => `c:${s.cle}` === ici)
    : undefined;
  const indexEtape = Math.max(0, chemin.etapes.findIndex((e) => e.cle === etapeIci));
  // V3.1-177 : la colonne d'aperçu direct se replie à l'étape Aperçu de la création (la montée garde son avant → après).
  const colonneRepliee = ici === "apercu" && !montee;

  function aller(cible: string) {
    setPosition(cible);
    const etape = etapeDe(chemin, cible);
    if (etape) setEtapeCourante(etape);
  }

  function choisir(cle: string, valeurs: string[]) {
    patchCharacter({ choices: { ...character.choices, [cle]: valeurs } });
  }

  /** V3.1-174 : la sous-classe vit dans l'emplacement de sa classe, pas dans `choices`. */
  function choisirSousClasse(classKey: string, cle: string | null) {
    patchCharacter({
      classes: character.classes.map((c) => (c.class.kind === "rule" && c.class.key === classKey ? { ...c, subclass: cle ? { kind: "rule", key: cle } : null } : c)),
    });
  }

  function libelleOption(sous: SousEtape) {
    return (cle: string): string => {
      switch (sous.genre) {
        case "skill":
          return SKILL_LABELS_FR[cle as Skill] ?? cle;
        case "language":
          return LANGUAGE_LABELS_FR[cle as LanguageKey] ?? (t.has(`langues.${cle}`) ? t(`langues.${cle}`) : cle);
        case "ability":
          return ABILITY_NAMES[cle as keyof typeof ABILITY_NAMES] ?? cle;
        case "damage_type":
          return DAMAGE_TYPE_LABELS_FR[cle] ?? cle;
        case "tool":
          return TOOL_PROFICIENCY_LABELS_FR[cle] ?? entryName.get(cle) ?? cle;
        default:
          return entryName.get(cle) ?? cle;
      }
    };
  }

  /** Ce qu'une autre source donne déjà : grisé, pour ne pas gâcher un choix (règle 2024 : en choisir une autre). */
  function dejaAcquis(sous: SousEtape): Set<string> {
    if (sous.genre === "skill") {
      // Une expertise vise une compétence maîtrisée : seule une expertise venue d'ailleurs la rend inutile.
      return new Set(
        Object.entries(sheet.skills)
          .filter(([, r]) => (sous.expertise ? r.proficiency === "expertise" : r.proficiency === "proficient" || r.proficiency === "expertise"))
          .map(([k]) => k)
      );
    }
    if (sous.genre === "language") return new Set(allLanguages.map((l) => l.key));
    return new Set();
  }

  const caracsDeClasse = Object.values(ruleset.classes).flatMap((c) => (c.spellcasting ? [c.spellcasting.ability] : []));
  const sousDe = (cle: CleEtape) => chemin.etapes.find((e) => e.cle === cle)?.sous ?? [];

  const nomClasse = (key: string) => ruleset.classes[key]?.label ?? entryName.get(key) ?? key;
  // AG-5 : un sort déjà obtenu ailleurs se grise, avec sa source.
  const classesDeSorts = spellcasting.sources.map((s) => nomClasse(s.class)).join(" / ") || t("sorts.parClasse");
  const sortsPris = (choix?: string) =>
    sortsDejaPris({ accordes: sheet.grantedSpells, connus: spellcasting.known, sourceClasse: classesDeSorts, ...(choix !== undefined ? { choix } : {}) });

  const refKey = (ref: { kind: string; key?: string } | null) => (ref && ref.kind === "rule" && ref.key ? ref.key : null);
  const especeCle = refKey(character.species as { kind: string; key?: string } | null);
  const historiqueCle = refKey(character.background as { kind: string; key?: string } | null);
  const ligne = [
    especeCle ? entryName.get(especeCle) ?? especeCle : null,
    character.classes
      .filter((c) => c.class.kind === "rule" && c.class.key)
      .map((c) => `${nomClasse((c.class as { kind: "rule"; key: string }).key)} ${c.level}`)
      .join(" / ") || null,
    historiqueCle ? entryName.get(historiqueCle) ?? historiqueCle : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const sortsConnus = [...new Set([...spellcasting.known.map((k) => (k.ref.kind === "rule" ? k.ref.key : "")), ...sheet.grantedSpells.map((g) => g.key)])]
    .filter(Boolean)
    .map((k) => entryName.get(k) ?? k);
  // Dons et traits : ni les aptitudes de classe, ni les paquets d'espèce et d'historique (leur clé est leur source),
  // ni les anciens choix de compétences ou de langues (déjà dans les compétences et les langues).
  const traitsAffiches = [
    ...new Set(sheet.features.filter((f) => !f.source.startsWith("class:") && f.source !== "choice" && f.key !== f.source).map((f) => f.label)),
  ];
  const languesAffichees = allLanguages.map((l) => LANGUAGE_LABELS_FR[l.key as LanguageKey] ?? (t.has(`langues.${l.key}`) ? t(`langues.${l.key}`) : l.name));

  // V3.2-104 : la description exigée compte dans « à faire », mais n'est pas un choix de règles à rappeler sur la fiche.
  const choixRestants = chemin.aFaire - (descriptionManquante ? 1 : 0);

  // « Prénom Nom » prime sur le champ libre quand l'étape Identité est remplie (V3.1-48).
  const finalName = composeCharacterName(character.given_name, character.family_name);

  // --- Montée de niveau (V3.1-51) -------------------------------------------------------------------------------
  const niveauAvantTotal = montee ? montee.initial.character.classes.reduce((n, c) => n + c.level, 0) : 0;
  const niveauApresTotal = character.classes.reduce((n, c) => n + c.level, 0);
  const plafondNiveau = ruleset.characterRules?.level_cap;
  const plafondDepasse = plafondNiveau !== undefined && exceedsLevelCap(niveauApresTotal, plafondNiveau);

  function intentionAt(classKey: string, index: number): HpGainChoice {
    return hpChoices[classKey]?.[index] ?? "average";
  }
  const intentions: IntentionsPointsDeVie | undefined = montee
    ? {
        choiceAt: intentionAt,
        onChoose: (classKey, index, choix) =>
          setHpChoices((prev) => {
            const courant = [...(prev[classKey] ?? [])];
            while (courant.length <= index) courant.push("average");
            courant[index] = choix;
            return { ...prev, [classKey]: courant };
          }),
        onAll: (choix) => setHpChoices(Object.fromEntries(hpGrants.map((g) => [g.classKey, g.levels.map((): HpGainChoice => choix)]))),
      }
    : undefined;
  const jetEnAttente = hpGrants.some((g) => g.levels.some((_, i) => intentionAt(g.classKey, i) === "rolled"));

  // Multiclassage : entrer dans une classe NOUVELLE exige son prérequis et celui de chaque classe actuelle, avec les
  // caractéristiques d'AVANT la montée (on retranche les améliorations choisies pendant cette montée).
  const cleDeClasse = (c: CharacterBlockData["classes"][number]) => (c.class.kind === "rule" && c.class.key ? c.class.key : null);
  const clesClasses = character.classes.map(cleDeClasse).filter((k): k is string => k !== null);
  const scoresAvantChoix = Object.fromEntries(ABILITIES.map((a) => [a, sheet.abilities[a].score])) as Record<Ability, number>;
  if (montee) {
    for (const [cle, brut] of Object.entries(character.choices)) {
      if (!cle.endsWith(".asi") || cle in montee.initial.character.choices) continue;
      const asi = parseAsiChoice(brut);
      if (asi) for (const a of ABILITIES) scoresAvantChoix[a] -= asi.increases[a] ?? 0;
    }
  }
  const nouvellesClasses = montee ? clesClasses.filter((k) => !niveauxAvant.has(k)) : clesClasses.slice(1);
  const classesActuelles = montee ? [...niveauxAvant.keys()] : clesClasses.slice(0, 1);
  const entreeClasse =
    nouvellesClasses.length > 0 && classesActuelles.length > 0
      ? checkMulticlassEntry(
          [...nouvellesClasses, ...classesActuelles].map((key) => ({ key, prerequisites: ruleset.classes[key]?.multiclassPrerequisites })),
          scoresAvantChoix
        )
      : { met: true, failures: [] };
  const estMj = montee?.isWorldAdmin ?? false;
  const controle: ControlePrerequis | null = entreeClasse.met
    ? null
    : {
        lignes: entreeClasse.failures.map((f) =>
          t("classe.prerequis.ligne", { classe: nomClasse(f.classKey), conditions: f.unmet.map((u) => `${ABILITY_ABBR[u.ability]} ${u.min}`).join(", ") })
        ),
        bloquant: montee !== undefined,
        estMj,
        passeOutre: estMj && passeOutre,
        onPasserOutre: setPasseOutre,
      };
  const multiclassBloque = montee !== undefined && !entreeClasse.met && !(estMj && passeOutre);

  // Ce qu'il reste à faire en montée : les choix nouveaux du chemin, plus les pastilles de sous-classe et d'amélioration.
  const aFaireMontee =
    chemin.aFaire +
    progressions.parEmplacement.reduce(
      (n, p) => n + (p?.lignes.filter((l) => l.etat === "nouveau").reduce((m, l) => m + l.pastilles.filter((x) => x.genre !== "choix" && !x.fait).length, 0) ?? 0),
      0
    );
  const nouveautes = progressions.parEmplacement.flatMap((p) => p?.lignes.filter((l) => l.etat === "nouveau").flatMap((l) => l.aptitudes.map((a) => a.nom)) ?? []);
  const apercuMontee = montee ? (
    <AvantApres
      avant={resumeFiche(avant.sheet, niveauAvantTotal)}
      apres={resumeFiche(sheet, niveauApresTotal)}
      nouveautes={nouveautes}
      estimation={jetEnAttente}
    />
  ) : null;

  // Un emplacement dont la classe n'est pas choisie n'est pas une classe du personnage.
  const personnageAEnvoyer: CharacterBlockData = { ...character, classes: character.classes.filter((c) => c.class.kind !== "rule" || c.class.key !== "") };

  async function soumettreMontee() {
    // Le bouton n'est jamais désactivé pendant l'envoi : il a le focus, et le perdre déclencherait la sauvegarde
    // de la carte du bloc (perte de focus), qui ferait monter la version pendant la requête (409). Ce garde suffit.
    if (!montee || busy) return;
    setBusy(true);
    setError(null);
    try {
      // Les intentions, jamais des valeurs : le serveur lance les dés (règle 8).
      const hpChoicesEnvoyes: Record<string, HpGainChoice[]> = {};
      for (const g of hpGrants) hpChoicesEnvoyes[g.classKey] = g.levels.map((_, i) => intentionAt(g.classKey, i));
      const res = await fetch(`/api/entities/${montee.entityId}/actions/level-up`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: montee.campaignId,
          expectedVersion: montee.expectedVersion,
          character: personnageAEnvoyer,
          spellcasting: spellcasting.known.length > 0 ? spellcasting : undefined,
          hpChoices: hpChoicesEnvoyes,
          overrideMulticlassPrerequisites: estMj && passeOutre,
        }),
      });
      if (!res.ok) {
        const corps = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(corps?.error ?? t("montee.echec"));
        return;
      }
      montee.onDone((await res.json()) as MonteeDeNiveauResultat);
    } catch (erreur: unknown) {
      console.error("Montée de niveau échouée", erreur);
      setError(t("montee.echec"));
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError(null);
    // V3.1-53 : une bourse sans objet (option B : des pièces seulement) est envoyée aussi.
    const inventaireAEnvoyer = inventory.items.length > 0 || totalValueCp(inventory.currency) > 0 ? inventory : undefined;
    try {
      if (entityMode) {
        const result = await (entityMode.onSubmit ?? overwriteCharacterFromWizardAction)(worldSlug, {
          entityId: entityMode.entityId,
          expectedVersion: entityMode.expectedVersion,
          name: finalName,
          character: personnageAEnvoyer,
          inventory: inventaireAEnvoyer,
          spellcasting: spellcasting.known.length > 0 ? spellcasting : undefined,
          ...(foi ? { faith: foiChoisie } : {}),
        });
        if (!result) return;
        if ("error" in result) {
          setError(result.error);
          return;
        }
        entityMode.onDone({ name: result.name, version: result.version });
        return;
      }

      const result = await (onCreate ?? createCharacterFromWizardAction)(worldSlug, {
        worldId: worldId!,
        name: finalName,
        character: personnageAEnvoyer,
        inventory: inventaireAEnvoyer,
        spellcasting: spellcasting.known.length > 0 ? spellcasting : undefined,
        ...(avecDescription ? { description: description.filter((p) => p.text.trim() !== "") } : {}),
        ...(foi ? { faith: foiChoisie } : {}),
      });
      if (result?.error) setError(result.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="@container/creation flex flex-col gap-4">
      {montee && (
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium text-ink">{t("montee.titre", { avant: niveauAvantTotal, apres: niveauApresTotal })}</p>
          <button
            type="button"
            onClick={montee.onCancel}
            className="rounded-full border border-edge px-3 py-1 text-xs text-ink-muted transition-colors hover:bg-panel"
          >
            {t("montee.fermer")}
          </button>
        </div>
      )}
      {!montee && entityMode && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-ink-muted">
            {entityMode.note ?? "Assistant de création — remplace le personnage actuel de cette fiche à la validation."}
          </p>
          <button
            type="button"
            onClick={entityMode.onCancel}
            className="rounded-full border border-edge px-3 py-1 text-xs text-ink-muted transition-colors hover:bg-panel"
          >
            Fermer sans enregistrer
          </button>
        </div>
      )}
      {!montee && !entityMode && onCancel && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full border border-edge px-3 py-1 text-xs text-ink-muted transition-colors hover:bg-panel"
          >
            Annuler
          </button>
        </div>
      )}
      <div className="flex flex-col gap-3 @lg/creation:flex-row">
        {/* Téléphone : une étape par écran, la progression au-dessus. Plus large : les étapes à gauche. */}
        <div className="flex flex-col gap-1.5 @lg/creation:hidden">
          <div aria-hidden="true" className="flex gap-0.5">
            {chemin.etapes.map((e, i) => (
              <i key={e.cle} className={`h-1 flex-1 rounded-full ${i === indexEtape ? "bg-accent" : i < indexEtape && e.aFaire === 0 ? "bg-success" : "bg-edge"}`} />
            ))}
          </div>
          <p className="text-xs text-ink-muted">
            {t("etapeSur", { n: indexEtape + 1, total: chemin.etapes.length, nom: t(`etapes.${etapeIci}`) })}
          </p>
        </div>
        <aside className="hidden w-44 shrink-0 @lg/creation:block @3xl/creation:w-56">
          <EtapesCreation
            chemin={chemin}
            position={ici ?? ""}
            etapeCourante={etapeIci}
            choixDeNiveau={montee ? undefined : progressions.aFaireAuDelaDuPremier}
            onAller={aller}
          />
        </aside>

        <section aria-labelledby="creation-ecran" className="flex min-w-0 flex-1 flex-col gap-3 rounded-lg border border-edge bg-panel p-4">
          <header className="flex flex-col gap-0.5">
            <span className="text-xs text-ink-muted">{sousIci ? sousIci.source : t("etapeN", { n: indexEtape + 1 })}</span>
            <h2 id="creation-ecran" className="font-display text-lg font-bold text-ink">
              {ici === null
                ? t("choixDisparu")
                : sousIci
                  ? sousIci.genre === "groupe"
                    ? t("don", { nom: sousIci.libelle })
                    : sousIci.libelle
                  : montee && etapeIci === "classe"
                    ? t("montee.titreClasse")
                    : t(`etapes.${etapeIci}`)}
            </h2>
            {ici === null && <p className="text-sm text-ink-soft">{t("choixDisparuNote")}</p>}
            {ici !== null && !sousIci && <p className="text-sm text-ink-soft">{t(montee ? `descMontee.${etapeIci}` : `desc.${etapeIci}`)}</p>}
          </header>

          {ici === null && (
            <button type="button" onClick={() => aller(etapeCourante)} className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised">
              {t("revenirEtape")}
            </button>
          )}

          {sousIci && (
            <EcranChoix
              sous={sousIci}
              ctx={{
                worldSlug,
                sheet,
                ouverts: openChoices,
                caracsDeClasse,
                blocsSorts: spellBlocks,
                nomSort: (cle) => entryName.get(cle) ?? cle,
                libelleOption,
                dejaAcquis,
                sortsPris,
                onChoisir: choisir,
                onChoisirSousClasse: choisirSousClasse,
                sousEtapes: chemin.etapes.flatMap((e) => e.sous),
                onAller: aller,
                languesAcquises: languages.map((l) => LANGUAGE_LABELS_FR[l.key as LanguageKey] ?? l.name),
                dons: featCatalog,
                amelioration: { character, patchCharacter, sheet, abilityScoreCap: ruleset.characterRules?.ability_score_cap, nomClasse },
              }}
            />
          )}

          {ici === "ident" && <IdentityStep character={character} patchCharacter={patchCharacter} foi={foi && !montee ? { value: foiChoisie, onChange: setFoiChoisie, fois: foi.fois } : undefined} />}

          {ici === "descr" && <DescriptionStep paragraphes={description} onChange={setDescription} obligatoire={descriptionObligatoire} />}

          {ici === "espece" && <SpeciesStep worldSlug={worldSlug} character={character} patchCharacter={patchCharacter} sousEtapes={sousDe("espece")} onAller={aller} />}

          {ici === "classe" && (
            <LevelClassesStep
              worldSlug={worldSlug}
              character={character}
              patchCharacter={patchCharacter}
              inventory={inventory}
              onUpdateInventory={setInventory}
              equipmentChoices={classEquipmentChoices}
              onChooseEquipmentChoices={setClassEquipmentChoices}
              hideEquipment={montee !== undefined}
              progressions={progressions.parEmplacement}
              plafondNiveau={plafondNiveau}
              niveauxAvant={montee ? niveauxAvant : undefined}
              controle={controle}
              onAller={aller}
            />
          )}

          {ici === "carac" && (
            <AbilityScoreStep
              character={character}
              patchCharacter={patchCharacter}
              pool={abilityPool}
              onChangePool={setAbilityPool}
              sheet={sheet}
              characterRules={ruleset.characterRules}
              worldSlug={worldSlug}
              rulesLoaded={Object.keys(ruleset.classes).length + Object.keys(ruleset.features).length > 0}
              classLabel={classKeys[0] ? nomClasse(classKeys[0]) : undefined}
              suggestedAbilities={classKeys[0] ? ruleset.classes[classKeys[0]]?.suggestedAbilities : undefined}
            />
          )}

          {ici === "pv" && (
            <CreationHpRollStep
              character={character}
              patchCharacter={patchCharacter}
              grants={hpGrants}
              conMod={sheet.abilities.con.mod}
              intentions={intentions}
            />
          )}

          {ici === "histo" && (
            <BackgroundStep
              worldSlug={worldSlug}
              character={character}
              patchCharacter={patchCharacter}
              inventory={inventory}
              onUpdateInventory={setInventory}
              choice={bgEquipmentChoice}
              onChooseOption={setBgEquipmentChoice}
              backgroundAbilityScores={backgroundAbilityScores}
              valeurs={sheet.abilities}
              sousEtapes={sousDe("histo")}
              onAller={aller}
            />
          )}

          {ici === "equip" && (
            <EquipmentStep
              worldSlug={worldSlug}
              inventory={inventory}
              onUpdateInventory={setInventory}
              allEntries={allEntries}
              ca={sheet.ac.value}
              encumbrance={sheet.encumbrance}
              strMod={sheet.abilities.str.mod}
              dexMod={sheet.abilities.dex.mod}
              proficiencyBonus={sheet.proficiencyBonus}
              weaponByKey={weaponByKey}
              equipment={equipment}
              weight={weight}
              cost={cost}
              characterRules={ruleset.characterRules}
              niveauTotal={niveauApresTotal}
              orDepart={orDepart}
              onChangeOrDepart={setOrDepart}
            />
          )}

          {ici === "sorts" && <SpellSelectionStep worldSlug={worldSlug} character={character} spellcasting={spellcasting} onUpdateSpellcasting={setSpellcasting} dejaPris={sortsPris()} />}

          {ici === "apercu" && montee && (
            <div className="flex flex-col gap-3">
              {apercuMontee}

              {aFaireMontee > 0 && <p className="text-sm text-accent">{t("aFaire", { n: aFaireMontee })}</p>}

              {plafondDepasse && plafondNiveau !== undefined && (
                <p className="text-sm text-danger">{t("montee.auDessusDuPlafond", { n: niveauApresTotal, plafond: plafondNiveau })}</p>
              )}

              {sheet.warnings.length > 0 && (
                <div className="rounded-md border border-danger/60 bg-danger/10 px-3 py-2 text-sm text-danger">
                  <p className="font-semibold">{t("montee.illegal")}</p>
                  <ul className="list-inside list-disc">
                    {sheet.warnings.map((w, i) => (
                      <li key={i}>{w.message}</li>
                    ))}
                  </ul>
                </div>
              )}

              {error && <p className="text-sm text-danger">{error}</p>}

              <button
                type="button"
                disabled={plafondDepasse || multiclassBloque || niveauApresTotal <= niveauAvantTotal}
                aria-disabled={busy}
                onClick={soumettreMontee}
                className="w-fit rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
              >
                {t("montee.valider")}
              </button>
            </div>
          )}

          {ici === "apercu" && !montee && (
            <div className="flex flex-col gap-3">
              {/* V3.1-177 (esquisse, solution A) : la fiche telle qu'elle s'affichera dans le bloc Personnage, le même composant, en lecture. */}
              <PlayableCharacterSheet
                worldSlug={worldSlug}
                entityId=""
                campaignId={null}
                character={character}
                inventory={inventory}
                spellcasting={spellcasting.known.length > 0 ? spellcasting : undefined}
                resources={undefined}
                characterBlockId=""
                characterBlockVersion={0}
                onUpdateCharacter={patchCharacter}
                onUpdateInventory={setInventory}
                onUpdateSpellcasting={setSpellcasting}
                onBlockRefreshed={() => undefined}
                apercu
              />

              {descriptionManquante && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-accent/50 bg-accent/10 px-3 py-2">
                  <p className="text-sm text-ink">{t("descr.requise")}</p>
                  <button
                    type="button"
                    onClick={() => aller("descr")}
                    className="rounded-full border border-accent px-3 py-1 text-xs text-accent transition-colors hover:bg-accent/10"
                  >
                    {t("descr.allerA")}
                  </button>
                </div>
              )}

              {choixRestants > 0 && (
                <div className="flex flex-col gap-2 rounded-md border border-accent/50 bg-accent/10 px-3 py-2">
                  <p className="text-sm text-ink">{t("choixOuverts", { n: choixRestants })}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {/* V3.2-202 : une étape dont le choix principal manque (espèce, classe…) mène à elle-même. */}
                    {!montee &&
                      principalesAFaire.map((cle) => (
                        <button
                          key={cle}
                          type="button"
                          onClick={() => aller(cle)}
                          className="rounded-full border border-accent px-3 py-1 text-xs text-accent transition-colors hover:bg-accent/10"
                        >
                          {t(`etapes.${cle}`)}
                        </button>
                      ))}
                    {chemin.etapes
                      .flatMap((e) => e.sous)
                      .filter((s) => !s.fait)
                      .map((s) => (
                        <button
                          key={s.cle}
                          type="button"
                          onClick={() => aller(`c:${s.cle}`)}
                          className="rounded-full border border-accent px-3 py-1 text-xs text-accent transition-colors hover:bg-accent/10"
                        >
                          {s.libelle}
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {sheet.warnings.length > 0 && (
                <div className="rounded-md border border-danger/60 bg-danger/10 px-3 py-2 text-sm text-danger">
                  <p className="font-semibold">{t("illegal")}</p>
                  <ul className="list-inside list-disc">
                    {sheet.warnings.map((w, i) => (
                      <li key={i}>{w.message}</li>
                    ))}
                  </ul>
                </div>
              )}

              {error && <p className="text-xs text-danger">{error}</p>}

              <button
                type="button"
                disabled={!finalName || descriptionManquante}
                aria-disabled={busy}
                onClick={submit}
                className="w-fit rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
                title={!finalName ? t("nomRequis") : descriptionManquante ? t("descr.requise") : undefined}
              >
                {entityMode ? t("enregistrer") : t("creer")}
              </button>
            </div>
          )}

          <div className="mt-auto flex items-center justify-between gap-2 border-t border-edge pt-3">
            <button
              type="button"
              disabled={ici === chemin.ordre[0]}
              onClick={() => aller(voisin(chemin, ici ?? etapeCourante, -1))}
              className="rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-30"
            >
              {t("precedent")}
            </button>
            <span className="text-xs text-ink-muted">
              {(montee ? aFaireMontee : chemin.aFaire) > 0 ? t("aFaire", { n: montee ? aFaireMontee : chemin.aFaire }) : t("toutChoisi")}
            </span>
            <button
              type="button"
              disabled={ici === chemin.ordre[chemin.ordre.length - 1]}
              onClick={() => aller(voisin(chemin, ici ?? etapeCourante, 1))}
              className="rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-30"
            >
              {t("suivant")}
            </button>
          </div>
        </section>

        {/*
          V3.1-177 : à l'Aperçu (création), la colonne se replie — largeur, marge et opacité, coupées sous mouvement
          réduit — et la fiche prend la place ; elle revient en quittant l'étape. Tablette et téléphone : pas de colonne.
        */}
        <aside
          aria-label={t("apercuAria")}
          aria-hidden={colonneRepliee || undefined}
          inert={colonneRepliee || undefined}
          className={`hidden shrink-0 overflow-hidden rounded-lg bg-panel transition-[width,opacity,margin,padding] duration-300 ease-out motion-reduce:transition-none @5xl/creation:block ${
            colonneRepliee ? "-ml-3 w-0 border-0 p-0 opacity-0" : "w-72 border border-edge p-4 opacity-100"
          }`}
        >
          {montee ? (
            apercuMontee
          ) : (
            <ApercuDirect nom={finalName} ligne={ligne} sheet={sheet} pret={rulesetPret} langues={languesAffichees} traits={traitsAffiches} sorts={sortsConnus} />
          )}
        </aside>
      </div>
    </div>
  );
}
