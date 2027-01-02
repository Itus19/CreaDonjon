import "server-only";
import { echeancesALaTable } from "@/src/server/services/mortsAnimesALaTable";
import { nomAssemble } from "@/src/i18n/butinFr";
import { armeDuSac, armureDeLaLigne, objetAssemble } from "@/src/core/butin/objetAssemble";
import { objetsDesPanoplies } from "@/src/core/butin/panoplies";
import { maitriseAuTestDuSort } from "@/src/core/rules/briseurDeSorts";
import { apparence, estNonIdentifie, nomDArtefact } from "@/src/core/rules/identification";
import { feetToPlanMetres } from "@/src/core/rules/geometry";
import type { PreferenceDOrdre } from "@/src/core/rules/effetsSimultanes";
import { effetDuProfil, lireFormePortee, type FormePortee } from "@/src/server/services/formeSauvage";
import { armeDePacteLiee, avecLePacte } from "@/src/core/rules/pacteDeLaLame";
import { sousLaCrosse } from "@/src/core/rules/crosseDesDruides";
import { avecLesJumellesRadiantes, CHOIX_FORMES_CONNUES, FORME_SAUVAGE, SORTS_DE_BETE, sortPermisSousForme } from "@/src/core/rules/druide";
import { artsMartiauxPermis, frappeDuMoine, frappeSansArtsMartiaux, sousArtsMartiaux } from "@/src/core/rules/moine";
import { frappeAvecArmeNaturelle } from "@/src/core/rules/armesNaturelles";
import { UNARMED_ACTION_ID, unarmedStrike, type UnarmedStrike } from "@/src/core/rules/unarmedStrike";
import { armeDAptitude, estArmeDAptitude } from "@/src/core/rules/armesDAptitude";
import { composanteCouteuse } from "@/src/core/rules/composantes";
import { bonusDeDisciple, interventionPermise, INTERVENTION_DIVINE, INTERVENTION_DIVINE_SUPREME, RESSOURCE_INTERVENTION, soinDuGuerisseurBeni, usureDeLIntervention, type RefusIntervention } from "@/src/core/rules/clerc";
import { lumiereDuLanceur } from "@/src/server/services/lumiereDuLanceur";
import { memoireMagique } from "@/src/core/rules/faveursEpiques";
import type { TargetRestriction } from "@/src/core/rules/targetRestriction";
import { vigueurFielonne } from "@/src/core/rules/occultiste";
import type { FaitsDuJet } from "@/src/core/rules/situation";
import { cleChargesObjet, effetsDeLObjet } from "@/src/core/rules/objetEquipable";
import { chargerArtefacts, type ArtefactsEquipables } from "@/src/server/services/artefacts";
import { planResourceRegain } from "@/src/core/rules/resourceRegain";
import type { OpenChoice, ResolvedChoices } from "@/src/core/rules/choices";
import { choicesToRefresh, isValidRefreshAnswer, withoutRefresh } from "@/src/core/rules/choiceRefresh";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import {
  ABILITIES,
  characterSheet,
  fabriqueTenu,
  lightExtraAddsAbility,
  resolveHpGain,
  rollBonus,
  resolveDeclaredModifiers,
  type Ability,
  type ActiveEffect,
  type BonusDie,
  type CharacterBuild,
  type DerivedSheet,
  type EquippedItem,
  type HpGainChoice,
  type ResolvedClass,
  type ResolvedFeature,
  leMeilleurSeul,
} from "@/src/core/rules/sheet";
import { hasReachedNextLevel } from "@/src/core/rules/experience";
import { asiApplies, asiExceedsCap, asiModifiers, isValidAsiChoice, parseAsiChoice, type AsiChoice } from "@/src/core/rules/abilityScoreImprovement";
import { checkMulticlassEntry, exceedsLevelCap, withinAbilityScoreCap } from "@/src/core/rules/characterRules";
import { isWorldAdmin } from "@/src/server/services/permissions";

import {
  resolveAttackRoll,
  resolveCheckRoll,
  resolveDamageRoll,
  resolveTypedBonusDice,
  separerDesTypes,
  combineAdvantage,
  lightExtraDamageMod,
  modsDeLaFiche,
  weaponAttackAbility,
  type AdvantageState,
  type AttackRollResult,
  type DamageRollResult,
} from "@/src/core/rules/action";
import { heuresDesLangues } from "@/src/core/rules/pratique";
import { lecteurDeCompetences, nombresDeLArme, proprieteDeCompetence, type CatalogueDeCompetences, type LecteurDeCompetences } from "@/src/core/rules/competences";
import { lectureSousDons, type DonsPortes } from "@/src/core/rules/dons";
import { armorAcModifier, mapChosenSkillModifiers, weaponRollProperties, SPELL_MOD_REF, type ItemCost, type WeaponData } from "@/src/core/rules/srdMapping";
import { armeImprovisee, armureSansGeneDuMithral, IMPROVISED_ACTION_ID, maitriseDeLArme, modificateurDeRouille, PREFIXE_IMPROVISEE, PROPRIETE_IMPROVISEE, reveilDeLAssomme } from "@/src/core/rules/armesEtArmures";
import { contenancesDuSac, poidsPorteAvecContenants } from "@/src/core/rules/encumbrance";
import { forceDesPorteurs } from "@/src/core/rules/gages";
import { formatFormulaNode } from "@/src/core/formula/format";
import { mergeRuntimeState, type RuntimeStatePatch } from "@/src/core/rules/runtimeState";
import { appliquerLEpuisement, niveauApresReposLong } from "@/src/core/rules/epuisement";
import type { EchelleDEtat } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import { definitionsDEtatsDuRuleset } from "@/src/server/services/definitionsDEtats";
import { defaultRuntimeState, zRuntimeState, type RuntimeState } from "@/src/core/schemas/runtimeState";
import type { CharacterBlockData } from "@/src/core/schemas/blocks/character";
import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { SpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import type { ResourcesBlockData } from "@/src/core/schemas/blocks/resources";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import type { EffectsBlockData, ScalingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { advanceSceneTime } from "@/src/core/rules/scene";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { getEntityById } from "@/src/server/repos/entities";
import { insertBlock, listBlocksForEntity, updateBlockWithVersionCheck, type BlockRow } from "@/src/server/repos/blocks";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import { getRuntimeState as getRuntimeStateRow } from "@/src/server/repos/runtimeState";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { foisDansLeJeu, magieDuMonde } from "@/src/core/rules/profil";
import { fermeteDeLaFoi, foiEnJeu, type FoiEnJeu } from "@/src/core/rules/foi";
import { pacteEnJeu, type PacteEnJeu } from "@/src/core/rules/pacte";
import { harmonisationDeLaPartie, type Harmonisation } from "@/src/core/rules/harmonisation";
import type { EpreuveDActivation } from "@/src/core/rules/prerequisPratiques";
import { nouerAuRepos } from "@/src/server/services/liensDesObjets";
import { donsDansCeMonde } from "@/src/core/rules/reglagesDeNaissance";
import { puitsInterieur, ressourceQuiCanalise } from "@/src/core/rules/magie";
import type { LieuDeMagie } from "@/src/core/rules/lieuxDeMagie";
import { surPlace } from "@/src/server/services/lieuxDeMagie";
import { heuresDesRecettes, lireLeSort, nombresDeLaRecette, recetteDuSort, type SortDuRuleset } from "@/src/core/rules/recettes";
import { getCampaignById, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { lanceurSousSilence } from "@/src/server/services/silenceAuLancer";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { insertDiceRoll, type DiceRollAttribution } from "@/src/server/repos/diceRolls";
import type { RulesetEntryRow } from "@/src/server/repos/rules";
import { resolveEntryBlocksInRuleset } from "@/src/server/services/rules";
import { rechargeTrackers, trackersForRest } from "@/src/core/rules/resourceRecharge";
import { arcaneRecoverySlots } from "@/src/core/rules/shortRest";
import { ORIGINE_PRIERE, sortsAppris, canCastSpell } from "@/src/core/rules/castableSpells";
import {
  ARCANE_APOTHEOSIS,
  INNATE_SORCERY_EFFECT,
  RESTORATION_RESOURCE,
  SORCERY_INCARNATE,
  SORCERY_POINTS,
  TYPES_TRANSMUTABLES,
  faitsDuSort,
  metamagieApplicable,
  metamagiesConnues,
  relancesRenforcees,
  rngEnregistreur,
  rngRejoue,
  restaurationEnsorcelee,
  sansConcentrationPermise,
  validerMetamagie,
  type MetamagieId,
  type RefusMetamagie,
} from "@/src/core/rules/ensorceleur";
import { contrecoupSurcharge, freeCastKey, freeCastTrackers, lancerSansEmplacement, MEMORIZE_SPELL, OVERCHANNEL, OVERCHANNEL_RESOURCE, surchargePermise } from "@/src/core/rules/magicien";
import { checkMemorisation, checkPreparation, hasSpellbook, MEMORIZE_REFRESH_KEY, spellbookKeys, PREPARED_SPELLS_REFRESH_KEY, SPELLBOOK_CLASSES, type PreparationRefusal } from "@/src/core/rules/spellbook";
import { budgetDeSortsDeClasse } from "@/src/core/rules/budgetSorts";
import { naturalD20FromTrace } from "@/src/core/dice/rollAttribution";
import { parseFormula } from "@/src/core/formula";
import { assembleResolvedRuleset, readSpellMeta, resolveCharacterChoices, resolveEquipmentData, type FicheRare, type ObjetMagiqueLu, type RemainingChoice } from "@/src/server/services/resolvedRuleset";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { serverRng } from "@/src/server/services/rng";
import type { Rng } from "@/src/core/dice/rng";
import { jouerLaDerniereCharge, rendreLesChargesDeLAube } from "@/src/server/services/chargesObjet";
import { fireTriggersForCharacter } from "@/src/server/services/triggerRuntime";
import { applyRestEffects, clearedSpellSlots } from "@/src/core/rules/restEffects";
import { applyDamageWithDeath, applyHealing, deathSaveRules, isDead, isStabilized, rollDeathSave, type DeathState } from "@/src/core/rules/deathSaves";
import { grantTempHp, type TempHpChoice } from "@/src/core/rules/tempHp";
import { sansLesReservoirs } from "@/src/core/rules/reservoir";
import { valeursAuRepos } from "@/src/core/rules/valeursAuRepos";
import { zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import type { SpellCastingBlockData } from "@/src/core/schemas/rule-blocks/spellBlocks";
import { activationLimitAllows, daterPourLeTour } from "./turnBudgetWrite";
import { spellSummary, type SpellSummary } from "@/src/core/rules/spellCast";
import { chargeDuSort, sansEclats } from "@/src/core/rules/chargeDuSort";
import { sansComposanteVerbale, typesDeConversion } from "@/src/core/rules/sortsPsychiques";
import { niveauDeMontee } from "@/src/core/rules/scaling";
import type { ResolvedEffect, TriggerActorState } from "@/src/core/rules/triggers";
import { runEffectList, type Repartition, type ReserveDeDegats, type SharedDiceInfo } from "@/src/core/rules/effectList";
import type { FormulaNode } from "@/src/core/formula/ast";
import { setConcentration } from "@/src/server/services/concentration";
import type { Concentration } from "@/src/core/schemas/runtimeState";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { listFeatureEffectsForEntity } from "@/src/server/repos/activeEffects";
import { avecLesSecrets } from "@/src/server/services/afflictionsSecretes";
import { activeEffectsForSheet, effectFromRow, sortsVoles, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { entraveDuRepos, epuisementSansRepos, pvNonSoignables } from "@/src/core/rules/afflictions";
import { sameGameDate } from "@/src/core/calendar/sameGameDate";

type TypedClient = SupabaseClient<Database>;

function itemRef(item: InventoryItem): BlockReference | null {
  return (item as { ref?: BlockReference }).ref ?? null;
}
export function itemLabel(item: InventoryItem, ruleNameByKey?: Record<string, string>): string {
  // V4-51 : un artefact porte son nom, puis ce qu'on y voit : « Épée de Marn (Épée longue) » ; inconnu, sa magie n'est pas dans la ligne.
  if (item.artefact) return nomDArtefact(item.artefact.name, "ref" in item ? itemLabel({ ...item, artefact: undefined, ...(item.made ? { made: { ...item.made, name: undefined } } : {}), identified: item.magic ? item.identified : undefined }, ruleNameByKey) : null);
  const label = (item as { label?: string }).label;
  if (label) return label;
  const ref = itemRef(item);
  // Le nom français de la fiche de règle quand il est connu ; la clé SRD seulement en dernier repli.
  if (!ref) return "";
  // V4-95 : un objet magique non identifié se nomme par ce qu'on en voit (sa base), jamais par sa fiche magique.
  // V4-404 : une arme assemblée inconnue se nomme par sa matière et sa facture ; « nomAssemble » ne dit que ce qu'on a reconnu.
  if (estNonIdentifie(item) && !item.made) return item.magic || item.spell ? (ref.kind === "rule" ? (ruleNameByKey?.[ref.key] ?? ref.key) : ref.id) : apparence(undefined);
  // V4-401 : « Épée longue (acier, facture fine) ».
  const base = ref.kind === "rule" ? nomAssemble(ruleNameByKey?.[ref.key] ?? ref.key, item) : ref.id;
  // V4-59 (ADR 0157) : « Épée longue (Arme +1) », « Parchemin de sort (Boule de feu) ».
  const recu = item.magic ?? item.spell;
  if (recu?.kind !== "rule") return base;
  return `${base} (${ruleNameByKey?.[recu.key] ?? recu.key})`;
}

const ASI_CHOICE_KEY = /^(.+)\.l(\d+)\.asi$/;

/**
 * Reconstruit les `ResolvedFeature` synthetiques pour chaque choix d'ASI
 * deja enregistre dans `character.choices` (V2-G1) — sans cet appel dans
 * `resolveCharacterActionContext`, un bonus d'ASI deja applique resterait
 * invisible a TOUT calcul serveur (jets d'attaque, CA de sort, `/sheet`),
 * puisque seule `applyLevelUp` construisait cette feature jusqu'ici. Un
 * choix invalide (donnee corrompue, ruleset change depuis) est ignore en
 * silence ici — un jet de combat ne doit jamais echouer a cause d'un vieux
 * choix illisible ; `applyLevelUp`, lui, reste strict sur ses PROPRES
 * validations a l'ecriture (voir plus bas).
 */
function buildAsiChoiceFeatures(
  choices: CharacterBlockData["choices"],
  asiGrantedLevels: Record<string, number[]>,
  classes: Record<string, ResolvedClass>
): { features: Record<string, ResolvedFeature>; keys: string[] } {
  const features: Record<string, ResolvedFeature> = {};
  const keys: string[] = [];
  for (const [choiceKey, rawValue] of Object.entries(choices)) {
    const match = ASI_CHOICE_KEY.exec(choiceKey);
    if (!match) continue;
    const [, classKey, levelText] = match;
    const asi = parseAsiChoice(rawValue);
    if (!asi || !isValidAsiChoice(asi)) continue;
    if (!(asiGrantedLevels[classKey] ?? []).includes(Number(levelText))) continue;
    // V3.1-118 : un autre don a été pris à ce niveau, le +2 / +1+1 ne compte pas.
    if (!asiApplies(choices, choiceKey)) continue;
    const key = `choice:${choiceKey}`;
    const label = `Amélioration de caractéristique (${classes[classKey]?.label ?? classKey} niv. ${levelText})`;
    features[key] = { key, label, source: `asi:${choiceKey}`, modifiers: asiModifiers(asi, `asi:${choiceKey}`, label) };
    keys.push(key);
  }
  return { features, keys };
}

export interface CharacterActionContext {
  entityId: string;
  /** V2-M11 (volet de lancer de des) : attribution du jet ("qui a lance") sans relire l'entite a chaque site d'appel. */
  entityName: string;
  worldId: string;
  campaignId: string | null;
  characterData: CharacterBlockData;
  /** Ligne brute du bloc `character` (id/version/visibilite) — necessaire pour le repatcher (V2-G1, remise a zero de la maitrise d'armes au repos long), jamais pour son seul contenu deja porte par `characterData`. */
  characterBlockRow: BlockRow;
  /** V3.1-183 : la ligne du bloc d'inventaire (pour retirer un consommable, avec le contrôle de version) ; absente sans inventaire. */
  inventoryBlockRow: BlockRow | null;
  inventoryData: InventoryBlockData | undefined;
  spellcastingData: SpellcastingBlockData | undefined;
  /** V3.2-219 : la ligne du bloc `spellcasting` (préparer ses sorts, avec le contrôle de version). */
  spellcastingBlockRow: BlockRow | null;
  resourcesData: ResourcesBlockData | undefined;
  rulesetId: string;
  sheet: DerivedSheet;
  weaponByKey: Record<string, WeaponData | null>;
  /** V4-59 (ADR 0157) : ce que font les fiches magiques du sac (modificateurs, « lance un sort », harmonisation), par clé — lu avec l'équipement. */
  objetsMagiques: Record<string, ObjetMagiqueLu | null>;
  /** V4-102 : ce qui fait l'estimation des objets magiques du sac, par clé ; reste au serveur (jamais envoyé avant d'être su). */
  raresParCle?: Record<string, FicheRare>;
  /** Le nom français des objets de règle du sac, par clé (lu avec l'équipement) : les libellés de jet ne montrent jamais la clé SRD. */
  ruleNameByKey: Record<string, string>;
  /** V3.2-10 : le prix unitaire des objets de règle du sac, déjà lu avec l'équipement (aucune lecture de plus) — pour la revente. */
  costByKey: Record<string, ItemCost | null>;
  /** V4-116 (G1, contenir) : le poids unitaire (lb) des objets de règle du sac, et la contenance (lb) des objets qui contiennent sans que leur contenu pèse (Sac sans fond), par identifiant d'objet. */
  poidsParCle?: Record<string, number | null>;
  contenances?: Record<string, number>;
  /** Total de des de vie par de ("d10" -> 5), pour l'initialisation et les repos longs. */
  hitDiceTotals: Record<string, number>;
  /** Choix non resolus (competences/langues/maitrise d'armes) du personnage — V2-G1, necessaire au repos long pour retrouver les cles de maitrise d'armes a effacer. */
  remainingChoices: RemainingChoice[];
  /** V3.1-131 : les effets qui durent portés par ce personnage dans la campagne (déjà lus pour la couche 7). */
  activeEffects: ActiveDurableEffect[];
  /** V3.1-119 : les choix accordés du personnage, tels que le moteur les retient (repos qui en rouvrent). */
  openChoices: OpenChoice[];
  /** V3.1-119 : les mêmes choix résolus avec d'AUTRES réponses, pour valider une réponse avant de l'écrire. */
  resolveChoicesWith: (choices: CharacterBlockData["choices"]) => Promise<ResolvedChoices>;
  /** V4-167 (ADR 0164) : la forme de bête portée (Forme sauvage), sa fiche et ses actions ; `null` sinon. */
  formeSauvage: FormePortee | null;
  /** V4-118 (H9) : l'échelle de l'Épuisement de son ruleset, lue quand il est épuisé ; absente : le glossaire 2024. */
  echelleDEpuisement?: EchelleDEtat;
  /** V4-94 : la clé de règle de son espèce (« gnome »), pour les contagions qui l'épargnent ; absente si l'espèce est libre. */
  speciesKey?: string;
  /** V5-20 : les compétences du ruleset sans classes et leur lecture pour cette entité ; absent avec un ruleset à classes. */
  competences?: { catalogue: CatalogueDeCompetences; lecteur: LecteurDeCompetences; /** V5-25 : ses dons et ses tares. */ dons: DonsPortes; /** V5-48 : les heures de ses langues, par clé de langue. */ langues?: Record<string, number>; /** V5-32 : la magie vient du monde, elle se paie en points ; et ses heures d'étude, par clé de sort. */ magie?: { recettes: Record<string, number>; /** V5-36 : le lieu où elle se trouve, une fois lu (`surPlace`) ; `null` : un lieu ordinaire. */ lieu?: LieuDeMagie | null }; /** V5-34 : sa foi, ce que ses dieux lui prêtent ; absente quand les fois n'ont pas d'effet dans cette partie. */ foi?: FoiEnJeu; /** V5-35 : son pacte avec une puissance, et les sorts qu'elle lui prête ; absent si le ruleset ou la partie n'en ont pas. */ pacte?: PacteEnJeu };
  /** V5-51 : l'harmonisation que joue la partie (son réglage, sinon le défaut des règles) ; hors campagne, un lien se noue aussitôt. */
  harmonisation: Harmonisation;
  /** V5-28 : la partie a coupé la vieillesse : l'âge n'use pas le corps. */
  sansVieillesse?: true;
  /** V5-20 : le jour de l'horloge de la scène, en solo : la journée où comptent les heures de pratique. */
  jourDeJeu?: number;
  /** V4-183 : les langues du personnage (clés du SRD : espèce, règle générale, choix), pour l'Influence. */
  languages?: string[];
}

/**
 * Assemble tout ce dont une action de jeu a besoin (V1-B5) : le meme calcul
 * que `CharacterSheetPreview` (V1-B4), rejoue cote serveur plutot que de
 * faire confiance a une fiche derivee envoyee par le client — les des sont
 * lances par le serveur (CLAUDE.md regle 6), le modificateur qui s'y ajoute
 * doit l'etre aussi. `null` si l'entite n'a pas de bloc `character`, ou si
 * aucun ruleset n'est resolvable (monde sans ruleset par defaut, campagne
 * sans ruleset epingle).
 */
const FERMETE = "foi:fermete";

/** V4-130 : renoncer à l'avantage (Coup brutal) le retire, sans toucher au désavantage. */
function sansAvantageSi(etat: AdvantageState, renonce: boolean): AdvantageState {
  return renonce && etat === "advantage" ? "normal" : etat;
}

export async function resolveCharacterActionContext(
  supabase: TypedClient,
  entityId: string,
  campaignId: string | null,
  locale: Locale,
  /** V3.1-169 (ADR 0077) : les auras reçues sur le plan (`receivedAurasFor`), ajoutées en couche 7 ; absent hors des jets qui les lisent. */
  options?: { receivedAuras?: readonly ActiveEffect[] }
): Promise<CharacterActionContext | null> {
  // V3.1-62 (docs/CABLAGE.md, C3) : la fiche, ses blocs et la campagne ne
  // dependent pas les uns des autres — une seule vague au lieu de trois.
  const [entity, campaign, blocks, effectRows, etatDeJeu] = await Promise.all([
    getEntityById(supabase, entityId),
    campaignId ? getCampaignById(supabase, campaignId) : Promise.resolve(null),
    listBlocksForEntity(supabase, entityId),
    // V3.1-130 : les effets qui durent portés par ce personnage (couche 7), dans la même vague.
    campaignId ? listFeatureEffectsForEntity(supabase, entityId, campaignId) : Promise.resolve([]),
    // V4-94 : son niveau d'Épuisement, que la fiche retranche à chaque test d20 et à la Vitesse.
    getRuntimeStateRow(supabase, entityId, campaignId),
  ]);
  if (!entity) return null;

  const rulesetId = campaign?.ruleset_id ?? (await getWorldDefaultRulesetId(supabase, entity.world_id));
  if (!rulesetId) return null;

  const characterRow = blocks.find((b) => b.block_type === "character");
  if (!characterRow) return null;
  const characterData = characterRow.data as unknown as CharacterBlockData;

  const inventoryRow = blocks.find((b) => b.block_type === "inventory");
  const inventoryData = inventoryRow ? (inventoryRow.data as unknown as InventoryBlockData) : undefined;
  const spellcastingRow = blocks.find((b) => b.block_type === "spellcasting");
  const spellcastingData = spellcastingRow ? (spellcastingRow.data as unknown as SpellcastingBlockData) : undefined;
  const resourcesRow = blocks.find((b) => b.block_type === "resources");
  const resourcesData = resourcesRow ? (resourcesRow.data as unknown as ResourcesBlockData) : undefined;

  const speciesKey = characterData.species?.kind === "rule" ? characterData.species.key : undefined;
  const backgroundKey = characterData.background?.kind === "rule" ? characterData.background.key : undefined;
  const classSelections = characterData.classes
    .filter((c) => c.class.kind === "rule" && c.class.key)
    .map((c) => ({
      key: (c.class as { kind: "rule"; key: string }).key,
      level: c.level,
      ...(c.subclass?.kind === "rule" && c.subclass.key ? { subclass: c.subclass.key } : {}),
    }));

  // V4-59 (ADR 0157) : la fiche magique posée sur un objet de base (Arme +1 sur une épée longue) se lit dans le même lot.
  const equipmentKeys = [
    ...new Set(
      (inventoryData?.items ?? []).flatMap((item) => {
        const r = itemRef(item);
        return [...(r?.kind === "rule" ? [r.key] : []), ...(item.magic?.kind === "rule" ? [item.magic.key] : [])];
      })
    ),
  ];
  // V4-59 : les sorts des parchemins, nommés avec l'équipement (« Parchemin de sort (Boule de feu) »).
  const sortsInscrits = (inventoryData?.items ?? []).flatMap((i) => (i.spell?.kind === "rule" ? [i.spell.key] : []));
  // AG-19 : les objets qui pointent vers une fiche du wiki (artéfacts), lus avec leur bloc « Objet équipable ».
  const artefactIds = (inventoryData?.items ?? [])
    .map(itemRef)
    .filter((r): r is { kind: "entity"; id: string } => r?.kind === "entity")
    .map((r) => r.id);
  // Le ruleset assemble et l'equipement ne dependent pas l'un de l'autre (V3.1-62, C3).
  const etatLu = etatDeJeu ? zRuntimeState.safeParse(etatDeJeu.state).data : undefined;
  const heures = etatLu?.practice?.hours ?? {};
  const [assembled, { armor: armorByKey, weapon: weaponByKey, weight: weightByKey, cost: costByKey, resources: resourcesByKey, magic: magicByKey, rares }, artefacts, ruleNames] = await Promise.all([
    assembleResolvedRuleset(
      supabase,
      rulesetId,
      { species: speciesKey, background: backgroundKey, classes: classSelections, choices: characterData.choices, heures, ...(characterData.gifts ? { dons: characterData.gifts } : {}) },
      locale
    ),
    resolveEquipmentData(supabase, rulesetId, equipmentKeys),
    artefactIds.length > 0 ? chargerArtefacts(supabase, artefactIds) : Promise.resolve({} as ArtefactsEquipables),
    // « Attaque — Épée longue », jamais « Attaque — longsword » : une lecture groupée de plus, en parallèle.
    equipmentKeys.length > 0 ? resolveRuleNames(supabase, rulesetId, locale, [...equipmentKeys, ...sortsInscrits]) : Promise.resolve(new Map<string, string>()),
  ]);
  const ruleNameByKey: Record<string, string> = Object.fromEntries(ruleNames);
  // V4-116 (G1, contenir) : un objet dont la fiche porte une contenance (`contain.lb`, Sac sans fond) garde son poids propre ;
  // ce que contient son contenant (même identifiant que l'objet) ne pèse pas, tant qu'il n'est pas surchargé.
  const contenances = contenancesDuSac(inventoryData?.items ?? [], magicByKey);
  const carriedWeight = poidsPorteAvecContenants(inventoryData?.items ?? [], weightByKey, inventoryData?.containers ?? [], contenances).total;
  // V4-97 : en solo, les porteurs à gages prennent leur part de la charge (leur Force). Une lecture de la scène, en solo seulement.
  const scene = campaign?.mode === "solo" && campaignId ? await getSceneState(supabase, campaignId) : null;
  const porteurs = forceDesPorteurs(scene?.gages?.[entityId] ?? []);

  const dexScore = characterData.abilities.base.dex;
  const catalogue = assembled.ruleset.competences;
  // V5-30 : d'où vient la magie de cette partie.
  const reglages = campaign ? parseTableSettings(campaign.table_settings) : null;
  const magie = reglages !== null && catalogue?.some((c) => c.roles?.includes("channeling")) === true && magieDuMonde(reglages.sources);
  // V5-51 : lu avec la campagne, aucune requête de plus.
  const harmonisation = harmonisationDeLaPartie(reglages?.harmonisation, catalogue !== undefined);
  // V5-37 : ce que le monde ferme à cette personne se lit comme une tare de plus.
  const dons = catalogue && magie && reglages ? donsDansCeMonde(catalogue, assembled.ruleset.dons ?? [], reglages.birth.channeling) : (assembled.ruleset.dons ?? []);
  const lecteur = catalogue ? lecteurDeCompetences(catalogue, heures, lectureSousDons(dons)) : null;
  // V5-34 : sa foi. Rien de plus à lire : la doctrine voyage avec la Faveur, dans l'état de jeu.
  const foi = catalogue && lecteur && reglages && foisDansLeJeu(reglages.sources) ? foiEnJeu(catalogue, { propres: lecteur.propres, foi: etatLu?.faith, dieux: reglages.gods, dons, appris: puitsInterieur(catalogue, lecteur, dons).length > 0 ? sortsAppris(spellcastingData?.known) : [] }) : null;
  const appris = sortsAppris(spellcastingData?.known);
  const prieres = magie && foi ? [...foi.prieres].filter((cle) => !appris.includes(cle)) : [];
  // V5-35 : son pacte. L'état de jeu en garde tout ; un sort appris ou déjà prêté par ses dieux reste le leur.
  const pacte = catalogue && lecteur && magie ? pacteEnJeu(catalogue, { propres: lecteur.propres, pacte: etatLu?.pact, siens: [...appris, ...prieres] }) : null;
  const pretes = [...prieres, ...(pacte?.prets ?? [])];
  // V5-21 : sans classe, l'esquive n'entre pas dans l'armure ; la fiche l'ajoute par-dessus.
  const dexMod = catalogue ? 0 : Math.floor((dexScore - 10) / 2);
  const equippedItems: EquippedItem[] = (inventoryData?.items ?? []).map((item) => {
    const ref = itemRef(item);
    const artefact = ref?.kind === "entity" ? artefacts[ref.id] : undefined;
    if (artefact) return effetsDeLObjet({ id: item.id, label: artefact.name, equipped: item.equipped ?? false, attuned: item.attuned ?? false }, harmonisation.limit === "none" ? { ...artefact.data, requires_attunement: false } : artefact.data);
    // V4-59 (ADR 0157) : la fiche qui dit ce que fait l'objet — la fiche magique posée sur sa base, sinon la sienne.
    const cleMagique = item.magic?.kind === "rule" ? item.magic.key : ref?.kind === "rule" ? ref.key : null;
    // V4-189 : en mithral, l'armure perd sa Force minimale et son désavantage en Discrétion.
    const armorBrute = ref?.kind === "rule" ? armorByKey[ref.key] : null;
    // V4-401 : la matière, la facture et les traits d'un objet assemblé changent ses chiffres.
    const armor = armorBrute ? armureDeLaLigne(armureSansGeneDuMithral(armorBrute, [cleMagique, ref?.kind === "rule" ? ref.key : null]), item) : null;
    // V4-111 (brique A5) : les charges d'un objet du ruleset (baguette), un compteur par objet du sac.
    const charges = cleMagique ? resourcesByKey[cleMagique] : null;
    const magie = cleMagique ? magicByKey[cleMagique] : null;
    const label = itemLabel(item, ruleNameByKey);
    const source = `item:${item.id}`;
    const assemble = objetAssemble(item, { source, label, arme: ref?.kind === "rule" ? (weaponByKey[ref.key] ?? null) : null, armure: armor !== null });
    // V5-51 : à `none`, aucun objet ne demande de lien.
    const lien = harmonisation.limit !== "none" && (charges?.requiresAttunement === true || magie?.requiresAttunement === true || assemble?.equipement.requiresAttunement === true);
    const { requiresAttunement: demandeUnLien, ...assembleSansLien } = assemble?.equipement ?? {};
    void demandeUnLien;
    return {
      key: item.id,
      label,
      equipped: item.equipped ?? false,
      modifiers: [
        // V4-184 : la rouille (Antennes de l'oxydeur) ôte sa pénalité à la CA qu'offre l'armure.
        ...(armor ? [armorAcModifier(item.corrosion ? { ...armor, base: armor.base - item.corrosion } : armor, dexMod, source, label)] : []),
        // V4-184 : et aux jets d'attaque de l'arme (« avec cette arme »).
        ...(item.corrosion && !armor ? [modificateurDeRouille(item.corrosion, source, label)] : []),
        // V4-59 : +1 à la CA, résistance au feu, +1 aux jets « avec cette arme » (couche 6, comptés si l'objet est actif).
        // V5-51 : un bonus de facture qui demande un niveau se départage au jet (`rollBonus`), une fois ce niveau jugé.
        ...(assemble?.modifiers ?? []).filter((m) => m.demande !== undefined),
        ...leMeilleurSeul([...(assemble?.modifiers ?? []).filter((m) => m.demande === undefined), ...(magie ? resolveDeclaredModifiers(magie.modifiers, source, label, 6) : [])], () => true),
      ],
      // V3.1-155 : la CA sans armure (Barbare, Moine) dépend de ce que le personnage porte.
      ...(armor ? { armorCategory: armor.category } : {}),
      ...(ref?.kind === "rule" && weaponByKey[ref.key] ? { weaponKey: ref.key } : {}),
      // V4-93 : Force minimale et Discrétion, lues par la fiche (rien n'est stocké).
      ...(armor?.strengthMinimum !== undefined ? { strengthMinimum: armor.strengthMinimum } : {}),
      ...(armor?.stealthDisadvantage ? { stealthDisadvantage: true } : {}),
      ...(charges && charges.resources.length > 0 ? { resources: charges.resources.map((r) => ({ ...r, key: cleChargesObjet(item.id, r.key) })) } : {}),
      // V4-402 : les sorts enclos et les déclencheurs de ses propriétés.
      ...assembleSansLien,
      ...(lien ? { requiresAttunement: true, attuned: item.attuned ?? false } : {}),
      // V4-197 (Carte stellaire) : un objet fabriqué tenu en main garde les sorts qu'il accorde.
      ...fabriqueTenu(item),
    };
  });
  // V4-411 : l'effet d'ensemble des panoplies, d'après les pièces portées.
  equippedItems.push(...objetsDesPanoplies(inventoryData?.items ?? []));

  // V3.1-116 : les choix accordés (lignages, dons, Compétent…), résolus avec
  // les réponses du personnage et ses sorts validés. Leurs effets remplacent
  // ceux de l'ancienne boucle pour les mêmes clés.
  const characterLevel = Math.max(1, classSelections.reduce((sum, c) => sum + c.level, 0));
  const classLevels = Object.fromEntries(classSelections.map((c) => [c.key, c.level]));
  // V3.1-49 : une expertise choisie ne vaut que sur une compétence maîtrisée par ailleurs.
  const autresAptitudes: ResolvedFeature[] = [
    ...Object.values(assembled.ruleset.features),
    ...assembled.remainingChoices.map((choice) => ({
      key: `choice:${choice.id}`,
      label: choice.label,
      source: "choice",
      modifiers: mapChosenSkillModifiers((characterData.choices[choice.id] as string[] | undefined) ?? [], choice.id, choice.label),
    })),
  ];
  const grantedChoices = await resolveCharacterChoices(supabase, rulesetId, assembled, characterData.choices, characterLevel, classLevels, autresAptitudes, spellbookKeys(spellcastingData));
  const grantedChoiceKeys = new Set(grantedChoices.open.map((c) => c.key));

  const choiceFeatures: Record<string, ResolvedFeature> = {};
  const choiceFeatureKeys: string[] = [];
  for (const choice of assembled.remainingChoices) {
    if (grantedChoiceKeys.has(choice.id)) continue;
    const chosen = (characterData.choices[choice.id] as string[] | undefined) ?? [];
    const key = `choice:${choice.id}`;
    choiceFeatures[key] = {
      key,
      label: choice.label,
      source: "choice",
      modifiers: mapChosenSkillModifiers(chosen, choice.id, choice.label),
    };
    choiceFeatureKeys.push(key);
  }
  for (const feature of grantedChoices.features) {
    choiceFeatures[feature.key] = feature;
    choiceFeatureKeys.push(feature.key);
  }
  const asiFeatures = buildAsiChoiceFeatures(characterData.choices, assembled.asiGrantedLevels, assembled.ruleset.classes);
  Object.assign(choiceFeatures, asiFeatures.features);
  choiceFeatureKeys.push(...asiFeatures.keys);

  const build: CharacterBuild = {
    species: speciesKey ?? "",
    classes: characterData.classes
      .filter((c) => c.class.kind === "rule" && c.class.key)
      .map((c) => ({
        key: (c.class as { kind: "rule"; key: string }).key,
        level: c.level,
        subclass: c.subclass?.kind === "rule" ? c.subclass.key : undefined,
        hpRolls: c.hp_rolls,
      })),
    abilities: { assigned: characterData.abilities.base },
    featureKeys: [...Object.keys(assembled.ruleset.features), ...choiceFeatureKeys],
    // V3.1-158 : un type de dégâts choisi (Affinité élémentaire) vise sa cible `damage.spell.{choice:…}`.
    choices: characterData.choices,
    ...(catalogue ? { heures } : {}),
  };

  // V4-94 (choix A) : un mal pris à son insu se lit avec son secret quand l'appelant mène la partie.
  const activeEffects = await avecLesSecrets(
    supabase,
    effectRows.flatMap((row) => {
      const e = effectFromRow(row, entityId);
      if (!e) console.error("Effet actif mal formé, ignoré sur la fiche", row.id);
      return e ? [e] : [];
    }),
  );
  // V4-197 (Voleur de sorts) : un sort volé est préparé tant que son effet dure (8 heures), comme un sort accordé.
  for (const cle of sortsVoles(activeEffects, "voleur")) {
    const key = `vol:${cle}`;
    choiceFeatures[key] = { key, label: "Sort volé", source: "choice", modifiers: [], spells: [{ key: cle, atLevel: 0, alwaysPrepared: true }] };
    build.featureKeys.push(key);
  }
  // V5-34 : sans dieu qui réponde, la foi aide à tenir bon contre la peur et les charmes.
  const fermete = foi && lecteur ? fermeteDeLaFoi(foi, lecteur.fond("will").level) : 0;
  if (fermete > 0) {
    choiceFeatures[FERMETE] = { key: FERMETE, label: foi!.nom, source: "choice", modifiers: [{ target: "save.wis", op: "add", value: fermete, source: FERMETE, label: foi!.nom, layer: 6, if: { op: "or", args: [{ op: "save_vs_condition", key: "frightened" }, { op: "save_vs_condition", key: "charmed" }] } }] };
    build.featureKeys.push(FERMETE);
  }
  // V4-167 (ADR 0164) : sous Forme sauvage, le profil de la bête (FOR, DEX, CON, CA, vitesses, sens) en couche 7.
  const formeLue = await lireFormePortee(supabase, entity.world_id, activeEffects, locale);
  // V4-197 (Radiance lunaire) : une règle obtenue qui porte `wild_shape.radiant` double chaque attaque de la forme d'une jumelle radiante.
  const radiante = build.featureKeys.some((k) => (assembled.ruleset.features[k]?.modifiers ?? []).some((m) => m.target === "wild_shape.radiant"));
  const formeSauvage = formeLue && radiante ? { ...formeLue, armes: avecLesJumellesRadiantes(formeLue.armes, "(radiants)") } : formeLue;
  const epuisement = etatLu?.exhaustion ?? 0;
  const ficheSansEpuisement = characterSheet(
    build,
    // V3.1-115 : plafond de caracteristique et charge lus dans les regles du ruleset.
    {
      classes: assembled.ruleset.classes,
      features: { ...assembled.ruleset.features, ...choiceFeatures },
      characterRules: assembled.ruleset.characterRules,
      harmonisation,
      ...(catalogue ? { competences: catalogue, dons, ...(magie ? { magieDuMonde: true as const } : {}) } : {}),
      // V4-90 : les outils choisis (Doué, historique au choix) comptent avec les maîtrises fixes ; V4-345 : ceux qu'on lui a appris en jeu aussi.
      proficiencyKeys: [...assembled.proficiencies.map((p) => p.key), ...grantedChoices.tools.map((t) => t.key), ...(scene?.etudes?.[entityId]?.outils ?? [])],
    },
    equippedItems,
    [...activeEffectsForSheet(activeEffects, entityId), ...(formeSauvage ? [effetDuProfil(formeSauvage)] : []), ...(options?.receivedAuras ?? [])],
    carriedWeight,
    porteurs
  );
  // V4-118 (H9) : l'échelle de l'Épuisement vient de sa fiche dans le ruleset (une variante peut la changer) ;
  // lue seulement quand le personnage est épuisé (définitions gardées 5 minutes en mémoire, `definitionsDEtats.ts`).
  const echelleDEpuisement = epuisement > 0 ? (await definitionsDEtatsDuRuleset(supabase, rulesetId)).exhaustion?.levels : undefined;
  const sheet = appliquerLEpuisement(ficheSansEpuisement, epuisement, echelleDEpuisement);

  const hitDiceTotals: Record<string, number> = {};
  for (const cl of build.classes) {
    const hitDie = assembled.ruleset.classes[cl.key]?.hitDie;
    if (!hitDie) continue;
    const dieKey = `d${hitDie}`;
    hitDiceTotals[dieKey] = (hitDiceTotals[dieKey] ?? 0) + cl.level;
  }

  return {
    entityId,
    entityName: entity.name,
    worldId: entity.world_id,
    campaignId,
    ...(echelleDEpuisement ? { echelleDEpuisement } : {}),
    characterData,
    characterBlockRow: characterRow,
    inventoryBlockRow: inventoryRow ?? null,
    inventoryData,
    // V5-34, V5-35 : ce que ses dieux ou sa puissance lui prêtent se lance comme un sort connu, et ne s'écrit jamais sur la page.
    spellcastingData: pretes.length > 0 ? { ...(spellcastingData ?? { __v: 1 as const, sources: [], prepared: [], slot_override: null }), known: [...(spellcastingData?.known ?? []), ...pretes.map((key) => ({ ref: { kind: "rule" as const, key }, origin: ORIGINE_PRIERE }))] } : spellcastingData,
    spellcastingBlockRow: spellcastingRow ?? null,
    resourcesData,
    rulesetId,
    sheet,
    weaponByKey,
    objetsMagiques: magicByKey,
    raresParCle: rares,
    ruleNameByKey,
    poidsParCle: weightByKey,
    contenances,
    costByKey,
    hitDiceTotals,
    harmonisation,
    openChoices: grantedChoices.open,
    resolveChoicesWith: (choices) => resolveCharacterChoices(supabase, rulesetId, assembled, choices, characterLevel, classLevels, autresAptitudes, spellbookKeys(spellcastingData)),
    remainingChoices: assembled.remainingChoices,
    ...(speciesKey ? { speciesKey } : {}),
    ...(catalogue ? { competences: { catalogue, lecteur: lecteur!, dons, ...(foi ? { foi } : {}), ...(pacte ? { pacte } : {}), langues: heuresDesLangues(heures), ...(magie ? { magie: { recettes: heuresDesRecettes(heures) } } : {}) }, ...(reglages?.aging === false ? { sansVieillesse: true as const } : {}) } : {}),
    ...(scene ? { jourDeJeu: scene.time.day } : {}),
    activeEffects,
    formeSauvage,
    languages: [...new Set([...assembled.languages.map((l) => l.key), ...grantedChoices.languages.map((l) => l.key)])],
  };
}

export interface RuntimeStateView {
  state: RuntimeState;
  hpMax: number;
  hitDiceTotals: Record<string, number>;
}

/**
 * `entity_runtime_state` par defaut vaut `hp.current = 0` (V1-B3, aucune
 * ligne = etat zero) — correct pour un compteur jamais touche, faux pour
 * des PV : une fiche jamais ouverte afficherait "0/11". Sans ligne existante,
 * initialise PV au maximum et des de vie au complet, une seule fois,
 * jamais journalise (`sessionId: null`, acteur `system`) — ce n'est pas une
 * action du joueur, juste la valeur de depart.
 */
export async function getOrInitializeRuntimeState(
  supabase: TypedClient,
  ctx: CharacterActionContext,
  options: { persist: boolean }
): Promise<RuntimeStateView> {
  const existingRow = await getRuntimeStateRow(supabase, ctx.entityId, ctx.campaignId);
  if (existingRow) {
    return { state: zRuntimeState.parse(existingRow.state), hpMax: ctx.sheet.hitPoints.max, hitDiceTotals: ctx.hitDiceTotals };
  }
  const initialPatch: RuntimeStatePatch = { hp: { current: ctx.sheet.hitPoints.max, temp: 0 }, hit_dice: ctx.hitDiceTotals };
  // V3.1-108 : seul qui peut editer la fiche ecrit son etat (RLS). Un
  // lecteur voit la meme valeur de depart, calculee sans etre enregistree.
  if (!options.persist) {
    return { state: mergeRuntimeState(defaultRuntimeState(), initialPatch), hpMax: ctx.sheet.hitPoints.max, hitDiceTotals: ctx.hitDiceTotals };
  }
  const state = await applyRuntimeStateChange(supabase, {
    entityId: ctx.entityId,
    campaignId: ctx.campaignId,
    patch: initialPatch,
    note: "Initialisation de l'etat de jeu",
    sessionId: null,
    actor: "system",
  });
  return { state, hpMax: ctx.sheet.hitPoints.max, hitDiceTotals: ctx.hitDiceTotals };
}

/**
 * Ecrit un jet dans `dice_rolls` (hors campagne : jet d'essai, non
 * enregistre — specs/module-joueur-et-solo.md n'existe qu'en V3, mais le
 * meme principe s'applique deja a la fiche jouable seule). Ouvre/reutilise
 * la session courante de la campagne (aucune gestion de seance ailleurs,
 * cf. services/sessions.ts).
 */
export async function recordRoll(
  supabase: TypedClient,
  campaignId: string | null,
  roll: { expression: string; ast: unknown; context: Record<string, number>; result: number; detail: unknown; attribution: DiceRollAttribution }
): Promise<void> {
  if (!campaignId) return;
  const sessionId = await getOrOpenSessionForCampaign(supabase, campaignId);
  await insertDiceRoll(supabase, {
    sessionId,
    campaignId,
    expression: roll.expression,
    ast: roll.ast as Json,
    context: roll.context as unknown as Json,
    result: roll.result,
    detail: roll.detail as Json,
    // Boutons d'action de la fiche (attaque/degats) : toujours publics —
    // le "jet cache" (V2-M11) n'existe que depuis le volet de lancer de
    // des, jamais depuis ce chemin plus ancien.
    visibilityLevel: "public",
    rolledBy: "player",
    attribution: roll.attribution,
  });
}

/** V5-51 : le jet d'activation d'un objet, lancé et journalisé par le serveur. */
export async function reussirLActivation(supabase: TypedClient, p: { ctx: Pick<CharacterActionContext, "campaignId" | "entityId" | "entityName">; epreuve: EpreuveDActivation; objet: string }): Promise<boolean> {
  const jet = resolveCheckRoll({ modifier: p.epreuve.bonus, advantage: "normal" }, serverRng);
  await recordRoll(supabase, p.ctx.campaignId, {
    expression: jet.expression,
    ast: jet.ast,
    context: { mod: p.epreuve.bonus },
    result: jet.total,
    attribution: { entityId: p.ctx.entityId, kind: "check", naturalD20: naturalD20FromTrace(jet.trace) },
    detail: { who: p.ctx.entityName, what: `Activer ${p.objet} : ${p.epreuve.competence} (DD ${p.epreuve.dc})`, trace: jet.trace },
  });
  return jet.total >= p.epreuve.dc;
}

export type ActionErrorReason = "not_found" | "item_not_found" | "not_a_weapon" | "not_a_spellcaster";

export interface WeaponRollOutcome {
  weaponLabel: string;
  attack?: AttackRollResult;
  damage?: DamageRollResult;
  /** V4-107 : les dégâts en plus d'un autre type (Marque du chasseur : force), lancés à part, un par type. */
  extraDamage?: { damageType: string; roll: DamageRollResult }[];
  recorded: boolean;
}

/** V4-107 : lance et journalise les dégâts à part d'un autre type que le jet (un jet par type). */
async function lancerLesDegatsAPart(
  supabase: TypedClient,
  p: { campaignId: string | null; entityId: string; who: string; what: string; dice: readonly BonusDie[]; critical: boolean },
): Promise<{ damageType: string; roll: DamageRollResult }[]> {
  if (p.dice.length === 0) return [];
  const parts = resolveTypedBonusDice(p.dice, p.critical, serverRng);
  for (const part of parts) {
    await recordRoll(supabase, p.campaignId, {
      expression: part.roll.expression,
      ast: part.roll.ast,
      context: {},
      result: part.roll.total,
      attribution: { entityId: p.entityId, kind: "damage" },
      detail: { who: p.who, what: `${p.what} (${p.dice.find((d) => d.damageType === part.damageType)?.label ?? part.damageType})`, trace: part.roll.trace, damageType: part.damageType, critical: p.critical },
    });
  }
  return parts;
}


/**
 * V4-167 (ADR 0164) — l'arme d'un jet : un objet équipé du sac, ou, sous Forme
 * sauvage, une attaque de la bête (`forme:<action>`). Sous forme, les armes du
 * sac ne se tiennent plus : seules celles de la bête répondent.
 *
 * V4-172 : sous Arts martiaux (le dé posé sur la fiche, sans armure ni
 * bouclier, et seulement des armes de Moine en main), une arme de Moine prend
 * le dé et la Dextérité, et la frappe à mains nues (`unarmed`) devient une
 * arme : son dé, ses dégâts de force avec Frappes renforcées. Hors Arts
 * martiaux, la frappe à mains nues se joue aussi comme une arme : 1 + Force,
 * sans dé (`frappeSansArtsMartiaux`).
 */
export function armeDuPersonnage(ctx: Parameters<typeof armeTenue>[0] & Partial<Pick<CharacterActionContext, "competences">>, id: string): ReturnType<typeof armeTenue> {
  const tenue = armeTenue(ctx, id);
  if ("error" in tenue || !ctx.competences) return tenue;
  const item = ctx.inventoryData?.items.find((i) => i.id === id);
  const ref = item ? itemRef(item) : null;
  return { ...tenue, weapon: avecSaCompetence(ctx, tenue.weapon, ref?.kind === "rule" ? ref.key : null) };
}

/** V5-21 : sans classe, l'arme dit quelle compétence la manie (sans arme du sac, celle des mains nues) ; avec une classe, elle reste telle quelle. */
export function avecSaCompetence(ctx: Partial<Pick<CharacterActionContext, "competences">>, weapon: WeaponData, weaponKey: string | null): WeaponData {
  const key = ctx.competences?.lecteur.arme(weaponKey).key;
  return key ? { ...weapon, properties: [...weapon.properties, proprieteDeCompetence(key)] } : weapon;
}

/** La frappe à mains nues de cette fiche ; sans classe, par sa compétence de mains nues. */
export function mainsNuesDe(ctx: Pick<CharacterActionContext, "sheet"> & Partial<Pick<CharacterActionContext, "competences">>): UnarmedStrike {
  const key = ctx.competences?.lecteur.arme(null).key;
  const { abilityMod, proficiencyBonus } = nombresDeLArme(ctx.sheet, "str", key ? [proprieteDeCompetence(key)] : []);
  return unarmedStrike({ strMod: abilityMod, proficiencyBonus });
}

function armeTenue(ctx: Pick<CharacterActionContext, "inventoryData" | "weaponByKey" | "ruleNameByKey" | "formeSauvage" | "sheet"> & Partial<Pick<CharacterActionContext, "activeEffects">>, id: string): { label: string; weapon: WeaponData } | { error: "item_not_found" | "not_a_weapon" } {
  if (ctx.formeSauvage) {
    const arme = ctx.formeSauvage.armes.find((a) => a.id === id);
    return arme ? { label: `${arme.label} (${ctx.formeSauvage.name})`, weapon: arme.weapon } : { error: "not_a_weapon" };
  }
  const de = deDArtsMartiaux(ctx);
  // V4-195 (Modification d'apparence) : une arme naturelle frappe de son dé et de son type, sauf si les Arts martiaux font mieux.
  const naturelle = ctx.sheet.armeNaturelle;
  if (id === UNARMED_ACTION_ID && naturelle && (de === null || de < naturelle.faces)) return { label: `Frappe à mains nues (${naturelle.label})`, weapon: frappeAvecArmeNaturelle(naturelle, ctx.sheet.spellcasting?.ability) };
  if (id === UNARMED_ACTION_ID) return { label: "Frappe à mains nues", weapon: de !== null ? frappeDuMoine(de, ctx.sheet.empoweredStrikes === true) : frappeSansArtsMartiaux() };
  // V4-189 : une arme improvisée (« je lui fracasse une chaise »), ou une arme à distance qui frappe au contact.
  if (id === IMPROVISED_ACTION_ID) return { label: "Arme improvisée", weapon: armeImprovisee() };
  if (id.startsWith(PREFIXE_IMPROVISEE)) {
    const tenue = ctx.inventoryData?.items.find((i) => i.id === id.slice(PREFIXE_IMPROVISEE.length));
    if (!tenue) return { error: "item_not_found" };
    // Au contact, elle ne se lance pas : ni Lancer ni portée.
    const { range: _portee, ...auContact } = armeImprovisee();
    void _portee;
    return { label: `${itemLabel(tenue, ctx.ruleNameByKey)} (arme improvisée)`, weapon: { ...auContact, properties: [PROPRIETE_IMPROVISEE] } };
  }
  // V4-197 : une arme que donne une règle (Lames psychiques), sans objet du sac.
  if (estArmeDAptitude(id)) {
    const donnee = armeDAptitude(ctx.sheet.features, id);
    return donnee ? { label: donnee.label, weapon: donnee.weapon } : { error: "not_a_weapon" };
  }
  const item = ctx.inventoryData?.items.find((i) => i.id === id);
  if (!item) return { error: "item_not_found" };
  const ref = itemRef(item);
  const weapon = armeDuSac(ctx.weaponByKey, item);
  if (!weapon) return { error: "not_a_weapon" };
  // V4-137 : l'arme de pacte porte `pact` (le Charisme, Frappe occulte) et le type de dégâts choisi.
  // V4-195 (Crosse des druides) : un gourdin ou un bâton prend le dé du sort et la caractéristique d'incantation.
  const liee = sousLaCrosse(avecLePacte(weapon, armeDePacteLiee(ctx.activeEffects ?? [], id)), ref!.kind === "rule" ? ref!.key : "", ctx.sheet.armeDeSort, ctx.sheet.spellcasting?.ability);
  return { label: itemLabel(item, ctx.ruleNameByKey), weapon: de !== null ? sousArtsMartiaux(liee, de) : liee };
}

/** V4-195 — la frappe à mains nues se joue comme une arme (un dé) : sous Arts martiaux, ou avec une arme naturelle (Modification d'apparence). */
export function mainsNuesEnArme(ctx: Pick<CharacterActionContext, "inventoryData" | "weaponByKey" | "sheet">): boolean {
  return deDArtsMartiaux(ctx) !== null || ctx.sheet.armeNaturelle !== undefined;
}

/** V4-172 — le dé d'Arts martiaux qui vaut maintenant : posé sur la fiche, et seulement des armes de Moine équipées. */
export function deDArtsMartiaux(ctx: Pick<CharacterActionContext, "inventoryData" | "weaponByKey" | "sheet">): number | null {
  const de = ctx.sheet.martialArtsDie;
  if (de === undefined) return null;
  const tenues = (ctx.inventoryData?.items ?? []).flatMap((i) => {
    if (!i.equipped) return [];
    const w = armeDuSac(ctx.weaponByKey, i);
    return w ? [w] : [];
  });
  return artsMartiauxPermis(tenues) ? de : null;
}


/** Jet d'attaque d'une arme equipee (V1-B5). Le serveur relance la fiche derivee, jamais confiance en un modificateur envoye par le client. */
export async function rollWeaponAttack(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string | null;
    itemId: string;
    advantage: AdvantageState;
    /** V4-130 (Coup brutal) : l'attaquant renonce à tout avantage, celui de sa fiche compris (Témérité). */
    renonceALAvantage?: boolean;
    locale: Locale;
    /**
     * V3.1-163 : une attaque de la fiche, sans cible — les réactions automatiques du personnage sur son propre jet
     * (Chance), appliquées avant l'enregistrement. Fournie par la route de la fiche seulement : le jet ciblé a sa fenêtre.
     */
    adjust?: (ctx: CharacterActionContext, attack: AttackRollResult, critRange: number) => Promise<AttackRollResult>;
    /** V4-106 (E7) : les faits du jet ciblé (allié au contact de la cible, états de la cible), pour ses modificateurs en situation. */
    faits?: FaitsDuJet;
    /** V4-159 : le d20 de la table (`rngDeLaTable`) ; absent, le hasard du serveur. */
    rng?: Rng;
    /** V4-195 (Coup au but) : la caractéristique imposée par le sort (celle d'incantation), au lieu de la Force ou de la Dextérité. */
    caracImposee?: Ability;
  }
): Promise<WeaponRollOutcome | { error: ActionErrorReason }> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return { error: "not_found" };

  const tenue = armeDuPersonnage(ctx, params.itemId);
  if ("error" in tenue) return tenue;
  const weapon = tenue.weapon;

  const ability = params.caracImposee ?? weaponAttackAbility(weapon.properties, weapon.isRanged, ctx.sheet.abilities.str.mod, ctx.sheet.abilities.dex.mod, ctx.sheet.abilities.cha.mod, modsDeLaFiche(ctx.sheet.abilities));
  const { abilityMod, proficiencyBonus } = nombresDeLArme(ctx.sheet, ability, weapon.properties);
  // V3.1-156 (ADR 0074) : bonus, dés de bonus, avantage et plage de critique donnés par les règles du personnage.
  // V4-130 : avec la caractéristique de l'attaque (Témérité : l'avantage aux attaques de Force).
  const extra = rollBonus(ctx.sheet, { roll: "attack", kind: "weapon", properties: weaponRollProperties(weapon), ability, item: `item:${params.itemId}`, ...(params.faits ? { faits: params.faits } : {}) });
  // Decision de perimetre (V1-B5) : aucune maitrise d'arme n'est modelisee
  // par classe aujourd'hui (seulement competences/JS, cf. sheet.ts) — le
  // bonus de maitrise est toujours applique aux attaques d'arme.
  // V4-189 : une arme improvisée se manie sans maîtrise.
  const maitrise = maitriseDeLArme(weapon);
  const lance = resolveAttackRoll(
    {
      abilityMod,
      proficiencyBonus,
      proficient: maitrise,
      advantage: sansAvantageSi(combineAdvantage(params.advantage, extra.rollState), params.renonceALAvantage === true),
      bonus: extra.value,
      bonusDice: extra.dice,
      critRange: extra.critRange,
    },
    params.rng ?? serverRng
  );
  const attack = params.adjust && params.campaignId ? await params.adjust(ctx, lance, extra.critRange) : lance;

  await recordRoll(supabase, params.campaignId, {
    expression: attack.expression,
    ast: attack.ast,
    context: { mod: abilityMod + (maitrise ? proficiencyBonus : 0) + extra.value },
    result: attack.total,
    attribution: { entityId: ctx.entityId, kind: "attack", naturalD20: naturalD20FromTrace(attack.trace) },
    detail: {
      who: ctx.entityName,
      what: `Attaque — ${tenue.label}`,
      trace: attack.trace,
      isCritical: attack.isCritical,
      isCriticalFail: attack.isCriticalFail,
      advantage: params.advantage,
    },
  });

  return { weaponLabel: tenue.label, attack, recorded: params.campaignId !== null };
}

/** Jet de degats d'une arme equipee — `critical` vient du jet d'attaque precedent (l'appelant le sait deja). */
export async function rollWeaponDamage(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string | null;
    itemId: string;
    critical: boolean;
    versatile: boolean;
    locale: Locale;
    /** L'attaque en plus d'une arme Légère : le modificateur ne s'ajoute que s'il est négatif, ou avec Combat à deux armes. */
    lightExtra?: boolean;
    /** V4-107 (B5) : les faits du jet ciblé (les marques posées sur la cible), pour ses modificateurs en situation (Marque du chasseur). */
    faits?: FaitsDuJet;
    /** V4-159 : les dés de l'arme saisis à la table (`rngDeLaTable`) ; les dés à part (Marque du chasseur) restent au serveur. */
    rng?: Rng;
    /** V4-195 (Coup au but) : la caractéristique imposée par le sort (celle d'incantation), au lieu de la Force ou de la Dextérité. */
    caracImposee?: Ability;
  }
): Promise<WeaponRollOutcome | { error: ActionErrorReason }> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return { error: "not_found" };

  const tenue = armeDuPersonnage(ctx, params.itemId);
  if ("error" in tenue) return tenue;
  const weapon = tenue.weapon;

  const formula = (params.versatile && weapon.versatileDamageDice) || weapon.damageDice;
  const ability = params.caracImposee ?? weaponAttackAbility(weapon.properties, weapon.isRanged, ctx.sheet.abilities.str.mod, ctx.sheet.abilities.dex.mod, ctx.sheet.abilities.cha.mod, modsDeLaFiche(ctx.sheet.abilities));
  const modCarac = nombresDeLArme(ctx.sheet, ability, weapon.properties).abilityMod;
  // V4-197 : la seconde lame (arme d'aptitude) ajoute son modificateur, à la différence d'une arme Légère.
  const abilityMod = params.lightExtra ? lightExtraDamageMod(modCarac, lightExtraAddsAbility(ctx.sheet) || estArmeDAptitude(params.itemId)) : modCarac;
  // V3.1-156 (ADR 0074) : la Rage (`damage.weapon.str`), un bonus de dégâts d'arme, des dés de bonus.
  // ADR 0119 : une arme Polyvalente lancée à deux mains est « tenue à deux mains » (Armes à deux mains).
  const properties = weaponRollProperties(weapon, { twoHanded: params.versatile && weapon.versatileDamageDice !== null });
  const extra = rollBonus(ctx.sheet, { roll: "damage", kind: "weapon", ability, properties, item: `item:${params.itemId}`, ...(weapon.damageType ? { damageType: weapon.damageType } : {}), ...(params.faits ? { faits: params.faits } : {}) });
  // V4-107 : un dé d'un autre type (la force de la Marque du chasseur) se lance à part.
  const des = separerDesTypes(extra.dice, weapon.damageType ?? undefined);

  const damage = resolveDamageRoll({ formula, abilityMod, bonus: extra.value, bonusDice: des.avecLeJet, critical: params.critical, dieMin: extra.dieMin }, params.rng ?? serverRng);

  await recordRoll(supabase, params.campaignId, {
    expression: damage.expression,
    ast: damage.ast,
    context: { mod: abilityMod + extra.value },
    result: damage.total,
    attribution: { entityId: ctx.entityId, kind: "damage" },
    detail: {
      who: ctx.entityName,
      what: `Dégâts — ${tenue.label}${params.lightExtra ? " (attaque en plus)" : ""}`,
      trace: damage.trace,
      damageType: weapon.damageType,
      critical: params.critical,
    },
  });

  const extraDamage = await lancerLesDegatsAPart(supabase, { campaignId: params.campaignId, entityId: ctx.entityId, who: ctx.entityName, what: `Dégâts — ${tenue.label}`, dice: des.aPart, critical: params.critical });

  return { weaponLabel: tenue.label, damage, ...(extraDamage.length > 0 ? { extraDamage } : {}), recorded: params.campaignId !== null };
}

export interface CastSpellOutcome {
  slotLevelConsumed: number;
  remainingSlots: number;
  damage?: DamageRollResult;
  /** V4-107 : les dégâts en plus d'un autre type (la force de la Marque du chasseur), lancés à part. */
  extraDamage?: { damageType: string; roll: DamageRollResult }[];
  /** V3.1-24 : présent seulement pour un sort de concentration — la concentration posée, et celle qu'elle a remplacée (rompue) s'il y en avait une. */
  concentration?: { current: Concentration; broken: Concentration | null };
  /** V4-129 : lancé sans emplacement par une aptitude (Maîtrise des sorts, Sorts de prédilection, Initié à la magie). */
  freeCast?: boolean;
  /**
   * V4-129 — Surcharge : les dégâts étaient au maximum ; `backlash`, le contrecoup nécrotique que le
   * lanceur subit juste après (ignore Résistance et Immunité), absent la première fois depuis le repos long.
   */
  overchannel?: { backlash: DamageRollResult | null };
  /** V4-133 — Mémoire magique : le d4 lancé pour l'emplacement ; `gratuit`, il n'a pas été dépensé. */
  spellRecall?: { gratuit: boolean; fait: string };
  /**
   * V4-134 — la Métamagie payée : les options, les points dépensés, l'option offerte par l'Apothéose
   * arcanique, les dés relancés par Sort renforcé, le type d'énergie de Sort transmuté. Ce qui joue hors
   * du lancer (Prudent, Intensifié, Ciblé, Subtil, Distant, Jumelé, Accéléré) revient à l'appelant.
   */
  metamagie?: { ids: MetamagieId[]; points: number; gratuite: MetamagieId | null; ignorees?: MetamagieId[]; relances?: number; damageType?: string };
  /** V4-147 : le lanceur se téléporte (Foulée brumeuse) : portée, lieu vu ou décrit, compagnons, nom du sort et du lanceur. */
  teleport?: { range_m: number; to: "seen" | "described"; companions: number; nom: string; lanceur: string };
  /** V4-120 : les effets résolus par l'exécuteur pour les cibles de `jeu` (sauvegardes, dégâts figés, effets qui durent). */
  /** V4-118 (H4) : `reserve`, la réserve de dégâts lancée (total, plafond, parts par défaut), pour la faire répartir à la table. */
  jeu?: { effects: ResolvedEffect[]; applied: ActiveDurableEffect[]; reserve?: ReserveDeDegats };
  /** V4-171 : lancé par l'Intervention divine (sans emplacement) ; `souhait` : Souhait, au niveau 20. */
  interventionDivine?: { souhait: boolean };
  /** V4-171 : les listes du sort (Incantation puissante améliorée : un sort mineur de clerc). */
  lists?: string[];
  /** V4-171 (Guérisseur béni) : les PV que le lanceur regagne s'il a soigné une autre créature que lui ; à l'appelant de l'appliquer. */
  guerisseurBeni?: number;
}

/** V4-120 — les cibles que l'exécuteur résout pour `castSpell` (le solo), avec leurs nombres. */
export type CiblesDuJeu = readonly { id: string; etat: TriggerActorState }[];

/** V4-120 — les acteurs de l'exécuteur : les cibles, et le lanceur, qui peut être l'une d'elles (pris dans sa propre zone). */
export function avecLeLanceur(cibles: CiblesDuJeu, casterId: string, numbers: Readonly<Record<string, number>>): Record<string, TriggerActorState> {
  const actors: Record<string, TriggerActorState> = Object.fromEntries(cibles.map((c) => [c.id, c.etat]));
  const soi = actors[casterId];
  actors[casterId] = soi ? { ...soi, numbers: { ...soi.numbers, ...numbers } } : { conditions: [], features: [], numbers };
  return actors;
}

/** V5-32 — quand la magie vient du monde, le DD et l'attaque sont ceux des compétences que ce sort engage ; sinon, la fiche telle quelle. */
export function avecLesNombresDuSort(ctx: CharacterActionContext, sort: SortDuRuleset | null): CharacterActionContext {
  const c = ctx.competences;
  if (!c?.magie || !sort) return ctx;
  const skills = c.foi?.prieres.has(sort.cle) ? [c.foi.cle] : c.pacte?.prets.has(sort.cle) ? [c.pacte.cle] : recetteDuSort(c.catalogue, sort).skills;
  return { ...ctx, sheet: { ...ctx.sheet, spellcasting: { ability: "wis", slots: {}, ...nombresDeLaRecette(c.lecteur, skills) } } };
}

/** V4-134 — le refus d'une Métamagie demandée (option inconnue, inapplicable, une de trop, faute de points). */
export type MetamagicRefusal = { error: "metamagic_refused"; refus: RefusMetamagie };

/** Jet d'attaque de sort (retour utilisateur, boutons d'action des sorts — meme motif que `rollWeaponAttack`) : 1d20 + `sheet.spellcasting.attackBonus`, deja la somme caracteristique+maitrise (V1-B1) — jamais recompose ici. */
export async function rollSpellAttack(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string | null;
    spellKey: string;
    advantage: AdvantageState;
    locale: Locale;
    /**
     * V4-59 (ADR 0157) : lancé depuis un objet, que le service des objets a déjà contrôlé — le sort n'a pas à être
     * connu, et le bonus fixe de l'objet (Parchemin : selon le niveau) remplace celui du personnage. Jamais lu d'une route.
     */
    depuisObjet?: { attackBonus?: number };
    /** V4-159 : le d20 de la table (`rngDeLaTable`) ; absent, le hasard du serveur. */
    rng?: Rng;
    /** V4-173 : les faits du jet ciblé (les marques posées sur la cible : Chasseur précis), pour ses modificateurs en situation. */
    faits?: FaitsDuJet;
  }
): Promise<{ attack: AttackRollResult; recorded: boolean } | { error: ActionErrorReason }> {
  const lu = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!lu) return { error: "not_found" };
  if (!params.depuisObjet && !canCastSpell(lu.spellcastingData?.known, lu.sheet.grantedSpells, params.spellKey)) {
    return { error: "item_not_found" };
  }
  // V5-32 : chaque sort a ses nombres quand la magie vient du monde ; la fiche du sort se lit alors ici aussi.
  const ctx = lu.competences?.magie ? avecLesNombresDuSort(await surPlace(supabase, lu, { campaignId: params.campaignId }), lireLeSort(params.spellKey, (await resolveEntryBlocksInRuleset(supabase, lu.rulesetId, params.spellKey))?.blocksByType)) : lu;
  const bonusDeBase = params.depuisObjet?.attackBonus ?? ctx.sheet.spellcasting?.attackBonus;
  if (bonusDeBase === undefined) return { error: "not_a_spellcaster" };

  const extra = rollBonus(ctx.sheet, { roll: "attack", kind: "spell", ...(params.faits ? { faits: params.faits } : {}) });
  const attack = resolveAttackRoll(
    {
      abilityMod: bonusDeBase,
      proficiencyBonus: 0,
      proficient: false,
      advantage: combineAdvantage(params.advantage, extra.rollState),
      bonus: extra.value,
      bonusDice: extra.dice,
      critRange: extra.critRange,
    },
    params.rng ?? serverRng
  );

  await recordRoll(supabase, params.campaignId, {
    expression: attack.expression,
    ast: attack.ast,
    context: { mod: bonusDeBase + extra.value },
    result: attack.total,
    attribution: { entityId: ctx.entityId, kind: "spell", naturalD20: naturalD20FromTrace(attack.trace) },
    detail: {
      who: ctx.entityName,
      what: `Attaque de sort — ${params.spellKey}`,
      trace: attack.trace,
      isCritical: attack.isCritical,
      isCriticalFail: attack.isCriticalFail,
      advantage: params.advantage,
      spellKey: params.spellKey,
    },
  });

  return { attack, recorded: params.campaignId !== null };
}

/**
 * Lance un sort connu : decompte l'emplacement du niveau choisi et, si le
 * sort porte une formule de degats (bloc `effects`, mise a l'echelle par
 * `scaling` — V1-A1), la lance. `critical` vient du jet d'attaque de sort
 * precedent (`rollSpellAttack` ci-dessus, meme motif que
 * `rollWeaponDamage`/`critical`) — seuls les sorts a attaque en ont un,
 * jamais applique a un sort a sauvegarde (regle 2024 : un coup critique ne
 * touche que les jets d'attaque).
 */
export async function castSpell(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string | null;
    spellKey: string;
    slotLevel: number;
    critical: boolean;
    actorUserId: string;
    locale: Locale;
    /** V3.1-105 : `false` pour une attaque de sort ratée — l'emplacement est dépensé, aucun dé de dégâts n'est lancé. Vrai par défaut. */
    rollDamage?: boolean;
    /**
     * V3.1-196 (ADR 0098) : lancé par l'effet gratuit d'une aptitude (`cast_spell` `free`) :
     * le sort n'a pas à être connu, aucun emplacement n'est dépensé. Jamais lu d'une entrée
     * de route : seul le service des activations le passe.
     */
    free?: boolean;
    /** V3.2-213 : le type de dégâts choisi au lancer (Orbe chromatique), quand la fiche en laisse le choix. */
    damageType?: string;
    /** V4-114 : la variante choisie au lancer quand ce n'est pas une énergie (l'ordre d'Injonction). */
    variant?: string;
    /** V4-197 (Sorts psychiques) : tous les dégâts du sort dans ce type, si une aptitude du lanceur le permet pour ce sort (sinon ignoré). */
    convertirEn?: string;
    /**
     * V4-129 : le lancer gratuit d'une aptitude (`grantedSpells[].freeCast`). `auto` (défaut) : pris quand
     * le sort y a droit à ce niveau ; `never` : l'emplacement se dépense (le joueur garde l'usage) ;
     * `only` (bouton « Sans emplacement » de la table) : refusé s'il ne reste aucun lancer gratuit.
     */
    freeCastMode?: "auto" | "never" | "only";
    /** V4-129 : Surcharge demandée ; refusée en silence si le sort n'y a pas droit (`overchannel` absent du résultat). */
    overchannel?: boolean;
    /** V4-195 (Lueur d'espoir) : la cible du soin reçoit le maximum ; ses dés de soin valent leur maximum. */
    cibleSoigneeAuMax?: boolean;
    /** V4-195 (Couteau de glace) : la sauvegarde qui s'étend autour de la cible se joue à part (`eclatsDuSort`), pas ici. */
    sansEclats?: boolean;
    /** V4-134 : les options de Métamagie demandées, et l'énergie visée par Sort transmuté ; refusées avant tout dé. */
    metamagie?: { ids: readonly MetamagieId[]; transmuteEn?: string; souple?: boolean };
    /** V4-134 (Compagnon draconique) : Convocation de dragon sans Concentration (1 minute) ; ignoré sans l'aptitude. */
    sansConcentration?: boolean;
    /** V4-107 (B5) : les faits d'une attaque de sort qui a touché (les marques posées sur la cible : Marque du chasseur). */
    faits?: FaitsDuJet;
    /**
     * V4-110 (Maître des ombres) : lit la lumière à la place du lanceur, toutes sources comprises
     * (`lumiereDuLanceurEnPlace`, combatPerception). Absent : `lumiereDuLanceur` (sans les lumières des autres).
     * Appelé seulement quand un lancer gratuit dépend de la lumière.
     */
    lireLumiere?: (ctx: CharacterActionContext) => Promise<"bright" | "dim" | "dark" | null>;
    /**
     * V4-120 : les cibles que l'exécuteur résout (le solo) — leurs nombres (`save.*`, `ac`) et ce que leurs états
     * font à leur sauvegarde ; `casterId`, l'identifiant du lanceur dans les effets (`self`) ; `saveDc`, le DD d'une
     * aptitude ou d'un objet qui l'emporte sur celui du personnage. Absent : les dés seuls (la table).
     */
    /** V4-118 (H4) : `repartition`, la consigne de la phrase du solo pour une réserve de dégâts (« tout sur le chef »). */
    jeu?: { casterId: string; saveDc?: number; cibles: CiblesDuJeu | ((metamagiePayee: readonly MetamagieId[]) => CiblesDuJeu); repartition?: Repartition };
    /** V4-159 : les dés de la formule principale saisis à la table (`rngDeLaTable`) ; le reste se lance au serveur. */
    rngDegats?: Rng;
    /**
     * V4-171 — Intervention divine (Clerc 10) : un sort de clerc du 5e niveau ou moins, pas une réaction, préparé ou
     * non, lancé à son niveau sans emplacement ni composante matérielle ; la ressource est usée (2d4 crans pour Souhait).
     */
    interventionDivine?: boolean;
  }
): Promise<CastSpellOutcome | MetamagicRefusal | { error: ActionErrorReason | "no_slot_available" | "no_free_cast" | "item_not_mastered" | "wild_shape_no_spell" | "wild_shape_costly_material" | "mouth_not_free" | "armor_untrained" | RefusIntervention }> {
  const lu = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!lu) return { error: "not_found" };
  // V4-171 : l'Intervention divine lance un sort de clerc même non préparé ; elle est vérifiée plus bas, sur la fiche du sort.
  if (!params.free && !params.interventionDivine && !canCastSpell(lu.spellcastingData?.known, lu.sheet.grantedSpells, params.spellKey)) {
    return { error: "item_not_found" };
  }
  // V5-32 : une magie du monde se paie en points, avant d'arriver ici (`payerEnPoints`) ; sans paiement, rien ne part, pas même un sort de niveau 0.
  if (lu.competences?.magie && !params.free && !lu.sheet.grantedSpells.some((g) => g.key === params.spellKey)) return { error: "no_slot_available" };

  // Sort mineur (retour utilisateur, V2-G1 suite) : `slotLevel: 0` ne
  // consomme jamais d'emplacement (regle 2024, toujours disponible) — ni
  // verification de disponibilite, ni decompte d'etat d'execution, seul le
  // jet de degats eventuel (identique a un sort normal) s'applique plus bas.
  // Un sort gratuit (V3.1-196) se traite comme un sort mineur pour l'emplacement : rien n'est dépensé.
  // V3.1-199 : la fiche résolue, version maison comprise (concentration, dégâts, montée en puissance).
  const resolved = await resolveEntryBlocksInRuleset(supabase, lu.rulesetId, params.spellKey);
  // V4-166 : le nom dans la langue de l'écran (« Foulée brumeuse »), pour le journal, la concentration et
  // l'annonce de téléportation : `resolved.name` est le nom source anglais d'une fiche du SRD. Coût (QUOTAS) :
  // la résolution d'une puce, seulement hors de l'anglais.
  const nomTraduit = params.locale === "en" ? null : ((await resolveRuleNames(supabase, lu.rulesetId, params.locale, [params.spellKey])).get(params.spellKey) ?? null);
  const nomAffiche = nomTraduit ?? resolved?.name ?? params.spellKey;
  const casting = resolved ? zSpellCastingBlockData.safeParse(resolved.blocksByType.get("spell_casting")) : null;
  const niveauDuSort = casting?.success ? casting.data.level : params.slotLevel;
  const ctx = lu.competences?.magie ? avecLesNombresDuSort(await surPlace(supabase, lu, { campaignId: params.campaignId }), lireLeSort(params.spellKey, resolved?.blocksByType)) : lu;
  // V4-171 — Intervention divine : vérifiée avant tout dé et toute dépense ; le sort part à son niveau, sans emplacement.
  let intervention: { souhait: boolean; usesAvant: number } | null = null;
  if (params.interventionDivine) {
    if (!casting?.success) return { error: "item_not_found" };
    const etat = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
    const usesAvant = etat.resources[RESSOURCE_INTERVENTION] ?? 0;
    const permise = interventionPermise({
      aptitude: ctx.sheet.features.some((f) => f.key === INTERVENTION_DIVINE),
      supreme: ctx.sheet.features.some((f) => f.key === INTERVENTION_DIVINE_SUPREME),
      disponible: usesAvant < 1,
      cle: params.spellKey,
      niveauDuSort: casting.data.level,
      listes: casting.data.classes,
      reaction: casting.data.casting_time.unit === "reaction",
    });
    if (!permise.ok) return { error: permise.reason };
    intervention = { souhait: permise.souhait, usesAvant };
  }
  // V4-167 (ADR 0164) : sous Forme sauvage, aucun sort, sauf Sorts de bête (niveau 18) sans composante coûteuse.
  // Un sort lancé par l'effet d'une aptitude (`free`) n'est pas « lancé par le druide » sous forme : il passe.
  // V4-197 (Sorts du Cercle de la Lune) : un sort accordé « aussi sous Forme sauvage » passe.
  if (ctx.formeSauvage && !params.free && !ctx.sheet.grantedSpells.some((g) => g.key === params.spellKey && g.inWildShape)) {
    const permis = sortPermisSousForme({
      sortsDeBete: ctx.sheet.features.some((f) => f.key === SORTS_DE_BETE),
      materielCouteux: casting?.success ? composanteCouteuse(casting.data.material) !== null : false,
    });
    if (!permis.ok) return { error: permis.reason };
  }
  // V4-93 : une armure portée sans formation interdit de lancer des sorts ; un sort que lance l'effet d'une aptitude passe.
  if (ctx.sheet.armureSansFormation && !params.free) return { error: "armor_untrained" };
  // V4-129 : un sort accordé avec un lancer gratuit (Maîtrise des sorts, Sorts de prédilection), à son niveau.
  // Une lecture de l'état de jeu de plus, seulement pour un sort qui a un lancer gratuit.
  const accorde = ctx.sheet.grantedSpells.find((g) => g.key === params.spellKey && g.freeCast);
  const runtimeAvant = params.free || !accorde ? null : await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const gratuit = runtimeAvant
    ? lancerSansEmplacement({
        accorde,
        utilises: runtimeAvant.resources[freeCastKey(params.spellKey, accorde?.freeCast)] ?? 0,
        niveauDuSort,
        niveauEmplacement: params.slotLevel,
        emplacementDemande: params.freeCastMode === "never",
        maitrise: ctx.sheet.reperes?.proficiency ?? ctx.sheet.proficiencyBonus,
        // V4-110 (Maître des ombres) : la lumière à sa place, lue seulement quand le lancer gratuit en dépend.
        ...(accorde?.freeCast?.in_lighting ? { lumiere: params.lireLumiere ? await params.lireLumiere(ctx) : await lumiereDuLanceur(supabase, { campaignId: params.campaignId, ctx }) } : {}),
      })
    : { gratuit: false, ressource: null };
  if (params.freeCastMode === "only" && !params.free && !gratuit.gratuit) return { error: "no_free_cast" };
  // V5-51 : sans classes, le sort qu'un objet enferme ne répond pas à qui ne connaît ni les Arcanes ni son élément.
  if (accorde?.epreuve && (gratuit.gratuit || niveauDuSort === 0) && !(await reussirLActivation(supabase, { ctx, epreuve: accorde.epreuve, objet: accorde.label }))) {
    if (runtimeAvant && gratuit.ressource) {
      const patch = { resources: { ...runtimeAvant.resources, [gratuit.ressource]: (runtimeAvant.resources[gratuit.ressource] ?? 0) + 1 } };
      await applyRuntimeStateChange(supabase, { entityId: params.entityId, campaignId: params.campaignId, patch, note: `${accorde.label} n'a pas répondu`, actor: "player", actorUserId: params.actorUserId });
    }
    return { error: "item_not_mastered" };
  }
  // V4-134 — la Métamagie : connue, applicable, permise et payable, avant tout dé et tout emplacement.
  const metamagie = await lireMetamagie(supabase, { ctx, params, resolved, casting: casting?.success ? casting.data : null });
  if (metamagie && "error" in metamagie) return metamagie;
  // V4-143 (Silence) : aucune composante verbale depuis une zone de silence, sauf Sort subtil.
  // V4-197 (Sorts psychiques) : un Enchantement ou une Illusion de la liste se lance sans composante verbale ni somatique.
  const sortVu = { classLists: casting?.success ? casting.data.classes : [], school: casting?.success ? casting.data.school : null, cle: params.spellKey };
  const verbal = casting?.success ? casting.data.components.includes("V") && !sansComposanteVerbale(ctx.sheet.features, sortVu) : false;
  if (verbal && params.campaignId && !(params.metamagie?.ids ?? []).includes("subtle") && (await lanceurSousSilence(supabase, { campaignId: params.campaignId, entityId: params.entityId, callerIsGm: false }))) {
    return { error: "mouth_not_free" };
  }
  // V4-197 (Orateur animal) : un sort accordé seulement en rituel ne dépense jamais d'emplacement.
  const rituelSeul = ctx.sheet.grantedSpells.some((g) => g.key === params.spellKey && g.ritualOnly);
  const isCantrip = params.slotLevel === 0 || params.free === true || gratuit.gratuit || intervention !== null || rituelSeul;
  let used = 0;
  let state: Awaited<ReturnType<typeof getEntityRuntimeState>> | null = null;
  // V3.1-113 (ADR 0045) : un emplacement ordinaire d'abord ; sinon, la réserve
  // de pacte si elle est de ce niveau. Les deux ne se mélangent jamais.
  let pool: "slots" | "pact" = "slots";
  if (!isCantrip) {
    state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
    used = state.spell_slots_used[String(params.slotLevel)] ?? 0;
    const pact = ctx.sheet.spellcasting?.pactSlots;
    if (used < availableSlotsAt(ctx, params.slotLevel)) pool = "slots";
    else if (pact && pact.slotLevel === params.slotLevel && state.pact_slots_used < pact.count) pool = "pact";
    else return { error: "no_slot_available" };
  }

  let damage: DamageRollResult | undefined;
  /** V4-171 : le sort a rendu des points de vie (Guérisseur béni). */
  let soigne = false;
  let extraDamage: { damageType: string; roll: DamageRollResult }[] = [];
  // V3.1-24 : un sort de concentration la pose. `spell_casting.concentration`
  // est lu avec les blocs deja charges pour les degats — aucune lecture de plus.
  let concentrationToStart: Concentration | null = null;
  // V4-129 — Surcharge : un sort de magicien à dégâts, emplacement 1 à 5 ; le compteur depuis le repos long.
  let surcharge: { usagesAvant: number } | null = null;
  // V4-120 : ce que l'exécuteur a résolu pour les cibles que l'appelant a passées (le solo).
  let jeu: CastSpellOutcome["jeu"];
  if (resolved) {
    const libre = params.sansConcentration === true && sansConcentrationPermise({ spellKey: params.spellKey, aptitudes: ctx.sheet.features.map((f) => f.key), modifiers: ctx.sheet.features.flatMap((f) => f.modifiers ?? []) });
    // V4-195 (Malédiction) : lancé à un emplacement assez haut, chaque effet de concentration du sort s'en passe.
    const effetsDuSort = (resolved.blocksByType.get("effects") as EffectsBlockData | undefined)?.durable_effects ?? [];
    const sansConcentrationAuNiveau = effetsDuSort.some((d) => d.concentration) && effetsDuSort.every((d) => !d.concentration || (d.no_concentration_from_slot !== undefined && params.slotLevel >= d.no_concentration_from_slot));
    if (casting?.success && casting.data.concentration && !libre && !sansConcentrationAuNiveau) {
      concentrationToStart = { spell_key: params.spellKey, label: nomAffiche };
    }
    const scalingData = resolved.blocksByType.get("scaling");
    const effectsData = resolved.blocksByType.get("effects") as EffectsBlockData | undefined;
    // V4-55 : la formule principale de la charge d'effets v2 (celle d'un échec, de la touche, du soin).
    const summary = spellSummary(effectsData);
    const baseFormula = summary.formula ?? undefined;
    // V4-120 : la charge montée au niveau du lancer, l'énergie choisie ou transmutée (V4-134), puis l'exécuteur unique.
    const transmute = metamagie?.damageType ?? params.damageType ?? params.variant;
    // V4-197 (Sorts psychiques) : tous ses dégâts dans le type demandé, seulement si une aptitude le permet pour ce sort.
    const inflige = effectsData !== undefined && JSON.stringify(effectsData).includes('"deal_damage"');
    const conversion = params.convertirEn && typesDeConversion(ctx.sheet.features, { ...sortVu, inflige }).includes(params.convertirEn) ? params.convertirEn : null;
    const charge = effectsData ? chargeDuSort({ effects: params.sansEclats ? sansEclats(effectsData) : effectsData, scaling: scalingData === undefined ? undefined : (scalingData as unknown as ScalingBlockData), level: niveauDeMontee(scalingData as unknown as ScalingBlockData | undefined, params.slotLevel, ctx.sheet.prerequisiteFacts.level), damageType: transmute ?? null, convertirEn: conversion }) : null;
    const estAttaque = charge?.effects[0]?.action === "attack";
    // V4-151 : un sort sans formule (Mot de pouvoir étourdissant) passe aussi par l'exécuteur quand l'appelant joue ses cibles.
    if (charge && (baseFormula || params.jeu) && (params.rollDamage !== false || params.jeu)) {
      // V4-129 (Évocation améliorée) : l'école du sort, pour `damage.spell.school.<école>`.
      const school = casting?.success ? casting.data.school : undefined;
      // V3.2-117 : le « MOD » d'un soin du SRD est le modificateur de la caractéristique d'incantation.
      const spellMod = ctx.sheet.spellcasting ? ctx.sheet.abilities[ctx.sheet.spellcasting.ability].mod : 0;
      const sortDeMagicien = (ctx.spellcastingData?.known ?? []).some((k) => k.ref.kind === "rule" && k.ref.key === params.spellKey) || ctx.sheet.grantedSpells.some((g) => g.key === params.spellKey);
      if (
        params.overchannel &&
        params.rollDamage !== false &&
        surchargePermise({ actif: ctx.sheet.features.some((f) => f.key === OVERCHANNEL), sortDeMagicien, aDesDegats: summary.genre === "attack" || summary.genre === "save" || summary.genre === "damage", niveauEmplacement: params.slotLevel })
      ) {
        const etat = runtimeAvant ?? (await getEntityRuntimeState(supabase, params.entityId, params.campaignId));
        surcharge = { usagesAvant: etat.resources[OVERCHANNEL_RESOURCE] ?? 0 };
      }
      const nomDuSort = `Sort — ${nomAffiche}`;
      const aEnregistrer: { roll: DamageRollResult; bonus: number }[] = [];
      let desAPart: readonly BonusDie[] = [];
      // Le lanceur de dés de l'exécuteur : la formule principale (rang 0) prend les bonus de la fiche, la Surcharge
      // et le Sort renforcé, comme avant ; un autre montant du sort (une autre énergie) se lance tel quel.
      const lancer = (formule: FormulaNode, info: SharedDiceInfo): number => {
        const texte = formatFormulaNode(formule);
        // V4-171 (Domaine de la Vie) : un soin lancé par un emplacement rend 2 + son niveau de plus ; Guérison suprême met ses dés au maximum.
        const soin = info.action === "heal";
        const disciple = soin ? bonusDeDisciple(ctx.sheet.healing, { niveauEmplacement: params.slotLevel, emplacementDepense: !isCantrip }) : 0;
        const soinAuMax = soin && (ctx.sheet.healing.maxDice || params.cibleSoigneeAuMax === true);
        if (soin) soigne = true;
        if (info.index > 0) {
          const autre = resolveDamageRoll({ formula: texte, critical: info.critical, bonus: disciple, refs: { [SPELL_MOD_REF]: spellMod }, ...(soinAuMax ? { maximize: true } : {}) }, serverRng);
          aEnregistrer.push({ roll: autre, bonus: 0 });
          return autre.total;
        }
        // V3.1-156 (ADR 0074) : l'Affinité élémentaire (`damage.spell.<type>`), un bonus de dégâts de sort, des dés de bonus.
        const damageType = info.damageType ?? conversion ?? transmute ?? summary.damageType;
        const extra = rollBonus(ctx.sheet, { roll: "damage", kind: "spell", spellKey: params.spellKey, ...(damageType ? { damageType } : {}), ...(school ? { school } : {}), ...(niveauDuSort === 0 ? { cantrip: true, ...(casting?.success ? { lists: casting.data.classes } : {}) } : {}), ...(params.faits ? { faits: params.faits } : {}) });
        // V4-107 : un dé d'un autre type (la force de la Marque du chasseur) se lance à part.
        const desDuSort = separerDesTypes(extra.dice, damageType);
        desAPart = desDuSort.aPart;
        // V4-136 : Vigueur fiélonne (le dé au maximum). V4-118 (H2) : Décharge déchirante est une donnée (`damage.spell.key.{choice:…}`), dans `extra`.
        const maximum = surcharge !== null || vigueurFielonne(ctx.characterData.choices, params.spellKey, gratuit.gratuit) || soinAuMax;
        const entreeDegats = { formula: texte, bonus: extra.value + disciple, bonusDice: desDuSort.avecLeJet, critical: info.critical, refs: { [SPELL_MOD_REF]: spellMod }, ...(maximum ? { maximize: true } : {}) };
        let principal: DamageRollResult;
        // V4-134 (Sort renforcé) : les dés les plus faibles, au plus le modificateur de Charisme, relancés une fois ; le nouveau résultat s'impose.
        if (metamagie?.ids.includes("empowered") && !maximum) {
          const enregistre = rngEnregistreur(params.rngDegats ?? serverRng);
          const premier = resolveDamageRoll(entreeDegats, enregistre);
          const relancer = relancesRenforcees(enregistre.des, ctx.sheet.abilities.cha.mod);
          principal = relancer.length > 0 ? resolveDamageRoll(entreeDegats, rngRejoue(enregistre.des, new Set(relancer), serverRng)) : premier;
          metamagie.relances = relancer.length;
        } else {
          principal = resolveDamageRoll(entreeDegats, params.rngDegats ?? serverRng);
        }
        damage = principal;
        aEnregistrer.push({ roll: principal, bonus: extra.value + disciple });
        return principal.total;
      };
      const casterId = params.jeu?.casterId ?? ctx.entityId;
      // V4-134 : Sort prudent et Sort intensifié changent les cibles ; l'appelant les règle d'après la Métamagie payée.
      const ciblesDuJeu: CiblesDuJeu = typeof params.jeu?.cibles === "function" ? params.jeu.cibles(metamagie?.ids ?? []) : (params.jeu?.cibles ?? []);
      // V4-192 : `spell_ability_mod`, le même nombre sous le nom que lisent les activations de la table (`actorNumbersFor`).
      // V4-197 (Briseur de sorts) : la maîtrise en plus au test du sort marqué (Dissipation de la magie), lu par `check_bonus`.
      const auTest = maitriseAuTestDuSort(ctx.sheet.features.flatMap((f) => f.modifiers), params.spellKey, ctx.sheet.proficiencyBonus);
      const numbers: Record<string, number> = { "slot.level": params.slotLevel, [SPELL_MOD_REF]: spellMod + auTest, spell_ability_mod: spellMod };
      const dd = params.jeu?.saveDc ?? ctx.sheet.spellcasting?.saveDc;
      if (dd !== undefined) numbers.spell_save_dc = dd;
      if (ctx.sheet.spellcasting) numbers.spell_attack_bonus = ctx.sheet.spellcasting.attackBonus;
      // V4-195 (Repli expéditif) : la Vitesse en mètres du plan, même nom qu'à la table (`actorNumbersFor`), pour la Pointe au lancer.
      numbers.speed = feetToPlanMetres(ctx.sheet.speed.value);
      const joue = runEffectList({
        parUnSort: true,
        effects: charge.effects,
        durableEffects: charge.durable_effects,
        actorId: casterId,
        targetIds: ciblesDuJeu.map((c) => c.id),
        ctx: { actors: avecLeLanceur(ciblesDuJeu, casterId, numbers) },
        originId: `spell:${params.spellKey}`,
        currentTurn: null,
        round: null,
        rng: serverRng,
        locale: params.locale,
        sharedDice: lancer,
        ...(params.jeu?.repartition ? { repartition: params.jeu.repartition } : {}),
        // L'attaque de sort est le jet du personnage (`rollSpellAttack`) ; `rollDamage` dit si ses dégâts se lancent.
        ...(estAttaque ? { attackVerdict: { hit: params.rollDamage === false ? null : true, critical: params.critical } } : {}),
      });
      if (!joue.ok) console.error("Sort injouable par l'exécuteur", params.spellKey, joue.reason, joue.detail);
      else if (params.jeu) jeu = { effects: joue.effects, applied: joue.applied, ...(joue.reserve ? { reserve: joue.reserve } : {}) };
      for (const { roll, bonus } of aEnregistrer) {
        await recordRoll(supabase, params.campaignId, {
          expression: roll.expression,
          ast: roll.ast,
          context: bonus !== 0 ? { mod: bonus } : {},
          result: roll.total,
          // Les dégâts d'un sort comptent comme des dégâts (record), l'attaque de sort comme un sort (ADR 0079).
          attribution: { entityId: ctx.entityId, kind: "damage" },
          detail: {
            who: ctx.entityName,
            // V3.1-144 : le nom traduit, jamais la clé (« Sort — Flamme sacrée », pas « Sort — sacred-flame »). `resolved` l'a déjà.
            what: nomDuSort,
            trace: roll.trace,
            spellKey: params.spellKey,
            slotLevel: params.slotLevel,
          },
        });
      }
      if (damage) extraDamage = await lancerLesDegatsAPart(supabase, { campaignId: params.campaignId, entityId: ctx.entityId, who: ctx.entityName, what: nomDuSort, dice: desAPart, critical: params.critical });
    }
  }

  // V4-133 — Mémoire magique : un emplacement du 1er au 4e niveau, 1d4 du serveur ; égal au niveau, il n'est pas dépensé.
  const souvenir = !isCantrip && state ? memoireMagique(ctx.characterData.choices, params.slotLevel, serverRng) : null;
  if (!isCantrip && state && !souvenir?.gratuit) {
    const sessionId = params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null;
    await applyRuntimeStateChange(supabase, {
      entityId: params.entityId,
      campaignId: params.campaignId,
      patch:
        pool === "pact"
          ? { pact_slots_used: state.pact_slots_used + 1 }
          : { spell_slots_used: { ...state.spell_slots_used, [String(params.slotLevel)]: used + 1 } },
      note: `Sort ${nomAffiche} lancé (${pool === "pact" ? "emplacement de pacte" : "emplacement"} niveau ${params.slotLevel})`,
      sessionId,
      actor: "player",
      actorUserId: params.actorUserId,
    });
  }

  // V4-129 : l'usage gratuit compté (Sorts de prédilection), et le compteur de la Surcharge, avec son contrecoup.
  // V4-134 : les points de sorcellerie de la Métamagie.
  let overchannel: CastSpellOutcome["overchannel"];
  const pointsMetamagie = metamagie?.points ?? 0;
  if (gratuit.ressource || surcharge || pointsMetamagie > 0 || intervention) {
    const etat = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
    const resources = { ...etat.resources };
    // V4-171 : Intervention divine usée ; un cran rendu par repos long (2d4 après Souhait).
    if (intervention) resources[RESSOURCE_INTERVENTION] = intervention.usesAvant + usureDeLIntervention(intervention.souhait, serverRng);
    if (gratuit.ressource) resources[gratuit.ressource] = (resources[gratuit.ressource] ?? 0) + 1;
    if (surcharge) resources[OVERCHANNEL_RESOURCE] = surcharge.usagesAvant + 1;
    if (pointsMetamagie > 0) resources[SORCERY_POINTS] = (resources[SORCERY_POINTS] ?? 0) + pointsMetamagie;
    await applyRuntimeStateChange(supabase, {
      entityId: params.entityId,
      campaignId: params.campaignId,
      patch: { resources },
      note: [
        gratuit.ressource ? `Sort ${nomAffiche} lancé sans emplacement` : null,
        intervention ? `Intervention divine : ${nomAffiche}${intervention.souhait ? " (Souhait : plusieurs repos longs avant la prochaine)" : ""}` : null,
        surcharge ? `Surcharge magique (${surcharge.usagesAvant + 1}e depuis le repos long)` : null,
        pointsMetamagie > 0 ? `Métamagie (${metamagie?.ids.join(", ")}) : ${pointsMetamagie} point(s) de sorcellerie` : null,
      ]
        .filter((n) => n !== null)
        .join(" ; "),
      sessionId: params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null,
      actor: "player",
      actorUserId: params.actorUserId,
    });
  }
  if (surcharge) {
    const des = contrecoupSurcharge(surcharge.usagesAvant, params.slotLevel);
    let backlash: DamageRollResult | null = null;
    if (des) {
      backlash = resolveDamageRoll({ formula: `${des.count}d${des.faces}`, critical: false }, serverRng);
      await recordRoll(supabase, params.campaignId, {
        expression: backlash.expression,
        ast: backlash.ast,
        context: {},
        result: backlash.total,
        attribution: { entityId: ctx.entityId, kind: "damage" },
        detail: { who: ctx.entityName, what: "Surcharge magique — contrecoup nécrotique", trace: backlash.trace, spellKey: params.spellKey, slotLevel: params.slotLevel },
      });
    }
    overchannel = { backlash };
  }

  let concentration: CastSpellOutcome["concentration"];
  if (concentrationToStart) {
    // Le seul chemin qui change une concentration (`setConcentration`) : la
    // precedente est remplacee et rendue comme rompue (V3.1-130 s'y branchera).
    const change = await setConcentration(supabase, {
      entityId: params.entityId,
      campaignId: params.campaignId,
      incoming: concentrationToStart,
      actorUserId: params.actorUserId,
    });
    if (change.next) concentration = { current: change.next, broken: change.broken };
  }

  const depense = souvenir?.gratuit ? 0 : 1;
  const remainingSlots = isCantrip || !state
    ? 0
    : pool === "pact"
      ? (ctx.sheet.spellcasting?.pactSlots?.count ?? 0) - state.pact_slots_used - depense
      : availableSlotsAt(ctx, params.slotLevel) - used - depense;
  // V4-134 (Apothéose arcanique) : l'option offerte est datée du tour, une seule par tour.
  if (metamagie?.gratuite && params.campaignId) await daterPourLeTour(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, cles: [APOTHEOSE_ONCE], callerIsGm: false });
  // V4-147 : un sort de téléportation (Foulée brumeuse) le dit à l'appelant ; la route de la table l'annonce (`annonceDeTeleportation`).
  const tp = resolved ? spellSummary(resolved.blocksByType.get("effects") as EffectsBlockData | undefined).teleport : null;
  return {
    ...(tp ? { teleport: { ...tp, nom: nomAffiche, lanceur: ctx.entityName } } : {}),
    slotLevelConsumed: params.slotLevel,
    remainingSlots,
    damage,
    ...(extraDamage.length > 0 ? { extraDamage } : {}),
    concentration,
    ...(gratuit.gratuit ? { freeCast: true } : {}),
    ...(overchannel ? { overchannel } : {}),
    ...(souvenir ? { spellRecall: souvenir } : {}),
    ...(metamagie && (metamagie.ids.length > 0 || (metamagie.ignorees?.length ?? 0) > 0) ? { metamagie } : {}),
    ...(jeu ? { jeu } : {}),
    ...(intervention ? { interventionDivine: { souhait: intervention.souhait } } : {}),
    ...(casting?.success ? { lists: casting.data.classes } : {}),
    // V4-171 (Guérisseur béni) : ce que le lanceur regagne s'il a soigné autrui ; l'appelant, qui connaît les cibles, l'applique.
    ...(soigne && soinDuGuerisseurBeni(ctx.sheet.healing, { niveauEmplacement: params.slotLevel, emplacementDepense: !isCantrip, autruiSoigne: true }) > 0
      ? { guerisseurBeni: soinDuGuerisseurBeni(ctx.sheet.healing, { niveauEmplacement: params.slotLevel, emplacementDepense: !isCantrip, autruiSoigne: true }) }
      : {}),
  };
}

/** V4-134 — la clé du compte de tour de l'Apothéose arcanique (une option offerte par tour). */
const APOTHEOSE_ONCE = "apotheose-arcanique";

/**
 * V4-134 — valide la Métamagie demandée pour un lancer : options choisies par
 * l'ensorceleur, applicables au sort, pas plus d'une (deux sous la Sorcellerie
 * incarnée), et assez de points. Rien demandé : null, aucune lecture.
 * Coût : l'état de jeu (une lecture), le compte de tour avec l'Apothéose.
 */
async function lireMetamagie(
  supabase: TypedClient,
  p: {
    ctx: CharacterActionContext;
    params: { entityId: string; campaignId: string | null; spellKey: string; metamagie?: { ids: readonly MetamagieId[]; transmuteEn?: string; souple?: boolean } };
    resolved: Awaited<ReturnType<typeof resolveEntryBlocksInRuleset>>;
    casting: SpellCastingBlockData | null;
  }
): Promise<{ ids: MetamagieId[]; points: number; gratuite: MetamagieId | null; ignorees?: MetamagieId[]; relances?: number; damageType?: string } | MetamagicRefusal | null> {
  const nommees = p.params.metamagie?.ids ?? [];
  if (nommees.length === 0) return null;
  if (!p.casting) return { error: "metamagic_refused", refus: { ok: false, raison: "inapplicable", id: nommees[0]! } };
  const summary = spellSummary(p.resolved?.blocksByType.get("effects") as EffectsBlockData | undefined);
  const faits = faitsDuSort({ spellKey: p.params.spellKey, casting: p.casting, summary });
  // Le solo (`souple`) lit des mots de la phrase : une option qui ne s'applique pas à ce sort est écartée et dite, pas refusée.
  const demandees = p.params.metamagie?.souple ? nommees.filter((id) => metamagieApplicable(id, faits)) : [...nommees];
  const ignorees = nommees.filter((id) => !demandees.includes(id));
  if (demandees.length === 0) return { ids: [], points: 0, gratuite: null, ignorees };
  const etat = await getEntityRuntimeState(supabase, p.params.entityId, p.params.campaignId);
  const max = p.ctx.sheet.resources.find((r) => r.key === SORCERY_POINTS)?.max ?? 0;
  const innee = p.ctx.activeEffects.some((e) => e.effectId === INNATE_SORCERY_EFFECT);
  const aApotheose = innee && p.ctx.sheet.features.some((f) => f.key === ARCANE_APOTHEOSIS);
  const apotheoseDisponible =
    aApotheose && (p.params.campaignId === null || (await activationLimitAllows(supabase, { campaignId: p.params.campaignId, actor: { entityId: p.params.entityId }, key: APOTHEOSE_ONCE, per: "turn", callerIsGm: false })));
  const v = validerMetamagie({
    demandees,
    connues: metamagiesConnues(p.ctx.characterData.choices),
    faits,
    innee,
    incarnee: p.ctx.sheet.features.some((f) => f.key === SORCERY_INCARNATE),
    points: Math.max(0, max - (etat.resources[SORCERY_POINTS] ?? 0)),
    apotheoseDisponible,
  });
  if (!v.ok) return { error: "metamagic_refused", refus: v };
  const vers = p.params.metamagie?.transmuteEn;
  const transmute = v.ids.includes("transmuted") && vers && (TYPES_TRANSMUTABLES as readonly string[]).includes(vers) ? vers : undefined;
  return { ids: v.ids, points: v.points, gratuite: v.gratuite, ...(ignorees.length > 0 ? { ignorees } : {}), ...(transmute ? { damageType: transmute } : {}) };
}

/**
 * V3.1-105 — ce qu'un sort dit de lui-même avant d'être lancé : sa sauvegarde
 * (caractéristique, effet d'une réussite) et s'il porte une formule. Lu avant
 * `castSpell` pour refuser un « sort à sauvegarde » qui n'en déclare pas, sans
 * dépenser d'emplacement.
 */
export async function readSpellMechanics(
  supabase: TypedClient,
  params: { rulesetId: string; spellKey: string }
): Promise<{ save: { ability: string; effectOnSuccess?: string; advantageIfFighting?: true; successIfFighting?: true; successIfBears?: string } | null; hasFormula: boolean; target: EffectTarget | null; repeatSave: boolean; level?: number; school?: string; push?: SpellSummary["push"]; genre?: SpellSummary["genre"]; healFull?: boolean; lists?: string[]; orders?: SpellSummary["orders"] } | null> {
  // V3.1-199 : la fiche RÉSOLUE (surcharges de la variante comprises) — sinon la version maison
  // d'un sort (Injonction, sa sauvegarde ajoutée par le formulaire) était ignorée.
  const resolved = await resolveEntryBlocksInRuleset(supabase, params.rulesetId, params.spellKey);
  if (!resolved) return null;
  const summary = spellSummary(resolved.blocksByType.get("effects") as EffectsBlockData | undefined);
  return {
    save: summary.save ? { ability: summary.save.ability, effectOnSuccess: summary.save.half ? "half" : "none", ...(summary.save.advantageIfFighting ? { advantageIfFighting: true as const } : {}), ...(summary.save.successIfFighting ? { successIfFighting: true as const } : {}), ...(summary.save.successIfBears ? { successIfBears: summary.save.successIfBears } : {}) } : null,
    hasFormula: summary.formula !== null,
    // V3.1-110/111 : qui l'effet peut viser (`isValidTarget`) ; V4-55 : le filtre de la charge, et les états qu'elle impose.
    target: summary.filter || summary.conditions.length > 0 ? { ...(summary.filter ?? {}), ...(summary.conditions.length > 0 ? { immune_conditions_block: summary.conditions } : {}) } : null,
    // V3.2-118 : la cible refait sa sauvegarde à la fin de chacun de ses tours.
    repeatSave: summary.repeatSave,
    // V4-113 (C11) : la cible poussée ou attirée sur un échec (Vague tonnante).
    ...(summary.push ? { push: summary.push } : {}),
    // V4-151 : le genre (un mot de pouvoir) et le soin de tous les points de vie.
    genre: summary.genre,
    ...(summary.healFull ? { healFull: true } : {}),
    // V4-114 (C18) : les ordres que le sort peut imposer, un par variante (Injonction).
    ...(summary.orders.length > 0 ? { orders: summary.orders } : {}),
    // V4-129 : le niveau et l'école (Sort mineur appuyé, Façonneur de sorts).
    ...spellLevelAndSchool(resolved.blocksByType.get("spell_casting")),
  };
}

function spellLevelAndSchool(raw: unknown): { level?: number; school?: string; lists?: string[] } {
  const lu = zSpellCastingBlockData.safeParse(raw);
  // V4-171 : ses listes (Incantation puissante améliorée : un sort mineur DE CLERC).
  return lu.success ? { level: lu.data.level, school: lu.data.school, lists: lu.data.classes } : {};
}

/** V3.1-110 (ADR 0044) : qui le sort peut viser, et les états qu'il impose (une immunité protège) ; V4-107 : le filtre commun entier. */
type EffectTarget = TargetRestriction;

/** `sheet.spellcasting.slots` est deja le resultat combine (characterSheet(), V1-B1) : rien a recombiner ici. */
export function availableSlotsAt(ctx: CharacterActionContext, slotLevel: number): number {
  return ctx.sheet.spellcasting?.slots[slotLevel] ?? 0;
}

export interface RestOutcome {
  hpHealed: number;
  hitDiceSpent: Record<string, number>;
  /** V5-51 : les liens que ce repos a noués, en clair. */
  liens?: string[];
}

/**
 * V3-C6 — « L'heure avance selon l'action ... un repos » (specs/moteur-de-jeu.md
 * §6, docs/BACKLOG_V3.md). Une durée D&D non ambigue, contrairement a une
 * action libre : un repos court dure une heure, un repos long huit heures,
 * quel que soit ce que le joueur a tape. Sans scene posee, rien a avancer —
 * hors campagne ou avant que le premier lieu soit choisi, un repos reste
 * valide, juste sans horloge a tenir (meme repli que `playTurn`).
 */
const SHORT_REST_MINUTES = 60;
/** V3.2-218 : la ressource que déclare Restauration magique (`data/srd/playable-2024.json`). */
const ARCANE_RECOVERY_RESOURCE = "arcane-recovery";
/** V4-167 : la ressource de Ressourcement (playable-2024.json, `land-natural-recovery`). */
const NATURAL_RECOVERY_RESOURCE = "natural-recovery-slots";
const LONG_REST_MINUTES = 8 * 60;

/** Un temps long pris hors d'un tour : un repos, un sort cherché à l'atelier. Le monde rattrape au tour suivant. */
export async function avancerLHorloge(supabase: TypedClient, campaignId: string | null, minutes: number, callerId: string): Promise<void> {
  if (!campaignId) return;
  const scene = await getSceneState(supabase, campaignId);
  if (!scene) return;
  await putSceneState(supabase, { campaignId, state: advanceSceneTime(scene, minutes), updatedBy: callerId });
}

/**
 * V3.1-24 : un repos qui rend des PV est un soin comme un autre (ADR 0036 §8) —
 * il remet les jets contre la mort a zero et retire Inconscient a qui etait a 0 PV.
 */
function healedByRest(state: RuntimeState, hpMax: number, nextCurrent: number): RuntimeStatePatch {
  const healed = applyHealing(
    { hp: { current: state.hp.current, max: hpMax, temp: state.hp.temp }, conditions: state.conditions, deathSaves: state.death_saves },
    nextCurrent - state.hp.current
  );
  return { hp: { current: nextCurrent }, conditions: healed.conditions, death_saves: healed.deathSaves };
}

/** Repos court : depense de des de vie au choix (soigne, decompte), recharge des ressources `short_rest`. */
/**
 * ADR 0036 §7 et ADR 0050 (V3.1-5) — un repos emet son evenement APRES ses
 * effets de base, et applique ce que ses declencheurs rendent (« Ingenieux » :
 * l'inspiration au repos long). Calcule sur l'etat d'apres repos, pour une
 * seule ecriture ; rend le patch complementaire et les lignes de la note.
 * Un declencheur qui echoue ou un effet ignore est consigne, jamais muet ;
 * le repos, lui, a lieu quoi qu'il arrive.
 */
async function restTriggersPatch(
  supabase: TypedClient,
  ctx: CharacterActionContext,
  rested: RuntimeState,
  event: "short_rest" | "long_rest",
  actorUserId: string
): Promise<{ patch: RuntimeStatePatch; notes: string[] }> {
  try {
    // Un repos n'a qu'un acteur : le personnage, sous le nom `self` qu'emploient
    // les declencheurs (formulaires, donnees SRD).
    const out = await fireTriggersForCharacter(supabase, {
      rulesetId: ctx.rulesetId,
      subject: "self",
      sheet: ctx.sheet,
      runtime: rested,
      event: { event, subject: "self" },
    });
    // V4-197 (Résilience céleste) : des PV temporaires « aux alliés » vont aux autres personnages de la partie, cinq au plus.
    const auxAllies = out.effects.filter((e) => e.action === "temp_hp" && e.who === ALLIES_AU_REPOS);
    const partage = auxAllies.length > 0 ? await partagerAuRepos(supabase, { ctx, actorUserId, montant: Math.max(...auxAllies.map((e) => (e.action === "temp_hp" ? e.amount : 0))) }) : [];
    const result = applyRestEffects(rested, out.effects.filter((e) => !auxAllies.includes(e)), { hpMax: ctx.sheet.hitPoints.max, inspirationMax: 1 });
    const notes = [
      ...partage,
      ...result.applied,
      ...result.ignored.map((i) => `Effet ignoré (${i.action}) : ${i.reason}`),
      ...out.failures.map((f) => `Déclencheur en échec : ${f.reason}`),
      ...out.rejected.map((r) => `Déclencheur rejeté (${r.entryKey}) : ${r.reason}`),
      ...(out.error ? [`Déclencheurs interrompus : ${out.error.message}`] : []),
    ];
    return {
      // V4-197 (Résilience céleste) : les PV temporaires d'un déclencheur de repos.
      patch: { hp: { current: result.state.hp.current, temp: result.state.hp.temp }, conditions: result.state.conditions, inspiration: result.state.inspiration },
      notes,
    };
  } catch (err) {
    return { patch: {}, notes: [`Déclencheurs du repos en échec : ${err instanceof Error ? err.message : String(err)}`] };
  }
}

/** V4-197 (Résilience céleste) : le `who` d'un déclencheur de repos qui donne aux autres personnages de la partie. */
export const ALLIES_AU_REPOS = "allies";

/**
 * V4-197 (Résilience céleste) — des PV temporaires aux autres personnages de la partie (« jusqu'à cinq créatures que vous
 * voyez » : au repos, le groupe), jamais cumulés. Une fiche que l'appelant ne peut pas écrire (une joueuse, la fiche d'une
 * autre) est dite dans la note : le MJ les donne à la main. Coût : les personnages de la partie, l'état de jeu de chacun.
 */
async function partagerAuRepos(supabase: TypedClient, p: { ctx: CharacterActionContext; actorUserId: string; montant: number }): Promise<string[]> {
  if (!p.ctx.campaignId || p.montant <= 0) return [];
  const autres = (await listCampaignCharacters(supabase, p.ctx.campaignId)).filter((c) => c.is_pc && c.entity_id !== p.ctx.entityId).slice(0, 5);
  const notes: string[] = [];
  for (const c of autres) {
    try {
      await changeTempHp(supabase, { entityId: c.entity_id, campaignId: p.ctx.campaignId, amount: p.montant, actorUserId: p.actorUserId });
      notes.push(`PV temporaires partagés : ${p.montant} à un allié.`);
    } catch (err) {
      notes.push(`PV temporaires à partager (${p.montant}) : la fiche d'un allié ne s'écrit pas d'ici, le MJ les donne (${err instanceof Error ? err.message : String(err)}).`);
    }
  }
  return notes;
}

/** V3.1-119 : la ligne du journal qui annonce les choix rouverts (« Choisir à nouveau : Terrain »). */
function refreshNotes(ctx: CharacterActionContext, rest: "short_rest" | "long_rest"): string[] {
  const keys = new Set(choicesToRefresh(ctx.openChoices, rest));
  const labels = ctx.openChoices.filter((c) => keys.has(c.key)).map((c) => c.label);
  return labels.length === 0 ? [] : [`Choisir à nouveau : ${labels.join(", ")}`];
}

function restNote(base: string, notes: readonly string[]): string {
  return notes.length === 0 ? base : `${base} — ${notes.join(" ; ")}`;
}

export async function takeShortRest(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string | null;
    hitDiceSpent: Record<string, number>;
    actorUserId: string;
    locale: Locale;
    /** V3.2-218 : `false` quand le tour solo a déjà fait passer l'heure (`turnLoop.ts`, repos dans le récit). */
    advanceClock?: boolean;
    /**
     * V3.2-218 : le solo applique Restauration magique d'office (décision de l'auteur, 7 décembre) —
     * les meilleurs emplacements permis, une fois par repos long. Jamais lu d'une entrée de route :
     * à la table, la personne qui joue garde son choix.
     */
    arcaneRecovery?: boolean;
    /** V3.2-274 : la fiche déjà calculée par le tour solo (`turnLoop.ts`), qui n'a rien écrit depuis dans ce qu'elle dérive. */
    ctx?: CharacterActionContext;
  }
): Promise<(RestOutcome & { slotsRecovered?: Record<string, number>; sorceryPointsRecovered?: number }) | { error: ActionErrorReason }> {
  const ctx = params.ctx ?? (await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale));
  if (!ctx) return { error: "not_found" };

  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  // `ctx.hitDiceTotals` d'abord (complement total par de) puis `state.hit_dice`
  // par-dessus (restant reellement enregistre) : couvre a la fois la
  // premiere utilisation (aucune ligne en base, tout est disponible) et une
  // montee de niveau dans une nouvelle classe depuis le dernier repos (un
  // type de de present dans `hitDiceTotals` mais pas encore dans `state`).
  const currentHitDice = { ...ctx.hitDiceTotals, ...state.hit_dice };

  const conMod = ctx.sheet.abilities.con.mod;
  let hpHealed = 0;
  const nextHitDice: Record<string, number> = { ...currentHitDice };
  for (const [dieKey, count] of Object.entries(params.hitDiceSpent)) {
    if (count <= 0) continue;
    const remaining = currentHitDice[dieKey] ?? 0;
    const spend = Math.min(count, remaining);
    if (spend <= 0) continue;
    const faces = Number(dieKey.replace("d", ""));
    const roll = resolveDamageRoll({ formula: `${spend}d${faces}`, bonus: spend * conMod, critical: false }, serverRng);
    hpHealed += Math.max(0, roll.total);
    nextHitDice[dieKey] = remaining - spend;
    await recordRoll(supabase, params.campaignId, {
      expression: roll.expression,
      ast: roll.ast,
      context: { mod: spend * conMod },
      result: roll.total,
      attribution: { entityId: ctx.entityId, kind: "heal" },
      detail: { who: ctx.entityName, what: `Repos — de de vie (${dieKey})`, trace: roll.trace, hitDice: dieKey, spent: spend },
    });
  }

  const sessionId = params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null;
  const maxHp = ctx.sheet.hitPoints.max;
  // V4-94 : la Peste des égouts ne laisse aux dés de vie que la moitié des PV ; la Teinture pâle garde ses dégâts.
  if (entraveDuRepos(ctx.activeEffects, ctx.entityId, state.exhaustion).desDeVieMoitie) hpHealed = Math.floor(hpHealed / 2);
  const plafond = Math.max(state.hp.current, maxHp - pvNonSoignables(ctx.activeEffects, ctx.entityId));
  const soigne = healedByRest(state, maxHp, Math.min(plafond, state.hp.current + hpHealed));
  // V4-189 : un repos court réveille l'assommé, même sans dé de vie dépensé.
  const reveille = reveilDeLAssomme(soigne.conditions ?? state.conditions);
  const basePatch: RuntimeStatePatch = {
    hit_dice: nextHitDice,
    ...soigne,
    ...(reveille ? { conditions: reveille } : {}),
    // V3.1-113 : une utilisation des `short_rest_one`, et la réserve de pacte entière.
    resources: rechargeTrackers(trackersForRest(ctx.resourcesData?.trackers ?? [], [...ctx.sheet.resources, ...freeCastTrackers(ctx.sheet.grantedSpells)]), state.resources, "short", serverRng),
    pact_slots_used: 0,
    // V4-173 (Infatigable) : un niveau d'Épuisement en moins à chaque repos court.
    ...(ctx.sheet.shortRestExhaustion && state.exhaustion > 0 ? { exhaustion: state.exhaustion - 1 } : {}),
    // V3.1-119 : les choix que ce repos rouvre ; la fiche propose de les refaire, l'ancienne réponse reste.
    // V4-129 — Mémorisation de sort : un sort préparé du grimoire peut être échangé (un seul).
    choices_to_refresh: [
      ...new Set([
        ...state.choices_to_refresh,
        ...choicesToRefresh(ctx.openChoices, "short_rest"),
        ...(ctx.sheet.features.some((f) => f.key === MEMORIZE_SPELL) && hasSpellbook(ctx.spellcastingData) ? [MEMORIZE_REFRESH_KEY] : []),
      ]),
    ],
  };
  // V5-36 : sur une source naturelle, un repos court refait la réserve de points entière.
  const puits = ctx.competences?.magie ? ressourceQuiCanalise(ctx.competences.catalogue, ctx.sheet.resources) : null;
  const surUneSource = puits !== null && (basePatch.resources?.[puits.key] ?? 0) > 0 && (await surPlace(supabase, ctx, { campaignId: params.campaignId })).competences?.magie?.lieu?.source === true;
  if (puits && surUneSource) basePatch.resources = { ...basePatch.resources, [puits.key]: 0 };
  // V3.2-218 — Restauration magique : la ressource de la règle (une par repos long) et des emplacements dépensés.
  // V4-167 — Ressourcement (Cercle de la Terre) : la même règle, au niveau de Druide, avec sa propre ressource.
  let slotsRecovered: Record<string, number> | undefined;
  for (const { ressource, classe } of [
    { ressource: ARCANE_RECOVERY_RESOURCE, classe: "wizard" },
    { ressource: NATURAL_RECOVERY_RESOURCE, classe: "druid" },
  ]) {
    const restauration = params.arcaneRecovery ? ctx.sheet.resources.find((r) => r.key === ressource) : undefined;
    const niveauDeClasse = ctx.characterData.classes.find((c) => c.class.kind === "rule" && c.class.key === classe)?.level ?? 0;
    if (!restauration || niveauDeClasse === 0 || (basePatch.resources?.[ressource] ?? 0) >= restauration.max) continue;
    const dejaUtilises = basePatch.spell_slots_used ?? state.spell_slots_used;
    const rendus = arcaneRecoverySlots({ used: dejaUtilises, wizardLevel: niveauDeClasse });
    if (Object.keys(rendus).length === 0) continue;
    slotsRecovered = { ...slotsRecovered };
    const utilises = { ...dejaUtilises };
    for (const [niveau, n] of Object.entries(rendus)) {
      utilises[niveau] = Math.max(0, (utilises[niveau] ?? 0) - n);
      slotsRecovered[niveau] = (slotsRecovered[niveau] ?? 0) + n;
    }
    basePatch.spell_slots_used = utilises;
    basePatch.resources = { ...basePatch.resources, [ressource]: (basePatch.resources?.[ressource] ?? 0) + 1 };
  }
  // V4-134 — Restauration ensorcelée : des points de sorcellerie dépensés, une fois par repos long (même drapeau d'office que le solo).
  let pointsRestaures = 0;
  const restaurationEns = params.arcaneRecovery ? ctx.sheet.resources.find((r) => r.key === RESTORATION_RESOURCE) : undefined;
  const niveauEnsorceleur = ctx.characterData.classes.find((c) => c.class.kind === "rule" && c.class.key === "sorcerer")?.level ?? 0;
  if (restaurationEns && niveauEnsorceleur > 0 && (basePatch.resources?.[RESTORATION_RESOURCE] ?? 0) < restaurationEns.max) {
    const depenses = basePatch.resources?.[SORCERY_POINTS] ?? 0;
    pointsRestaures = restaurationEnsorcelee({ niveau: niveauEnsorceleur, depenses });
    if (pointsRestaures > 0) {
      basePatch.resources = { ...basePatch.resources, [SORCERY_POINTS]: depenses - pointsRestaures, [RESTORATION_RESOURCE]: (basePatch.resources?.[RESTORATION_RESOURCE] ?? 0) + 1 };
    }
  }
  const triggered = await restTriggersPatch(supabase, ctx, mergeRuntimeState(state, basePatch), "short_rest", params.actorUserId);
  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: { ...basePatch, ...triggered.patch },
    note: restNote(`Repos court : ${hpHealed} PV ${hpHealed > 1 ? "rendus" : "rendu"}${slotsRecovered ? `, emplacements rendus (${Object.entries(slotsRecovered).map(([n, c]) => `${c} emplacement${c > 1 ? "s" : ""} niveau ${n}`).join(", ")})` : ""}${pointsRestaures > 0 ? `, Restauration ensorcelée (${pointsRestaures} point${pointsRestaures > 1 ? "s" : ""} de sorcellerie)` : ""}${surUneSource ? ", la source a rendu ses points de magie" : ""}`, [...triggered.notes, ...refreshNotes(ctx, "short_rest")]),
    sessionId,
    actor: "player",
    actorUserId: params.actorUserId,
  });
  if (params.advanceClock !== false) {
    await avancerLHorloge(supabase, params.campaignId, SHORT_REST_MINUTES, params.actorUserId);
    // V4-195 (Animation des morts, à la table) : l'heure a pu passer l'échéance de l'emprise.
    if (params.campaignId) await echeancesALaTable(supabase, { campaignId: params.campaignId, entityId: params.entityId, entityName: ctx.entityName, callerIsGm: false, callerId: params.actorUserId });
    // V4-111 : l'heure a pu passer l'aube. Le tour solo le fait lui-même (son horloge avance ailleurs).
    await rendreLesChargesDeLAube(supabase, { ctx, campaignId: params.campaignId, actorUserId: params.actorUserId });
  }
  // V3.1-130 : un repos fait tomber les effets « jusqu'au repos » du personnage et décompte les autres.
  if (params.campaignId) await expireOwnEffectsAtRest(supabase, { entityId: params.entityId, campaignId: params.campaignId, rest: "short", actorUserId: params.actorUserId });
  const liens = await liensAuRepos(supabase, ctx, "short", params.actorUserId);

  return { hpHealed, hitDiceSpent: params.hitDiceSpent, ...(liens.length > 0 ? { liens } : {}), ...(slotsRecovered ? { slotsRecovered } : {}), ...(pointsRestaures > 0 ? { sorceryPointsRecovered: pointsRestaures } : {}) };
}

/** Repos long : PV au maximum, moitie des des de vie recuperee, ressources et emplacements restaures, epuisement -1. */
export async function takeLongRest(
  supabase: TypedClient,
  /** `advanceClock: false` : le tour solo a déjà fait passer la nuit (`turnLoop.ts`, sommeil dans le récit). */
  /** `retireEpuisement: false` : la soif n'est pas compensée (V3.2-106, `survival.ts`), le repos garde l'Épuisement. */
  /** `ctx` (V3.2-274) : la fiche déjà calculée par le tour solo, comme pour `takeShortRest`. */
  params: { entityId: string; campaignId: string | null; actorUserId: string; locale: Locale; advanceClock?: boolean; retireEpuisement?: boolean; ctx?: CharacterActionContext }
): Promise<{ ok: true; liens?: string[] } | { error: ActionErrorReason }> {
  const ctx = params.ctx ?? (await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale));
  if (!ctx) return { error: "not_found" };

  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  // Meme fusion que takeShortRest : le complement total comble les types de
  // de absents de `state` (jamais initialise, ou nouvelle classe depuis le dernier repos).
  const currentHitDice = { ...ctx.hitDiceTotals, ...state.hit_dice };
  const nextHitDice: Record<string, number> = { ...currentHitDice };
  for (const [dieKey, total] of Object.entries(ctx.hitDiceTotals)) {
    const regained = Math.max(1, Math.floor(total / 2));
    nextHitDice[dieKey] = Math.min(total, (currentHitDice[dieKey] ?? 0) + regained);
  }

  // Maitrise d'armes remise a zero a chaque repos long (retour utilisateur,
  // V2-G1 : "une fois qu'il valide un long repos, ce choix se remet a
  // zero") — texte SRD 2024 ("Whenever you finish a Long Rest...") simplifie
  // ici en repli complet plutot qu'un "changer une seule arme" plus fidele
  // mais plus complexe a interfacer, choix explicite de l'utilisateur. Ecrit
  // directement dans le bloc `character` (`choices`), pas dans
  // `entity_runtime_state` : reutilise le meme stockage que le choix initial
  // de l'assistant de creation plutot que d'ouvrir un second mecanisme de
  // persistance pour la meme donnee.
  const weaponMasteryChoiceIds = ctx.remainingChoices.filter((c) => c.kind === "weapon_mastery").map((c) => c.id);
  if (weaponMasteryChoiceIds.some((id) => id in ctx.characterData.choices)) {
    const nextChoices = { ...ctx.characterData.choices };
    for (const id of weaponMasteryChoiceIds) delete nextChoices[id];
    await updateBlockWithVersionCheck(supabase, {
      id: ctx.characterBlockRow.id,
      expectedVersion: ctx.characterBlockRow.version,
      display: ctx.characterBlockRow.display,
      data: { ...ctx.characterData, choices: nextChoices } as unknown as Json,
      visibilityLevel: ctx.characterBlockRow.visibility_level,
      visibilityScopeId: ctx.characterBlockRow.visibility_scope_id,
    });
  }

  const sessionId = params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null;
  // V4-94 (Peste des égouts) : tant que dure son Épuisement, le Repos long ne rend ni PV ni niveau d'Épuisement.
  const entrave = entraveDuRepos(ctx.activeEffects, params.entityId, state.exhaustion);
  const basePatch: RuntimeStatePatch = {
    ...(entrave.reposLongSansSoin ? {} : healedByRest(state, ctx.sheet.hitPoints.max, Math.max(state.hp.current, ctx.sheet.hitPoints.max - pvNonSoignables(ctx.activeEffects, params.entityId)))),
    hit_dice: nextHitDice,
    // V4-218 : le manque d'une dépendance sévère tient bon, quel que soit le repos.
    exhaustion: params.retireEpuisement === false || entrave.reposLongSansSoin ? state.exhaustion : Math.max(niveauApresReposLong(state.exhaustion, ctx.echelleDEpuisement), Math.min(state.exhaustion, epuisementSansRepos(ctx.activeEffects, params.entityId))),
    // Chaque niveau consomme remis a 0 : `{}` ne remettait rien, la fusion
    // se faisant cle par cle (`clearedSpellSlots`).
    spell_slots_used: clearedSpellSlots(state.spell_slots_used),
    // V4-197 (Égide arcanique) : un réservoir tombe au repos long ; son porteur devra le recréer.
    // V4-197 (Présage) : puis les dés notés au repos, tirés à neuf.
    resources: valeursAuRepos(ctx.sheet.resources, sansLesReservoirs(rechargeTrackers(trackersForRest(ctx.resourcesData?.trackers ?? [], [...ctx.sheet.resources, ...freeCastTrackers(ctx.sheet.grantedSpells)]), state.resources, "long", serverRng)), serverRng),
    pact_slots_used: 0,
    // V4-173 (Infatigable) : un niveau d'Épuisement en moins à chaque repos court.
    ...(ctx.sheet.shortRestExhaustion && state.exhaustion > 0 ? { exhaustion: state.exhaustion - 1 } : {}),
    // V3.1-119 : les choix que ce repos rouvre ; la fiche propose de les refaire, l'ancienne réponse reste.
    // V3.2-219 : un magicien peut changer ses sorts préparés au réveil.
    choices_to_refresh: [
      ...new Set([
        ...state.choices_to_refresh,
        ...choicesToRefresh(ctx.openChoices, "long_rest"),
        ...(hasSpellbook(ctx.spellcastingData) ? [PREPARED_SPELLS_REFRESH_KEY] : []),
        // V4-167 (esquisse A) : un druide peut échanger une forme connue de Forme sauvage au réveil.
        ...(ctx.sheet.features.some((f) => f.key === FORME_SAUVAGE) ? [CHOIX_FORMES_CONNUES] : []),
      ]),
    ],
    // V4-197 (Belluaire) : le Repos long rend aussi au compagnon primitif tous ses PV.
    ...(state.companion_hp != null ? { companion_hp: null } : {}),
  };
  const triggered = await restTriggersPatch(supabase, ctx, mergeRuntimeState(state, basePatch), "long_rest", params.actorUserId);
  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: { ...basePatch, ...triggered.patch },
    note: restNote("Repos long", [...triggered.notes, ...refreshNotes(ctx, "long_rest")]),
    sessionId,
    actor: "player",
    actorUserId: params.actorUserId,
  });
  if (params.advanceClock !== false) {
    await avancerLHorloge(supabase, params.campaignId, LONG_REST_MINUTES, params.actorUserId);
    // V4-195 (Animation des morts, à la table) : l'heure a pu passer l'échéance de l'emprise.
    if (params.campaignId) await echeancesALaTable(supabase, { campaignId: params.campaignId, entityId: params.entityId, entityName: ctx.entityName, callerIsGm: false, callerId: params.actorUserId });
    // V4-111 : la nuit a passé l'aube ; sans horloge (table sans scène), le repos long en compte une.
    await rendreLesChargesDeLAube(supabase, { ctx, campaignId: params.campaignId, actorUserId: params.actorUserId, reposLongSansHorloge: true });
  }
  // V3.1-130 : un repos fait tomber les effets « jusqu'au repos » du personnage et décompte les autres.
  if (params.campaignId) await expireOwnEffectsAtRest(supabase, { entityId: params.entityId, campaignId: params.campaignId, rest: "long", actorUserId: params.actorUserId });
  const liens = await liensAuRepos(supabase, ctx, "long", params.actorUserId);
  return { ok: true, ...(liens.length > 0 ? { liens } : {}) };
}

/** V5-51 : les liens voulus depuis le dernier repos se nouent. */
const liensAuRepos = (supabase: TypedClient, ctx: CharacterActionContext, repos: "short" | "long", actorUserId: string): Promise<string[]> =>
  nouerAuRepos(supabase, { entityId: ctx.entityId, campaignId: ctx.campaignId, actorUserId, repos, harmonisation: ctx.harmonisation, sac: ctx.inventoryData, nomDe: (i) => itemLabel(i, ctx.ruleNameByKey) });

export type ApplyLevelUpError =
  | "not_found"
  | "conflict"
  | "invalid_level_change"
  | "invalid_asi"
  | "invalid_hp_choice"
  | "xp_insufficient"
  | "forbidden_field_change"
  | "level_cap_exceeded"
  | "multiclass_prerequisites_unmet";

export interface ApplyLevelUpOutcome {
  character: BlockRow;
  spellcasting?: BlockRow;
}

/**
 * Compare deux `BlockReference | null` par leur CONTENU, jamais par
 * `JSON.stringify` : `ctx.characterData` vient d'une colonne `jsonb`, qui ne
 * garantit pas l'ordre des cles d'un objet apres un aller-retour — deux
 * objets identiques (`{kind:"rule",key:"dwarf"}` vs `{key:"dwarf",kind:"rule"}`)
 * produiraient des chaines differentes et declencheraient un rejet
 * `forbidden_field_change` a tort.
 */
function sameBlockReference(a: BlockReference | null, b: BlockReference | null): boolean {
  if (a === null || b === null) return a === b;
  if (a.kind !== b.kind) return false;
  return a.kind === "rule" && b.kind === "rule" ? a.key === b.key : a.kind === "entity" && b.kind === "entity" ? a.id === b.id : false;
}

/**
 * Montee de niveau accompagnee (V2-G1) : ajoute un niveau a une classe
 * existante ou en demarre une nouvelle (multiclassage), applique les choix
 * qui en decoulent (competences, sorts, amelioration de caracteristique).
 * Chirurgical par construction — ne touche jamais l'inventaire, l'espece,
 * l'historique, le portrait, le genre ni les pronoms, meme si le payload
 * les porte tous : `LevelUpWizard` (cote client) n'expose aucune interface
 * pour les changer, mais le serveur ne fait jamais confiance a une
 * interface seule pour garantir une invariante (`forbidden_field_change`
 * ci-dessous). Ne renomme jamais l'entite — contrairement a
 * `overwriteCharacterFromWizard`, le mauvais outil pour un ajout
 * chirurgical.
 *
 * Validations dans l'ordre : version attendue, champs hors perimetre
 * inchanges, niveaux qui ne peuvent que monter, seuil de PX reellement
 * atteint, puis un recalcul complet de la fiche CANDIDATE (jamais
 * `ctx.sheet`, qui est l'ancienne) pour verifier le plafond de 20 et la
 * legitimite de chaque choix d'ASI (le niveau accorde-t-il vraiment une
 * amelioration de caracteristique pour cette classe, lu dans
 * `assembleResolvedRuleset` — jamais une liste de niveaux codee en dur).
 *
 * Regles de personnage du ruleset (V3.1-115, ADR 0046) : plafond de niveau,
 * plafond de caracteristique et prerequis de multiclassage se lisent dans
 * `assembled.ruleset.characterRules` / `ResolvedClass`, jamais en constante.
 * Un prerequis de multiclassage non rempli refuse la montee, SAUF pour le MJ
 * (`isWorldAdmin`) qui l'a explicitement demande (`overrideMulticlassPrerequisites`) ;
 * une joueuse qui envoie le drapeau est refusee comme si elle ne l'avait pas fait.
 */
export async function applyLevelUp(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string | null;
    expectedVersion: number;
    character: CharacterBlockData;
    spellcasting: SpellcastingBlockData | undefined;
    /** Un choix moyenne/jet par NOUVEAU niveau gagne, par classe (V2-G1) — jamais une valeur, seulement une intention ; le jet lui-meme se fait ici (regle 6). */
    hpChoices: Record<string, HpGainChoice[]>;
    /** Le MJ passe outre un prerequis de multiclassage non rempli (V3.1-115). Sans effet pour qui n'est pas MJ du monde. */
    overrideMulticlassPrerequisites: boolean;
    actorUserId: string;
    locale: Locale;
  }
): Promise<ApplyLevelUpOutcome | { error: ApplyLevelUpError }> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return { error: "not_found" };
  if (ctx.characterBlockRow.version !== params.expectedVersion) return { error: "conflict" };

  const old = ctx.characterData;
  const next = params.character;
  if (
    !sameBlockReference(old.species, next.species) ||
    !sameBlockReference(old.background, next.background) ||
    old.portrait_asset_id !== next.portrait_asset_id ||
    (old.gender ?? null) !== (next.gender ?? null) ||
    JSON.stringify(old.pronouns ?? null) !== JSON.stringify(next.pronouns ?? null) ||
    !sameGameDate(old.birth, next.birth) ||
    (old.given_name ?? "") !== (next.given_name ?? "") ||
    (old.family_name ?? "") !== (next.family_name ?? "")
  ) {
    return { error: "forbidden_field_change" };
  }

  const oldLevelByKey = new Map(
    old.classes.filter((c) => c.class.kind === "rule" && c.class.key).map((c) => [(c.class as { kind: "rule"; key: string }).key, c.level])
  );
  for (const c of next.classes) {
    if (c.class.kind !== "rule" || !c.class.key) continue;
    if (c.level < (oldLevelByKey.get(c.class.key) ?? 0)) return { error: "invalid_level_change" };
  }
  const oldTotalLevel = old.classes.reduce((sum, c) => sum + c.level, 0);
  const newTotalLevel = next.classes.reduce((sum, c) => sum + c.level, 0);
  if (newTotalLevel <= oldTotalLevel) return { error: "invalid_level_change" };

  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  if (!hasReachedNextLevel(oldTotalLevel, state.xp)) return { error: "xp_insufficient" };

  // Fiche CANDIDATE : reconstruit avec les NOUVEAUX niveaux et choix — jamais
  // ctx.sheet, qui reste celle d'avant la montee.
  const speciesKey = next.species?.kind === "rule" ? next.species.key : undefined;
  const backgroundKey = next.background?.kind === "rule" ? next.background.key : undefined;
  const classSelections = next.classes
    .filter((c) => c.class.kind === "rule" && c.class.key)
    .map((c) => ({ key: (c.class as { kind: "rule"; key: string }).key, level: c.level }));
  const assembled = await assembleResolvedRuleset(
    supabase,
    ctx.rulesetId,
    { species: speciesKey, background: backgroundKey, classes: classSelections, choices: next.choices },
    params.locale
  );

  // Plafond de niveau du ruleset (V3.1-115) : sur le niveau TOTAL.
  const characterRules = assembled.ruleset.characterRules;
  if (characterRules && exceedsLevelCap(newTotalLevel, characterRules.level_cap)) return { error: "level_cap_exceeded" };

  // Multiclassage (V3.1-115, regle 5e) : une classe NOUVELLE exige son
  // prerequis ET celui de chaque classe actuelle, avec les caracteristiques
  // actuelles (`ctx.sheet`, la fiche d'AVANT la montee). Non rempli : refus,
  // sauf pour le MJ qui passe outre explicitement.
  const newClassKeys = [...new Set(next.classes.filter((c) => c.class.kind === "rule" && c.class.key).map((c) => (c.class as { kind: "rule"; key: string }).key))].filter(
    (key) => !oldLevelByKey.has(key)
  );
  if (newClassKeys.length > 0 && oldLevelByKey.size > 0) {
    const currentScores = Object.fromEntries(ABILITIES.map((a) => [a, ctx.sheet.abilities[a].score])) as Record<Ability, number>;
    const entry = checkMulticlassEntry(
      [...newClassKeys, ...oldLevelByKey.keys()].map((key) => ({ key, prerequisites: assembled.ruleset.classes[key]?.multiclassPrerequisites })),
      currentScores
    );
    if (!entry.met) {
      const mayOverride =
        params.overrideMulticlassPrerequisites && (await isWorldAdmin(supabase, { worldId: ctx.worldId, userId: params.actorUserId }));
      if (!mayOverride) return { error: "multiclass_prerequisites_unmet" };
    }
  }

  // Jet de de de vie (V2-G1) : chaque niveau NOUVELLEMENT gagne (jamais un
  // niveau deja possede) exige un choix moyenne/jet explicite, un par
  // niveau — jamais un choix global qui masquerait de quelle classe/de il
  // s'agit. Le client ne propose qu'une INTENTION (`params.hpChoices`) ;
  // le jet lui-meme est execute ici, jamais fait confiance venant du client
  // (CLAUDE.md regle 6). Les classes qui ne gagnent aucun niveau cette
  // fois-ci gardent leur historique EXACT de `old`, jamais celui que `next`
  // pretend porter — meme discipline que `sameBlockReference` plus haut.
  const finalClasses: CharacterBlockData["classes"] = [];
  for (const c of next.classes) {
    if (c.class.kind !== "rule" || !c.class.key) {
      finalClasses.push(c);
      continue;
    }
    const key = c.class.key;
    const oldRolls = old.classes.find((oc) => oc.class.kind === "rule" && oc.class.key === key)?.hp_rolls ?? [];
    const delta = c.level - (oldLevelByKey.get(key) ?? 0);
    if (delta <= 0) {
      finalClasses.push({ ...c, hp_rolls: oldRolls });
      continue;
    }
    const klass = assembled.ruleset.classes[key];
    if (!klass) return { error: "invalid_level_change" };
    const choices = params.hpChoices[key];
    if (!choices || choices.length !== delta) return { error: "invalid_hp_choice" };
    const newRolls = choices.map((choice) => resolveHpGain(choice, klass.hitDie, serverRng));
    finalClasses.push({ ...c, hp_rolls: [...oldRolls, ...newRolls] });
  }

  const choiceFeatures: Record<string, ResolvedFeature> = {};
  const choiceFeatureKeys: string[] = [];
  for (const choice of assembled.remainingChoices) {
    const chosen = (next.choices[choice.id] as string[] | undefined) ?? [];
    const key = `choice:${choice.id}`;
    choiceFeatures[key] = { key, label: choice.label, source: "choice", modifiers: mapChosenSkillModifiers(chosen, choice.id, choice.label) };
    choiceFeatureKeys.push(key);
  }

  const ASI_CHOICE_KEY = /^(.+)\.l(\d+)\.asi$/;
  const asiChoices: AsiChoice[] = [];
  for (const [choiceKey, rawValue] of Object.entries(next.choices)) {
    const match = ASI_CHOICE_KEY.exec(choiceKey);
    if (!match) continue;
    const [, classKey, levelText] = match;
    // V3.1-118 : un autre don a été pris à ce niveau, le +2 / +1+1 éventuel est ignoré (ni validé, ni appliqué).
    if (!asiApplies(next.choices, choiceKey)) continue;
    const asi = parseAsiChoice(rawValue);
    if (!asi || !isValidAsiChoice(asi)) return { error: "invalid_asi" };
    if (!(assembled.asiGrantedLevels[classKey] ?? []).includes(Number(levelText))) return { error: "invalid_asi" };
    asiChoices.push(asi);

    const key = `choice:${choiceKey}`;
    const label = `Amélioration de caractéristique (${assembled.ruleset.classes[classKey]?.label ?? classKey} niv. ${levelText})`;
    choiceFeatures[key] = { key, label, source: `asi:${choiceKey}`, modifiers: asiModifiers(asi, `asi:${choiceKey}`, label) };
    choiceFeatureKeys.push(key);
  }

  const build: CharacterBuild = {
    species: speciesKey ?? "",
    classes: finalClasses
      .filter((c) => c.class.kind === "rule" && c.class.key)
      .map((c) => ({
        key: (c.class as { kind: "rule"; key: string }).key,
        level: c.level,
        subclass: c.subclass?.kind === "rule" ? c.subclass.key : undefined,
        hpRolls: c.hp_rolls,
      })),
    abilities: { assigned: next.abilities.base },
    featureKeys: [...Object.keys(assembled.ruleset.features), ...choiceFeatureKeys],
    choices: next.choices,
  };
  // Sans `characterRules` : la fiche candidate ne PLAFONNE pas les scores, qu'on
  // compare ensuite nous-memes au plafond du ruleset (un choix qui le depasserait
  // doit etre refuse, pas silencieusement ramene au plafond).
  const candidateSheet = characterSheet(
    build,
    { classes: assembled.ruleset.classes, features: { ...assembled.ruleset.features, ...choiceFeatures } },
    [],
    []
  );
  if (characterRules) {
    const candidateScores = Object.fromEntries(ABILITIES.map((a) => [a, candidateSheet.abilities[a].score])) as Record<Ability, number>;
    if (!withinAbilityScoreCap(candidateScores, characterRules.ability_score_cap)) return { error: "invalid_asi" };
    for (const asi of asiChoices) {
      const scoresBefore = Object.fromEntries(ABILITIES.map((a) => [a, candidateScores[a] - (asi.increases[a] ?? 0)])) as Record<Ability, number>;
      if (asiExceedsCap(asi, scoresBefore, characterRules.ability_score_cap)) return { error: "invalid_asi" };
    }
  }

  const updatedCharacter = await updateBlockWithVersionCheck(supabase, {
    id: ctx.characterBlockRow.id,
    expectedVersion: ctx.characterBlockRow.version,
    display: ctx.characterBlockRow.display,
    data: { ...next, classes: finalClasses } as unknown as Json,
    visibilityLevel: ctx.characterBlockRow.visibility_level,
    visibilityScopeId: ctx.characterBlockRow.visibility_scope_id,
  });
  if (!updatedCharacter) return { error: "conflict" };

  let updatedSpellcasting: BlockRow | undefined;
  if (params.spellcasting) {
    const blocks = await listBlocksForEntity(supabase, params.entityId);
    const spellcastingRow = blocks.find((b) => b.block_type === "spellcasting");
    if (spellcastingRow) {
      updatedSpellcasting =
        (await updateBlockWithVersionCheck(supabase, {
          id: spellcastingRow.id,
          expectedVersion: spellcastingRow.version,
          display: spellcastingRow.display,
          data: params.spellcasting as unknown as Json,
          visibilityLevel: spellcastingRow.visibility_level,
          visibilityScopeId: spellcastingRow.visibility_scope_id,
        })) ?? undefined;
    } else if (params.spellcasting.known.length > 0) {
      // Une classe non incantatrice qui multiclasse vers une classe qui
      // l'est n'a encore aucun bloc spellcasting — cree seulement s'il y a
      // deja un sort connu, jamais un bloc vide (meme regle qu'a la
      // creation, `createCharacterFromWizard`).
      updatedSpellcasting = await insertBlock(supabase, {
        entityId: params.entityId,
        blockType: "spellcasting",
        display: defaultBlockDisplay("spellcasting", "Incantation"),
        data: params.spellcasting as unknown as Json,
        displayOrder: 3000,
        visibilityLevel: "public",
        visibilityScopeId: null,
        createdBy: params.actorUserId,
      });
    }
  }

  return { character: updatedCharacter, spellcasting: updatedSpellcasting };
}

/**
 * PV courants +/- (bouton manuel de l'en-tete) — jamais un jet, une simple
 * modification d'etat, mais qui suit les memes regles que la resolution des
 * degats du tour (V3.1-24, ADR 0036 §8) : un delta negatif entame d'abord les
 * PV temporaires, puis les courants ; a 0 PV, Inconscient, mort directe ou
 * echec aux jets contre la mort ; un delta positif est un soin (jets remis a
 * zero, Inconscient retire). Les PV maximum ne sont lus (fiche derivee) que si
 * le coup atteint zero : seule la mort directe en a besoin.
 */
export async function changeHp(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string | null; delta: number; actorUserId: string; locale: Locale }
): Promise<void> {
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const sessionId = params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null;

  // Sans fiche derivee (entite sans personnage), pas de maximum : ni mort directe, ni plafond de soin, comme avant.
  let hpMax = Number.MAX_SAFE_INTEGER;
  if (params.delta < 0 && -params.delta >= state.hp.temp + state.hp.current) {
    const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
    if (ctx) hpMax = ctx.sheet.hitPoints.max;
  }

  const before: DeathState = {
    hp: { current: state.hp.current, max: hpMax, temp: state.hp.temp },
    conditions: state.conditions,
    deathSaves: state.death_saves,
  };
  const after = params.delta < 0 ? applyDamageWithDeath(before, -params.delta) : applyHealing(before, params.delta);

  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: {
      hp: { current: after.hp.current, temp: after.hp.temp },
      conditions: after.conditions,
      death_saves: after.deathSaves,
    },
    note: `PV ${params.delta >= 0 ? "+" : ""}${params.delta}`,
    sessionId,
    actor: "player",
    actorUserId: params.actorUserId,
  });
}

export type DeathSaveOutcome =
  | {
      ok: true;
      /** Le d20 lu (lance par le serveur, ou annonce : le vrai de de la table). */
      natural: number;
      deathSaves: { success: number; fail: number };
      hpCurrent: number;
      /** 20 naturel : 1 PV, debout. */
      revived: boolean;
      stabilized: boolean;
      dead: boolean;
    }
  | { ok: false; reason: "not_found" | "not_dying" };

/**
 * V3.1-32 — un jet contre la mort, depuis la fiche (ADR 0036 §8, regles
 * 2024 de `rollDeathSave`). Le d20 est LANCE PAR LE SERVEUR (regle 8), sauf
 * quand le joueur annonce son vrai de (`natural`, meme principe que la
 * reponse a une sauvegarde demandee). Sans effet — et refuse — hors d'un
 * personnage a 0 PV encore en jeu (ni stabilise, ni mort). Le jet s'inscrit
 * dans l'historique des des comme une sauvegarde, puis l'etat de jeu change
 * par le meme chemin que `changeHp` (journalise, annulable).
 */
export async function rollDeathSaveForCharacter(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string | null; natural: number | null; actorUserId: string; locale: Locale }
): Promise<DeathSaveOutcome> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return { ok: false, reason: "not_found" };
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const before: DeathState = {
    hp: { current: state.hp.current, max: ctx.sheet.hitPoints.max, temp: state.hp.temp },
    conditions: state.conditions,
    deathSaves: state.death_saves,
  };
  if (before.hp.current > 0 || isDead(before) || isStabilized(before)) return { ok: false, reason: "not_dying" };

  let natural: number;
  let expression: string;
  let ast: unknown;
  let trace: Json;
  // V4-70 (Survivant) : l'avantage, et un 18 qui vaut un 20, d'après les règles du personnage.
  const regles = deathSaveRules(ctx.sheet.rollModifiers);
  if (params.natural === null) {
    const roll = resolveCheckRoll({ modifier: 0, advantage: regles.advantage ? "advantage" : "normal" }, serverRng);
    natural = roll.total;
    expression = roll.expression;
    ast = roll.ast;
    trace = roll.trace as unknown as Json;
  } else {
    natural = params.natural;
    expression = `${natural} (annoncé)`;
    ast = parseFormula(String(natural));
    trace = [{ text: "annoncé", value: natural }] as unknown as Json;
  }
  // V4-94 : l'Épuisement retranche au total (le 20 et le 1 se lisent sur le dé).
  const after = rollDeathSave(before, natural, { critFrom: regles.critFrom, modificateur: regles.bonus });
  const reussi = natural >= regles.critFrom || (natural > 1 && natural + regles.bonus >= 10);

  const sessionId = params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null;
  if (params.campaignId && sessionId) {
    await insertDiceRoll(supabase, {
      sessionId,
      campaignId: params.campaignId,
      expression,
      ast: ast as Json,
      context: { modifier: regles.bonus } as unknown as Json,
      result: natural + regles.bonus,
      detail: { who: ctx.entityName, what: "Jet contre la mort", dc: 10, verdict: reussi ? "success" : "fail", trace } as unknown as Json,
      rolledBy: "player",
      visibilityLevel: "public",
      attribution: { entityId: params.entityId, kind: "save", naturalD20: natural },
    });
  }

  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: {
      hp: { current: after.hp.current, temp: after.hp.temp },
      conditions: after.conditions,
      death_saves: after.deathSaves,
    },
    note: `Jet contre la mort : ${natural}`,
    sessionId,
    actor: "player",
    actorUserId: params.actorUserId,
  });

  return {
    ok: true,
    natural,
    deathSaves: after.deathSaves,
    hpCurrent: after.hp.current,
    revived: after.hp.current > 0,
    stabilized: isStabilized(after),
    dead: isDead(after),
  };
}

/**
 * PV temporaires donnes (V3.1-24, ticket point 5) : ils ne se cumulent pas.
 * `choice` : garder les anciens, prendre les nouveaux, ou le plus grand des
 * deux (par defaut, ce que propose l'interface). Un montant a zero ne fait
 * rien ; retirer des PV temporaires se fait par `changeHp` (ils partent
 * d'abord).
 */
export async function changeTempHp(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string | null; amount: number; choice?: TempHpChoice; actorUserId: string }
): Promise<void> {
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const temp = grantTempHp(state.hp.temp, params.amount, params.choice ?? "largest");
  if (temp === state.hp.temp) return;
  const sessionId = params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null;
  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: { hp: { temp } },
    note: `PV temporaires ${state.hp.temp} → ${temp}`,
    sessionId,
    actor: "player",
    actorUserId: params.actorUserId,
  });
}

/** XP +N (bouton manuel de l'en-tete). */
export async function changeXp(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string | null; delta: number; actorUserId: string }
): Promise<void> {
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const sessionId = params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null;
  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: { xp: Math.max(0, state.xp + params.delta) },
    note: `XP ${params.delta >= 0 ? "+" : ""}${params.delta}`,
    sessionId,
    actor: "player",
    actorUserId: params.actorUserId,
  });
}

/** Epuisement +/- (bouton manuel de l'en-tete, V1-C4 suite) — clampe a [0, 6] comme `zRuntimeState.exhaustion`. */
export async function changeExhaustion(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string | null; delta: number; actorUserId: string }
): Promise<void> {
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const sessionId = params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null;
  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: { exhaustion: Math.max(0, Math.min(6, state.exhaustion + params.delta)) },
    note: `Épuisement ${params.delta >= 0 ? "+" : ""}${params.delta}`,
    sessionId,
    actor: "player",
    actorUserId: params.actorUserId,
  });
}

/**
 * V3.1-34 (outil Table) — poser ou retirer un état. Les états sont stockés
 * par NOM lisible (comme l'écran Initiative les pose) ; un état déjà présent
 * n'est pas doublé, un état absent ne se retire pas : rien n'est écrit si
 * rien ne change.
 */
export async function changeConditions(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string | null; add?: string; remove?: string; actorUserId: string }
): Promise<{ conditions: string[] }> {
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const meme = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  let conditions = state.conditions;
  if (params.add && !conditions.some((c) => meme(c, params.add!))) conditions = [...conditions, params.add.trim()];
  if (params.remove) conditions = conditions.filter((c) => !meme(c, params.remove!));
  if (conditions === state.conditions) return { conditions };
  const sessionId = params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null;
  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: { conditions },
    note: params.add ? `État : ${params.add.trim()}` : `État retiré : ${params.remove?.trim() ?? ""}`,
    sessionId,
    actor: "player",
    actorUserId: params.actorUserId,
  });
  return { conditions };
}

/**
 * V3.1-34 (outil Table) — dés de vie restants ▲▼, à la main (repos court
 * mis à part, `takeShortRest`). Borné de 0 au total de la classe : le
 * serveur ne laisse jamais monter au-delà de ce que la fiche possède.
 */
export async function changeHitDice(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string | null; die: string; delta: number; actorUserId: string; locale: Locale }
): Promise<{ remaining: number } | { error: ActionErrorReason }> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return { error: "not_found" };
  const total = ctx.hitDiceTotals[params.die];
  if (total === undefined) return { error: "not_found" };
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const current = { ...ctx.hitDiceTotals, ...state.hit_dice }[params.die] ?? total;
  const remaining = Math.max(0, Math.min(total, current + params.delta));
  if (remaining === current) return { remaining };
  const sessionId = params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null;
  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: { hit_dice: { ...ctx.hitDiceTotals, ...state.hit_dice, [params.die]: remaining } },
    note: `Dés de vie ${params.die} : ${current} → ${remaining}`,
    sessionId,
    actor: "player",
    actorUserId: params.actorUserId,
  });
  return { remaining };
}

/**
 * V2.1-26 — l'inspiration heroique. Meme geste que l'epuisement, a trois
 * lignes d'ici : un delta, borne cote SERVEUR, journalise comme toute
 * mutation de jeu. Le client propose un delta, il ne pose jamais la valeur.
 * `max` : plafond de la table (`table_settings.inspiration_max`, V3.1-108).
 */
export async function changeInspiration(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string | null; delta: number; actorUserId: string; max?: number }
): Promise<void> {
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const sessionId = params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null;
  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: { inspiration: Math.max(0, Math.min(params.max ?? 5, state.inspiration + params.delta)) },
    note: `Inspiration ${params.delta >= 0 ? "+" : ""}${params.delta}`,
    sessionId,
    actor: "player",
    actorUserId: params.actorUserId,
  });
}

/** V4-183 (choix A) : l'ordre des effets simultanés posé d'avance (lu par les zones et effets de chaque tour). */
export async function changerOrdreDesEffets(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; preference: PreferenceDOrdre; actorUserId: string }
): Promise<void> {
  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: { ordre_des_effets: params.preference },
    note: `Effets simultanés : ${params.preference === "soins" ? "soins d'abord" : params.preference === "degats" ? "dégâts d'abord" : "dans l'ordre d'arrivée"}`,
    sessionId,
    actor: "player",
    actorUserId: params.actorUserId,
  });
}

/** Consommation d'un compteur de ressource (onglet Actions) : +1 usage, ou une remise a une valeur precise (correction manuelle). */
export async function changeResourceUsage(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string | null; trackerId: string; delta: number; actorUserId: string; locale?: Locale }
): Promise<void> {
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const current = state.resources[params.trackerId] ?? 0;
  const sessionId = params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null;
  const apres = { ...state.resources, [params.trackerId]: Math.max(0, current + params.delta) };
  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: { resources: apres },
    note: `Ressource ${params.trackerId} ${params.delta >= 0 ? "+" : ""}${params.delta}`,
    sessionId,
    actor: "player",
    actorUserId: params.actorUserId,
  });
  // V4-111 (brique A5) : la charge d'un objet du sac (`item.<id>.<clé>`) dépensée à la main peut être la dernière.
  // La fiche n'est calculée que dans ce cas : une ressource de classe ne coûte aucune lecture de plus.
  if (params.delta > 0 && params.trackerId.startsWith("item.")) {
    const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale ?? "fr");
    if (ctx) await jouerLaDerniereCharge(supabase, { ctx, campaignId: params.campaignId, avant: state.resources, apres, actorUserId: params.actorUserId });
  }
}

/**
 * V3.1-114 — un emplacement dépensé ou rendu à la main (l'égaliseur). Borné
 * entre 0 et le maximum que calcule la fiche : jamais plus d'emplacements
 * dépensés qu'il n'en existe. La réserve de pacte reste séparée (ADR 0045).
 */
export async function changeSpellSlotUsage(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string | null;
    pool: "slots" | "pact";
    /** Le niveau visé, pour `slots` ; ignoré pour `pact`. */
    level: number | null;
    delta: number;
    actorUserId: string;
    locale: Locale;
  }
): Promise<{ ok: true } | { error: "not_found" | "no_slot_available" }> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return { error: "not_found" };
  const total = params.pool === "pact" ? (ctx.sheet.spellcasting?.pactSlots?.count ?? 0) : availableSlotsAt(ctx, params.level ?? 0);
  if (total <= 0) return { error: "no_slot_available" };

  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const current = params.pool === "pact" ? state.pact_slots_used : (state.spell_slots_used[String(params.level)] ?? 0);
  const next = Math.min(total, Math.max(0, current + params.delta));
  if (next === current) return { ok: true };

  const sessionId = params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null;
  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch:
      params.pool === "pact"
        ? { pact_slots_used: next }
        : { spell_slots_used: { ...state.spell_slots_used, [String(params.level)]: next } },
    note: `${params.pool === "pact" ? "Emplacement de pacte" : `Emplacement de niveau ${params.level}`} ${next > current ? "dépensé" : "rendu"} à la main`,
    sessionId,
    actor: "player",
    actorUserId: params.actorUserId,
  });
  return { ok: true };
}

/**
 * ADR 0095 (V3.1-204) — Regagner une utilisation d'une ressource en dépensant
 * autre chose (une Inspiration bardique, un emplacement de niveau 3+). Le
 * client n'envoie qu'une intention ; le coût se vérifie ici, sur la fiche
 * calculée par le serveur et l'état de jeu relu (`planResourceRegain`), et les
 * deux compteurs s'écrivent ensemble, en un seul changement.
 */
export async function regainResource(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string | null; resourceKey: string; slotLevel?: number; actorUserId: string; locale: Locale }
): Promise<{ ok: true } | { error: "not_found" | "no_regain" | "full" | "cannot_pay" }> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return { error: "not_found" };
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const plan = planResourceRegain({
    resourceKey: params.resourceKey,
    resources: ctx.sheet.resources,
    used: state.resources,
    slots: { totals: ctx.sheet.spellcasting?.slots ?? {}, used: state.spell_slots_used },
    ...(params.slotLevel !== undefined ? { slotLevel: params.slotLevel } : {}),
  });
  if (!plan.ok) return { error: plan.reason };

  const label = ctx.sheet.resources.find((r) => r.key === params.resourceKey)?.label;
  const nom = label ? (label.fr ?? Object.values(label)[0] ?? params.resourceKey) : params.resourceKey;
  const cout = plan.spent.kind === "slot" ? `un emplacement de niveau ${plan.spent.level}` : `${plan.spent.amount} × ${plan.spent.key}`;
  const sessionId = params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null;
  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: {
      resources: { ...state.resources, ...plan.resources },
      ...(plan.spellSlotsUsed ? { spell_slots_used: plan.spellSlotsUsed } : {}),
    },
    note: `${nom} : une utilisation regagnée contre ${cout}`,
    sessionId,
    actor: "player",
    actorUserId: params.actorUserId,
  });
  return { ok: true };
}

export type { RulesetEntryRow };

export type RefreshChoiceError = "not_found" | "not_refreshable" | "invalid_answer" | "version_conflict";

/**
 * V3.1-119 — Répondre à un choix qu'un repos a rouvert : `values` le rechoisit
 * (validé par le moteur résolu AVEC la nouvelle réponse, jamais tronqué),
 * `null` garde l'ancienne réponse. Dans les deux cas, le choix quitte la liste
 * des choix rouverts. Un choix qui n'y est pas est refusé : on ne change pas un
 * choix fixe par cette porte.
 */
export async function refreshCharacterChoice(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string | null; key: string; values: string[] | null; actorUserId: string; locale: Locale }
): Promise<{ ok: true } | { error: RefreshChoiceError }> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return { error: "not_found" };
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  if (!state.choices_to_refresh.includes(params.key)) return { error: "not_refreshable" };

  const label = ctx.openChoices.find((c) => c.key === params.key)?.label ?? params.key;
  if (params.values !== null) {
    const nextChoices = { ...ctx.characterData.choices, [params.key]: params.values };
    const resolved = await ctx.resolveChoicesWith(nextChoices);
    if (!isValidRefreshAnswer(resolved.open.find((c) => c.key === params.key), params.values)) return { error: "invalid_answer" };
    const written = await updateBlockWithVersionCheck(supabase, {
      id: ctx.characterBlockRow.id,
      expectedVersion: ctx.characterBlockRow.version,
      display: ctx.characterBlockRow.display,
      data: { ...ctx.characterData, choices: nextChoices } as unknown as Json,
      visibilityLevel: ctx.characterBlockRow.visibility_level,
      visibilityScopeId: ctx.characterBlockRow.visibility_scope_id,
    });
    if (written === null) return { error: "version_conflict" };
  }

  const sessionId = params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null;
  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: { choices_to_refresh: withoutRefresh(state.choices_to_refresh, params.key) },
    note: params.values !== null ? `${label} : choisi à nouveau` : `${label} : choix gardé`,
    sessionId,
    actor: "player",
    actorUserId: params.actorUserId,
  });
  return { ok: true };
}

export type PrepareSpellsError = "not_found" | "not_refreshable" | "no_spellbook" | PreparationRefusal | "one_swap_only" | "version_conflict";

/**
 * V3.2-219 — changer les sorts préparés d'un magicien après un repos long
 * (esquisse A : les étoiles du grimoire se rouvrent). Le repos long met
 * `PREPARED_SPELLS_REFRESH_KEY` dans les choix rouverts ; tant qu'il y est,
 * chaque enregistrement réécrit la liste, sans le retirer (en solo, l'action
 * suivante referme la préparation, `turnLoop.ts`). Le budget vient de la
 * classe (`budgetDeSortsDeClasse`, le même calcul que l'assistant) ; les
 * sorts, du grimoire seulement (`checkPreparation`).
 */
export async function prepareSpells(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string | null;
    prepared: string[];
    cantripSwap: { from: string; to: string } | null;
    actorUserId: string;
    locale: Locale;
  }
): Promise<{ ok: true } | { error: PrepareSpellsError }> {
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return { error: "not_found" };
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  // V4-129 : après un repos court, la Mémorisation de sort n'ouvre qu'un échange (sans sort mineur).
  const libre = state.choices_to_refresh.includes(PREPARED_SPELLS_REFRESH_KEY);
  const memorisation = !libre && state.choices_to_refresh.includes(MEMORIZE_REFRESH_KEY);
  if (!libre && !memorisation) return { error: "not_refreshable" };
  if (memorisation && params.cantripSwap) return { error: "one_swap_only" };
  const spellcastingRow = ctx.spellcastingBlockRow;
  const classe = ctx.characterData.classes.find((c) => c.class.kind === "rule" && SPELLBOOK_CLASSES.has(c.class.key));
  if (!spellcastingRow || !ctx.spellcastingData || !classe || classe.class.kind !== "rule" || !hasSpellbook(ctx.spellcastingData)) return { error: "no_spellbook" };

  const classKey = classe.class.key;
  const [blocsDeClasse, meta] = await Promise.all([
    resolveEntryBlocksInRuleset(supabase, ctx.rulesetId, classKey),
    params.cantripSwap ? readSpellMeta(supabase, ctx.rulesetId, [params.cantripSwap.from, params.cantripSwap.to]) : Promise.resolve({}),
  ]);
  const blocs = [...(blocsDeClasse?.blocksByType ?? new Map<string, unknown>())].map(([blockType, data]) => ({ blockType, data }));
  const budget = budgetDeSortsDeClasse(classKey, classKey, classe.level, ctx.characterData.abilities.base, blocs);
  if (!budget) return { error: "no_spellbook" };

  const verdict = checkPreparation({
    spellcasting: ctx.spellcastingData,
    prepared: params.prepared,
    budget: budget.spellsAllowed,
    cantripSwap: params.cantripSwap,
    meta,
    spellList: budget.spellList,
  });
  if (!verdict.ok) return { error: verdict.reason };
  if (memorisation && !checkMemorisation({ spellcasting: ctx.spellcastingData, prepared: params.prepared })) return { error: "one_swap_only" };

  const written = await updateBlockWithVersionCheck(supabase, {
    id: spellcastingRow.id,
    expectedVersion: spellcastingRow.version,
    display: spellcastingRow.display,
    data: { ...ctx.spellcastingData, known: verdict.known, prepared: verdict.prepared } as unknown as Json,
    visibilityLevel: spellcastingRow.visibility_level,
    visibilityScopeId: spellcastingRow.visibility_scope_id,
  });
  if (written === null) return { error: "version_conflict" };
  // V4-129 : l'échange de la Mémorisation fait, la clé tombe (un seul échange par repos court).
  const change = verdict.prepared.join("|") !== ctx.spellcastingData.prepared.join("|");
  if (memorisation && change) {
    await applyRuntimeStateChange(supabase, {
      entityId: params.entityId,
      campaignId: params.campaignId,
      patch: { choices_to_refresh: withoutRefresh(state.choices_to_refresh, MEMORIZE_REFRESH_KEY) },
      note: "Mémorisation de sort : un sort préparé échangé",
      sessionId: params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null,
      actor: "player",
      actorUserId: params.actorUserId,
    });
  }
  return { ok: true };
}


/**
 * V3.1-130 — les effets du personnage au repos : seulement les siens (un repos
 * ne touche pas les effets des autres). Une panne ne défait pas le repos,
 * acquis, mais se voit dans la console.
 */
async function expireOwnEffectsAtRest(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; rest: "short" | "long"; actorUserId: string }
): Promise<void> {
  try {
    await expireFeatureEffects(supabase, {
      campaignId: params.campaignId,
      events: [{ kind: "rest", rest: params.rest }],
      callerId: params.actorUserId,
      onlyBearer: params.entityId,
      ownEntityId: params.entityId,
    });
  } catch (err) {
    console.error("Expiration des effets au repos impossible", params.entityId, err);
  }
}
