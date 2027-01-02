import "server-only";
import { raconterLeCombat } from "@/src/server/services/combatRaconte";
import { armeDuSac } from "@/src/core/butin/objetAssemble";
import { UNARMED_ACTION_ID } from "@/src/core/rules/unarmedStrike";
import { ouvreUneAttaqueEnPlus } from "@/src/core/rules/armesDAptitude";
import { aLaCapacite } from "@/src/core/rules/capacitesDeMonde";
import { attaquesSelonChargement, IGNORE_CHARGEMENT } from "@/src/core/rules/armesEtArmures";
import { donPris, FAVEUR_IRRESISTIBLE, surmonterLesResistances } from "@/src/core/rules/faveursEpiques";
import { briquesDeLEffet, effectToRow } from "@/src/core/rules/durableEffects";
import { rageSolo } from "@/src/server/services/barbareSolo";
import { teleportationSolo } from "@/src/server/services/teleportationSolo";
import { tournerLeVentSolo } from "@/src/server/services/dirigerLeVent";
import { lumiereSolo } from "@/src/server/services/lumieresPortees";
import { sourceDeMagieSolo } from "@/src/server/services/sourceDeMagie";
import { druideSolo } from "@/src/server/services/druideSolo";
import { pacteDeLaLameSolo } from "@/src/server/services/armeDePacte";
import { familierDuPacteSolo, perceptionTransfereeSolo } from "@/src/server/services/familierDuPacte";
import { pageDesNomsSolo } from "@/src/server/services/pageDesNoms";
import { afflictionsSolo, type AfflictionJouee } from "@/src/server/services/afflictionsSolo";
import { rodeurSolo } from "@/src/server/services/rodeurSolo";
import { objetJeteSolo } from "@/src/server/services/objetsJetesSolo";
import { clercSolo } from "@/src/server/services/clercSolo";
import { paladinSolo } from "@/src/server/services/paladinSolo";
import { coutDuSortDansLAttaque } from "@/src/core/rules/collegesDuBarde";
import { aptitudeParLaPhraseSolo } from "@/src/server/services/aptitudeParLaPhraseSolo";
import { deplacerSonObjetSolo } from "@/src/server/services/objetDeSortSolo";
import { jouerTechniquesDuMoine, moineSolo, payerLaFrappeDuMoine } from "@/src/server/services/moineSolo";
import type { FrappeDuMoine } from "@/src/core/schemas/techniquesDuMoine";
import { chronometre } from "@/lib/mesure/chrono";
import { flanerDansLaScene } from "@/src/server/services/ruesDeLaScene";
import { lireFlanerie } from "@/src/core/worldgen/ville/flanerie";
import { rueDuPlanCourant } from "@/src/core/worldgen/ville/marcheEnVille";
import { FLANERIE_FR, MARCHE_FR, RETREAT_VERBS_FR } from "@/src/i18n/fr";
import { estRetraite, reactionLibreCeRound } from "@/src/core/rules/opportunite";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { addSketch, advanceSceneTime, budgetOf, rememberEvent, startTurn, type SceneState } from "@/src/core/rules/scene";
import { PREFIXE_DU_PASSAGE } from "@/src/core/voyage/passages";
import { dureeExplicite, minutesDuGeste, minutesExplicites, phraseDuree } from "@/src/core/rules/elapsed";
import { ancrerLaPieceEsquissee, appliquerLeDeplacement, lireLeDeplacementDuTour, type LectureDuDeplacement } from "@/src/server/services/deplacementDuTour";
import { decideLongRest, dureeDuReposLong, phraseRepos, sommeilDemande } from "@/src/core/rules/sleepRest";
import { estSourd } from "@/src/core/rules/perception";
import { minutesPourReprendre, valeurReposCourt } from "@/src/core/rules/sleepInterrupt";
import { nuitDuSommeil, type NuitDuSommeil } from "@/src/server/services/sommeil";
import { hantiseDeLaNuit, type HantiseDeLaNuit } from "@/src/server/services/hantiseCauchemardesque";
import { takeLongRest, takeShortRest } from "@/src/server/services/characterActions";
import { rendreLesChargesDeLAube } from "@/src/server/services/chargesObjet";
import { decideShortRest, hitDiceForShortRest, phraseReposCourt, reposCourtDemande } from "@/src/core/rules/shortRest";
import { chuteDemandee, consequencesDuMilieu, degatsDeChute, consommer, souffleSousLEau, MINUTES_PAR_TOUR, finirLesJournees, reposRetireEpuisement, NOURRITURE_QUOTA_KG, PORTIONS, type SurvieEtat } from "@/src/core/rules/survival";
import { rollDice } from "@/src/core/dice/roll";
import { serverRng } from "@/src/server/services/rng";
import { allureDuTexte, chuteDuVol, etatDeVolApres, finDeLaLevitation } from "@/src/core/rules/deplacement";
import { cleDEtat, empecheDAgir } from "@/src/core/rules/etats";
import { LANDING_WORDS_FR, MOVEMENT_MODE_VERBS_FR } from "@/src/i18n/fr";
import { PRICE_LIST_GROUPS, type PriceListGroup } from "@/src/core/schemas/blocks/priceList";
import { ecrireSurvie, jetDeConstitution, reglagesDeVie, repasDuTour, repasEcrit } from "@/src/server/services/survival";
import { milieuApresLeTemps, milieuAvantLeTour, ventFortAuVol } from "@/src/server/services/milieuSolo";
import { comptesDeLaVie } from "@/src/server/services/trainDeVie";
import { vieillirAuFilDesJours } from "@/src/server/services/vieillir";
import { tourDeFabrication, type TourDeFabrication } from "@/src/server/services/fabrication";
import { tourDeRecherche } from "@/src/server/services/rechercheDUnSort";
import { tourDEntrainement } from "@/src/server/services/entrainement";
import { lireFabrication } from "@/src/core/rules/fabrication";
import { FABRICATION_SRD } from "@/src/core/rules/fabricationSrd";
import { avantageAvecGuide, veilleDeLaGarde } from "@/src/core/rules/gages";
import { spendFromBudget, type ActionBudget, type BudgetKind } from "@/src/core/rules/actionBudget";
import { eventsForAttack, eventsForDropToZero } from "@/src/core/rules/gameEvents";
import type { AttackRollResult } from "@/src/core/rules/action";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { armeDuPersonnage, itemLabel, resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { apprendreDuTour } from "@/src/server/services/pratique";
import { attaquesParActionAvec } from "@/src/core/rules/pacteDeLaLame";
import { setItemEquipped } from "@/src/server/services/inventoryActions";
import { objetsTenus } from "@/src/core/rules/composantes";
import { poserAuSol } from "@/src/core/rules/auSol";
import { revelationSolo } from "@/src/server/services/revelerReleverDissiperSolo";
import { espritDuTour, type EspritTouche } from "@/src/server/services/sortsSurLEsprit";
import { mondeDuTour } from "@/src/server/services/mondeRepondAuxSortsSolo";
import { rangerDansLeSacSolo } from "@/src/server/services/sacSansFondSolo";
import { tenirEnMainSolo } from "@/src/server/services/tenirEnMainSolo";
import { soinNommeEnSolo } from "@/src/server/services/soinDeFin";
import type { RevealSpec } from "@/src/core/rules/reveler";
import { aurasMagiquesAPortee } from "@/src/server/services/spellDetection";
import { detectionHolds, detectionUntil, magicAurasFact } from "@/src/core/rules/spellCastChoices";
import {
  executeIntent,
  resolveIntentRequest,
  resolveIntentRequestFromRoll,
  resolveIntentRequestFromRollOrOffer,
  decideHeroicInspiration,
  type InspirationOffer,
  resumeIntentRequest,
  type RollOrigin,
  type IntentChoice,
  type IntentErrorReason,
  type ResolvedTurnRecord,
  type ResolveIntentErrorReason,
} from "@/src/server/services/turnIntent";
import type { PendingRequest, PendingRequestKind } from "@/src/core/schemas/runtimeState";
import { listCombatParticipants, listCombatsForCampaign, updateCombatParticipant } from "@/src/server/repos/combats";
import { jouerTourDesPnj } from "@/src/server/services/soloNpcTurns";
import { tirageEnAttenteSolo, tirageSansReponseSolo } from "@/src/server/services/tirageAuChoixSolo";
import { ouvrirQuestionVigilantSolo, trancherVigilantSolo, vigilantEnAttenteSolo } from "@/src/server/services/vigilantSolo";
import type { RefusVigilant } from "@/src/core/rules/vigilant";
import { poigneesDuTour } from "@/src/server/services/poigneesEnSolo";
import { reprendreLeRound } from "@/src/server/services/reprendreLeRound";
import { depenserGesteSolo, lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { conduiteDuTourDuPj, gesteImposeDuPj } from "@/src/server/services/conduiteALaBascule";
import { deleteFeatureEffect, insertFeatureEffect } from "@/src/server/repos/activeEffects";
import { jouerActionCommuneSolo } from "@/src/server/services/actionsCommunesSolo";
import { interactionSolo } from "@/src/server/services/interactionSolo";
import { reveilSolo } from "@/src/server/services/reveilSolo";
import { preparerSolo } from "@/src/server/services/seTenirPretSolo";
import { jouerLutteSolo, type LutteJouee } from "@/src/server/services/lutteSolo";
import { jouerSelleSolo, type SelleJouee } from "@/src/server/services/selleSolo";
import { donnerOrdreSolo } from "@/src/server/services/soloConvocations";
import { actionEpuisee, estFinDeTour, tourDuPjFini, type CoutDuGeste, type OptionsBonus } from "@/src/core/rules/tourSolo";
import { BRISEUR_DE_HORDES } from "@/src/core/rules/rodeur";
import { clesDesAptitudes } from "@/src/core/rules/sheet";
import { ONCE_ACTION_LIMITEE, type TurnBudget } from "@/src/core/rules/turnBudget";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";
import { loadSpellActivations } from "@/src/server/services/spellActivations";
import { zActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { hasSpellbook, MEMORIZE_REFRESH_KEY, PREPARED_SPELLS_REFRESH_KEY } from "@/src/core/rules/spellbook";
import { MEMORIZE_SPELL } from "@/src/core/rules/magicien";
import { APPEL_DE_FAMILIER } from "@/src/core/rules/familier";
import { appelerFamilier, eclairerParLeFamilier } from "@/src/server/services/soloFamilier";
import { ANIMATION_DES_MORTS, animerDesMortsSolo, echeancesDesMortsAnimes } from "@/src/server/services/soloMortsAnimes";
import { compagnonDuTour } from "@/src/server/services/soloCompagnon";
import { withoutRefresh } from "@/src/core/rules/choiceRefresh";
import { chargeEnRoute } from "@/src/server/services/comptoir";
import { sansLeCorpsDe } from "@/src/core/plume/anatomie";
import { avecSaVille } from "@/src/server/services/sceneLife";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { convalescenceFaite, minuteDeJeu, MINUTES_PAR_JOUR } from "@/src/core/rules/afflictions";
import { prendreUneSubstanceSolo, soignerSesSevrages } from "@/src/server/services/substances";
import { premiereTournure } from "@/src/core/rules/actionsCommunes";
import { AFFLICTIONS_FR } from "@/src/i18n/fr";
import { avancerLesAfflictionsEnBase } from "@/src/server/services/afflictionsEnBase";
import { afflictionsAuReposLong, convalescenceEnBase, MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { hautsFaitsDuRepos } from "@/src/server/services/hautsFaitsDObjet";
import { parleDEnchanter } from "@/src/core/butin/enchanter";
import { gesteDeSavoirSolo, noterLesManifestations } from "@/src/server/services/savoirDesObjets";
import { identificationDuTourSolo, sauvegardeDuPj } from "@/src/server/services/identifierUnObjet";
import { maledictionsAuReposLong } from "@/src/server/services/maledictionsEtIdentification";
import { feetToPlanMetres } from "@/src/core/rules/geometry";
import { motsDeLaPiece, planDeLaPiece, placerDansLePlan, type PlanDuLieu } from "@/src/server/services/scenePlan";
import { estUneFouille, totalDuTest } from "@/src/server/services/checkClues";
import { readSearchScope, searchMinutes } from "@/src/core/rules/searchReach";
import type { TurnOutcome } from "@/lib/solo/types";
import { applyResolvedEffects, fireActorTriggers } from "@/src/server/services/targetedRoll";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { posOf } from "@/src/server/services/zonesLecture";
import { frapperLePanVise, lirePanVise } from "@/src/server/services/pansDeMur";
import { niveauIci, type NiveauCourant } from "@/src/core/rules/donjonsEtat";
import { estUnPas } from "@/src/core/worldgen/history/donjons/marche";
import { EN_JEU_FR } from "@/src/i18n/donjonsFr";
import { arriverDansUnLieu, toucheLeNiveau, tourDansLeDonjon, quiDescend, type TourDeDonjon } from "@/src/server/services/donjon";
import { defendreLaSource, faireSurgirLaMenace } from "@/src/server/services/rencontresDeMenace";
import { consignerLesRuines, faireVivreLesIntrigues, weekOfDay } from "@/src/server/services/intrigues";
import { faireVivreLAnneeDeJeu } from "@/src/server/services/mondeApresLePresent";
import { annoncerLaNouvelle, connaitreLesDelais } from "@/src/server/services/nouvelles";
import { rattraperLaVilleDeLaScene } from "@/src/server/services/rattrapageDeLaVille";
import { getSessionEventById } from "@/src/server/repos/sessions";
import { retenirLesPas } from "@/src/core/worldgen/contree/pas";
import { jetDeCompetenceDuServeur, preparerLaRoute, type TourDeRoute } from "@/src/server/services/voyage";
import { faireSurgirLaRencontre } from "@/src/server/services/embuscade";
import { laMimiqueSeRevele } from "@/src/server/services/mimiqueSolo";
import { lAppatSeReferme } from "@/src/server/services/appatSolo";
import { suivreLesEnfants } from "@/src/server/services/enfantsDuPersonnage";
import { suivreLIntime } from "@/src/server/services/intime";
import { suivreLesAvances } from "@/src/server/services/avancesDuTour";
import { repondreAuPouvoir, vivreSesDevoirs } from "@/src/server/services/devoirs";
import { vivreLesCoutumes } from "@/src/server/services/coutumes";
import { faireLAumone } from "@/src/server/services/aumone";
import { vivreSaFoi } from "@/src/server/services/foiEnJeu";
import { vivreLaFoiEnVue } from "@/src/server/services/foiEnVue";
import { vivreSonPacte } from "@/src/server/services/pacteEnJeu";
import { pratiquesDuTour } from "@/src/core/worldgen/coutumesEnVille";
import { repondreDeSesGens } from "@/src/server/services/emploi";
import { repondreDeSonPouvoir, vivreDeSonPouvoir } from "@/src/server/services/gouverner";
import { repondreDeSesDelegations } from "@/src/server/services/delegation";
import { repondreDeSonCommerce } from "@/src/server/services/commerceDuPersonnage";
import { repondreDeSonTroupeau } from "@/src/server/services/troupeauDuPersonnage";
import { repondreDeSesBiens } from "@/src/server/services/biens";
import { repondreAuCredit, vivreSesPrets } from "@/src/server/services/credit";
import { vivreDeSesFonctions } from "@/src/server/services/fonctions";
import { repondreSurLeSavoir, vivreDeSesEtudes } from "@/src/server/services/etudes";
import { repondreAuTravail, vivreDeSonTravail } from "@/src/server/services/metier";
import { repondrePourLaMaison, vivreEnMaison } from "@/src/server/services/maisonDuPersonnage";
import { repondrePourLeLogis } from "@/src/server/services/logement";
import { suivreLesMilieux } from "@/src/server/services/milieux";
import { vivreSesLangues } from "@/src/server/services/langues";
import { reglerLesBruits, repondreSurLaParole } from "@/src/server/services/bruits";
import { jugerLesActes, prisALaPorte, risqueDuTrafic, suivreLaJustice, type ActeVu } from "@/src/server/services/justice";
import { repondreAuRacket } from "@/src/server/services/racket";
import { repondreALaConfrontation } from "@/src/server/services/confrontation";
import { echangeDuDetail } from "@/src/core/rules/conversation";
import { MINUTES_DE_CUEILLETTE } from "@/src/core/voyage/cueillette";
import { BIOMES } from "@/src/core/worldgen/biomes";
import { mangerSurPlace } from "@/src/core/nature/recolte";
import { gesteSurUnPiedSolo, unPiedNourrit } from "@/src/server/services/piedsAlteres";
import { gesteDePlanteSolo, testDeNature } from "@/src/server/services/plantes";
import { depecageEcrit, depecer, type Depecage } from "@/src/core/nature/traque";
import { approcherLaBete, jeterLesViandes, rangerLaCarcasse, tenterUneTraque, type TraqueDuTour } from "@/src/server/services/traque";
import { SURVIE_POUR_LE_SIGNE } from "@/src/core/nature/terreMarquee";
import { gesteSurLesOsSolo, signeDesOs, type TourDesOs } from "@/src/server/services/fossiles";
import { gesteSurLaTerreSolo, signeDeLaTerre } from "@/src/server/services/terreMarquee";
import { rangerLaRecolte, tenterUneRecolte, type RecolteDuTour } from "@/src/server/services/recolte";
import { humeurDeLaBande, partExigee, PART_FR, premierGeste } from "@/src/core/voyage/brigands";
import type { RegimeValues } from "@/src/core/worldgen/regime";
import { loadSceneView, setScene } from "@/src/server/services/soloScene";
import { volsDuTour } from "@/src/server/services/pickpocket";
import { nombreDeTemoins, releverLesCoups } from "@/src/server/services/hautsFaits";
import type { FaitNarrable } from "@/src/core/plume/fait";
import { reposDit } from "@/src/server/services/reposDit";
import { dire, faitsRecueillis, lePersonnage, recevoir, recueillir } from "@/src/server/services/recueilDesFaits";
import { noterLesFaitsDuTour } from "@/src/server/services/faitsQuiPesent";
import { retenirLesGestes } from "@/src/server/services/gestesDuTour";
import { suivreLesVies } from "@/src/server/services/viesDesGens";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { lotsDuTrafic } from "@/src/core/economie/marcheNoir";
import { jouerFrappes } from "@/src/server/services/frappeMalicieuseSolo";
import { niveauDe } from "@/src/server/services/niveauDePersonnage";

/** V3.2-229 — l'heure de jeu en minutes, pour comparer deux instants. */
const enMinutesDeJeu = (t: { day: number; hour: number; minute: number }) => t.day * 1440 + t.hour * 60 + t.minute;

/** V3.2-228 — la pièce de la halte sur la route. */
const CAMPEMENT = "Campement";

type TypedClient = SupabaseClient<Database>;

/**
 * V3-B2 — Le tour, de bout en bout.
 *
 * B1 a rendu la mecanique inevitable ; il s'arretait au fait etabli. Ici le
 * fait produit ses consequences : les declencheurs partent, leurs effets
 * sont APPLIQUES, la scene avance, et chaque etape laisse sa trace.
 *
 * **Chaque etape journalise independamment**, et c'est la propriete
 * centrale du ticket. Le jet est ecrit par B1 avant que quoi que ce soit
 * d'autre n'arrive ; l'application des effets est son propre evenement ;
 * la scene est ecrite ensuite. Si l'une tombe, les precedentes tiennent —
 * un tour a moitie joue reste un tour joue, jamais un tour perdu.
 *
 * **Le tour tourne entierement sans IA.** Aucun modele n'est appele ici :
 * c'est le critere transverse le plus important du lot B (« le solo doit
 * rester jouable sans IA du tout »). La narration se branchera par-dessus,
 * apres, et son echec ne pourra rien retirer de ce qui est ecrit ici.
 */

/** Ce qu'un tour coute, par famille d'intention. Une seule table, lisible d'un coup d'oeil. */
const BUDGET_COST: Record<IntentChoice["kind"], BudgetKind> = {
  weapon_attack: "action",
  skill_check: "action",
  ability_check: "action",
  saving_throw: "free",
  // V3.2-96 : par défaut l'action ; V3.2-97 : le temps d'incantation du sort l'emporte (`spellCost`).
  cast_spell: "action",
  // V3.2-10 : payer ou vendre ne coûte pas d'action — un échange se fait hors combat, en conversation.
  trade: "free",
  free: "free",
};

/** V3.2-97 — ce que le sort lancé prend dans le round : l'action, l'action bonus ou la réaction de sa fiche (`detail.spell.cost`). */
function spellCost(detail: Record<string, unknown>): BudgetKind {
  const cost = (detail.spell as { cost?: unknown } | undefined)?.cost;
  return cost === "bonus" || cost === "reaction" ? cost : "action";
}

/**
 * V4-64 (ADR 0151) — ce qu'un geste du personnage coûte à son tour de combat,
 * dans le vocabulaire de la table (`turnBudget.ts`) : une attaque d'arme ouvre
 * ou consomme l'action Attaque (l'attaque en plus d'une arme Légère se paie en
 * action bonus) ; un sort, l'action Magie, l'action bonus ou la réaction de sa
 * fiche ; un test, l'action ; une réussite sans jet d'un test, l'action aussi.
 * Le reste (une phrase libre, un jet de sauvegarde, un échange) ne coûte rien.
 */
/**
 * V4-197 (Maître télékinétique) : une attaque d'arme d'un personnage concentré sur un sort qui l'arme (sa fiche le dit)
 * se paiera par l'action Bonus, l'action épuisée. L'état de jeu n'est lu que pour cette fiche et cette attaque.
 */
async function avecLaConcentration(supabase: TypedClient, cout: CoutDuGeste, ctx: CharacterActionContext, campaignId: string): Promise<CoutDuGeste> {
  const sorts = ctx.sheet.bonusAttackWhileConcentrating;
  if (!sorts || cout.kind !== "attack" || cout.light !== undefined) return cout;
  const tenu = (await getEntityRuntimeState(supabase, ctx.entityId, campaignId)).concentration?.spell_key ?? null;
  return tenu !== null && sorts.includes(tenu) ? { ...cout, pendantLaConcentration: true } : cout;
}

function coutDuGesteSolo(kind: IntentChoice["kind"], detail: Record<string, unknown>, ctx: CharacterActionContext): CoutDuGeste {
  switch (kind) {
    case "weapon_attack": {
      const intent = detail.intent as { action_id?: unknown; light_extra?: unknown } | undefined;
      if (intent?.light_extra === true) return { kind: "attack", light: "extra" };
      const item = ctx.inventoryData?.items.find((i) => i.id === intent?.action_id);
      const arme = armeDuSac(ctx.weaponByKey, item);
      // V4-197 : une arme d'aptitude qui a une attaque en plus (Lames psychiques) l'ouvre comme une arme Légère.
      const legere =
        arme?.properties.includes("light") === true ||
        (typeof intent?.action_id === "string" && ouvreUneAttaqueEnPlus(ctx.sheet.features, intent.action_id));
      // V4-173 : la cible de l'attaque, pour Briseur de hordes (la distance est lue sur le plan au moment de payer).
      const cible = (intent as { target_id?: unknown } | undefined)?.target_id;
      const horde = typeof cible === "string" ? { horde: { aLOption: clesDesAptitudes(ctx.sheet.features).includes(BRISEUR_DE_HORDES), cible, distanceM: null } } : {};
      // V4-195 (Hâte) : une attaque entre dans l'action en plus limitée (une seule attaque).
      const hate = ctx.sheet.actionEnPlusLimitee ? { actionLimitee: true } : {};
      // V4-197 (Magie de guerre) : après un sort d'une action, l'attaque se paie par l'action Bonus.
      const apresUnSort = ctx.sheet.bonusAttackAfterSpell ? { apresUnSort: true } : {};
      // V4-197 (Frappes agiles) : la frappe à mains nues offerte par l'Inspiration dépensée ce tour.
      const agile = ctx.sheet.agileStrikes && intent?.action_id === UNARMED_ACTION_ID ? { frappeAgile: true as const } : {};
      // V4-247 (Vif carquois) : une arme à distance, l'action épuisée, tire ses attaques par l'action Bonus.
      const aDistance = arme?.properties.includes("ranged") === true;
      const carquois = ctx.sheet.rangedBonusAttacks && aDistance ? { pendantLaConcentration: true as const, attaquesParBonus: ctx.sheet.rangedBonusAttacks } : {};
      return legere ? { kind: "attack", light: "weapon", ...horde, ...hate, ...apresUnSort, ...agile, ...carquois } : { kind: "attack", ...horde, ...hate, ...apresUnSort, ...agile, ...carquois };
    }
    case "cast_spell": {
      const c = spellCost(detail);
      // V4-197 (Attaque supplémentaire de la Vaillance, Magie de guerre) : un sort mineur d'une action à la place d'une attaque ;
      // (Magie de guerre améliorée) un sort de bas niveau à la place de deux.
      const niveau = (detail.spell as { level?: unknown } | undefined)?.level;
      const dansLAttaque = coutDuSortDansLAttaque(ctx.sheet, { niveau: typeof niveau === "number" ? niveau : 99, cost: c });
      if (dansLAttaque.kind === "attack") return { kind: "attack", sortDAction: true, ...(dansLAttaque.attaques ? { attaques: dansLAttaque.attaques } : {}) };
      return c === "bonus" ? { kind: "bonus" } : c === "reaction" ? { kind: "reaction" } : { kind: "magic", sortDAction: true };
    }
    case "skill_check": {
      // V4-125 : Ruse (Se cacher) et Mains lestes (Escamotage) permettent ces tests en action bonus.
      const competence = (detail.intent as { action_id?: unknown } | undefined)?.action_id;
      const option = competence === "stealth" ? "hide" : competence === "sleight_of_hand" ? "sleight_of_hand" : null;
      // V4-195 (Hâte) : Se cacher entre dans l'action en plus limitée.
      const hate = competence === "stealth" && ctx.sheet.actionEnPlusLimitee ? { actionLimitee: true } : {};
      return option && ctx.sheet.bonusActionOptions.includes(option) ? { kind: "action", enBonusSi: true, ...hate } : { kind: "action", ...hate };
    }
    case "ability_check":
      return { kind: "action" };
    case "free":
      // V4-183 : un geste refusé avant d'avoir lieu (se cacher à découvert) ne coûte rien.
      return typeof detail.resolution === "string" && detail.resolution.startsWith("sans_jet_") && detail.resolution !== "sans_jet_refus" ? { kind: "action" } : { kind: "none" };
    default:
      return { kind: "none" };
  }
}

/** V4-137 : les attaques de l'action Attaque pour ce geste (Lame assoiffée / dévorante : avec l'arme de pacte seulement). */
function attaquesDuGesteSolo(kind: IntentChoice["kind"], detail: Record<string, unknown>, ctx: CharacterActionContext): number {
  if (kind !== "weapon_attack") return ctx.sheet.attacksPerAction;
  const id = (detail.intent as { action_id?: unknown } | undefined)?.action_id;
  const tenue = typeof id === "string" ? armeDuPersonnage(ctx, id) : null;
  const proprietes = tenue && !("error" in tenue) ? tenue.weapon.properties : undefined;
  // V4-93 : une arme à Chargement ne tire qu'une fois par action (sauf avec Expert en arbalète).
  return attaquesSelonChargement(attaquesParActionAvec(ctx.sheet, proprietes), proprietes, ctx.sheet.features.some((f) => f.key === IGNORE_CHARGEMENT));
}

/** Le tour du personnage tel que le geste l'a laissé : son budget, et ce qui permet de dire s'il est fini. */
interface TourDuPj {
  budget: TurnBudget;
  lignes: Awaited<ReturnType<typeof listCombatParticipants>>;
  ligneId: string;
}

/**
 * V4-64 — les options en action bonus que le personnage connaît : deux armes
 * Légères en main, les actions faisables en action bonus (Ruse), ses aptitudes
 * et ses sorts en action bonus. Lu seulement quand l'action est dépensée et
 * que l'action bonus reste : les blocs de ses aptitudes (une lecture groupée)
 * et ceux de ses sorts.
 */
async function optionsBonusDuPj(supabase: TypedClient, ctx: CharacterActionContext): Promise<OptionsBonus> {
  const legeres = (ctx.inventoryData?.items ?? []).filter((i) => {
    // Le même tri que la barre d'intention (`buildIntentBarData`) : une arme équipée.
    return i.equipped === true && armeDuSac(ctx.weaponByKey, i)?.properties.includes("light") === true;
  });
  let autres = ctx.sheet.bonusActionOptions.length;
  const cles = ctx.sheet.features.map((f) => f.key).filter((k) => !k.startsWith("choice:"));
  const [aptitudes, sorts] = await Promise.all([resolveEntryBlocksInRulesetBatch(supabase, ctx.rulesetId, cles), loadSpellActivations(supabase, ctx)]);
  for (const r of aptitudes.values()) {
    const lu = zActivationBlockData.safeParse(r.blocksByType.get("activation"));
    if (lu.success) autres += lu.data.activations.filter((a) => a.cost.action === "bonus").length;
  }
  for (const a of Object.values(sorts)) autres += a.activations.filter((x) => x.cost.action === "bonus").length;
  return { attaqueEnPlus: legeres.length >= 2, autres };
}

/**
 * V4-64 — le tour du personnage est-il fini ? Les adversaires debout : les
 * lignes du camp d'en face à plus de 0 PV. Ce qui reste du tour, l'écran le
 * montre (le bandeau du tour, lu avec le fil) : rien n'est écrit ici, et rien
 * n'entre dans les indices de la narration.
 */
async function finDuTourDuPj(
  supabase: TypedClient,
  tour: TourDuPj,
  p: { ctx: CharacterActionContext | (() => Promise<CharacterActionContext | null>); finDemandee: boolean; pjATerre?: boolean }
): Promise<boolean> {
  const pj = tour.lignes.find((l) => l.id === tour.ligneId);
  const adversairesDebout = tour.lignes.filter((l) => pj && l.is_ally !== pj.is_ally && (l.hp_current ?? 0) > 0).length;
  const sansBonus: OptionsBonus = { attaqueEnPlus: false, autres: 0 };
  const epuisee = !p.finDemandee && adversairesDebout > 0 && actionEpuisee(tour.budget);
  const aLire = epuisee && tour.budget.bonus > 0;
  // V4-195 (Hâte) : l'action en plus limitée, pas encore datée ce tour, peut garder le tour ouvert.
  const once = (pj?.turn_usage as { once?: Record<string, unknown> } | null | undefined)?.once;
  const hateLibre = epuisee && once?.[ONCE_ACTION_LIMITEE] !== tour.budget.at;
  // La fiche n'est relue (si l'appelant ne l'a pas) que lorsqu'il faut compter les options en action bonus, ou lire Hâte.
  const ctx = aLire || (hateLibre && typeof p.ctx !== "function") ? (typeof p.ctx === "function" ? await p.ctx() : p.ctx) : null;
  const bonus = ctx && aLire ? await optionsBonusDuPj(supabase, ctx) : sansBonus;
  const actionLimitee = hateLibre && ctx?.sheet.actionEnPlusLimitee === true;
  return tourDuPjFini(tour.budget, { finDemandee: p.finDemandee, bonus, adversairesDebout, pjATerre: p.pjATerre === true, actionLimitee });
}

/**
 * Combien de temps prend un tour.
 *
 * En combat, l'horloge ne bouge pas : un round dure six secondes et
 * `GameTime` compte en minutes — faire avancer d'une minute par attaque
 * ferait vieillir la partie de vingt minutes pendant un echange de coups.
 * Hors combat, une action resolue vaut une minute. Grossier, assume, et
 * surtout : c'est le CODE qui le decide, jamais un modele (ADR 0009, trou
 * n° 1).
 */
function minutesForTurn(scene: SceneState, texte: string, trajet: "piece" | "lieu" | null): number {
  // V4-20 : la table du moteur (geste, pièce, lieu voisin, parole), à la place de la durée que l'IA proposait.
  return minutesDuGeste({ texte, deplacement: trajet, enCombat: scene.activeCombatId !== null });
}

/** V3.2-106 — la rubrique d'un plat ou d'une boisson payés à la carte ce tour (`turnIntent`, payload `trade`), ou `null`. */
function rubriqueAchetee(trade: unknown): PriceListGroup | null {
  if (typeof trade !== "object" || trade === null) return null;
  const t = trade as { direction?: unknown; status?: unknown; group?: unknown };
  if (t.direction !== "buy" || t.status === "short") return null;
  return PRICE_LIST_GROUPS.find((g) => g === t.group) ?? null;
}

/** V4-271 — l'achat ou la vente conclus ce tour, ou `null` : un jour chômé, faire affaire se remarque. */
function echangeConclu(trade: unknown): { groupe: string | null; article: string } | null {
  if (typeof trade !== "object" || trade === null) return null;
  const t = trade as { direction?: unknown; status?: unknown; group?: unknown; label?: unknown };
  if ((t.direction !== "buy" && t.direction !== "sell") || t.status === "short") return null;
  return { groupe: typeof t.group === "string" ? t.group : null, article: typeof t.label === "string" ? t.label : "" };
}

/** V4-97 — le prix d'une nuit à l'auberge payée ce tour (retirée du train de vie du jour), 0 sinon. */
function logementAchete(trade: unknown): number {
  if (typeof trade !== "object" || trade === null) return 0;
  const t = trade as { direction?: unknown; status?: unknown; group?: unknown; price_cp?: unknown };
  return t.direction === "buy" && t.status === "settled" && t.group === "lodging" && typeof t.price_cp === "number" ? t.price_cp : 0;
}

/**
 * V3.2-126 — Le tour tel que le serveur le garde : `indicesRemarques` (les
 * indices d'intrigue que la Perception passive vient de faire découvrir)
 * sert à la route pour ouvrir une quête, et n'est jamais envoyé au client.
 */
export type ServerTurnOutcome = TurnOutcome & {
  indicesRemarques?: { seed: number; text: string }[];
  /** V4-20 — le personnage a changé de lieu, de pièce ou de rue ce tour : la route du tour relit la scène pour l'écran (un drapeau sans donnée). */
  sceneARelire?: true;
  /**
   * V4-303 — ce que le monde a fait de ce tour (route, faim, poison, vol, repos…) : déjà dans `changes`, mais dans
   * aucun événement. Les suites du tour le gardent au journal ; sans récit, c'est le seul endroit où il se lit.
   */
  duMonde?: { faits: string[]; types: readonly FaitNarrable[]; /** V5-35 : il doit un service à une puissance ; la suite du tour le suit. */ dette?: true };
};

export async function playTurn(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string;
    callerId: string;
    world: { id: string; slug: string };
    locale: Locale;
    text: string;
    corrected: boolean;
    choice: IntentChoice;
    /** V4-114 (esquisse solo A) : l'ordre que suit le personnage ce tour (`conduiteDuTourDuPj`, lu par la route). */
    sousConduite?: NonNullable<Awaited<ReturnType<typeof conduiteDuTourDuPj>>>;
    /** V4-197 (Vengeance aveuglante) : ce qui a joué avant le tour (le personnage relevé), en tête de ses changements. */
    faitsAvant?: readonly string[];
  }
): Promise<ServerTurnOutcome | { error: IntentErrorReason }> {
  // V3.2-246 : une ligne de mesure par étape sous CREADONJON_MESURE=1, rien sinon.
  const marque = chronometre("playTurn");
  // V3.2-274 : la fiche (ruleset assemblé, fiche dérivée) est calculée UNE fois
  // ici, puis passée à la résolution et à l'application du tour.
  // V4-191 : une question de Vigilant laissée sans réponse (embuscade) vaut « Garder » ; les plus rapides jouent d'abord.
  // V4-197 (Chaos maîtrisé) : un double tirage laissé sans réponse garde le premier dé ; les PNJ qui l'attendaient jouent.
  const avantVigilant = [...(params.faitsAvant ?? []), ...(await tirageSansReponseSolo(supabase, params)), ...(await vigilantSansReponse(supabase, params))];
  const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  marque("contexte du personnage");
  if (!ctx) return { error: "not_found" };
  // La mecanique, telle que B1 la resout — et telle qu'elle se journalise,
  // AVANT tout le reste.
  // V4-114 (esquisse solo A) : un ordre qui prend le tour (« À terre », « Fuis », Confusion 1 à 6) : le moteur joue le
  // geste, la phrase ne fait que colorer le récit, et le tour s'arrête là.
  const imposee = params.sousConduite && params.choice.kind === "free" ? await gesteDuTourImpose(supabase, params, ctx, params.sousConduite) : null;
  const record = await executeIntent(supabase, { ...params, ctx, ...(imposee ? { imposee } : {}) });
  marque("résolution (executeIntent)");
  if ("error" in record) return record;
  // Un ordre d'un seul tour (Injonction) est suivi : il prend fin.
  if (imposee && params.sousConduite?.conduite.unTour) await deleteFeatureEffect(supabase, params.sousConduite.conduite.effetId);
  // V4-180 : ce qu'il a lâché quitte ses mains (après la résolution, dont l'annulation relève le sac d'avant).
  // V4-180 (esquisse C) : et il reste au sol, là où il l'a lâché, jusqu'à « Ramasser ».
  const lache = imposee?.lache ?? [];
  for (const objet of lache) {
    const r = await setItemEquipped(supabase, { entityId: params.entityId, itemId: objet.id, equipped: false, actorUserId: params.callerId });
    if ("error" in r) console.error("Objet lâché non déséquipé", objet.id, r.error);
  }
  if (lache.length > 0) {
    const sceneDuSol = await getSceneState(supabase, params.campaignId);
    // Sur le plan, à sa place de combat (lâcher ne fait pas bouger).
    const ligneDuPj = params.sousConduite?.lu.ligne;
    const ici = ligneDuPj && ligneDuPj.pos_x !== null && ligneDuPj.pos_y !== null ? { x: Number(ligneDuPj.pos_x), y: Number(ligneDuPj.pos_y) } : undefined;
    if (sceneDuSol) await putSceneState(supabase, { campaignId: params.campaignId, state: poserAuSol(sceneDuSol, params.entityId, lache.map((o) => ({ itemId: o.id, label: o.nom, ...(ici ? { point: ici } : {}) }))), updatedBy: params.callerId });
  }

  const turn = await applyResolvedTurn(
    supabase,
    { entityId: params.entityId, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text, choiceKind: params.choice.kind },
    record,
    ficheEncoreJuste(params.choice.kind) ? ctx : undefined
  );
  marque("application (applyResolvedTurn)");
  // V5-20 : après le journal, qui a relevé l'état d'avant : « annuler ce tour » rend aussi ces heures.
  await apprendreDuTour(supabase, ctx, record.detail);
  const { tourDuPj, ...joue } = turn;
  // V4-64 (ADR 0151) : en combat, le tour du personnage est une suite de gestes ; les PNJ ne jouent qu'à sa fin.
  if (tourDuPj) {
    // À 0 PV, la route fait de la phrase un jet contre la mort (une action libre) : une lecture de l'état de jeu, pour une phrase libre seulement.
    const pjATerre = params.choice.kind === "free" && (await getEntityRuntimeState(supabase, params.entityId, params.campaignId)).hp.current <= 0;
    const fin = await finDuTourDuPj(supabase, tourDuPj, { ctx, finDemandee: imposee !== null || (params.choice.kind === "free" && estFinDeTour(params.text)), pjATerre });
    if (!fin) {
      const aRaconter = gesteDeCombat(joue);
      if (aRaconter) await raconterLeCombat(supabase, { campaignId: params.campaignId, enPlus: aRaconter });
      return avecAvant(joue, avantVigilant);
    }
  }
  // ADR 0121 (V3.2-73) : hors d'un tour de combat suivi (un combat qui s'ouvre), la phrase est un tour ; les PNJ jouent ensuite.
  // V3.2-227 : après une embuscade, seuls ceux plus rapides que le personnage jouent avant lui (règles 2024).
  // V4-191 : Vigilant peut d'abord échanger son rang ; les plus rapides attendent sa réponse.
  if (joue.embuscade) {
    const vigilant = await ouvrirQuestionVigilantSolo(supabase, { campaignId: params.campaignId, entityId: params.entityId, callerId: params.callerId });
    if (vigilant) return { ...joue, vigilant };
  }
  // V4-197 (Chaos maîtrisé, esquisse solo A) : deux tirages attendent un choix ; les PNJ jouent après la réponse.
  if (await tirageEnAttenteSolo(supabase, params)) return avecAvant(joue, avantVigilant);
  const pnj = await jouerTourDesPnj(supabase, { campaignId: params.campaignId, callerId: params.callerId, pcEntityId: params.entityId, locale: params.locale, ...(joue.embuscade ? { avantLePjSeulement: true } : {}), aRaconter: gesteDeCombat(joue) });
  marque("tour des PNJ");
  return avecAvant(pnj.length > 0 ? { ...joue, changes: [...joue.changes, ...pnj] } : joue, avantVigilant);
}

/** V4-315 — ce que des brigands exigent se lit tel quel dans le récit de la route. */
const exigence = (texte: string): string => dire({ sorte: "route_imprevu", moyen: { cle: "racket", nom: texte }, texte });

/**
 * V4-313 — le tour a-t-il un geste de combat à raconter ? Un coup, un sort, ou un coup reçu en chemin (rendu ici : le
 * journal ne l'a pas encore). `undefined` : rien, et la plume ne relit pas le journal (QUOTAS).
 */
function gesteDeCombat(joue: Pick<ServerTurnOutcome, "record" | "duMonde">): readonly FaitNarrable[] | undefined {
  const kind = (joue.record.detail.intent as { kind?: unknown } | undefined)?.kind;
  const enChemin = (joue.duMonde?.types ?? []).filter((t) => t.sorte === "coup");
  return enChemin.length > 0 || kind === "weapon_attack" || kind === "weapon_damage" || kind === "cast_spell" ? enChemin : undefined;
}

/** V4-191 : ce que les plus rapides ont fait avant la phrase (question de Vigilant restée sans réponse), dit en premier. */
function avecAvant<T extends { changes: string[] }>(tour: T, avant: readonly string[]): T {
  return avant.length > 0 ? { ...tour, changes: [...avant, ...tour.changes] } : tour;
}

/** V4-114 — le geste imposé du tour, joué (jeton déplacé, À terre) ; `null` si l'ordre laisse le tour libre. */
async function gesteDuTourImpose(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; callerId: string; locale: Locale },
  ctx: CharacterActionContext,
  sous: NonNullable<Awaited<ReturnType<typeof conduiteDuTourDuPj>>>,
) {
  const scene = await getSceneState(supabase, params.campaignId);
  const posees = sous.lu.lignes.filter((l) => l.pos_x !== null && l.pos_y !== null).length;
  const plan = scene && sous.lu.ligne.pos_x !== null && posees >= 2 ? ((await planDeLaPiece(supabase, scene))?.plan ?? null) : null;
  return gesteImposeDuPj(supabase, {
    campaignId: params.campaignId,
    combatId: sous.lu.combatId,
    callerId: params.callerId,
    locale: params.locale,
    nom: ctx.entityName,
    conduite: sous.conduite,
    ligne: sous.lu.ligne,
    lignes: sous.lu.lignes,
    vitesseMetres: feetToPlanMetres(ctx.sheet.speed.value),
    plan,
    ...(scene ? { zones: new Map(scene.present.map((x) => [x.entityId, x.zone] as const)) } : {}),
    // V4-180 : « Lâche » : ses armes et ce qu'il porte à la main.
    tenus: objetsTenus(ctx.inventoryData?.items ?? [], new Set(Object.keys(ctx.weaponByKey).filter((k) => ctx.weaponByKey[k]))).map((i) => ({ id: i.id, nom: itemLabel(i, ctx.ruleNameByKey) })),
  });
}

/**
 * V3.2-274 — la fiche calculée avant la résolution vaut-elle encore pour
 * l'appliquer ? Oui pour une action libre et un test (rien n'est écrit dans ce
 * qu'elle dérive : blocs du personnage, effets qui durent). Non pour un échange
 * (le sac change), un sort (une composante consumée, un effet qui dure posé) ou
 * une attaque d'arme : la fiche se relit, comme avant. Règle 16 : rien de dérivé
 * n'est stocké, la fiche passée ne vit que le temps de la requête.
 */
function ficheEncoreJuste(kind: IntentChoice["kind"]): boolean {
  return kind === "free" || kind === "skill_check" || kind === "ability_check" || kind === "saving_throw";
}

/**
 * V3-B5 — Le pendant « demande posee, puis encaissee » de `playTurn`.
 *
 * `resolveIntentRequest` (turnIntent.ts) rend le meme `ResolvedTurnRecord`
 * qu'`executeIntent` — c'est exactement ce qui permet de rejoindre ici le
 * MEME pipeline (effets, budget, persistance, journal, scene) sans le
 * reecrire. Ce que `playEncashedTurn` ajoute par-dessus est propre a
 * l'encaissement : retrouver la phrase d'origine et le genre d'intention
 * dans le fait resolu (la demande, elle, ne les portait que le temps d'etre
 * en attente), et rendre `chained` — la demande de degats posee a la suite
 * d'une attaque qui a touche, que l'ecran doit maintenant montrer.
 */
/** Ce qu'un encaissement rend : le tour joué, une fenêtre de réaction ouverte (V3.1-216), ou un refus. */
export type EncashedTurn = (ServerTurnOutcome & { chained: PendingRequest | null }) | { window: string } | { error: ResolveIntentErrorReason };

export async function playEncashedTurn(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string;
    callerId: string;
    locale: Locale;
    natural: number;
    origin: "volet" | "a_la_main";
  }
): Promise<EncashedTurn> {
  const avant = [...(await tirageSansReponseSolo(supabase, params)), ...(await vigilantSansReponse(supabase, params))];
  const outcome = await resolveIntentRequest(supabase, params);
  if ("error" in outcome || "window" in outcome) return outcome;
  return finishEncashedTurn(supabase, params, outcome, [], avant);
}

/**
 * V3-B5 Phase 2 — « un bouton de sa fiche : le modificateur est connu, il
 * s'ajoute au clic. » Meme demande, meme pipeline que `playEncashedTurn` —
 * seule differe la SOURCE du naturel : `resolveIntentRequestFromRoll`
 * (turnIntent.ts) le tire elle-meme, cote serveur, au lieu de le recevoir
 * du client. Rien d'autre ne change, d'ou la meme fonction de fin
 * (`finishEncashedTurn`) que le chemin « annonce a la main »/« volet ».
 */
export async function playEncashedTurnFromRoll(
  supabase: TypedClient,
  /** V4-119 : `offrirInspiration`, la pastille du jet propose la relance par l'Inspiration héroïque (esquisse B). */
  params: { entityId: string; campaignId: string; callerId: string; locale: Locale; offrirInspiration?: boolean }
): Promise<EncashedTurn | InspirationOffer> {
  const avant = [...(await tirageSansReponseSolo(supabase, params)), ...(await vigilantSansReponse(supabase, params))];
  const outcome = params.offrirInspiration ? await resolveIntentRequestFromRollOrOffer(supabase, params) : await resolveIntentRequestFromRoll(supabase, params);
  if ("error" in outcome || "window" in outcome || "inspiration" in outcome) return outcome;
  return finishEncashedTurn(supabase, params, outcome, [], avant);
}

/**
 * V4-119 (esquisse B) — « Relancer » ou « Garder » après l'offre d'Inspiration
 * héroïque : le jet tranché, le tour se joue comme un encaissement ordinaire
 * (une réaction peut encore ouvrir sa fenêtre).
 */
export async function playHeroicInspirationDecision(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; callerId: string; locale: Locale; relancer: boolean }
): Promise<EncashedTurn | { error: "no_inspiration" }> {
  const outcome = await decideHeroicInspiration(supabase, params);
  if ("error" in outcome || "window" in outcome) return outcome;
  return finishEncashedTurn(supabase, params, outcome, []);
}

/**
 * V3.1-216 — le tour solo repris après une fenêtre de réaction : même
 * pipeline que l'encaissement ordinaire, avec le jet déjà modifié (aucun dé
 * relancé) et les réactions jouées, que le budget de la scène décompte.
 */
export async function playResumedSoloTurn(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string;
    callerId: string;
    locale: Locale;
    origin: RollOrigin;
    preset: { natural: number | null; total: number; extras?: { damageType: string; total: number }[] };
    /** Qui a joué une réaction : une par acteur, décomptée de son budget de scène. */
    reactors: readonly string[];
    /** V4-137 : ce que les activations enchaînées des réactions ont fait (À terre de la Frappe occulte). */
    faits?: readonly string[];
  }
): Promise<EncashedTurn> {
  const outcome = await resumeIntentRequest(supabase, params);
  if ("error" in outcome || "window" in outcome) return outcome;
  return finishEncashedTurn(supabase, params, outcome, params.reactors, params.faits ?? []);
}

async function finishEncashedTurn(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; callerId: string; locale: Locale },
  outcome: { record: ResolvedTurnRecord; chained: PendingRequest | null; ctx?: CharacterActionContext; frappes?: PendingRequest; moine?: PendingRequest },
  reactors: readonly string[],
  /** V4-137 : les faits joués par la fenêtre de réaction, dits avec ceux du geste. */
  faitsDeLaFenetre: readonly string[] = []
): Promise<ServerTurnOutcome & { chained: PendingRequest | null }> {
  const intent = outcome.record.detail.intent as { text: string; kind: PendingRequestKind };
  // Les degats chaines par une attaque qui a touche ne sont pas une action
  // a part : ils ne rouvrent pas le tour, ne depensent rien, ne font pas
  // avancer l'horloge une seconde fois pour le meme coup. `choiceKind: null`
  // porte exactement cette distinction jusque dans `applyResolvedTurn`.
  // V3.2-68 : le jet d'initiative non plus — il ouvre le combat, l'attaque qui suit ouvrira le tour.
  const choiceKind: IntentChoice["kind"] | null = intent.kind === "weapon_damage" || intent.kind === "initiative" ? null : intent.kind;

  const turn = await applyResolvedTurn(
    supabase,
    { entityId: params.entityId, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: intent.text, choiceKind, reactors },
    outcome.record,
    // V3.2-274 : la fiche lue par la résolution ; elle n'a rien écrit dans ce qu'elle dérive.
    outcome.ctx
  );
  if (outcome.ctx) await apprendreDuTour(supabase, outcome.ctx, outcome.record.detail);
  const { tourDuPj, ...lu } = turn;
  // V4-125 : les Frappes malicieuses, une fois les dégâts écrits (Assommer prend fin aux dégâts : ceux du coup n'y comptent pas).
  const faitsDesFrappes = outcome.frappes && outcome.ctx ? await jouerFrappes(supabase, { ctx: outcome.ctx, pending: outcome.frappes, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale }) : [];
  // V4-172 : les techniques du moine, une fois les dégâts écrits (le coup a porté).
  const faitsDuMoine = outcome.moine && outcome.ctx ? await jouerTechniquesDuMoine(supabase, { ctx: outcome.ctx, pending: outcome.moine, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale }) : [];
  const ajouts = [...faitsDeLaFenetre, ...faitsDesFrappes, ...faitsDuMoine];
  const joue = { ...lu, changes: [...lu.changes, ...ajouts], ...(ajouts.length > 0 ? { duMonde: { ...lu.duMonde, faits: [...(lu.duMonde?.faits ?? []), ...ajouts], types: lu.duMonde?.types ?? [] } } : {}) };
  const pnjParams = { campaignId: params.campaignId, callerId: params.callerId, pcEntityId: params.entityId, locale: params.locale };
  if (intent.kind === "initiative") {
    // V4-191 (esquisse S-B) : Vigilant peut d'abord échanger son rang ; les plus rapides attendent sa réponse.
    const vigilant = await ouvrirQuestionVigilantSolo(supabase, { campaignId: params.campaignId, entityId: params.entityId, callerId: params.callerId });
    if (vigilant) return { ...joue, vigilant, chained: outcome.chained };
    // V3.2-68 (règles 2024) : l'ordre connu, ceux qui sont plus rapides que le personnage jouent avant son attaque.
    const avant = await jouerTourDesPnj(supabase, { ...pnjParams, avantLePjSeulement: true });
    const chained = outcome.chained ? await attaqueEncorePossible(supabase, params, outcome.chained) : null;
    return { ...joue, changes: [...joue.changes, ...avant], chained };
  }
  // Des dégâts encore à lancer : le geste n'est pas fini.
  if (outcome.chained !== null) return { ...joue, chained: outcome.chained };
  // V4-64 (ADR 0151) : le geste fini, le tour du personnage continue-t-il ? Après des dégâts chaînés (aucune
  // dépense), son compte se relit. Hors combat suivi (`null`), le tour est fini, comme avant.
  const tour: TourDuPj | null = tourDuPj ?? (choiceKind === null ? await relireTourDuPj(supabase, params) : null);
  if (tour) {
    const fin = await finDuTourDuPj(supabase, tour, { ctx: outcome.ctx ?? (() => resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale)), finDemandee: false });
    if (!fin) {
      const aRaconter = gesteDeCombat(joue);
      if (aRaconter) await raconterLeCombat(supabase, { campaignId: params.campaignId, enPlus: aRaconter });
      return { ...joue, chained: null };
    }
  }
  // V4-197 (Chaos maîtrisé, esquisse solo A) : deux tirages attendent un choix ; les PNJ jouent après la réponse.
  if (await tirageEnAttenteSolo(supabase, params)) return { ...joue, chained: null };
  // ADR 0121 (V3.2-73) : le tour du personnage fini, les PNJ du combat jouent le leur.
  const pnj = await jouerTourDesPnj(supabase, { ...pnjParams, aRaconter: gesteDeCombat(joue) });
  return { ...joue, changes: [...joue.changes, ...pnj], chained: null };
}

/**
 * V4-191 — la question de Vigilant laissée sans réponse quand le jet suivant
 * se lance : le personnage garde son rang, et les plus rapides jouent avant le
 * jet, comme sans le don. Une lecture (la scène) quand rien n'attend.
 */
async function vigilantSansReponse(supabase: TypedClient, params: { entityId: string; campaignId: string; callerId: string; locale: Locale }): Promise<string[]> {
  if (!(await vigilantEnAttenteSolo(supabase, params.campaignId))) return [];
  const garde = await trancherVigilantSolo(supabase, { campaignId: params.campaignId, entityId: params.entityId, callerId: params.callerId, allieId: null });
  const pnj = await jouerTourDesPnj(supabase, { campaignId: params.campaignId, callerId: params.callerId, pcEntityId: params.entityId, locale: params.locale, avantLePjSeulement: true });
  return [...(garde.ok ? garde.faits : []), ...pnj];
}

/**
 * V4-191 (esquisse S-B) — la réponse à la question de Vigilant : échanger avec
 * `allieId`, ou garder (`null`). Puis les plus rapides jouent (l'ordre relu après
 * l'échange), et l'attaque annoncée reste à lancer si elle est encore possible.
 */
export async function repondreVigilantSolo(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; callerId: string; locale: Locale; allieId: string | null }
): Promise<{ ok: true; faits: string[]; chained: PendingRequest | null } | { ok: false; reason: "plus_en_attente" | RefusVigilant }> {
  if (!(await vigilantEnAttenteSolo(supabase, params.campaignId))) return { ok: false, reason: "plus_en_attente" };
  const r = await trancherVigilantSolo(supabase, params);
  if (!r.ok) return r;
  const pnj = await jouerTourDesPnj(supabase, { campaignId: params.campaignId, callerId: params.callerId, pcEntityId: params.entityId, locale: params.locale, avantLePjSeulement: true });
  const etat = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const chained = etat.pending_request ? await attaqueEncorePossible(supabase, params, etat.pending_request) : null;
  return { ok: true, faits: [...r.faits, ...pnj], chained };
}

/** V5-41 — « Remonter le temps » : le combat revient, et le personnage a son tour devant lui. */
async function leRoundRevient(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; params: { entityId: string; campaignId: string; callerId: string }; record: ResolvedTurnRecord; scene: SceneState }
): Promise<ServerTurnOutcome & { tourDuPj?: TourDuPj }> {
  const { ctx, params, record } = p;
  const revenu = await reprendreLeRound(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, scene: p.scene, eventId: record.eventId });
  const faits = revenu?.faits ?? ["Le round n'a pas pu revenir : ne raconte aucun retour en arrière."];
  const lu = await lireTourDuPj(supabase, params);
  return {
    record: { kind: record.kind, facts: record.facts, eventId: record.eventId, detail: record.detail },
    changes: faits,
    hints: [],
    ignored: [],
    time: (revenu?.scene ?? p.scene).time,
    actorHpMax: ctx.sheet.hitPoints.max,
    narration: null,
    duMonde: { faits, types: faitsRecueillis() },
    ...(revenu ? { sceneARelire: true as const } : {}),
    ...(lu ? { tourDuPj: { budget: lu.budget, lignes: lu.lignes, ligneId: lu.ligne.id } } : {}),
  };
}

/** V4-64 — le compte du tour du personnage relu (après des dégâts chaînés), seulement si un geste y a été joué. */
async function relireTourDuPj(supabase: TypedClient, params: { entityId: string; campaignId: string }): Promise<TourDuPj | null> {
  const lu = await lireTourDuPj(supabase, params);
  if (!lu || lu.budget.at !== lu.stamp || (lu.budget.gestures ?? 0) === 0) return null;
  return { budget: lu.budget, lignes: lu.lignes, ligneId: lu.ligne.id };
}

/**
 * V3.2-68 — après les PNJ plus rapides : le personnage à terre, ou un combat
 * déjà fini (tous en fuite), ne porte plus l'attaque annoncée ; la demande
 * tombe, journalisée. Deux lectures (l'état de jeu, la scène).
 */
async function attaqueEncorePossible(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string },
  suite: PendingRequest
): Promise<PendingRequest | null> {
  const [etat, scene] = await Promise.all([getEntityRuntimeState(supabase, params.entityId, params.campaignId), getSceneState(supabase, params.campaignId)]);
  if (etat.hp.current > 0 && scene?.activeCombatId) return suite;
  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: { pending_request: null },
    note: `Demande abandonnée : « ${suite.what} » — ${etat.hp.current > 0 ? "le combat est fini" : "le personnage est à terre"}`,
    sessionId,
    actor: "system",
  });
  return null;
}

/** V4-303 : tout ce que le tour dit passe par un recueil, qui en garde les faits typés. */
const applyResolvedTurn: typeof appliquerLeTour = (...p) => recueillir(() => appliquerLeTour(...p));

async function appliquerLeTour(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string;
    callerId: string;
    locale: Locale;
    text: string;
    /** `null` pour une resolution chainee (degats d'une attaque deja payee) : aucune depense, aucune ouverture de tour. */
    choiceKind: IntentChoice["kind"] | null;
    /** V3.1-216 : qui a joué une réaction sur ce jet ; décomptée du budget de scène APRÈS l'ouverture du tour, sinon elle serait effacée. */
    reactors?: readonly string[];
  },
  record: ResolvedTurnRecord,
  /**
   * V3.2-274 : la fiche déjà calculée par l'appelant, quand rien n'a changé
   * depuis ce qu'elle dérive ; relue sinon. Passée telle quelle aux repos du
   * récit : entre ici et eux, le tour n'écrit que l'état de jeu (PV, états),
   * la scène et le sac (repas, vols), jamais les blocs ni les effets qui
   * durent que la fiche lit pour un repos.
   */
  ctxDonne?: CharacterActionContext
): Promise<ServerTurnOutcome & { tourDuPj?: TourDuPj }> {
  // V3.2-246 : le détail de l'application, sous CREADONJON_MESURE=1 seulement.
  const marque = chronometre("application");
  const ctx = ctxDonne ?? (await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale));
  marque("contexte du personnage");
  if (!ctx) throw new Error(`Entite introuvable pour appliquer un tour deja resolu : ${params.entityId}`);

  // 1. Le tour s'ouvre : budget neuf, et la depense de CETTE action — sauf
  //    resolution chainee, qui poursuit le tour deja ouvert par l'attaque.
  const sceneLue = await getSceneState(supabase, params.campaignId);
  // V5-65 : une partie commencée dans la rue avant que la ville y réponde ; rien n'est lu quand la scène la porte déjà.
  const sceneBefore = sceneLue && (await avecSaVille(supabase, { scene: sceneLue, worldId: ctx.worldId, campaignId: params.campaignId }));
  // V5-41 : le combat revient au tour précédent ; rien d'autre ne se joue, et ce tour-là reste au personnage.
  if (record.detail.rewind && sceneBefore) return leRoundRevient(supabase, { ctx, params, record, scene: sceneBefore });
  // V4-64 (ADR 0151) : en combat, le geste se paie sur le compte du tour du personnage (le budget de la table) ;
  // le budget de scène (sa réaction) ne repart neuf qu'avec un tour neuf, pas à chaque phrase.
  // V4-66 : Esquiver, Se désengager, Foncer, Aider — une phrase libre en combat, jouée sans modèle sur le même compte.
  // V4-68 : empoigner, pousser, se dégager, se relever, lâcher prise — même compte, les dés au serveur (`lutteSolo`).
  // V4-123 : un ordre à une créature convoquée ne coûte rien ; le tour continue.
  const ordre = sceneBefore?.activeCombatId && params.choiceKind === "free" ? await donnerOrdreSolo(supabase, { campaignId: params.campaignId, entityId: params.entityId, text: params.text, scene: sceneBefore, ctx, callerId: params.callerId }) : null;
  const lutteSeule = ordre ? null : sceneBefore?.activeCombatId && params.choiceKind === "free" ? await jouerLutteSolo(supabase, { campaignId: params.campaignId, entityId: params.entityId, callerId: params.callerId, text: params.text, scene: sceneBefore, ctx }) : null;
  // V4-188 (esquisse A) : monter, mettre pied à terre, l'ordre à une monture contrôlée — même compte de tour, aucun modèle.
  const selle = ordre || lutteSeule ? null : sceneBefore?.activeCombatId && params.choiceKind === "free" ? await jouerSelleSolo(supabase, { campaignId: params.campaignId, entityId: params.entityId, callerId: params.callerId, text: params.text, scene: sceneBefore, ctx }) : null;
  const lutte: (LutteJouee | (SelleJouee & { zone?: undefined })) | null = lutteSeule ?? selle;
  // V4-130 : entrer en Rage ou la prolonger, par la phrase ; l'action Bonus se paie par l'activation de la fiche.
  const rage = ordre || lutte ? null : sceneBefore?.activeCombatId && params.choiceKind === "free" ? await rageSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text }) : null;
  // V4-134 : Source de magie par la phrase (convertir un emplacement, sans action ; en créer un, action Bonus en combat). Hors combat, le fait seul.
  const source =
    ordre || lutte || rage || params.choiceKind !== "free"
      ? null
      : await sourceDeMagieSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, text: params.text, enCombat: Boolean(sceneBefore?.activeCombatId) });
  const sourceEnCombat = source?.geste ? { geste: source.geste, fait: source.fait, aide: null } : null;
  // V4-167 : la Forme sauvage par la phrase (prendre une forme, la quitter, Regain sauvage) ; hors combat, le fait seul.
  const druide =
    ordre || lutte || rage || source || params.choiceKind !== "free"
      ? null
      : await druideSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text, enCombat: Boolean(sceneBefore?.activeCombatId) });
  const druideEnCombat = druide?.geste ? { geste: druide.geste, fait: druide.fait, aide: null } : null;
  // V4-172 : Patience défensive, Porté par le vent, Plénitude physique, la fin de la Paume vibratoire ; hors combat, le fait seul.
  const moineLibre =
    ordre || lutte || rage || source || druide || params.choiceKind !== "free"
      ? null
      : await moineSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text, enCombat: Boolean(sceneBefore?.activeCombatId) });
  const moineEnCombat = moineLibre?.geste ? { geste: moineLibre.geste, fait: moineLibre.fait, aide: null } : null;
  // V4-191 : le Conduit divin du paladin par la phrase (Perception divine, aussi hors combat ; Abjuration d'ennemis).
  const paladin =
    ordre || lutte || rage || source || druide || moineLibre || params.choiceKind !== "free"
      ? null
      : ((await paladinSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text, scene: sceneBefore })) ??
        // V4-197 : sinon une aptitude de sous-classe nommée en entier (Vœu de gloire, Châtiment d'exaltation et son partage).
        (await aptitudeParLaPhraseSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text, enCombat: Boolean(sceneBefore?.activeCombatId) })));
  const paladinEnCombat = paladin?.geste ? { geste: paladin.geste, fait: paladin.fait, aide: null } : null;
  // V4-171 : le Conduit divin du clerc par la phrase (Renvoi, Étincelle divine, Survivance), en combat.
  const clerc =
    ordre || lutte || rage || source || druide || moineLibre || paladin || params.choiceKind !== "free" || !sceneBefore?.activeCombatId
      ? null
      : await clercSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text, enCombat: true });
  const clercEnCombat = clerc?.geste ? { geste: clerc.geste, fait: clerc.fait, aide: null } : null;
  // V4-173 : le rôdeur par la phrase (Voile de la nature, Infatigable) ; hors combat, le fait seul.
  const rodeur =
    ordre || lutte || rage || source || druide || moineLibre || clerc || paladin || params.choiceKind !== "free"
      ? null
      : await rodeurSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text, enCombat: Boolean(sceneBefore?.activeCombatId) });
  const rodeurEnCombat = rodeur?.geste ? { geste: rodeur.geste, fait: rodeur.fait, aide: null } : null;
  // V4-137 : l'arme de pacte par la phrase (« j'invoque une épée longue de pacte ») ; action Bonus en combat, le fait seul hors combat.
  const pacte =
    ordre || lutte || rage || source || druide || moineLibre || clerc || paladin || rodeur || params.choiceKind !== "free"
      ? null
      : await pacteDeLaLameSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text, enCombat: Boolean(sceneBefore?.activeCombatId) });
  const pacteEnCombat = pacte?.geste ? { geste: pacte.geste, fait: pacte.fait, aide: null } : null;
  // V4-138 : « mon familier attaque le garde » (Pacte de la chaîne) : une attaque cédée, ou l'action Bonus (Engagement).
  const familierPacte =
    ordre || lutte || rage || source || druide || moineLibre || clerc || paladin || rodeur || pacte || params.choiceKind !== "free" || !sceneBefore?.activeCombatId
      ? null
      : await familierDuPacteSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text, scene: sceneBefore });
  // V4-138 : la Perception transférée (« je regarde par les yeux de mon familier ») ; action Bonus en combat, le fait seul hors combat.
  const perception =
    ordre || lutte || rage || source || druide || moineLibre || clerc || paladin || rodeur || pacte || familierPacte || params.choiceKind !== "free"
      ? null
      : await perceptionTransfereeSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text, scene: sceneBefore });
  const perceptionEnCombat = perception?.geste ? { geste: perception.geste, fait: perception.fait, aide: null } : null;
  // V4-138 : la page des noms du Présent des sauveurs (« j'inscris le nom de Brann dans mon grimoire ») ; aucun geste du tour.
  const pageDesNoms =
    ordre || lutte || rage || source || druide || moineLibre || clerc || paladin || rodeur || pacte || familierPacte || perception || params.choiceKind !== "free"
      ? null
      : await pageDesNomsSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, text: params.text });
  const pageDesNomsEnCombat = pageDesNoms?.geste ? { geste: pageDesNoms.geste, fait: pageDesNoms.fait, aide: null } : null;
  // V4-187 : « je tourne le vent vers l'ogre » (Bourrasque) ; action Bonus en combat.
  const vent =
    ordre || lutte || rage || source || druide || moineLibre || clerc || paladin || rodeur || pacte || familierPacte || perception || pageDesNoms || params.choiceKind !== "free"
      ? null
      : await tournerLeVentSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, text: params.text, scene: sceneBefore });
  const ventEnCombat = vent?.geste ? { geste: vent.geste, fait: vent.fait, aide: null } : null;
  // V4-187 : « j'allume ma torche », « je souffle la bougie », « je baisse le capuchon » ; action Bonus en combat, le fait seul hors combat.
  const lumiere =
    ordre || lutte || rage || source || druide || moineLibre || clerc || paladin || rodeur || pacte || familierPacte || perception || pageDesNoms || vent || params.choiceKind !== "free"
      ? null
      : await lumiereSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, text: params.text, scene: sceneBefore });
  const lumiereEnCombat = lumiere?.geste ? { geste: lumiere.geste, fait: lumiere.fait, aide: null } : null;
  // V4-94 : enduire une arme, boire une dose, recueillir le poison d'une créature ; hors combat, le fait seul.
  let substancePrise: AfflictionJouee | null = null;
  const poison =
    ordre || lutte || rage || source || druide || moineLibre || clerc || paladin || rodeur || pacte || familierPacte || perception || pageDesNoms || vent || lumiere || params.choiceKind !== "free"
      ? null
      : // V4-218 : une substance d'abord (« je fume de l'opium ») ; « je bois la dose » de poison reste à V4-94.
        ((substancePrise = await prendreUneSubstanceSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, text: params.text, enCombat: Boolean(sceneBefore?.activeCombatId) })) ??
        (await afflictionsSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, text: params.text, enCombat: Boolean(sceneBefore?.activeCombatId) })));
  const poisonEnCombat = poison?.geste ? { geste: poison.geste, fait: poison.fait, aide: null } : null;
  // V4-132 : lancer ou poser un objet par la phrase (fiole d'acide, chausse-trappes), en combat ; le poison est à V4-94, plus haut.
  const objetJete =
    ordre || lutte || rage || source || druide || moineLibre || clerc || paladin || rodeur || pacte || familierPacte || perception || pageDesNoms || poison || params.choiceKind !== "free" || !sceneBefore?.activeCombatId
      ? null
      : await objetJeteSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text, enCombat: true });
  const objetEnCombat = objetJete?.geste ? { geste: objetJete.geste, fait: objetJete.fait, aide: null } : null;
  // V4-113 (C12) : « je me téléporte près de… / loin » — la place choisie par le moteur, écrite par l'activation de la fiche.
  // V4-197 (Ténèbres de l'Artiste des ombres) : « je déplace mes ténèbres près du gobelin », son objet de sort dans son pas.
  const objetBouge =
    ordre || lutte || rage || sourceEnCombat || druideEnCombat || moineLibre || clerc || paladin || rodeurEnCombat || pacteEnCombat || familierPacte || perception || pageDesNoms || vent || lumiere || poison || objetJete || params.choiceKind !== "free" || !sceneBefore?.activeCombatId
      ? null
      : await deplacerSonObjetSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text, scene: sceneBefore });
  const objetBougeEnCombat = objetBouge?.geste ? { geste: objetBouge.geste, fait: objetBouge.fait, aide: null } : null;
  const teleport = ordre || lutte || rage || sourceEnCombat || druideEnCombat || moineLibre || clerc || paladin || rodeurEnCombat || pacteEnCombat || familierPacte || perception || pageDesNoms || vent || lumiere || poison || objetJete || objetBouge ? null : sceneBefore?.activeCombatId && params.choiceKind === "free" ? await teleportationSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text, scene: sceneBefore }) : null;
  const commune =
    ordre ?? lutte ?? rage ?? sourceEnCombat ?? druideEnCombat ?? moineEnCombat ?? clercEnCombat ?? paladinEnCombat ?? rodeurEnCombat ?? pacteEnCombat ?? familierPacte ?? perceptionEnCombat ?? pageDesNomsEnCombat ?? ventEnCombat ?? lumiereEnCombat ?? poisonEnCombat ?? objetEnCombat ?? objetBougeEnCombat ?? teleport ?? (sceneBefore?.activeCombatId && params.choiceKind === "free"
      ? await jouerActionCommuneSolo(supabase, {
          campaignId: params.campaignId,
          entityId: params.entityId,
          callerId: params.callerId,
          text: params.text,
          scene: sceneBefore,
          vitesseMetres: feetToPlanMetres(ctx.sheet.speed.value),
          enBonusPermis: ctx.sheet.bonusActionOptions,
          attacksPerAction: ctx.sheet.attacksPerAction,
          ...(ctx.sheet.actionEnPlusLimitee ? { actionLimitee: true } : {}),
        })
      : null);
  // V4-90 : l'interaction gratuite avec un objet (« je dégaine ») ; la seconde du tour prend l'action.
  const interaction = !commune && sceneBefore?.activeCombatId && params.choiceKind === "free" ? await interactionSolo(supabase, { campaignId: params.campaignId, entityId: params.entityId, text: params.text }) : null;
  // V4-184 : « je secoue Brann » — réveiller un allié endormi par un souffle, de son action.
  const reveil = !commune && !interaction && sceneBefore?.activeCombatId && params.choiceKind === "free" ? await reveilSolo(supabase, { campaignId: params.campaignId, entityId: params.entityId, callerId: params.callerId, text: params.text }) : null;
  // V4-67 : Se tenir prêt — une phrase libre en combat, lue par le lexique ; l'action se paie, la préparation va dans la scène.
  const prete =
    !commune && !interaction && !reveil && sceneBefore?.activeCombatId && params.choiceKind === "free"
      ? await preparerSolo(supabase, { campaignId: params.campaignId, entityId: params.entityId, callerId: params.callerId, text: params.text, scene: sceneBefore, ctx, locale: params.locale })
      : null;
  // V4-172 : la frappe à mains nues du moine en action Bonus, ou du Déluge de coups (ouvert ici par la fiche, puis compté).
  const frappeDuMoine = sceneBefore?.activeCombatId && params.choiceKind === "weapon_attack" ? (record.detail.intent as { monk_strike?: FrappeDuMoine } | undefined)?.monk_strike : undefined;
  const payeDuMoine = frappeDuMoine && !commune && !prete ? await payerLaFrappeDuMoine(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, frappe: frappeDuMoine }) : null;
  // V4-195 (Repli expéditif) : le mouvement qu'un sort accorde à son lanceur (la Pointe au lancer) s'ajoute au compte du tour.
  const pointeDuSort = params.choiceKind === "cast_spell"
    ? record.effects.flatMap((e) => (e.action === "grant_budget" && e.kind === "movement" && e.who === params.entityId && e.amount > 0 ? [{ kind: "movement" as const, amount: e.amount }] : []))
    : [];
  const geste = commune
    ? commune.geste
    : interaction
      ? interaction.geste
      : reveil
      ? reveil.geste
      : prete
      ? prete.geste
      : sceneBefore?.activeCombatId && params.choiceKind !== null
      ? await depenserGesteSolo(supabase, { campaignId: params.campaignId, entityId: params.entityId, cout: payeDuMoine?.cout ?? (await avecLaConcentration(supabase, coutDuGesteSolo(params.choiceKind, record.detail, ctx), ctx, params.campaignId)), attacksPerAction: attaquesDuGesteSolo(params.choiceKind, record.detail, ctx), effets: ctx.activeEffects.map(briquesDeLEffet), callerId: params.callerId, ...(pointeDuSort.length > 0 ? { accorde: pointeDuSort } : {}) })
      : null;
  const tourDuPj: TourDuPj | undefined = geste ? { budget: geste.budget, lignes: geste.lu.lignes, ligneId: geste.lu.ligne.id } : undefined;
  let scene = sceneBefore ? (params.choiceKind === null || (geste && !geste.neuf) ? sceneBefore : startTurn(sceneBefore, params.entityId, ctx.sheet.speed.value)) : null;
  if (scene && ordre) scene = { ...scene, convoques: ordre.convoques };
  // V4-66 : l'allié aidé aura l'avantage à sa prochaine attaque (le tour des PNJ le consomme).
  const aide = commune && "aide" in commune ? commune.aide : null;
  if (scene && aide && !scene.aideRecue?.includes(aide)) scene = { ...scene, aideRecue: [...(scene.aideRecue ?? []), aide] };
  // V4-68 : repoussé hors de son contact, sans plan : la zone de la cible change.
  // V4-119 : de même pour la cible de la botte Poussée.
  const zoneForcee = lutte?.zone ?? record.zoneForcee;
  if (scene && zoneForcee) scene = { ...scene, present: scene.present.map((p) => (p.entityId === zoneForcee.entityId ? { ...p, zone: zoneForcee.zone } : p)) };
  if (scene && prete) scene = { ...scene, actionsPreparees: prete.scene.actionsPreparees };
  // V4-113 : après une téléportation, les zones vis-à-vis du personnage.
  // V4-113 : de même après un sort qui pousse (Vague tonnante) ou téléporte (Foulée brumeuse).
  // V4-197 (Foulée d'ombre) : de même après une aptitude de sous-classe qui téléporte.
  const zonesTp = teleport?.zones ?? paladin?.zones ?? record.zonesForcees;
  if (scene && zonesTp && Object.keys(zonesTp).length > 0) scene = { ...scene, present: scene.present.map((p) => (zonesTp[p.entityId] ? { ...p, zone: zonesTp[p.entityId]! } : p)) };

  // 2. Ce que ce fait reveille. Les tests et sauvegardes ont deja fait
  //    partir les leurs (`checkRolls`), qui nous les rend desormais ; une
  //    ATTAQUE, elle, n'avait aucun appelant avant ce ticket — il lui
  //    manquait la CA de la cible, que la barre d'intention fournit enfin.
  const effects: ResolvedEffect[] = [];
  // Le champ stocke s'appelle `critical`, jamais `isCritical` — c'est le nom
  // que `payload.attack` porte reellement (turnIntent.ts, executeIntent ET
  // resolveIntentRequest). Corrige ici (defaut trouve en ecrivant V3-B5) :
  // l'ancien cast lisait `isCritical`, un champ absent du payload reel — un
  // critique n'a donc jamais declenche `eventsForAttack` correctement.
  // `critical_fail` (V3.1-105, verdict 2024) : un 1 naturel rate quelle que
  // soit la CA ; absent des tours journalises avant, lu comme faux.
  const attackDetail = record.detail.attack as { total: number; critical: boolean; critical_fail?: boolean } | undefined;
  const attack: Pick<AttackRollResult, "total" | "isCritical" | "isCriticalFail"> | undefined = attackDetail
    ? { total: attackDetail.total, isCritical: attackDetail.critical, isCriticalFail: attackDetail.critical_fail === true }
    : undefined;
  const targetId = (record.detail.intent as { target_id?: string | null } | undefined)?.target_id ?? null;
  const ac = record.detail.ac as number | null | undefined;
  // V3.2-213 : un sort dit le type de ses dégâts (`damage_type`) ; la cible y oppose ses défenses.
  const damage = record.detail.damage as { total: number; damage_type?: string; knock_out?: boolean } | null | undefined;

  // Les degats d'un coup porte sont le premier effet du tour, et le plus
  // simple : ils ne viennent d'aucun declencheur, ils viennent du coup.
  // C'est precisement ce que B1 avait laisse de cote (« appliquer est
  // V3-B2 ») et l'exemple que le ticket dessine — « Gobelin 2 : 7 → −1 PV ».
  // ADR 0121 : en combat, une cible visée comme présent de la scène (`entity:<id>`, l'attaque qui a ouvert le
  // combat) est désormais un participant ; ses PV vivent sur sa ligne, sous la clé `participant:<id>`.
  // V3.2-97 : toute clé `entity:` du tour (la cible, chaque présent d'une zone) devient sa ligne de combat. La scène
  // est lue après `executeIntent` : un combat que ce tour vient d'ouvrir y figure déjà.
  const combatDuTour = sceneBefore?.activeCombatId ?? null;
  const lignesDuCombat = combatDuTour && [targetId, ...record.effects.map((e) => ("who" in e ? e.who : null))].some((k) => k?.startsWith("entity:"))
    ? await listCombatParticipants(supabase, combatDuTour)
    : [];
  const enLigne = (cle: string): string => {
    if (!cle.startsWith("entity:")) return cle;
    const ligne = lignesDuCombat.find((p) => p.entity_id === cle.slice("entity:".length));
    return ligne ? `participant:${ligne.id}` : cle;
  };
  const cleCible = targetId === null ? null : enLigne(targetId);
  if (damage && cleCible) {
    effects.push({ action: "deal_damage", who: cleCible, amount: damage.total, ...(typeof damage.damage_type === "string" ? { damage_type: damage.damage_type } : {}), ...(damage.knock_out === true ? { knock_out: true } : {}) });
  }
  // V3.2-96 : les effets du tour (soins, états, dégâts d'une zone) suivent la même clé que les dégâts.
  // La Pointe d'un sort est déjà sur le compte du tour (ci-dessus) : elle ne repasse pas par le budget de la scène.
  effects.push(...record.effects.filter((e) => !(geste && pointeDuSort.length > 0 && e.action === "grant_budget" && e.kind === "movement" && e.who === params.entityId)).map((e) => ("who" in e ? { ...e, who: enLigne(e.who) } : e)));
  // V4-179 (esquisse A) : un pan de mur visé (la barre l'a nommé « Mur de pierre, pan 3 ») : les dégâts vont au pan
  // (immunités et vulnérabilités du mur), jamais aux PV de l'objet du sort. Lu seulement pour une telle cible.
  let phraseDuPan: string | null = null;
  const libelleCible = (record.detail.intent as { target_label?: string | null } | undefined)?.target_label ?? null;
  if (combatDuTour && cleCible?.startsWith("participant:") && libelleCible && /, (?:pan \d+|couche [^,]+)$/.test(libelleCible)) {
    const lignes = lignesDuCombat.length > 0 ? lignesDuCombat : await listCombatParticipants(supabase, combatDuTour);
    const objet = lignes.find((l) => `participant:${l.id}` === cleCible);
    const moi = lignes.find((l) => l.entity_id === params.entityId);
    const depuis = moi ? posOf(moi) : null;
    const pan = objet && depuis && estObjetDeSort(objet) ? await lirePanVise(supabase, { campaignId: params.campaignId, combatId: combatDuTour, lignes, pcEntityIds: new Set([params.entityId]), callerIsGm: true, objet, rang: { depuis } }) : null;
    if (pan) {
      const coups = effects.flatMap((e) => (e.action === "deal_damage" && e.who === cleCible ? [{ montant: e.amount, ...(e.damage_type ? { type: e.damage_type } : {}) }] : []));
      if (coups.length > 0) phraseDuPan = await frapperLePanVise(supabase, { campaignId: params.campaignId, pan, coup: { degats: coups }, callerIsGm: true, tomber: { combatId: combatDuTour, lignes, pcEntityIds: new Set([params.entityId]) } });
      effects.splice(0, effects.length, ...effects.filter((e) => !("who" in e) || e.who !== cleCible));
    }
  }
  // V4-133 : la Faveur d'attaque irrésistible : les dégâts physiques du personnage sur sa cible ignorent la Résistance.
  if (cleCible && donPris(ctx.characterData.choices, FAVEUR_IRRESISTIBLE)) effects.splice(0, effects.length, ...surmonterLesResistances(effects, cleCible));

  if (attack && typeof ac === "number" && targetId) {
    // Les trois faces de l'echange partent, pas seulement la premiere :
    // `attack_hit` pour l'attaquant, `damage_dealt` et `damage_taken` pour
    // chacun des deux. Une regle peut s'accrocher a n'importe laquelle.
    const fired = eventsForAttack({
      attacker: params.entityId,
      target: targetId,
      // `eventsForAttack` ne lit que `total`, `isCritical` et `isCriticalFail` du jet ; le
      // reste (trace, AST) n'a pas traverse le journal, et n'a pas a l'etre.
      result: attack as AttackRollResult,
      ac,
      damage: damage?.total,
    });
    // V3.1-105 : le meme moteur que la table (`targetedRoll.ts`).
    effects.push(...(await fireActorTriggers(supabase, { ctx, actorEntityId: params.entityId, campaignId: params.campaignId, events: fired, scene })));
  }

  // V4-110 (E12) : une chute chiffrée ou une plongée écrite dans la phrase ; les dés au serveur, la chute lente et
  // la respiration aquatique lues dans les capacités de monde. Pas pour une résolution chaînée (déjà jouée).
  // V4-172 (Chute ralentie) : en combat, la Réaction du moine doit être libre ; prise, elle se date sur sa ligne.
  const tourPourLaChute =
    params.choiceKind !== null && combatDuTour !== null && (ctx.sheet.worldCapabilities?.["fall.reduce"] ?? 0) > 0 && chuteDemandee(params.text) !== null
      ? await lireTourDuPj(supabase, { campaignId: params.campaignId, entityId: params.entityId })
      : null;
  const corps: FaitNarrable[] = [];
  const milieu =
    params.choiceKind !== null
      ? consequencesDuMilieu({
          ...(tourPourLaChute ? { reactionLibre: reactionLibreCeRound(tourPourLaChute.usage, Number(tourPourLaChute.stamp.split(":")[0])) } : {}),
          texte: params.text,
          nom: ctx.entityName,
          acteur: lePersonnage(ctx),
          types: corps,
          capacites: ctx.sheet.worldCapabilities,
          modCon: ctx.sheet.abilities.con.mod,
          enCombat: combatDuTour !== null,
          lancerD6: (n) => rollDice(n, 6, serverRng).total,
        })
      : null;
  recevoir(corps);
  if (milieu?.reactionPrise && tourPourLaChute) {
    await updateCombatParticipant(supabase, tourPourLaChute.ligne.id, { turnUsage: { ...tourPourLaChute.usage, reaction_at: tourPourLaChute.stamp } as unknown as Json });
  }
  if (milieu?.degats) effects.push({ action: "deal_damage", who: params.entityId, amount: milieu.degats, damage_type: "bludgeoning" });
  if (milieu?.aTerre) effects.push({ action: "apply_condition", who: params.entityId, key: "prone" });
  // V4-92 : les dangers du milieu au moment d'agir (verglas, glace fine, flammes éteintes) ; la météo lue une fois pour tout le tour.
  const dangersDuTour =
    params.choiceKind !== null
      ? await milieuAvantLeTour(supabase, { scene: sceneBefore ?? null, ctx, campaignId: params.campaignId, worldId: ctx.worldId, texte: params.text, enCombat: combatDuTour !== null }).catch((e: unknown) => {
          console.error("Dangers du milieu non lus", e);
          return null;
        })
      : null;
  if (dangersDuTour) effects.push(...dangersDuTour.effets);

  // V4-182 : en l'air (« je m'envole à 6 m »), jeté à terre ou neutralisé depuis son dernier tour : il tombe de sa
  // hauteur au début de ce tour-ci (1d6 par 3 m, à terre à l'arrivée). Lu seulement quand il vole (une lecture de plus).
  // Lue seulement quand il vole ou en parle (les fiches simplifiées des tests n'ont pas de `speeds`).
  const vitesseVol = () => feetToPlanMetres(ctx.sheet.speeds.fly?.value ?? 0);
  const enVolAvant = params.choiceKind !== null ? (sceneBefore?.enVol?.[params.entityId] ?? null) : null;
  // V4-92 : par vent fort, qui vole doit se poser à la fin de son tour ; resté en l'air, il tombe.
  const plaqueParLeVent = enVolAvant !== null && dangersDuTour !== null && ventFortAuVol(dangersDuTour) && enVolAvant.metres > 0;
  const hauteurDeChute = enVolAvant
    ? (chuteDuVol({ enVol: enVolAvant, etats: (await getEntityRuntimeState(supabase, params.entityId, params.campaignId)).conditions.map(cleDEtat), vitesseVol: vitesseVol(), stationnaire: ctx.sheet.hover === true }) ?? (plaqueParLeVent ? enVolAvant.metres : null))
    : null;
  const faitsDeChuteEnVol: string[] = plaqueParLeVent ? [`Le vent fort plaque ${ctx.entityName}, resté·e en l'air.`] : [];
  if (finDeLaLevitation(enVolAvant, ctx.sheet.levitationMaxM !== undefined)) faitsDeChuteEnVol.push(`La Lévitation a pris fin : ${ctx.entityName} redescend doucement au sol.`);
  if (hauteurDeChute !== null) {
    const chute = degatsDeChute({ metres: hauteurDeChute, capacites: ctx.sheet.worldCapabilities });
    const lances = chute.des > 0 ? rollDice(chute.des, 6, serverRng).total : 0;
    if (lances > 0) effects.push({ action: "deal_damage", who: params.entityId, amount: lances, damage_type: "bludgeoning" });
    if (!chute.lente) effects.push({ action: "apply_condition", who: params.entityId, key: "prone" });
    faitsDeChuteEnVol.push(
      chute.lente
        ? `${ctx.entityName} redescend lentement de ${hauteurDeChute} m (chute lente) : aucun dégât.`
        : lances > 0
          ? `${ctx.entityName} tombe de ${hauteurDeChute} m : ${chute.des}d6 = ${lances} dégâts contondants, à terre à l'arrivée.`
          : `${ctx.entityName} ne tient plus en l'air et retombe au sol, à terre.`
    );
  }

  // 3 a 5. L'application, la persistance et son journal : le coeur commun
  // (V3.1-105, ADR 0042), partage avec la table. Le combat de la scene s'il
  // y en a un, sinon celui qui tourne dans la campagne — meme source que les
  // cibles de la barre d'intention (B1). Une resolution chainee
  // (`choiceKind: null`) ne depense rien : l'action a deja ete payee.
  const combatId =
    scene?.activeCombatId ??
    (await listCombatsForCampaign(supabase, params.campaignId)).find((c) => c.status === "running")?.id ??
    null;
  const { applied, changes: changesDuCoup, hints, ignored, applicationEventId, tombes } = await applyResolvedEffects(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    actor: { entityId: params.entityId, name: ctx.entityName, hpMax: ctx.sheet.hitPoints.max, speed: ctx.sheet.speed.value },
    scene,
    // V4-64 : un geste de combat est déjà payé sur le compte du tour (ci-dessus).
    spend: geste ? null : params.choiceKind === "cast_spell" ? spellCost(record.detail) : params.choiceKind !== null ? BUDGET_COST[params.choiceKind] : null,
    effects,
    note: `Tour solo — ${params.text}`,
    fromEventId: record.eventId,
    combatId,
  });
  marque("déclencheurs et effets appliqués");

  // V4-109 (A10) : le personnage vient de faire tomber un ennemi à 0 PV : ses règles « reduces_to_zero »
  // (Bénédiction du ténébreux) partent, et ce qu'elles rendent s'applique par le même cœur. Lu seulement si quelqu'un tombe.
  const changes = [...changesDuCoup, ...(phraseDuPan ? [phraseDuPan] : [])];
  const ennemisTombes = combatId && tombes.some((k) => k.startsWith("participant:"))
    ? (await listCombatParticipants(supabase, combatId)).filter((p) => !p.is_ally && p.entity_id !== params.entityId && tombes.includes(`participant:${p.id}`))
    : [];
  if (ennemisTombes.length > 0) {
    const auTombe = await fireActorTriggers(supabase, {
      ctx,
      actorEntityId: params.entityId,
      campaignId: params.campaignId,
      events: ennemisTombes.flatMap((p) => eventsForDropToZero({ by: params.entityId, who: `participant:${p.id}` }).filter((e) => e.event === "reduces_to_zero")),
      scene,
    });
    if (auTombe.length > 0) {
      const suite = await applyResolvedEffects(supabase, {
        campaignId: params.campaignId,
        callerId: params.callerId,
        actor: { entityId: params.entityId, name: ctx.entityName, hpMax: ctx.sheet.hitPoints.max, speed: ctx.sheet.speed.value },
        scene,
        spend: null,
        effects: auTombe,
        note: `Tour solo — ${params.text} (ennemi à 0 PV)`,
        fromEventId: record.eventId,
        combatId,
      });
      changes.push(...suite.changes);
    }
  }

  // V3.2-166 (ADR 0136) — un coup du personnage qui met quelqu'un à terre devient un haut fait, que les présents ont vu.
  // Best-effort : le tour est déjà joué ; une ligne de plus lue seulement quand quelqu'un tombe.
  const actesVus: ActeVu[] = [];
  // V4-274 : ce que le personnage vient de prendre sans être vu.
  let derobesDuTour: { id: string; objet: string | null }[] = [];
  // V4-271 : une ville vient d'apprendre qu'il ne rend pas ce qu'il doit.
  let defautDeCredit = false;
  if (scene && record.eventId) {
    const coups = applied.changes.flatMap((c) => (c.kind === "hp" ? [{ who: c.who, from: c.from.current, to: c.to.current }] : []));
    try {
      const ou = {
        worldId: ctx.worldId,
        campaignId: params.campaignId,
        sessionEventId: record.eventId,
        callerId: params.callerId,
        pcEntityId: params.entityId,
        pcName: ctx.entityName,
        placeId: scene.locationId,
        hour: scene.time.day * 24 + scene.time.hour,
        presentIds: presentsIci(scene).map((p) => p.entityId),
        anonymousWitnesses: esquissesIci(scene).length,
      };
      const faits = await releverLesCoups(supabase, ou, { combatId, agresseurId: scene.combatMinds?.agresseurId ?? null, coups });
      actesVus.push(...faits.map((f) => ({ kind: f.kind, gravity: f.gravity, temoins: nombreDeTemoins(ou, f), victimId: f.victimId })));
    } catch (erreur) {
      console.error("Haut fait du coup impossible à retenir", erreur);
    }
    // V4-23 — ce que le personnage vient de faire à quelqu'un, lu sur la phrase et sur le résultat. Un jet de dégâts ou
    // d'initiative (`choiceKind` nul) reprend une phrase déjà lue : seuls les soins y comptent. Best-effort aussi.
    try {
      const { actes, derobes } = await retenirLesGestes(supabase, {
        worldId: ctx.worldId,
        campaignId: params.campaignId,
        sessionEventId: record.eventId,
        callerId: params.callerId,
        pcEntityId: params.entityId,
        pcName: ctx.entityName,
        scene,
        phrase: params.choiceKind === null ? "" : params.text,
        detail: record.detail,
        soins: coups.filter((c) => c.to > c.from),
      });
      // V4-47 — la loi du lieu répond aussi à ces gestes-là (un vol manqué, des menaces).
      actesVus.push(...actes);
      derobesDuTour = derobes ?? [];
    } catch (erreur) {
      console.error("Gestes du personnage impossibles à retenir", erreur);
    }
  }

  // V5-41 — les années d'un sort, la ville qu'il ravage : les hauts faits qui en naissent passent aussi devant la loi du lieu.
  // Sur la scène que les effets du geste ont déjà changée : c'est d'elle que la fin du tour repart.
  let sceneApresLeGeste = applied.state.scene;
  let faitsDesPoignees: string[] = [];
  if (scene && record.eventId && (record.detail.age || record.detail.disaster)) {
    try {
      const r = await poigneesDuTour(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, eventId: record.eventId, scene: sceneApresLeGeste, detail: record.detail });
      sceneApresLeGeste = r.scene;
      faitsDesPoignees = r.faits;
      actesVus.push(...r.actes);
    } catch (erreur) {
      // Le tour est déjà payé ; le récit ne doit rien inventer de ce qui n'a pas eu lieu.
      console.error("Les années ou la catastrophe d'un sort n'ont pas pu se jouer", erreur);
      faitsDesPoignees = ["Le sort s'éteint avant d'avoir changé autre chose : ne raconte ni années prises ni ville ravagée."];
    }
  }

  marque("haut fait");
  let elapsedChange: string | null = null;
  let faitsDuVol: string[] = [];
  let faitsQuiPesent: string[] = [];
  let faitsDuPlan: string[] = commune ? [commune.fait] : interaction ? [interaction.fait] : reveil ? [reveil.fait] : prete ? [prete.fait] : [];
  faitsDuPlan.push(...faitsDesPoignees);
  if (source && !source.geste) faitsDuPlan.push(source.fait);
  if (druide && !druide.geste) faitsDuPlan.push(druide.fait);
  if (rodeur && !rodeur.geste) faitsDuPlan.push(rodeur.fait);
  if (paladin && !paladin.geste) faitsDuPlan.push(paladin.fait);
  if (moineLibre && !moineLibre.geste) faitsDuPlan.push(moineLibre.fait);
  if (payeDuMoine) faitsDuPlan.push(...payeDuMoine.faits);
  if (pacte && !pacte.geste) faitsDuPlan.push(pacte.fait);
  if (pageDesNoms && !pageDesNoms.geste) faitsDuPlan.push(pageDesNoms.fait);
  if (poison && !poison.geste) faitsDuPlan.push(poison.fait);
  if (perception && !perception.geste) faitsDuPlan.push(perception.fait);
  if (vent && !vent.geste) faitsDuPlan.push(vent.fait);
  if (lumiere && !lumiere.geste) faitsDuPlan.push(lumiere.fait);
  if (milieu) faitsDuPlan.push(...milieu.faits);
  if (dangersDuTour) faitsDuPlan.push(...dangersDuTour.faits);
  faitsDuPlan.push(...faitsDeChuteEnVol);
  // V3.2-126 : le plan déjà lu ce tour (fouille de toute la pièce), et les indices d'intrigue remarqués sans chercher.
  let planDuTour: PlanDuLieu | null = null;
  let indicesRemarques: { seed: number; text: string }[] = [];
  let sommeil: ReturnType<typeof decideLongRest> = null;
  let dureeDuRepos: number | undefined;
  // V3.2-218 : le repos court du récit, décidé avec la même horloge.
  let pause: ReturnType<typeof decideShortRest> = null;
  // V3.2-229 : la nuit coupée, et le repos long repris.
  let nuit: NuitDuSommeil | null = null;
  // V4-184 : une guenaude nocturne qui hante le sommeil du personnage (Hantise cauchemardesque).
  let hantise: HantiseDeLaNuit | null = null;
  let reprise: { dormies: number; interruptions: number } | null = null;
  // V3.2-225 (ADR 0139) : un départ ou une reprise de route écrits par le joueur.
  let route: TourDeRoute | null = null;
  // V4-20 : le déplacement lu dans la phrase, appliqué une fois la scène du tour écrite.
  let deplacementLu: LectureDuDeplacement | null = null;
  // V4-228 : un échange par sujets a sa durée, et n'est pas un déplacement (« je lui demande le chemin de la forge »).
  const echange = echangeDuDetail(record.detail);
  let sceneDeplacee = false;
  /** V4-116 (G3) : le lieu où mène un voyage lointain lancé ce tour. */
  let lieuLointain: string | null = null;
  let mimiqueTouchee: { apparence: string } | null = null;
  let appatSuivi: { lanceurId: string; complices: string[]; dejoue: boolean } | null = null;
  // V3.2-227 : la route a ouvert un combat ce tour.
  let embuscade = false;
  // V4-359 : le niveau de donjon où ce tour commence, et ce que le tour y a fait.
  let niveau: NiveauCourant | null = null;
  let donjon: TourDeDonjon | null = null;
  // V4-240 : sur une route où une menace rôde, ce sont ses créatures qui surgissent, d'après leur fiche.
  const surgirSurLaRoute = ({ menaceId, ...r }: Parameters<typeof faireSurgirLaRencontre>[1] & { menaceId?: string }) =>
    r.genre === "menace" ? (menaceId ? faireSurgirLaMenace(supabase, { ...r, blockId: menaceId, aLaSource: false }) : Promise.resolve({ faits: [], creatures: [], noms: [], combat: false })) : faireSurgirLaRencontre(supabase, r);
  let faitsDeLaNuit: string[] = [];
  let racketEnAttente = false;
  // V4-76 : ce que la cueillette, la pêche ou les collets ont rapporté ce tour, et sa phrase.
  let recolte: RecolteDuTour | null = null;
  let mangeSurPlace: Map<string, number> = new Map();
  let faitsDeLaRecolte: string[] = [];
  // V4-78 : la traque du tour, sa carcasse dépecée, et leurs phrases.
  let traque: TraqueDuTour | null = null;
  let depecage: Depecage | null = null;
  const faitsDeLaTraque: string[] = [];
  // V4-98 : un signe de magie vu dans le pays ce tour.
  let signeDeMagie: string | null = null;
  // V4-101 : les os de pierre, fouillés, racontés ou étudiés.
  let os: TourDesOs | null = null;
  let faitsDuRacket: string[] = [];
  let confrontationEnAttente = false;
  const faitsDesIntrigues: string[] = [];
  const faitsDeLaJustice: string[] = [];
  let sessionDuTour: string | undefined;
  // V3.2-106 : ce que la faim et la soif ont compté ce tour, à écrire après la scène.
  let repas: ReturnType<typeof repasEcrit> = null;
  let survie: { etat: SurvieEtat; epuisement: number; faits: string[] } | null = null;
  // V4-97 : ce que le train de vie et les gages ont réglé ce tour.
  let faitsDeLaVie: string[] = [];
  // V4-110 : le souffle sous l'eau de ce tour (Épuisement gagné ou retiré, et ses phrases).
  let souffle: ReturnType<typeof souffleSousLEau> | null = null;
  // V4-92 : les sauvegardes du milieu de ce tour.
  let faitsDuMilieu: string[] = [];
  // V4-89 : la fabrication de ce tour (journées faites, et leurs phrases).
  let fabrication: TourDeFabrication | null = null;
  let sEntraine = false;
  // 6. La scene avance — l'heure, les zones que les effets ont changees,
  //    et les evenements recents. Ecrite en dernier : si tout ce qui
  //    precede a tenu, elle est le resume de ce tour.
  if (scene) {
    scene = { ...sceneApresLeGeste, budgets: { ...sceneApresLeGeste.budgets, [params.entityId]: applied.state.actors[params.entityId].budget } };
    // Meme raison que la depense ci-dessus : une resolution chainee ne fait
    // pas avancer l'horloge une seconde fois pour le meme coup.
    if (params.choiceKind !== null) {
      // V3.2-18 (ADR 0112) — une durée écrite par le joueur (« ces trois
      // heures de travail ») fait avancer l'horloge d'autant, AVANT la
      // narration : le fait part dans `changes`, l'IA raconte l'ellipse en
      // connaissant l'heure. Jamais en combat, qui a son propre temps.
      // V3.2-225 — « je pars pour Ostral », « je reprends la route » : le moteur fait avancer le voyage.
      // Le tour dure alors le temps de route, et ni la durée écrite ni le sommeil ne s'en mêlent.
      // V3.2-234 — des brigands attendent une réponse : la route ne repart pas tant qu'on ne leur a pas répondu.
      racketEnAttente = scene.voyage?.racket !== undefined;
      // V4-237 — quelqu'un attend sa réponse pour un tort qu'il a commis.
      confrontationEnAttente = scene.confrontation !== undefined;
      try {
        // V4-97 : un guide à gages aide (action Aider) au jet de Survie qui retrouve le chemin.
        const jetDeRoute = jetDeCompetenceDuServeur(ctx.sheet.skills);
        const engagesDeRoute = scene.gages?.[params.entityId] ?? [];
        const jetAvecGuide: typeof jetDeRoute = (competence, avantage) => jetDeRoute(competence, competence === "survival" ? avantageAvecGuide(avantage, engagesDeRoute) : avantage);
        if (!racketEnAttente) route = await preparerLaRoute(supabase, { scene, text: params.text, worldId: ctx.worldId, userId: params.callerId, campaignId: params.campaignId, pcEntityId: params.entityId, jetDeConstitution: jetDeConstitution(ctx.sheet.savingThrows.con.mod), jetDeCompetence: jetAvecGuide, ruse: ctx.sheet.skills.sleight_of_hand.mod > ctx.sheet.skills.deception.mod ? "sleight_of_hand" : "deception", natifDeLAltitude: aLaCapacite(ctx.sheet.worldCapabilities, "altitude.native"), charge: chargeEnRoute(ctx.sheet, ctx.inventoryData?.items ?? []), calendrier: dangersDuTour?.contexte?.calendar ?? null });
      } catch (e) {
        // Le tour passe d'abord : sans route calculée, l'horloge suit son cours habituel.
        console.error("Voyage non calculé", e);
      }
      const enRoute = route !== null && route.minutes !== null;
      const explicite = scene.activeCombatId || enRoute ? null : dureeExplicite(params.text);
      const minutesEcrites = explicite ? minutesExplicites(explicite, scene.time) : null;
      // Le repos long quand le joueur écrit que son personnage dort : le
      // moteur décide (8 h, hors combat, 16 h depuis le précédent), seul.
      // V3.2-229 — un repos long coupé, repris dans l'heure : ce qui reste à dormir, plus une heure par interruption.
      const coupe = scene.sommeilCoupe?.[params.entityId];
      reprise = coupe && enMinutesDeJeu(scene.time) - enMinutesDeJeu(coupe.fin) <= 60 ? coupe : null;
      // V4-110 : la Transe (`rest.trance`) finit le repos long en quatre heures.
      dureeDuRepos = dureeDuReposLong(ctx.sheet.worldCapabilities);
      sommeil = decideLongRest({
        sommeil: !enRoute && sommeilDemande(params.text),
        minutesEcrites,
        enCombat: scene.activeCombatId !== null,
        maintenant: scene.time,
        dernierRepos: scene.lastLongRestEnd?.[params.entityId] ?? null,
        requis: reprise ? minutesPourReprendre({ dormies: reprise.dormies, interruptions: reprise.interruptions, requis: dureeDuRepos }) : dureeDuRepos,
      });
      // V3.2-218 — le repos court quand le joueur écrit que son personnage se repose (le sommeil reste un repos long).
      if (!sommeil) pause = decideShortRest({ demande: reposCourtDemande(params.text), minutesEcrites, enCombat: scene.activeCombatId !== null });
      // V3.2-229 — la nuit peut être coupée : un bruit, une attaque. Le moteur tire, heure par heure.
      if (sommeil && sommeil.minutes >= 60) {
        try {
          // V4-110 : qui n'entend rien (Assourdi, `hearing.none`) ne se réveille pas au bruit.
          const sourd = estSourd({ capacites: ctx.sheet.worldCapabilities, etats: applied.state.actors[params.entityId]?.conditions });
          // V4-97 : une garde à gages veille ; les bruits sans danger ne réveillent pas.
          nuit = await nuitDuSommeil(supabase, { scene, minutes: sommeil.minutes, campaignId: params.campaignId, worldId: ctx.worldId, calendrier: dangersDuTour?.contexte?.calendar ?? null, perceptionPassive: ctx.sheet.passives.perception.value, sourd, veille: veilleDeLaGarde(scene.gages?.[params.entityId] ?? []) !== null });
        } catch (e) {
          // Le tour passe d'abord : sans tirage, la nuit va à son terme.
          console.error("Nuit non tirée", e);
        }
      }
      // V4-184 : une nuit entière, une guenaude nocturne qui a fui un combat contre lui hante son rêve (une fois par jour).
      if (sommeil?.repos === "applique" && !nuit && (scene.hantises?.[params.entityId]?.length ?? 0) > 0) {
        try {
          hantise = await hantiseDeLaNuit(supabase, { scene, entityId: params.entityId, campaignId: params.campaignId, jour: scene.time.day, modSagesse: ctx.sheet.savingThrows.wis.mod, rng: serverRng });
          if (hantise) scene = hantise.scene;
        } catch (e) {
          // Le tour passe d'abord : sans tirage, la nuit va à son terme.
          console.error("Hantise non tirée", e);
        }
      }
      // V3.2-126 — fouiller toute la pièce prend un temps qui croît avec sa surface ; « ici », une minute.
      let minutesDeFouille: number | null = null;
      if (!sommeil && !pause && minutesEcrites === null && !scene.activeCombatId && estUneFouille(record.detail)) {
        if (readSearchScope(params.text, motsDeLaPiece(scene)) === "room") {
          try {
            planDuTour = await planDeLaPiece(supabase, scene);
            if (planDuTour) {
              minutesDeFouille = searchMinutes("room", planDuTour.plan);
              faitsDuPlan.push(`Le personnage fouille toute la pièce : ${minutesDeFouille} minute${minutesDeFouille > 1 ? "s" : ""}.`);
            }
          } catch (e) {
            console.error("Plan de la pièce illisible pour la durée de la fouille", e);
          }
        }
      }
      // V3.2-219 : le temps d'incantation d'un sort (une minute, une heure, dix de plus en rituel) avance l'horloge.
      const minutesDuSort = (record.detail.spell as { minutes?: number } | undefined)?.minutes ?? null;
      // V4-77 : le pays où ce personnage a commencé, retenu au premier tour qui le connaît ; il en sait les plantes communes.
      const paysDIci = BIOMES.find((b) => b === dangersDuTour?.contexte?.biome);
      if (paysDIci && !scene.terroir?.[params.entityId]) scene = { ...scene, terroir: { ...scene.terroir, [params.entityId]: paysDIci } };
      // V4-78 — traquer (quatre heures) et dépecer (une heure) : la durée est celle de la règle, même si la phrase en dit une autre.
      if (!route && !sommeil && !pause && !scene.activeCombatId && dangersDuTour?.contexte) {
        try {
          if (scene.carcasses && depecageEcrit(params.text)) {
            const charge = chargeEnRoute(ctx.sheet, ctx.inventoryData?.items ?? []);
            depecage = depecer(scene.carcasses, { locationId: scene.locationId, jour: scene.time.day, placeLb: charge ? Math.max(0, charge.capaciteLb - charge.porteeLb) : null, phrase: params.text });
          }
          // V4-78 — « je traque un cerf » : quatre heures, Survie pour la piste ; l'approche se joue une fois la scène écrite.
          traque = depecage ? null : await tenterUneTraque(supabase, {
            scene, texte: params.text, worldId: ctx.worldId, campaignId: params.campaignId, contexte: dangersDuTour.contexte, motsDuLieu: dangersDuTour.motsDuLieu,
            jetDeSurvie: () => jetDeCompetenceDuServeur(ctx.sheet.skills)("survival", "normal"), niveau: niveauDe(ctx),
          });
          if (traque) faitsDeLaTraque.push(traque.fait);
        } catch (e) {
          // Le tour passe d'abord : sans lecture du pays, l'horloge suit son cours habituel.
          console.error("Traque non jouée", e);
        }
      }
      // V4-101 — « je cherche des fossiles » : deux heures de fouille ; en demander les légendes ou étudier un os ne prend pas de temps à part.
      if (!route && !sommeil && !pause && !traque && !depecage && !scene.activeCombatId && dangersDuTour?.contexte) {
        try {
          const charge = chargeEnRoute(ctx.sheet, ctx.inventoryData?.items ?? []);
          const { skills } = ctx.sheet;
          os = await gesteSurLesOsSolo(supabase, {
            scene, texte: params.text, worldId: ctx.worldId, campaignId: params.campaignId, userId: params.callerId, entityId: params.entityId, nom: ctx.entityName, contexte: dangersDuTour.contexte, motsDuLieu: dangersDuTour.motsDuLieu,
            inventaire: ctx.inventoryData, jetDeFouille: () => jetDeCompetenceDuServeur(skills)(skills.nature.mod > skills.investigation.mod ? "nature" : "investigation", "normal"), jetDeNature: () => jetDeCompetenceDuServeur(skills)("nature", "normal"),
            modNature: skills.nature.mod, placeLb: charge ? Math.max(0, charge.capaciteLb - charge.porteeLb) : null,
          });
          if (os) scene = os.scene;
        } catch (e) {
          // Le tour passe d'abord : sans lecture du pays, l'horloge suit son cours habituel.
          console.error("Os de pierre non joués", e);
        }
      }
      // V4-76 (V3.2-233) — cueillir, poser des collets, pêcher, chercher de quoi manger : une heure, Survie, dés du serveur.
      if (!route && !sommeil && !pause && !traque && !depecage && !os && minutesEcrites === null && !scene.activeCombatId && dangersDuTour?.contexte) {
        try {
          recolte = await tenterUneRecolte(supabase, {
            scene, texte: params.text, worldId: ctx.worldId, campaignId: params.campaignId, contexte: dangersDuTour.contexte, motsDuLieu: dangersDuTour.motsDuLieu,
            jetDeSurvie: () => jetDeCompetenceDuServeur(ctx.sheet.skills)("survival", "normal"), modSagesse: ctx.sheet.abilities.wis.mod,
            nature: { jet: () => testDeNature(ctx), origine: scene.terroir?.[params.entityId] ?? null },
            arcanes: () => jetDeCompetenceDuServeur(ctx.sheet.skills)("arcana", "normal"),
          });
        } catch (e) {
          // Le tour passe d'abord : sans lecture du pays, l'horloge suit son cours habituel.
          console.error("Récolte non jouée", e);
        }
      }
      // V4-98 — des heures à battre le pays montrent les signes d'une terre marquée ; quatre heures de traque en laissent le temps à tout le monde.
      const contreeBattue = recolte?.heure?.contree ?? traque?.contree;
      if (contreeBattue && dangersDuTour?.contexte) {
        try {
          signeDeMagie = await signeDeLaTerre(supabase, { scene, worldId: ctx.worldId, userId: params.callerId, calendrier: dangersDuTour.contexte.calendar, contree: contreeBattue, survie: recolte?.heure?.total ?? SURVIE_POUR_LE_SIGNE });
        } catch (e) {
          console.error("Signe d'une terre marquée non lu", e);
        }
        try {
          const signe = await signeDesOs(supabase, { scene, worldId: ctx.worldId, userId: params.callerId, calendrier: dangersDuTour.contexte.calendar, contree: contreeBattue, survie: recolte?.heure?.total ?? SURVIE_POUR_LE_SIGNE });
          if (signe) {
            scene = { ...scene, fossiles: signe.fossiles };
            signeDeMagie = [signeDeMagie, signe.fait].filter(Boolean).join(" ");
          }
        } catch (e) {
          console.error("Signe d'un fossile non lu", e);
        }
      }
      // V4-97 : les réglages lus une fois pour la survie et le train de vie.
      const reglagesDuTour = await reglagesDeVie(supabase, params.campaignId);
      // V4-89 — « je forge une épée longue » : des journées de 8 heures de travail, jouées par le moteur une à une.
      // Plusieurs journées enchaînées passent aussi leurs nuits : elles valent un repos long à la fin.
      if (!route && !sommeil && !pause && !recolte?.heure && !traque && !depecage && !os && !scene.activeCombatId) {
        // V5-29 — « je m'entraîne à l'arc pendant dix jours » : sans classes, le même temps long que l'ouvrage.
        try {
          // V4-412 : étudier un enchantement a son propre geste, plus bas.
          fabrication = parleDEnchanter(params.text) ? null : ((await tourDeRecherche(supabase, { ctx, texte: params.text, campaignId: params.campaignId, callerId: params.callerId })) ?? (await tourDEntrainement(supabase, { ctx, scene, texte: params.text, campaignId: params.campaignId, callerId: params.callerId, minutesEcrites, faim: reglagesDuTour.survie })));
          sEntraine = fabrication !== null;
          if (fabrication) faitsDuPlan.push(...fabrication.faits);
        } catch (e) {
          // Le tour passe d'abord : sans entraînement, l'horloge suit son cours habituel.
          console.error("Entraînement non joué", e);
        }
        if (sEntraine) {
          if (fabrication?.minutes && fabrication.jours > 1) sommeil = decideLongRest({ sommeil: true, minutesEcrites: fabrication.minutes, enCombat: false, maintenant: scene.time, dernierRepos: scene.lastLongRestEnd?.[params.entityId] ?? null, requis: dureeDuRepos });
        } else if (minutesEcrites !== null && minutesEcrites < FABRICATION_SRD.minutesParJour && lireFabrication(params.text)) {
          faitsDuPlan.push(dire({ sorte: "fabrication_note", texte: `Moins de ${FABRICATION_SRD.minutesParJour / 60} heures de travail : la journée ne compte pas pour l'ouvrage.` }));
        } else {
          try {
            fabrication = await tourDeFabrication(supabase, { ctx, scene, texte: params.text, campaignId: params.campaignId, callerId: params.callerId });
            if (fabrication) faitsDuPlan.push(...fabrication.faits);
            if (fabrication?.minutes && fabrication.jours > 1) {
              sommeil = decideLongRest({ sommeil: true, minutesEcrites: fabrication.minutes, enCombat: false, maintenant: scene.time, dernierRepos: scene.lastLongRestEnd?.[params.entityId] ?? null, requis: dureeDuRepos });
            }
          } catch (e) {
            // Le tour passe d'abord : sans fabrication, l'horloge suit son cours habituel.
            console.error("Fabrication non jouée", e);
          }
        }
      }
      // V4-20 — le déplacement que la phrase dit, lu par le moteur AVANT le récit (une lecture seulement pour une phrase de mouvement).
      // V4-359 : dans un niveau de donjon, on marche de salle en salle par ses passages (`donjon.ts`, une fois la scène écrite).
      niveau = niveauIci(scene);
      if (niveau && niveau.rang > 1 && route?.minutes === null && !sceneBefore?.voyage) {
        route = null;
        faitsDuPlan.push(EN_JEU_FR.dAbordRemonter);
      }
      const pasDansLeNiveau = niveau !== null && estUnPas(params.text, MARCHE_FR);
      if (!echange && !enRoute && !sommeil && !pause && !fabrication && !traque && !depecage && !os?.minutes && minutesEcrites === null && (niveau === null || niveau.written === true)) {
        try {
          deplacementLu = await lireLeDeplacementDuTour(supabase, { scene, text: params.text, worldId: ctx.worldId, campaignId: params.campaignId, callerId: params.callerId });
        } catch (e) {
          // Le tour passe d'abord : le personnage reste où il est.
          console.error("Déplacement de la phrase non lu", e);
        }
      }
      // Un départ en voyage refusé (« je me rends au temple » sans lieu de la carte) ne contredit pas un pas dans la ville.
      if (deplacementLu && deplacementLu.lu.kind !== "ambigu" && route && route.minutes === null && !sceneBefore?.voyage) route = null;
      const trajet = pasDansLeNiveau ? "piece" : deplacementLu?.lu.kind === "lieu" ? "lieu" : deplacementLu && deplacementLu.lu.kind !== "ambigu" ? "piece" : null;
      const minutes = echange?.minutes ?? fabrication?.minutes ?? route?.minutes ?? (sommeil ? (nuit?.minutesDormies ?? sommeil.minutes) : pause ? pause.minutes : (traque?.minutes ?? os?.minutes ?? (depecage ? MINUTES_DE_CUEILLETTE : null) ?? minutesEcrites ?? minutesDeFouille ?? (recolte?.heure ? MINUTES_DE_CUEILLETTE : null) ?? minutesDuSort ?? minutesForTurn(scene, params.text, trajet)));
      // V3.2-106 — avant que l'horloge avance : les repas du tour comptent pour la journée où ils sont pris.
      const achat = rubriqueAchetee(record.detail.trade);
      const jetCon = jetDeConstitution(ctx.sheet.savingThrows.con.mod);
      if (reglagesDuTour.survie) {
        const avant = await repasDuTour(supabase, {
          etat: scene.survival?.[params.entityId],
          jour: scene.time.day,
          texte: params.text,
          achat,
          dort: sommeil?.repos === "applique" && !nuit && !hantise?.tourmente,
          entityId: params.entityId,
          acteur: lePersonnage(ctx),
          campaignId: params.campaignId,
          callerId: params.callerId,
          jetCon,
          capacites: ctx.sheet.worldCapabilities,
          plantes: { worldId: ctx.worldId, scene },
        });
        repas = avant.repas;
        survie = avant;
        if (await unPiedNourrit(supabase, { entityId: params.entityId, items: ctx.inventoryData?.items ?? [], texte: params.text })) {
          // V4-99 : ce pied altéré vaut la journée entière.
          survie = { ...avant, etat: consommer(avant.etat, { nourritureKg: NOURRITURE_QUOTA_KG }) };
          repas = { ...repas, nourritureKg: repas.nourritureKg + NOURRITURE_QUOTA_KG };
        }
        if (recolte?.heure) {
          // V4-76 : on boit l'eau trouvée et on mange sur place ce qui manque à la journée ; le reste va au sac.
          mangeSurPlace = mangerSurPlace(recolte.heure.trouvailles, NOURRITURE_QUOTA_KG - avant.etat.nourritureKg);
          const pris = { eauL: recolte.heure.eauL, nourritureKg: [...mangeSurPlace.values()].reduce((s, n) => s + n, 0) * PORTIONS.repas };
          survie = { ...avant, etat: consommer(avant.etat, pris) };
          repas = { eauL: repas.eauL + pris.eauL, nourritureKg: repas.nourritureKg + pris.nourritureKg };
        }
      } else {
        repas = repasEcrit(params.text, achat);
        if (recolte?.heure && recolte.heure.eauL > 0) repas = { eauL: (repas?.eauL ?? 0) + recolte.heure.eauL, nourritureKg: repas?.nourritureKg ?? 0 };
        // Coupée, la survie ne garde rien : rallumée plus tard, elle repart du jour même, sans rattraper les jours éteints.
        if (scene.survival?.[params.entityId]) {
          const autres = { ...scene.survival };
          delete autres[params.entityId];
          scene = { ...scene, survival: autres };
        }
      }
      // V4-76 : la pression sur la contrée part avec la scène ; le sac et les pages s'écrivent au jour de la récolte.
      if (recolte?.heure?.prelevements && dangersDuTour?.contexte) {
        scene = { ...scene, prelevements: recolte.heure.prelevements, ...(recolte.heure.pieds ? { piedsAlteres: recolte.heure.pieds } : {}) };
        try {
          faitsDeLaRecolte = await rangerLaRecolte(supabase, { worldId: ctx.worldId, campaignId: params.campaignId, entityId: params.entityId, userId: params.callerId, scene, calendrier: dangersDuTour.contexte.calendar, trouvailles: recolte.heure.trouvailles, especes: recolte.heure.especes, mange: mangeSurPlace });
        } catch (e) {
          console.error("Récolte non rangée", e);
          faitsDeLaRecolte = ["La récolte n'a pas pu être rangée : regarde ton sac."];
        }
      }
      if (depecage && dangersDuTour?.contexte) {
        try {
          const range = await rangerLaCarcasse(supabase, { worldId: ctx.worldId, campaignId: params.campaignId, entityId: params.entityId, userId: params.callerId, scene, calendrier: dangersDuTour.contexte.calendar, depecage });
          faitsDeLaTraque.push(range.fait);
          scene = { ...scene, carcasses: range.carcasses.length > 0 ? range.carcasses : undefined };
        } catch (e) {
          console.error("Carcasse non rangée", e);
          faitsDeLaTraque.push("La viande n'a pas pu être rangée : regarde ton sac.");
        }
      }
      const semaineAvant = weekOfDay(scene.time.day);
      const heureAvant = { day: scene.time.day, hour: scene.time.hour };
      scene = advanceSceneTime(scene, minutes);
      // V4-78 : la viande et le poisson qui ont passé leur jour se jettent (rien n'est lu si le sac n'en a pas).
      if (scene.time.day !== heureAvant.day) {
        try {
          faitsDeLaTraque.push(...(await jeterLesViandes(supabase, { inventaire: ctx.inventoryData, entityId: params.entityId, userId: params.callerId, jour: scene.time.day })));
        } catch (e) {
          console.error("Viande gâtée non jetée", e);
        }
      }
      // V5-28 : sans classe, une année de plus pèse sur le corps (rien n'est lu avec un ruleset à classes).
      if (ctx.competences && scene.time.day !== heureAvant.day) {
        try {
          faitsDeLaTraque.push(...(await vieillirAuFilDesJours(supabase, ctx, scene.time.day)));
        } catch (e) {
          // Le tour passe d'abord : l'année sera comptée au prochain jour.
          console.error("Année de vie non comptée", e);
        }
      }
      // V3.2-39 — pendant ces heures, une main a pu frôler la bourse ; un manque ancien peut se découvrir.
      // Pas de vol pendant un sommeil (la foule n'est pas dans la chambre), mais le manque se découvre au réveil.
      try {
        const vols = await volsDuTour(supabase, {
          scene,
          depuis: heureAvant,
          perceptionPassive: ctx.sheet.passives.perception.value,
          volsPossibles: !sommeil && !enRoute,
          bourseUtilisee: typeof record.detail.trade === "object" && record.detail.trade !== null,
          entityId: params.entityId,
          campaignId: params.campaignId,
          callerId: params.callerId,
        });
        scene = vols.scene;
        faitsDuVol = vols.faits;
      } catch (e) {
        console.error("Vols du tour interrompus", e);
      }
      // V3.2-109 — une semaine de jeu vient de passer : les intrigues de la ville avancent.
      if (weekOfDay(scene.time.day) !== semaineAvant) {
        // V4-46 : la saison ou la guerre ont pu changer le temps des nouvelles (relu une fois par mois).
        try {
          scene = await connaitreLesDelais(supabase, { worldId: ctx.worldId, scene });
        } catch (e) {
          console.error("Délais des nouvelles non lus", e);
        }
        try {
          // V3.2-145 : la session du tour, pour que « Annuler ce tour » défasse ce que les intrigues ont écrit.
          const sessionId = record.eventId ? (await getSessionEventById(supabase, record.eventId))?.session_id : undefined;
          sessionDuTour = sessionId;
          scene = await faireVivreLesIntrigues(supabase, { campaignId: params.campaignId, worldId: ctx.worldId, callerId: params.callerId, playerEntityId: params.entityId, scene, sessionId, perceptionPassive: ctx.sheet.passives.perception.value, faits: faitsDesIntrigues });
        } catch (e) {
          // Le tour du joueur passe d'abord : les intrigues rattraperont au prochain passage de semaine.
          console.error("Rattrapage des intrigues interrompu", e);
        }
      }
      // V4-220 — ce que le tour change au monde (de l'argent, des greniers brûlés, une maladie portée) attend le pas annuel de l'histoire.
      try {
        const notes = await noterLesFaitsDuTour(supabase, { worldId: ctx.worldId, campaignId: params.campaignId, entityId: params.entityId, entityName: ctx.entityName, scene, jourDuTour: heureAvant.day, phrase: params.text, detail: record.detail, effets: ctx.activeEffects ?? [] });
        scene = notes.scene;
        faitsQuiPesent = notes.phrases;
      } catch (e) {
        // Le tour du joueur passe d'abord : l'histoire ne saura pas ce fait.
        console.error("Faits du tour non notés", e);
      }
      // V3.2-196 — un jour a passé : si l'année du calendrier a changé, le monde vit l'année qui vient de finir, une seule fois.
      if (scene.time.day !== heureAvant.day) {
        try {
          await faireVivreLAnneeDeJeu(supabase, { campaignId: params.campaignId, worldId: ctx.worldId, userId: params.callerId, jourAvant: heureAvant.day, scene });
        } catch (e) {
          // Le tour du joueur passe d'abord : l'année rattrapera au prochain changement d'année.
          console.error("Année du monde interrompue", e);
        }
        // V3.2-201 — et la ville où il reste rattrape la saison qui vient de finir (rien si la saison n'a pas changé).
        try {
          scene = await rattraperLaVilleDeLaScene(supabase, { campaignId: params.campaignId, worldId: ctx.worldId, userId: params.callerId, scene });
        } catch (e) {
          console.error("Rattrapage de la ville interrompu", e);
        }
      }
      // V4-46 — le personnage annonce une nouvelle que la route n'a pas encore apportée ici.
      try {
        const annonce = await annoncerLaNouvelle(supabase, { scene, texte: params.text, worldId: ctx.worldId, campaignId: params.campaignId, callerId: params.callerId, pcEntityId: params.entityId, pcName: ctx.entityName, sessionEventId: record.eventId ?? null });
        if (annonce) {
          scene = annonce.scene;
          faitsDesIntrigues.push(annonce.fait, ...(annonce.suite ? [annonce.suite] : []));
        }
      } catch (e) {
        // Le tour passe d'abord : sans elle, le récit dit l'annonce, et la ville l'apprendra par la route.
        console.error("Nouvelle annoncée non retenue", e);
      }
      if (survie) {
        // Puis chaque minuit que le tour a passé : les règles du SRD, la sauvegarde lancée ici.
        const journees: FaitNarrable[] = [];
        const bilan = finirLesJournees(survie.etat, scene.time.day, jetCon, ctx.sheet.worldCapabilities, journees);
        recevoir(journees.map((f) => ({ ...f, acteur: lePersonnage(ctx) })));
        survie = { etat: bilan.etat, epuisement: survie.epuisement + bilan.epuisement, faits: [...survie.faits, ...bilan.faits] };
        scene = { ...scene, survival: { ...(scene.survival ?? {}), [params.entityId]: survie.etat } };
      }
      // V4-97 — le train de vie (s'il est réglé) et les gages des personnes engagées, à chaque minuit passé.
      try {
        const comptes = await comptesDeLaVie(supabase, {
          scene,
          jourAvant: heureAvant.day,
          palier: reglagesDuTour.trainDeVie,
          logementCp: logementAchete(record.detail.trade),
          entityId: params.entityId,
          campaignId: params.campaignId,
          worldId: ctx.worldId,
          callerId: params.callerId,
        });
        scene = comptes.scene;
        faitsDeLaVie = comptes.faits;
        // V4-331 — le toit, le service promis et les dettes entre maisons, au même minuit.
        const maison = await vivreEnMaison(supabase, { scene, campaignId: params.campaignId, worldId: ctx.worldId, pcEntityId: params.entityId, callerId: params.callerId });
        scene = maison.scene;
        faitsDeLaVie = [...faitsDeLaVie, ...maison.faits];
        // V4-342 — l'impôt de l'année, l'appel aux armes et la solde, au même minuit.
        const devoirs = await vivreSesDevoirs(supabase, { scene, campaignId: params.campaignId, worldId: ctx.worldId, pcEntityId: params.entityId, callerId: params.callerId, sessionEventId: record.eventId ?? null, fiche: ctx });
        scene = devoirs.scene;
        faitsDeLaVie = [...faitsDeLaVie, ...devoirs.faits];
        // V4-334 — la journée de travail se paie, si le pouvoir ne l'a pas prise.
        const travail = await vivreDeSonTravail(supabase, { scene, campaignId: params.campaignId, worldId: ctx.worldId, pcEntityId: params.entityId, callerId: params.callerId, sessionEventId: record.eventId ?? null });
        scene = travail.scene;
        faitsDeLaVie = [...faitsDeLaVie, ...travail.faits];
        // V4-345 — la leçon du jour.
        const etudes = await vivreDeSesEtudes(supabase, { scene, campaignId: params.campaignId, pcEntityId: params.entityId, callerId: params.callerId, fiche: ctx });
        scene = etudes.scene;
        faitsDeLaVie = [...faitsDeLaVie, ...etudes.faits];
        // V4-293 — la saison de ce qu'il tient ici, avant les échéances de ce qu'il doit.
        const fonctions = await vivreDeSesFonctions(supabase, { scene, campaignId: params.campaignId, worldId: ctx.worldId, pcEntityId: params.entityId, callerId: params.callerId });
        scene = fonctions.scene;
        faitsDeLaVie = [...faitsDeLaVie, ...fonctions.faits];
        // V4-301 — son commerce en a ruiné un autre : la ville s'en souvient, et une histoire peut en naître.
        await consignerLesRuines(supabase, { scene, worldId: ctx.worldId, campaignId: params.campaignId, callerId: params.callerId, sessionEventId: record.eventId ?? null, pcEntityId: params.entityId, victimes: fonctions.ruines });
        // V4-298 — le vote attendu, et l'année de qui gouverne ici.
        const regne = await vivreDeSonPouvoir(supabase, { scene, campaignId: params.campaignId, worldId: ctx.worldId, pcEntityId: params.entityId, pcName: ctx.entityName, callerId: params.callerId });
        scene = regne.scene;
        faitsDeLaVie = [...faitsDeLaVie, ...regne.faits];
        // V4-335 — les échéances des prêts, une fois la journée payée.
        const prets = await vivreSesPrets(supabase, { scene, campaignId: params.campaignId, worldId: ctx.worldId, pcEntityId: params.entityId, pcName: ctx.entityName, callerId: params.callerId, sessionEventId: record.eventId ?? null, fiche: ctx });
        defautDeCredit = (prets.scene.credits?.[params.entityId]?.marques.length ?? 0) > (scene.credits?.[params.entityId]?.marques.length ?? 0);
        scene = prets.scene;
        faitsDeLaVie = [...faitsDeLaVie, ...prets.faits];
      } catch (e) {
        // Le tour passe d'abord : le prochain minuit rattrapera les comptes.
        console.error("Train de vie et gages non comptés", e);
      }
      // V4-110 — sous l'eau, le souffle se dépense au temps du tour (6 secondes en combat), puis la suffocation épuise.
      souffle = souffleSousLEau({
        etat: scene.sousLEau?.[params.entityId] ?? null,
        texte: params.text,
        nom: ctx.entityName,
        capacites: ctx.sheet.worldCapabilities,
        modCon: ctx.sheet.abilities.con.mod,
        minutes: scene.activeCombatId ? MINUTES_PAR_TOUR : minutes,
      });
      if (souffle.etat || scene.sousLEau?.[params.entityId]) {
        const sous = { ...(scene.sousLEau ?? {}) };
        if (souffle.etat) sous[params.entityId] = souffle.etat;
        else delete sous[params.entityId];
        const suite: typeof scene = { ...scene, sousLEau: sous };
        if (Object.keys(sous).length === 0) delete suite.sousLEau;
        scene = suite;
      }
      // V4-92 — le temps passé exposé : froid, chaleur, eau glacée, profondeurs ; annoncés avant de frapper.
      if (dangersDuTour) {
        try {
          const apres = await milieuApresLeTemps(supabase, { scene, avant: dangersDuTour, ctx, campaignId: params.campaignId, callerId: params.callerId, texte: params.text, minutes: scene.activeCombatId ? MINUTES_PAR_TOUR : minutes, dort: sommeil?.repos === "applique" });
          scene = apres.scene;
          faitsDuMilieu = apres.faits;
        } catch (e) {
          // Le tour passe d'abord : le temps exposé se comptera au tour suivant.
          console.error("Dangers du milieu non comptés", e);
        }
      }
      // V4-182 : en l'air ou non après la phrase (« je m'envole à 6 m », « je me pose ») ; tombé, il est au sol.
      const volAvant = scene.enVol?.[params.entityId] ?? null;
      const parleDeVol = volAvant !== null || allureDuTexte(params.text, MOVEMENT_MODE_VERBS_FR) === "vol";
      // V4-195 (Lévitation) : sans vitesse de vol, le sort la porte jusqu'à sa hauteur ; fini, elle redescend doucement.
      const levitation = ctx.sheet.levitationMaxM;
      const volApres =
        hauteurDeChute !== null || !parleDeVol || finDeLaLevitation(volAvant, levitation !== undefined)
          ? null
          : etatDeVolApres({ texte: params.text, avant: volAvant, vitesseVol: vitesseVol(), lexique: MOVEMENT_MODE_VERBS_FR, atterrir: LANDING_WORDS_FR, ...(levitation !== undefined ? { levitation } : {}) });
      if (volApres || scene.enVol?.[params.entityId]) {
        const enVol = { ...(scene.enVol ?? {}) };
        if (volApres) enVol[params.entityId] = volApres;
        else delete enVol[params.entityId];
        const suite: typeof scene = { ...scene, enVol };
        if (Object.keys(enVol).length === 0) delete suite.enVol;
        scene = suite;
      }
      if ((explicite || sommeil || pause || minutesDuSort !== null) && minutes > 0) elapsedChange = dire({ sorte: "temps_passe", mesures: { minutes }, texte: phraseDuree(minutes, scene.time) });
      if (enRoute && route) {
        // V5-11 : la scène retient les pas faits hors des routes de la carte.
        const pas = route.pas ? retenirLesPas(scene.contreeWalked, route.pas.pays, route.pas.cases) : undefined;
        const suite: typeof scene = { ...scene, voyage: route.voyage, ...(pas ? { contreeWalked: pas } : {}) };
        if (!route.voyage) delete suite.voyage;
        scene = suite;
      }
      // V3.2-235 — un changement de moyen ou d'allure sans reprise de la route : il se retient, l'horloge suit son cours.
      if (route && route.minutes === null && route.voyage && scene.voyage) scene = { ...scene, voyage: route.voyage };
      if (sommeil?.repos === "applique" && !nuit && !hantise?.tourmente) scene = { ...scene, lastLongRestEnd: { ...(scene.lastLongRestEnd ?? {}), [params.entityId]: scene.time } };
      // V3.2-229 — ce qui a été dormi se garde, pour reprendre le repos long ; une nuit complète l'efface.
      if (sommeil && nuit) {
        const dormies = (reprise?.dormies ?? 0) + nuit.minutesDormies;
        scene = { ...scene, sommeilCoupe: { ...(scene.sommeilCoupe ?? {}), [params.entityId]: { dormies, interruptions: (reprise?.interruptions ?? 0) + 1, fin: scene.time } } };
      } else if (sommeil && scene.sommeilCoupe?.[params.entityId]) {
        const autres = { ...scene.sommeilCoupe };
        delete autres[params.entityId];
        scene = { ...scene, sommeilCoupe: Object.keys(autres).length > 0 ? autres : undefined };
      }
    }
    // V3.1-216 — la reaction se paie ici, et pas avant : `startTurn` vient de
    // remettre le budget a neuf, une depense posee plus tot aurait disparu.
    for (const who of params.reactors ?? []) {
      const apres: ActionBudget = spendFromBudget(budgetOf(scene, who, ctx.sheet.speed.value), "reaction").budget;
      scene = { ...scene, budgets: { ...scene.budgets, [who]: apres } };
    }
    for (const id of [record.eventId, applicationEventId].filter((i): i is string => i !== null)) {
      scene = rememberEvent(scene, id);
    }
    // V3.2-171 — dans la rue, une phrase de flânerie (« je descends la rue vers le sud ») change de tronçon avant
    // de poser les positions : le récit reçoit déjà la rue d'arrivée. Ceux qui marchent au contact suivent.
    const surLaRoute = route !== null && route.minutes !== null;
    // V4-65 : en combat, « je m'éloigne » est un recul dans la mêlée (attaques d'opportunité), pas une flânerie.
    const reculEnCombat = scene.activeCombatId !== null && estRetraite(params.text, RETREAT_VERBS_FR);
    // V4-20 : un lieu nommé (« je vais à la place du Marché ») l'emporte sur la flânerie.
    const flanerie = params.choiceKind !== null && !surLaRoute && !reculEnCombat && !deplacementLu && rueDuPlanCourant(scene) ? lireFlanerie(params.text, FLANERIE_FR) : null;
    if (flanerie) {
      try {
        const pas = await flanerDansLaScene(supabase, {
          scene,
          cible: flanerie,
          worldId: ctx.worldId,
          campaignId: params.campaignId,
          userId: params.callerId,
          suivent: [params.entityId, ...presentsIci(scene).filter((p) => p.zone === "engaged").map((p) => p.entityId)],
        });
        scene = pas.scene;
        if (pas.fait) faitsDuPlan = [...faitsDuPlan, pas.fait];
        if (pas.bouge) {
          planDuTour = null;
          sceneDeplacee = true;
        }
      } catch (e) {
        // Le tour passe d'abord : le personnage reste sur son tronçon.
        console.error("Flânerie dans les rues non appliquée", e);
      }
    }
    // V3.2-125 — les positions dans le plan de la pièce, et un déplacement écrit (« je m'approche du comptoir »).
    // Une chaîne résolue (`choiceKind: null`) poursuit un tour déjà placé : rien à refaire.
    if (params.choiceKind !== null && !surLaRoute) {
      try {
        const place = await placerDansLePlan(supabase, scene, {
          pcId: params.entityId,
          text: params.text,
          lu: planDuTour,
          vitesse: feetToPlanMetres(ctx.sheet.speed.value),
          taille: ctx.sheet.size.value,
          opportunite: { campaignId: params.campaignId, callerId: params.callerId, locale: params.locale },
          // V4-91 : grimper, nager, voler, sauter en combat.
          autrement: {
            vitesses: Object.fromEntries(
              (["climb", "swim", "fly"] as const).flatMap((k) => (ctx.sheet.speeds[k] ? [[k, feetToPlanMetres(ctx.sheet.speeds[k]!.value)]] : [])),
            ),
            saut: { long: ctx.sheet.jump.long, high: ctx.sheet.jump.high },
            worldId: ctx.worldId,
          },
          remarquer: {
            sens: {
              passive: ctx.sheet.passives.perception.value,
              darkvision: ctx.sheet.senses.darkvision?.value ?? 0,
              light: ctx.sheet.light,
            },
            campaignId: params.campaignId,
            worldId: ctx.worldId,
            callerId: params.callerId,
            eventId: record.eventId,
          },
        });
        scene = place.scene;
        faitsDuPlan = [...faitsDuPlan, ...place.faits];
        indicesRemarques = place.remarques;
      } catch (e) {
        // Le tour passe d'abord : sans plan, les zones restent celles d'avant.
        console.error("Positions dans le plan non mises à jour", e);
      }
    }
    // V3.2-213 — Détection de la magie, tenue par concentration : posée au lancer, redite à chaque tour tant qu'elle dure.
    try {
      const tenue = await detectionDuTour(supabase, { scene, record, ctx, campaignId: params.campaignId, entityId: params.entityId, locale: params.locale });
      scene = tenue.scene;
      if (tenue.fait) faitsDuPlan = [...faitsDuPlan, tenue.fait];
      // V4-191 : la Perception divine vient de dire ce qu'elle perçoit ; posée après la relecture, elle se redit dès le tour suivant.
      if (paladin?.detection) scene = { ...scene, detection: { ...(scene.detection ?? {}), [params.entityId]: paladin.detection } };
    } catch (e) {
      // Le tour passe d'abord : la détection se redira au prochain.
      console.error("Détection de la magie non relue", e);
    }
    // V4-116 (G1, contenir) — « je range la corde dans le sac sans fond » : le sac change, le poids porté aussi.
    if (params.choiceKind === "free") {
      try {
        const range = await rangerDansLeSacSolo(supabase, { ctx, text: params.text, callerId: params.callerId, campaignId: params.campaignId });
        if (range) faitsDuPlan = [...faitsDuPlan, range.fait];
        // V4-197 (Carte stellaire) — « je sors ma carte », « je range ma carte » : prendre en main ou ranger un objet du sac.
        else {
          const tenue = await tenirEnMainSolo(supabase, { ctx, text: params.text, callerId: params.callerId, campaignId: params.campaignId });
          if (tenue) faitsDuPlan = [...faitsDuPlan, tenue.fait];
          // V4-197 (Illusion guérisseuse, esquisse A) — « je soignerai Ysolde » : qui le soin de fin ira trouver.
          else if (params.campaignId) {
            const nomme = await soinNommeEnSolo(supabase, { ctx, text: params.text, campaignId: params.campaignId, scene });
            if (nomme) {
              scene = nomme.scene;
              faitsDuPlan = [...faitsDuPlan, nomme.fait];
            }
          }
        }
      } catch (e) {
        // Le tour passe d'abord : l'objet reste où il était.
        console.error("Objet non rangé dans le sac", e);
      }
    }
    // V4-116 (G1, G2, G3) — le monde répond aux sorts : objets et illusions dans la scène, voyage lointain ; ce que voit le personnage des illusions.
    try {
      const monde = await mondeDuTour(supabase, {
        scene,
        record,
        campaignId: params.campaignId,
        pcId: params.entityId,
        text: params.text,
        jetDInvestigation: () => serverRng.nextInt(20) + 1 + ctx.sheet.skills.investigation.mod,
        passives: { perception: ctx.sheet.passives.perception.value, insight: ctx.sheet.passives.insight.value, callerId: params.callerId },
      });
      scene = monde.scene;
      faitsDuPlan = [...faitsDuPlan, ...monde.faits];
      lieuLointain = monde.lieu;
      mimiqueTouchee = monde.mimique ?? null;
      appatSuivi = monde.appat ?? null;
    } catch (e) {
      // Le tour passe d'abord : le monde se relira au prochain.
      console.error("Le monde n'a pas répondu au sort", e);
    }
    // V5-40 — voir à travers, lire les pensées, effacer un souvenir : lus et écrits une fois l'événement du tour connu.
    const esprits = record.detail.esprit as EspritTouche[] | undefined;
    if (esprits?.length) {
      try {
        const r = await espritDuTour(supabase, { touches: esprits, scene, campaignId: params.campaignId, worldId: ctx.worldId, locale: params.locale, pcId: params.entityId, callerId: params.callerId, eventId: record.eventId, text: params.text });
        scene = r.scene;
        faitsDuPlan = [...faitsDuPlan, ...r.faits];
      } catch (e) {
        // Le tour passe d'abord ; le récit ne doit rien inventer de ce qui n'a pas été lu.
        console.error("Le sort n'a pas pu toucher l'esprit de sa cible", e);
        faitsDuPlan = [...faitsDuPlan, "Le sort n'apprend rien : ne dis rien de ce que la cible pense, cache ou oublie."];
      }
    }
    // V3.2-220 — l'aide du familier sert à une attaque, puis tombe.
    if ((params.choiceKind === "weapon_attack" || params.choiceKind === "cast_spell") && scene.aideRecue?.includes(params.entityId)) {
      const restent = scene.aideRecue.filter((id) => id !== params.entityId);
      scene = { ...scene, aideRecue: restent.length > 0 ? restent : undefined };
    }
    // V3.2-220 — Appel de familier : le familier apparaît (ou reparaît) ; sinon, une phrase d'éclaireur l'envoie voir une pièce voisine.
    if (params.choiceKind !== null) {
      try {
        const sortLance = (record.detail.spell as { key?: string } | undefined)?.key;
        if (sortLance === APPEL_DE_FAMILIER) {
          const appel = await appelerFamilier(supabase, { worldId: ctx.worldId, callerId: params.callerId, scene, pc: { id: params.entityId, nom: ctx.entityName }, texte: params.text });
          if ("erreur" in appel) faitsDuPlan = [...faitsDuPlan, appel.erreur];
          else {
            scene = appel.scene;
            faitsDuPlan = [...faitsDuPlan, appel.fait];
          }
        } else if (!scene.activeCombatId) {
          const vu = await eclairerParLeFamilier(supabase, { scene, pcId: params.entityId, texte: params.text });
          if (vu) faitsDuPlan = [...faitsDuPlan, vu];
        }
      } catch (e) {
        // Le tour passe d'abord ; le familier se rappellera au prochain lancer.
        console.error("Familier non appelé", e);
      }
    }
    // V4-195 — Animation des morts : chaque mort-vivant a sa page, suit le personnage et se bat dans son camp ;
    // relancé sur ceux qu'il tient déjà, le sort prolonge l'emprise de 24 heures. Puis, à chaque tour, l'emprise échue prend fin.
    if (params.choiceKind !== null) {
      try {
        const sort = record.detail.spell as { key?: string; slot_level?: number } | undefined;
        if (sort?.key === ANIMATION_DES_MORTS && !record.detail.fizzled && !record.detail.countered) {
          const animes = await animerDesMortsSolo(supabase, { worldId: ctx.worldId, campaignId: params.campaignId, callerId: params.callerId, scene, pc: { id: params.entityId, nom: ctx.entityName }, slotLevel: sort.slot_level ?? 3, texte: params.text, locale: params.locale });
          scene = animes.scene;
          faitsDuPlan = [...faitsDuPlan, ...animes.faits];
        }
      } catch (e) {
        // Le tour passe d'abord : les cadavres restent des cadavres, l'emplacement est dépensé.
        console.error("Morts non animés", e);
      }
    }
    // V4-197 (Compagnon primitif) — appeler la bête, la ramener, et son Repos long avec celui du personnage.
    if (params.choiceKind !== null) {
      try {
        const bete = await compagnonDuTour(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, scene, texte: params.text, reposLong: sommeil?.repos === "applique" && !hantise?.tourmente, locale: params.locale });
        scene = bete.scene;
        faitsDuPlan = [...faitsDuPlan, ...bete.faits];
      } catch (e) {
        // Le tour passe d'abord : la bête s'appellera au prochain.
        console.error("Compagnon non appelé", e);
      }
    }
    try {
      const echues = await echeancesDesMortsAnimes(supabase, { campaignId: params.campaignId, scene, pc: { id: params.entityId, nom: ctx.entityName } });
      scene = echues.scene;
      faitsDuPlan = [...faitsDuPlan, ...echues.faits];
    } catch (e) {
      // Le tour passe d'abord : l'emprise échue se relira au prochain.
      console.error("Emprise des morts-vivants non relue", e);
    }
    // V3.2-219 — la préparation des sorts : ouverte par le repos long de ce tour, refermée par l'action suivante.
    if (params.choiceKind !== null) {
      try {
        const prep = await preparationDuTour(supabase, { scene, entityId: params.entityId, campaignId: params.campaignId, dort: (sommeil?.repos === "applique" && !hantise?.tourmente) || (pause?.repos === "applique" && ctx.sheet.features.some((f) => f.key === MEMORIZE_SPELL)), grimoire: hasSpellbook(ctx.spellcastingData) });
        scene = prep;
      } catch (e) {
        // Le tour passe d'abord : la préparation se refermera au prochain.
        console.error("Préparation des sorts non refermée", e);
      }
    }
    // V4-47 — la loi du lieu : les actes que ce tour a fait voir, puis la réponse du personnage à la garde ou la suite de son affaire.
    try {
      const qui = { campaignId: params.campaignId, pcEntityId: params.entityId, sessionEventId: record.eventId ?? null };
      scene = await jugerLesActes(supabase, { ...qui, scene, actes: actesVus });
      if (params.choiceKind !== null) {
        const suite = await suivreLaJustice(supabase, { ...qui, scene, texte: params.text, callerId: params.callerId });
        scene = suite.scene;
        faitsDeLaJustice.push(...suite.faits);
      }
      // V4-88 — un échange sous le manteau a pu être vu ; et la garde de la ville où le personnage arrive a pu le fouiller.
      const lotsAuNoir = lotsDuTrafic(record.detail);
      if (record.eventId && (lotsAuNoir > 0 || (route?.contrebande && route.lieu))) {
        const ou = {
          worldId: ctx.worldId, campaignId: params.campaignId, sessionEventId: record.eventId, callerId: params.callerId, pcEntityId: params.entityId, pcName: ctx.entityName,
          placeId: scene.locationId, hour: scene.time.day * 24 + scene.time.hour, presentIds: presentsIci(scene).map((x) => x.entityId), anonymousWitnesses: esquissesIci(scene).length,
        };
        const suite = lotsAuNoir > 0 ? await risqueDuTrafic(supabase, { ou, scene, lots: lotsAuNoir }) : await prisALaPorte(supabase, { ou: { ...ou, presentIds: [], anonymousWitnesses: 1 }, scene, cityId: route!.lieu!, ...route!.contrebande! });
        scene = suite.scene;
        faitsDeLaJustice.push(...suite.faits);
      }
    } catch (e) {
      // Le tour passe d'abord : l'affaire, si elle existe, suivra son cours au prochain.
      console.error("Loi du lieu non appliquée", e);
    }
    // V4-49 — les usages du lieu que le personnage demande, et sa demande en mariage : le moteur répond, le récit le dit.
    if (params.choiceKind !== null) {
      try {
        const lui = { campaignId: params.campaignId, worldId: ctx.worldId, pcEntityId: params.entityId, pcName: ctx.entityName, callerId: params.callerId, sessionEventId: record.eventId ?? null };
        // V4-348 — ce qu'il fait dire, dément ou fait taire. La phrase a sa réponse : elle n'est ni une demande, ni un paiement.
        const compte = await reglerLesBruits(supabase, { ...lui, scene });
        const parole = await repondreSurLaParole(supabase, { ...lui, scene: compte.scene, texte: params.text });
        // V4-375 — ce qu'il comprend d'ici, l'interprète qu'il engage, la langue qu'il dit parler.
        const langues = await vivreSesLangues(supabase, { ...lui, scene: parole.scene, texte: parole.faits.length > 0 ? "" : params.text, fiche: ctx });
        scene = langues.scene;
        faitsDeLaJustice.push(...compte.faits, ...parole.faits, ...langues.faits);
        const qui = { ...lui, texte: parole.faits.length > 0 || langues.repondu ? "" : params.text };
        // V4-331 — et ce qu'il répond à sa maison : une proposition, une dette, sa part de travail.
        const maison = await repondrePourLaMaison(supabase, { ...qui, scene });
        // V4-351 — son logis : le prendre, le quitter, régler ce qu'il doit.
        const logis = await repondrePourLeLogis(supabase, { ...qui, scene: maison.scene });
        // V4-294 — ce qu'il achète, loue ou vend, et ce qu'il répond à qui ne paie plus.
        const terres = await repondreDeSesBiens(supabase, { ...qui, scene: logis.scene });
        // V4-385 — les bêtes qu'il achète, garde ou vend.
        const troupeau = terres.faits.length > 0 ? { scene: terres.scene, faits: [] } : await repondreDeSonTroupeau(supabase, { ...qui, scene: terres.scene });
        const biens = { scene: troupeau.scene, faits: [...terres.faits, ...troupeau.faits] };
        // V4-296 — qui il embauche à la saison, renvoie, paie mieux ou moins.
        const gens = await repondreDeSesGens(supabase, { ...qui, scene: biens.scene });
        // V4-295 — l'atelier ou l'échoppe qu'il ouvre dans ses murs, ses prix, ses réserves.
        const commerce = gens.faits.length > 0 ? { scene: gens.scene, faits: [] } : await repondreDeSonCommerce(supabase, { ...qui, scene: gens.scene, outils: ctx.sheet.toolProficiencies });
        // V4-297 — ce qu'il confie à quelqu'un, reprend, vérifie ou réclame.
        const confie = commerce.faits.length > 0 ? { scene: commerce.scene, faits: [] } : await repondreDeSesDelegations(supabase, { ...qui, scene: commerce.scene, jet: jetDeCompetenceDuServeur(ctx.sheet.skills) });
        // V4-298 — briguer une charge, faire campagne, prendre une loi, répondre à la colère.
        const regne = maison.faits.length + biens.faits.length + gens.faits.length + commerce.faits.length + confie.faits.length === 0 ? await repondreDeSonPouvoir(supabase, { ...qui, scene: confie.scene, jet: jetDeCompetenceDuServeur(ctx.sheet.skills) }) : { scene: confie.scene, faits: [] };
        // V4-387 — un enfant : en vouloir un, le nommer, le confier, renoncer.
        const enfants = maison.faits.length + biens.faits.length + gens.faits.length + commerce.faits.length + confie.faits.length + regne.faits.length === 0 ? await suivreLesEnfants(supabase, { ...qui, scene: regne.scene }) : { scene: regne.scene, faits: [] };
        const intime = await suivreLIntime(supabase, { ...qui, scene: enfants.scene });
        scene = intime.scene;
        faitsDeLaJustice.push(...maison.faits, ...logis.faits, ...biens.faits, ...gens.faits, ...commerce.faits, ...confie.faits, ...regne.faits, ...enfants.faits, ...intime.faits);
        // V4-388 — la cour, le baiser, la nuit : ce qu'il demande, ce qu'on lui demande, et la réponse.
        if (intime.faits.length + enfants.faits.length + regne.faits.length === 0) {
          const avances = await suivreLesAvances(supabase, { ...qui, scene, interlocuteur: echange?.npcId ?? null });
          scene = avances.scene;
          faitsDeLaJustice.push(...avances.faits);
        }
        // V4-339 — les milieux de l'ombre : y être, s'y faire introduire, les couvrir ou les livrer.
        const milieux = await suivreLesMilieux(supabase, { ...qui, scene, lanceDesSorts: ctx.sheet.spellcasting !== undefined || ctx.sheet.grantedSpells.length > 0 });
        scene = milieux.scene;
        faitsDeLaJustice.push(...milieux.faits);
        // V4-342 — ce qu'il répond au pouvoir (son impôt, l'appel, un engagement), et à qui soigne.
        const pouvoir = regne.faits.length === 0 ? await repondreAuPouvoir(supabase, { ...qui, scene, fiche: ctx }) : { scene, faits: [] };
        scene = pouvoir.scene;
        faitsDeLaJustice.push(...pouvoir.faits);
        // V4-334 — son travail et le secours, si personne n'a déjà répondu à la même phrase.
        // V4-345 — ce qu'il apprend, lit ou transmet : ces phrases-là nomment un savoir, un livre ou une leçon.
        const savoir = maison.faits.length + logis.faits.length + regne.faits.length + enfants.faits.length + pouvoir.faits.length === 0 && !sEntraine ? await repondreSurLeSavoir(supabase, { ...qui, scene, fiche: ctx }) : { scene, faits: [] };
        scene = savoir.scene;
        faitsDeLaJustice.push(...savoir.faits);
        if (maison.faits.length + logis.faits.length + confie.faits.length + regne.faits.length + enfants.faits.length + pouvoir.faits.length + savoir.faits.length === 0) {
          const travail = await repondreAuTravail(supabase, { ...qui, scene, fiche: ctx });
          scene = travail.scene;
          faitsDeLaJustice.push(...travail.faits);
          // V4-335 — emprunter, prêter, rendre.
          if (travail.faits.length === 0) {
            const credit = await repondreAuCredit(supabase, { ...qui, scene, fiche: ctx });
            scene = credit.scene;
            faitsDeLaJustice.push(...credit.faits);
          }
        }
      } catch (e) {
        // Le tour passe d'abord : la demande restera sans réponse du moteur, le récit la verra comme une parole.
        console.error("Intime du lieu non suivi", e);
      }
      // V4-271 — les coutumes du lieu : sa tenue, ce qu'il fait contre l'usage, l'hospitalité qu'on lui offre.
      try {
        const sort = record.detail.fizzled || record.detail.countered ? null : ((record.detail.spell as { key?: string } | undefined)?.key ?? null);
        const coutumes = await vivreLesCoutumes(supabase, { campaignId: params.campaignId, worldId: ctx.worldId, pcEntityId: params.entityId, pcName: ctx.entityName, callerId: params.callerId, sessionEventId: record.eventId ?? null, scene, texte: params.text, fiche: ctx, sort, echange: echangeConclu(record.detail.trade), victimes: actesVus.map((a) => ({ id: a.victimId ?? null, kind: a.kind })), defaut: defautDeCredit });
        scene = coutumes.scene;
        faitsDeLaJustice.push(...coutumes.faits);
      } catch (e) {
        // Le tour passe d'abord : l'usage bafoué se relèvera au prochain.
        console.error("Coutumes du lieu non suivies", e);
      }
    }
    // L'argent qu'il donne aux pauvres ou à un temple.
    let aumone = false;
    try {
      const don = await faireLAumone(supabase, { campaignId: params.campaignId, worldId: ctx.worldId, pcEntityId: params.entityId, pcName: ctx.entityName, callerId: params.callerId, sessionEventId: record.eventId ?? null, texte: params.text });
      aumone = don.faite;
      faitsDeLaJustice.push(...don.faits);
    } catch (e) {
      // Le tour passe d'abord : la bourse n'a pas bougé, le don se redira.
      console.error("Aumône non faite", e);
    }
    // V5-34 — sa foi : le rite, les actes qu'il déclare, et ce qu'elle pense de ce qu'il vient de faire.
    if (ctx.competences?.foi) {
      try {
        const sort = record.detail.fizzled || record.detail.countered ? null : ((record.detail.spell as { key?: string } | undefined)?.key ?? null);
        faitsDeLaJustice.push(...(await vivreSaFoi(supabase, ctx, { texte: params.text, hautsFaits: [...actesVus.map((a) => a.kind), ...(aumone ? (["charite"] as const) : [])], pratiques: pratiquesDuTour({ texte: params.text, sort, serment: defautDeCredit }), userId: params.callerId })));
      } catch (e) {
        // Le tour passe d'abord : le rite se redira au suivant.
        console.error("Foi du personnage non suivie", e);
      }
    }
    // V5-80 — sa foi aux yeux des autres : ce qu'on en voit, qui l'apprend, et ce qu'on en pense ici.
    try {
      const enVue = await vivreLaFoiEnVue(supabase, { campaignId: params.campaignId, worldId: ctx.worldId, pcEntityId: params.entityId, pcName: ctx.entityName, callerId: params.callerId, sessionEventId: record.eventId ?? null, scene, texte: params.text, fiche: ctx });
      scene = enVue.scene;
      faitsDeLaJustice.push(...enVue.faits);
    } catch (e) {
      // Le tour passe d'abord : qui a vu s'en souviendra au prochain geste.
      console.error("Foi en vue non suivie", e);
    }
    // V5-35 — son pacte : signer, demander davantage ou rompre.
    if (ctx.competences?.pacte) {
      try {
        faitsDeLaJustice.push(...(await vivreSonPacte(supabase, ctx, { texte: params.text, userId: params.callerId })));
      } catch (e) {
        // Le tour passe d'abord : la parole donnée se redira au suivant.
        console.error("Pacte du personnage non suivi", e);
      }
    }
    // V4-274 — les vies des gens d'ici : ce que le personnage leur a fait, et qui il rencontre.
    try {
      scene = await suivreLesVies(supabase, { worldId: ctx.worldId, pcEntityId: params.entityId, scene, interlocuteur: echange?.npcId ?? null, actes: { actes: actesVus, trade: record.detail.trade, service: record.detail.service, derobes: derobesDuTour } });
    } catch (e) {
      // Le tour passe d'abord : la rencontre se notera au suivant.
      console.error("Vies des gens non suivies", e);
    }
    if (record.detail.releve) scene = { ...scene, blessures: sansLeCorpsDe(scene.blessures, record.detail.releve) };
    await putSceneState(supabase, { campaignId: params.campaignId, state: scene, updatedBy: params.callerId });
    // V4-196 — une mimique touchée se révèle : elle prend corps, ouvre le combat et tient le personnage Agrippé.
    if (mimiqueTouchee) {
      try {
        const r = await laMimiqueSeRevele(supabase, { worldId: ctx.worldId, campaignId: params.campaignId, callerId: params.callerId, pcEntityId: params.entityId, locale: params.locale, apparence: mimiqueTouchee.apparence });
        faitsDuPlan = [...faitsDuPlan, ...r.faits];
        embuscade = embuscade || r.combat;
        scene = (await getSceneState(supabase, params.campaignId)) ?? scene;
      } catch (e) {
        // Le tour passe d'abord : la mimique, révélée, reste sans fiche ni combat.
        console.error("Mimique non matérialisée", e);
      }
    }
    // V4-198 — le personnage a suivi le bruit trompeur d'un PNJ hostile : il l'attendait caché, le combat s'ouvre.
    if (appatSuivi) {
      try {
        const r = await lAppatSeReferme(supabase, { campaignId: params.campaignId, callerId: params.callerId, pcEntityId: params.entityId, locale: params.locale, lanceurId: appatSuivi.lanceurId, complices: appatSuivi.complices, dejoue: appatSuivi.dejoue, perceptionPassive: ctx.sheet.passives.perception.value });
        faitsDuPlan = [...faitsDuPlan, ...r.faits];
        embuscade = embuscade || r.combat;
        scene = (await getSceneState(supabase, params.campaignId)) ?? scene;
      } catch (e) {
        // Le tour passe d'abord : la voix s'est tue, le PNJ attend encore.
        console.error("Embuscade de l'appât non ouverte", e);
      }
    }
    // V3.2-225 — la scène quitte le lieu : la page de la route, ou la ville d'arrivée (découverte, alentours, réputation).
    // V4-116 (G3) : un voyage lointain (Téléportation, Mot de retour) pose la scène à l'arrivée, sans route.
    const versLieu = route?.lieu ?? lieuLointain;
    if (versLieu && versLieu !== scene.locationId) {
      try {
        const sessionId = record.eventId ? (await getSessionEventById(supabase, record.eventId))?.session_id : undefined;
        scene = await setScene(supabase, { campaignId: params.campaignId, worldId: ctx.worldId, locationId: versLieu, present: [params.entityId], callerId: params.callerId, sessionId, pcEntityId: params.entityId });
      } catch (e) {
        console.error("Voyage : la scène n'a pas changé de lieu", e);
      }
    }
    // V4-20 — le déplacement lu dans la phrase : le récit reçoit l'arrivée comme un fait établi.
    if (deplacementLu && !(versLieu && versLieu !== sceneBefore?.locationId)) {
      try {
        const sessionId = record.eventId ? (await getSessionEventById(supabase, record.eventId))?.session_id : undefined;
        const fait = await appliquerLeDeplacement(supabase, { lecture: deplacementLu, scene, text: params.text, worldId: ctx.worldId, campaignId: params.campaignId, callerId: params.callerId, pcEntityId: params.entityId, sessionEventId: record.eventId, ...(sessionId ? { sessionId } : {}) });
        faitsDuPlan = [...faitsDuPlan, ...fait.faits];
        if (fait.bouge) {
          sceneDeplacee = true;
          scene = (await getSceneState(supabase, params.campaignId)) ?? scene;
        }
      } catch (e) {
        // Le tour passe d'abord : le personnage reste où il est.
        console.error("Déplacement de la phrase non appliqué", e);
      }
    } else if (params.choiceKind !== null && scene.room?.anchored === false && !scene.activeCombatId) {
      // V3.2-19 : une esquisse de pièce que la personne nomme, ou visitée deux fois, entre dans le wiki.
      try {
        await ancrerLaPieceEsquissee(supabase, { scene, text: params.text, worldId: ctx.worldId, campaignId: params.campaignId, callerId: params.callerId, pcEntityId: params.entityId, sessionEventId: record.eventId });
      } catch (e) {
        console.error("Esquisse de pièce non ancrée", e);
      }
    }
    // V4-359 — un pas, une porte, une fouille, un mécanisme ou une prise dans un niveau de donjon. Aucune lecture quand la phrase n'y touche pas.
    if (niveau && !sceneDeplacee && !scene.activeCombatId && !versLieu && toucheLeNiveau(niveau, scene, { text: params.text, detail: record.detail })) {
      try {
        const sessionId = record.eventId ? (await getSessionEventById(supabase, record.eventId))?.session_id : undefined;
        donjon = await tourDansLeDonjon(supabase, { ...quiDescend(params, ctx, scene), text: params.text, detail: record.detail, ctx, ...(sessionId ? { sessionId } : {}) });
        if (donjon) {
          faitsDuPlan = [...faitsDuPlan, ...donjon.faits];
          embuscade = embuscade || donjon.combat;
          sceneDeplacee = donjon.bouge;
          scene = (await getSceneState(supabase, params.campaignId)) ?? scene;
        }
      } catch (e) {
        // Le tour passe d'abord : le niveau reste comme il était.
        console.error("Tour dans un donjon non joué", e);
      }
    }
    // V3.2-228 — à la halte, la scène est au campement ; repartir le quitte (la page de la route n'a pas de pièces).
    if (route && route.minutes !== null && scene) {
      const campement = { locationId: scene.locationId, name: CAMPEMENT, description: "Un feu de camp au bord du chemin.", anchored: false };
      const avant = scene.room ?? null;
      const apres = route.halte ? campement : avant?.name === CAMPEMENT ? null : avant;
      if (apres !== avant) {
        scene = { ...scene, room: apres };
        await putSceneState(supabase, { campaignId: params.campaignId, state: scene, updatedBy: params.callerId });
      }
    }
    // V4-215 — les gens croisés entrent dans la scène de la route ; ceux du tour d'avant restent derrière.
    if (route && route.minutes !== null && scene && (route.groupe || scene.sketches.some((s) => s.id.startsWith(PREFIXE_DU_PASSAGE)))) {
      const sceneDeRoute = scene;
      scene = (route.groupe?.gens ?? []).reduce<typeof scene>(
        (s, g) => addSketch(s, { id: g.id, name: g.titre, trueName: g.nom, trait: g.trait, archetype: g.archetype, zone: "near", timesSpoken: 0, locationId: s.locationId }),
        { ...sceneDeRoute, sketches: sceneDeRoute.sketches.filter((s) => !s.id.startsWith(PREFIXE_DU_PASSAGE)) }
      );
      await putSceneState(supabase, { campaignId: params.campaignId, state: scene, updatedBy: params.callerId });
    }
    // V3.2-227 — une rencontre hostile prend corps sur la route : une bête attaque d'emblée ;
    // des brigands se montrent et exigent la bourse (le combat s'ouvre si l'on refuse, attaque ou veut passer).
    // V3.2-234 — des brigands : leur cruauté et leur détermination, tirées à graine fixe, décident entre attaque et racket.
    if (route?.rencontre) {
      const bande = route.rencontre.bande;
      try {
        const humeur = route.rencontre.genre === "brigands" ? humeurDeLaBande(bande?.graine ?? route.rencontre.seed, (route.voyage?.regime ?? null) as RegimeValues | null) : null;
        const surgie = await surgirSurLaRoute({
          worldId: ctx.worldId,
          campaignId: params.campaignId,
          callerId: params.callerId,
          pcEntityId: params.entityId,
          locale: params.locale,
          ...route.rencontre,
          pcLevel: niveauDe(ctx),
          perceptionPassive: ctx.sheet.passives.perception.value,
          attaque: humeur === null || premierGeste(humeur) === "attaque",
        });
        route = { ...route, faits: [...route.faits, ...surgie.faits] };
        embuscade = surgie.combat;
        if (humeur && !surgie.combat && surgie.creatures.length > 0) {
          const lue = await getSceneState(supabase, params.campaignId);
          if (lue?.voyage) {
            await putSceneState(supabase, { campaignId: params.campaignId, state: { ...lue, voyage: { ...lue.voyage, racket: { ...humeur, creatures: surgie.creatures, noms: surgie.noms } } }, updatedBy: params.callerId });
            route = { ...route, faits: [...route.faits, exigence(`${bande ? `On exige, au nom de ${bande.chef},` : "Le chef de la bande exige"} ${PART_FR[partExigee(humeur)]} : payer, refuser ou se battre.`)] };
          }
        }
      } catch (e) {
        console.error("Rencontre de la route non matérialisée", e);
      }
    }
  }

  // V4-240 — le personnage vient d'entrer dans la ruine où une menace a sa source : ses créatures la défendent.
  if (scene?.locationId && scene.locationId !== sceneBefore?.locationId && !donjon && !embuscade && !scene.activeCombatId && !route?.rencontre) {
    try {
      const surgie = await defendreLaSource(supabase, {
        worldId: ctx.worldId,
        campaignId: params.campaignId,
        callerId: params.callerId,
        pcEntityId: params.entityId,
        locale: params.locale,
        pcLevel: niveauDe(ctx),
        perceptionPassive: ctx.sheet.passives.perception.value,
        locationId: scene.locationId,
        day: scene.time.day,
      });
      if (surgie.creatures.length > 0) {
        faitsDuPlan = [...faitsDuPlan, ...surgie.faits];
        embuscade = surgie.combat;
      }
    } catch (e) {
      console.error("Source d'une menace non défendue", e);
    }
    // V4-43 — un lieu d'aventure : la première fois, ce qu'on y voit et ce qui y est caché naissent, et ce qui l'occupe se défend.
    if (!embuscade) {
      try {
        const surgie = await arriverDansUnLieu(supabase, { ...quiDescend(params, ctx, scene), locationId: scene.locationId });
        faitsDuPlan = [...faitsDuPlan, ...surgie.faits];
        embuscade = surgie.combat;
      } catch (e) {
        console.error("Lieu d'aventure non ouvert à l'arrivée", e);
      }
    }
  }

  // V4-78 — la piste mène à la bête : l'approche (Discrétion), puis le combat, ou la bête qui détale.
  if (traque?.piste && scene && !embuscade && !scene.activeCombatId) {
    try {
      const levee = await approcherLaBete(supabase, { piste: traque.piste, worldId: ctx.worldId, campaignId: params.campaignId, callerId: params.callerId, pcEntityId: params.entityId, locale: params.locale, jetDeDiscretion: () => jetDeCompetenceDuServeur(ctx.sheet.skills)("stealth", "normal") });
      faitsDeLaTraque.push(...levee.faits);
      embuscade = levee.combat;
    } catch (e) {
      console.error("Approche de la bête non jouée", e);
    }
  }

  // V3.2-234 — la réponse aux brigands qui exigeaient la bourse, une fois la scène du tour écrite.
  if (racketEnAttente && scene) {
    try {
      const issue = await repondreAuRacket(supabase, { scene, text: params.text, campaignId: params.campaignId, callerId: params.callerId, pcEntityId: params.entityId, locale: params.locale, jetDeCompetence: jetDeCompetenceDuServeur(ctx.sheet.skills) });
      if (issue) {
        faitsDuRacket = issue.faits;
        embuscade = issue.combat;
      }
    } catch (e) {
      console.error("Réponse aux brigands non appliquée", e);
    }
  }

  // V4-237 — la réponse à qui est venu pour un tort du personnage (ou l'embuscade qu'il tend), une fois la scène du tour écrite.
  if (scene?.confrontation && !embuscade) {
    try {
      if (confrontationEnAttente && sessionDuTour === undefined && record.eventId) sessionDuTour = (await getSessionEventById(supabase, record.eventId))?.session_id;
      const issue = await repondreALaConfrontation(supabase, {
        scene,
        enAttente: confrontationEnAttente,
        text: params.text,
        campaignId: params.campaignId,
        worldId: ctx.worldId,
        callerId: params.callerId,
        pcEntityId: params.entityId,
        locale: params.locale,
        sessionId: sessionDuTour,
        perceptionPassive: ctx.sheet.passives.perception.value,
        jetDeCompetence: jetDeCompetenceDuServeur(ctx.sheet.skills),
      });
      if (issue) {
        faitsDesIntrigues.push(...issue.faits);
        embuscade = embuscade || issue.combat;
      }
    } catch (e) {
      console.error("Réponse à la confrontation non appliquée", e);
    }
  }

  marque("vie du monde (horloge, route, sommeil, survie, vols, intrigues, rues, plan, scène)");
  // V3.2-229 — une attaque dans la nuit : les créatures prennent corps et attaquent le personnage réveillé en sursaut.
  if (nuit?.rencontre) {
    try {
      const surgie = await surgirSurLaRoute({
        worldId: ctx.worldId,
        campaignId: params.campaignId,
        callerId: params.callerId,
        pcEntityId: params.entityId,
        locale: params.locale,
        ...nuit.rencontre,
        pcLevel: niveauDe(ctx),
        // V4-97 : la garde à gages voit venir l'attaque ; la meilleure Perception passive des deux contre la surprise.
        perceptionPassive: Math.max(ctx.sheet.passives.perception.value, veilleDeLaGarde(scene?.gages?.[params.entityId] ?? []) ?? 0),
        attaque: true,
      });
      faitsDeLaNuit = surgie.faits;
      embuscade = surgie.combat;
    } catch (e) {
      console.error("Attaque de la nuit non matérialisée", e);
    }
  }

  // V3.2-225 — la marche forcée fatigue : un niveau d'épuisement par JS raté.
  if (route && route.epuisement > 0) {
    const avant = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
    await applyRuntimeStateChange(supabase, {
      entityId: params.entityId,
      campaignId: params.campaignId,
      patch: { exhaustion: Math.min(6, avant.exhaustion + route.epuisement) },
      note: "Marche forcée",
      actor: "system",
      actorUserId: params.callerId,
    });
  }

  // V4-110 — la suffocation donne un niveau d'Épuisement par tour à bout de souffle ; respirer de nouveau les retire tous.
  if (souffle && (souffle.gagne > 0 || souffle.retire > 0)) {
    const avant = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
    await applyRuntimeStateChange(supabase, {
      entityId: params.entityId,
      campaignId: params.campaignId,
      patch: { exhaustion: Math.max(0, Math.min(6, avant.exhaustion + souffle.gagne - souffle.retire)) },
      note: souffle.retire > 0 ? "Respire de nouveau" : "Suffocation",
      actor: "system",
      actorUserId: params.callerId,
    });
  }

  // V3.2-106 : l'Épuisement des journées passées, avant le repos qui en retire un.
  if (repas || survie) await ecrireSurvie(supabase, { entityId: params.entityId, campaignId: params.campaignId, callerId: params.callerId, repas, bilan: survie });

  // Le repos lui-même : exactement celui du bouton de la fiche, sans avancer
  // l'horloge une seconde fois (elle vient d'avancer ci-dessus).
  let reposApplique = true;
  let reposChange: string | null = sommeil ? phraseRepos(sommeil.repos, dureeDuRepos, !!ctx.competences) : null;
  // V3.2-229 — une nuit coupée : jamais un repos long ; un repos court si l'on a dormi une heure (règles 2024).
  if (sommeil && nuit) {
    const heures = Math.floor(nuit.minutesDormies / 60);
    const court = valeurReposCourt(nuit.minutesDormies);
    reposChange = `${nuit.evenement.phrase} Le personnage se réveille après ${heures} h de sommeil : ${court ? "les bénéfices d'un repos court, pas d'un repos long" : "pas même un repos court"}. Se rendormir aussitôt reprend le repos long, avec une heure de plus.`;
    if (court) {
      // V3.2-218 : Restauration magique d'office, comme tout repos court du récit.
      const repos = await takeShortRest(supabase, { entityId: params.entityId, campaignId: params.campaignId, hitDiceSpent: {}, actorUserId: params.callerId, locale: params.locale, arcaneRecovery: true, ctx });
      if ("error" in repos) console.error("Repos court d'une nuit coupée non appliqué", repos.error);
      else if (repos.liens) reposChange = `${reposChange} ${repos.liens.join(" ")}`;
    }
  } else if (sommeil?.repos === "applique" && hantise?.tourmente) {
    // V4-184 : le Rêve terrifiant raté : pas de bénéfice du repos, et ses dégâts psychiques au réveil, par le même cœur.
    reposChange = hantise.phrase;
    const blessure = await applyResolvedEffects(supabase, {
      campaignId: params.campaignId,
      callerId: params.callerId,
      actor: { entityId: params.entityId, name: ctx.entityName, hpMax: ctx.sheet.hitPoints.max, speed: ctx.sheet.speed.value },
      scene,
      spend: null,
      effects: [{ action: "deal_damage", who: params.entityId, amount: hantise.tourmente.degats, damage_type: "psychic" }],
      note: "Hantise cauchemardesque",
      fromEventId: record.eventId,
      combatId: null,
    });
    changes.push(...blessure.changes);
    // V4-184 : le maximum de PV baisse des dégâts du Rêve (un effet qui dure, lu par `characterSheet()`, règle 16).
    const drain = effectToRow(hantise.tourmente.drain, hantise.tourmente.drain.effectId);
    await insertFeatureEffect(supabase, { campaignId: params.campaignId, bearer: { entityId: params.entityId }, label: drain.label, sourceKey: drain.source_key, modifiers: drain.modifiers as unknown as Json, duration: drain.duration as unknown as Json, payload: drain.payload as unknown as Json });
  } else if (sommeil?.repos === "applique") {
    const retireEpuisement = survie ? reposRetireEpuisement(survie.etat) : true;
    const repos = await takeLongRest(supabase, {
      entityId: params.entityId,
      campaignId: params.campaignId,
      actorUserId: params.callerId,
      locale: params.locale,
      advanceClock: false,
      retireEpuisement,
      ctx,
    });
    if ("error" in repos) {
      console.error("Repos long du récit non appliqué", repos.error);
      reposApplique = false;
      reposChange = "Le repos long n'a pas pu être appliqué à la fiche : prends-le depuis le bouton « Repos long ».";
    } else if (hasSpellbook(ctx.spellcastingData)) {
      reposChange = `${reposChange ?? ""} Tu peux changer tes sorts préparés dans l'onglet Magie, jusqu'à ta prochaine action.`.trim();
    }
    if (!("error" in repos)) {
      // V5-51 : les liens voulus se nouent pendant la nuit.
      if (repos.liens) reposChange = `${reposChange ?? ""} ${repos.liens.join(" ")}`.trim();
      try {
        const lutte = await afflictionsAuReposLong(supabase, { campaignId: params.campaignId, entityId: params.entityId, callerId: params.callerId });
        if (lutte.length > 0) reposChange = `${reposChange ?? ""} ${lutte.join(" ")}`.trim();
        // V4-95 : la sauvegarde qu'une malédiction demande après un Repos long (Possession démoniaque).
        const maudit = await maledictionsAuReposLong(supabase, { campaignId: params.campaignId, entityId: params.entityId, nom: "Le personnage", sauvegarde: (a) => sauvegardeDuPj(supabase, { campaignId: params.campaignId, worldId: ctx.worldId, entityId: params.entityId, ability: a }) });
        if (maudit.length > 0) reposChange = `${reposChange ?? ""} ${maudit.join(" ")}`.trim();
      } catch (e) {
        console.error("Afflictions au Repos long impossibles", e);
      }
    }
  }
  // V3.2-218 — le repos court lui-même : celui du bouton de la fiche, l'heure déjà passée ci-dessus, et
  // Restauration magique d'office. Les dés de vie : ceux que le joueur nomme, sinon ce que la blessure absorbe.
  if (pause?.repos === "trop_court") reposChange = phraseReposCourt("trop_court", null);
  if (pause?.repos === "applique") {
    try {
      const etat = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
      const des = hitDiceForShortRest({
        missing: Math.max(0, ctx.sheet.hitPoints.max - etat.hp.current),
        available: { ...ctx.hitDiceTotals, ...etat.hit_dice },
        conMod: ctx.sheet.abilities.con.mod,
        texte: params.text,
      });
      const repos = await takeShortRest(supabase, { entityId: params.entityId, campaignId: params.campaignId, hitDiceSpent: des, actorUserId: params.callerId, locale: params.locale, advanceClock: false, arcaneRecovery: true, ctx });
      if ("error" in repos) {
        console.error("Repos court du récit non appliqué", repos.error);
        reposApplique = false;
        reposChange = "Le repos court n\'a pas pu être appliqué à la fiche : prends-le depuis le bouton « Repos court ».";
      } else {
        const rendus = repos.slotsRecovered ? Object.entries(repos.slotsRecovered).map(([n, c]) => `${c} emplacement${c > 1 ? "s" : ""} du niveau ${n}`).join(", ") : null;
        reposChange = `${phraseReposCourt("applique", repos.hpHealed)}${rendus ? ` ${ctx.sheet.features.some((f) => f.key === "land-natural-recovery") ? "Ressourcement" : "Restauration magique"} : ${rendus} récupéré${rendus.includes("emplacements") ? "s" : ""}.` : ""}${repos.sorceryPointsRecovered ? ` Restauration ensorcelée : ${repos.sorceryPointsRecovered} point${repos.sorceryPointsRecovered > 1 ? "s" : ""} de sorcellerie récupéré${repos.sorceryPointsRecovered > 1 ? "s" : ""}.` : ""}`;
        if (repos.liens) reposChange = `${reposChange} ${repos.liens.join(" ")}`;
        // V4-129 — Mémorisation de sort : un sort préparé du grimoire peut être échangé, jusqu'à la prochaine action.
        if (ctx.sheet.features.some((f) => f.key === MEMORIZE_SPELL) && hasSpellbook(ctx.spellcastingData)) {
          reposChange = `${reposChange} Mémorisation de sort : tu peux échanger un sort préparé contre un autre du grimoire dans l'onglet Magie, jusqu'à ta prochaine action.`;
        }
      }
    } catch (e) {
      console.error("Repos court du récit interrompu", e);
      reposApplique = false;
      reposChange = "Le repos court n\'a pas pu être appliqué à la fiche : prends-le depuis le bouton « Repos court ».";
    }
  }
  if (hantise && !hantise.tourmente) reposChange = `${hantise.phrase} ${reposChange ?? ""}`.trim();
  if (sommeil?.repos === "applique" && !nuit && !hantise?.tourmente && survie && !reposRetireEpuisement(survie.etat)) {
    reposChange = `${reposChange ?? ""} La soif n'est pas étanchée : le repos ne retire pas l'Épuisement.`.trim();
  }
  // V4-315 — la ligne du repos est complète : son fait, pour la plume.
  if (reposChange !== null) reposChange = reposDit(reposChange, { sommeil: sommeil?.repos ?? null, pause: pause?.repos ?? null, nuit, hante: !!hantise?.tourmente, applique: reposApplique, heure: scene?.time.hour ?? null, enChemin: !!sceneBefore?.voyage && !fabrication });
  // V4-95 — goûter une potion inconnue, ou étudier un objet pendant le repos court qui vient d'être pris.
  let faitDIdentification: string | null = null;
  try {
    // V4-77 — goûter, manger, étudier ou montrer une plante du sac ; sinon, un objet inconnu.
    const quiAgit = { ctx, texte: params.text, worldId: ctx.worldId, campaignId: params.campaignId, userId: params.callerId, entityId: params.entityId };
    // V4-99 — un pied altéré d'abord : l'employer, l'étudier, le montrer.
    const pied = scene && !substancePrise && !recolte?.heure && dangersDuTour?.contexte ? await gesteSurUnPiedSolo(supabase, { ...quiAgit, scene, calendrier: dangersDuTour.contexte.calendar }) : null;
    const plante = pied ?? (scene && !substancePrise && !recolte?.heure ? await gesteDePlanteSolo(supabase, { ...quiAgit, scene }) : null);
    const reposCourtFait = pause?.repos === "applique" || (!!sommeil && !!nuit && valeurReposCourt(nuit.minutesDormies));
    const jour = scene?.time.day ?? 0;
    const jetDuTour = totalDuTest(record.detail, "arcana");
    // V4-407 — un objet assemblé se jauge, ou s'étudie, d'une phrase qui le nomme ; après une heure de repos, à fond.
    const appris = plante ? null : await gesteDeSavoirSolo(supabase, { ctx, texte: params.text, campaignId: params.campaignId, userId: params.callerId, jour, jet: jetDuTour, posement: reposCourtFait });
    faitDIdentification = plante?.join(" ") ?? appris ?? await identificationDuTourSolo(supabase, {
      worldId: ctx.worldId,
      campaignId: params.campaignId,
      arcanes: ctx.sheet.skills.arcana.mod,
      jour,
      jetDuTour,
      entityId: params.entityId,
      callerId: params.callerId,
      texte: params.text,
      reposCourtFait,
      ruleNameByKey: ctx.ruleNameByKey,
    });
    // V4-407 — ce qu'on porte se montre à chaque repos ; à la troisième fois, on le reconnaît.
    if (reposCourtFait || (reposApplique && sommeil?.repos === "applique" && !hantise?.tourmente)) {
      const montre = await noterLesManifestations(supabase, { ctx, campaignId: params.campaignId, userId: params.callerId, occasion: "repos" });
      // V4-410 — et le temps passe sur ce qu'on porte : dix ans au même poing, une nuit sur une terre marquée.
      const vecus = await hautsFaitsDuRepos(supabase, { campaignId: params.campaignId, userId: params.callerId, entityId: params.entityId, sac: ctx.inventoryData, long: !reposCourtFait });
      const dits = [...montre.faits, ...vecus];
      if (dits.length > 0) faitDIdentification = [faitDIdentification, ...dits].filter(Boolean).join(" ");
    }
  } catch (e) {
    console.error("[V4-95] Identification du tour impossible", e);
  }
  // V4-98 — sonder la magie du pays, ou demander à quelqu'un d'ici si ces terres sont maudites.
  let faitDeLaTerre: string | null = null;
  if (scene && dangersDuTour?.contexte) {
    try {
      faitDeLaTerre = await gesteSurLaTerreSolo(supabase, {
        scene, texte: params.text, worldId: ctx.worldId, campaignId: params.campaignId, userId: params.callerId, entityId: params.entityId, nom: ctx.entityName, calendrier: dangersDuTour.contexte.calendar,
        modArcanes: ctx.sheet.skills.arcana.mod, jetDuTour: totalDuTest(record.detail, "arcana"),
      });
    } catch (e) {
      console.error("Magie du pays non lue", e);
    }
  }
  marque("nuit, épuisement, survie et repos");
  // V4-111 (brique A5) : l'horloge du tour a pu passer l'aube ; les charges des objets reviennent (dés du serveur).
  let faitsDeLAube: string[] = [];
  try {
    faitsDeLAube = await rendreLesChargesDeLAube(supabase, { ctx, campaignId: params.campaignId, actorUserId: params.callerId });
  } catch (e) {
    console.error("Charges de l'aube non rendues", e);
    faitsDeLAube = ["Les charges de l'aube n'ont pas pu être rendues : le prochain tour réessaiera."];
  }
  // V4-94 — le temps du tour fait avancer poisons et contagions du personnage (24 heures, minuit, aube, incubation, onguent).
  // Une lecture de ses effets quand il n'en porte aucun.
  let faitsDesAfflictions: string[] = [];
  if (scene && (ctx.activeEffects ?? []).some((e) => e.affliction)) {
    try {
      faitsDesAfflictions = await avancerLesAfflictionsEnBase(supabase, { campaignId: params.campaignId, callerId: params.callerId, moment: { kind: "temps", jusqua: minuteDeJeu(scene.time) }, seulement: [params.entityId], note: "Le temps passe : poisons et maladies", moteur: MOTEUR_DES_AFFLICTIONS });
    } catch (e) {
      console.error("Afflictions au temps du tour impossibles", e);
    }
    // La convalescence : trois jours de repos écrits par la personne (la durée vient de sa phrase), puis le jet de la règle.
    const reposDit = sommeil !== null || pause !== null || premiereTournure(params.text, AFFLICTIONS_FR, ["convalescence"]) !== null;
    if (sceneBefore && reposDit && minuteDeJeu(scene.time) - minuteDeJeu(sceneBefore.time) >= MINUTES_PAR_JOUR) {
      try {
        faitsDesAfflictions.push(...(await soignerSesSevrages(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId })));
      } catch (e) {
        console.error("Soins d'un sevrage impossibles", e);
      }
    }
    if (sceneBefore && reposDit && convalescenceFaite(minuteDeJeu(scene.time) - minuteDeJeu(sceneBefore.time))) {
      try {
        faitsDesAfflictions.push(...(await convalescenceEnBase(supabase, { campaignId: params.campaignId, callerId: params.callerId, porteurs: [params.entityId] })));
      } catch (e) {
        console.error("Convalescence impossible", e);
      }
    }
  }
  const extra = [...(route?.faits ?? []), ...faitsDuRacket, ...(recolte ? [recolte.fait] : []), ...faitsDeLaRecolte, ...faitsDeLaTraque, ...(os?.faits ?? []), signeDeMagie, faitDeLaTerre, elapsedChange, ...faitsDeLaNuit, ...faitsDuPlan, ...faitsDuVol, ...(survie?.faits ?? []), ...faitsDeLaVie, ...faitsDesIntrigues, ...faitsQuiPesent, ...faitsDeLaJustice, ...(souffle?.faits ?? []), ...faitsDuMilieu, reposChange, faitDIdentification, ...faitsDeLAube, ...faitsDesAfflictions].filter((c): c is string => c !== null);

  // V4-64 : un geste hors budget est signalé, jamais refusé (ADR 0029).
  // V4-105 (D8) : un état l'interdit (Neutralisé, Étourdi…) : le journal le dit, en clair.
  const horsBudget = geste?.interdit
    ? [`${ctx.entityName} ne peut pas faire ce geste (${geste.interdit}) : hors règle.`]
    : geste?.over
      ? [`${ctx.entityName} : ce geste dépasse ce qui reste du tour (hors budget).`]
      : geste && "hordeBreaker" in geste && geste.hordeBreaker
        ? [`${ctx.entityName} enchaîne sur une autre créature de la horde (Briseur de hordes) : cette attaque ne coûte rien au tour.`]
        : [];
  const endette = (ctx.competences?.pacte?.pacte?.debt ?? null) !== null;
  return {
    record: { kind: record.kind, facts: record.facts, eventId: record.eventId, detail: record.detail },
    changes: [...changes, ...extra, ...horsBudget],
    hints,
    ignored,
    time: scene?.time ?? null,
    // V3.2-100 : la fiche est déjà calculée ici ; la narration en tire l'état du personnage sans la recalculer.
    actorHpMax: ctx.sheet.hitPoints.max,
    // Cette fonction n'appelle jamais de modele (turnIntent.noAi.test.ts le
    // verrouille) : la narration, si elle existe, est ajoutee par
    // l'appelant (app/api/solo/tour/route.ts), apres coup, jamais ici.
    narration: null,
    ...(extra.length + horsBudget.length > 0 || endette ? { duMonde: { faits: [...extra, ...horsBudget], types: faitsRecueillis(), ...(endette ? { dette: true as const } : {}) } } : {}),
    ...(indicesRemarques.length > 0 ? { indicesRemarques } : {}),
    ...(sceneDeplacee ? { sceneARelire: true as const } : {}),
    ...(embuscade ? { embuscade: true as const } : {}),
    ...(tourDuPj ? { tourDuPj } : {}),
  };
}

/**
 * V3.2-219 — esquisse A du grimoire : au réveil, les étoiles du grimoire se
 * rouvrent jusqu'à l'action suivante. Le repos long met la clé dans les choix
 * rouverts (`takeLongRest`) ; ici, le tour du repos inscrit le magicien dans la
 * scène, et le tour suivant retire la clé. Coût : aucune lecture hors de ce
 * tour suivant ; alors une lecture et une écriture de l'état de jeu.
 */
async function preparationDuTour(
  supabase: TypedClient,
  p: { scene: SceneState; entityId: string; campaignId: string; dort: boolean; grimoire: boolean }
): Promise<SceneState> {
  const ouverts = p.scene.preparationOuverte ?? [];
  const autres = ouverts.filter((id) => id !== p.entityId);
  if (p.dort && p.grimoire) return { ...p.scene, preparationOuverte: [...autres, p.entityId] };
  if (!ouverts.includes(p.entityId)) return p.scene;
  const etat = await getEntityRuntimeState(supabase, p.entityId, p.campaignId);
  // V4-129 : la Mémorisation de sort (repos court) se referme de la même façon.
  if (etat.choices_to_refresh.includes(PREPARED_SPELLS_REFRESH_KEY) || etat.choices_to_refresh.includes(MEMORIZE_REFRESH_KEY)) {
    await applyRuntimeStateChange(supabase, {
      entityId: p.entityId,
      campaignId: p.campaignId,
      patch: { choices_to_refresh: withoutRefresh(withoutRefresh(etat.choices_to_refresh, PREPARED_SPELLS_REFRESH_KEY), MEMORIZE_REFRESH_KEY) },
      note: "Sorts préparés : la liste est arrêtée",
      sessionId: await getOrOpenSessionForCampaign(supabase, p.campaignId),
      actor: "system",
    });
  }
  return { ...p.scene, preparationOuverte: autres.length > 0 ? autres : undefined };
}

/**
 * V3.2-213 — « Pour toute la durée, vous percevez la présence des effets
 * magiques dans un rayon de 9 m. » Le tour qui lance le sort l'inscrit dans la
 * scène avec son heure de fin ; chaque tour suivant redit les auras de la pièce
 * où se tient le personnage, tant que l'heure n'est pas passée et que sa
 * concentration porte encore sur ce sort. Coût : aucune lecture sans détection
 * en cours ; sinon l'état de jeu et les lectures de `aurasMagiquesAPortee`.
 */
async function detectionDuTour(
  supabase: TypedClient,
  p: { scene: SceneState; record: { detail: Record<string, unknown> }; ctx: CharacterActionContext; campaignId: string; entityId: string; locale: Locale }
): Promise<{ scene: SceneState; fait: string | null }> {
  const lancee = p.record.detail.detect as { rounds?: number | null; reveal?: RevealSpec } | undefined;
  const sort = p.record.detail.spell as { key?: string; label?: string } | undefined;
  const autres = { ...(p.scene.detection ?? {}) };
  delete autres[p.entityId];
  if (lancee && sort?.key) {
    const until = detectionUntil(p.scene.time, lancee.rounds ?? 100);
    // V4-112 (C16) : une détection qui n'est pas celle de la magie garde ce qu'elle révèle et son nom.
    const revele = lancee.reveal && lancee.reveal.what !== "magic" ? { reveal: lancee.reveal, ...(sort.label ? { label: sort.label } : {}) } : {};
    return { scene: { ...p.scene, detection: { ...autres, [p.entityId]: { spellKey: sort.key, until, ...revele } } }, fait: null };
  }
  const tenue = p.scene.detection?.[p.entityId];
  if (!tenue) return { scene: p.scene, fait: null };
  const sans = { ...p.scene, detection: Object.keys(autres).length > 0 ? autres : undefined };
  if (!detectionHolds(tenue.until, p.scene.time)) {
    return { scene: sans, fait: tenue.reveal ? `${tenue.label ?? "La détection"} prend fin.` : `Détection de la magie prend fin : ${p.ctx.entityName} ne perçoit plus la magie.` };
  }
  const etat = await getEntityRuntimeState(supabase, p.entityId, p.campaignId);
  // V4-191 : la Perception divine se tient sans concentration (10 minutes), et cesse quand le personnage est Neutralisé.
  if (tenue.concentration === false) {
    if (empecheDAgir(etat.conditions)) return { scene: sans, fait: `${tenue.label ?? "La détection"} prend fin.` };
  } else if (etat.concentration?.spell_key !== tenue.spellKey) return { scene: sans, fait: null };
  if (tenue.reveal) {
    const fait = await revelationSolo(supabase, { campaignId: p.campaignId, worldId: p.ctx.worldId, locale: p.locale, casterEntityId: p.entityId, casterName: p.ctx.entityName, spellLabel: tenue.label ?? "Détection", reveal: tenue.reveal, scene: p.scene });
    return { scene: p.scene, fait };
  }
  const auras = await aurasMagiquesAPortee(supabase, { campaignId: p.campaignId, rulesetId: p.ctx.rulesetId, casterEntityId: p.entityId, casterName: p.ctx.entityName, scene: p.scene });
  return { scene: p.scene, fait: magicAurasFact(p.ctx.entityName, auras) };
}
