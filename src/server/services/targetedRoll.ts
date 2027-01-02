import { actionDeFiche } from "@/src/core/rules/actionDeCreature";
import { noterLesManifestations } from "@/src/server/services/savoirDesObjets";
import { casserLArme } from "@/src/server/services/casseDArme";
import { armeDuSac } from "@/src/core/butin/objetAssemble";
import { bloqueLesSoinsALaTouche, marqueDeSoinsBloques, phraseDeSoinBloque } from "@/src/core/rules/soinsBloques";
import { emplacementGardePour } from "@/src/core/rules/briseurDeSorts";
import "server-only";
import { estUneDetection } from "@/src/core/rules/reveler";
import { represaillesDesEffets } from "@/src/core/rules/represailles";
import { ciblesQuiSeSouviennent } from "@/src/core/rules/spellCast";
import { elanDeLaLigne } from "@/src/core/rules/dernierPas";
import { chargeDuTexte, renverseeParLaCharge } from "@/src/core/rules/compagnonPrimitif";
import { trancherLesDesarmements } from "@/src/server/services/desarmementALaTable";
import { attaqueRefuseeParLeDesarmement } from "@/src/core/rules/desarmement";
import { turnStamp } from "@/src/core/rules/rollWindow";
import { PROPRIETE_MAINS_NUES } from "@/src/core/rules/moine";
import { defensesAvecLesZones, estUnProjectile } from "@/src/core/rules/zones";
import { daterSortMineurBlessant, ouvreLaVitalite } from "@/src/server/services/vitalitePuissante";
import type { RefusIntervention } from "@/src/core/rules/clerc";
import { trancherLesRelevers } from "@/src/server/services/releverParReaction";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import { briquesDeLEffet, effectFromRow, evenementsDesAuteurs, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { demandeDeMalediction, maledictionALaTouche } from "@/src/core/rules/maledictionDuLycanthrope";
import { bonusDechirant } from "@/src/core/rules/barbare";
import { attaqueIrresistible, donPris, FAVEUR_IRRESISTIBLE, surmonterLesResistances } from "@/src/core/rules/faveursEpiques";
import { DECHARGE_REPULSIVE, repousseParDecharge, sortsDesignes } from "@/src/core/rules/occultiste";
import { barbareAuxDegatsDeLaTable, barbareAvantLeJet, type ActiverTemerite } from "@/src/server/services/barbareAuJet";
import { allieAuContact, defensesEnSituation, faitsDeSauvegarde, jetEnSituation, lisLeTypeDeLaCible, lisLesMarques, litLaSituation, litLeSoleil, modificateursDesTraits, type FaitsDuJet } from "@/src/core/rules/situation";
import { effetsDuCombat, marquesSurLaCible, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { coupSurLesDoublesALaTable } from "@/src/server/services/doublesALaTable";
import { horsDAtteinteEthere, MARQUE_ETHERE } from "@/src/core/rules/clignotement";
import { etatsVusPar } from "@/src/core/rules/reveleALaSource";
import { ceQueDonnentSesEffets } from "@/src/core/rules/effetsDuPnj";
import { protectionsSelonLaSource } from "@/src/server/services/typesDesSources";
import { attaqueInvestie, lancerDepuis } from "@/src/core/rules/pacteDeLaChaine";
import { sauvegardeALaTouche, type IssueALaTouche } from "@/src/core/rules/sauvegardeALaTouche";
import { DAMAGE_TYPE_LABELS_FR, npcAttackFromAction, resoudreJetPnj } from "@/src/core/rules/npcRolls";
import { concentrationDeLaLigne, demandesDeConcentrationDesPj, jetsDeConcentrationDesPnj } from "@/src/server/services/concentrationDesPnj";
import { weaponRollProperties } from "@/src/core/rules/srdMapping";
import { armeMagique, clesDesAptitudes, rollBonus } from "@/src/core/rules/sheet";
import { rangerLesFaits, ref } from "@/src/core/plume/fait";
import { direLeChangement } from "@/src/server/services/faitsDuCombat";
import { faitsRecueillis } from "@/src/server/services/recueilDesFaits";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { budgetOf, type SceneState } from "@/src/core/rules/scene";
import { spendFromBudget, type BudgetKind } from "@/src/core/rules/actionBudget";
import { applyEffects, defensesAvecReductions, defensesFromStatBlock, type ApplyResult, type TurnActor, type TurnChange } from "@/src/core/rules/turn";
import { eventsForAttack, eventsForDamage } from "@/src/core/rules/gameEvents";
import { reglesDeChute } from "@/src/server/services/chuteAZero";
import { offrirLesRattrapagesALaTable } from "@/src/server/services/rattrapageOffre";
import { chiffrerLeConvoque } from "@/src/server/services/convoqueALaTable";
import { reservoirDesUsages } from "@/src/core/rules/reservoir";
import { contreMarqueDeLEtiquette } from "@/src/core/rules/convocation";
import { compagnonALaTable, engagementDuFamilier, estUnFamilier, payerAttaqueDuFamilierALaTable, payerOrdreDuCompagnonALaTable, type PaiementALaTable } from "@/src/server/services/familierALaTable";
import { armeDePacteLiee, attaquesParActionAvec, avecLePacte } from "@/src/core/rules/pacteDeLaLame";
import { frappeSousLaCrosse, sousLaCrosse } from "@/src/core/rules/crosseDesDruides";
import { botteParLaPratique, competenceDeLArme, nombresDuCoup } from "@/src/core/rules/competences";
import { apprendreDuJet } from "@/src/server/services/pratique";
import { combineAdvantage, resolveAttackRoll, resolveDamageRoll, resolveTypedBonusDice, type AttackRollResult } from "@/src/core/rules/action";
import { desEnSituationDuPorteur } from "@/src/core/rules/durableEffects";
import { enPleinSoleil, perceptionConditions, sensesFromStatBlock, type Perceiver } from "@/src/core/rules/perception";
import { avantageContreInsaisissable, conditionSournoise, optionsDeFrappe, MAIN_DU_MAGE, porteUneTrousseDEmpoisonneur, prochesDeLaMainDuMage, SNEAK_ATTACK } from "@/src/core/rules/roublard";
import { tailleDe } from "@/src/core/rules/lutte";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import { attackSightFor, lumiereDuLanceurEnPlace, lumiereEnPlace, recomputeMasking, touchesPerception } from "@/src/server/services/combatPerception";
import type { FiredEvent, ResolvedEffect } from "@/src/core/rules/triggers";
import { attackVerdict, damageAfterSave, estObjetDeSort, isOutOfFight, objetDeSortDe, type AttackVerdict } from "@/src/core/rules/targeting";
import { creatureTypeOf, etiquettesDeCreature, isValidTarget, typeDeCreatureSrd, type TargetProfile, type TargetRefusal } from "@/src/core/rules/targetRestriction";
import { effectsForSaveOutcome, etatsEnJeuDeLaDemande, zSaveRequestEffect, type SaveRequestEffect } from "@/src/core/rules/saveRequest";
import { conditionsWithSource, etatsDeLaLanceuse, saveRuleOutcome, effetsAvecSource, typesDeDegatsDuSort } from "@/src/core/rules/forcedSaveFailure";
import { etatsDeLaLanceuseCeTour } from "@/src/server/services/etatsAuLancer";
import { cleDansLesDefinitions, critiqueSelonEtats, estAuContact, immunitesDEtat, nomDEtat, profilDEtats, rompLaConcentration, sauvegardeSelonEtats, situationDAttaque } from "@/src/core/rules/etats";
import { breakConcentration } from "@/src/server/services/concentration";
import { listFeatureEffectsForBearers, listItemCurseEffectsForEntity } from "@/src/server/repos/activeEffects";
import { bouclierSansPositions, cibleAttireeParUnBouclier, rayonDAttraction } from "@/src/core/rules/maledictions";
import { abriRecuDesAuras, aurasDeDefensePour, esquivesDesAurasPour, aurasDeLaLanceusePourSauvegardes, immunitesDEtatDesCibles, immunitesDesLignesAvecEtats, type CibleDUnEtat } from "@/src/server/services/combatAuras";
import { ABRI_IMPORTANT, ABRI_PARTIEL, abriApresLesRegles, abriLePlusFort, nomDeLAbri } from "@/src/core/rules/abri";
import { abriDuPlan, lireObstacles } from "@/src/server/services/obstaclesDuCombat";
import { murEntreLesLignes, murQuiDevieEntreLesLignes } from "@/src/server/services/zonesLecture";
import { abriTotalDEngloutissement } from "@/src/core/rules/declencheursDeMonstre";
import { briquesDesZonesPour, effetsDesZonesPour, enPleinSoleilParUneZone, reussiteSansDegatsParLesZones } from "@/src/server/services/zonesLecture";
import { tirDuPjALaTable, tirerUneMunition } from "@/src/server/services/tirDuPj";
import { lancerALaTable } from "@/src/server/services/armesEnJeuSolo";
import { avecUneMunitionTiree } from "@/src/core/rules/armesEtArmures";
import { effetDuSortSurLeMur, faireTomberLeMur, frapperLePanVise, lirePanVise, type PanVise } from "@/src/server/services/pansDeMur";
import { insertSaveRequest } from "@/src/server/repos/saveRequests";
import { naturalD20FromTrace } from "@/src/core/dice/rollAttribution";
import { formatFormulaNode } from "@/src/core/formula/format";
import type { TraceStep } from "@/src/core/formula/evaluate";
import { rollsForDisplay, type RollDisplay } from "@/src/core/dice/diceTool";
import { degatsSortMineurAppuye, sortAppuye, protegesFaconneur, SCULPT_SPELLS } from "@/src/core/rules/magicien";
import { metamagie, metamagiesConnues } from "@/src/core/rules/ensorceleur";
import { avecSaCompetence,
  armeDuPersonnage,
  castSpell,
  type CastSpellOutcome,
  readSpellMechanics,
  resolveCharacterActionContext,
  rollSpellAttack,
  rollWeaponAttack,
  rollWeaponDamage,
  type CharacterActionContext,
} from "@/src/server/services/characterActions";
import { fireTriggersForCharacter } from "@/src/server/services/triggerRuntime";
import { brulureALaTouche, proposerLaRiposte, suiteDeLaTouche, type SuiteDeLaTouche } from "@/src/server/services/pouvoirsDuConvoqueTable";
import { ecrireLaTenue } from "@/src/server/services/tenueDEtat";
import { jouerLesEclats } from "@/src/server/services/eclatsDesConvoques";
import { proposerReactionsALaTable, suspendrePourContresort } from "@/src/server/services/reactionsTableOffre";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import {
  applySignedEngineChange,
  cleDesJetons,
  readCombatEffectsForEngine,
  readCombatParticipantsSigned,
  signDamageToken,
  verifyDamageToken,
  type EngineChangeLine,
  type JetonDegats,
} from "@/src/server/services/engineSigning";
import { canonicalJson } from "@/src/core/rules/engineChange";
import { randomUUID } from "node:crypto";
import { BRISEUR_DE_HORDES, DEFENSE_MULTIATTAQUE, MARQUE_DU_CHASSEUR, poserDefenseMultiattaque, PROIE_SUPERIEURE } from "@/src/core/rules/rodeur";
import { secondeProie } from "@/src/server/services/rodeurEnCombat";
import { RAISON_DU_VENT_FORT, ventFortSurLaScene } from "@/src/core/rules/milieu";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { advantageFromMarkers, conditionLabel, effectiveMastery, isWeaponMastered, masteryOnAttack, studiedAttackMark, type TacticalMastery } from "@/src/core/rules/weaponMastery";
import { lancerUnDeDeBonus, rollDice } from "@/src/core/dice/roll";
import { attackFactForPlayer, describeChangeForPlayer } from "@/src/core/rules/playerFacing";
import { patchCombatParticipant } from "@/src/server/services/combats";
import { orderParticipants } from "@/src/server/services/combatOrder";
import { lycanthropesALaTable } from "@/src/server/services/lycanthropieALaTable";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { getCampaign } from "@/src/server/services/campaigns";
import { getCombatById, getCombatParticipantById, listCombatParticipants, updateCombat, type CombatParticipantRow } from "@/src/server/repos/combats";
import { reductionsALaTable } from "@/src/server/services/reductionsALaTable";
import { cibleNAPasJoue } from "@/src/server/services/combatOrder";
import { armeDAptitude, ouvreUneAttaqueEnPlus } from "@/src/core/rules/armesDAptitude";
import { CONTACT_METRES } from "@/src/core/rules/geometry";
import { botteEnPlusJouee } from "@/src/core/rules/botteEnPlus";
import { coupHorsDAllonge } from "@/src/server/services/allongeDuPj";
import { fauvesDeLAttaque } from "@/src/server/services/fauvesDuCoup";
import { cleesSousLEau, defensesSousLEau, MARQUE_SOUS_L_EAU } from "@/src/core/rules/combatsParticuliers";
import { annonceDePoussee } from "@/src/server/services/annonceDePoussee";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { malusDuRetourDuPnj } from "@/src/server/services/malusDuRetour";
import { finDEffetsSolo, releverUnMort, revelationSolo } from "@/src/server/services/revelerReleverDissiperSolo";
import { insertDiceRoll } from "@/src/server/repos/diceRolls";
import { getRuleEntryForWorld } from "@/src/server/services/rules";
import { ABILITY_LABELS, type Ability } from "@/src/core/rules/abilities";
import { COUP_AU_BUT, desRadiantsDuCoupAuBut } from "@/src/core/rules/coupAuBut";
import { payerALaTable } from "@/src/server/services/magieDuMonde";
import { payerLancerDObjet, preparerLancerDObjet, refusDObjet, type ItemCastRefusal, type LancerDObjetPrepare } from "@/src/server/services/objetsQuiLancent";
import { serverRng } from "@/src/server/services/rng";
import { reduireParLesJetonsALaTable } from "@/src/server/services/jetonsALaTable";
import { decrireDesSaisis, rngDeLaTable } from "@/src/core/dice/deLaTable";
import { jouerSortDeZoneALaTable, type DemandeDeZone } from "@/src/server/services/sortDeZoneALaTable";
import type { ReserveARepartir } from "@/src/server/services/jetonDeReserve";
import { ouvrirDemandesDeZone } from "@/src/server/services/demandesDeZone";
import { poserTenues, tenueDe } from "@/src/server/services/tenirEtatsALaTable";
import { ciblesDuMot, secondeCibleAPortee } from "@/src/core/rules/motsDePouvoir";
import { lireSauvegarde } from "@/src/server/services/sortDeZoneALaTable";
import { decompterResistancesLegendaires } from "@/src/server/services/resistanceLegendaire";
import { ecrireUsages, ecrireUsagesSignes } from "@/src/server/services/ecrireUsages";
import type { TriggerActorState } from "@/src/core/rules/triggers";
import { resolveEntryBlocksInRuleset } from "@/src/server/services/rules";
import { zEffectsBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { CONDITION_LABELS_FR } from "@/src/i18n/fr";
import { sauvegardesALaTouche } from "@/src/core/rules/chargeDuSort";
import type { TenueDEtat } from "@/src/core/rules/saveRequest";
import { loadMonsterBlocks, targetSaveBonus, traitsDeLaLigne, type MonsterBlocks } from "@/src/server/services/participantSave";
import { revientDeZero } from "@/src/server/services/creaturesLegendaires";
import { MARQUE_REGENERE_A_ZERO } from "@/src/core/rules/legendaires";
import { attaquesParActionDesActions } from "@/src/core/rules/multiattaque";
import { botteDeLAttaque, maitriseLesArmes, modDeLAttaquePnj } from "@/src/core/rules/bottesDesPnj";
import { maitriseDuFp } from "@/src/core/rules/lutte";
import { armesAvecBottes } from "@/src/server/services/bottesDesPnj";

export { targetSaveBonus };
import type { TargetedRollInput } from "@/lib/combats/schemas";
import { expirerLesEffetsDeLaSource, expireFeatureEffects, expirerApresGeste } from "@/src/server/services/effectExpiry";
import { afflictionsAuxDegats, ficheDesAfflictions, type MoteurDesAfflictions, type PorteurDAffliction } from "@/src/server/services/afflictionsEnBase";
import type { TriggerEvent } from "@/src/core/rules/triggers";
import { parseFormula } from "@/src/core/formula/parser";
import { exigencesDuJet, outcomeOf, partsDesDegats, type PendingRoll } from "@/src/core/rules/rollWindow";
import { ARME_SACREE } from "@/src/core/rules/armeSacree";
import type { ActiverArmeSacree } from "@/src/server/services/armeSacree";

/** V4-146 : pourquoi l'Arme sacrée n'a pas pris, dit au journal du jet. */
const RAISON_ARME_SACREE: Readonly<Record<string, string>> = {
  not_enough_resource: "plus de Conduit divin",
  weapon_not_held: "il faut une arme de corps à corps tenue",
  feature_not_owned: "sa fiche ne le permet pas",
};
import { gatherReactors, interveneOnRoll, lignesDeDetour, nomsDesReactions, reactionsDesAllies, type ReactorPool } from "@/src/server/services/rollWindows";
import { detournementPossible } from "@/src/server/services/detournerLAttaque";
import { activationLimitAllows, daterPourLeTour, faitCeTour, spendTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";

/** V4-197 (Fureur bestiale) : la clé du tour du maître qui date la première touche de son compagnon sur sa proie marquée. */
const CLE_FUREUR_MARQUEE = "fureur-marquee";
import { jetsDArme, type SortDuJet } from "@/src/core/rules/optionsAuJet";
import type { RollGesture, RollOptionRoll } from "@/src/core/schemas/rule-blocks/rollOptions";
import type { JouerLesOptions, OptionCochee } from "@/src/server/services/optionsAuJet";
import type { FrappeDuMoine, TechniqueDuMoine } from "@/src/core/schemas/techniquesDuMoine";
import { ONCE_MAGIE } from "@/src/core/rules/turnBudget";
import { FAVEUR_DEPLACEMENT_DIMENSIONNEL } from "@/src/core/rules/faveursEpiques";
import { poisonAuCoupDeLaTable } from "@/src/server/services/poisonALaTable";
import { niveauDe } from "@/src/server/services/niveauDePersonnage";

type TypedClient = SupabaseClient<Database>;


/**
 * V3.1-105 (ADR 0042) — le cœur commun de résolution.
 *
 * Deux parties, deux appelants :
 * - `applyResolvedEffects` — APPLIQUER des effets déjà résolus aux acteurs
 *   d'un tour (le personnage qui agit, les participants du combat), les
 *   écrire et les journaliser. Extrait tel quel de la boucle de tour du solo
 *   (`turnLoop.ts`), qui l'appelle désormais ; la table l'appelle aussi.
 * - `resolveTargetedRoll` — la table : un jet ciblé (attaque, dégâts, sort à
 *   attaque, sort à sauvegarde, soin) contre un participant du combat en
 *   cours, lancé par le serveur (règle 8), tranché par le moteur, appliqué.
 *
 * Aucun modèle d'IA ici (`targetedRoll.noAi.test.ts`).
 */

// ---------------------------------------------------------------------------
// Appliquer
// ---------------------------------------------------------------------------

/** Les PV, états, jets contre la mort et le budget d'un personnage qui agit. */
async function loadActor(
  supabase: TypedClient,
  params: { campaignId: string; entityId: string; hpMax: number; budgetSpeed: number; scene: SceneState | null }
): Promise<TurnActor> {
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  return {
    hp: { current: state.hp.current, max: params.hpMax, temp: state.hp.temp },
    conditions: [...state.conditions],
    deathSaves: { ...state.death_saves },
    resources: { ...state.resources },
    budget: params.scene ? budgetOf(params.scene, params.entityId, params.budgetSpeed) : { action: 1, bonus: 1, reaction: 1, movement: params.budgetSpeed, free: 1 },
    // V4-197 (Égide arcanique) : son réservoir, s'il en porte un (ses usages déjà lus).
    ...withReservoir(state.resources),
  };
}

/** V4-197 (Égide arcanique) : le réservoir que portent ces usages, prêt à étaler dans un acteur. */
function withReservoir(usages: Readonly<Record<string, number>>): { reservoir?: NonNullable<TurnActor["reservoir"]> } {
  const r = reservoirDesUsages(usages);
  return r ? { reservoir: r } : {};
}

/** Une phrase par changement — c'est ce que l'écran affiche et ce que la narration recevra. */
function describeChange(change: TurnChange, nameOf: (id: string) => string): string | null {
  switch (change.kind) {
    case "hp":
      return `${nameOf(change.who)} : ${change.from.current} → ${change.to.current} PV (${change.note})`;
    case "condition":
      return `${nameOf(change.who)} ${change.added ? "subit" : "n'a plus"} : ${conditionLabel(change.key)}`;
    case "zone":
      return `${nameOf(change.who)} passe de ${change.from} à ${change.to}`;
    case "budget":
      return `${nameOf(change.who)} — ${change.budget} : ${change.from} → ${change.to}${change.overBudget ? " (hors budget)" : ""}`;
    case "resource":
      return `${nameOf(change.who)} — ${change.key} : ${change.from} → ${change.to}`;
    case "roll":
      return `${change.label} : ${change.value}${change.note ? ` — ${change.note}` : ""}`;
    case "drop_to_zero":
      return change.text;
    case "heal_blocked":
      return phraseDeSoinBloque(nameOf(change.who));
    case "absorbed":
      return `${change.label} de ${nameOf(change.who)} prend ${change.amount} dégâts à la place de ${nameOf(change.pour)}`;
    case "hint":
    case "ignored":
      return null;
  }
}

/**
 * Sans scène en base, le tour se joue quand même : on en fabrique une, le
 * temps de l'appliquer, et on ne l'écrit pas. Une règle qui déplace
 * quelqu'un n'aura alors rien à déplacer et le dira.
 */
export function emptySceneFor(existing: SceneState | null): SceneState {
  return (
    existing ?? {
      __v: 4,
      locationId: "hors-scene",
      present: [],
      time: { day: 1, hour: 8, minute: 0 },
      lighting: "bright",
      activeCombatId: null,
      recentEvents: [],
      budgets: {},
      sketches: [],
      weather: null,
    }
  );
}

/**
 * Fait partir les déclencheurs d'un personnage pour des événements déjà
 * émis. Une règle maison cassée n'emporte jamais un jet acquis : l'échec est
 * CONSIGNÉ en indication, jamais tu (CLAUDE.md).
 */
export async function fireActorTriggers(
  supabase: TypedClient,
  params: { ctx: CharacterActionContext; actorEntityId: string; campaignId: string; events: readonly FiredEvent[]; scene: SceneState | null }
): Promise<ResolvedEffect[]> {
  if (params.events.length === 0) return [];
  const effects: ResolvedEffect[] = [];
  const runtime = await getEntityRuntimeState(supabase, params.actorEntityId, params.campaignId);
  for (const event of params.events) {
    try {
      const out = await fireTriggersForCharacter(supabase, {
        rulesetId: params.ctx.rulesetId,
        subject: params.actorEntityId,
        sheet: params.ctx.sheet,
        runtime,
        event,
        scene: params.scene ?? undefined,
        garde: { entityId: params.actorEntityId, campaignId: params.campaignId },
      });
      effects.push(...out.effects);
    } catch (err) {
      effects.push({
        action: "narrate_hint",
        text: `Règle non évaluée sur « ${event.event} » : ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }
  return effects;
}

export interface ApplyEffectsOutcome {
  applied: ApplyResult;
  persisted: string[];
  changes: string[];
  hints: string[];
  ignored: string[];
  applicationEventId: string | null;
  /** V4-109 : les acteurs tombés à 0 PV dans ce lot (clés du tour). */
  tombes: string[];
}

/**
 * Applique des effets résolus et les écrit.
 *
 * Les acteurs : le personnage qui agit (s'il y en a un — un monstre du combat
 * n'a pas de fiche), et chaque participant du combat, sous la clé
 * `participant:<id>`. Un participant qui est un PJ de la campagne porte ses
 * jets contre la mort (ADR 0036 §8).
 *
 * La persistance : un participant par `patchCombatParticipant`, qui écrit
 * aussi l'état de jeu d'un PJ et journalise un événement `combat` annulable
 * (« ↶ Annuler » de l'écran d'initiative) ; le personnage qui agit par
 * `applyRuntimeStateChange`. Puis un `rule_application` qui dit, en clair,
 * ce qui a changé.
 */
/** V4-94 : le moteur des afflictions, bâti ici (ADR 0054 : `afflictions.ts` importe ce fichier, pas l'inverse). */
function moteurDesAfflictionsSurPlace(): MoteurDesAfflictions {
  return {
    async fiche(sb, entityId, campaignId) {
      const ctx = await resolveCharacterActionContext(sb, entityId, campaignId, "fr");
      return ctx ? ficheDesAfflictions(ctx) : null;
    },
    appliquer: (sb, params) => applyResolvedEffects(sb, params),
  };
}

export async function applyResolvedEffects(
  supabase: TypedClient,
  params: {
    campaignId: string;
    callerId: string;
    actor: { entityId: string; name: string; hpMax: number; speed: number } | null;
    /** La scène du tour (budgets, zones) ; `null` : une scène vide, jamais écrite ici. */
    scene: SceneState | null;
    /** La dépense de CETTE action ; `null` : rien (une résolution chaînée, ou la table). */
    spend: BudgetKind | null;
    effects: ResolvedEffect[];
    note: string;
    fromEventId: string | null;
    combatId: string | null;
    /**
     * V3.1-104 (ADR 0041) : l'appelant est un joueur. Ce qui n'est pas à lui
     * (participants du combat, état de jeu d'un autre personnage) s'écrit par
     * un changement SIGNÉ ; seul son personnage (`ownEntityIds`) s'écrit
     * directement. Absent : écriture directe (le MJ).
     */
    signedWrites?: { ownEntityIds: ReadonlySet<string>; /** Le `nonce` du jeton de dégâts : la base refuse qu'il serve deux fois. */ nonce?: string };
    /** V3.1-107 : les participants déjà lus (lecture signée d'un joueur) ; absent : lus ici. */
    participants?: CombatParticipantRow[];
    /** V3.1-149 : l'appelant est le MJ d'une table : le journal reçoit les phrases des joueurs, les chiffres vont à part. */
    gmJournal?: boolean;
    /** V3.1-169 (ADR 0077) : défenses aux dégâts par clé d'acteur, appliquées d'office aux dégâts typés. */
    defenses?: Readonly<Record<string, TurnActor["defenses"]>>;
    /**
     * V4-173 : les lignes de PJ dont la sauvegarde de concentration attend une réaction aux dégâts subis (Défense du
     * chasseur supérieure, offerte après coup) ; elle sera demandée à sa reprise, sur les dégâts réduits.
     */
    concentrationPlusTard?: ReadonlySet<string>;
  }
): Promise<ApplyEffectsOutcome> {
  const participants = params.participants ?? (params.combatId ? await listCombatParticipants(supabase, params.combatId) : []);
  const pcEntityIds = participants.some((p) => p.entity_id)
    ? new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id))
    : new Set<string>();
  // V4-197 (Désarmement, esquisse A) : l'arme qui tombe, tranchée avant tout (rien à lâcher, ou le sac d'un PJ).
  const desarmements = await trancherLesDesarmements(supabase, {
    effects: params.effects,
    participants,
    pcEntityIds,
    campaignId: params.campaignId,
    callerId: params.callerId,
    ...(params.signedWrites ? { ownEntityIds: params.signedWrites.ownEntityIds } : {}),
  });
  params = { ...params, effects: desarmements.effects };

  const actors: Record<string, TurnActor> = {};
  const names: Record<string, string> = {};
  // V4-195 (Stabilisation) : une ligne à fiche qu'un sort stabilise porte ses jets contre la mort, même hors PJ (un compagnon).
  const stabilisees = new Set(params.effects.flatMap((e) => (e.action === "stabilize" ? [e.who] : [])));
  if (params.actor) {
    actors[params.actor.entityId] = await loadActor(supabase, {
      campaignId: params.campaignId,
      entityId: params.actor.entityId,
      hpMax: params.actor.hpMax,
      budgetSpeed: params.actor.speed,
      scene: params.scene,
    });
    names[params.actor.entityId] = params.actor.name;
  }
  for (const p of participants) {
    const key = `participant:${p.id}`;
    const isPc = p.entity_id !== null && pcEntityIds.has(p.entity_id);
    const porteSesJets = isPc || (p.entity_id !== null && stabilisees.has(key));
    actors[key] = {
      hp: { current: p.hp_current ?? 0, max: p.hp_max ?? p.hp_current ?? 0, temp: p.temp_hp },
      conditions: Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : [],
      resources: {},
      budget: { action: 1, bonus: 1, reaction: 1, movement: 9, free: 1 },
      ...(porteSesJets && p.entity_id
        ? await (async () => {
            const etat = await getEntityRuntimeState(supabase, p.entity_id!, params.campaignId);
            // V4-197 (Égide arcanique) : un PJ porte son réservoir sur sa ligne (le même état de jeu, déjà lu).
            return { deathSaves: { ...etat.death_saves }, ...(isPc ? withReservoir(etat.resources) : {}) };
          })()
        : {}),
      // V4-115 (F5) : une créature garde le type des dégâts subis jusqu'au début de son tour (Régénération du troll).
      ...(!isPc ? { memoireDesDegats: true } : {}),
    };
    names[key] = p.label;
  }
  for (const [who, d] of Object.entries(params.defenses ?? {})) {
    if (actors[who] && d) actors[who] = { ...actors[who], defenses: d };
  }
  // V4-188 : sous l'eau, tout a la Résistance au feu : une ligne marquée (la table), et en solo le personnage plongé
  // avec quiconque se bat au contact avec lui. Rien n'est lu de plus : les marques et la scène sont déjà là.
  const pjsPlonges = Object.keys(params.scene?.sousLEau ?? {});
  if (pjsPlonges.length > 0 || participants.some((p) => Array.isArray(p.conditions) && p.conditions.includes(MARQUE_SOUS_L_EAU))) {
    const pos = (r: CombatParticipantRow) => (r.pos_x !== null && r.pos_y !== null ? { x: Number(r.pos_x), y: Number(r.pos_y) } : null);
    const lignePj = participants.find((r) => r.entity_id !== null && pjsPlonges.includes(r.entity_id));
    const auContactDuPj = (r: CombatParticipantRow): boolean => {
      if (!lignePj || r === lignePj) return lignePj !== undefined;
      const a = pos(r);
      const b = pos(lignePj);
      if (a && b) return Math.hypot(a.x - b.x, a.y - b.y) <= CONTACT_METRES + 0.01;
      return r.entity_id === null || params.scene?.present.find((x) => x.entityId === r.entity_id)?.zone === "engaged";
    };
    const dansLEau = cleesSousLEau({
      lignes: participants.map((r) => ({ cle: `participant:${r.id}`, entityId: r.entity_id, etats: Array.isArray(r.conditions) ? r.conditions.filter((c): c is string => typeof c === "string") : [], auContactDuPj: auContactDuPj(r) })),
      pjsPlonges,
    });
    for (const who of dansLEau) if (actors[who]) actors[who] = { ...actors[who], defenses: defensesSousLEau(actors[who].defenses, true) };
  }
  // V4-130 (Rage aveugle), V4-131 (Aura de dévotion, Aura de courage) : un état posé à une créature qui en est
  // immunisée — par sa fiche de PJ, un effet qu'elle porte ou l'aura d'un PJ proche — ne prend pas.
  // Lu seulement quand un effet pose un état.
  const visesParUnEtat = [...new Set(params.effects.flatMap((e) => (e.action === "apply_condition" ? [e.who] : [])))].filter((who) => actors[who]);
  if (visesParUnEtat.length > 0) {
    const cibles = visesParUnEtat.map((who): CibleDUnEtat => {
      const participant = who.startsWith("participant:")
        ? (participants.find((x) => `participant:${x.id}` === who) ?? null)
        : (participants.find((x) => x.entity_id === who) ?? null);
      const pcEntityId = params.actor && who === params.actor.entityId ? who : participant?.entity_id && pcEntityIds.has(participant.entity_id) ? participant.entity_id : null;
      return { who, participant, pcEntityId };
    });
    const immunites = await immunitesDEtatDesCibles(supabase, { campaignId: params.campaignId, locale: "fr", participants, pcEntityIds, cibles });
    for (const [who, liste] of Object.entries(immunites)) actors[who] = { ...actors[who], conditionImmunities: liste };
  }

  // V4-195 (Lien de protection) : une créature liée reporte ses dégâts sur son lanceur. Lu seulement quand des dégâts
  // tombent : une lecture des effets des blessés ; chez une joueuse à la table, la lecture signée des effets du combat
  // (elle ne lit pas ceux des autres autrement), et le report s'écrit par le même changement signé que ses dégâts.
  const faitsDesJetons: string[] = [];
  const blessesIci = [...new Set(params.effects.flatMap((e) => (e.action === "deal_damage" && e.amount > 0 && actors[e.who] ? [e.who] : [])))];
  if (blessesIci.length > 0 && (!params.signedWrites || params.combatId)) {
    const ligneDe = (cle: string) => participants.find((p) => `participant:${p.id}` === cle || (p.entity_id !== null && p.entity_id === cle));
    const porteurs = new Map<string, string>();
    for (const who of blessesIci) {
      const l = ligneDe(who);
      porteurs.set(l?.entity_id && pcEntityIds.has(l.entity_id) ? l.entity_id : l ? `participant:${l.id}` : who, who);
    }
    const rows =
      params.signedWrites && params.combatId
        ? await readCombatEffectsForEngine(supabase, { campaignId: params.campaignId, combatId: params.combatId })
        : await listFeatureEffectsForBearers(supabase, {
            campaignId: params.campaignId,
            entityIds: [...porteurs.keys()].filter((k) => !k.startsWith("participant:")),
            participantIds: [...porteurs.keys()].filter((k) => k.startsWith("participant:")).map((k) => k.slice("participant:".length)),
          });
    const jetonsParLigne = new Map<string, ActiveDurableEffect[]>();
    for (const row of rows) {
      const porteur = row.combat_participant_id ? `participant:${row.combat_participant_id}` : (row.entity_id ?? "");
      const e = effectFromRow(row, porteur);
      const who = porteurs.get(porteur);
      // V4-197 (Bastion de loi) : le jeton d'une créature menée par le MJ (pas un PJ : lui répond dans sa fenêtre).
      if (e && who && !params.signedWrites && who.startsWith("participant:") && !pcEntityIds.has(e.bearer) && e.tokenGrants !== null && e.tokenUsesLeft > 0)
        jetonsParLigne.set(who, [...(jetonsParLigne.get(who) ?? []), e]);
      if (!e?.lieALaSource || !who) continue;
      // La source : sa clé d'acteur du tour (le personnage qui agit, ou sa ligne de combat).
      const ligneSource = actors[e.source] ? null : ligneDe(e.source);
      const vers = actors[e.source] ? e.source : ligneSource ? `participant:${ligneSource.id}` : null;
      if (vers && actors[vers]) actors[who] = { ...actors[who]!, lienDeDegats: { vers, label: e.label } };
    }
    if (jetonsParLigne.size > 0) {
      const reduits = await reduireParLesJetonsALaTable(supabase, { campaignId: params.campaignId, effects: params.effects, jetonsParLigne, noms: names });
      params = { ...params, effects: reduits.effects };
      faitsDesJetons.push(...reduits.faits);
    }
  }

  if (params.actor && params.spend !== null) {
    const spend = spendFromBudget(actors[params.actor.entityId].budget, params.spend);
    actors[params.actor.entityId] = { ...actors[params.actor.entityId], budget: spend.budget };
  }

  // V4-109 (A10) : un passage à blanc dit qui tombe à 0 PV ; seules leurs règles de chute sont lues (Acharnement,
  // Robustesse de mort-vivant), puis les effets s'appliquent pour de bon, la chute tranchée coup par coup.
  const aBlanc = applyEffects({ scene: params.scene ?? emptySceneFor(null), actors }, params.effects);
  const tombants = [...new Set(aBlanc.changes.flatMap((c) => (c.kind === "hp" && c.from.current > 0 && c.to.current === 0 ? [c.who] : [])))];
  const regles = tombants.length > 0 ? await reglesDeChute(supabase, { keys: tombants, participants, pcEntityIds, campaignId: params.campaignId, locale: "fr" }) : {};
  for (const [who, chute] of Object.entries(regles)) if (actors[who]) actors[who] = { ...actors[who], chuteAZero: chute };
  const applied = Object.keys(regles).length > 0 ? applyEffects({ scene: params.scene ?? emptySceneFor(null), actors }, params.effects) : aBlanc;
  // V4-115 (D11 + F5) : une créature qui régénère encore à 0 PV (le troll) en porte la marque : elle garde son tour,
  // où elle régénère, ou meurt. Une fiche lue par créature tombée, jamais à chaque coup.
  for (const who of Object.keys(applied.state.actors)) {
    const avant = actors[who];
    const apres = applied.state.actors[who];
    if (!who.startsWith("participant:") || !avant?.memoireDesDegats || !apres || avant.hp.current <= 0 || apres.hp.current > 0) continue;
    const row = participants.find((x) => `participant:${x.id}` === who);
    if (!row || apres.conditions.includes(MARQUE_REGENERE_A_ZERO)) continue;
    try {
      const campagne = await getCampaign(supabase, params.campaignId);
      if (campagne && (await revientDeZero(supabase, row, { worldId: campagne.worldId, locale: "fr" }))) {
        (applied.state.actors as Record<string, TurnActor>)[who] = { ...apres, conditions: [...apres.conditions, MARQUE_REGENERE_A_ZERO] };
      }
    } catch (err) {
      console.error("Régénération à 0 PV non lue", who, err);
    }
  }
  const hintsRompues: string[] = [...faitsDesJetons];

  const persisted: string[] = [];
  const signes: EngineChangeLine[] = [];
  const nonSignables: string[] = [];
  for (const [who, after] of Object.entries(applied.state.actors)) {
    const before = actors[who];
    const changedHp = before.hp.current !== after.hp.current || before.hp.temp !== after.hp.temp;
    const changedConditions = before.conditions.join("|") !== after.conditions.join("|");
    const changedDeath =
      before.deathSaves !== undefined &&
      after.deathSaves !== undefined &&
      (before.deathSaves.success !== after.deathSaves.success || before.deathSaves.fail !== after.deathSaves.fail);
    if (!changedHp && !changedConditions && !changedDeath) continue;

    if (params.signedWrites && !params.signedWrites.ownEntityIds.has(who)) {
      // V3.1-104 : PV et états seulement — les jets contre la mort d'une autre
      // fiche ne sont pas dans la liste signable, le MJ les applique.
      const valeurs = {
        ...(changedHp ? { hp: after.hp.current, temp_hp: after.hp.temp } : {}),
        ...(changedConditions ? { conditions: after.conditions } : {}),
      };
      if (changedDeath) nonSignables.push(`Jets contre la mort de ${names[who] ?? who} : à appliquer par le MJ.`);
      if (Object.keys(valeurs).length === 0) continue;
      if (who.startsWith("participant:")) {
        const participantId = who.slice("participant:".length);
        signes.push({ kind: "participant", id: participantId, ...valeurs });
        // Un PJ du combat : son état de jeu suit, dans le même changement signé.
        const entite = participants.find((p) => p.id === participantId)?.entity_id;
        if (entite && pcEntityIds.has(entite)) signes.push({ kind: "runtime", id: entite, ...valeurs });
      } else {
        signes.push({ kind: "runtime", id: who, ...valeurs });
      }
      persisted.push(names[who] ?? who);
      continue;
    }

    if (who.startsWith("participant:")) {
      const participantId = who.slice("participant:".length);
      const row = await getCombatParticipantById(supabase, participantId);
      if (!row) continue;
      await patchCombatParticipant(supabase, {
        participantId,
        patch: {
          ...(changedHp ? { hpCurrent: after.hp.current, tempHp: after.hp.temp } : {}),
          ...(changedConditions ? { conditions: after.conditions } : {}),
          ...(changedDeath && after.deathSaves ? { deathSaves: after.deathSaves } : {}),
        },
        actorUserId: params.callerId,
        note: params.note,
      });
      persisted.push(names[who] ?? participantId);
      continue;
    }

    await applyRuntimeStateChange(supabase, {
      entityId: who,
      campaignId: params.campaignId,
      patch: {
        ...(changedHp ? { hp: { current: after.hp.current, temp: after.hp.temp } } : {}),
        ...(changedConditions ? { conditions: after.conditions } : {}),
        ...(changedDeath && after.deathSaves ? { death_saves: after.deathSaves } : {}),
      },
      note: params.note,
      sessionId: await getOrOpenSessionForCampaign(supabase, params.campaignId),
      actor: "player",
      actorUserId: params.callerId,
    });
    persisted.push(names[who] ?? who);
  }

  // V4-197 (Égide arcanique) : ce que les réservoirs ont pris, retiré de l'état de jeu de leur porteur.
  for (const c of applied.changes) {
    if (c.kind !== "absorbed") continue;
    const entite = c.who.startsWith("participant:") ? participants.find((p) => `participant:${p.id}` === c.who)?.entity_id : c.who;
    if (!entite) continue;
    if (params.signedWrites && !params.signedWrites.ownEntityIds.has(entite)) {
      nonSignables.push(`${names[c.who] ?? entite} : ${c.amount} points de ${c.label.toLowerCase()} pris, à décompter par le MJ.`);
      continue;
    }
    const etat = await getEntityRuntimeState(supabase, entite, params.campaignId);
    await applyRuntimeStateChange(supabase, {
      entityId: entite,
      campaignId: params.campaignId,
      patch: { resources: { ...etat.resources, [c.key]: Math.max(0, (etat.resources[c.key] ?? 0) - c.amount) } },
      note: `${params.note} : ${c.label} −${c.amount}`,
      sessionId: await getOrOpenSessionForCampaign(supabase, params.campaignId),
      actor: "system",
      actorUserId: params.callerId,
    });
  }

  // V4-109 (A10) : la ressource qui a payé la chute (Acharnement), sur l'état de jeu du personnage.
  for (const c of applied.changes) {
    if (c.kind !== "drop_to_zero" || !c.depense) continue;
    // V4-138 : le Présent des sauveurs se paie sur la fiche de l'occultiste, pas de celui qui tombe.
    const entite = c.depensePar ?? (c.who.startsWith("participant:") ? participants.find((p) => `participant:${p.id}` === c.who)?.entity_id : c.who);
    if (!entite || !(pcEntityIds.has(entite) || entite === params.actor?.entityId)) continue;
    if (params.signedWrites && !params.signedWrites.ownEntityIds.has(entite)) {
      nonSignables.push(`${names[c.who] ?? entite} : ${c.depense} dépensé, à décompter par le MJ.`);
      continue;
    }
    const etat = await getEntityRuntimeState(supabase, entite, params.campaignId);
    await applyRuntimeStateChange(supabase, {
      entityId: entite,
      campaignId: params.campaignId,
      patch: { resources: { ...etat.resources, [c.depense]: (etat.resources[c.depense] ?? 0) + 1 } },
      note: `${params.note} : ${c.depense} −1 (reste à 1 PV)`,
      sessionId: await getOrOpenSessionForCampaign(supabase, params.campaignId),
      actor: "system",
      actorUserId: params.callerId,
    });
  }

  if (signes.length > 0) {
    await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: signes, ...(params.signedWrites?.nonce ? { nonce: params.signedWrites.nonce } : {}) });
  }

  // V3.1-130 (ADR 0060 §3) : des dégâts subis font tomber les effets qui finissent ainsi (l'Effrayé d'Abjuration).
  // V4-114 : chaque coup dit son auteur et son camp (ses alliés au combat), pour les fins « du camp de la source » (Suggestion).
  const coups = params.effects.filter((e): e is Extract<ResolvedEffect, { action: "deal_damage" }> => e.action === "deal_damage" && e.amount > 0);
  const blesses = [...new Map(coups.map((e) => { const by = e.by ?? params.actor?.entityId; return [`${e.who}|${by ?? ""}`, { who: e.who, by }] as const; })).values()];
  const ligneDeLAuteur = (auteur: string) => participants.find((p) => `participant:${p.id}` === auteur || p.entity_id === auteur);
  // V4-247 : le camp des PJ compte leurs lignes (qui ne sont pas marquées alliées) avec leurs alliés.
  const equipe = (p: CombatParticipantRow) => p.is_ally || (p.entity_id !== null && pcEntityIds.has(p.entity_id));
  const campDe = (auteur: string): string[] => {
    const ligne = ligneDeLAuteur(auteur);
    if (!ligne) return [auteur];
    return participants.filter((p) => equipe(p) === equipe(ligne)).flatMap((p) => [`participant:${p.id}`, ...(p.entity_id ? [p.entity_id] : [])]);
  };
  /** V4-247 (Duel forcé) : l'auteur d'un coup sous toutes ses clés, pour les fins « un allié de la source blesse le porteur ». */
  const formesDe = (auteur: string): string[] => {
    const ligne = ligneDeLAuteur(auteur);
    return ligne ? [`participant:${ligne.id}`, ...(ligne.entity_id ? [ligne.entity_id] : [])] : [auteur];
  };
  // V4-197 (Voile psychique) : l'auteur des dégâts (`damage_dealt`) et celui qui impose une sauvegarde à une autre créature
  // (`forced_save`) font aussi tomber leurs effets qui finissent ainsi ; une lecture des effets seulement s'il y a l'un ou l'autre.
  const evenementsDeLAuteur = evenementsDesAuteurs(
    blesses,
    params.effects.filter((e) => e.action === "saving_throw"),
    params.actor?.entityId,
  );
  if (blesses.length > 0 || evenementsDeLAuteur.length > 0) {
    try {
      await expireFeatureEffects(supabase, {
        campaignId: params.campaignId,
        events: [...blesses.map(({ who, by }) => ({ kind: "game_event" as const, event: "damage_taken" as const, subject: who, ...(by ? { by: campDe(by), autre: formesDe(by) } : {}) })), ...evenementsDeLAuteur],
        callerId: params.callerId,
        callerIsGm: !params.signedWrites,
        combatId: params.combatId,
        participants,
        ...(params.actor ? { ownEntityId: params.actor.entityId } : {}),
      });
    } catch (err) {
      console.error("Expiration des effets aux dégâts impossible", err);
    }
    // V4-114 (Domination) : une créature blessée refait la sauvegarde d'un effet qui le demande à chaque dégât. Lu seulement
    // pour une ligne qui porte un état (ces effets en tiennent un : Charmé), au MJ ou en solo (écriture directe).
    if (params.combatId && !params.signedWrites) {
      const touchees = participants.filter((p) => Array.isArray(p.conditions) && p.conditions.length > 0 && blesses.some((b) => b.who === `participant:${p.id}` || (p.entity_id !== null && b.who === p.entity_id)));
      if (touchees.length > 0) {
        // Import différé : `repeatSaves` passe par la fiche du personnage, qui revient ici.
        const { rollRepeatSavesAtTurnEnd } = await import("@/src/server/services/repeatSaves");
        for (const ligne of touchees) {
          try {
            await rollRepeatSavesAtTurnEnd(supabase, { campaignId: params.campaignId, combatId: params.combatId, ending: ligne, actorUserId: params.callerId, quand: "damage_taken" });
          } catch (err) {
            console.error("JS répété aux dégâts impossible", ligne.id, err);
          }
        }
      }
    }
    // V4-195 (Fou rire) : des dégâts qu'une personne qui joue écrit elle-même : le JS refait par la voie signée ; le
    // total et le DD d'un monstre ne lui sont pas rendus (le fait dit seulement l'issue).
    if (params.combatId && params.signedWrites) {
      const touchees = participants.filter((p) => Array.isArray(p.conditions) && p.conditions.length > 0 && blesses.some((b) => b.who === `participant:${p.id}` || (p.entity_id !== null && b.who === p.entity_id)));
      if (touchees.length > 0) {
        const { jetsRepetesAuxDegatsSignes } = await import("@/src/server/services/repeatSaves");
        try {
          hintsRompues.push(...(await jetsRepetesAuxDegatsSignes(supabase, { campaignId: params.campaignId, combatId: params.combatId, lignes: touchees, pcEntityIds, callerId: params.callerId })));
        } catch (err) {
          console.error("JS répété aux dégâts (voie signée) impossible", err);
        }
      }
    }
  }

  // V4-94 : des dégâts réveillent le dormeur d'un poison et déclenchent la crise de la Fièvre rieuse (au MJ ou en solo).
  if (blesses.length > 0 && !params.signedWrites) {
    try {
      const faitsDesAfflictions = await afflictionsAuxDegats(supabase, {
        campaignId: params.campaignId,
        callerId: params.callerId,
        participants,
        pcEntityIds,
        blesses: coups.map((e) => ({ who: e.who, type: e.damage_type ?? null })),
        round: null,
        maintenant: 0,
        moteur: moteurDesAfflictionsSurPlace(),
      });
      if (faitsDesAfflictions.length > 0) hintsRompues.push(...faitsDesAfflictions);
    } catch (err) {
      console.error("Afflictions aux dégâts impossibles", err);
    }
  }

  // V4-95 : la Hache du berserker, en combat : un personnage blessé par une autre créature fait son JS contre la fureur.
  if (blesses.length > 0 && params.combatId && !params.signedWrites) {
    // Un PJ par son entité, un PNJ du wiki par sa ligne ; un monstre sans fiche par sa ligne (la hache que le MJ lui a mise en main).
    const porteurs = new Map<string, PorteurDAffliction>();
    for (const b of blesses) {
      const ligne = participants.find((l) => `participant:${l.id}` === b.who || l.entity_id === b.who);
      const entite = ligne?.entity_id ?? (pcEntityIds.has(b.who) ? b.who : null);
      if ((!entite && !ligne) || (entite && b.by === entite) || (ligne && b.by === `participant:${ligne.id}`)) continue;
      const estPj = entite !== null && pcEntityIds.has(entite);
      if (!estPj && !ligne) continue;
      const cle = estPj && entite ? entite : `participant:${ligne!.id}`;
      porteurs.set(cle, { cle, nom: ligne?.label ?? (entite ? names[entite] : undefined) ?? "Le personnage", entityId: entite, participant: ligne ?? null, estPj });
    }
    if (porteurs.size > 0) {
      try {
        const { fureurApresLesDegats } = await import("@/src/server/services/fureurDuBerserker");
        const faits = await fureurApresLesDegats(supabase, { campaignId: params.campaignId, blesses: [...porteurs.values()], moteur: moteurDesAfflictionsSurPlace() });
        if (faits.length > 0) hintsRompues.push(...faits);
      } catch (err) {
        console.error("Fureur du berserker aux dégâts impossible", err);
      }
    }
  }

  // V4-258 (Spasmes d'agonie) : une créature convoquée qui tombe à 0 PV explose. Coût : rien sans une telle chute.
  if (params.combatId) {
    const tombees = participants.filter((l) => l.summoned_by && !estObjetDeSort(l) && (actors[`participant:${l.id}`]?.hp.current ?? 0) > 0 && (applied.state.actors[`participant:${l.id}`]?.hp.current ?? 1) <= 0);
    if (tombees.length > 0) {
      try {
        hintsRompues.push(...(await jouerLesEclats(supabase, { campaignId: params.campaignId, combatId: params.combatId, ids: tombees.map((l) => l.id), lignes: participants, pcEntityIds, callerId: params.callerId, callerIsGm: !params.signedWrites, ...(params.signedWrites ? { ownEntityId: [...params.signedWrites.ownEntityIds][0] } : {}) })));
      } catch (err) {
        console.error("Explosion d'une créature convoquée impossible", err);
      }
    }
  }

  // V4-105 (D8) : un état qui rompt la concentration (Neutralisé, et ce qui l'inclut) vient d'être posé : la concentration du porteur tombe.
  // Lu seulement quand un état est posé ; seul le MJ, ou la joueuse sur son propre PJ, l'écrit ; celle d'un PNJ (sa ligne, V4-65), le MJ seul.
  // V4-197 (Rempart de force) : ceux que cet état neutralise ; les effets qu'ils ont posés avec la fin `source_incapacitated` tombent.
  const neutralises: string[] = [];
  for (const c of applied.changes) {
    if (c.kind !== "condition" || !c.added) continue;
    const definitions = await definitionsDEtatsDeLaCampagne(supabase, params.campaignId);
    if (!rompLaConcentration(profilDEtats({ conditions: [{ key: c.key, sourceId: null }], definitions }))) continue;
    neutralises.push(c.who);
    const ligne = c.who.startsWith("participant:") ? participants.find((p) => `participant:${p.id}` === c.who) : undefined;
    const entite = ligne ? ligne.entity_id : c.who;
    // Un PNJ ou un monstre (V4-65 : sa concentration vit sur sa ligne) : le MJ l'écrit, jamais une joueuse (ADR 0041).
    if (ligne && !(entite && pcEntityIds.has(entite))) {
      const sur = concentrationDeLaLigne(ligne);
      if (!sur || params.signedWrites) continue;
      await patchCombatParticipant(supabase, { participantId: ligne.id, patch: { concentration: null }, actorUserId: params.callerId, note: "Concentration rompue" });
      hintsRompues.push(`${ligne.label} perd sa concentration sur ${sur} (${nomDEtat(c.key, definitions)}).`);
      continue;
    }
    if (!entite || !(pcEntityIds.has(entite) || entite === params.actor?.entityId)) continue;
    if (params.signedWrites && !params.signedWrites.ownEntityIds.has(entite)) continue;
    try {
      const rompue = await breakConcentration(supabase, { entityId: entite, campaignId: params.campaignId, actorUserId: params.callerId });
      if (rompue.broken) hintsRompues.push(`${names[c.who] ?? entite} perd sa concentration (${nomDEtat(c.key, definitions)}).`);
    } catch (err) {
      console.error("Concentration non rompue après un état", entite, err);
    }
  }
  if (neutralises.length > 0) {
    try {
      const tombes = await expireFeatureEffects(supabase, {
        campaignId: params.campaignId,
        events: [...new Set(neutralises)].map((source) => ({ kind: "source_incapacitated" as const, source })),
        callerId: params.callerId,
        callerIsGm: !params.signedWrites,
        combatId: params.combatId,
        participants,
        ...(params.actor ? { ownEntityId: params.actor.entityId } : {}),
      });
      for (const t of tombes) hintsRompues.push(`${t.label} prend fin : sa source est Neutralisée.`);
    } catch (err) {
      console.error("Effets d'une source neutralisée non retirés", err);
    }
  }
  // V4-65 : un PNJ ou un monstre concentré qu'un coup touche fait son jet de Constitution, comme le personnage.
  const coupsSurPnj = applied.changes.flatMap((c) =>
    c.kind === "hp" && c.who.startsWith("participant:") && c.to.current + c.to.temp < c.from.current + c.from.temp
      ? [{ participantId: c.who.slice("participant:".length), degats: c.from.current + c.from.temp - (c.to.current + c.to.temp), aTerre: c.to.current <= 0 }]
      : []
  );
  const concentrations =
    coupsSurPnj.length > 0
      ? await jetsDeConcentrationDesPnj(supabase, { participants, coups: coupsSurPnj, pcEntityIds, callerId: params.callerId, joueur: params.signedWrites !== undefined, campaignId: params.campaignId })
      : { mj: [], publiques: [] };

  // V4-168 : à la table (journal du MJ, ou geste signé d'une joueuse), un PJ concentré qui perd des PV reçoit sa
  // sauvegarde de Constitution, une par coup, par la fenêtre des deux côtés ; tombé à 0 PV, sa concentration tombe
  // sans jet. Le solo et l'attaque d'opportunité lancent ce jet par le serveur (`jetsDeConcentration`).
  // Coût (QUOTAS) : rien sans PJ touché.
  if (params.combatId && (params.gmJournal || params.signedWrites)) {
    const coupsSurPj = applied.changes.flatMap((c) => {
      if (c.kind !== "hp" || !c.who.startsWith("participant:")) return [];
      const id = c.who.slice("participant:".length);
      const ligne = participants.find((p) => p.id === id);
      const degats = c.from.current + c.from.temp - (c.to.current + c.to.temp);
      if (params.concentrationPlusTard?.has(id)) return [];
      return ligne?.entity_id && pcEntityIds.has(ligne.entity_id) && degats > 0 ? [{ participantId: id, degats, aTerre: c.to.current <= 0 }] : [];
    });
    if (coupsSurPj.length > 0) {
      hintsRompues.push(
        ...(await demandesDeConcentrationDesPj(supabase, {
          campaignId: params.campaignId,
          combatId: params.combatId,
          callerId: params.callerId,
          originRollId: params.fromEventId,
          participants,
          coups: coupsSurPj,
          joueuses: new Map((await listCampaignCharacters(supabase, params.campaignId)).map((c) => [c.entity_id, c.user_id])),
          locale: "fr",
          callerIsGm: !params.signedWrites,
        }))
      );
    }
  }

  // V4-224 : un PJ maudit par un lycanthrope tombé à 0 PV se relève lycanthrope sous la coupe du MJ (sa fiche stabilisée).
  if (params.combatId) {
    const tombesPj = [...new Set(applied.changes.flatMap((c) => (c.kind === "hp" && c.from.current > 0 && c.to.current <= 0 ? [c.who] : [])))]
      .map((who) => participants.find((x) => `participant:${x.id}` === who || (x.entity_id !== null && x.entity_id === who)))
      .filter((l): l is CombatParticipantRow => l !== undefined && l.entity_id !== null && pcEntityIds.has(l.entity_id));
    if (tombesPj.length > 0) hintsRompues.push(...(await lycanthropesALaTable(supabase, { campaignId: params.campaignId, combatId: params.combatId, tombes: tombesPj, callerIsGm: !params.signedWrites })));
  }
  const nameOf = (id: string) => names[id] ?? id;
  // V3.1-107 (ADR 0069) : un joueur ne lit jamais les PV d'un adversaire, ni ici ni dans le journal.
  const pourJoueur = (who: string) => {
    const p = who.startsWith("participant:") ? participants.find((x) => `participant:${x.id}` === who) : undefined;
    const allie = !p || p.is_ally || (p.entity_id !== null && pcEntityIds.has(p.entity_id));
    return { name: nameOf(who), ally: allie, hpMax: p?.hp_max ?? actors[who]?.hp.max ?? 0 };
  };
  const changes = applied.changes
    .flatMap((c) => {
      const ligne = params.signedWrites ? describeChangeForPlayer(c, pourJoueur) : describeChange(c, nameOf);
      if (ligne === null) return [];
      if ((c.kind !== "hp" && c.kind !== "condition") || params.signedWrites) return [ligne];
      // V4-313 : le fait de combat se range à côté de sa ligne, dans le recueil du tour solo ; à la table, il n'y en a pas.
      const p = participants.find((x) => `participant:${x.id}` === c.who || (x.entity_id !== null && x.entity_id === c.who));
      const pc = p ? p.entity_id !== null && pcEntityIds.has(p.entity_id) : c.who === params.actor?.entityId;
      return [direLeChangement(c, ligne, { cible: ref(p ? `participant:${p.id}` : c.who, p?.label ?? nameOf(c.who), { estLePersonnage: pc }), allie: pc || p?.is_ally === true, acteur: actors[c.who] })];
    })
    .concat(params.signedWrites ? concentrations.publiques : concentrations.mj);
  // V3.1-149 : les phrases que lisent les joueurs au journal.
  const changesPublics = params.signedWrites
    ? changes
    : applied.changes
        .map((c) => describeChangeForPlayer(c, pourJoueur))
        .filter((line): line is string => line !== null)
        .concat(concentrations.publiques);
  const ignored = [
    ...applied.changes.filter((c): c is Extract<TurnChange, { kind: "ignored" }> => c.kind === "ignored").map((c) => c.reason),
    ...nonSignables,
  ];
  const hints = [
    ...applied.changes.filter((c): c is Extract<TurnChange, { kind: "hint" }> => c.kind === "hint").map((c) => c.text),
    ...hintsRompues,
    ...desarmements.hints,
  ];

  let applicationEventId: string | null = null;
  if (applied.changes.length > 0) {
    // V3.1-107 (ADR 0069) / V3.1-149 : le journal est lisible des joueurs — ni les effets ni les changements
    // bruts (PV d'un adversaire), seulement leurs phrases. Le MJ (journal à deux versions) garde les siens à part ;
    // un appel sans `gmJournal` (le tour solo, la sauvegarde d'un joueur sur son PJ) écrit tout, comme avant.
    // V3-B4 / V3-D4 : les phrases montrées à l'écran, écrites une fois, relues telles quelles par la narration et le fil.
    // V4-313 : les faits du tour solo. Jamais dans la version publique : ils portent la part des PV d'un adversaire (règle 5).
    // Le tour des PNJ (sans `actor`) garde les siens dans son propre événement, dans l'ordre des coups.
    const types = params.actor && params.combatId && !params.signedWrites && !params.gmJournal ? rangerLesFaits(faitsRecueillis().filter((t) => t.sorte === "pv" || t.sorte === "etat"), changes) : null;
    const complet = { __v: 1, from_event: params.fromEventId, effects: params.effects, changes: applied.changes, persisted, changes_text: changes, hints_text: hints, ignored_text: ignored, ...(types ? { types } : {}) };
    const publique = { __v: 1, from_event: params.fromEventId, persisted, changes_text: changesPublics, hints_text: hints, ignored_text: ignored };
    const application = params.signedWrites
      ? { publique: publique as unknown as Json, mj: null }
      : params.gmJournal
        ? journalPayloads({ joueur: false, secret: false, publique, mj: complet, trace: publique })
        : { publique: complet as unknown as Json, mj: null };
    const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
    const seq = await nextEventSeq(supabase, sessionId);
    const event = await insertSessionEvent(supabase, {
      sessionId,
      seq,
      kind: "rule_application",
      actor: "system",
      actorUserId: params.callerId,
      payload: application.publique,
      ...(application.mj ? { gmDetails: application.mj } : {}),
    });
    applicationEventId = event.id;
  }

  // V3.1-181 (ADR 0078) : un état qui touche la vue (Invisible, Caché, Aveuglé) a changé ? Le masquage des joueuses suit.
  const etatsTouches = applied.changes.flatMap((c) => (c.kind === "condition" ? [c.key] : []));
  if (params.combatId && touchesPerception(etatsTouches)) {
    const combat = await getCombatById(supabase, params.combatId);
    if (combat) await recomputeMasking(supabase, { campaignId: params.campaignId, combat, callerIsGm: !params.signedWrites, locale: "fr" });
  }

  // V4-109 (A10) : ceux qui finissent à 0 PV après en avoir eu, pour « faire tomber à 0 PV » (Bénédiction du ténébreux).
  const tombes = Object.keys(actors).filter((k) => actors[k].hp.current > 0 && applied.state.actors[k]?.hp.current === 0);
  // V4-195 (Lien de protection) : les effets qui finissent quand leur porteur, ou leur source, tombe à 0 PV
  // (`ends_on` `drops_to_zero`). Une lecture des effets de la partie, seulement quand quelqu'un tombe.
  if (tombes.length > 0) {
    try {
      await expireFeatureEffects(supabase, {
        campaignId: params.campaignId,
        events: tombes.map((subject) => ({ kind: "game_event" as const, event: "drops_to_zero" as const, subject })),
        callerId: params.callerId,
        callerIsGm: !params.signedWrites,
        combatId: params.combatId,
        participants,
        ...(params.actor ? { ownEntityId: params.actor.entityId } : {}),
      });
    } catch (err) {
      console.error("Expiration des effets à 0 PV impossible", err);
    }
    // V4-197 (Revitalisation, proposée) : à la table, l'offre de rattraper une créature de leur camp.
    if (params.combatId) {
      try {
        changes.push(...(await offrirLesRattrapagesALaTable(supabase, { campaignId: params.campaignId, combatId: params.combatId, tombes, participants, signe: params.signedWrites !== undefined })));
      } catch (err) {
        console.error("Offre de rattrapage à 0 PV impossible", err);
      }
    }
  }
  return { applied, persisted, changes, hints, ignored, applicationEventId, tombes };
}

/**
 * V3.1-149 — Les deux versions d'un événement du journal : ce que lisent les
 * joueurs, et les chiffres du MJ (`session_event_gm_details`), écrits
 * seulement s'ils diffèrent. Au nom d'un joueur, une seule version : la sienne.
 */
export function journalPayloads(p: { joueur: boolean; secret: boolean; publique: object; mj: object; trace: object }): { publique: Json; mj: Json | null } {
  if (p.joueur) return { publique: p.publique as Json, mj: null };
  const publique = p.secret ? p.trace : p.publique;
  return { publique: publique as Json, mj: JSON.stringify(publique) === JSON.stringify(p.mj) ? null : (p.mj as Json) };
}

// ---------------------------------------------------------------------------
// Résoudre un jet ciblé (la table)
// ---------------------------------------------------------------------------

export type TargetedRollErrorReason =
  /** V4-197 (Désarmement) : l'arme de cette attaque est au sol ; une action pour la ramasser. */
  | "weapon_dropped"
  | "not_running"
  | "target_not_found"
  | "actor_not_found"
  | "invalid_action"
  | "no_attack"
  | "no_save_data"
  | "no_formula"
  | "no_slot_available"
  /** V5-42 : la magie du monde se paie en points ; pas assez, ou trop loin au-dessus de ce qu'il maîtrise. */
  | "no_channeling"
  | "no_magic_points"
  | "beyond_mastery"
  | "no_favor"
  | "beyond_fervor"
  | "god_too_far"
  | "no_credit"
  | "beyond_pact"
  /** V4-129 : « Sans emplacement » demandé, aucun lancer gratuit ne reste. */
  | "no_free_cast"
  /** V4-134 : une option de Métamagie refusée (non choisie, inapplicable, une de trop, faute de points). */
  | "metamagic_refused"
  /** V4-167 (ADR 0164) : sous Forme sauvage, aucun sort (sauf Sorts de bête). */
  | "wild_shape_no_spell"
  | "wild_shape_costly_material"
  /** V4-93 : une armure portée sans formation : pas de sorts. */
  | "armor_untrained"
  | "item_not_mastered"
  /** V4-143 : lancé depuis une zone de Silence, un sort à composante verbale ne part pas. */
  | "mouth_not_free"
  /** V4-171 : l'Intervention divine refusée. */
  | RefusIntervention
  | "not_a_weapon"
  | "item_not_found"
  | "not_a_spellcaster"
  /** V4-195 (Coup au but) : l'option au jet demande un sort que le personnage ne connaît pas. */
  | "spell_not_known"
  | "not_found"
  | "invalid_target"
  /** V4-107 : un objet de sort (l'Arme spirituelle) ne se cible pas. */
  | "untargetable"
  /** V4-189 (esquisse A) : au-delà de la longue portée de l'arme, ou plus de munitions dans le sac. */
  | "beyond_range"
  /** V4-197 : au corps à corps, la cible est hors de l'allonge de l'arme (sur le plan). */
  | "beyond_reach"
  | "no_ammunition"
  /** V4-161 : un mur sur la ligne, la cible a un abri total. */
  | "total_cover"
  /** V4-138 : un familier sans le Pacte de la chaîne de son maître, ou plus rien pour payer son attaque. */
  | "familiar_cannot_attack"
  /** V4-197 : l'ordre à un compagnon primitif ne se paie plus (ni attaque à céder, ni action Bonus). */
  | "companion_not_ordered"
  /** V4-138 : lancer depuis une créature sans le lien de la Perception transférée, ou à plus de 18 m. */
  | "gaze_link_missing"
  | "gaze_too_far"
  /** V3.1-107 : un sort à sauvegarde crée une demande, réservée au MJ (ADR 0044). */
  | "save_gm_only"
  /** V4-59 (ADR 0157) : les refus d'un sort lancé depuis un objet. */
  | ItemCastRefusal;

/** V4-130 : l'action d'une attaque sans ce qui se choisit aux dégâts (l'effet du Coup brutal). */
function sansChoixDesDegats(action: TargetedRollInput["action"]): TargetedRollInput["action"] {
  if (action.kind !== "weapon" || (action.brutalEffects === undefined && action.monkTechniques === undefined && action.knockOut === undefined && action.damageOptions === undefined)) return action;
  const reste = { ...action };
  delete reste.brutalEffects;
  // V4-189 : « Assommer » se choisit aux dégâts.
  delete reste.knockOut;
  // V4-172 : les techniques du moine se choisissent aussi aux dégâts.
  delete reste.monkTechniques;
  // V4-211 : les options au jet proposées aux dégâts aussi.
  delete reste.damageOptions;
  return reste;
}

/** La demande de dégâts posée par une attaque qui touche : même acteur, même action, même cible ; dés doublés au critique. */
export interface ChainedDamage {
  kind: "damage";
  actor: TargetedRollInput["actor"];
  action: TargetedRollInput["action"];
  targetId: string;
  critical: boolean;
  /** V4-125 : la condition de l'Attaque sournoise remplie (ou non) ; absente quand le moteur ne peut pas le savoir. */
  edge?: boolean;
  /** V4-133 : le d20 naturel de l'attaque valait 20 (Frappe écrasante de la Faveur d'attaque irrésistible). */
  natural20?: boolean;
  /** V3.1-107 : au nom d'un joueur, le jeton signé à présenter avec la demande de dégâts. */
  token?: string;
  /** V4-179 : le pan de mur visé, rendu avec la demande de dégâts. */
  pan?: number;
}

export type TargetedRollResult =
  | {
      ok: true;
      verdict: AttackVerdict | null;
      amount: number | null;
      facts: string[];
      changes: string[];
      hints: string[];
      ignored: string[];
      targetOutOfFight: boolean;
      chained: ChainedDamage | null;
      /** `null` : le jet attend des réactions (`rollWindowId`), rien n'est encore journalisé ni appliqué. */
      rollEventId: string | null;
      /** V3.1-160 (ADR 0075) : la fenêtre de réaction ouverte sur ce jet ; la suite viendra à sa reprise. */
      rollWindowId: string | null;
      /** V3.1-111 : un sort à sauvegarde ne s'applique pas ici — la cible répond à cette demande. */
      saveRequestId: string | null;
      /** V3.1-38 (suite) : le jet tel que l'outil de dés le montre (attaque, ou dégâts) ; `null` sans dés à montrer. */
      dice: RollDisplay | null;
      /** V4-147 (esquisse A) : qui bouge et de combien ; rien n'a bougé d'office, la fenêtre de la table l'annonce. */
      annonces?: AnnonceDeDeplacement[];
      /** V4-118 (H4, esquisse A) : la réserve de dégâts d'un sort de zone, lancée ; ses dégâts attendent « Infliger ». */
      reserve?: ReserveARepartir;
    }
  | { ok: false; reason: TargetedRollErrorReason; detail?: { refusal: TargetRefusal; value: string } };


/**
 * Les blocs d'un monstre, lus comme l'écran du MJ les lit (V3.1-106, relu par
 * Opus) : par la chaîne du ruleset du monde (une variante trouve le monstre de
 * sa base, surcharges comprises) et dans la langue de l'appelant. Sans cela,
 * le nom d'action envoyé par l'écran (« Morsure ») ne correspondait jamais au
 * bloc brut (« Bite ») : aucune attaque de monstre ciblée n'aboutissait en
 * français.
 */
/** V3.1-160 : une attaque déjà lancée, modifiée par les réactions. */
export interface PresetAttack {
  total: number;
  natural: number;
  critRange: number;
  acBonus: number;
  label: string;
  expression: string;
  /** V3.1-207 : la sauvegarde de l'assaillant a été ratée pendant la fenêtre : l'attaque rate. */
  forcedMiss?: boolean;
  /** V4-70 : la Botte tactique choisie dans la fenêtre. */
  masteryOverride?: TacticalMastery;
  /** V4-133 (Visée infaillible) : l'attaque ratée touche. */
  forcedHit?: boolean;
}

/** V4-133 : le d20 naturel vaut 20 ; il est toujours le premier pas de la trace (`resolveAttackRoll`, `attackFromPreset`). */
function vingtNaturel(attack: Pick<AttackRollResult, "trace">): boolean {
  return attack.trace[0]?.value === 20;
}

function attackFromPreset(p: PresetAttack): AttackRollResult {
  return {
    total: p.total,
    isCritical: p.natural >= p.critRange,
    isCriticalFail: p.natural === 1,
    trace: [{ text: `d20 = ${p.natural}`, value: p.natural }],
    ast: parseFormula(p.expression),
    expression: p.expression,
  };
}

/** Le résultat d'un jet suspendu : rien n'est encore appliqué. */
function pendingResult(windowId: string, facts: string[], shown: { total: number; trace: TraceStep[] }[]): TargetedRollResult {
  return {
    ok: true,
    verdict: null,
    amount: null,
    facts,
    changes: [],
    hints: ["En attente des réactions."],
    ignored: [],
    targetOutOfFight: false,
    chained: null,
    rollEventId: null,
    rollWindowId: windowId,
    saveRequestId: null,
    dice: rollsForDisplay(shown),
  };
}


/** Un jet du MJ pour un monstre : enregistré (V3.1-89), caché s'il est secret. */
async function recordMonsterRoll(
  supabase: TypedClient,
  params: {
    campaignId: string;
    entityId: string | null;
    kind: "attack" | "damage" | "save";
    secret: boolean;
    roll: { expression: string; ast: unknown; total: number; trace: AttackRollResult["trace"] };
    who: string;
    what: string;
    /** V4-159 : un dé au moins vient de la table. */
    byHand?: boolean;
  }
): Promise<void> {
  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
  await insertDiceRoll(supabase, {
    sessionId,
    campaignId: params.campaignId,
    expression: params.roll.expression,
    ast: params.roll.ast as Json,
    context: {},
    result: params.roll.total,
    detail: { who: params.who, what: params.what, trace: params.roll.trace, ...(params.byHand ? { byHand: true } : {}) } as unknown as Json,
    rolledBy: "gm",
    visibilityLevel: params.secret ? "gm" : "public",
    attribution: {
      entityId: params.entityId,
      kind: params.kind,
      ...(params.kind === "damage" ? {} : { naturalD20: naturalD20FromTrace(params.roll.trace) }),
    },
  });
}


/**
 * V3.1-110 — le profil d'une cible pour `isValidTarget` : un PJ est humanoïde
 * (toutes les espèces jouables le sont), un monstre a le type et les
 * immunités de son bloc de stats, une saisie libre n'a pas de type connu.
 * V4-107 (B3) : sa taille, ses PV et ses états de la ligne de combat, pour le
 * filtre commun (`filtreDeCible`). La tête reste inconnue : aucune fiche ne la dit.
 */
/** V4-146 : une réaction du réservoir ajoute-t-elle des dégâts selon le type de la cible (Châtiment divin) ? */
export function reactionSelonLeType(candidates: readonly { activation: { roll_operations?: readonly { op: string; extra_vs?: unknown }[] } }[]): boolean {
  return candidates.some((c) => (c.activation.roll_operations ?? []).some((o) => o.op === "add_damage" && o.extra_vs !== undefined));
}

/**
 * V4-95 (Armure démoniaque) — le type et les sous-types d'une cible (« Fiélon (démon) » : `fiend`, `demon`), pour
 * un modificateur qui vise un type de cible. Un PJ est humanoïde. Une lecture (son bloc de stats).
 */
export async function etiquettesDeLaCible(supabase: TypedClient, params: { target: CombatParticipantRow; isPc: boolean; worldId: string; locale: Locale }): Promise<string[]> {
  if (params.isPc) return ["humanoid"];
  if (params.target.rule_key) {
    const monster = await loadMonsterBlocks(supabase, { worldId: params.worldId, ruleKey: params.target.rule_key, locale: params.locale });
    return monster?.statBlock ? etiquettesDeCreature(monster.statBlock.creature_type) : [];
  }
  if (!params.target.entity_id) return [];
  const [bloc] = await listBlocksByTypeForEntities(supabase, [params.target.entity_id], "statblock");
  const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  return lu?.success ? etiquettesDeCreature(lu.data.creature_type) : [];
}

export async function targetProfileFor(supabase: TypedClient, params: { target: CombatParticipantRow; isPc: boolean; campaignId: string; worldId: string; locale: Locale }): Promise<TargetProfile> {
  const t = params.target;
  const ligne = {
    ...(t.hp_current !== null && t.hp_max !== null ? { hp: { current: t.hp_current, max: t.hp_max } } : {}),
    conditions: Array.isArray(t.conditions) ? t.conditions.filter((c): c is string => typeof c === "string") : [],
  };
  // V4-58 : la taille d'un PJ vient de sa fiche ; lue seulement quand le filtre la demande.
  if (params.isPc) return { creatureType: "humanoid", conditionImmunities: [], ...ligne };
  if (t.rule_key) {
    const monster = await loadMonsterBlocks(supabase, { worldId: params.worldId, ruleKey: t.rule_key, locale: params.locale });
    if (monster?.statBlock) {
      return { creatureType: creatureTypeOf(monster.statBlock.creature_type), conditionImmunities: monster.statBlock.condition_immunities ?? [], size: tailleDe(monster.statBlock.size ?? null), ...ligne };
    }
  }
  return { creatureType: null, conditionImmunities: [], size: await tailleDeLaCible(supabase, params), ...ligne };
}

/**
 * V3.1-169 (ADR 0077) — les défenses aux dégâts d'une cible : un PJ par sa
 * fiche (la Rage en pose), un monstre par son bloc de stats (règle ou wiki),
 * une saisie libre n'en a aucune. Appelé seulement quand un dégât TYPÉ la
 * vise : une fiche de plus, jamais à chaque jet.
 */
export async function targetDamageDefenses(
  supabase: TypedClient,
  params: {
    target: CombatParticipantRow;
    isPc: boolean;
    campaignId: string;
    worldId: string;
    locale: Locale;
    lireLignes?: () => Promise<readonly CombatParticipantRow[]>;
    /** V4-167 : lire aussi les Résistances que donnent les zones où se tient le PJ (Sanctuaire de dame Nature) ; avec `lireLignes`. */
    zones?: { pcEntityIds: ReadonlySet<string>; callerIsGm: boolean };
    /** V4-195 (Résistance) : les types des dégâts qui tombent ; la réduction employée se note pour le tour. */
    typesSubis?: readonly string[];
  },
): Promise<TurnActor["defenses"]> {
  if (params.target.entity_id && params.isPc) {
    const brut = await resolveCharacterActionContext(supabase, params.target.entity_id, params.campaignId, params.locale);
    if (!brut) return undefined;
    // V4-167 : rien de plus sans objet de sort sur le plan (le cas courant) ; sinon la fiche relue avec ce que la zone donne.
    const deZones =
      params.zones && params.lireLignes
        ? await effetsDesZonesPour(supabase, { campaignId: params.campaignId, lignes: await params.lireLignes(), pcEntityIds: params.zones.pcEntityIds, cible: params.target, callerIsGm: params.zones.callerIsGm })
        : [];
    // V4-197 (Aura de garde) : les Résistances que donnent les auras des autres PJ posés près de lui.
    const deDefense =
      params.zones && params.lireLignes
        ? await aurasDeDefensePour(supabase, { campaignId: params.campaignId, lignes: await params.lireLignes(), pcEntityIds: params.zones.pcEntityIds, cible: params.target, locale: params.locale })
        : [];
    const recues = [...deZones, ...deDefense];
    const ctx = recues.length > 0 ? ((await resolveCharacterActionContext(supabase, params.target.entity_id, params.campaignId, params.locale, { receivedAuras: recues })) ?? brut) : brut;
    // V4-133 (Forme ombreuse) : une défense en situation se lit avec la lumière à sa place sur le plan ; le combat n'est lu que si la fiche en porte une.
    if (ctx.sheet.situationalModifiers.some((m) => /^(resist|vulnerable|immune)\./.test(m.target))) {
      const combat = await getCombatById(supabase, params.target.combat_id);
      const lumiere = combat ? await lumiereEnPlace(supabase, { combat, rows: params.lireLignes ? await params.lireLignes() : [params.target], who: params.target, campaignId: params.campaignId, locale: params.locale, loaded: [ctx] }) : "bright";
      // V4-195 (Résistance, le sort mineur) : le dé de réduction, lancé par le serveur pour ce coup.
      return defensesAvecReductions(defensesEnSituation(ctx.sheet, { situations: lumiere !== "bright" ? ["in_shadow"] : [] }), await reductionsALaTable(supabase, { target: params.target, reductions: ctx.sheet.damageReduction, ...(params.typesSubis ? { typesSubis: params.typesSubis } : {}) }), serverRng);
    }
    // V4-195 : une fois par tour à la table (le compte de tour de la ligne).
    return defensesAvecReductions(ctx.sheet.damageDefenses, await reductionsALaTable(supabase, { target: params.target, reductions: ctx.sheet.damageReduction, ...(params.typesSubis ? { typesSubis: params.typesSubis } : {}) }), serverRng);
  }
  const base = await defensesDeLaFiche(supabase, params);
  // V4-179 : ce que donnent les zones où il se tient (le Silence : Immunité au tonnerre) ; rien sans objet de sort posé.
  if (!params.zones || !params.lireLignes) return base;
  const deZones = await effetsDesZonesPour(supabase, { campaignId: params.campaignId, lignes: await params.lireLignes(), pcEntityIds: params.zones.pcEntityIds, cible: params.target, callerIsGm: params.zones.callerIsGm });
  // V4-197 (Aura de garde) : un allié (compagnon, monture) reçoit aussi les Résistances des auras des PJ proches.
  const deDefense = params.target.is_ally
    ? await aurasDeDefensePour(supabase, { campaignId: params.campaignId, lignes: await params.lireLignes(), pcEntityIds: params.zones.pcEntityIds, cible: params.target, locale: params.locale })
    : [];
  return defensesAvecLesZones(base, [...deZones.flatMap((z) => z.modifiers), ...deDefense.flatMap((e) => e.modifiers)]);
}

async function defensesDeLaFiche(supabase: TypedClient, params: { target: CombatParticipantRow; worldId: string; locale: Locale }): Promise<TurnActor["defenses"]> {
  if (params.target.rule_key) {
    const monster = await loadMonsterBlocks(supabase, { worldId: params.worldId, ruleKey: params.target.rule_key, locale: params.locale });
    return monster?.statBlock ? defensesFromStatBlock(monster.statBlock) : undefined;
  }
  if (params.target.source_kind === "entity" && params.target.entity_id) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [params.target.entity_id], "statblock");
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    return lu?.success && lu.data.defenses ? defensesFromStatBlock(lu.data.defenses) : undefined;
  }
  return undefined;
}

/** V4-125 : la taille d'une cible (Croc-en-jambe) — un PJ moyen, un monstre par son bloc de stats, un PNJ du wiki par sa fiche allégée. */
async function tailleDeLaCible(supabase: TypedClient, params: { target: CombatParticipantRow; isPc: boolean; campaignId: string; worldId: string; locale: Locale }): Promise<string | null> {
  // V4-58 : la taille d'un personnage vient de sa fiche (son espèce), Moyenne si elle manque.
  if (params.isPc) {
    const fiche = params.target.entity_id ? await resolveCharacterActionContext(supabase, params.target.entity_id, params.campaignId, params.locale) : null;
    return fiche?.sheet.size.value ?? "medium";
  }
  if (params.target.rule_key) {
    const monster = await loadMonsterBlocks(supabase, { worldId: params.worldId, ruleKey: params.target.rule_key, locale: params.locale });
    return tailleDe(monster?.statBlock?.size ?? null);
  }
  if (params.target.entity_id) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [params.target.entity_id], "statblock");
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    return tailleDe(lu?.success ? lu.data.size : null);
  }
  return null;
}

/**
 * Résout un jet ciblé contre un participant du combat EN COURS, et l'applique.
 *
 * Réservé au MJ dans ce ticket (garde de la route) : l'écriture d'un joueur
 * sur une cible qu'il ne contrôle pas attend les changements signés (ADR
 * 0041, V3.1-104).
 *
 * - `attack` (arme ou action de monstre) : le verdict contre la CA ; une
 *   touche renvoie une demande de dégâts chaînée (`chained`).
 * - `damage` : les dés de l'action, doublés au critique, appliqués à la cible.
 * - `spell_attack` : l'attaque de sort, puis `castSpell` — l'emplacement est
 *   dépensé même sur un échec, les dégâts ne sont lancés que sur une touche.
 * - `spell_save` : la cible sauvegarde contre le DD de sorts du lanceur ;
 *   dégâts pleins, moitié ou rien selon le sort.
 * - `heal` : la formule du sort, en soins.
 */
/** V4-172 — le moine à la table, fourni par qui sait activer une aptitude (`moineALaTable`, `moineSolo.ts`). */
export interface MoineALaTable {
  payer: (ctx: CharacterActionContext, frappe: FrappeDuMoine) => Promise<{ cout: { kind: string }; faits: string[] }>;
  techniques: (ctx: CharacterActionContext, techniques: readonly TechniqueDuMoine[], cibleParticipantId: string) => Promise<string[]>;
}

export async function resolveTargetedRoll(
  supabase: TypedClient,
  params: {
    campaignId: string;
    combatId: string;
    callerId: string;
    locale: Locale;
    input: TargetedRollInput & {
      /** V3.1-107 : la demande de dégâts d'un joueur présente le jeton signé de son attaque qui a touché. */
      damageToken?: string;
    };
    /** V3.1-104 : `false` pour un joueur — ce qui n'est pas à lui s'écrit par un changement signé. Absent : le MJ, écriture directe. */
    callerIsGm?: boolean;
    /**
     * V3.1-160 (ADR 0075) : la reprise d'une fenêtre de réaction rejoue ce
     * chemin avec le jet déjà lancé, modifié par les réactions — aucun dé
     * n'est relancé, aucune fenêtre ne se rouvre.
     */
    preset?: { attack?: PresetAttack; damage?: { total: number; type?: string; /** V4-107 */ extras?: { damageType: string; total: number }[]; /** V4-197 (Égide projetée) */ prisPar?: { who: string; key: string } } };
    /** V3.1-196 (ADR 0098) : un sort lancé par l'effet gratuit d'une aptitude — passé par le service des activations seul, jamais par une route. */
    freeCast?: boolean;
    /** V4-109 : la reprise d'un sort suspendu pour Contresort, le MJ ayant répondu — il ne se suspend pas deux fois. Jamais par une route. */
    contresortTranche?: boolean;
    /** V4-130 : l'activation de la Témérité demandée dans l'outil de dés (`temeriteParLaFiche`), fournie par la route : ce service ne peut importer les activations (cycle). */
    activerTemerite?: ActiverTemerite;
    /** V4-146 : l'Arme sacrée demandée dans l'outil de dés (`armeSacreeParLaFiche`), fournie par la route pour la même raison. */
    activerArmeSacree?: ActiverArmeSacree;
    /** V4-172 : la frappe du moine et ses techniques (`moineALaTable`), fournies par la route et la reprise d'une fenêtre, pour la même raison. */
    moine?: MoineALaTable;
    /** V4-211 (brique A14) : les options au jet cochées qui jouent une activation (`optionsAuJetALaTable`), fournies par la route pour la même raison. */
    jouerLesOptions?: JouerLesOptions;
    /** V4-95 : le tir rejoué contre le porteur du Bouclier d'attraction des projectiles (la phrase qui le dit) ; jamais par une route. */
    tirAttire?: string;
  }
): Promise<TargetedRollResult> {
  const { input } = params;
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId || combat.status !== "running") return { ok: false, reason: "not_running" };

  // V3.1-107 (ADR 0069) : un joueur ne lit pas les participants ; le moteur les lit par une demande signée.
  const joueur = params.callerIsGm === false;
  const participantsSignes = joueur ? await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id }) : null;
  const cibleLue = participantsSignes ? (participantsSignes.find((p) => p.id === input.targetId) ?? null) : await getCombatParticipantById(supabase, input.targetId);
  if (!cibleLue || cibleLue.combat_id !== combat.id) return { ok: false, reason: "target_not_found" };
  // V4-179 (esquisse A) : un objet de sort ne se vise que s'il est un mur qu'on brise, pan par pan (ou qu'un sort fait tomber).
  let panVise: PanVise | null = null;
  if (estObjetDeSort(cibleLue)) {
    if (input.pan === undefined || (input.extraTargetIds ?? []).length > 0 || !["attack", "damage", "spell_attack", "spell_save"].includes(input.kind)) return { ok: false, reason: "untargetable" };
    const pcs = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
    panVise = await lirePanVise(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes: participantsSignes ?? (await listCombatParticipants(supabase, combat.id)), pcEntityIds: pcs, callerIsGm: !joueur, objet: cibleLue, rang: input.pan });
    if (!panVise) return { ok: false, reason: "untargetable" };
    // Un sort à sauvegarde n'agit que s'il ouvre le pan ou fait tomber le mur (Désintégration) ; un mur sans pans ne se frappe pas,
    // ni une couche que seul un sort défait (V4-181 : l'orange, la verte, l'indigo, la violette du Mur prismatique).
    if (input.kind === "spell_save" ? input.action.kind !== "spell" || effetDuSortSurLeMur(panVise, input.action.spellKey) === null : panVise.ac === null || panVise.couche?.typeDeDegats === null) return { ok: false, reason: "untargetable" };
  }
  const target: CombatParticipantRow = panVise ? { ...cibleLue, label: panVise.label, ac: panVise.ac, hp_current: panVise.restants, hp_max: panVise.hp } : cibleLue;
  // V3.1-183 (ADR 0078) : un joueur agit avec son PJ, ou avec une créature qu'il pilote (invoquée par son PJ).
  if (joueur && input.actor.kind !== "character") {
    const acteurId = input.actor.participantId;
    const pilotee = participantsSignes?.find((p) => p.id === acteurId);
    if (!pilotee || pilotee.controlled_by !== params.callerId) return { ok: false, reason: "actor_not_found" };
  }
  // V3.1-107 : des dégâts au nom d'un joueur ne viennent que d'une attaque qui a touché (jeton signé), une seule fois.
  let jetonDegats: JetonDegats | null = null;
  if (joueur && input.kind === "damage") {
    jetonDegats = input.damageToken ? verifyDamageToken(input.damageToken, cleDesJetons()) : null;
    const memeAttaque =
      jetonDegats !== null &&
      jetonDegats.actor === (input.actor.kind === "character" ? input.actor.entityId : input.actor.participantId) &&
      jetonDegats.target === target.id &&
      // V4-179 : les dégâts d'une touche sur un pan ne vont qu'à ce pan.
      jetonDegats.pan === input.pan &&
      // V4-130 : l'effet du Coup brutal se choisit aux dégâts, après la touche : il n'est pas dans l'action signée.
      jetonDegats.action === canonicalJson(sansChoixDesDegats(input.action));
    if (!memeAttaque) return { ok: false, reason: "invalid_action" };
  }
  const critique = joueur ? (jetonDegats?.critical ?? false) : input.critical;
  // V4-133 : la Frappe écrasante veut le 20 au dé, pas seulement le critique ; le jeton signé le porte pour une joueuse.
  const vingt = joueur ? jetonDegats?.natural20 === true : input.natural20 === true;
  const avantageSournois = joueur ? jetonDegats?.edge : input.kind === "damage" ? input.edge : undefined;

  const campaign = await getCampaign(supabase, params.campaignId);
  if (!campaign) return { ok: false, reason: "not_running" };

  // Sans session, le combat ne journalise rien et « Annuler » n'aurait rien à défaire.
  const sessionId = combat.session_id ?? (await getOrOpenSessionForCampaign(supabase, params.campaignId));
  // Le combat s'écrit par le MJ seul : un joueur ouvre la session sans la noter sur le combat.
  if (!combat.session_id && !joueur) await updateCombat(supabase, combat.id, { sessionId });

  const campaignCharacters = (await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc);
  const pcEntityIds = new Set(campaignCharacters.map((c) => c.entity_id));
  const targetKey = `participant:${target.id}`;
  const targetIsPc = target.entity_id !== null && pcEntityIds.has(target.entity_id);
  // V3.1-160 : les clés des réactions — un PJ par sa fiche, un autre participant par sa ligne.
  const targetReactKey = targetIsPc && target.entity_id ? target.entity_id : targetKey;
  // V4-152 : l'abri que la cible reçoit d'une aura (Châtiment de protection), lu une fois, seulement pour une attaque.
  let abriLu: Promise<{ bonus: number; source: string | null }> | null = null;
  const abriDeLaCible = (lus?: readonly CombatParticipantRow[]) =>
    (abriLu ??= (async () =>
      abriRecuDesAuras(supabase, { campaignId: params.campaignId, locale: params.locale, participants: lus ?? participantsSignes ?? (await listCombatParticipants(supabase, combat.id)), pcEntityIds, cible: target, callerIsGm: !joueur }))());
  /**
   * V4-152, V4-161 : la CA de la cible avec son abri — le plus fort de celui du plan (cases peintes, créatures
   * debout sur la ligne) et de celui d'une aura ; ou celui que le MJ impose (`input.cover`), noté au journal.
   * `"total"` : un mur sur la ligne, la cible ne peut pas être visée.
   * Coût (QUOTAS) : la colonne des obstacles, seulement quand l'attaquant et la cible sont posés ; aucune fiche lue sans PJ marqué.
   */
  /** V4-138 : la ligne d'où part le sort (Perception transférée) ; `null` : du lanceur. */
  let origineDuSort: CombatParticipantRow | null = null;
  const caAvecAbri = async (lus?: readonly CombatParticipantRow[], sort = false): Promise<number | null | "total"> => {
    // V4-179 : un pan de mur n'a que sa CA.
    if (panVise) return target.ac;
    const choix = !joueur ? (input.cover ?? "auto") : "auto";
    if (choix !== "auto") {
      const bonus = choix === "none" ? 0 : choix === "half" ? ABRI_PARTIEL : ABRI_IMPORTANT;
      fait(`À la main : ${nomDeLAbri(bonus) ?? "aucun abri"} pour ${target.label}${bonus > 0 ? ` (+${bonus} à la CA)` : ""}.`);
      return target.ac === null ? null : target.ac + bonus;
    }
    const lignes = lus ?? participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
    const aura = await abriDeLaCible(lignes);
    const attaquantRow =
      origineDuSort ?? (input.actor.kind === "participant" ? lignes.find((p) => p.id === actorParticipant?.id) : lignes.find((p) => p.entity_id !== null && p.entity_id === ctx?.entityId));
    // V4-142 : une créature engloutie n'atteint que celle qui l'a engloutie, et seule celle-ci l'atteint.
    const etatsDe = (r: CombatParticipantRow) => (Array.isArray(r.conditions) ? r.conditions.filter((c): c is string => typeof c === "string") : []);
    if (attaquantRow && abriTotalDEngloutissement({ id: attaquantRow.id, conditions: etatsDe(attaquantRow) }, { id: target.id, conditions: etatsDe(target) })) return "total";
    const poses = attaquantRow && attaquantRow.pos_x !== null && target.pos_x !== null;
    const plan = poses ? abriDuPlan(await lireObstacles(supabase, combat.id), lignes, attaquantRow, target) : null;
    if (plan && plan.bonus === null) return "total";
    // V4-143 : un Mur de force ou de pierre entre les deux ; V4-179 : ou l'abri d'un mur (Barrière de lames).
    const mur =
      poses && attaquantRow
        ? await murEntreLesLignes(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes, pcEntityIds, callerIsGm: !joueur, de: { x: Number(attaquantRow.pos_x), y: Number(attaquantRow.pos_y) }, vers: { x: Number(target.pos_x), y: Number(target.pos_y) }, sort, attaque: sort })
        : null;
    if (mur && mur.bonus === null && attaquantRow) {
      fait(`${mur.label} entre ${attaquantRow.label} et ${target.label} : abri total.`);
      return "total";
    }
    const abriLu = abriLePlusFort(plan?.bonus ?? 0, aura.bonus, mur?.bonus ?? 0) ?? 0;
    // V4-118 (H10) : la fiche de l'attaquant fait ignorer l'abri partiel ou important (attaque de sort, arme à distance).
    const genre = sort ? "spell_attack" : action.kind === "weapon" && armeDuJet && ctx?.weaponByKey[armeDuJet.key]?.isRanged ? "ranged_weapon" : "melee_weapon";
    const bonus = ctx ? (abriApresLesRegles(abriLu, ctx.sheet.ignoredCover, genre) ?? 0) : abriLu;
    if (abriLu > 0 && bonus === 0) fait(`${nomDeLAbri(abriLu)} de ${target.label} ignoré par ${ctx?.entityName ?? "l'attaquant"}.`);
    if (bonus > 0) {
      const source = mur && mur.bonus === bonus ? mur.label : aura.bonus >= bonus && aura.source ? aura.source : "lu sur le plan";
      fait(`${nomDeLAbri(bonus)} (${source}) : +${bonus} à la CA de ${target.label}.`);
    }
    return target.ac === null ? null : target.ac + bonus;
  };

  /** V4-181 — le mur qui arrête un sort (Mur prismatique) entre le lanceur et la cible, ou `null`. Rien n'est lu sans objet de sort posé. */
  const murQuiArreteLeSort = async (): Promise<string | null> => {
    const lignes = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
    const lanceur = input.actor.kind === "participant" ? lignes.find((p) => p.id === actorParticipant?.id) : lignes.find((p) => p.entity_id !== null && p.entity_id === ctx?.entityId);
    if (!lanceur || lanceur.pos_x === null || target.pos_x === null) return null;
    const mur = await murEntreLesLignes(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes, pcEntityIds, callerIsGm: !joueur, de: { x: Number(lanceur.pos_x), y: Number(lanceur.pos_y) }, vers: { x: Number(target.pos_x), y: Number(target.pos_y) }, sort: true });
    if (mur?.bonus !== null || !mur) return null;
    fait(`${mur.label} entre ${lanceur.label} et ${target.label} : le sort ne le traverse pas.`);
    return mur.label;
  };

  // L'acteur : un personnage (sa fiche), ou un participant du combat (un monstre et son bloc de stats).
  let ctx: CharacterActionContext | null = null;
  let actorParticipant: CombatParticipantRow | null = null;
  let monster: MonsterBlocks | null = null;
  if (input.actor.kind === "character") {
    ctx = await resolveCharacterActionContext(supabase, input.actor.entityId, params.campaignId, params.locale);
    if (!ctx) return { ok: false, reason: "actor_not_found" };
  } else {
    // Une joueuse ne lit pas `combat_participants` : sa créature vient de la lecture signée, déjà faite (V3.1-183).
    const acteurId = input.actor.participantId;
    actorParticipant = participantsSignes ? (participantsSignes.find((p) => p.id === acteurId) ?? null) : await getCombatParticipantById(supabase, acteurId);
    if (!actorParticipant || actorParticipant.combat_id !== combat.id) return { ok: false, reason: "actor_not_found" };
    if (actorParticipant.rule_key) monster = await loadMonsterBlocks(supabase, { worldId: campaign.worldId, ruleKey: actorParticipant.rule_key, locale: params.locale });
    // V4-197 : une créature convoquée au profil en formules attaque avec les nombres de son maître.
    if (monster) monster = await chiffrerLeConvoque(supabase, { ligne: actorParticipant, campaignId: params.campaignId, locale: params.locale, ...(participantsSignes ? { participants: participantsSignes } : {}) }, monster);
  }
  const actorName = ctx?.entityName ?? actorParticipant?.label ?? "?";
  const actorTriggerKey = ctx ? ctx.entityId : null;
  /** V4-211 (brique A14) : les options cochées à ce jet, vérifiées et jouées par la fiche ; un refus se dit, le jet part. */
  const jouerLesOptions = async (fiche: CharacterActionContext, cochees: readonly OptionCochee[], rolls: readonly RollOptionRoll[], sort?: SortDuJet): Promise<void> => {
    if (!params.jouerLesOptions) throw new Error("Options au jet demandées sans service pour les jouer.");
    const a = input.action;
    const gestesPris: RollGesture[] = a.kind === "weapon" ? [...(a.brutal ? (["brutal_strike"] as const) : []), ...(a.monkStrike === "flurry" ? (["flurry_of_blows"] as const) : []), ...(a.reckless ? (["reckless"] as const) : []), ...(a.sacred ? (["sacred_weapon"] as const) : [])] : [];
    const r = await params.jouerLesOptions(fiche, { cochees, rolls, ...(sort ? { sort } : {}), gestesPris, cibleParticipantId: target.id });
    for (const f of r.faits) fait(f);
    annonces.push(...r.annonces);
    if (!r.joue) return;
    // La suite de CE jet (DD, critique, effets actifs) lit la fiche telle que l'activation vient de la laisser.
    const relue = await resolveCharacterActionContext(supabase, fiche.entityId, params.campaignId, params.locale);
    if (relue) Object.assign(fiche, relue);
  };
  // V3.1-160 : ceux qui pourraient réagir — tous les PJ du combat chez le MJ ; chez une joueuse, ses seules fiches.
  let pool: ReactorPool | null = null;
  const reactorPool = async (): Promise<ReactorPool> => {
    pool ??= await gatherReactors(supabase, {
      campaignId: params.campaignId,
      participants: participantsSignes ?? (await listCombatParticipants(supabase, combat.id)),
      pcs: campaignCharacters,
      ...(joueur && ctx ? { only: new Set([ctx.entityId]) } : {}),
      loaded: ctx ? [ctx] : [],
      locale: params.locale,
    });
    return pool;
  };

  const facts: string[] = [];
  // V3.1-149 : ce que les joueurs lisent au journal (sans CA ni chiffres cachés) ; `facts` est la vue de l'appelant.
  const factsPublics: string[] = [];
  const fait = (pourMj: string, pourJoueurs: string = pourMj) => {
    facts.push(joueur ? pourJoueurs : pourMj);
    factsPublics.push(pourJoueurs);
  };
  const effects: ResolvedEffect[] = [];
  const hintsBefore: string[] = [];
  // V4-138 (esquisse 3A) : un sort lancé depuis l'espace de la créature liée par la Perception transférée ;
  // l'abri se lit alors depuis elle. Vérifié avant tout jet : le lien de ce lanceur, 18 m au plus.
  if (input.depuis && ctx && (input.kind === "spell_attack" || input.kind === "spell_save" || input.kind === "spell_effect")) {
    const lignes = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
    const lie = lignes.find((p) => p.id === input.depuis);
    const moi = lignes.find((p) => p.entity_id === ctx!.entityId);
    if (!lie || !moi) return { ok: false, reason: "gaze_link_missing" };
    const effetsLus = await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds, callerIsGm: !joueur });
    const distanceM = lie.pos_x !== null && lie.pos_y !== null && moi.pos_x !== null && moi.pos_y !== null ? Math.hypot(Number(lie.pos_x) - Number(moi.pos_x), Number(lie.pos_y) - Number(moi.pos_y)) : null;
    const r = lancerDepuis({ effets: effetsLus, porteur: porteurDeLaLigne(lie, pcEntityIds), lanceur: ctx.entityId, distanceM });
    if (!r.ok) return { ok: false, reason: r.raison === "trop_loin" ? "gaze_too_far" : "gaze_link_missing" };
    origineDuSort = lie;
    fait(`${ctx.entityName} lance depuis l'espace de ${lie.label} (Perception transférée).`);
  }
  /** V4-171 : le sort lancé (niveau, listes), pour Incantation puissante améliorée après les dégâts. */
  let sortLance: { level?: number; lists?: string[] } | null = null;
  let verdict: AttackVerdict | null = null;
  let amount: number | null = null;
  let chained: ChainedDamage | null = null;
  let events: FiredEvent[] = [];
  let pendingSave: { ability: string; dc: number; effect: SaveRequestEffect; label: string } | null = null;
  /** V4-147 (esquisse A) : qui bouge et de combien — rien ne bouge d'office à la table, la fenêtre l'annonce. */
  const annonces: AnnonceDeDeplacement[] = [];
  const lignesDuCombat = async () => participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
  const annoncerPoussee = async (p: { cause: string; metres: number; direction: "away" | "toward"; sourceLabel: string }) => {
    const lignes = await lignesDuCombat();
    const source = ctx ? (lignes.find((l) => l.entity_id === ctx.entityId) ?? null) : actorParticipant;
    const a = annonceDePoussee({ combatId: combat.id, lignes, cibleId: target.id, sourceId: source?.id ?? null, sourceLabel: p.sourceLabel, metres: p.metres, direction: p.direction, cause: p.cause });
    if (a) annonces.push(a);
  };
  /** V4-144 : les cibles cochées d'un sort de zone ; chacune a ses défenses et peut tomber hors de combat. */
  let ciblesDeZone: CombatParticipantRow[] | null = null;
  /** V4-144 : les PJ cochés, à qui la sauvegarde est demandée une fois le jet journalisé. */
  let demandesDeZone: DemandeDeZone[] = [];
  /** V4-118 (H4, esquisse A) : la réserve de dégâts d'un sort de zone, à répartir avant « Infliger ». */
  let reserveDeZone: ReserveARepartir | null = null;
  /** V4-144 : les effets qui durent des cibles qui ont raté (état tenu par la concentration, sauvegarde répétée), posés après les dégâts. */
  const tenues: { participantId: string; tenue: TenueDEtat }[] = [];
  /** V4-258 : ce que la touche d'une créature convoquée fait en plus ; la tenue de ses états s'écrit après les dégâts. */
  let suiteTouche: SuiteDeLaTouche | null = null;
  /** Les jets à montrer dans l'outil de dés (le serveur les a lancés, règle 8). */
  const shown: { total: number; trace: TraceStep[] }[] = [];

  // V4-159 : le dé de la table. Les d20 vont au jet d'attaque, les autres aux dégâts (formule principale) ;
  // ce qu'un jet demande en plus (Bénédiction, Marque du chasseur, second d20 d'un avantage non prévu), le serveur le lance.
  const desSaisis = input.tableDice ?? [];
  const rngAttaque = rngDeLaTable(desSaisis.filter((d) => d.faces === 20), serverRng);
  const rngDegats = rngDeLaTable(desSaisis.filter((d) => d.faces !== 20), serverRng);
  /** « 14 (dé de la table) + 7 = 21 » quand le d20 vient de la table ; sinon le total seul. */
  const totalLu = (a: AttackRollResult): string => {
    if (rngAttaque.servis().length === 0) return `${a.total}`;
    const naturel = a.trace[0]?.value ?? 0;
    const reste = a.total - naturel;
    return `${naturel} (dé de la table) ${reste < 0 ? "-" : "+"} ${Math.abs(reste)} = ${a.total}`;
  };

  const action = input.action;
  const monsterAction = action.kind === "monster_action" ? (monster?.actions.find((a) => a.name === action.name) ?? null) : null;
  // V4-197 (Désarmement, esquisse A) : l'attaque de l'arme tombée ne se joue plus, jusqu'à ce qu'elle soit ramassée.
  if (input.kind === "attack" && monsterAction && monster && actorParticipant && attaqueRefuseeParLeDesarmement(monster.actions, (Array.isArray(actorParticipant.conditions) ? actorParticipant.conditions.filter((c): c is string => typeof c === "string") : []), monsterAction.name)) {
    return { ok: false, reason: "weapon_dropped" };
  }

  // V3.1-169 (ADR 0077) : l'arme du jet, pour `when.wielding` et les étiquettes `weapon:` / `property:` des événements.
  const armeDuJet = (() => {
    if (action.kind !== "weapon" || !ctx) return null;
    // V4-167 : une attaque de la bête sous Forme sauvage (`forme:<action>`), étiquetée par sa clé.
    const deForme = ctx.formeSauvage?.armes.find((a) => a.id === action.itemId);
    if (deForme) return { key: deForme.id, properties: weaponRollProperties(deForme.weapon), damageType: deForme.weapon.damageType };
    // V4-197 : une arme que donne une règle (Lames psychiques), étiquetée par son identifiant.
    const donnee = armeDAptitude(ctx.sheet.features, action.itemId);
    if (donnee) return { key: donnee.id, properties: weaponRollProperties(donnee.weapon), damageType: donnee.weapon.damageType };
    const objet = ctx.inventoryData?.items.find((i) => i.id === action.itemId);
    const ref = objet ? ((objet as { ref?: { kind: "rule"; key: string } | { kind: "entity"; id: string } }).ref ?? null) : null;
    const duSac = armeDuSac(ctx.weaponByKey, objet);
    const brute = duSac && avecSaCompetence(ctx, duSac, ref?.kind === "rule" ? ref.key : null);
    // V4-137 : l'arme de pacte porte `pact` (Frappe occulte, Buveuse de vie la lisent).
    // V4-195 : sous Crosse des druides, le gourdin ou le bâton porte la caractéristique d'incantation.
    const donnees = brute && ref?.kind === "rule" ? sousLaCrosse(avecLePacte(brute, armeDePacteLiee(ctx.activeEffects, action.itemId)), ref.key, ctx.sheet.armeDeSort, ctx.sheet.spellcasting?.ability) : null;
    return ref?.kind === "rule" && donnees ? { key: ref.key, properties: weaponRollProperties(donnees), damageType: donnees.damageType } : null;
  })();

  // V4-95 : le Bouclier d'attraction des projectiles d'un personnage attire le tir qui vise une créature à 3 m de lui :
  // l'attaque se rejoue contre lui avant tout jet (rien n'est encore écrit). Sur le plan, le moteur mesure ; sans
  // positions, le MJ le dit par la pastille de l'outil de dés (`attirePar`, esquisse A) ; sans pastille, il est averti.
  if (input.kind === "attack" && !panVise && !params.tirAttire) {
    const aDistanceTot = armeDuJet ? armeDuJet.properties.includes("ranged") : monsterAction !== null && (estUnProjectile({ texte: `${monsterAction.name} ${monsterAction.description ?? ""}` }) || /ranged attack|attaque à distance/i.test(monsterAction.description ?? ""));
    if (aDistanceTot) {
      const lignes = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
      const tireurId = actorParticipant?.id ?? lignes.find((l) => l.entity_id !== null && l.entity_id === ctx?.entityId)?.id ?? "";
      const pcs = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
      const candidats = lignes.filter((l) => l.entity_id !== null && pcs.has(l.entity_id) && l.id !== target.id && l.id !== tireurId && (l.hp_current ?? 1) > 0);
      const malDe = async (l: CombatParticipantRow) => (await listItemCurseEffectsForEntity(supabase, l.entity_id!)).flatMap((r) => effectFromRow(r, l.entity_id!) ?? []);
      const rejouer = (porteur: CombatParticipantRow) =>
        resolveTargetedRoll(supabase, { ...params, input: { ...input, targetId: porteur.id, attirePar: undefined }, tirAttire: `Le tir visait ${target.label}, mais le bouclier maudit de ${porteur.label} l'attire à lui.` });
      // Une joueuse ne désigne que son personnage (la malédiction d'un autre ne lui est pas dite).
      const sienPourLaJoueuse = joueur && (input.attirePar || target.pos_x === null || target.pos_y === null) ? await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.callerId }) : null;
      const designe = input.attirePar ? candidats.find((l) => l.id === input.attirePar && (!joueur || l.entity_id === sienPourLaJoueuse)) : undefined;
      if (designe && rayonDAttraction(await malDe(designe)) !== null) return rejouer(designe);
      if (input.attirePar) hintsBefore.push("Le bouclier désigné n'attire pas ce tir (porteur visé, tireur, hors combat ou sans malédiction qui tient).");
      else if (target.pos_x !== null && target.pos_y !== null) {
        const proches = candidats.filter((l) => l.pos_x !== null && l.pos_y !== null && Math.hypot(Number(l.pos_x) - Number(target.pos_x), Number(l.pos_y) - Number(target.pos_y)) <= 3.01);
        if (proches.length > 0) {
          const porteurs = await Promise.all(proches.map(async (l) => ({ id: l.id, pos: { x: Number(l.pos_x), y: Number(l.pos_y) }, maledictions: await malDe(l) })));
          const attire = cibleAttireeParUnBouclier({ cible: { id: target.id, pos: { x: Number(target.pos_x), y: Number(target.pos_y) } }, tireurId, porteurs });
          const porteur = attire ? lignes.find((l) => l.id === attire) : undefined;
          if (porteur) return rejouer(porteur);
        }
      } else {
        // Sans positions ni pastille : le moteur ne sait pas qui est à 3 m, il le dit au MJ (une lecture par personnage
        // du combat) ; à une joueuse, seulement pour son personnage.
        for (const l of candidats.filter((c) => !joueur || c.entity_id === sienPourLaJoueuse)) {
          const rayon = rayonDAttraction(await malDe(l));
          if (rayon !== null) hintsBefore.push(bouclierSansPositions(l.label, target.label, rayon));
        }
      }
    } else if (input.attirePar) {
      hintsBefore.push("Ce n'est pas un tir à distance : le bouclier maudit ne l'attire pas.");
    }
  }
  if (params.tirAttire) hintsBefore.push(params.tirAttire);

  // V4-195 (Clignotement) : une cible passée sur le Plan Éthéré (marque de sa ligne) est hors d'atteinte jusqu'au début de
  // son prochain tour : rien ne part, rien ne s'écrit. Aucune lecture de plus (la ligne est déjà là).
  if (!params.preset) {
    const etatsDeLaCible = Array.isArray(target.conditions) ? target.conditions.filter((c): c is string => typeof c === "string") : [];
    const quiAgit = !etatsDeLaCible.includes(MARQUE_ETHERE) ? null : (actorParticipant?.id ?? (ctx ? ((participantsSignes ?? (await listCombatParticipants(supabase, combat.id))).find((l) => l.entity_id === ctx.entityId)?.id ?? null) : null));
    if (horsDAtteinteEthere({ id: target.id, conditions: etatsDeLaCible }, quiAgit)) {
      fait(`${target.label} est sur le Plan Éthéré : ${actorName} ne peut l'atteindre avant le début de son prochain tour.`);
      return { ok: true, verdict: null, amount: null, facts, changes: [], hints: [], ignored: [], targetOutOfFight: false, chained: null, rollEventId: null, rollWindowId: null, saveRequestId: null, dice: null };
    }
  }

  // V4-195 (Sanctuaire) : le monstre qui vise le porteur de la garde fait d'abord son JS (DD figé à la pose), à chaque
  // attaque ; raté, l'attaque ne part pas : le MJ choisit une autre cible ou la perd. Rien n'est encore écrit.
  // Coût (QUOTAS) : une lecture des effets du combat par attaque de monstre ; sa sauvegarde lit son bloc de stats.
  if (input.kind === "attack" && action.kind === "monster_action" && actorParticipant && !params.preset) {
    const lignes = await lignesDuCombat();
    const effetsLus = await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds, callerIsGm: !joueur });
    const porteur = porteurDeLaLigne(target, pcEntityIds);
    const protection = effetsLus.find((e) => e.bearer === porteur && e.garde);
    if (protection?.garde) {
      const g = protection.garde;
      const lu = await targetSaveBonus(supabase, { target: actorParticipant, isPc: false, ability: g.ability, campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale, source: { sort: true } });
      const etatsDuMonstre = Array.isArray(actorParticipant.conditions) ? actorParticipant.conditions : null;
      const ajout = lu.dice.reduce((s, d) => s + lancerUnDeDeBonus(d, serverRng).total, 0);
      const mode = lu.situation.avantage === "normal" ? null : lu.situation.avantage;
      const jet = resoudreJetPnj(lu.bonus + lu.situation.bonus + ajout, g.dc, serverRng, mode, etatsDuMonstre);
      const carac = ABILITY_LABELS[g.ability];
      if (!jet.reussi) {
        fait(`${actorName} ne peut se résoudre à viser ${target.label} (${protection.label} : sauvegarde de ${carac} ratée, ${jet.total} contre DD ${g.dc}) : l'attaque ne part pas ; choisis une autre cible, ou elle est perdue.`, `${actorName} ne peut se résoudre à viser ${target.label} (${protection.label}).`);
        return { ok: true, verdict: null, amount: null, facts, changes: [], hints: [], ignored: [], targetOutOfFight: false, chained: null, rollEventId: null, rollWindowId: null, saveRequestId: null, dice: null };
      }
      fait(`${actorName} passe outre ${protection.label} (sauvegarde de ${carac} réussie, ${jet.total} contre DD ${g.dc}).`, `${actorName} passe outre ${protection.label}.`);
    }
  }

  // V4-107 (B5) : les marques que le personnage a posées sur la cible (Marque du chasseur), pour les dégâts d'un coup qui touche.
  // Les effets du combat ne sont lus que si une règle de sa fiche en demande une.
  const faitsDesMarques = async (): Promise<FaitsDuJet | undefined> => {
    if (!ctx || !lisLesMarques(ctx.sheet.situationalModifiers)) return undefined;
    const lignes = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
    const effets = await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds, callerIsGm: !joueur });
    const { marques, situations } = marquesSurLaCible(effets, target, ctx.entityId, pcEntityIds);
    return { situations, marques, cible: Array.isArray(target.conditions) ? target.conditions.filter((c): c is string => typeof c === "string") : [] };
  };
  // V4-107 : les dégâts en plus d'un autre type (la force de la Marque), appliqués à part pour que la Résistance les lise selon leur type.
  const degatsAPart = (extras: readonly { damageType: string; total: number }[], critical: boolean) => {
    for (const x of extras) {
      if (x.total <= 0) continue;
      fait(`Dégâts en plus sur ${target.label} : ${x.total} (${x.damageType}).`);
      effects.push({ action: "deal_damage", who: targetKey, amount: x.total, damage_type: x.damageType, critical });
    }
  };

  // V4-195 (Image miroir) : une touche sur le porteur de doubles peut frapper l'un d'eux à sa place : ni dégâts ni effet
  // pour lui. Les effets du combat ne sont lus que pour une touche ; le compte restant s'écrit sur la ligne de l'effet.
  let toucheSurUnDouble = false;
  const sensDuPersonnage = (): Perceiver["senses"] => (ctx ? Object.fromEntries(Object.entries(ctx.sheet.senses).flatMap(([k, v]) => (v ? [[k, v.value]] : []))) : {});
  const surUnDouble = async (assaillant: CombatParticipantRow | undefined, senses: Perceiver["senses"]): Promise<boolean> => {
    if (panVise) return false;
    const lignes = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
    const effetsLus = await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds, callerIsGm: !joueur });
    const porteur = porteurDeLaLigne(target, pcEntityIds);
    const doubles = await coupSurLesDoublesALaTable(supabase, {
      campaignId: params.campaignId,
      effets: effetsLus,
      porteur,
      ligne: porteur.startsWith("participant:") ? { bearer: "participant", id: target.id } : { bearer: "entity", id: porteur },
      porteurLabel: target.label,
      assaillant: { conditions: Array.isArray(assaillant?.conditions) ? assaillant.conditions.filter((c): c is string => typeof c === "string") : [], senses },
      callerIsGm: !joueur,
      rng: serverRng,
    });
    if (doubles) fait(doubles.phrase);
    toucheSurUnDouble = doubles?.detourne ?? false;
    return toucheSurUnDouble;
  };

  if (input.kind === "attack") {
    let attack: AttackRollResult;
    let label: string;
    // V3.1-148 : les marques des bottes (Sape sur l'attaquant, Vexation de cet attaquant sur la cible) changent l'avantage, et sont consommées.
    const tousParticipants = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
    // V4-152 : la CA de la cible avec l'abri reçu d'une aura (Châtiment de protection).
    const abriLuAuJet = await caAvecAbri(tousParticipants);
    if (abriLuAuJet === "total") return { ok: false, reason: "total_cover" };
    let caCible = abriLuAuJet;
    // V4-138 (esquisse 1A) : un familier n'attaque qu'avec le Pacte de la chaîne de son maître, qui paie l'attaque
    // (une attaque cédée et la Réaction du familier, ou son action Bonus avec l'Engagement). Payé avant le jet, une fois.
    let familierPaye: PaiementALaTable | null = null;
    if (!params.preset && actorParticipant && estUnFamilier(actorParticipant) && action.kind === "monster_action") {
      familierPaye = await payerAttaqueDuFamilierALaTable(supabase, {
        campaignId: params.campaignId,
        familier: actorParticipant,
        participants: tousParticipants,
        demande: action.familier,
        round: combat.round,
        callerIsGm: !joueur,
        callerId: params.callerId,
        locale: params.locale,
      });
      // Refusé pour tous, MJ compris (choix de l'auteur, « Compléter d'abord ») : l'Appel de familier interdit l'attaque.
      if (!familierPaye.ok) return { ok: false, reason: "familiar_cannot_attack" };
      fait(familierPaye.fait);
    } else if (!params.preset && actorParticipant?.summoned_by && action.kind === "monster_action") {
      // V4-197 (Compagnon primitif) : l'ordre à la bête se paie de même, par une attaque cédée ou l'action Bonus du rôdeur.
      const compagnon = await compagnonALaTable(supabase, { ligne: actorParticipant, participants: tousParticipants, campaignId: params.campaignId, locale: params.locale });
      if (compagnon) {
        familierPaye = await payerOrdreDuCompagnonALaTable(supabase, { campaignId: params.campaignId, compagnon: actorParticipant, lu: compagnon, demande: action.familier, callerIsGm: !joueur, callerId: params.callerId });
        if (!familierPaye.ok) return { ok: false, reason: "companion_not_ordered" };
        fait(familierPaye.fait);
      }
    }
    const attaquant =
      input.actor.kind === "participant" ? tousParticipants.find((p) => p.id === actorParticipant?.id) : tousParticipants.find((p) => p.entity_id !== null && p.entity_id === ctx?.entityId);
    // V4-193 : ce que leurs effets qui durent donnent à un monstre qui attaque (Bénédiction : +1d4) et à un monstre
    // visé (Bouclier de la foi, Peau d'écorce) ; un PJ les lit sur sa fiche. Coût (QUOTAS) : une lecture des effets
    // du combat, seulement quand une créature sans fiche de PJ est en jeu.
    const sansFiche = (l: CombatParticipantRow | undefined): l is CombatParticipantRow => l !== undefined && !(l.entity_id !== null && pcEntityIds.has(l.entity_id));
    const attaquantSansFiche = action.kind === "monster_action" && sansFiche(attaquant);
    const effetsSansFiche =
      attaquantSansFiche || (sansFiche(target) && !panVise)
        ? await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: tousParticipants, pcEntityIds, callerIsGm: !joueur })
        : [];
    const effetsDeLAttaquant = attaquantSansFiche && attaquant ? ceQueDonnentSesEffets(effetsSansFiche, porteurDeLaLigne(attaquant, pcEntityIds)) : null;
    const effetsDeLaCible = sansFiche(target) && !panVise ? ceQueDonnentSesEffets(effetsSansFiche, porteurDeLaLigne(target, pcEntityIds)) : null;
    if (effetsDeLaCible && !effetsDeLaCible.vide && caCible !== null && target.ac !== null) {
      const enPlus = effetsDeLaCible.ca(target.ac) - target.ac;
      if (enPlus !== 0) {
        caCible += enPlus;
        fait(`Les effets qui durent de ${target.label} : CA ${target.ac + enPlus}.`);
      }
    }
    // V4-130 (D9) : les effets que porte un PJ visé (Témérité, Épine mentale), lus une fois.
    const cibleEntite = targetIsPc ? target.entity_id : null;
    const effetsDuPjVise = cibleEntite
      ? (await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: [cibleEntite], participantIds: [] }))
          .filter((r) => r.entity_id === cibleEntite)
          .flatMap((r) => {
            const e = effectFromRow(r, cibleEntite);
            return e ? [e] : [];
          })
      : [];
    // V4-195 (Sanctuaire) : le PJ qui vise le porteur d'une garde (posée par un monstre ou un autre PJ) fait d'abord son JS
    // (sa fiche, d20 du serveur, DD figé à la pose) ; raté, l'attaque ne part pas et rien n'est écrit. Ses effets sont déjà lus.
    if (ctx && attaquant && attaquant.entity_id === ctx.entityId && attaquant.id !== target.id && !params.preset) {
      const porteurVise = porteurDeLaLigne(target, pcEntityIds);
      const protection = [...effetsSansFiche, ...effetsDuPjVise].find((e) => e.bearer === porteurVise && e.garde);
      if (protection?.garde) {
        const g = protection.garde;
        const jet = resoudreJetPnj(ctx.sheet.savingThrows[g.ability].mod, g.dc, serverRng);
        const carac = ABILITY_LABELS[g.ability];
        const lu = `sauvegarde de ${carac} : ${jet.total} (dé : ${jet.naturel}) contre DD ${g.dc}`;
        if (!jet.reussi) {
          fait(`${actorName} ne peut se résoudre à viser ${target.label} (${protection.label}, ${lu}) : l'attaque ne part pas ; choisis une autre cible, ou elle est perdue.`);
          return { ok: true, verdict: null, amount: null, facts, changes: [], hints: [], ignored: [], targetOutOfFight: false, chained: null, rollEventId: null, rollWindowId: null, saveRequestId: null, dice: null };
        }
        fait(`${actorName} passe outre ${protection.label} (${lu}).`);
      }
    }
    const etatsBruts = (row: CombatParticipantRow | undefined) => (Array.isArray(row?.conditions) ? row.conditions.filter((c): c is string => typeof c === "string") : []);
    // V4-195 (Épine mentale) : la cible révélée à l'assaillant (sa source) n'est pour lui ni Invisible ni Cachée ; ses effets sont
    // déjà lus (`effetsSansFiche` sans fiche de PJ, `effetsDuPjVise` pour un PJ).
    const idsDeLAssaillant = attaquant ? [porteurDeLaLigne(attaquant, pcEntityIds), `participant:${attaquant.id}`, ...(attaquant.entity_id ? [attaquant.entity_id] : [])] : [];
    const etats = (row: CombatParticipantRow | undefined) =>
      row && row.id === target.id && effetsSansFiche.length + effetsDuPjVise.length > 0 ? etatsVusPar(etatsBruts(row), [...effetsSansFiche, ...effetsDuPjVise], porteurDeLaLigne(target, pcEntityIds), idsDeLAssaillant) : etatsBruts(row);
    const cibleVue = etats(target).length === etatsBruts(target).length ? target : { ...target, conditions: etats(target) };
    const marques = advantageFromMarkers({ attackerSource: attaquant?.id ?? "", attackerConditions: etats(attaquant), targetConditions: etats(target), chosen: input.advantage });
    // V3.1-181 (ADR 0078) : qui voit qui. Une cible qu'on ne voit pas : désavantage ; un attaquant que la cible ne voit pas : avantage.
    // Rien n'est lu dans le cas courant (plein jour, personne d'Aveuglé, d'Invisible ni de Caché).
    const vue = attaquant
      ? await attackSightFor(supabase, {
          combat, rows: tousParticipants.map((l) => (l.id === cibleVue.id ? cibleVue : l)), attacker: attaquant, target: cibleVue, campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale, pcEntityIds, callerIsGm: !joueur, ...(ctx ? { loaded: [ctx] } : {}),
        })
      : null;
    // V3.1-199, V4-105 (D10) : les liens à la source de l'assaillant (Charmé, Effrayé, Empoigné) demandent la source de
    // l'état ; lue seulement s'il en porte un (aucune lecture de plus sinon), et pour le MJ (les effets d'un monstre lui sont réservés).
    const cles = [targetKey, ...(target.entity_id ? [target.entity_id] : [])];
    // V4-124 : les états du ruleset (leur fiche) ; lié à sa source (D10) : la fiche porte un lien (Charmé, Effrayé, Empoigné, ou un état maison).
    const definitions = await definitionsDEtatsDeLaCampagne(supabase, params.campaignId);
    const lies = etats(attaquant).filter((c) => definitions[cleDansLesDefinitions(c, definitions)]?.source_link !== undefined);
    // V4-193 : une joueuse lit les effets que porte son propre personnage (la source de ses états, ses protections selon
    // la source), jamais ceux d'une autre ligne.
    const effetsAttaquant =
      attaquant && lies.length > 0
        ? !joueur
          ? await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: attaquant.entity_id ? [attaquant.entity_id] : [], participantIds: [attaquant.id] })
          : attaquant.entity_id && pcEntityIds.has(attaquant.entity_id)
            ? (await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: [attaquant.entity_id], participantIds: [] })).filter((r) => r.entity_id === attaquant.entity_id)
            : []
        : [];
    const briquesCible = effetsDuPjVise.map((e) => briquesDeLEffet(e));
    // V4-193 (Cercle magique) : les jets subis que donne la zone où se tient la cible (Désavantage des types retenus).
    const briquesDeZoneCible = panVise ? [] : await briquesDesZonesPour(supabase, { campaignId: params.campaignId, lignes: tousParticipants, pcEntityIds, cible: target, callerIsGm: !joueur });
    // V4-146 : un état déjà posé dont un PJ ou un allié est immunisé (Aura de dévotion, de courage) ne compte pas.
    const immunites = await immunitesDesLignesAvecEtats(supabase, { campaignId: params.campaignId, locale: params.locale, participants: tousParticipants, pcEntityIds, lignes: [attaquant, target], ...(ctx ? { loaded: [ctx] } : {}) });
    // V4-105 (D9, D10) : ce que les états font à l'attaque. Aveuglé et Invisible restent à la perception quand elle est calculée.
    const situation = situationDAttaque({
      assaillant: profilDEtats({
        conditions: conditionsWithSource(etats(attaquant), effetsAttaquant),
        sansPerception: vue !== null,
        // V4-195 (Apaisement des émotions) : l'immunité qu'un effet donne à un monstre réprime aussi l'état déjà posé ; ses
        // effets sont déjà lus (`effetsSansFiche`) quand il attaque.
        immunites: [...((attaquant && immunites[attaquant.id]) || []), ...(attaquantSansFiche && attaquant ? immunitesDEtat(effetsSansFiche.filter((e) => e.bearer === porteurDeLaLigne(attaquant, pcEntityIds)).flatMap((e) => e.modifiers)) : [])],
        definitions,
        // V4-193 : Charmé ou Effrayé par une source dont il est protégé (Protection contre le mal et le bien) : sans effet.
        ...((await protectionsSelonLaSource(supabase, { porteur: attaquant, cles: etats(attaquant), effets: effetsAttaquant, lignes: tousParticipants, worldId: campaign.worldId, locale: params.locale })) ?? {}),
      }),
      // V4-130 (D9) : les briques des effets que porte un PJ visé (Témérité : les attaques contre lui ont l'avantage).
      cible: profilDEtats({ conditions: etats(target).map((key) => ({ key, sourceId: null })), sansPerception: vue !== null, immunites: immunites[target.id] ?? [], definitions, ...(briquesCible.length + briquesDeZoneCible.length > 0 ? { effets: [...briquesCible, ...briquesDeZoneCible] } : {}) }),
      cibleIds: cles,
      auContact: estAuContact({
        assaillant: attaquant && attaquant.pos_x !== null && attaquant.pos_y !== null ? { x: attaquant.pos_x, y: attaquant.pos_y } : null,
        cible: target.pos_x !== null && target.pos_y !== null ? { x: target.pos_x, y: target.pos_y } : null,
        corpsACorps:
          action.kind === "weapon"
            ? !(armeDuJet && ctx?.weaponByKey[armeDuJet.key]?.isRanged)
            : action.kind === "monster_action" && !/ranged attack|attaque à distance/i.test(monsterAction?.description ?? ""),
      }),
      // Ni un PJ ni un monstre ne porte encore les modificateurs de ses états sur sa fiche : ils sont lus ici.
      jetsPropres: true,
      // V4-192 : le type de l'assaillant, pour les protections réservées à certains types (Protection contre le mal et le bien).
      typeDeLAssaillant: monster?.statBlock ? typeDeCreatureSrd(monster.statBlock.creature_type) : null,
      // V4-195 (Flou) : vision aveugle ou véritable de l'assaillant (fiche du monstre, ou du PJ).
      sensDeLAssaillant: action.kind === "monster_action" ? sensesFromStatBlock(monster?.statBlock?.senses).senses : sensDuPersonnage(),
    });
    // V4-106 (E7) : les faits du jet, pour les modificateurs en situation de l'assaillant (Tactique de meute) : un de ses
    // alliés debout, non Neutralisé, au contact de la cible sur le plan ; la cible qui ne le voit pas ; les états de chacun.
    const posDe = (row: CombatParticipantRow | undefined) => (row && row.pos_x !== null && row.pos_y !== null ? { x: Number(row.pos_x), y: Number(row.pos_y) } : null);
    const alliesDeLAssaillant = attaquant ? tousParticipants.filter((p) => p.id !== attaquant.id && p.id !== target.id && p.is_ally === attaquant.is_ally && (p.hp_current ?? 1) > 0) : [];
    // V4-173 : Chasseur précis, les marques que le PJ a posées sur sa cible comptent dans les faits de l'attaque.
    const marquesDuJet = action.kind === "weapon" ? await faitsDesMarques() : undefined;
    // V4-149 : l'assaillant dans une zone de lumière du soleil (l'aura du Nimbe sacré) ; lu seulement si une de ses
    // règles lit le soleil (Sensibilité au soleil) et que le combat n'est pas déjà en plein soleil.
    const soleilDeZone =
      !enPleinSoleil(combat.lighting) &&
      attaquant !== undefined &&
      ((action.kind === "monster_action" && monster !== null && litLeSoleil(modificateursDesTraits(traitsDeLaLigne(monster, actorParticipant?.label ?? "")), ["attack"])) || (action.kind === "weapon" && ctx !== null && litLeSoleil(ctx.sheet.situationalModifiers, ["attack", "attack.weapon"])))
        ? await enPleinSoleilParUneZone(supabase, { campaignId: params.campaignId, lignes: tousParticipants, pcEntityIds, ligne: attaquant, callerIsGm: !joueur })
        : false;
    const faitsDuJet: FaitsDuJet = {
      ...(marquesDuJet?.marques ? { marques: marquesDuJet.marques } : {}),
      situations: [
        ...(marquesDuJet?.situations ?? []),
        ...(allieAuContact(posDe(target), alliesDeLAssaillant.map((p) => ({ pos: posDe(p), conditions: etats(p) })), definitions) ? (["ally_adjacent_to_target"] as const) : []),
        ...(vue?.targetSees === "unseen" ? (["unseen_by_target"] as const) : []),
        // V4-197 (Assassinat) : au premier round, la cible n'a pas encore joué ; l'ordre n'est lu que si la fiche du PJ le demande.
        ...(action.kind === "weapon" && ctx && litLaSituation(ctx.sheet.situationalModifiers, "target_not_acted") && cibleNAPasJoue(combat, tousParticipants, attaquant, target) ? (["target_not_acted"] as const) : []),
        // V4-146 : la pastille « Plein soleil » du MJ (Sensibilité au soleil).
        ...(enPleinSoleil(combat.lighting) || soleilDeZone ? (["in_sunlight"] as const) : []),
        // V4-197 (Foulée d'ombre) : une arme qui n'est pas un tir, ou l'attaque d'un monstre qui n'est pas dite à distance.
        ...((action.kind === "weapon" ? armeDuJet !== null && !armeDuJet.properties.includes("ranged") : action.kind === "monster_action" && !/ranged attack|attaque à distance/i.test(monsterAction?.description ?? "")) ? (["melee_attack"] as const) : []),
      ],
      porteur: etats(attaquant),
      cible: etats(target),
      definitions,
      // V4-95 : le type de la cible, lu seulement si une règle du personnage le vise (l'Armure démoniaque).
      ...(action.kind === "weapon" && ctx && lisLeTypeDeLaCible(ctx.sheet.situationalModifiers)
        ? { typesDeCible: await etiquettesDeLaCible(supabase, { target, isPc: targetIsPc, worldId: campaign.worldId, locale: params.locale }) }
        : {}),
    };
    // Un monstre : ses traits ; un personnage : sa fiche, lue par `rollWeaponAttack` avec ces faits.
    const traitsEnSituation = action.kind === "monster_action" && monster ? jetEnSituation(modificateursDesTraits(traitsDeLaLigne(monster, actorParticipant?.label ?? "")), ["attack", "attack.weapon"], faitsDuJet) : null;
    const ficheEnSituation = action.kind === "weapon" && ctx ? jetEnSituation(ctx.sheet.situationalModifiers, ["attack", "attack.weapon"], faitsDuJet) : null;
    for (const s of [traitsEnSituation, ficheEnSituation]) {
      if (s && s.avantage !== "normal") hintsBefore.push(`${s.raisons.join(", ")} : ${s.avantage === "advantage" ? "avantage" : "désavantage"} à ce jet.`);
    }
    // V4-92 : le vent fort que le MJ a mis en jeu (outil « Milieu ») donne le désavantage aux attaques à distance avec une arme.
    const tirAuVent =
      (action.kind === "weapon" ? !!(armeDuJet && ctx?.weaponByKey[armeDuJet.key]?.isRanged) : action.kind === "monster_action" && /ranged attack|attaque à distance/i.test(monsterAction?.description ?? "")) &&
      ventFortSurLaScene(await getSceneState(supabase, params.campaignId), null);
    if (tirAuVent) hintsBefore.push(`${RAISON_DU_VENT_FORT[0]!.toUpperCase()}${RAISON_DU_VENT_FORT.slice(1)} : désavantage à ce jet.`);
    // V4-197 (Loup, Lion) : les effets d'un barbare autour du coup, lus dans les effets du combat déjà chargés.
    const fauves = fauvesDeLAttaque({ effets: effetsSansFiche, lignes: tousParticipants, pcEntityIds, attaquant, cible: target });
    if (fauves) hintsBefore.push(`${fauves.raisons.join(", ")} : ${fauves.avantage === "advantage" ? "avantage" : "désavantage"} à ce jet.`);
    const avantageBrut = combineAdvantage(
      combineAdvantage(
        combineAdvantage(vue ? combineAdvantage(marques.advantage, vue.sight === "normal" ? "normal" : vue.sight) : marques.advantage, situation.avantage),
        traitsEnSituation?.avantage ?? "normal"
      ),
      combineAdvantage(tirAuVent ? "disadvantage" : "normal", fauves?.avantage ?? "normal")
    );
    // V4-125 : Insaisissable (roublard 18) — aucun jet d'attaque n'a l'avantage contre ce PJ tant qu'il n'est pas Neutralisé.
    // Sa fiche n'est lue que dans ce cas (avantage contre un PJ).
    const ficheCible =
      avantageBrut === "advantage" && targetIsPc && target.entity_id ? await resolveCharacterActionContext(supabase, target.entity_id, params.campaignId, params.locale) : null;
    const avantage = avantageContreInsaisissable(avantageBrut, { elusive: ficheCible?.sheet.elusive === true, conditions: etats(target) });
    if (avantage !== avantageBrut) hintsBefore.push(`${target.label} est insaisissable : pas d'avantage à ce jet.`);
    if (situation.avantage !== "normal") hintsBefore.push(`États : ${situation.avantage === "advantage" ? "avantage" : "désavantage"} à ce jet.`);
    if (vue?.attackerSees === "unseen") hintsBefore.push(`${target.label} n'est pas vu : désavantage.`);
    if (vue?.targetSees === "unseen") hintsBefore.push(`${target.label} ne voit pas l'attaquant : avantage.`);
    // Attaquer révèle un Caché.
    if (attaquant) {
      for (const key of etats(attaquant).filter((c) => perceptionConditions([c])[0] === "hidden")) effects.push({ action: "remove_condition", who: `participant:${attaquant.id}`, key });
    }
    if (attaquant) for (const key of marques.removeFromAttacker) effects.push({ action: "remove_condition", who: `participant:${attaquant.id}`, key });
    for (const key of marques.removeFromTarget) effects.push({ action: "remove_condition", who: targetKey, key });
    hintsBefore.push(...marques.notes);
    if (situation.interdite) hintsBefore.push(`${actorName} est charmé par ${target.label} : en règle, il ne peut pas l'attaquer. Le MJ tranche.`);
    let critRange = 20;
    let acBonus = 0;
    let attaqueRatee = false;
    let toucheForcee = false;
    // V4-70 : la Botte tactique jouée en réaction (fenêtre ou d'office).
    let botteTactique: TacticalMastery | null = params.preset?.attack?.masteryOverride ?? null;
    if (params.preset?.attack) {
      attack = attackFromPreset(params.preset.attack);
      label = params.preset.attack.label;
      critRange = params.preset.attack.critRange;
      acBonus = params.preset.attack.acBonus;
      shown.push(attack);
    } else if (action.kind === "weapon" && ctx) {
      // V4-130 (esquisses A et B) : la Témérité et le Coup brutal demandés dans l'outil de dés, vérifiés avant le d20.
      const barbare =
        action.reckless || action.brutal
          ? await barbareAvantLeJet(supabase, {
              ctx,
              campaignId: params.campaignId,
              callerIsGm: !joueur,
              itemId: action.itemId,
              avantageActuel: avantage,
              temerite: action.reckless === true,
              coupBrutal: action.brutal ? [] : null,
              ...(params.activerTemerite ? { activerTemerite: params.activerTemerite } : {}),
            })
          : null;
      if (barbare) hintsBefore.push(...barbare.notes.map((n) => `${n}.`));
      // V4-146 (esquisse A) : l'Arme sacrée prise avec l'attaque, liée à cette arme ; son bonus vaut déjà pour ce jet
      // (la fiche est relue par `rollWeaponAttack`). Déjà imprégnée : rien n'est redépensé.
      if (action.sacred && params.activerArmeSacree) {
        const deja = ctx.activeEffects.some((e) => e.item === `item:${action.itemId}` && e.ruleKey === ARME_SACREE);
        if (deja) hintsBefore.push("Arme sacrée : l'arme est déjà imprégnée.");
        else {
          const r = await params.activerArmeSacree(action.itemId);
          hintsBefore.push(r.ok ? "Arme sacrée : l'arme est imprégnée pour 10 minutes." : `Arme sacrée impossible (${RAISON_ARME_SACREE[r.reason] ?? r.reason}).`);
        }
      }
      // V4-189 (esquisse A) : le tir sur le plan : au-delà de la longue portée ou sans munition, refusé avant le dé ;
      // longue portée ou ennemi au contact du tireur, désavantage ; la munition quitte le sac au lancer.
      const tirDuJet = !panVise ? tirDuPjALaTable({ ctx, itemId: action.itemId, attaquant, cible: target, lignes: tousParticipants }) : null;
      if (tirDuJet && "refus" in tirDuJet) return { ok: false, reason: tirDuJet.refus };
      // V4-197 : au corps à corps, l'allonge de l'arme mesurée sur le plan (Rossée de racines : 3 m de plus à son tour).
      if (!tirDuJet && !panVise) {
        const sonTourAuCoup = attaquant !== null && attaquant !== undefined && orderParticipants(tousParticipants)[combat.turn_index]?.id === attaquant.id;
        const horsAllonge = await coupHorsDAllonge(supabase, { ctx, itemId: action.itemId, attaquant, cible: target, sonTour: sonTourAuCoup });
        if (horsAllonge) return { ok: false, reason: horsAllonge.refus };
      }
      if (tirDuJet && tirDuJet.notes.length > 0) hintsBefore.push(`Tir : ${tirDuJet.notes.join(" ; ")}.`);
      const avantageDuTir = tirDuJet ? combineAdvantage(avantage, tirDuJet.avantage) : avantage;
      // V4-195 (Coup au but) : l'attaque se fonde sur la caractéristique d'incantation, si le sort est connu.
      const caracDuCoupAuBut = action.trueStrike ? caracDuCoupAuButALaTable(ctx) : null;
      if (caracDuCoupAuBut && "refus" in caracDuCoupAuBut) return { ok: false, reason: caracDuCoupAuBut.refus };
      if (caracDuCoupAuBut) hintsBefore.push(`${actorName} lance Coup au but : son attaque se fonde sur sa caractéristique d'incantation.`);
      // V4-211 (brique A14) : ce que ses règles proposent à ce jet, une fois le jet permis ; un bonus posé vaut déjà (la fiche est relue).
      if (action.options?.length) await jouerLesOptions(ctx, action.options, jetsDArme("attack", action.itemId === "unarmed"));
      const rolled = await rollWeaponAttack(supabase, {
        ...(caracDuCoupAuBut ? { caracImposee: caracDuCoupAuBut.carac } : {}),
        entityId: ctx.entityId,
        campaignId: params.campaignId,
        itemId: action.itemId,
        advantage: barbare?.forcerNormal && avantageDuTir === "advantage" ? "normal" : avantageDuTir,
        ...(barbare?.forcerNormal ? { renonceALAvantage: true } : {}),
        locale: params.locale,
        faits: faitsDuJet,
        rng: rngAttaque,
      });
      if ("error" in rolled) return { ok: false, reason: rolled.error };
      if (!rolled.attack) return { ok: false, reason: "not_a_weapon" };
      if (tirDuJet && !("refus" in tirDuJet) && tirDuJet.munition) {
        const tire = await tirerUneMunition(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, munition: tirDuJet.munition });
        if (tire.fait) hintsBefore.push(tire.fait);
        // V4-189 : la ligne du tireur la compte (ses usages) ; la moitié reviendra quand le MJ terminera le combat.
        if (attaquant && tire.tiree) {
          await patchCombatParticipant(supabase, {
            participantId: attaquant.id,
            patch: { resourcesUsed: avecUneMunitionTiree(attaquant.resources_used, tirDuJet.munition.ligne, tirDuJet.munition.cle) },
            actorUserId: params.callerId,
            note: `Munition tirée par ${attaquant.label}`,
          });
        }
      }
      // V4-189 : une arme lancée quitte la main du tireur (elle reste au sol, près de sa cible).
      if (tirDuJet && !("refus" in tirDuJet) && tirDuJet.lancee) {
        const lance = await lancerALaTable(supabase, { ctx, callerId: params.callerId, itemId: action.itemId, cible: target.label });
        if (lance) hintsBefore.push(lance);
      }
      attack = rolled.attack;
      label = rolled.weaponLabel;
      critRange = rollBonus(ctx.sheet, { roll: "attack", kind: "weapon", ...(armeDuJet ? { properties: armeDuJet.properties } : {}), item: `item:${action.itemId}` }).critRange;
      shown.push(attack);
    } else if (action.kind === "monster_action" && monsterAction && monsterAction.attack_bonus !== undefined) {
      // V4-175 : revenu d'entre les morts (Rappel à la vie), son malus aux Tests d20 (une lecture des effets de la ligne).
      const retour = actorParticipant ? await malusDuRetourDuPnj(supabase, { campaignId: params.campaignId, entityId: actorParticipant.entity_id, participantId: actorParticipant.id }) : 0;
      const parSesEffets = effetsDeLAttaquant && !effetsDeLAttaquant.vide ? effetsDeLAttaquant.attaque : null;
      // V4-247 (Voile défensif) : les dés que le PJ visé retire de chaque attaque contre lui (ses effets, déjà lus).
      const desDeLaCible = [...briquesCible, ...briquesDeZoneCible].flatMap((b) =>
        b.rolls?.dice_against ? [{ count: b.rolls.dice_against.count, faces: b.rolls.dice_against.faces, label: "défense de la cible", source: "effect:defense", soustrait: true as const }] : [],
      );
      attack = resolveAttackRoll(
        {
          abilityMod: retour,
          proficiencyBonus: monsterAction.attack_bonus,
          proficient: true,
          advantage: combineAdvantage(avantage, parSesEffets?.etat ?? "normal"),
          ...(parSesEffets || desDeLaCible.length > 0 ? { bonus: parSesEffets?.valeur ?? 0, bonusDice: [...(parSesEffets?.des ?? []), ...desDeLaCible] } : {}),
        },
        rngAttaque,
      );
      label = monsterAction.name;
      shown.push(attack);
      await recordMonsterRoll(supabase, { campaignId: params.campaignId, entityId: actorParticipant?.entity_id ?? null, kind: "attack", secret: input.secret, roll: attack, who: actorName, what: `Attaque — ${label}`, byHand: rngAttaque.servis().length > 0 });
    } else {
      return { ok: false, reason: action.kind === "monster_action" ? "no_attack" : "invalid_action" };
    }
    // V3.1-165 (ADR 0076) : une attaque d'arme ou de monstre se paie sur l'action Attaque (la première l'ouvre,
    // Attaque supplémentaire en donne d'autres) ; jamais à la reprise d'une fenêtre, déjà payée au premier passage.
    if (!params.preset) {
      // Combat à deux armes : l'attaque en plus d'une arme Légère se paie en action Bonus, après une attaque Légère.
      const enPlus = action.kind === "weapon" && action.extra === "light";
      // V4-195 (Coup au but) : le sort n'est pas l'action Attaque : ni l'attaque en plus d'une arme Légère, ni ses suites.
      const coupAuBut = action.kind === "weapon" && action.trueStrike === true && !enPlus;
      // V4-197 : une arme d'aptitude qui a une attaque en plus (Lames psychiques) l'ouvre comme une arme Légère.
      const legere = armeDuJet?.properties.includes("light") === true || (action.kind === "weapon" && ctx !== null && ouvreUneAttaqueEnPlus(ctx.sheet.features, action.itemId));
      // V4-172 (esquisse 1A) : la frappe du moine en action Bonus, ou du Déluge (ouvert par la fiche : action Bonus et un point, puis compté).
      const frappeDuMoine = action.kind === "weapon" && action.monkStrike && ctx && params.moine ? await params.moine.payer(ctx, action.monkStrike) : null;
      if (frappeDuMoine) for (const f of frappeDuMoine.faits) fait(f);
      const budget = frappeDuMoine?.cout.kind === "none" || familierPaye?.ok ? null : await spendTurnBudgetFor(supabase, {
        campaignId: params.campaignId,
        actor: ctx ? { entityId: ctx.entityId } : { participantId: actorParticipant?.id ?? "" },
        // V4-195 (Coup au but) : le sort se paie par l'action Magie, pas par l'action Attaque.
        kind: frappeDuMoine ? "bonus" : coupAuBut ? "magic" : "attack",
        // V4-104 (F2) : un monstre a autant d'attaques par action que sa multiattaque en enchaîne.
        // V4-137 : Lame assoiffée / dévorante, avec l'arme de pacte seulement.
        // V4-195 (Lenteur) : un monstre ralenti n'a qu'une attaque par action Attaque (ses effets, déjà lus).
        attacksPerAction: ctx ? attaquesParActionAvec(ctx.sheet, armeDuJet?.properties) : effetsDeLAttaquant?.uneSeuleAttaque ? 1 : monster ? attaquesParActionDesActions(monster.actions.map(actionDeFiche)) : 1,
        // V4-195 (Hâte) : l'action en plus limitée paie une attaque de plus, une fois par tour.
        ...((ctx ? ctx.sheet.actionEnPlusLimitee === true : effetsDeLAttaquant?.actionEnPlusLimitee === true) ? { actionLimitee: true } : {}),
        ...(frappeDuMoine || coupAuBut ? {} : enPlus ? { light: "extra" as const } : legere ? { light: "weapon" as const } : {}),
        // V4-197 (Magie de guerre) : après un sort d'une action, l'attaque d'arme se paie par l'action Bonus.
        ...(action.kind === "weapon" && ctx?.sheet.bonusAttackAfterSpell && !enPlus && !frappeDuMoine ? { apresUnSort: true } : {}),
        // V4-197 (Maître télékinétique) : concentré sur un sort qui l'arme, l'attaque se paie par l'action Bonus, l'action épuisée.
        ...(action.kind === "weapon" && ctx?.sheet.bonusAttackWhileConcentrating && !enPlus && !frappeDuMoine && (await concentreSurUnSortArme(supabase, ctx.sheet.bonusAttackWhileConcentrating, ctx.entityId, params.campaignId)) ? { pendantLaConcentration: true } : {}),
        // V4-247 (Vif carquois) : une arme à distance, l'action épuisée, tire ses attaques par l'action Bonus.
        ...(action.kind === "weapon" && ctx?.sheet.rangedBonusAttacks && !enPlus && !frappeDuMoine && armeDuJet?.properties.includes("ranged") ? { pendantLaConcentration: true, attaquesParBonus: ctx.sheet.rangedBonusAttacks } : {}),
        // V4-197 (Frappes agiles) : la frappe à mains nues offerte par l'Inspiration dépensée ce tour ne coûte rien.
        ...(action.kind === "weapon" && ctx?.sheet.agileStrikes && armeDuJet?.properties.includes(PROPRIETE_MAINS_NUES) && !frappeDuMoine ? { frappeAgile: true } : {}),
        // V4-173 : la cible de l'attaque d'arme, cible initiale d'un Briseur de hordes ; ou ce Briseur de hordes lui-même.
        ...(action.kind === "weapon" && ctx && !enPlus && !frappeDuMoine && !coupAuBut
          ? {
              horde: {
                cible: target.id,
                demande: action.hordeBreaker === true,
                aLOption: clesDesAptitudes(ctx.sheet.features).includes(BRISEUR_DE_HORDES),
                distanceDe: (initiale: string) => {
                  const avant = tousParticipants.find((p) => p.id === initiale);
                  return avant && avant.pos_x !== null && avant.pos_y !== null && target.pos_x !== null && target.pos_y !== null
                    ? Math.hypot(Number(avant.pos_x) - Number(target.pos_x), Number(avant.pos_y) - Number(target.pos_y))
                    : null;
                },
              },
            }
          : {}),
        callerIsGm: !joueur,
        callerId: params.callerId,
      });
      if (budget?.actionLimitee) hintsBefore.push(`${actorName} attaque avec l'action en plus de Hâte (une seule attaque).`);
      if (budget?.hordeBreaker === true) hintsBefore.push(`Briseur de hordes : cette attaque contre ${target.label} ne coûte rien au tour.`);
      else if (budget?.hordeBreaker === false) hintsBefore.push(`Briseur de hordes refusé (une fois par tour, après une attaque d'arme, contre une autre créature à 1,5 m de la première) : l'attaque se paie comme une autre. Le MJ tranche.`);
      if (budget?.interdit) hintsBefore.push(`${actorName} ne peut pas attaquer (${budget.interdit}) : le MJ tranche.`);
      else if (budget?.over) {
        hintsBefore.push(
          enPlus
            ? `${actorName} : l'attaque en plus suit une attaque avec une arme Légère, une fois par tour, en action Bonus. Le MJ tranche.`
            : `${actorName} n'a plus d'attaque ce tour : le MJ tranche.`
        );
      }
      if (enPlus && !legere) hintsBefore.push(`${actorName} : l'attaque en plus se fait avec une arme Légère. Le MJ tranche.`);
    }
    // V3.1-160 (ADR 0075) : le d20 est connu, rien n'est appliqué — quelqu'un peut-il réagir ?
    if (!params.preset && target.ac !== null) {
      const roll: PendingRoll = {
        kind: "attack",
        roller: ctx ? ctx.entityId : `participant:${actorParticipant?.id ?? ""}`,
        target: targetReactKey,
        natural: attack.trace[0]?.value ?? 0,
        total: attack.total,
        critRange,
        // V4-197 (Éclat protecteur) : l'expression du d20 dit l'Avantage (`2d20kh1`) ou le Désavantage (`2d20kl1`).
        ...(attack.expression.startsWith("2d20kh1") ? { advantage: "advantage" as const } : attack.expression.startsWith("2d20kl1") ? { advantage: "disadvantage" as const } : {}),
        ac: caCible ?? target.ac,
        dc: null,
        acBonus: 0,
        damage: null,
        ...(armeDuJet ? { weaponProperties: armeDuJet.properties } : {}),
        // V4-197 (Balayage) : le type des dégâts de l'arme, que la suite sur une autre créature reprend.
        ...(armeDuJet?.damageType ? { damageType: armeDuJet.damageType } : {}),
      };
      const pool = await reactorPool();
      // V3.1-207 : une réaction impose une sauvegarde à l'assaillant (Majesté souveraine) : ses bonus, lus seulement alors.
      const sauvegardesImposees = new Set(
        pool.candidates.flatMap((c) => (c.activation.roll_operations ?? []).flatMap((o) => (o.op === "attacker_save" ? [o.ability] : [])))
      );
      if (sauvegardesImposees.size > 0) {
        const bonus: NonNullable<PendingRoll["rollerSaves"]> = {};
        for (const carac of sauvegardesImposees) {
          if (ctx) bonus[carac] = ctx.sheet.savingThrows[carac].mod;
          else if (actorParticipant)
            bonus[carac] = (await targetSaveBonus(supabase, { target: actorParticipant, isPc: false, ability: carac, campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale })).bonus;
        }
        roll.rollerSaves = bonus;
      }
      // V4-184 (esquisse A) : un PNJ touché par l'attaque d'un PJ, qui peut Détourner l'attaque (chef gobelin) : une ligne
      // par allié qui peut prendre sa place, offerte au MJ. Lu seulement sur une touche (quatre lectures : scène, combat, lignes, fiches).
      const touche = outcomeOf(roll) === "hit";
      const detour = touche && ctx && !targetIsPc ? await detournementPossible(supabase, { campaignId: params.campaignId, targetId: `participant:${target.id}` }) : null;
      const r = await interveneOnRoll(supabase, {
        ...(detour ? { pnjSiTouche: lignesDeDetour({ pnj: { id: detour.gobelin.id, label: detour.gobelin.label }, nom: "Détourner l'attaque", allies: detour.allies.map((a) => ({ id: a.id, label: a.label })) }) } : {}),
        callerIsGm: params.callerIsGm ?? true,
        campaignId: params.campaignId,
        combat,
        roll,
        pool,
        label: `${actorName} attaque ${target.label} (${label}) : ${attack.total}`,
        resume: { input: params.input, callerIsGm: params.callerIsGm ?? true, preset: { label, expression: attack.expression, critRange } },
        locale: params.locale,
      });
      if (r.kind === "window") return pendingResult(r.windowId, [`${actorName} attaque ${target.label} (${label}) : ${attack.total} — en attente des réactions.`], shown);
      if (r.automatic.length > 0) {
        const totalAvant = attack.total;
        attack = attackFromPreset({ total: r.roll.total, natural: r.roll.natural ?? 0, critRange, acBonus: r.roll.acBonus, label, expression: attack.expression });
        acBonus = r.roll.acBonus;
        // V3.1-199 : le nom de la réaction et de qui la joue, jamais la clé de la règle ; le total seulement s'il change.
        const noms = nomsDesReactions(pool, r.automatic);
        fait(attack.total !== totalAvant ? `${noms} : le jet devient ${attack.total}.` : `Réaction : ${noms}.`);
      }
      if (r.roll.forcedMiss) attaqueRatee = true;
      if (r.roll.forcedHit) toucheForcee = true;
      if (r.roll.masteryOverride) botteTactique = r.roll.masteryOverride;
    }
    if (params.preset?.attack?.forcedMiss) attaqueRatee = true;
    if (params.preset?.attack?.forcedHit) toucheForcee = true;
    // V4-181 : une flèche, un carreau (arme à munitions, ou attaque de monstre à l'arc ou à l'arbalète) tirés à travers un Mur de vent ratent d'office ;
    // à travers un Mur prismatique, toute attaque à distance (non magique : la couche rouge ; magique, Arme +1 : l'orange).
    const projectile = estUnProjectile({ proprietes: armeDuJet?.properties, texte: monsterAction ? `${monsterAction.name} ${monsterAction.description ?? ""}` : undefined });
    const aDistance = armeDuJet ? armeDuJet.properties.includes("ranged") : projectile || (monsterAction !== null && /ranged attack|attaque à distance/i.test(monsterAction.description ?? ""));
    const magique = action.kind === "weapon" && ctx !== null && armeMagique(ctx.sheet, action.itemId);
    if (!attaqueRatee && aDistance && attaquant && attaquant.pos_x !== null && target.pos_x !== null) {
      const devie = await murQuiDevieEntreLesLignes(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes: tousParticipants, pcEntityIds, callerIsGm: !joueur, de: { x: Number(attaquant.pos_x), y: Number(attaquant.pos_y) }, vers: { x: Number(target.pos_x), y: Number(target.pos_y) }, tir: { projectile, magique } });
      if (devie) {
        attaqueRatee = true;
        fait(`${devie} arrête le tir : l'attaque rate.`);
      }
    }
    // V4-130 : Coup déchirant — +5 à ce jet si un autre que l'attaquant a déchiré la garde de la cible ; la marque est consommée.
    const dechirant = bonusDechirant(etats(target), attaquant?.id ?? "");
    if (dechirant.marque) {
      effects.push({ action: "remove_condition", who: targetKey, key: dechirant.marque });
      fait(`Garde déchirée : +5 au jet de ${actorName}.`);
    }
    const caEffective = caCible === null ? null : caCible + acBonus - dechirant.bonus;
    // V3.1-207 : sauvegarde de l'assaillant ratée : l'attaque rate, quoi qu'en dise le dé.
    // V4-133 (Visée infaillible) : la touche forcée l'emporte sur le dé, jamais sur une sauvegarde de l'assaillant ratée.
    verdict = attaqueRatee ? "miss" : toucheForcee ? "hit" : attackVerdict(attack, caEffective);
    // V5-20 : l'attaque apprend une heure à la compétence de l'arme (rien avec un ruleset à classes).
    if (action.kind === "weapon" && ctx?.competences) await apprendreDuJet(supabase, ctx, { key: armeDuJet ? competenceDeLArme(armeDuJet.properties) : ctx.competences.lecteur.arme(null).key, total: attack.total, dc: caEffective });
    // V4-105 (D9) : un coup qui touche au contact d'un Paralysé, d'un Inconscient, est un critique ; jamais contre une armure en adamantium.
    if (verdict !== null) {
      let critique = critiqueSelonEtats(verdict === "hit", attack.isCritical, situation);
      // V4-401 (armure d'adamantium d'un PJ) : sa fiche n'est lue que sur un critique.
      if (critique && targetIsPc && target.entity_id) {
        const visee = ficheCible ?? (await resolveCharacterActionContext(supabase, target.entity_id, params.campaignId, params.locale));
        if (visee?.sheet.sansCritiqueSubi) critique = false;
      }
      if (critique !== attack.isCritical && verdict === "hit") {
        hintsBefore.push(critique ? `${target.label} est sans défense au contact : le coup est un critique.` : `${target.label} ne subit pas de critique : coup normal.`);
        attack = { ...attack, isCritical: critique };
      }
    }
    if (attaqueRatee) fait(`${actorName} rate sa sauvegarde : l'attaque rate.`);
    fait(
      `${actorName} attaque ${target.label} (${label}) : ${totalLu(attack)}` +
        // V4-166 : la CA qui a tranché (abri, Bouclier… compris), pas celle de la fiche : sinon « 17 contre CA 16 — raté » se lit comme une erreur.
        (target.ac === null ? " — CA inconnue, la table tranche" : ` contre CA ${caEffective ?? target.ac} — ${verdict === "hit" ? "touché" : "raté"}`) +
        (attack.isCritical ? " (critique)" : attack.isCriticalFail ? " (échec critique)" : "") +
        ".",
      attackFactForPlayer({ actor: actorName, target: target.label, label, total: attack.total, verdict: target.ac === null ? null : verdict, critical: attack.isCritical, criticalFail: attack.isCriticalFail })
    );
    // V4-195 (Image miroir) : une touche sur le porteur de doubles peut frapper l'un d'eux à sa place.
    if (verdict === "hit" && !params.preset?.damage && (await surUnDouble(attaquant, action.kind === "monster_action" ? sensesFromStatBlock(monster?.statBlock?.senses).senses : sensDuPersonnage()))) verdict = "miss";
    // V4-401 : l'arme fragile ou grossière d'un personnage cède sur un 1 naturel.
    const casse = action.kind === "weapon" && ctx && attack.isCriticalFail ? await casserLArme(supabase, { ctx, callerId: params.callerId, itemId: action.itemId, naturel: 1 }) : null;
    if (casse) fait(casse.fait);
    // V4-407 : la magie qui joue à chaque touche finit par se montrer.
    if (action.kind === "weapon" && ctx && verdict === "hit") {
      for (const f of (await noterLesManifestations(supabase, { ctx, campaignId: params.campaignId, userId: params.callerId, occasion: "touche", itemId: action.itemId })).faits) fait(f);
    }
    if (actorTriggerKey && caEffective !== null) events = eventsForAttack({ attacker: actorTriggerKey, target: targetKey, result: attack, ac: caEffective, ...(armeDuJet ? { weapon: armeDuJet } : {}) });
    // V3.1-148 : la botte de l'arme, si elle est maîtrisée.
    // Seuls comptent les choix de maîtrise encore ouverts à la fiche (comme l'onglet Actions) : une classe retirée ne laisse pas sa maîtrise.
    const maitrises = (c: NonNullable<typeof ctx>) =>
      Object.fromEntries(c.remainingChoices.filter((r) => r.kind === "weapon_mastery").map((r) => [r.id, c.characterData.choices[r.id]]));
    if (action.kind === "weapon" && ctx && target.ac !== null && verdict !== null) {
      const objet = ctx.inventoryData?.items.find((i) => i.id === action.itemId);
      const refObjet = objet ? ((objet as { ref?: { kind: "rule"; key: string } | { kind: "entity"; id: string } }).ref ?? null) : null;
      // V4-197 : une arme d'aptitude (Lames psychiques) joue sa botte sans maîtrise choisie.
      const donnee = armeDAptitude(ctx.sheet.features, action.itemId);
      const ref = donnee ? { kind: "rule" as const, key: donnee.id } : refObjet;
      const duSac = donnee ? donnee.weapon : armeDuSac(ctx.weaponByKey, objet);
      const brute = duSac && avecSaCompetence(ctx, duSac, ref?.kind === "rule" ? ref.key : null);
      const pacte = brute ? avecLePacte(brute, armeDePacteLiee(ctx.activeEffects, action.itemId)) : null;
      // V4-195 : sous Crosse des druides, le gourdin ou le bâton porte la caractéristique d'incantation.
      const arme = pacte && !donnee && ref?.kind === "rule" ? sousLaCrosse(pacte, ref.key, ctx.sheet.armeDeSort, ctx.sheet.spellcasting?.ability) : pacte;
      const botteJouee =
        ref?.kind === "rule" && arme
          ? effectiveMastery({ weaponMastery: arme.masteryKey ?? null, mastered: donnee ? donnee.botteLibre : arme.masteryFree === true || isWeaponMastered(maitrises(ctx), ref.key) || botteParLaPratique(ctx.sheet, arme.properties), override: botteTactique, tacticalMaster: ctx.sheet.features.some((f) => f.key === "fighter-tactical-master") })
          : null;
      if (ref?.kind === "rule" && arme && botteJouee) {
        const { abilityMod: mod, proficiencyBonus } = nombresDuCoup(ctx.sheet, arme);
        const botte = masteryOnAttack({
          mastery: botteJouee,
          verdict,
          targetKey,
          sourceId: attaquant?.id ?? ctx.entityId,
          round: combat.round,
          abilityMod: mod,
          proficiencyBonus,
          damageType: arme.damageType,
        });
        effects.push(...botte.effects);
        hintsBefore.push(...botte.hints);
        if (botte.toppleSave) {
          if (targetIsPc) {
            hintsBefore.push(`Renversement : ${target.label} fait un jet de sauvegarde de Constitution DD ${botte.toppleSave.dc}, ou tombe À terre.`);
          } else {
            const { bonus } = await targetSaveBonus(supabase, { target, isPc: false, ability: "con", campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale });
            const jet = rollDice(1, 20, serverRng).rolls[0]! + bonus;
            const renverse = jet < botte.toppleSave.dc;
            const issue = `Renversement : ${target.label} ${renverse ? "rate" : "réussit"} sa sauvegarde de Constitution`;
            const suite = `${renverse ? " et tombe À terre" : ""}.`;
            fait(`${issue} (${jet} contre DD ${botte.toppleSave.dc})${suite}`, `${issue}${suite}`);
            if (renverse) effects.push({ action: "apply_condition", who: targetKey, key: "prone" });
          }
        }
      }
      // V4-197 (Rossée de racines) : la botte en plus cochée au jet (Poussée ou Renversement), à son propre tour, avec
      // une arme lourde ou polyvalente au corps à corps, en plus de la botte de l'arme. La Poussée reste une indication.
      const sonTour = attaquant !== null && attaquant !== undefined && orderParticipants(tousParticipants)[combat.turn_index]?.id === attaquant.id;
      const enPlus = arme && verdict === "hit" ? botteEnPlusJouee({ permises: ctx.sheet.bottesEnPlus ?? [], choix: action.extraMastery, arme, sonTour, botteJouee }) : null;
      if (enPlus && arme) {
        const { abilityMod: mod, proficiencyBonus } = nombresDuCoup(ctx.sheet, arme);
        const botte = masteryOnAttack({ mastery: enPlus, verdict, targetKey, sourceId: attaquant?.id ?? ctx.entityId, round: combat.round, abilityMod: mod, proficiencyBonus, damageType: arme.damageType });
        effects.push(...botte.effects);
        hintsBefore.push(...botte.hints);
        if (botte.toppleSave) {
          if (targetIsPc) hintsBefore.push(`Renversement : ${target.label} fait un jet de sauvegarde de Constitution DD ${botte.toppleSave.dc}, ou tombe À terre.`);
          else {
            const { bonus } = await targetSaveBonus(supabase, { target, isPc: false, ability: "con", campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale });
            const jet = rollDice(1, 20, serverRng).rolls[0]! + bonus;
            const renverse = jet < botte.toppleSave.dc;
            const issue = `Renversement : ${target.label} ${renverse ? "rate" : "réussit"} sa sauvegarde de Constitution`;
            const suite = `${renverse ? " et tombe À terre" : ""}.`;
            fait(`${issue} (${jet} contre DD ${botte.toppleSave.dc})${suite}`, `${issue}${suite}`);
            if (renverse) effects.push({ action: "apply_condition", who: targetKey, key: "prone" });
          }
        }
      }
    }
    // V4-119 : la même botte pour une créature qui porte le trait « Maîtrise des armes » (choix de l'auteur), d'après
    // l'arme du SRD que nomme son attaque. Le ruleset n'est lu que pour elle. La Poussée reste une indication : le MJ
    // déplace le pion à la table.
    if (action.kind === "monster_action" && monsterAction?.attack_bonus !== undefined && monster && maitriseLesArmes(monster.traits) && target.ac !== null && verdict !== null) {
      const botteDuPnj = botteDeLAttaque(action.name, await armesAvecBottes(supabase, params.campaignId));
      if (botteDuPnj) {
        const fp = monster.statBlock?.challenge_rating ?? null;
        const botte = masteryOnAttack({
          mastery: botteDuPnj,
          verdict,
          targetKey,
          sourceId: attaquant?.id ?? actorParticipant?.id ?? "",
          round: combat.round,
          abilityMod: modDeLAttaquePnj({ attackBonus: monsterAction.attack_bonus, cr: fp }),
          proficiencyBonus: maitriseDuFp(fp),
          damageType: monsterAction.damage?.[0]?.type ?? null,
        });
        effects.push(...botte.effects);
        hintsBefore.push(...botte.hints);
        if (botte.toppleSave) {
          if (targetIsPc) {
            hintsBefore.push(`Renversement : ${target.label} fait un jet de sauvegarde de Constitution DD ${botte.toppleSave.dc}, ou tombe À terre.`);
          } else {
            const { bonus } = await targetSaveBonus(supabase, { target, isPc: false, ability: "con", campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale });
            const jet = rollDice(1, 20, serverRng).rolls[0]! + bonus;
            const renverse = jet < botte.toppleSave.dc;
            const issue = `Renversement : ${target.label} ${renverse ? "rate" : "réussit"} sa sauvegarde de Constitution`;
            const suite = `${renverse ? " et tombe À terre" : ""}.`;
            fait(`${issue} (${jet} contre DD ${botte.toppleSave.dc})${suite}`, `${issue}${suite}`);
            if (renverse) effects.push({ action: "apply_condition", who: targetKey, key: "prone" });
          }
        }
      }
    }
    // V4-70 : Attaques avisées, un raté marque la cible pour la prochaine attaque de ce guerrier.
    if (ctx && target.ac !== null && verdict !== null) {
      effects.push(...studiedAttackMark({ studied: ctx.sheet.features.some((f) => f.key === "fighter-studied-attacks"), verdict, targetKey, sourceId: attaquant?.id ?? ctx.entityId, round: combat.round }));
    }
    // V4-173 : Défense contre les attaques multiples, le monstre qui touche un rôdeur qui l'a choisie a le Désavantage à
    // ses autres attaques contre lui jusqu'à la fin de son tour. La fiche du PJ n'est lue que pour un coup de monstre.
    if (action.kind === "monster_action" && verdict === "hit" && targetIsPc && target.entity_id && attaquant) {
      const ficheDuRodeur = ficheCible ?? (await resolveCharacterActionContext(supabase, target.entity_id, params.campaignId, params.locale));
      const defense = poserDefenseMultiattaque({
        aLOption: (ficheDuRodeur ? clesDesAptitudes(ficheDuRodeur.sheet.features) : []).includes(DEFENSE_MULTIATTAQUE),
        touche: true,
        assaillant: attaquant.id,
        round: combat.round,
        etatsDuRodeur: etats(target),
      });
      if (defense) {
        effects.push({ action: "apply_condition", who: targetKey, key: defense });
        hintsBefore.push(`Défense contre les attaques multiples : les autres attaques de ${attaquant.label} contre ${target.label} ont le Désavantage ce tour.`);
      }
    }
    if (verdict === "hit") {
      // V4-125 : la condition de l'Attaque sournoise (avantage, ou un allié au contact de la cible), lue sur les lignes
      // du combat déjà chargées ; elle suit la demande de dégâts (signée pour un joueur).
      const camp = (p: CombatParticipantRow) => p.is_ally || (p.entity_id !== null && pcEntityIds.has(p.entity_id));
      const edge = attaquant
        ? conditionSournoise({
            avantage,
            allies: tousParticipants
              .filter((p) => p.id !== attaquant.id && p.id !== target.id && camp(p) === camp(attaquant))
              .map((p) => ({
                conditions: [...etats(p), ...(p.hp_current === 0 ? ["unconscious"] : [])],
                distanceM: p.pos_x !== null && p.pos_y !== null && target.pos_x !== null && target.pos_y !== null ? Math.hypot(p.pos_x - target.pos_x, p.pos_y - target.pos_y) : null,
              })),
          })
        : undefined;
      chained = {
        kind: "damage",
        actor: input.actor,
        action,
        targetId: target.id,
        critical: attack.isCritical,
        ...(edge !== undefined ? { edge } : {}),
        ...(vingtNaturel(attack) ? { natural20: true } : {}),
        ...(panVise ? { pan: panVise.rang } : {}),
        ...(joueur
          ? {
              token: signDamageToken(
                { actorEntityId: input.actor.kind === "character" ? input.actor.entityId : input.actor.participantId, action, targetId: target.id, critical: attack.isCritical, ...(edge !== undefined ? { edge } : {}), ...(vingtNaturel(attack) ? { natural20: true } : {}), ...(panVise ? { pan: panVise.rang } : {}) },
                cleDesJetons()
              ),
            }
          : {}),
      };
    }
  } else if (input.kind === "damage") {
    let total: number;
    let damageType: string | undefined;
    // Sauvagerie martiale : les dés de l'arme seuls, quand le serveur vient de les lancer.
    let weaponDice: { count: number; faces: number; sum: number; min?: number } | undefined;
    // V4-107 : les dégâts en plus d'un autre type, lancés avec le jet et appliqués à part (gardés à travers une fenêtre de réactions).
    let extras: { damageType: string; total: number }[] = [];
    // V4-173 : le coup porte la Marque du chasseur posée par ce PJ (Proie supérieure).
    let coupMarque = false;
    if (params.preset?.damage) {
      total = params.preset.damage.total;
      damageType = params.preset.damage.type;
      extras = params.preset.damage.extras ?? [];
    } else if (action.kind === "weapon" && ctx) {
      const faitsDegats = await faitsDesMarques();
      coupMarque = faitsDegats?.marques?.includes(MARQUE_DU_CHASSEUR) === true;
      // V4-195 (Coup au but) : les dégâts aussi se fondent sur la caractéristique d'incantation (vérifiée à la touche, signée).
      const caracDuCoupAuBut = action.trueStrike ? caracDuCoupAuButALaTable(ctx) : null;
      if (caracDuCoupAuBut && "refus" in caracDuCoupAuBut) return { ok: false, reason: caracDuCoupAuBut.refus };
      const rolled = await rollWeaponDamage(supabase, {
        ...(caracDuCoupAuBut ? { caracImposee: caracDuCoupAuBut.carac } : {}),
        entityId: ctx.entityId, campaignId: params.campaignId, itemId: action.itemId, critical: critique, versatile: false, lightExtra: action.extra === "light", locale: params.locale,
        ...(faitsDegats ? { faits: faitsDegats } : {}),
        rng: rngDegats,
      });
      if ("error" in rolled) return { ok: false, reason: rolled.error };
      if (!rolled.damage) return { ok: false, reason: "not_a_weapon" };
      total = rolled.damage.total;
      weaponDice = rolled.damage.weaponDice;
      shown.push(rolled.damage);
      extras = (rolled.extraDamage ?? []).map((x) => ({ damageType: x.damageType, total: x.roll.total }));
      for (const x of rolled.extraDamage ?? []) shown.push(x.roll);
      // V4-195 (Crosse des druides) : la force, choisie à ce coup, si l'arme frappe bien sous le sort.
      if (action.shillelaghForce && !caracDuCoupAuBut) {
        const objetDuCoup = ctx.inventoryData?.items.find((i) => i.id === action.itemId);
        const refDuCoup = objetDuCoup ? ((objetDuCoup as { ref?: { kind: "rule"; key: string } | { kind: "entity"; id: string } }).ref ?? null) : null;
        if (refDuCoup?.kind === "rule" && frappeSousLaCrosse(refDuCoup.key, ctx.sheet.armeDeSort)) {
          damageType = "force";
          fait("Crosse des druides : dégâts de force.");
        } else fait("Crosse des druides : l'arme ne frappe pas sous le sort, les dégâts restent ceux de l'arme.");
      }
      if (caracDuCoupAuBut) {
        // V4-195 (Coup au but) : radiants si la personne l'a pris ; et les dés radiants du niveau, doublés au critique.
        if (action.trueStrikeRadiant) damageType = "radiant";
        const des = desRadiantsDuCoupAuBut(niveauDe(ctx));
        if (des > 0) {
          const radiants = resolveDamageRoll({ formula: `${des}d6`, critical: critique }, rngDegats);
          shown.push(radiants);
          extras.push({ damageType: "radiant", total: radiants.total });
          fait(`Coup au but : ${radiants.total} dégâts radiants en plus.`);
        }
      }
    } else if (action.kind === "monster_action" && monsterAction?.damage && monsterAction.damage.length > 0) {
      total = 0;
      // V4-138 : l'Engagement du maître des chaînes rend radiants ou nécrotiques les dégâts physiques du familier (vérifié sur la fiche du maître).
      const engagement =
        actorParticipant && !estUnFamilier(actorParticipant) && actorParticipant.summoned_by && action.familier?.type === "force"
          ? // V4-197 (Coordination facilitée) : la bête frappe en force, si l'aptitude de son maître le permet.
            await (async () => {
              const c = await compagnonALaTable(supabase, { ligne: actorParticipant, participants: participantsSignes ?? (await listCombatParticipants(supabase, combat.id)), campaignId: params.campaignId, locale: params.locale });
              return c?.force ? { type: "force" as const, dd: null, maitre: c.maitre.label } : null;
            })()
          : actorParticipant && estUnFamilier(actorParticipant)
          ? await engagementDuFamilier(supabase, { campaignId: params.campaignId, familier: actorParticipant, participants: participantsSignes ?? (await listCombatParticipants(supabase, combat.id)), type: action.familier?.type ?? null, locale: params.locale })
          : null;
      const investi = engagement?.type ?? null;
      // V4-138 : la sauvegarde que la touche impose (« Constitution Saving Throw: DC 12… Failure: Poisoned ») est demandée
      // à la cible comme celle d'un sort, ses dégâts lancés par le serveur ; un familier investi impose le DD de son maître.
      const attaqueLue = npcAttackFromAction(actionDeFiche(monsterAction));
      const sauvegarde = sauvegardeALaTouche((attaqueLue && engagement?.dd != null ? attaqueInvestie(attaqueLue, { type: null, dd: engagement.dd }) : attaqueLue)?.onHit);
      if (sauvegarde) {
        const issueLancee = (i: IssueALaTouche) => {
          let degats = 0;
          for (const d of i.degats) {
            const r = resolveDamageRoll({ formula: formatFormulaNode(d.formule), critical: false }, rngDegats);
            degats += r.total;
            shown.push(r);
          }
          const type = i.degats.find((d) => d.type)?.type;
          return { damage: degats, ...(type ? { damage_type: type } : {}), conditions: i.etats };
        };
        const etatsImposes = [...new Set([...sauvegarde.echec.etats, ...sauvegarde.reussite.etats])];
        const libelle = `${monsterAction.name} · JS ${ABILITY_LABELS[sauvegarde.ability]} DD ${sauvegarde.dc}`;
        demandesDeZone.push({
          cible: target,
          label: libelle,
          ability: sauvegarde.ability,
          dc: sauvegarde.dc,
          effect: zSaveRequestEffect.parse({ on_fail: issueLancee(sauvegarde.echec), on_success: issueLancee(sauvegarde.reussite), ...(etatsImposes.length > 0 ? { source: { conditions: etatsImposes } } : {}) }),
        });
        fait(`${target.label} : sauvegarde de ${ABILITY_LABELS[sauvegarde.ability]} DD ${sauvegarde.dc} demandée (${monsterAction.name})${engagement?.dd != null ? `, au DD de ${engagement.maitre} (Engagement du maître des chaînes)` : ""}.`);
      }
      // V4-224 : la Morsure d'un lycanthrope sur un Humanoïde : la sauvegarde de Constitution est demandée à la cible ;
      // ratée, la malédiction se pose à la réponse, réussie, l'immunité contre ce lycanthrope. Rien si elle est déjà maudite.
      const texteDeLAction = !sauvegarde && actorParticipant ? actionDeFiche(monsterAction).text : "";
      if (actorParticipant && maledictionALaTouche(texteDeLAction)) {
        const porteur = target.entity_id ?? `participant:${target.id}`;
        const humanoide = targetIsPc || (await etiquettesDeLaCible(supabase, { target, isPc: false, worldId: campaign.worldId, locale: params.locale })).includes("humanoid");
        // Un PJ joué par une personne ne lit pas les effets d'une autre fiche : la réponse ne pose qu'un effet par sorte.
        const effetsDeLaCible =
          humanoide && !joueur ? await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: target.entity_id ? [target.entity_id] : [], participantIds: target.entity_id ? [] : [target.id] }) : [];
        const demande = demandeDeMalediction({
          texte: texteDeLAction,
          humanoide,
          effets: effetsDeLaCible.flatMap((r) => effectFromRow(r, porteur) ?? []),
          porteur,
          etats: Array.isArray(target.conditions) ? target.conditions.filter((c): c is string => typeof c === "string") : [],
          mordeur: { id: actorParticipant.id, label: actorParticipant.label },
        });
        if (demande) {
          demandesDeZone.push({ cible: target, label: `${monsterAction.name} · JS ${ABILITY_LABELS[demande.ability]} DD ${demande.dc} (malédiction)`, ability: demande.ability, dc: demande.dc, effect: zSaveRequestEffect.parse(demande.effect) });
          fait(`${target.label} : sauvegarde de ${ABILITY_LABELS[demande.ability]} DD ${demande.dc} demandée contre la malédiction (${monsterAction.name}).`);
        }
      }
      // V4-247 (Griffes du slaad) : la touche empêche la cible de regagner des PV jusqu'au début du prochain tour du monstre.
      if (actorParticipant && bloqueLesSoinsALaTouche(actionDeFiche(monsterAction).text)) {
        effects.push({ action: "apply_condition", who: `participant:${target.id}`, key: marqueDeSoinsBloques(actorParticipant.id) });
        fait(`${target.label} ne peut plus regagner de points de vie avant le début du prochain tour de ${actorParticipant.label}.`);
      }
      for (const part of monsterAction.damage) {
        const avant = rngDegats.servis().length;
        const roll = resolveDamageRoll({ formula: formatFormulaNode(part.dice), critical: critique }, rngDegats);
        await recordMonsterRoll(supabase, { campaignId: params.campaignId, entityId: actorParticipant?.entity_id ?? null, kind: "damage", secret: input.secret, roll, who: actorName, what: `Dégâts — ${monsterAction.name}`, byHand: rngDegats.servis().length > avant });
        total += roll.total;
        shown.push(roll);
        damageType ??= investi && ["bludgeoning", "piercing", "slashing"].includes((part.type ?? "").toLowerCase()) ? investi : part.type;
      }
      // V4-107 (B5) : un PNJ qui porte la Marque du chasseur frappe sa proie : le d6 en plus, de son type (force), à part.
      if (actorParticipant) {
        const lignes = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
        const effetsLus = await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds, callerIsGm: !joueur });
        const porteur = porteurDeLaLigne(actorParticipant, pcEntityIds);
        const { marques, situations } = marquesSurLaCible(effetsLus, target, porteur, pcEntityIds);
        const des = marques.length > 0 ? desEnSituationDuPorteur(effetsLus, porteur, { situations, marques }, "weapon") : [];
        const typeDuCoup = damageType ?? "untyped";
        for (const part of resolveTypedBonusDice(des.map((d) => (d.damageType ? d : { ...d, damageType: typeDuCoup })), critique, serverRng)) {
          await recordMonsterRoll(supabase, { campaignId: params.campaignId, entityId: actorParticipant.entity_id, kind: "damage", secret: input.secret, roll: part.roll, who: actorName, what: `Dégâts en plus — ${monsterAction.name}` });
          shown.push(part.roll);
          if (part.damageType === typeDuCoup) total += part.roll.total;
          else extras.push({ damageType: part.damageType, total: part.roll.total });
        }
        // V4-197 (Fureur bestiale) : la première touche du tour du compagnon sur la proie que son maître a marquée ajoute
        // le dé de la Marque du chasseur (1d10 avec Tueur d'ennemis), en force ; daté sur le tour du maître, où elle agit.
        if (actorParticipant.summoned_by && !estUnFamilier(actorParticipant)) {
          const c = await compagnonALaTable(supabase, { ligne: actorParticipant, participants: lignes, campaignId: params.campaignId, locale: params.locale });
          const maitre = c ? { entityId: c.ctx.entityId } : null;
          const marquee = c?.ctx.sheet.compagnon?.markBonus === true && marquesSurLaCible(effetsLus, target, c.ctx.entityId, pcEntityIds).marques.includes(MARQUE_DU_CHASSEUR);
          if (c && maitre && marquee && (await faitCeTour(supabase, { campaignId: params.campaignId, actor: maitre, cles: [CLE_FUREUR_MARQUEE], callerIsGm: !joueur })) === false) {
            await daterPourLeTour(supabase, { campaignId: params.campaignId, actor: maitre, cles: [CLE_FUREUR_MARQUEE], callerIsGm: !joueur });
            const faces = c.ctx.sheet.features.some((f) => f.key === "ranger-foe-slayer") ? 10 : 6;
            const roll = resolveDamageRoll({ formula: `1d${faces}`, critical: critique }, rngDegats);
            await recordMonsterRoll(supabase, { campaignId: params.campaignId, entityId: actorParticipant.entity_id, kind: "damage", secret: input.secret, roll, who: actorName, what: `Dégâts en plus — ${monsterAction.name}` });
            shown.push(roll);
            extras.push({ damageType: "force", total: roll.total });
            fait(`${actorParticipant.label} frappe la proie marquée par ${c.maitre.label} : ${roll.total} dégâts de force en plus.`);
          }
          // V4-197 (Asservissement) : la première touche de chaque tour de l'aberration asservie sur une créature sous le
          // maléfice de son maître ajoute les dés du sort, psychiques ; daté sur la ligne du maître, une clé par tour joué.
          const contre = contreMarqueDeLEtiquette(monster?.statBlock ?? null, actorParticipant.label);
          const ligneDuMaitre = contre ? lignes.find((l) => l.id === actorParticipant.summoned_by) : undefined;
          if (contre && ligneDuMaitre?.entity_id) {
            const maitreDuSort = ligneDuMaitre.entity_id;
            const porteurCible = porteurDeLaLigne(target, pcEntityIds);
            const sousLeSort = effetsLus.some((e) => e.bearer === porteurCible && e.source === maitreDuSort && e.effectId.startsWith(contre.effectPrefix));
            const cle = `asservissement:${turnStamp(combat.round, combat.turn_index)}`;
            const acteur = { entityId: maitreDuSort };
            if (sousLeSort && (await faitCeTour(supabase, { campaignId: params.campaignId, actor: acteur, cles: [cle], callerIsGm: !joueur })) === false) {
              await daterPourLeTour(supabase, { campaignId: params.campaignId, actor: acteur, cles: [cle], callerIsGm: !joueur });
              const roll = resolveDamageRoll({ formula: `${contre.count}d${contre.faces}`, critical: critique }, rngDegats);
              await recordMonsterRoll(supabase, { campaignId: params.campaignId, entityId: actorParticipant.entity_id, kind: "damage", secret: input.secret, roll, who: actorName, what: `Dégâts en plus — ${monsterAction.name}` });
              shown.push(roll);
              extras.push({ damageType: contre.damageType, total: roll.total });
              fait(`${actorParticipant.label} frappe ${target.label}, sous le maléfice de ${ligneDuMaitre.label} : ${roll.total} dégâts en plus.`);
            }
          }
          // V4-197 (Charge de la bête des terres) : son dernier pas, en ligne droite d'au moins 6 m jusqu'à la cible, donne
          // les dés en plus (du même type) et renverse une cible assez petite.
          const charge = c ? chargeDuTexte(actionDeFiche(monsterAction).text) : null;
          if (charge && elanDeLaLigne(actorParticipant, target, turnStamp(combat.round, combat.turn_index), charge.minM)) {
            const roll = resolveDamageRoll({ formula: `${charge.des.count}d${charge.des.faces}`, critical: critique }, rngDegats);
            await recordMonsterRoll(supabase, { campaignId: params.campaignId, entityId: actorParticipant.entity_id, kind: "damage", secret: input.secret, roll, who: actorName, what: `Dégâts en plus — ${monsterAction.name}` });
            shown.push(roll);
            total += roll.total;
            const taille = tailleDe(await tailleDeLaCible(supabase, { target, isPc: targetIsPc, campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale }));
            const renverse = renverseeParLaCharge(charge, taille);
            if (renverse) effects.push({ action: "apply_condition", who: `participant:${target.id}`, key: "prone" });
            fait(`${actorParticipant.label} charge ${target.label} : ${roll.total} dégâts en plus${renverse ? ", et la cible tombe À terre" : ""}.`);
          }
        }
      }
    } else {
      return { ok: false, reason: "no_formula" };
    }
    // V3.1-160 (ADR 0075) : les dégâts sont lancés, rien n'est écrit — quelqu'un peut-il réagir ?
    if (!params.preset) {
      // V4-138 : la clé de réacteur du maître d'un familier visé (son entité pour un PJ, sa ligne sinon).
      const maitreDuFamilier = estUnFamilier(target) ? (participantsSignes ?? (await listCombatParticipants(supabase, combat.id))).find((p) => p.id === target.summoned_by) : undefined;
      const cleDuMaitre = maitreDuFamilier ? (maitreDuFamilier.entity_id && pcEntityIds.has(maitreDuFamilier.entity_id) ? maitreDuFamilier.entity_id : `participant:${maitreDuFamilier.id}`) : null;
      let roll: PendingRoll = {
        kind: "damage",
        roller: ctx ? ctx.entityId : `participant:${actorParticipant?.id ?? ""}`,
        target: targetReactKey,
        natural: null,
        total,
        critRange: 20,
        ac: null,
        dc: null,
        acBonus: 0,
        damage: { base: total, multiplier: 1, ...(weaponDice ? { weaponDice } : {}) },
        ...(armeDuJet ? { weaponProperties: armeDuJet.properties } : {}),
        // V4-172 (Déviation des attaques) : le type des dégâts, pour les réactions filtrées par type.
        ...(damageType ? { damageType } : {}),
        ...(avantageSournois !== undefined ? { edge: avantageSournois } : {}),
        ...(critique ? { critical: true } : {}),
        // V4-138 (Engagement du maître des chaînes) : la cible est un familier ; son maître peut lui donner la Résistance.
        ...(cleDuMaitre ? { targetFamiliarOf: cleDuMaitre } : {}),
        // V4-173 (Pourfendeur de colosses) : la cible est-elle déjà blessée ?
        ...(target.hp_current !== null && target.hp_max !== null ? { targetWounded: target.hp_current < target.hp_max } : {}),
        // V4-173 (Défense du chasseur supérieure) : la résistance se choisit d'après le type des dégâts.
        ...(damageType ? { damageType } : {}),
      };
      const pool = await reactorPool();
      // V4-146 : le type de la cible, lu seulement si une réaction en dépend (Châtiment divin contre un Fiélon ou un Mort-vivant).
      if (reactionSelonLeType(pool.candidates)) {
        roll = { ...roll, targetCreatureType: (await targetProfileFor(supabase, { target, isPc: targetIsPc, campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale })).creatureType };
      }
      // V4-197 (Assassin) : le premier round et les sauvegardes de la cible, lus seulement si une réaction en dépend.
      const exigences = exigencesDuJet(pool.candidates);
      if (exigences.premierRound) roll = { ...roll, firstRound: combat.round === 1 };
      // V4-197 (Fente, esquisse A) : le dernier pas de l'auteur, à son tour, finit-il au contact de la cible ?
      if (exigences.elanMin !== null) {
        const lignes = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
        const auteur = actorParticipant ?? lignes.find((l) => l.entity_id !== null && l.entity_id === ctx?.entityId) ?? null;
        roll = { ...roll, elan: elanDeLaLigne(auteur, target, turnStamp(combat.round, combat.turn_index), exigences.elanMin) };
      }
      if (exigences.sauvegardesDeLaCible.length > 0) {
        const targetSaves: NonNullable<PendingRoll["targetSaves"]> = {};
        for (const carac of exigences.sauvegardesDeLaCible)
          targetSaves[carac] = (await targetSaveBonus(supabase, { target, isPc: targetIsPc, ability: carac, campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale })).bonus;
        roll = { ...roll, targetSaves };
      }
      // V4-125 (esquisse A) : un roublard qui frappe à l'arme voit ses options de Frappe malicieuse avec son Attaque sournoise.
      const regles = ctx?.sheet.features.map((f) => f.key) ?? [];
      const frappes =
        ctx && action.kind === "weapon" && regles.includes("rogue-cunning-strike") && pool.candidates.some((c) => c.ruleKey === SNEAK_ATTACK && c.actorId === ctx.entityId)
          ? {
              actorId: ctx.entityId,
              vue: optionsDeFrappe({
                regles,
                niveau: actorNumbersFor(ctx, SNEAK_ATTACK)["class.level"] ?? 1,
                trousseDEmpoisonneur: porteUneTrousseDEmpoisonneur((ctx.inventoryData?.items ?? []) as { ref?: { kind?: string; key?: string }; name?: string; label?: string }[]),
                tailleCible: await tailleDeLaCible(supabase, { target, isPc: targetIsPc, campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale }),
                table: true,
                // V4-197 (Omniprésence, esquisse A) : les autres créatures debout du combat, lues seulement si la fiche le permet.
                ...(ctx.sheet.tripSecondTarget
                  ? {
                      // « à 1,50 m ou moins de votre main du mage » : mesurées depuis la main posée du roublard.
                      secondesCibles: await (async () => {
                        const lignes = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
                        const soi = lignes.find((l) => l.entity_id === ctx.entityId);
                        const main = soi ? objetDeSortDe(lignes, soi.id, MAIN_DU_MAGE) : null;
                        const candidates = lignes.filter((l) => l.id !== target.id && l.entity_id !== ctx.entityId && !estObjetDeSort(l) && (l.hp_current ?? 1) > 0);
                        return prochesDeLaMainDuMage(candidates, main).map((l) => ({ id: l.id, nom: l.label }));
                      })(),
                    }
                  : {}),
              }),
            }
          : undefined;
      const r = await interveneOnRoll(supabase, {
        callerIsGm: params.callerIsGm ?? true,
        callerId: params.callerId,
        campaignId: params.campaignId,
        combat,
        roll,
        pool,
        ...(frappes ? { frappes } : {}),
        label: `Dégâts sur ${target.label} : ${total}`,
        resume: { input: params.input, callerIsGm: params.callerIsGm ?? true, damageType: damageType ?? null, ...(extras.length > 0 ? { extras } : {}) },
        locale: params.locale,
      });
      if (r.kind === "window") return pendingResult(r.windowId, [`Dégâts sur ${target.label} : ${total} — en attente des réactions.`], shown);
      // V4-146 : une réaction automatique typée (Frappes radieuses) s'applique à part, dans son type.
      const parts = partsDesDegats(r.roll);
      total = parts.base;
      extras = [...extras, ...parts.extras];
    }
    // V4-130 (esquisse B) : le Coup brutal pris au jet et la Frénésie, aux dégâts qui suivent la touche (dés du serveur).
    if (action.kind === "weapon" && ctx) {
      const barbare = await barbareAuxDegatsDeLaTable(supabase, {
        ctx,
        campaignId: params.campaignId,
        callerIsGm: !joueur,
        itemId: action.itemId,
        effetsChoisis: action.brutalEffects ?? [],
        critique,
        cible: {
          key: targetKey,
          participantId: target.id,
          label: target.label,
          etats: Array.isArray(target.conditions) ? target.conditions.filter((c): c is string => typeof c === "string") : [],
        },
        round: combat.round,
      });
      if (barbare) {
        total += barbare.bonus;
        shown.push(...barbare.jets);
        effects.push(...barbare.effects);
        for (const f of barbare.faits) fait(f);
      }
      // V4-172 (esquisse 2A) : les techniques du moine cochées aux dégâts ; la Technique de la Paume seulement sur une frappe du Déluge.
      const techniques = (action.monkTechniques ?? []).filter((x) => action.monkStrike === "flurry" || (x !== "addle" && x !== "push" && x !== "topple"));
      if (techniques.length > 0 && params.moine) {
        for (const f of await params.moine.techniques(ctx, techniques, target.id)) fait(f);
      }
    }
    // V4-133 : Faveur d'attaque irrésistible (Résistance physique ignorée, Frappe écrasante sur un 20 au dé).
    const irresistible = action.kind === "weapon" && ctx ? irresistiblePourLaFiche(ctx, vingt) : null;
    if (irresistible && irresistible.bonus > 0) {
      total += irresistible.bonus;
      fait(`Frappe écrasante : +${irresistible.bonus} dégâts.`);
    }
    amount = total;
    fait(`Dégâts sur ${target.label} : ${total}${critique ? " (critique)" : ""}.`);
    // V4-189 (esquisse A) : la pastille « Assommer », au corps à corps : un coup qui mettrait à 0 PV laisse la cible à 1 PV, Inconsciente.
    const assommer = action.kind === "weapon" && action.knockOut === true && ctx ? (() => {
      const arme = armeDuPersonnage(ctx, action.itemId);
      return !("error" in arme) && !arme.weapon.isRanged;
    })() : false;
    if (action.kind === "weapon" && action.knockOut && !assommer) fait("Assommer : seulement d'un coup au corps à corps ; les dégâts s'appliquent normalement.");
    const premierCoup = effects.length;
    // V4-247 (Duel forcé) : le coup d'une créature du combat dit son auteur (un allié du lanceur qui blesse la cible).
    effects.push({ action: "deal_damage", who: targetKey, amount: total, ...(damageType ? { damage_type: damageType } : {}), critical: critique, ...(assommer ? { knock_out: true as const } : {}), ...(actorParticipant ? { by: `participant:${actorParticipant.id}` } : {}) });
    degatsAPart(extras, critique);
    // V4-247 (Armure d'Agathys) : le PJ touché au corps à corps par un monstre, tant qu'il a des PV temporaires, lui rend
    // des dégâts. Coût (QUOTAS) : une lecture des effets du PJ, seulement pour ce coup-là (MJ qui lance pour un monstre).
    const coupAuContactDeMonstre = action.kind === "monster_action" && monsterAction !== null && !estUnProjectile({ texte: `${monsterAction.name} ${monsterAction.description ?? ""}` }) && !/ranged attack|attaque à distance/i.test(monsterAction.description ?? "");
    if (coupAuContactDeMonstre && !joueur && targetIsPc && target.entity_id && actorParticipant && (target.temp_hp ?? 0) > 0) {
      const porteur = target.entity_id;
      const lus = (await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: [porteur], participantIds: [] })).flatMap((r) => {
        const e = effectFromRow(r, porteur);
        return e ? [e] : [];
      });
      for (const r of represaillesDesEffets(lus, target.temp_hp ?? 0)) {
        effects.push({ action: "deal_damage", who: `participant:${actorParticipant.id}`, amount: r.amount, damage_type: r.type, critical: false });
        fait(`${r.label} : ${actorParticipant.label} subit ${r.amount} dégâts ${DAMAGE_TYPE_LABELS_FR[r.type] ?? r.type}.`);
      }
    }
    // V4-258 (Corps brûlant) : qui touche au corps à corps une créature convoquée qui brûle subit sa brûlure.
    const armeDuCoup = action.kind === "weapon" && ctx ? armeDuPersonnage(ctx, action.itemId) : null;
    const coupAuCorpsACorps = coupAuContactDeMonstre || (armeDuCoup !== null && !("error" in armeDuCoup) && !armeDuCoup.weapon.isRanged);
    if (coupAuCorpsACorps && target.summoned_by) {
      const lignes = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
      const auteur = actorParticipant ?? lignes.find((l) => l.entity_id !== null && l.entity_id === ctx?.entityId);
      if (auteur) {
        const rendu = await brulureALaTouche(supabase, { campaignId: params.campaignId, combatId: combat.id, cible: target, attaquant: auteur, pcEntityIds, callerIsGm: !joueur });
        effects.push(...rendu.effects);
        for (const f of rendu.faits) fait(f);
      }
    }
    // V4-258 : ce que la touche d'une créature convoquée fait en plus (un état, des PV temporaires, une téléportation).
    if (action.kind === "monster_action" && monsterAction?.play?.riders && actorParticipant) {
      suiteTouche = await suiteDeLaTouche(supabase, { play: monsterAction.play, nom: monsterAction.name, attaquant: actorParticipant, cible: target, lignes: participantsSignes ?? (await listCombatParticipants(supabase, combat.id)), combat, campaignId: params.campaignId, pcEntityIds, locale: params.locale });
      if (suiteTouche) {
        effects.push(...suiteTouche.effects);
        for (const f of suiteTouche.faits) fait(f);
        if (suiteTouche.annonce) annonces.push(suiteTouche.annonce);
      }
    }
    // V4-197 (Égide projetée) : le réservoir de celui qui a réagi prend ces dégâts (toutes leurs parts) à la place de la cible.
    const prisPar = params.preset?.damage?.prisPar;
    if (prisPar) {
      const lignes = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
      const ligneDuGardien = prisPar.who.startsWith("participant:") ? lignes.find((l) => `participant:${l.id}` === prisPar.who) : lignes.find((l) => l.entity_id === prisPar.who);
      const gardien = ligneDuGardien ? `participant:${ligneDuGardien.id}` : null;
      if (gardien) for (let i = premierCoup; i < effects.length; i++) {
        const e = effects[i]!;
        if (e.action === "deal_damage" && e.who === targetKey) effects[i] = { ...e, absorbed_by: { who: gardien, key: prisPar.key } };
      }
    }
    // V4-132 sur le modèle de V4-94 : une arme enduite qui blesse expose la cible au poison, et la dose part.
    if (action.kind === "weapon" && ctx && !params.preset?.damage) {
      const arme = armeDuPersonnage(ctx, action.itemId);
      const poison = await poisonAuCoupDeLaTable(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, callerIsGm: !joueur, itemId: action.itemId, typeDeDegats: "error" in arme ? null : arme.weapon.damageType, cible: target, cleCible: targetKey, moteur: moteurDesAfflictionsSurPlace() });
      effects.push(...poison.effects);
      for (const f of poison.faits) fait(f);
    }
    // V4-173 (Proie supérieure, Chasseur 11) : une fois par tour, les dégâts en plus de la Marque touchent aussi une autre
    // créature vue à 9 m de la proie. Sans choix nommé, la plus proche des hostiles (la moins valide à égalité).
    const forceDeLaMarque = extras.find((x) => x.damageType === "force")?.total ?? 0;
    if (coupMarque && forceDeLaMarque > 0 && ctx && ctx.sheet.features.some((f) => f.key === PROIE_SUPERIEURE)) {
      const ligne = await secondeProie(supabase, {
        campaignId: params.campaignId,
        entityId: ctx.entityId,
        proie: target,
        lignes: participantsSignes ?? (await listCombatParticipants(supabase, combat.id)),
        pcEntityIds,
        callerIsGm: !joueur,
        nommee: (action.kind === "weapon" ? action.proieSuperieure : undefined) ?? null,
      });
      if (ligne) {
        fait(`Proie supérieure : ${ligne.label} subit aussi ${forceDeLaMarque} dégâts de force.`);
        effects.push({ action: "deal_damage", who: `participant:${ligne.id}`, amount: forceDeLaMarque, damage_type: "force", critical: false });
      }
    }
    if (actorTriggerKey) events = eventsForDamage({ attacker: actorTriggerKey, target: targetKey, damage: total, critical: critique });
  } else {
    // Les trois genres de sort : un personnage, un sort connu.
    if (action.kind !== "spell" || !ctx) return { ok: false, reason: "invalid_action" };
    // V3.1-110 : la cible est vérifiée AVANT de lancer — un refus ne dépense pas d'emplacement.
    const mechanics = await readSpellMechanics(supabase, { rulesetId: ctx.rulesetId, spellKey: action.spellKey });
    sortLance = mechanics;
    if (mechanics?.target && !panVise) {
      const profile = await targetProfileFor(supabase, { target, isPc: targetIsPc, campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale });
      if (mechanics.target.max_size && targetIsPc) profile.size = await tailleDeLaCible(supabase, { target, isPc: true, campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale });
      const check = isValidTarget({ target: mechanics.target }, profile);
      if (!check.ok) return { ok: false, reason: "invalid_target", detail: { refusal: check.reason, value: check.detail } };
    }
    // V4-134 (Sort ciblé, esquisse 2A) : la relance n'existe qu'après un raté de ce sort, ce tour-ci, une fois ; ni emplacement ni Contresort de plus.
    const cleCibleeOuverte = `ciblee-ouverte:${action.spellKey}`;
    const cleCibleePrise = `ciblee-prise:${action.spellKey}`;
    if (action.seekingReroll) {
      const acteurCible = { entityId: ctx.entityId };
      const ouverte = input.kind === "spell_attack" && !(await activationLimitAllows(supabase, { campaignId: params.campaignId, actor: acteurCible, key: cleCibleeOuverte, per: "turn", callerIsGm: !joueur }));
      const libre = ouverte && (await activationLimitAllows(supabase, { campaignId: params.campaignId, actor: acteurCible, key: cleCibleePrise, per: "turn", callerIsGm: !joueur }));
      if (!libre) return { ok: false, reason: "metamagic_refused" };
    }
    // V4-109 (esquisse A) : un monstre qui peut contrer ce sort ? Il attend la réponse du MJ, rien n'est encore dépensé.
    if (!params.contresortTranche && !params.freeCast && !action.seekingReroll && (action.slotLevel >= 1 || action.itemSpell !== undefined)) {
      const attente = await suspendrePourContresort(supabase, {
        campaignId: params.campaignId,
        combatId: combat.id,
        casterEntityId: ctx.entityId,
        casterLabel: actorName,
        spellLabel: (await getRuleEntryForWorld(supabase, campaign.worldId, action.spellKey, params.locale))?.name ?? action.spellKey,
        rulesetId: ctx.rulesetId,
        spellKey: action.spellKey,
        niveau: action.slotLevel,
        lignes: participantsSignes,
        callerIsGm: !joueur,
        input: params.input,
        locale: params.locale,
      });
      if (attente) {
        return { ok: true, verdict: null, amount: null, facts: attente, changes: [], hints: [], ignored: [], targetOutOfFight: false, chained: null, rollEventId: null, rollWindowId: null, saveRequestId: null, dice: null };
      }
    }
    // V4-59 (ADR 0157) : lancé depuis un objet du sac — il paie (charges, ou consommé), et ses nombres fixes remplacent ceux du personnage.
    // Payé ici, après l'attente d'un Contresort : la reprise par le MJ repasse par ce chemin, une seule fois.
    let objet: LancerDObjetPrepare | null = null;
    if (action.itemSpell) {
      const pret = await preparerLancerDObjet(supabase, { ctx, id: action.itemSpell, niveauVoulu: action.slotLevel });
      if (!pret.ok) return { ok: false, reason: refusDObjet(pret.reason) };
      if (pret.prepare.sort.spellKey !== action.spellKey) return { ok: false, reason: "invalid_action" };
      objet = pret.prepare;
      const paye = await payerLancerDObjet(supabase, { ctx, prepare: objet, actorUserId: params.callerId, locale: params.locale });
      for (const f of paye.faits) fait(f);
      if (!paye.part) {
        return { ok: true, verdict: null, amount: null, facts, changes: [], hints: [], ignored: [], targetOutOfFight: false, chained: null, rollEventId: null, rollWindowId: null, saveRequestId: null, dice: null };
      }
    }
    // V4-211 (brique A14) : ce que ses règles proposent à ce sort, joué avant lui ; `castSpell` relit la fiche.
    if (action.options?.length && !action.seekingReroll) await jouerLesOptions(ctx, action.options, [input.kind], { key: action.spellKey, level: action.slotLevel, school: mechanics?.school });
    // V5-42 : la magie du monde se paie en points. Un mur ou un sort sans sauvegarde se voit avant : un refus ne prend rien.
    const enPoints = ctx.competences?.magie !== undefined && !params.freeCast && !objet && !action.seekingReroll && !ctx.sheet.grantedSpells.some((g) => g.key === action.spellKey);
    const caAvantDePayer = enPoints && input.kind === "spell_attack" ? await caAvecAbri(undefined, true) : null;
    if (enPoints && input.kind === "spell_save" && !panVise && !mechanics?.save) return { ok: false, reason: "no_save_data" };
    if (caAvantDePayer === "total" || (enPoints && input.kind === "spell_save" && !panVise && (input.extraTargetIds ?? []).length === 0 && (await murQuiArreteLeSort()) !== null)) return { ok: false, reason: "total_cover" };
    const lanceur = ctx;
    const paiement = enPoints
      ? await payerALaTable(supabase, {
          ctx: lanceur,
          campaignId: params.campaignId,
          callerId: params.callerId,
          cle: action.spellKey,
          locale: params.locale,
          combat: {
            combatId: combat.id,
            participant: (participantsSignes ?? (await listCombatParticipants(supabase, combat.id))).find((l) => l.entity_id === lanceur.entityId) ?? null,
          },
          moteur: {
            ...moteurDesAfflictionsSurPlace(),
            appliquer: (sb, q) => applyResolvedEffects(sb, { ...q, ...(joueur && participantsSignes ? { signedWrites: { ownEntityIds: new Set([lanceur.entityId]) }, participants: participantsSignes } : {}) }),
          },
        })
      : null;
    if (paiement && "refus" in paiement) return { ok: false, reason: paiement.refus === "no_campaign" ? "invalid_action" : paiement.refus };
    const paye = paiement;
    for (const f of paye?.faits ?? []) fait(f);
    if (paye?.part === false) {
      return { ok: true, verdict: null, amount: null, facts, changes: [], hints: [], ignored: [], targetOutOfFight: false, chained: null, rollEventId: null, rollWindowId: null, saveRequestId: null, dice: null };
    }
    // V4-129 : Surcharge et lancer gratuit choisis au lancer ; `castSpell` vérifie qu'ils s'appliquent.
    const castBase = {
      // V4-159 : les dés de la formule principale saisis à la table.
      rngDegats,
      entityId: ctx.entityId,
      campaignId: params.campaignId,
      spellKey: action.spellKey,
      slotLevel: objet ? objet.niveau : (paye?.niveau ?? action.slotLevel),
      actorUserId: params.callerId,
      locale: params.locale,
      ...(params.freeCast || objet || paye ? { free: true } : {}),
      ...(action.freeCast ? { freeCastMode: action.freeCast } : {}),
      ...(action.overchannel ? { overchannel: true } : {}),
      // V4-171 (esquisse 2A) : l'Intervention divine cochée au lancer ; `castSpell` vérifie le sort et l'usage.
      ...(action.divineIntervention ? { interventionDivine: true } : {}),
      // V4-134 : la Métamagie choisie au lancer ; `castSpell` la refuse (rien dépensé) si elle ne s'applique pas.
      ...(action.metamagic && action.metamagic.length > 0 ? { metamagie: { ids: action.metamagic, ...(action.transmuteTo ? { transmuteEn: action.transmuteTo } : {}) } } : {}),
      ...(action.seekingReroll ? { free: true, metamagie: { ids: ["seeking" as const] } } : {}),
      ...(action.convertTo ? { convertirEn: action.convertTo } : {}),
      // V4-110 (Maître des ombres) : la lumière à sa place, toutes les sources lues.
      lireLumiere: (fiche: CharacterActionContext) => lumiereDuLanceurEnPlace(supabase, { campaignId: params.campaignId, ctx: fiche, locale: params.locale }),
    };
    // V3.1-207 : une sauvegarde qui échoue d'office (Mante de majesté : charmée par la lanceuse, contre son injonction).
    // V3.1-191 : ou qui se fait avec le désavantage (Embuscade magique : la lanceuse est Invisible).
    // V4-144 : pour chaque cible cochée ; les effets ne sont lus que si une aptitude du lanceur en impose.
    const issuesImposeesParLeLanceur = async (cibles: readonly CombatParticipantRow[]): Promise<Map<string, "fail" | "disadvantage">> => {
      const issues = new Map<string, "fail" | "disadvantage">();
      const echecsImposes = ctx.sheet.features.flatMap((f) => f.forcedSaveFailures ?? []);
      // V4-197 (Embuscade magique) : même sans cible au lancer (une zone vide), ses états au lancer se gardent pour le tour.
      if (echecsImposes.length === 0 || (cibles.length === 0 && !echecsImposes.some((r) => r.for_the_turn))) return issues;
      const etats = (row: CombatParticipantRow | undefined) => (Array.isArray(row?.conditions) ? row.conditions.filter((c): c is string => typeof c === "string") : []);
      const lanceuse = (participantsSignes ?? (await listCombatParticipants(supabase, combat.id))).find((p) => p.entity_id === ctx.entityId);
      // V3.1-200 (ADR 0099) : une joueuse ne lit pas les effets d'un monstre ; le moteur les lit pour elle (lecture signée, ADR 0073).
      const effets = joueur
        ? await readCombatEffectsForEngine(supabase, { campaignId: params.campaignId, combatId: combat.id })
        : await listFeatureEffectsForBearers(supabase, {
            campaignId: params.campaignId,
            entityIds: [...cibles.flatMap((c) => (c.entity_id ? [c.entity_id] : [])), ctx.entityId],
            participantIds: [...cibles.map((c) => c.id), ...(lanceuse ? [lanceuse.id] : [])],
          });
      const surLanceuse = effets.filter((e) => e.entity_id === ctx.entityId || (lanceuse !== undefined && e.combat_participant_id === lanceuse.id));
      // V4-197 : Cachée compte comme Invisible ; lus avant que le sort ne fasse tomber l'Invisibilité (« pendant ce tour »).
      // V4-197 (Embuscade magique) : et ceux qu'elle portait en lançant ce sort plus tôt dans son tour.
      const casterConditions = await etatsDeLaLanceuseCeTour(supabase, {
        campaignId: params.campaignId,
        entityId: ctx.entityId,
        callerIsGm: !joueur,
        regles: echecsImposes,
        spellKey: action.spellKey,
        casterConditions: etatsDeLaLanceuse(conditionsWithSource(etats(lanceuse), surLanceuse).map((c) => c.key)),
        tour: "table",
      });
      // V4-197 (Adversité diminuée) : ses effets qui durent, et les cibles dans son aura.
      const casterEffects = ctx.activeEffects.map((e) => e.effectId);
      const dansLAura = await aurasDeLaLanceusePourSauvegardes(supabase, { campaignId: params.campaignId, regles: echecsImposes, ctx, lanceuse, cibles });
      // V4-197 (Auréole) : les types de dégâts du sort, lus seulement pour une règle qui en dépend.
      const spellDamageTypes = echecsImposes.some((r) => r.spell_damage_types) ? typesDeDegatsDuSort((await resolveEntryBlocksInRuleset(supabase, ctx.rulesetId, action.spellKey))?.blocksByType.get("effects")) : [];
      for (const c of cibles) {
        const surCible = effets.filter((e) => (e.entity_id !== null && e.entity_id === c.entity_id) || e.combat_participant_id === c.id);
        const issue = saveRuleOutcome(echecsImposes, {
          spellKey: action.spellKey,
          casterId: ctx.entityId,
          targetConditions: conditionsWithSource(etats(c), surCible),
          // V4-197 (Fragilisation occulte) : les effets qu'elle porte, avec leur source.
          targetEffects: effetsAvecSource(surCible),
          casterConditions,
          casterEffects,
          withinAurasOf: dansLAura.get(c.id) ?? [],
          spellDamageTypes,
        });
        if (issue) issues.set(c.id, issue);
      }
      return issues;
    };
    const metamagieJouee = (cast: CastSpellOutcome) => {
      const mm = cast.metamagie;
      if (!mm || mm.ids.length === 0) return;
      const noms = mm.ids.map((id) => metamagie(id).nom).join(", ");
      fait(`Métamagie : ${noms} (${mm.points} point${mm.points > 1 ? "s" : ""} de sorcellerie${mm.gratuite ? `, ${metamagie(mm.gratuite).nom} offert par l'Apothéose arcanique` : ""}).`);
    };
    const appuye = sortAppuye(ctx.sheet.halfDamageOnSpellMiss, mechanics?.level);
    // V4-129 — Surcharge : le contrecoup nécrotique frappe le lanceur juste après (Résistance et Immunité ignorées).
    const surcharge = async (cast: CastSpellOutcome) => {
      // V4-133 : le d4 de la Mémoire magique, dit avec le lancer.
      if (cast.spellRecall) fait(cast.spellRecall.fait);
      if (cast.interventionDivine) fait(cast.interventionDivine.souhait ? `Intervention divine suprême : ${actorName} obtient Souhait de sa divinité ; plus d'Intervention avant 2d4 repos longs.` : `Intervention divine : ${actorName} lance ce sort sans emplacement ni composante matérielle.`);
      if (!cast.overchannel) return;
      const contrecoup = cast.overchannel.backlash;
      fait(contrecoup ? `Surcharge magique : dégâts au maximum ; contrecoup de ${contrecoup.total} dégâts nécrotiques pour ${actorName}.` : "Surcharge magique : dégâts au maximum, sans contrecoup (la première depuis le repos long).");
      if (!contrecoup) return;
      const lignes = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
      const lanceur = lignes.find((p) => p.entity_id === ctx.entityId);
      if (lanceur) effects.push({ action: "deal_damage", who: `participant:${lanceur.id}`, amount: contrecoup.total });
    };

    if (input.kind === "spell_attack") {
      // V4-161 : un mur sur la ligne, le sort ne part pas (aucun emplacement dépensé).
      const caDuSort = paye ? caAvantDePayer : await caAvecAbri(undefined, true);
      if (caDuSort === "total") return { ok: false, reason: "total_cover" };
      // V4-173 : Chasseur précis, l'Avantage contre la proie marquée vaut aussi pour une attaque de sort.
      const faitsAttaqueDeSort = await faitsDesMarques();
      const rolled = await rollSpellAttack(supabase, { entityId: ctx.entityId, campaignId: params.campaignId, spellKey: action.spellKey, advantage: input.advantage, locale: params.locale, rng: rngAttaque, ...(faitsAttaqueDeSort ? { faits: faitsAttaqueDeSort } : {}), ...(objet ? { depuisObjet: { ...(objet.attackBonus !== undefined ? { attackBonus: objet.attackBonus } : {}) } } : {}) });
      if ("error" in rolled) return { ok: false, reason: rolled.error };
      // V3.1-144 : le fait nomme le sort comme la branche « sauvegarde » le fait déjà — son nom traduit, jamais sa clé.
      const spellNameAtt = (await getRuleEntryForWorld(supabase, campaign.worldId, action.spellKey, params.locale))?.name ?? action.spellKey;
      shown.push(rolled.attack);
      verdict = attackVerdict(rolled.attack, caDuSort);
      if (verdict === "hit") {
        const lanceur = (participantsSignes ?? (await listCombatParticipants(supabase, combat.id))).find((l) => l.entity_id === ctx.entityId);
        if (await surUnDouble(lanceur, sensDuPersonnage())) verdict = "miss";
      }
      // V4-134 : un raté ouvre la relance de Sort ciblé (si l'ensorceleur l'a choisi) ; la relance la referme.
      if (action.seekingReroll) await daterPourLeTour(supabase, { campaignId: params.campaignId, actor: { entityId: ctx.entityId }, cles: [cleCibleePrise], callerIsGm: !joueur });
      else if (verdict === "miss" && metamagiesConnues(ctx.characterData.choices).includes("seeking")) {
        await daterPourLeTour(supabase, { campaignId: params.campaignId, actor: { entityId: ctx.entityId }, cles: [cleCibleeOuverte], callerIsGm: !joueur });
      }
      // V4-129 (Sort mineur appuyé) : un sort mineur raté inflige la moitié de ses dégâts ; ils se lancent donc aussi.
      // V4-107 (B5) : la Marque du chasseur compte aussi sur une attaque de sort qui touche.
      const faitsDuSort = verdict === "hit" ? await faitsDesMarques() : undefined;
      // V4-144 : une touche joue toute la branche du sort par l'exécuteur (état imposé, sauvegarde à la touche) ;
      // la cible ne lit sa sauvegarde que pour les caractéristiques que la touche demande.
      let surLaTouche: { etat: TriggerActorState; faits: string[] } | null = null;
      if (verdict === "hit") {
        const numbers: Record<string, number> = {};
        const issues: Record<string, "fail" | "advantage" | "disadvantage"> = {};
        const faitsDeLaTouche: string[] = [];
        let legendaire: number | undefined;
        const resolu = await resolveEntryBlocksInRuleset(supabase, ctx.rulesetId, action.spellKey);
        const effets = zEffectsBlockData.safeParse(resolu?.blocksByType.get("effects"));
        for (const ab of effets.success ? sauvegardesALaTouche(effets.data) : []) {
          const lu = await lireSauvegarde(supabase, { cible: target, estPj: targetIsPc, ability: ab, imposes: [], campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale });
          numbers[`save.${ab}`] = lu.bonus;
          if (lu.selonEtats) issues[ab] = lu.selonEtats;
          if (lu.legendaire !== undefined) legendaire = lu.legendaire;
          faitsDeLaTouche.push(...lu.faits);
        }
        // V4-115 (F3) : un monstre qui rate la sauvegarde de la touche emploie sa Résistance légendaire (d'office).
        surLaTouche = {
          etat: { conditions: [], features: [], numbers, ...(Object.keys(issues).length > 0 ? { saveOutcomes: issues } : {}), ...(legendaire !== undefined ? { legendaryResistance: legendaire } : {}) },
          faits: faitsDeLaTouche,
        };
      }
      const cast = await castSpell(supabase, {
        ...castBase,
        critical: rolled.attack.isCritical,
        rollDamage: verdict === "hit" || (appuye && verdict === "miss"),
        ...(faitsDuSort ? { faits: faitsDuSort } : {}),
        ...(surLaTouche ? { jeu: { casterId: ctx.entityId, ...(objet?.dc !== undefined ? { saveDc: objet.dc } : {}), cibles: [{ id: targetKey, etat: surLaTouche.etat }] } } : {}),
      });
      if ("error" in cast) return { ok: false, reason: cast.error };
      await surcharge(cast);
      metamagieJouee(cast);
      fait(
        `${actorName} lance ${spellNameAtt} sur ${target.label} : ${totalLu(rolled.attack)}` +
          (target.ac === null ? " — CA inconnue, la table tranche" : ` contre CA ${caDuSort ?? target.ac} — ${verdict === "hit" ? "touché" : "raté"}`) +
          ".",
        attackFactForPlayer({ actor: actorName, target: target.label, label: spellNameAtt, total: rolled.attack.total, verdict: target.ac === null ? null : verdict, critical: rolled.attack.isCritical, criticalFail: rolled.attack.isCriticalFail })
      );
      if (verdict === "hit" && cast.damage) {
        amount = cast.damage.total;
        // V4-133 : la Frappe écrasante vaut pour toute attaque, de sort aussi.
        const irresistible = irresistiblePourLaFiche(ctx, vingtNaturel(rolled.attack));
        if (irresistible && irresistible.bonus > 0) {
          amount += irresistible.bonus;
          fait(`Frappe écrasante : +${irresistible.bonus} dégâts.`);
        }
        fait(`Dégâts sur ${target.label} : ${amount}${rolled.attack.isCritical ? " (critique)" : ""}.`);
        effects.push({ action: "deal_damage", who: targetKey, amount, critical: rolled.attack.isCritical });
        // V4-144 : le reste de la branche (les dégâts viennent ci-dessus, avec leurs bonus de fiche) : sauvegardes, états, effet qui dure.
        if (surLaTouche && cast.jeu) {
          for (const f of surLaTouche.faits) fait(f);
          for (const e of cast.jeu.effects) {
            if (e.action === "saving_throw" && e.who === targetKey) fait(`${target.label} : sauvegarde ${e.automatic ? "ratée d'office (ses états)" : e.passed ? "réussie" : "ratée"}.`);
          }
          for (const f of await decompterResistancesLegendaires(supabase, {
            resolus: cast.jeu.effects,
            ecrire: joueur ? ecrireUsagesSignes(supabase, params.campaignId) : ecrireUsages(supabase, params.callerId),
            peutEcrire: true,
            note: spellNameAtt,
            lignes: [target],
          }))
            fait(f);
          const etats = new Set([...cast.jeu.effects.flatMap((e) => (e.action === "apply_condition" && e.who === targetKey ? [e.key] : [])), ...cast.jeu.applied.filter((a) => a.bearer === targetKey).flatMap((a) => a.conditions)]);
          for (const key of etats) effects.push({ action: "apply_condition", who: targetKey, key });
          if (etats.size > 0) fait(`${target.label} : ${[...etats].map(etatFr).join(", ")} (${spellNameAtt}).`);
          for (const a of cast.jeu.applied.filter((x) => x.bearer === targetKey)) tenues.push({ participantId: target.id, tenue: tenueDe(a, action.spellKey) });
        }
        degatsAPart((cast.extraDamage ?? []).map((x) => ({ damageType: x.damageType, total: x.roll.total })), rolled.attack.isCritical);
        // V4-136 (Décharge répulsive) : la cible recule ; V4-147 : la table l'annonce, rien ne bouge d'office.
        if (sortsDesignes(ctx.characterData.choices, DECHARGE_REPULSIVE).includes(action.spellKey)) {
          const taille = await tailleDeLaCible(supabase, { target, isPc: targetIsPc, campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale });
          const metres = repousseParDecharge(ctx.characterData.choices, action.spellKey, taille ?? undefined);
          fait(metres > 0 ? `Décharge répulsive : ${target.label} recule de ${metres} m en ligne droite.` : `Décharge répulsive : ${target.label} est de trop grande taille pour reculer.`);
          // V4-147 : la fenêtre de la table l'annonce ; avec un plan, « Placer les jetons » pose la place calculée.
          if (metres > 0) await annoncerPoussee({ cause: "Décharge répulsive", metres, direction: "away", sourceLabel: actorName });
        }
        // V4-147 : un sort d'attaque qui repousse à la touche (fiche `push` dans `on_hit`).
        else if (mechanics?.push) {
          await annoncerPoussee({ cause: spellNameAtt, metres: mechanics.push.metres, direction: mechanics.push.direction, sourceLabel: actorName });
        }
      }
      const moitie = verdict === "miss" && !toucheSurUnDouble && cast.damage ? degatsSortMineurAppuye({ actif: appuye, niveauDuSort: 0, degats: cast.damage.total }) : null;
      if (moitie !== null) {
        amount = moitie;
        fait(`Sort mineur appuyé : ${target.label} subit quand même ${moitie} dégâts (la moitié), sans autre effet.`);
        effects.push({ action: "deal_damage", who: targetKey, amount: moitie });
      }
      if (target.ac !== null) events = eventsForAttack({ attacker: ctx.entityId, target: targetKey, result: rolled.attack, ac: target.ac, damage: amount ?? undefined });
    } else if (input.kind === "spell_save" && panVise) {
      // V4-179 : un sort qui ouvre un pan d'un coup ou fait tomber le mur (Désintégration) : ni sauvegarde ni dégâts, le mur cède.
      const cast = await castSpell(supabase, { ...castBase, critical: false });
      if ("error" in cast) return { ok: false, reason: cast.error };
      await surcharge(cast);
      metamagieJouee(cast);
      amount = 0;
      const lignes = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
      fait(
        effetDuSortSurLeMur(panVise, action.spellKey) === "tombe"
          ? await faireTomberLeMur(supabase, { campaignId: params.campaignId, combatId: combat.id, pan: panVise, lignes, pcEntityIds, callerIsGm: !joueur })
          : await frapperLePanVise(supabase, { campaignId: params.campaignId, pan: panVise, coup: { ouvrir: true }, callerIsGm: !joueur, tomber: { combatId: combat.id, lignes, pcEntityIds } }),
      );
    } else if (input.kind === "spell_save" && (input.extraTargetIds ?? []).some((id) => id !== target.id)) {
      // V4-144 (esquisse A) : plusieurs cibles cochées — les dégâts une fois, chaque sauvegarde lancée par le serveur (exécuteur unique).
      const dc = objet?.dc ?? paye?.saveDc ?? ctx.sheet.spellcasting?.saveDc;
      if (!mechanics?.save || dc === undefined) return { ok: false, reason: "no_save_data" };
      const lignes = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
      const autres = [...new Set(input.extraTargetIds)].filter((id) => id !== target.id).flatMap((id) => lignes.filter((l) => l.id === id && l.combat_id === combat.id && !estObjetDeSort(l)));
      ciblesDeZone = [target, ...autres];
      const ability = abiliteDeSauvegarde(mechanics.save.ability);
      const spellName = (await getRuleEntryForWorld(supabase, campaign.worldId, action.spellKey, params.locale))?.name ?? action.spellKey;
      const joue = await jouerSortDeZoneALaTable(supabase, {
        castBase,
        peutEcrireLesMonstres: !joueur,
        campaignId: params.campaignId,
        worldId: campaign.worldId,
        locale: params.locale,
        casterEntityId: ctx.entityId,
        dc,
        ability,
        imposes: mechanics.target?.immune_conditions_block ?? [],
        cibles: ciblesDeZone,
        issuesImposees: await issuesImposeesParLeLanceur(ciblesDeZone),
        pcEntityIds,
        appuye,
        niveauDuSort: mechanics.level ?? action.slotLevel,
        ...(mechanics.save.effectOnSuccess ? { effectOnSuccess: mechanics.save.effectOnSuccess } : {}),
        // V4-197 (Esquive cavalière) : l'Esquive totale que les auras des PJ donnent aux créatures prises dans la zone.
        ...(/half|moiti/i.test(mechanics.save.effectOnSuccess ?? "")
          ? {
              esquives: await esquivesDesAurasPour(supabase, { campaignId: params.campaignId, lignes, pcEntityIds, cibles: ciblesDeZone.filter((c) => c.entity_id === null || !pcEntityIds.has(c.entity_id)), locale: params.locale, memeEffet: new Set(ciblesDeZone.map((c) => c.id)) }),
              // V4-247 (Cercle de pouvoir) : les créatures prises dans une émanation qui annule les dégâts d'une réussite.
              sansDegats: await reussiteSansDegatsParLesZones(supabase, { campaignId: params.campaignId, lignes, pcEntityIds, cibles: ciblesDeZone.filter((c) => c.entity_id === null || !pcEntityIds.has(c.entity_id)), callerIsGm: true, faits: faitsDeSauvegarde({ sort: true }) }),
            }
          : {}),
        spellName,
        ...(action.protectedIds && action.protectedIds.length > 0
          ? { proteges: { ids: action.protectedIds, faconneur: { actif: ctx.sheet.features.some((f) => f.key === SCULPT_SPELLS), ecole: mechanics.school }, modCharisme: ctx.sheet.abilities.cha.mod } }
          : {}),
        // V4-147 : le recul d'un échec (Vague tonnante), annoncé, jamais écrit d'office.
        ...(mechanics.push
          ? {
              recul: {
                combatId: combat.id,
                lignes,
                push: {
                  metres: mechanics.push.metres,
                  direction: mechanics.push.direction,
                  cause: spellName,
                  source_label: actorName,
                  ...((id) => (id ? { source_id: id } : {}))(lignes.find((l) => l.entity_id === ctx.entityId)?.id),
                },
              },
            }
          : {}),
      });
      if (!joue.ok) return { ok: false, reason: joue.error };
      await surcharge(joue.cast);
      metamagieJouee(joue.cast);
      fait(
        `${actorName} lance ${spellName} sur ${ciblesDeZone.map((c) => c.label).join(", ")} : sauvegarde ${ABILITY_LABELS[ability]} DD ${dc}` + (joue.cast.damage ? ` (dégâts lancés : ${joue.cast.damage.total})` : "") + "."
      );
      for (const f of joue.faits) fait(f);
      effects.push(...joue.effects);
      demandesDeZone = joue.demandes;
      reserveDeZone = joue.reserve ?? null;
      tenues.push(...joue.tenues);
      annonces.push(...joue.annonces);
      amount = joue.cast.damage?.total ?? null;
    } else if (input.kind === "spell_save" && !panVise && (await murQuiArreteLeSort()) !== null) {
      // V4-181 : un mur que les sorts ne traversent pas (Mur prismatique) entre le lanceur et sa cible : le sort ne part pas.
      return { ok: false, reason: "total_cover" };
    } else if (input.kind === "spell_save") {
      // V3.1-111 (ADR 0044) : la cible RÉSISTE — on lance le sort et ses
      // dégâts, on fige les deux issues, et on DEMANDE la sauvegarde au
      // joueur de la cible (ou au MJ). Rien n'est appliqué ici.
      const dc = objet?.dc ?? paye?.saveDc ?? ctx.sheet.spellcasting?.saveDc;
      if (!mechanics?.save || dc === undefined) return { ok: false, reason: "no_save_data" };
      // V4-144 : l'exécuteur joue un échec pour la cible, sans dé, seulement pour figer l'effet qui dure qu'elle porterait.
      const ab = abiliteDeSauvegarde(mechanics.save.ability);
      const cast = await castSpell(supabase, { ...castBase, critical: false, jeu: { casterId: ctx.entityId, saveDc: dc, cibles: [{ id: targetKey, etat: { conditions: [], features: [], numbers: {}, saveOutcomes: { [ab]: "fail" } } }] } });
      if ("error" in cast) return { ok: false, reason: cast.error };
      await surcharge(cast);
      metamagieJouee(cast);
      const tenueSiRate = (() => {
        const a = cast.jeu?.applied.find((x) => x.bearer === targetKey);
        return a ? tenueDe(a, action.spellKey) : undefined;
      })();
      const rolledDamage = cast.damage?.total ?? 0;
      const ability = mechanics.save.ability.toLowerCase();
      const imposed = mechanics.target?.immune_conditions_block ?? [];
      // V3.1-112 : le libellé se lit sur le bandeau de la cible (« Résiste à
      // Moquerie cruelle · JS Sagesse DD 13 ») : le nom traduit du sort, pas sa clé.
      const spellName = (await getRuleEntryForWorld(supabase, campaign.worldId, action.spellKey, params.locale))?.name ?? action.spellKey;
      const abilityLabel = ABILITY_LABELS[ability as Ability] ?? ability.toUpperCase();
      pendingSave = {
        ability,
        dc,
        label: `${spellName} · JS ${abilityLabel} DD ${dc}`,
        effect: zSaveRequestEffect.parse({
          on_fail: { damage: rolledDamage, conditions: imposed },
          // V4-129 (Sort mineur appuyé) : la moitié des dégâts d'un sort mineur, même sur une réussite.
          on_success: { damage: damageAfterSave(rolledDamage, true, mechanics.save.effectOnSuccess) || (degatsSortMineurAppuye({ actif: appuye, niveauDuSort: 0, degats: rolledDamage }) ?? 0), conditions: [] },
          // V4-106 (E6) : un sort, et les états qu'il impose ; la réponse les lit avec la fiche de la cible.
          source: { spell: true, ...(imposed.length > 0 ? { conditions: imposed } : {}) },
          // V4-147 : le recul d'un échec (Vague tonnante), annoncé à la réponse, jamais écrit d'office.
          ...(mechanics.push
            ? {
                push: {
                  metres: mechanics.push.metres,
                  direction: mechanics.push.direction,
                  cause: spellName,
                  source_label: actorName,
                  ...(await (async () => {
                    const id = (await lignesDuCombat()).find((l) => l.entity_id === ctx.entityId)?.id;
                    return id ? { source_id: id } : {};
                  })()),
                },
              }
            : {}),
          ...(tenueSiRate ? { hold: tenueSiRate } : {}),
        }),
      };
      amount = cast.damage ? rolledDamage : null;
      // V4-129 (Façonneur de sorts) : une cible épargnée d'une évocation réussit d'office, sans aucun dégât ; rien à demander.
      const epargnee = action.spared === true && protegesFaconneur({ actif: ctx.sheet.features.some((f) => f.key === SCULPT_SPELLS), ecole: mechanics.school, niveauDuSort: action.slotLevel, choisies: [target.id] }).length > 0;
      // V4-134 — Sort prudent : la cible protégée réussit d'office, sans dégâts (une cible à la fois à la table).
      const prudent = cast.metamagie?.ids.includes("careful") === true;
      if (epargnee || prudent) {
        fait(`${actorName} lance ${spellName} : ${target.label} est épargné·e par ${prudent && !epargnee ? "le Sort prudent" : "le Façonneur de sorts"} (sauvegarde réussie d'office, aucun dégât).`);
        pendingSave = null;
        amount = 0;
      }
      // V4-195 (Discours captivant) : une créature que le camp du personnage combat réussit d'office ; rien à lui demander.
      if (pendingSave && mechanics.save.successIfFighting === true && !targetIsPc && !target.is_ally) {
        const reussite = pendingSave.effect.on_success;
        effects.push(...effectsForSaveOutcome(pendingSave.effect, true, targetKey));
        fait(`${actorName} lance ${spellName} sur ${target.label} : cible combattue, sauvegarde réussie d'office.` + (reussite.damage > 0 ? ` Dégâts : ${reussite.damage}.` : ""));
        pendingSave = null;
        amount = reussite.damage;
      }
      // V4-247 (Amis) : la cible qui porte encore le souvenir du sort, posé par ce personnage, réussit d'office.
      // Coût (QUOTAS) : une lecture des effets de la cible, seulement pour un sort qui le demande.
      const souvenu = mechanics.save.successIfBears;
      if (pendingSave && souvenu) {
        const siens = (await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: target.entity_id ? [target.entity_id] : [], participantIds: [target.id] })).flatMap((r) => {
          const e = effectFromRow(r, target.id);
          return e ? [{ bearer: target.id, effectId: e.effectId, source: e.source }] : [];
        });
        if (ciblesQuiSeSouviennent(siens, { effectId: souvenu, lanceur: ctx.entityId, cibles: [target.id] }).has(target.id)) {
          effects.push(...effectsForSaveOutcome(pendingSave.effect, true, targetKey));
          fait(`${actorName} lance ${spellName} sur ${target.label} : la cible se souvient du sort, sauvegarde réussie d'office.`);
          amount = pendingSave.effect.on_success.damage;
          pendingSave = null;
        }
      }
      if (pendingSave) {
        // V3.1-207 : une sauvegarde qui échoue d'office (Mante de majesté : charmée par la lanceuse, contre son injonction).
        // V3.1-191 : ou qui se fait avec le désavantage (Embuscade magique : la lanceuse est Invisible).
        let issueImposee: "fail" | "disadvantage" | null = (await issuesImposeesParLeLanceur([target])).get(target.id) ?? null;
        // V4-105 (D9) : les états de la cible changent sa sauvegarde (Paralysé, Étourdi : Force et Dextérité ratées d'office ;
        // Entravé : désavantage en Dextérité). L'échec l'emporte ; un avantage et un désavantage s'annulent.
        const parSesEtats = ability in ABILITY_LABELS ? sauvegardeSelonEtats(profilDEtats({ conditions: (Array.isArray(target.conditions) ? target.conditions.filter((c): c is string => typeof c === "string") : []).map((key) => ({ key, sourceId: null })), definitions: await definitionsDEtatsDeLaCampagne(supabase, params.campaignId) }), ability as Ability) : null;
        if (parSesEtats === "fail") issueImposee = "fail";
        else if (issueImposee !== "fail" && parSesEtats === "disadvantage") issueImposee = "disadvantage";
        // V4-134 — Sort intensifié : la cible a le désavantage à sa sauvegarde.
        if (issueImposee !== "fail" && cast.metamagie?.ids.includes("heightened")) issueImposee = "disadvantage";
        // V4-180 (Domination) : en combat, la cible que le camp du personnage combat sauvegarde avec l'Avantage ;
        // un désavantage l'annule, un échec d'office reste. Aux vrais dés, l'étiquette le dit à la table.
        const combattue = mechanics?.save?.advantageIfFighting === true && !targetIsPc && !target.is_ally;
        if (combattue && issueImposee === "disadvantage") issueImposee = null;
        else if (combattue && issueImposee === null) {
          pendingSave = { ...pendingSave, label: `${pendingSave.label} · avantage`, effect: { ...pendingSave.effect, roll_mode: "advantage" } };
        }
        if (issueImposee === "disadvantage") {
          pendingSave = { ...pendingSave, label: `${pendingSave.label} · désavantage`, effect: { ...pendingSave.effect, roll_mode: "disadvantage" } };
        }
        if (issueImposee === "fail") {
          effects.push(...effectsForSaveOutcome(pendingSave.effect, false, targetKey));
          if (tenueSiRate) tenues.push({ participantId: target.id, tenue: tenueSiRate });
          fait(`${actorName} lance ${spellName} sur ${target.label} : la sauvegarde échoue d'office.` + (cast.damage ? ` Dégâts : ${rolledDamage}.` : ""));
          const recul = pendingSave.effect.push;
          if (recul) await annoncerPoussee({ cause: recul.cause, metres: recul.metres, direction: recul.direction, sourceLabel: actorName });
          pendingSave = null;
        } else {
          fait(
            `${actorName} lance ${spellName} sur ${target.label} : sauvegarde ${ability.toUpperCase()} DD ${dc} demandée` +
              (cast.damage ? ` (dégâts lancés : ${rolledDamage})` : "") +
              "."
          );
        }
      }
    } else if (input.kind === "spell_effect" && (mechanics?.genre === "raise" || mechanics?.genre === "end_effect" || mechanics?.genre === "detect")) {
      // V4-175 (esquisses A + A) : relever, dissiper, déceler à la table. L'exécuteur résout l'effet avec les nombres du
      // lanceur (PV rendus, niveau d'emplacement, bonus d'incantation) ; le service lit la cible et le noyau tranche
      // (`verdictDeRelevee` sur la date de la mort, `dissiper`, `reveler`). Le test d'incantation de Dissipation de la
      // magie prend les d20 de la table, un par sort plus haut, puis le serveur lance le reste (règle 8).
      const cast = await castSpell(supabase, { ...castBase, critical: false, rollDamage: false, jeu: { casterId: ctx.entityId, cibles: [{ id: targetKey, etat: { conditions: [], features: [], numbers: {} } }] } });
      if ("error" in cast) return { ok: false, reason: cast.error };
      metamagieJouee(cast);
      if (cast.spellRecall) fait(cast.spellRecall.fait);
      const spellName = (await getRuleEntryForWorld(supabase, campaign.worldId, action.spellKey, params.locale))?.name ?? action.spellKey;
      const detection = mechanics.genre === "detect";
      fait(detection ? `${actorName} lance ${spellName}.` : `${actorName} lance ${spellName} sur ${target.label}.`);
      for (const e of cast.jeu?.effects ?? []) {
        if (e.action === "raise_dead") {
          const r = await releverUnMort(supabase, { campaignId: params.campaignId, spellKey: action.spellKey, spellLabel: spellName, casterId: ctx.entityId, targetId: targetKey, targetLabel: target.label, resolu: e, actor: joueur ? "player" : "gm", actorUserId: params.callerId, joueuse: joueur });
          for (const f of r.facts) fait(f);
        } else if (e.action === "end_effect") {
          const faits = await finDEffetsSolo(supabase, {
            campaignId: params.campaignId,
            rulesetId: ctx.rulesetId,
            callerId: params.callerId,
            casterEntityId: ctx.entityId,
            spellLabel: spellName,
            targetId: targetKey,
            targetLabel: target.label,
            text: "",
            resolu: e,
            rng: rngAttaque,
            joueuse: joueur,
            // V4-197 (Briseur de sorts) : rien ne finit, l'emplacement payé est gardé (un objet qui lance le sort n'en paie pas).
            ...(cast.spellRecall?.gratuit || params.freeCast || paye ? {} : emplacementGardePour(ctx, action.spellKey, objet ? 0 : action.slotLevel)),
          });
          for (const f of faits) fait(f);
        } else if (e.action === "reveal" && estUneDetection(e.what)) {
          // Ce que le sort révèle ne va qu'à qui le lance : au MJ dans ses détails, à la joueuse dans sa fenêtre.
          const lu =
            e.what === "magic"
              ? `${spellName} : les auras magiques se lisent à la table, le MJ les dit.`
              : await revelationSolo(supabase, { campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale, casterEntityId: ctx.entityId, casterName: actorName, spellLabel: spellName, reveal: { what: e.what, range_m: e.range_m, ...(e.creature_types ? { creature_types: e.creature_types } : {}) }, joueuse: joueur, table: true });
          if (joueur) hintsBefore.push(lu);
          else fait(lu, `${actorName} se concentre sur ce que révèle ${spellName}.`);
        }
      }
    } else if (input.kind === "spell_effect" || (input.kind === "heal" && mechanics?.healFull)) {
      // V4-151 : les mots de pouvoir — ni attaque ni sauvegarde. L'exécuteur lit les PV de chaque ligne et suit sa branche
      // (mort, 12d12, Étourdi tenu avec sa sauvegarde répétée, Vitesse 0, tous les PV rendus) ; le Verbe de la création
      // admet une seconde cible cochée, à 3 m au plus de la première quand le plan les place toutes deux.
      if (input.kind === "spell_effect" && mechanics?.genre !== "threshold") return { ok: false, reason: "invalid_action" };
      const lignes = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
      const max = ciblesDuMot({ features: ctx.sheet.features.map((f) => f.key), spellKey: action.spellKey });
      const demandees = [...new Set(input.extraTargetIds ?? [])].filter((id) => id !== target.id);
      if (demandees.length > max - 1) return { ok: false, reason: "invalid_target" };
      const autres = demandees.flatMap((id) => lignes.filter((l) => l.id === id && l.combat_id === combat.id && !estObjetDeSort(l)));
      for (const b of autres) {
        const d = target.pos_x !== null && target.pos_y !== null && b.pos_x !== null && b.pos_y !== null ? Math.hypot(Number(target.pos_x) - Number(b.pos_x), Number(target.pos_y) - Number(b.pos_y)) : null;
        if (!secondeCibleAPortee(d)) return { ok: false, reason: "invalid_target" };
      }
      const visees = [target, ...autres];
      const pv = (l: CombatParticipantRow): Record<string, number> => (l.hp_current !== null && l.hp_max !== null ? { "hp.current": l.hp_current, "hp.max": l.hp_max, "hp.temp": l.temp_hp } : {});
      const cast = await castSpell(supabase, {
        ...castBase,
        critical: false,
        jeu: { casterId: ctx.entityId, cibles: visees.map((l) => ({ id: `participant:${l.id}`, etat: { conditions: [], features: [], numbers: pv(l) } })) },
      });
      if ("error" in cast) return { ok: false, reason: cast.error };
      metamagieJouee(cast);
      if (cast.spellRecall) fait(cast.spellRecall.fait);
      const spellName = (await getRuleEntryForWorld(supabase, campaign.worldId, action.spellKey, params.locale))?.name ?? action.spellKey;
      fait(`${actorName} prononce ${spellName} sur ${visees.map((l) => l.label).join(", ")}.`);
      const resolus = cast.jeu?.effects ?? [];
      const leves: ResolvedEffect[] = [];
      for (const l of visees) {
        const cle = `participant:${l.id}`;
        const seuil = resolus.find((e) => e.action === "hp_threshold" && e.who === cle);
        if (seuil?.action === "hp_threshold" && seuil.under === null) fait(`${l.label} : points de vie inconnus, le mot n'est pas tranché (à la table de l'appliquer).`);
        for (const e of resolus) {
          if (!("who" in e) || e.who !== cle) continue;
          if (e.action === "deal_damage") {
            fait(e.lethal ? `${l.label} meurt.` : `${l.label} subit ${e.amount} dégâts${e.damage_type ? ` (${e.damage_type})` : ""}.`);
            amount = (amount ?? 0) + (e.lethal ? 0 : e.amount);
            effects.push(e);
          } else if (e.action === "heal") {
            fait(`${l.label} regagne tous ses points de vie (${e.amount}).`);
            amount = (amount ?? 0) + e.amount;
            effects.push(e);
          } else if (e.action === "remove_condition") leves.push(e);
          // V4-195 (Stabilisation) : la ligne à 0 PV devient Stable ; ses jets contre la mort s'écrivent à l'application.
          else if (e.action === "stabilize") {
            fait(`${l.label} devient stable.`);
            effects.push(e);
          }
        }
        if (seuil?.action === "hp_threshold" && seuil.under === false && !resolus.some((e) => e !== seuil && "who" in e && e.who === cle) && !(cast.jeu?.applied ?? []).some((a) => a.bearer === cle)) fait(`${l.label} : sans effet (${seuil.hp} PV).`);
        // Étourdi (sauvegarde de Constitution à la fin de chacun de ses tours), Vitesse 0 : tenus par un effet qui dure.
        for (const a of (cast.jeu?.applied ?? []).filter((x) => x.bearer === cle)) {
          for (const key of a.conditions) effects.push({ action: "apply_condition", who: cle, key });
          fait(a.conditions.includes("stunned") ? `${l.label} est étourdi·e (sauvegarde de Constitution DD ${a.repeatSave?.dc ?? "?"} à la fin de chacun de ses tours).` : `${l.label} : Vitesse 0 jusqu'au début du prochain tour de ${actorName}.`);
          tenues.push({ participantId: l.id, tenue: tenueDe(a, action.spellKey) });
        }
      }
      // V4-151 : les états levés ; À terre ne l'est qu'en dépensant la Réaction de la cible, si elle l'a encore.
      const releves = await trancherLesRelevers(supabase, {
        campaignId: params.campaignId,
        combat,
        lignes,
        effets: leves,
        ligneDe: (who) => lignes.find((x) => `participant:${x.id}` === who),
        callerIsGm: !joueur,
      });
      effects.push(...releves.effets);
      for (const f of releves.faits) fait(f);
    } else {
      if (!mechanics?.hasFormula) return { ok: false, reason: "no_formula" };
      // V4-195 (Lueur d'espoir) : la cible qui porte `heal.received_max` reçoit le maximum du soin. Soi-même : sa fiche ;
      // une autre ligne : les effets du combat (lecture signée pour une joueuse), lus seulement pour ce soin.
      const auMaxPar =
        targetIsPc && target.entity_id === ctx.entityId
          ? ctx.sheet.healing.receivedMax === true
            ? "sa fiche"
            : null
          : ((
              await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: participantsSignes ?? (await listCombatParticipants(supabase, combat.id)), pcEntityIds, callerIsGm: !joueur })
            ).find((e) => e.bearer === porteurDeLaLigne(target, pcEntityIds) && e.modifiers.some((m) => m.target === "heal.received_max"))?.label ?? null);
      const soigneeAuMax = auMaxPar !== null;
      const cast = await castSpell(supabase, { ...castBase, critical: false, ...(soigneeAuMax ? { cibleSoigneeAuMax: true } : {}) });
      if ("error" in cast) return { ok: false, reason: cast.error };
      metamagieJouee(cast);
      if (!cast.damage) return { ok: false, reason: "no_formula" };
      if (auMaxPar) fait(`${target.label} reçoit le maximum du soin (${auMaxPar}).`);
      if (cast.spellRecall) fait(cast.spellRecall.fait);
      amount = cast.damage.total;
      fait(`${actorName} soigne ${target.label} (${action.spellKey}) : ${amount}.`);
      effects.push({ action: "heal", who: targetKey, amount });
      // V4-171 (Guérisseur béni) : soigner une autre créature par un emplacement soigne aussi le clerc.
      if (cast.guerisseurBeni && ctx && target.entity_id !== ctx.entityId && amount > 0) {
        const ligne = (participantsSignes ?? (await listCombatParticipants(supabase, combat.id))).find((l) => l.entity_id === ctx.entityId);
        effects.push({ action: "heal", who: ligne ? `participant:${ligne.id}` : ctx.entityId, amount: cast.guerisseurBeni });
        fait(`Guérisseur béni : ${actorName} regagne ${cast.guerisseurBeni} PV.`);
      }
    }
  }

  // V4-159 : le journal distingue un dé saisi à la table d'un dé lancé par l'app ; un dé saisi que le jet n'a pas demandé est dit.
  // La reprise d'une fenêtre de réaction ne relance rien : ses dés saisis ont été pris au premier passage.
  const saisisPris = params.preset ? desSaisis : [...rngAttaque.servis(), ...rngDegats.servis()];
  if (saisisPris.length > 0) fait(`Dé de la table : ${decrireDesSaisis(saisisPris)} ; le reste lancé par l'app.`);
  const saisisEnTrop = params.preset ? [] : [...rngAttaque.restants(), ...rngDegats.restants()];
  if (saisisEnTrop.length > 0) fait(`Dé saisi que ce jet n'a pas demandé, ignoré : ${decrireDesSaisis(saisisEnTrop)}.`);

  // V3.1-149 : le journal est lisible des joueurs. Un jet du MJ n'y écrit que
  // les phrases des joueurs ; ses chiffres (CA) vont à part, pour le MJ seul.
  // Un jet secret n'y laisse que sa trace.
  const targeted = { kind: input.kind, actor: input.actor, action, target_id: target.id, target_label: target.label, verdict, amount, critical: critique, ...(saisisPris.length > 0 ? { by_hand: true } : {}) };
  const rollPayload = journalPayloads({
    joueur,
    secret: input.secret,
    publique: { __v: 1, targeted, facts: factsPublics },
    mj: { __v: 1, targeted, facts },
    trace: { __v: 1, targeted: { kind: input.kind, actor: input.actor, target_id: target.id, target_label: target.label }, facts: ["Jet secret du MJ."] },
  });

  // Le fait, journalisé AVANT toute application : si la suite tombe, le jet reste acquis.
  const seq = await nextEventSeq(supabase, sessionId);
  const rollEvent = await insertSessionEvent(supabase, {
    sessionId,
    seq,
    kind: "roll",
    actor: "gm",
    actorUserId: params.callerId,
    payload: rollPayload.publique,
    ...(rollPayload.mj ? { gmDetails: rollPayload.mj } : {}),
  });

  // V4-171 (Incantation puissante améliorée) : un sort mineur de clerc dont les dégâts attendent la réponse d'un PJ
  // porte l'entité du clerc ; la réponse date son usage du tour si elle blesse.
  if (ctx && sortLance && ouvreLaVitalite(ctx, sortLance)) {
    if (pendingSave) pendingSave = { ...pendingSave, effect: { ...pendingSave.effect, potent_caster: ctx.entityId } };
    demandesDeZone = demandesDeZone.map((d) => ({ ...d, effect: { ...d.effect, potent_caster: ctx.entityId } }));
  }
  if (pendingSave && joueur) {
    // V3.1-200 (ADR 0099) : la demande d'une joueuse s'écrit par un changement signé. Le serveur a calculé
    // l'effet ; la base déduit la fiche de la cible et le compte qui répond, et vérifie la campagne.
    const requestId = randomUUID();
    await applySignedEngineChange(supabase, {
      campaignId: params.campaignId,
      changes: [
        {
          kind: "save_request",
          id: requestId,
          request: {
            combat_id: combat.id,
            target_id: target.id,
            label: pendingSave.label,
            ability: abiliteDeSauvegarde(pendingSave.ability),
            dc: pendingSave.dc,
            effect: pendingSave.effect as unknown as Record<string, unknown>,
            origin_roll_id: rollEvent.id,
          },
        },
      ],
    });
    return {
      ok: true,
      verdict: null,
      amount,
      facts: factsPublics,
      changes: [],
      hints: hintsBefore,
      ignored: [],
      targetOutOfFight: false,
      chained: null,
      rollEventId: rollEvent.id,
      rollWindowId: null,
      saveRequestId: requestId,
      dice: rollsForDisplay(shown),
    };
  }
  if (pendingSave) {
    const targetUserId = target.entity_id ? (campaignCharacters.find((c) => c.entity_id === target.entity_id)?.user_id ?? null) : null;
    // V4-153 (esquisse A) : le MJ lit toutes les fiches ; il note les réactions des autres PJ à cette sauvegarde
    // (Contre-charme), que la joueuse qui répond ne pourrait pas lire. Seulement si l'échec impose un état.
    const etatsEnJeu = etatsEnJeuDeLaDemande(pendingSave.effect);
    const allies =
      target.entity_id && targetUserId && etatsEnJeu.length > 0
        ? await reactionsDesAllies(supabase, {
            campaignId: params.campaignId,
            combat,
            participants: await listCombatParticipants(supabase, combat.id),
            pcs: campaignCharacters.map((c) => ({ entity_id: c.entity_id, user_id: c.user_id })),
            targetEntityId: target.entity_id,
            dc: pendingSave.dc,
            conditions: etatsEnJeu,
            locale: params.locale,
          })
        : [];
    if (allies.length > 0) pendingSave = { ...pendingSave, effect: { ...pendingSave.effect, allies } };
    // V4-197 (ADR 0180) : la sauvegarde demandée à la personne qui joue la cible est imposée par le lanceur, dès la demande ;
    // le sort aussi est lancé (ce chemin rend la main avant les gestes de fin).
    if (ctx) {
      const tombes = await expirerApresGeste(supabase, { campaignId: params.campaignId, callerId: params.callerId, callerIsGm: !joueur, entityId: ctx.entityId, effetsActifs: ctx.activeEffects ?? [], gestes: ["spell_cast", "forced_save"], combatId: combat.id, ...(participantsSignes ? { participants: participantsSignes } : {}) });
      for (const t of tombes) fait(`${t.label} : l'effet prend fin.`);
      // V4-247 (Duel forcé) : viser d'un sort un autre ennemi fait tomber ce que le lanceur a posé sur un autre.
      const liens = await expirerLesEffetsDeLaSource(supabase, { campaignId: params.campaignId, callerId: params.callerId, callerIsGm: !joueur, entityId: ctx.entityId, gestes: ["spell_cast"], cibles: [`participant:${target.id}`], combatId: combat.id, ...(participantsSignes ? { participants: participantsSignes } : {}) });
      for (const t of liens) fait(`${t.label} : l'effet prend fin.`);
    }
    const request = await insertSaveRequest(supabase, {
      campaignId: params.campaignId,
      combatId: combat.id,
      originRollId: rollEvent.id,
      targetKind: "participant",
      targetId: target.id,
      targetEntityId: target.entity_id,
      targetUserId,
      label: pendingSave.label,
      ability: pendingSave.ability,
      dc: pendingSave.dc,
      effect: pendingSave.effect as unknown as Json,
    });
    return {
      ok: true,
      verdict: null,
      amount,
      facts,
      changes: [],
      hints: hintsBefore,
      ignored: [],
      targetOutOfFight: false,
      chained: null,
      rollEventId: rollEvent.id,
      rollWindowId: null,
      saveRequestId: request.id,
      dice: rollsForDisplay(shown),
    };
  }

  if (ctx && actorTriggerKey) {
    effects.push(...(await fireActorTriggers(supabase, { ctx, actorEntityId: actorTriggerKey, campaignId: params.campaignId, events, scene: null })));
  }

  // V4-179 : les dégâts sur un pan de mur s'écrivent sur son objet de sort (immunités et vulnérabilités du mur) ; rien d'autre ne le touche.
  if (panVise) {
    const coups = effects.flatMap((e) => (e.action === "deal_damage" && e.who === targetKey ? [{ montant: e.amount, ...(e.damage_type ? { type: e.damage_type } : {}) }] : []));
    const tomber = { combatId: combat.id, lignes: participantsSignes ?? (await listCombatParticipants(supabase, combat.id)), pcEntityIds };
    if (coups.length > 0) fait(await frapperLePanVise(supabase, { campaignId: params.campaignId, pan: panVise, coup: { degats: coups }, callerIsGm: !joueur, tomber }));
    effects.splice(0, effects.length, ...effects.filter((e) => !("who" in e) || e.who !== targetKey));
  }
  // V4-133 : la Faveur d'attaque irrésistible : les dégâts contondants, perforants et tranchants du personnage ignorent la Résistance.
  if (ctx && donPris(ctx.characterData.choices, FAVEUR_IRRESISTIBLE)) effects.splice(0, effects.length, ...surmonterLesResistances(effects, targetKey));
  // V3.1-169 (ADR 0077) : un dégât typé sur la cible ? Ses défenses s'appliquent d'office.
  const degatTypeSurCible = effects.some((e) => e.action === "deal_damage" && e.who === targetKey && e.damage_type);
  const typesSur = (cle: string) => effects.flatMap((e) => (e.action === "deal_damage" && e.who === cle && e.damage_type ? [e.damage_type] : []));
  const defensesCible = degatTypeSurCible
    ? await targetDamageDefenses(supabase, { target, isPc: targetIsPc, campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale, lireLignes: async () => participantsSignes ?? (await listCombatParticipants(supabase, combat.id)), zones: { pcEntityIds, callerIsGm: !joueur }, typesSubis: typesSur(targetKey) })
    : undefined;

  // V4-144 : un sort de zone touche plusieurs cibles ; chacune avec ses défenses aux dégâts typés.
  const defenses: Record<string, TurnActor["defenses"]> = defensesCible ? { [targetKey]: defensesCible } : {};
  for (const c of ciblesDeZone ?? []) {
    const cle = `participant:${c.id}`;
    if (cle === targetKey || !effects.some((e) => e.action === "deal_damage" && e.who === cle && e.damage_type)) continue;
    defenses[cle] = await targetDamageDefenses(supabase, { target: c, isPc: c.entity_id !== null && pcEntityIds.has(c.entity_id), campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale, lireLignes: async () => participantsSignes ?? (await listCombatParticipants(supabase, combat.id)), zones: { pcEntityIds, callerIsGm: !joueur }, typesSubis: typesSur(cle) });
  }

  const outcome = await applyResolvedEffects(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    actor: ctx ? { entityId: ctx.entityId, name: ctx.entityName, hpMax: ctx.sheet.hitPoints.max, speed: ctx.sheet.speed.value } : null,
    scene: null,
    spend: null,
    ...(Object.keys(defenses).length > 0 ? { defenses } : {}),
    effects,
    note: `Cibler — ${facts[0] ?? input.kind}`,
    fromEventId: rollEvent.id,
    combatId: combat.id,
    ...(joueur ? {} : { gmJournal: true }),
    ...(joueur && participantsSignes
      ? { signedWrites: { ownEntityIds: new Set(ctx ? [ctx.entityId] : []), ...(jetonDegats ? { nonce: jetonDegats.nonce } : {}) }, participants: participantsSignes }
      : {}),
  });

  // V4-211 (brique A14) : les options cochées aux dégâts, une fois ceux-ci appliqués (un effet de plus sur la cible touchée).
  if (ctx && action.kind === "weapon" && action.damageOptions?.length && input.kind === "damage" && !panVise) {
    await jouerLesOptions(ctx, action.damageOptions, jetsDArme("damage", action.itemId === "unarmed"));
  }

  // V4-133 (Fusion avec l'ombre) : attaquer ou lancer un sort fait tomber les effets du personnage qui finissent ainsi.
  if (ctx && (input.kind === "attack" || input.kind === "spell_attack" || input.kind === "spell_save" || input.kind === "spell_effect")) {
    // V4-197 (ADR 0180) : une sauvegarde demandée à une personne de la table (coup qui impose une sauvegarde) est imposée aussi.
    const imposee = input.kind === "spell_save" || demandesDeZone.length > 0;
    const gestes: TriggerEvent[] = [
      ...(input.kind === "spell_save" || input.kind === "spell_effect" ? (["spell_cast"] as const) : [verdict === "hit" ? ("attack_hit" as const) : ("attack_miss" as const), ...(input.kind === "spell_attack" ? (["spell_cast"] as const) : [])]),
      ...(imposee ? (["forced_save"] as const) : []),
    ];
    // V4-197 (Foulée d'ombre) : une attaque d'arme qui n'est pas un tir est au corps à corps.
    const auContact = input.kind === "attack" && armeDuJet !== null && !armeDuJet.properties.includes("ranged");
    const tombes = await expirerApresGeste(supabase, { campaignId: params.campaignId, callerId: params.callerId, callerIsGm: !joueur, entityId: ctx.entityId, effetsActifs: ctx.activeEffects ?? [], gestes, melee: auContact, combatId: combat.id, ...(participantsSignes ? { participants: participantsSignes } : {}) });
    for (const t of tombes) facts.push(`${t.label} : l'effet prend fin.`);
    // V4-247 (Duel forcé) : attaquer ou viser d'un sort un autre ennemi fait tomber ce que le personnage a posé sur un autre.
    const liens = await expirerLesEffetsDeLaSource(supabase, {
      campaignId: params.campaignId,
      callerId: params.callerId,
      callerIsGm: !joueur,
      entityId: ctx.entityId,
      gestes: gestes.filter((g) => g !== "forced_save"),
      cibles: [`participant:${target.id}`],
      combatId: combat.id,
      ...(participantsSignes ? { participants: participantsSignes } : {}),
    });
    for (const t of liens) facts.push(`${t.label} : l'effet prend fin.`);
  }
  // V4-133 (Entrechats dimensionnels) : un sort lancé à la table ne paie pas l'action Magie au compte du tour ; il la date,
  // seulement pour celui qui porte la faveur (une écriture de sa ligne), pour que la téléportation « aussitôt après » se permette.
  if (ctx && !params.preset && (input.kind === "spell_attack" || input.kind === "spell_save" || input.kind === "spell_effect") && ctx.sheet.features.some((f) => f.key === FAVEUR_DEPLACEMENT_DIMENSIONNEL)) {
    await daterPourLeTour(supabase, { campaignId: params.campaignId, actor: { entityId: ctx.entityId }, cles: [ONCE_MAGIE], callerIsGm: !joueur });
  }

  // V4-171 (Incantation puissante améliorée) : un sort mineur de clerc qui a blessé date l'usage du tour ; la carte de l'aptitude s'ouvre.
  if (ctx && sortLance) {
    const soi = new Set([ctx.entityId, ...(participantsSignes ?? []).filter((l) => l.entity_id === ctx.entityId).map((l) => `participant:${l.id}`)]);
    const degats = effects.reduce((n, e) => n + (e.action === "deal_damage" && !soi.has(e.who) ? e.amount : 0), 0);
    if (await daterSortMineurBlessant(supabase, { ctx, campaignId: params.campaignId, callerIsGm: !joueur, sort: sortLance, degats })) {
      fait("Incantation puissante : des PV temporaires à donner, à soi ou à une créature à 18 m (carte de l'aptitude).");
    }
  }

  const targetAfter = outcome.applied.state.actors[targetKey];
  const targetOutOfFight = targetAfter
    ? isOutOfFight({ isPc: targetIsPc, hpCurrent: targetAfter.hp.current, hpMax: target.hp_max })
    : false;
  await poserTenues(supabase, { campaignId: params.campaignId, callerIsGm: !joueur, tenues });
  // V4-258 : les états de la touche tiennent jusqu'à la fin du prochain tour de la cible, s'ils ont pris (une immunité les refuse).
  const tenueDeTouche = suiteTouche?.tenue ?? null;
  if (tenueDeTouche && tenueDeTouche.etats.some((k) => outcome.applied.state.actors[`participant:${target.id}`]?.conditions.includes(k))) {
    await ecrireLaTenue(supabase, { campaignId: params.campaignId, callerIsGm: !joueur, ligne: target, estPj: targetIsPc, effet: tenueDeTouche.effet });
  }
  // V4-144 : les PJ pris dans la zone reçoivent leur demande de sauvegarde (dégâts figés), comme à une cible seule.
  let saveRequestIdDeZone: string | null = null;
  if (demandesDeZone.length > 0) {
    saveRequestIdDeZone = await ouvrirDemandesDeZone(supabase, { campaignId: params.campaignId, combatId: combat.id, joueur, originRollId: rollEvent.id, demandes: demandesDeZone, personnages: campaignCharacters });
  }
  // V4-144 : les autres cibles d'un sort de zone qui tombent.
  for (const c of ciblesDeZone ?? []) {
    const apres = c.id === target.id ? undefined : outcome.applied.state.actors[`participant:${c.id}`];
    if (apres && isOutOfFight({ isPc: c.entity_id !== null && pcEntityIds.has(c.entity_id), hpCurrent: apres.hp.current, hpMax: c.hp_max })) facts.push(`${c.label} est hors de combat.`);
  }

  // V4-109 (esquisse A) : un monstre vient de toucher un personnage au contact ; Représailles s'offre sous sa ligne.
  if (
    !joueur &&
    input.kind === "damage" &&
    targetIsPc &&
    actorParticipant &&
    action.kind === "monster_action" &&
    !/ranged attack|attaque à distance/i.test(monsterAction?.description ?? "") &&
    (amount ?? 0) > 0 &&
    (targetAfter?.hp.current ?? 0) > 0
  ) {
    facts.push(...(await proposerReactionsALaTable(supabase, { campaignId: params.campaignId, combat, reacteur: target, source: actorParticipant, locale: params.locale })));
  }
  // V4-258 (Riposte rageuse) : les créatures convoquées blessées et encore debout peuvent répondre à l'auteur des dégâts.
  const blessees = [target, ...(ciblesDeZone ?? [])].filter((l, i, tous) => l.summoned_by && tous.findIndex((x) => x.id === l.id) === i).filter((l) => {
    const apres = outcome.applied.state.actors[`participant:${l.id}`];
    return apres && apres.hp.current > 0 && outcome.applied.changes.some((c) => c.kind === "hp" && c.who === `participant:${l.id}` && c.to.current + c.to.temp < c.from.current + c.from.temp);
  });
  if (blessees.length > 0) {
    const lignes = participantsSignes ?? (await listCombatParticipants(supabase, combat.id));
    const auteur = actorParticipant ?? lignes.find((l) => l.entity_id !== null && l.entity_id === ctx?.entityId);
    if (auteur) for (const l of blessees) facts.push(...(await proposerLaRiposte(supabase, { campaignId: params.campaignId, combat, convoque: lignes.find((x) => x.id === l.id) ?? l, source: auteur, lignes, callerIsGm: !joueur, locale: params.locale })));
  }

  return {
    ok: true,
    verdict,
    amount,
    facts: targetOutOfFight ? [...facts, `${target.label} est hors de combat.`] : facts,
    changes: outcome.changes,
    hints: [...hintsBefore, ...outcome.hints],
    ignored: outcome.ignored,
    targetOutOfFight,
    chained,
    rollEventId: rollEvent.id,
    rollWindowId: null,
    saveRequestId: saveRequestIdDeZone,
    dice: rollsForDisplay(shown),
    ...(annonces.length > 0 ? { annonces } : {}),
    ...(reserveDeZone ? { reserve: reserveDeZone } : {}),
  };
}

const ABILITES = ["str", "dex", "con", "int", "wis", "cha"] as const;
/** Le nom français d'un état, en minuscules (« empoisonné »). */
const etatFr = (cle: string) => (CONDITION_LABELS_FR[cle.charAt(0).toUpperCase() + cle.slice(1)] ?? cle).toLowerCase();
/** La caractéristique d'une sauvegarde, en clé du moteur ; une valeur inattendue est une erreur, jamais devinée. */
function abiliteDeSauvegarde(ability: string): (typeof ABILITES)[number] {
  const a = ABILITES.find((x) => x === ability.toLowerCase());
  if (!a) throw new Error(`Caractéristique de sauvegarde inconnue : ${ability}`);
  return a;
}

/** V4-133 : ce que la Faveur d'attaque irrésistible ajoute à une attaque qui touche, d'après la fiche ; sans la faveur, null. */
function irresistiblePourLaFiche(ctx: CharacterActionContext, vingt: boolean): { bonus: number; ignore_resistance: readonly string[] } | null {
  return attaqueIrresistible({
    choix: ctx.characterData.choices,
    valeurs: { str: ctx.sheet.abilities.str.score, dex: ctx.sheet.abilities.dex.score },
    vingt,
  });
}

/** V4-197 (Maître télékinétique) : la Concentration tenue porte-t-elle sur l'un de ces sorts ? Une lecture de l'état de jeu. */
async function concentreSurUnSortArme(supabase: TypedClient, sorts: readonly string[], entityId: string, campaignId: string): Promise<boolean> {
  const tenu = (await getEntityRuntimeState(supabase, entityId, campaignId)).concentration?.spell_key ?? null;
  return tenu !== null && sorts.includes(tenu);
}

/**
 * V4-195 (Coup au but, l'option au jet) — la caractéristique d'incantation d'un personnage qui connaît le sort
 * (connu, préparé ou accordé) ; sinon le refus.
 */
function caracDuCoupAuButALaTable(ctx: CharacterActionContext): { carac: Ability } | { refus: "spell_not_known" | "not_a_spellcaster" } {
  const connu = (ctx.spellcastingData?.known ?? []).some((k) => k.ref.kind === "rule" && k.ref.key === COUP_AU_BUT) || ctx.sheet.grantedSpells.some((g) => g.key === COUP_AU_BUT);
  if (!connu) return { refus: "spell_not_known" };
  const carac = ctx.sheet.spellcasting?.ability;
  return carac ? { carac } : { refus: "not_a_spellcaster" };
}
