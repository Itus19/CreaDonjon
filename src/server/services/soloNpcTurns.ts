import "server-only";
import { raconterLeCombat } from "@/src/server/services/combatRaconte";
import { MARQUE_BRULE, auFeuSurLePlan } from "@/src/core/rules/toileQuiBrule";
import { effondrerLesZonesDe, eteindreLesFeuxDe, exposerLesToilesAuFeu } from "@/src/server/services/toileEnFeu";
import { MARQUE_EFFONDREE } from "@/src/core/rules/toileSansAppui";
import { attaqueDesarmee, MARQUE_DESARME } from "@/src/core/rules/desarmement";
import { etatsVusPar } from "@/src/core/rules/reveleALaSource";
import { RAISON_DU_VENT_FORT, ventFortSurLaScene } from "@/src/core/rules/milieu";
import { rendreLesMunitionsTirees } from "@/src/server/services/tirDuPj";
import { DEFENSE_MULTIATTAQUE, defensesMultiattaqueEteintes, lireDefenseMultiattaque, poserDefenseMultiattaque } from "@/src/core/rules/rodeur";
import { clesDesAptitudes } from "@/src/core/rules/sheet";
import { MARQUE_HESITATION, modDeLutte } from "@/src/core/rules/moine";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { issuesImposeesParLesZones } from "@/src/server/services/issuesDesZones";
import { coupsDEmpoignade, deriveDesZones, tenueDuCoup, zonesAuMomentEnSolo } from "@/src/server/services/zonesALaTable";
import { ecrireLaTenue } from "@/src/server/services/tenueDEtat";
import { tenueDuCavalier } from "@/src/server/services/pouvoirsDuConvoqueTable";
import { beneficiaireDesPvTemporaires, coupsALaTouche, etatsDesCavaliers, immuniseALEtat, lancerDes, nomSansMention, PREFIXE_DE_TENUE, traverseLesObjets } from "@/src/core/rules/pouvoirsDuConvoque";
import { MARQUE_LETHARGIE } from "@/src/core/rules/lethargie";
import type { CoupDue } from "@/src/core/rules/zones";
import { arretAvantLeMur, briquesDesZones, modificateursDesZones, defensesAvecLesZones, dansLaZone, liberationsDesEffets, estUnProjectile, ventsContraires, etatsDeLaScene, murQuiDevie, type Passant, type ZonePosee } from "@/src/core/rules/zones";
import { trancherLesRelevers } from "@/src/server/services/releverParReaction";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import { rageEnFinDeTour } from "@/src/server/services/rageDuBarbare";
import { formesSauvagesInterrompues } from "@/src/server/services/formeSauvageAuTour";
import { renvoisInterrompus } from "@/src/server/services/renvoiAuTour";
import { CONDUIT_DU_CLERC, EFFET_RENVOYEE } from "@/src/core/rules/clerc";
import { briquesDeLEffet, effectFromRow, traverseLesCreatures, finissentEnPleineLumiere, grantedActivations, reveilleParUneAction, effectToRow, sortsVoles, type ActiveDurableEffect, type ExpiryEvent } from "@/src/core/rules/durableEffects";
import { avantageDeSauvegardeDeLaFiche, issueAvecLaFiche } from "@/src/core/rules/jetsDeLaFiche";
import { bonusDechirant } from "@/src/core/rules/barbare";
import { ownTurnStamp } from "@/src/core/rules/turnBudget";
import { fenetreSurAttaqueDePnj, fenetreSurDegatsDePnj, fenetreSurSauvegardeDuPj, fenetreSurTestDePnj } from "@/src/server/services/soloRollWindow";
import { faitDAide } from "@/src/core/rules/familier";
import { ENGAGEMENT_DU_MAITRE, vitesseDuFamilier } from "@/src/core/rules/pacteDeLaChaine";
import { vitessesDeLaPhrase, type CreatureSpeeds } from "@/src/core/rules/vitessesCreature";
import { DODGE_MARKER, SHIELD_MARKER, aideDuPnjAllie, issuesAvecEsquive, sauvegardesAvecAvantage } from "@/src/core/rules/actionsCommunes";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { clesDesTypesDeDegats, DAMAGE_TYPE_LABELS_FR, type PartDeDegats, desEnregistres, desRejoues, empecheDAgir, modificateurJetPnj, moyenneDegats, npcAttackFromAction, npcAttacks, resoudreAttaquePnj, resoudreJetPnj, tactiqueDuPnj, type ActionDeFiche, type NpcAttack, type ZoneCombat } from "@/src/core/rules/npcRolls";
import { defensesAvecReductions, defensesFromStatBlock, degatsParPartsSelonLesDefenses, degatsSelonLesDefenses } from "@/src/core/rules/turn";
import { campDeLaLigne, effetsDesZonesPour, lireLesZones, posOf, zonesDesLignes } from "@/src/server/services/zonesLecture";
import { barrieresALaTeleportation, coupsDuMoment, effetDuPeriodique, periodiquesDuMoment, enPleinSoleilDansLesZones, pointADistance, resoudreCoup, zonesAllumees, zonesDuPorteurADistance } from "@/src/core/rules/zones";
import type { DamageDefenses } from "@/src/core/rules/sheet";
import { cacheBonus, changementDeFormeBonus, choisirDeplacementBonus, deplacementsBonus, deplacementsParPreference, desengagementBonus, phraseDeDeplacement, type DeplacementBonus, type MilieuDuPnj } from "@/src/core/rules/actionBonusPnj";
import { multiattaqueDesActions, sequenceDeMultiattaque, type Multiattack } from "@/src/core/rules/multiattaque";
import { MARQUE_SPECTRE_LEVE, corpsALever, leveeDe, type ProfilDeLevee } from "@/src/core/rules/creationDeSpectre";
import { zDateDeMort } from "@/src/core/rules/relever";
import { resolveEntryBlocksInRuleset } from "@/src/server/services/rules";
import { zActionsBlockData, zStatBlockBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { bloqueLesSoinsALaTouche, marqueDeSoinsBloques, marquesDeSoinsEteintes, phraseDeSoinBloque, soinsBloques } from "@/src/core/rules/soinsBloques";
import { bornerALaLaisse, horsDeLaLaisse, MARQUE_EN_LAISSE } from "@/src/core/rules/laisse";
import { drainDuMaximum, effetDeDrain, montantDuDrain } from "@/src/core/rules/drainDuMaximum";
import { cleDeMalediction, effetDeMalediction, estDejaMaudit, maledictionALaTouche } from "@/src/core/rules/maledictionDuLycanthrope";
import { apresUnTour, etatDesTetes, finDeSonTour, marqueDesTetes, marqueDesTetesDans, morsuresParTete, tetesMultiplesDe, type EtatDesTetes, type ProfilDeTetes } from "@/src/core/rules/tetesMultiples";
import { FORME_HYBRIDE, FORMES_DE_LYCANTHROPE_FR, fuiteBrumeuseDe, lycanthropieDe, nomSansForme, utilisableDansLaForme, vraieFormeDe, type ProfilDeLycanthropie } from "@/src/core/rules/formesDeMonstre";
import { arriveeDansLaPiece } from "@/src/core/rules/teleportation";
import { aSonArmeSpirituelle, attaqueDArmeSpirituelle, cibleDArmeSpirituelle, ciblesDeBenediction, desDeBenediction, marqueDArmeSpirituelle, marqueDeBenediction, marqueDeSanctuaire, sanctuaireDe, sanctuairesEchus, sansSanctuaire, cibleDeDissipation, cibleDeRestauration, modificateursDeBenediction } from "@/src/core/rules/renfortsPnj";
import { abilityKey, abilityName, creatureResourcesFrom, depenserUsage, rechargerAuDebutDuTour, usagesRestants } from "@/src/core/rules/creatureRecharge";
import { issueDeSauvegardeRefaite, moyenneSauvegarde, npcSaveActionFromAction, petrificationALaTouche, resoudreSauvegardePnj, type NpcSaveAction } from "@/src/core/rules/actionsDeSauvegarde";
import { ABILITY_LABELS, SKILL_ABILITIES, type Ability, type Skill } from "@/src/core/rules/abilities";
import type { RuleResource } from "@/src/core/schemas/rule-blocks/playable";
import { CONDITION_LABELS_FR, COVER_LABEL_FR } from "@/src/i18n/fr";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { sortDuVaincu, aSecourir, declencheursDeMoral, jetDeSecours, testDeMoral, type EtatDeCombat, type EspritDeCombat } from "@/src/core/rules/combatMinds";
import { abilityModifier } from "@/src/core/rules/combat";
import { isDying } from "@/src/core/rules/deathSaves";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { LIBELLE_RESERVOIR, reservoirDesUsages } from "@/src/core/rules/reservoir";
import { zStatblockBlockData, type StatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { type ZoneDeSort, areaTargetsInScene, cleDUsage, usagesReportes, effetDEtatsDuSort, ordreDuPnj, epargnerAllies, FACETTE_MAGIE, facetteSortReconnu, facetteSortVu, incantationDuPnj, sculpteLesSorts, sortDuTour, sortPermisSurLaCible, type IncantationPnj, type SortDePnj } from "@/src/core/rules/npcSpells";
import { etiquettesDeCreature, exclueParSesEtats, typeDeCreatureSrd } from "@/src/core/rules/targetRestriction";
import { eclatsDuSort } from "@/src/core/rules/chargeDuSort";
import { bonusDeFicheAllegee, chargerSortsDesPnj, lancerUnSoin, lancerUnSoinTotal, resoudreSortDePnj, sortsJouables, type BonusDeSauvegarde, type CibleDeSort, type MecaniqueSort } from "@/src/server/services/npcSpellCasting";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { listBlocksByTypeForEntities, updateBlockWithVersionCheck, type BlockRow } from "@/src/server/repos/blocks";
import { estFocalisation, tenuEnMain, verifierComposantes, type ObjetTenu } from "@/src/core/rules/composantes";
import { zInventoryBlockData, type InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { MARQUE_SOUFFLEE, flammesNuesPortees, lumiereARallumer, lumiereDeLObjet, marqueDeLumiere, sansFlammeNue } from "@/src/core/rules/lumieres";
import { CLE_BOURRASQUE, lancerBourrasqueDuPnj } from "@/src/server/services/bourrasqueDuPnj";
import { PORTEE_DE_BOURRASQUE, viseeDeBourrasque } from "@/src/core/rules/bourrasqueDuPnj";
import { eteindreLesFlammesPortees } from "@/src/server/services/souffleDuVent";
import { readTableSettings } from "@/src/server/services/tableSettings";
import { deleteCombatParticipant, getActiveCombatForCampaign, getCombatById, insertCombatParticipant, insertSummonedParticipant, listCombatParticipants, updateCombat, updateCombatParticipant } from "@/src/server/repos/combats";
import { randomUUID } from "node:crypto";
import { depenserReaction, peutReagir, usageDe } from "@/src/server/services/reactionDuParticipant";
import { CONTACT_METRES, distance, feetToPlanMetres, zoneFromDistance, type Point } from "@/src/core/rules/geometry";
import { pnjSeTientPret, poserPreparation, preparationDe, preparationDeclenchee, retirerPreparation, type Declencheur } from "@/src/core/rules/actionPreparee";
import { placeDeRecul, reactionDeCa, reactionLibreCeRound, sortDeLAllongeSurLeTrajet } from "@/src/core/rules/opportunite";
import { paradeContreUnPnj } from "@/src/core/rules/reactionsEntrePnj";
import { surDeLEau, zObstacles } from "@/src/core/rules/obstaclesDuCombat";
import {
  MARQUE_ENTRAVE_PAR_PRISE,
  MARQUE_PV_ENGLOUTISSEMENT,
  abriTotalDEngloutissement,
  ddDEvasion,
  divisionDe,
  doitRegurgiter,
  engloutiPar,
  engloutissementDe,
  moulinetDe,
  moulinetDeclenche,
  type ProfilDeMoulinet,
  nuageDEncreDe,
  criDeGuerreDe,
  souffleRepulsifDe,
  souffleEnDeuxTempsDe,
  souffleQuiGeneDe,
  estRalentiParSouffle,
  affaiblissementDuSouffle,
  issueEnForceAffaiblie,
  type EffetDeSouffle,
  marqueDeCriDeGuerre,
  avantageDuCri,
  cibleDuCri,
  type ProfilDeCriDeGuerre,
  regardDeDebutDeTourDe,
  ramenerDe,
  type ProfilDeRegard,
  type ProfilDeRamener,
  marqueDImmunite,
  estImmunise,
  actionsUtiliseesParLaMultiattaque,
  nuageDEncreDeclenche,
  zoneDEncre,
  ROUNDS_DU_NUAGE_D_ENCRE,
  type ProfilDeNuageDEncre,
  etatsDeLEngloutie,
  etatsLevesParLaRegurgitation,
  lancerLesDegats,
  detournementDe,
  alliesDuDetournement,
  deviationDe,
  deviationDeclenchee,
  priseALaTouche,
  tailleDeLaLigne,
  marqueDeTaille,
  type ProfilDEngloutissement,
  projectionDe,
  antennesDe,
  arbresDuPlan,
  criDe,
  hurleEncore,
  marcheDesArbresDe,
  marcheVersLaCible,
  miroirsDuPlan,
  chantEnvoutantDe,
  auraDeTenebresDe,
  zoneDAuraDeTenebres,
  rugissementsDe,
  animationDesArbresDe,
  arbresAAnimer,
  estUnArbreAnime,
  marqueDArbreAnime,
  type ProfilDAnimationDesArbres,
  typeDOrigineDraconique,
  avecOrigineDraconique,
  vueDuCoeurDe,
  marqueDeCoeurLu,
  type ProfilDeVueDuCoeur,
  cauchemarDe,
  issueDuCauchemar,
  destructionDeMetalDe,
  metalARonger,
  dominationDeLEspritDe,
  effetDeDomination,
  finissentALaMortDe,
  type ProfilDeDomination,
  type ProfilDeDestructionDeMetal,
  type ProfilDeCauchemar,
  type ProfilDAuraDeTenebres,
  type ProfilDeRugissements,
  estAttirePar,
  marqueDAttirance,
  MARQUE_D_ATTIRANCE,
  type ProfilDeChant,
  marqueDeCri,
  marquesDeCri,
  type ProfilDeCri,
  type ProfilDeMarcheDesArbres,
  consumerLaVieDe,
  disparitionDe,
  fouleeEthereeDe,
  MARQUE_DE_DISPARITION,
  type ProfilDeConsumerLaVie,
  piqueDe,
  metamorphoseDe,
  formeDEnvol,
  formeTenue,
  hantiseDe,
  FORMES_FR,
  PREFIXE_FORME,
  type ProfilDeMetamorphose,
  sautEthere,
  sautEthereDe,
  MARQUE_ETHEREE,
  type ProfilDePique,
  protectionsDuGardien,
  type ProfilDAntennes,
  type ProfilDeProjection,
  type ProfilDeDivision,
  evasionAuDesavantage,
} from "@/src/core/rules/declencheursDeMonstre";
import { TAILLES, TAILLES_FR } from "@/src/core/rules/tailles";
import { renverseeParLaCharge } from "@/src/core/rules/compagnonPrimitif";
import { fractionnerEnDebutDePassage } from "@/src/server/services/divisionSolo";
import { facteurDesZonesPour, lireZonesDuTerrain, solDifficileDuLieu, type ZonesDuTerrain } from "@/src/server/services/deplacementSolo";
import { FACTEUR_TERRAIN_DIFFICILE, terrainPourLePas, vaPrudemment, type AutreSurLePlan } from "@/src/core/rules/deplacement";
import type { TerrainDuPlan } from "@/src/core/rules/planPaths";
import { walkPath } from "@/src/core/rules/planPaths";
import { EMPTY_TURN_USAGE, protegeSesAllies, turnUsageOf, zTurnUsage } from "@/src/core/rules/rollWindow";
import { coverAcBonus, coverBetween } from "@/src/core/rules/planCover";
import { defensesSousLEau, lireSelle, marquesDeSelle, MARQUE_SOUS_L_EAU, monterEnSelle, montureControlee, montureDressee } from "@/src/core/rules/combatsParticuliers";
import { trancherLesSelles } from "@/src/server/services/selleSolo";
import { abriLePlusFort, nomDeLAbri } from "@/src/core/rules/abri";
import { abriRecuDesAuras, defensesDesAurasDuPjPour, esquiveDesAurasDuPjPour, ficheAvecSesPropresAuras, vitesseDesAurasDuPjPour } from "@/src/server/services/combatAuras";
import { moveToward, seekCover, speedInMetres, stepAway, stepToward, vitesseDeNage, vitesseDeVol } from "@/src/core/rules/npcPlanMoves";
import { degatsDeChute } from "@/src/core/rules/survival";
import { deDeBonusSigne, lancerUnDeDeBonus, rollDice } from "@/src/core/dice/roll";
import { deNom } from "@/src/core/plume/accord";
import { rangerLesFaits, type Circonstance, type FaitNarrable, type Issue } from "@/src/core/plume/fait";
import { hautsFaitsDuCombat } from "@/src/server/services/hautsFaitsDObjet";
import { laisserLesCorps } from "@/src/server/services/corpsDuCombat";
import { ceQuiArrete, partDesPv, refDeLigne, saigne, surLesLignes } from "@/src/server/services/faitsDuCombat";
import { dire, faitsRecueillis, recueillir } from "@/src/server/services/recueilDesFaits";
import { conduiteDuTour, faitDeConduite, pointDErrance } from "@/src/core/rules/conduite";
import { tirerLaConduiteALaBascule } from "@/src/server/services/conduiteALaBascule";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";
import { abriDuLieuSansPlan, planDeLaPiece } from "@/src/server/services/scenePlan";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { endCombat, orderParticipants, patchCombatParticipant } from "@/src/server/services/combats";
import { apresLeCombatDuDonjon } from "@/src/server/services/donjon";
import { apresLeCombatDeLaBande } from "@/src/server/services/bandes";
import { apresLeCombatDeLaMenace } from "@/src/server/services/menaces";
import { apresLeCombatDeLUnique } from "@/src/server/services/uniquesEnJeu";
import { apresLeCombatDesBetes } from "@/src/server/services/traque";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { rattrapeursPossibles, reglesDeChute } from "@/src/server/services/chuteAZero";
import { brancheDeLaFiche, type Branche } from "@/src/server/services/branchesDeLArbre";
import { opDAttirer, placeAupresDansLaPiece } from "@/src/core/rules/branchesDeLArbre";
import { voitLEnnemi } from "@/src/core/rules/deplacementExaltant";
import { reactionsDuPj, type ReactionOfferte } from "@/src/server/services/reactionsDuPj";
import { decisionDeChute, distanceDeZone } from "@/src/core/rules/reactionsAuxEvenements";
import { emmenerEnCaptivite, sortDuPersonnageVaincu } from "@/src/server/services/soloDowned";
import { serverRng } from "@/src/server/services/rng";
import { antennesSurLePj } from "@/src/server/services/rouilleSolo";
import { ajouterRetouchesAuPlan } from "@/src/server/services/retouchesDuPlan";
import { loadInventory } from "@/src/server/services/sacEcriture";
import { ceQueDonnentSesEffets, type CeQueDonnentSesEffets } from "@/src/core/rules/effetsDuPnj";
import { finDEffetsSolo, releverUnMort } from "@/src/server/services/revelerReleverDissiperSolo";
import { malusDuRetourDUnPnj, releveeDuSort } from "@/src/core/rules/relever";
import { dissiper, finDuSortDUnPnj } from "@/src/core/rules/dissiper";
import { perceptionConditions, sensesFromStatBlock } from "@/src/core/rules/perception";
import { clignoteALaFinDuTour, phraseDuClignotement } from "@/src/core/rules/clignotement";
import { effetsRompusParLaDistance, phraseDeLaSeparation } from "@/src/core/rules/separation";
import { coupSurLesDoubles, effetADoubles, phraseDesDoubles, voitAuTraversDesDoubles } from "@/src/core/rules/imageMiroir";
import { bonusDeDiscretion, bonusDePerception, chercherLeCache, DD_SE_CACHER, peutSeCacherEnCombat } from "@/src/core/rules/cache";
import { declencherPreparationDuPj, perdrePreparationDuPj, sortEncoreTenu } from "@/src/server/services/seTenirPretSolo";
import { aUneArmeADistance } from "@/src/server/services/jetDuPjEnReaction";
import { opportunitesContreLePj } from "@/src/server/services/opportunite";
import { freePlaces } from "@/src/core/rules/scenePositions";
import { concentrationDeLaLigne, jetsDeConcentration } from "@/src/server/services/concentrationDesPnj";
import { resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { dansePnjFinissant } from "@/src/server/services/deplacementExaltantSolo";
import { vitesseDeDeplacement } from "@/src/core/rules/vitessesCreature";
import { allongeDesArmesTenues, ASSOMMER, MARQUE_ASSOMME } from "@/src/core/rules/armesEtArmures";
import { armesEnMain } from "@/src/core/butin/objetAssemble";
import { profilsDesCompagnonsAFiche } from "@/src/server/services/compagnonsAFiche";
import { attaqueDeLArme, cleDEmplacement, garderPourSoigner, meilleureVisee, reserveDeSoin, type ActivationDeSoin } from "@/src/core/rules/compagnonAFiche";
import { activateFeature } from "@/src/server/services/featureActivation";
import { souffleDuDragonPorte } from "@/src/core/rules/souffleDuDragonPorte";
import { effetsDuCombat, marquesSurLaCible, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { MARQUE_DU_CHASSEUR } from "@/src/core/rules/rodeur";
import { enMinutesDuMonde } from "@/src/core/rules/mortsAnimes";
import { fauvesDeLAttaque } from "@/src/server/services/fauvesDuCoup";
import type { Locale } from "@/src/i18n/request";
import { deleteFeatureEffect, insertFeatureEffect, listFeatureEffectsForBearers, listItemCurseEffectsForEntity, updateFeatureEffect } from "@/src/server/repos/activeEffects";
import { attireeEnZones, attireLesTirs, cibleAttireeParUnBouclier } from "@/src/core/rules/maledictions";
import { TAILLE_PJ_PAR_DEFAUT, type Taille, maitriseDuFp, aDesMains, ddDeLaFiche, ddDeLutte, doitSeDegager, empoignadePossible, empoignadeRompue, meilleurJet, tactiqueDeLutte, tailleDe } from "@/src/core/rules/lutte";
import { poserEtatAvecSource, priseDeLEffet } from "@/src/server/services/etatsPosesAvecSource";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { lumiereEnPlace } from "@/src/server/services/combatPerception";
import { rollRepeatSavesAtTurnEnd } from "@/src/server/services/repeatSaves";
import type { AggravationDEtat } from "@/src/core/rules/durableEffects";
import type { Modifier } from "@/src/core/schemas/rule-blocks/primitives";
import type { ActionRestriction } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { cleDEtat, combinerTous, immunitesDEtat, interditParEtats, peutNuireA, peutSApprocher, nomDEtat, profilDEtats, sauvegardeSelonEtats, situationDAttaque, testSelonEtats, type Avantage } from "@/src/core/rules/etats";
import { allieAuContact, etatsEnJeuDeLaSauvegarde, faitsDeSauvegarde, reussiteSansDegatsEnSituation, issueAvecSituation, jetEnSituation, lisLesMarques, litLeSoleil, marquesDe, modificateursDesTraits, sauvegardeEnSituation, testAuSoleil, type SourceDeSauvegarde } from "@/src/core/rules/situation";
import type { Situation } from "@/src/core/schemas/rule-blocks/primitives";
import { degatsAvecDerobade, estNeutralise, ouvrirLeSecondTour, partagerAutourDuSecondTour, rangDuSecondTour, rangDuSecondTourOuvert, secondTourOuvert } from "@/src/core/rules/roublard";
import { spellSummary } from "@/src/core/rules/spellCast";
import { laisserLesAssommes, lightingAt, pieceCourante, type ConvoqueEnScene } from "@/src/core/rules/scene";
import { zoneDeTenebresDeFoulee } from "@/src/core/rules/convocation";
import { CACHETTE, illusionDeCachette, illusionDeFuite, SORTS_DE_FUITE } from "@/src/core/rules/illusionsDePnj";
import { poserIllusion, type Illusion } from "@/src/core/rules/illusion";
import { minutesAbsolues } from "@/src/core/rules/objetDuMonde";
import { retourDesUsages, usagesAvantLeRepos } from "@/src/core/rules/reposDuPnj";
import { vieDesPnj } from "@/src/server/services/vieDesPnj";
import { ARMES_DU_PNJ, armesDuPnjAuSol, poserAuSol, repriseDesArmes, retirerDuSol } from "@/src/core/rules/auSol";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { sceneEnPleinSoleil } from "@/src/server/services/pleinSoleil";
import { conditionsWithSource } from "@/src/core/rules/forcedSaveFailure";
import { EMPTY_TURN_BUDGET } from "@/src/core/rules/turnBudget";
import { ABILITIES } from "@/src/core/rules/abilities";
import { advantageFromMarkers, expiredMasteryMarkers, masteryOnAttack, parseMasteryMarker, pousseePossible, vitesseRalentie } from "@/src/core/rules/weaponMastery";
import { botteDeLAttaque, maitriseLesArmes, modDeLAttaquePnj } from "@/src/core/rules/bottesDesPnj";
import { pousserSurLePlan, sensDe, zoneApresDeplacementForce, type SensDuDeplacement } from "@/src/core/rules/deplacementForce";
import { armesAvecBottes, type ArmeAvecBotte } from "@/src/server/services/bottesDesPnj";
import { debutDuTourDuPersonnage } from "@/src/server/services/debutDeTour";
import { coupsDuPasEnMemoire, zonesAuPasDesPnj } from "@/src/server/services/zonesALaTable";
import type { ScèneDesZones } from "@/src/server/services/zonesLecture";
import { EN_FEU, estFeuGregeois, extinctionDe, MARQUE_IMMOBILISE, MARQUE_PRIS_AU_PIEGE } from "@/src/core/rules/objetsJetes";
import { feuxEteintsParLesZones } from "@/src/core/rules/flammesEteintes";
import { finirLeSortDeLaSource, testDeCaracteristique } from "@/src/server/services/liberationDeZone";
import { evaluate } from "@/src/core/formula/evaluate";
import { reductionParJeton } from "@/src/core/rules/jetonDeReduction";
import { consumeGrantedToken } from "@/src/server/services/grantedTokens";
import { epuisementDesEtats, malusDEpuisement } from "@/src/core/rules/epuisement";
import { emanationEnJeu, propagationAuDebutDuTour } from "@/src/server/services/afflictionsEnBase";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { MARQUE_REGENERE_A_ZERO, dansSonAntre, usesLegendaires, attaquesCitees, marqueDeDegats, sortDeLegendaire, type GenreLegendaire, budgetEntame, choisirActionLegendaire, depenserActionLegendaire, marquesDeDegats, periodiqueEmpeche, regenerationDesTraits, regenererAuDebutDuTour, rendreLeBudgetLegendaire, typesSubis, budgetLegendaire, type ActionLegendaire, type Regeneration } from "@/src/core/rules/legendaires";
import { deplacementDuTexte, idDeCreature } from "@/src/core/rules/actionDeCreature";

type TypedClient = SupabaseClient<Database>;

/** V4-189, V4-197 : la plus longue allonge d'un personnage (une arme Allonge, ou 3 m de plus à mains nues sous Harmonisation élémentaire). */
const ALLONGE_LA_PLUS_LONGUE_M = 4.5;

const metresFr = (m: number) => `${String(m).replace(".", ",")} m`;
/** V4-184 : la clé de l'objet et de l'effet du Nuage d'encre (zone posée par une réaction de pieuvre). */
const CLE_NUAGE_D_ENCRE = "ink-cloud";
/** V4-197 (Foulée féerique, humeur espiègle) : la clé du cube de ténèbres et de son objet de sort. */
const CLE_TENEBRES_DE_FOULEE = "foulee-feerique-tenebres";

/**
 * ADR 0121, point 5 (V3.2-73) — Les PNJ du combat jouent leur tour, entre deux
 * tours de la personne qui joue : chacun une fois, dans l'ordre
 * d'initiative qui suit le sien, puis le round avance.
 *
 * Le moteur choisit l'action (`tactiqueDuPnj` : la tactique fixe de l'ADR),
 * lance l'attaque et les dégâts avec les valeurs de la fiche allégée
 * (`resoudreAttaquePnj`, `serverRng`, règle 8), puis applique les dégâts par
 * le même cœur que la table (`applyResolvedEffects`). Le choix par l'IA dans
 * une liste fermée viendra par-dessus ; cette fonction n'appelle jamais de
 * modèle (`turnIntent.noAi.test.ts`).
 *
 * Rend les faits, que le récit raconte et que la ligne du tour montre.
 * ADR 0122 : chaque PNJ teste son moral au début de son tour (fuir, se
 * rendre, tenir) et vise selon son but ; le combat se clôt quand plus aucun
 * ennemi du personnage ne veut ou ne peut se battre.
 *
 * Coût (docs/QUOTAS.md) : à chaque tour EN COMBAT seulement, le combat, ses
 * participants, la scène et les fiches des PNJ (quatre lectures), puis une
 * écriture par PV changé, une écriture de scène quand une zone ou un moral
 * change, et un événement de journal. V3.2-127 : quand les participants sont
 * posés sur le plan, une lecture des blocs du lieu (le plan) et une écriture
 * par PNJ qui s'est déplacé. V3.2-161 : quand un PNJ du combat a une action
 * d'incantation, la partie, le ruleset, les fiches de ses sorts et leurs noms,
 * plus les facettes des lanceurs ; par sort lancé, une écriture de sa ligne
 * (usages) et, s'il est vu, une écriture groupée de facettes (V3.2-147).
 */
/** V4-67 — ce que fait le PNJ quand l'action prête du personnage se déclenche (le fil, puis la carte). */
/** V4-184 : les marques des souffles qui gênent, dites dans le journal. */
const MARQUES_DE_SOUFFLE_FR: Record<string, string> = { ralenti_par_souffle: "ralenti par le souffle", affaibli_par_souffle: "affaibli par le souffle" };

const PRET_DECLENCHE_FR: Record<Declencheur, string> = {
  approche: "arrive à portée",
  attaque: "vient d'attaquer",
  sort: "vient de lancer un sort",
  sortie: "prend la fuite",
};

/** V3.2-221 — le sort que Bouclier pare (« ou que le sort Projectile magique vous cible »). */
const PROJECTILE_MAGIQUE = "magic-missile";


/** V4-151 — la sauvegarde répétée de l'état qu'un mot de pouvoir de PNJ a posé (Étourdissant : Constitution, DD de sa fiche). */
function repeteDuMot(lance: { motDePouvoir?: { tenus: readonly { repeatSave?: { ability: Ability; dc: number } }[] } }): { ability: Ability; dc: number } | null {
  return lance.motDePouvoir?.tenus.find((t) => t.repeatSave)?.repeatSave ?? null;
}

/**
 * V4-188 — le tour des PNJ, puis les chutes de selle qu'il a causées (monture
 * poussée ou mise À terre, cavalier À terre) : tranchées après, quand toutes
 * les lignes sont écrites. Rien n'est relu sans cavalier au combat.
 */
export async function jouerTourDesPnj(supabase: TypedClient, params: ParametresDuTourDesPnj): Promise<string[]> {
  // V4-313 : les faits typés de ce tour-ci, pour son événement au journal.
  const faits = await recueillir(() => jouerTourDesPnjSansSelles(supabase, params), faitsRecueillis());
  if (faits.length > 0 || params.aRaconter) await raconterLeCombat(supabase, { campaignId: params.campaignId, enPlus: params.aRaconter ?? [] });
  try {
    const selles = await chutesDeSelleApres(supabase, params);
    return selles.length > 0 ? [...faits, ...selles] : faits;
  } catch (e) {
    console.error("V4-188 : chutes de selle non tranchées après le tour des PNJ", e);
    return faits;
  }
}

async function chutesDeSelleApres(supabase: TypedClient, params: ParametresDuTourDesPnj): Promise<string[]> {
  const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
  if (!combat || combat.status !== "running") return [];
  const lignes = await listCombatParticipants(supabase, combat.id);
  if (!lignes.some((l) => Array.isArray(l.conditions) && l.conditions.some((c) => typeof c === "string" && c.startsWith("en_selle_sur:")))) return [];
  let fiche: Awaited<ReturnType<typeof resolveCharacterActionContext>> | undefined;
  return trancherLesSelles(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    lignes,
    bonusDex: async (ligne) => {
      if (ligne.entity_id !== params.pcEntityId) return 0;
      fiche ??= await resolveCharacterActionContext(supabase, params.pcEntityId, params.campaignId, params.locale ?? "fr");
      return fiche?.sheet.savingThrows.dex.mod ?? 0;
    },
  });
}

type ParametresDuTourDesPnj = Parameters<typeof jouerTourDesPnjSansSelles>[1];

async function jouerTourDesPnjSansSelles(
  supabase: TypedClient,
  params: {
    campaignId: string;
    callerId: string;
    pcEntityId: string;
    locale?: Locale;
    /** V3.2-68 : au premier round, seuls ceux qui précèdent le personnage dans l'ordre jouent, et le round ne change pas. */
    avantLePjSeulement?: boolean;
    /**
     * V4-313 : le personnage vient de faire un geste de combat, à raconter même si aucun PNJ n'agit. Les faits de son
     * tour que le journal n'a pas encore (une attaque d'opportunité subie) ; vide, il n'y en a pas.
     */
    aRaconter?: readonly FaitNarrable[];
    /**
     * V3.2-221 : la reprise après la fenêtre de réaction. Ceux qui avaient déjà joué sont passés ; le coup en
     * attente (`scene.npcEnPause`) est tranché par `touche` ; `bonusCaPj` (Bouclier) vaut pour le reste du tour.
     */
    reprise?: {
      pnjParticipantId: string;
      touche: boolean;
      bonusCaPj: number;
      /** V4-65 : la réponse à l'attaque d'opportunité offerte, et ce que la frappe a donné (déjà appliqué). */
      opportunite?: { frappe: boolean; faits: string[] };
      /** V4-67 (esquisse B) : la réponse à l'action prête offerte : la cible choisie, ou `null` pour « Pas encore ». */
      pret?: { cibleId: string | null };
      /** V4-109 (esquisse A) : la réponse à la réaction offerte (Contresort, Représailles), déjà jouée ; `annule` : le sort est dissipé. */
      /** V4-197 : `seulSurSoi`, le sort n'est annulé que pour le personnage (Voleur de sorts) ; il part pour les autres. */
      reaction?: { reagi: boolean; annule: boolean; seulSurSoi?: boolean; faits: string[]; /** V4-197 (Branches de l'arbre) : la sauvegarde ratée, le PNJ est attiré près du personnage. */ attire?: boolean };
      /** V4-150 : la fenêtre portait sur les dégâts (`npcEnPause.surLesDegats`) : les dégâts après la réaction. */
      degats?: number;
      /** V4-197 (Égide projetée) : la garde magique du personnage prend ces dégâts à la place de l'allié touché. */
      prisPar?: { who: string; key: string };
      /** V4-150 : la fenêtre portait sur un test du PNJ (`npcEnPause.degagement`) : son issue après la réaction. */
      reussi?: boolean;
    };
  }
): Promise<string[]> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene?.activeCombatId) return [];
  // V4-124 : les états se lisent sur les fiches du ruleset de la partie (en mémoire : aucune lecture par tour).
  const [combat, lignesLues, definitions] = await Promise.all([
    getCombatById(supabase, scene.activeCombatId),
    listCombatParticipants(supabase, scene.activeCombatId),
    definitionsDEtatsDeLaCampagne(supabase, params.campaignId),
  ]);
  if (!combat || combat.status !== "running") return [];
  let lignes = lignesLues;
  // V4-154 : la fin du tour du personnage, juste avant ceux des PNJ : ses sauvegardes refaites (un sort de PNJ qui
  // l'immobilise ou l'effraie). Seulement s'il porte un état ; relu si une réussite l'en a libéré.
  const finDuTourDuPj: string[] = [];
  // V4-179 : le personnage finit son tour dans une zone qui dure (près du côté brûlant d'un Mur de feu).
  const pjAuDebut = lignes.find((l) => l.entity_id === params.pcEntityId);
  if (!params.reprise && !params.avantLePjSeulement && pjAuDebut && lignes.some(estObjetDeSort)) {
    const deZones = await zonesDeFinDeTourSolo(supabase, { campaignId: params.campaignId, callerId: params.callerId, combatId: combat.id, pjEntityId: params.pcEntityId, ids: [pjAuDebut.id] });
    if (deZones.length > 0) {
      finDuTourDuPj.push(...deZones.map((f) => `${f}.`));
      lignes = await listCombatParticipants(supabase, combat.id);
    }
  }
  // V4-195 (Force fantasmagorique) : la fin du tour du personnage, ce que ses effets lui font alors (les 2d8 de
  // l'illusion). Coût (QUOTAS) : une lecture de ses effets par tour de combat ; une écriture seulement s'il y en a un.
  const pjAvantSesJets = lignes.find((l) => l.entity_id === params.pcEntityId);
  if (!params.reprise && !params.avantLePjSeulement && pjAvantSesJets && (pjAvantSesJets.hp_current ?? 0) > 0) {
    const rows = await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: [params.pcEntityId], participantIds: [] });
    const dits = await periodiquesDeFinDeTourSolo(supabase, { campaignId: params.campaignId, callerId: params.callerId, combatId: combat.id, pjEntityId: params.pcEntityId, ligne: pjAvantSesJets, lignesDuCombat: lignes, rows });
    if (dits.length > 0) {
      finDuTourDuPj.push(...dits);
      lignes = await listCombatParticipants(supabase, combat.id);
    }
  }
  const ligneDuPj = lignes.find((l) => l.entity_id === params.pcEntityId);
  if (!params.reprise && !params.avantLePjSeulement && ligneDuPj && (ligneDuPj.hp_current ?? 0) > 0 && Array.isArray(ligneDuPj.conditions) && ligneDuPj.conditions.length > 0) {
    const jets = await rollRepeatSavesAtTurnEnd(supabase, { campaignId: params.campaignId, combatId: combat.id, ending: ligneDuPj, actorUserId: params.callerId });
    for (const j of jets) finDuTourDuPj.push(j.passed ? `${ligneDuPj.label} se libère de ${j.label} (sauvegarde réussie).` : `${ligneDuPj.label} reste sous l'effet de ${j.label} (sauvegarde ratée).`);
    if (jets.some((j) => j.passed)) lignes = await listCombatParticipants(supabase, combat.id);
    // V4-172 (Autosubsistance) : les déclencheurs de la fin de son tour (un état retiré).
    const retires = await debutDuTourDuPersonnage(supabase, { entityId: params.pcEntityId, campaignId: params.campaignId, callerId: params.callerId, combatId: combat.id, locale: params.locale ?? "fr", moment: "turn_end" });
    if (retires.length > 0) {
      finDuTourDuPj.push(...retires);
      lignes = await listCombatParticipants(supabase, combat.id);
    }
  }

  // V3.2-221 : à la reprise, on saute ceux qui ont déjà joué, jusqu'au PNJ dont le coup attendait la réaction.
  const enAttente = params.reprise && scene.npcEnPause?.combatId === combat.id && scene.npcEnPause.pnjParticipantId === params.reprise.pnjParticipantId ? scene.npcEnPause : null;
  const avantLePjSeulement = params.avantLePjSeulement ?? enAttente?.avantLePj ?? false;
  const ordre = orderParticipants(lignes);
  const rangPj = ordre.findIndex((p) => p.entity_id === params.pcEntityId);
  if (rangPj < 0) return [];
  const pj = ordre[rangPj]!;
  // V4-126 : Réflexes de voleur. Au round 1, un second tour au rang d'Initiative moins le décalage de sa fiche :
  // à la fin du premier, seuls jouent ceux d'entre les deux rangs (« entre ») ; à la fin du second, le reste du round.
  // Sa fiche n'est lue qu'au round 1, tant que le second tour n'est pas ouvert (à la reprise aussi : le partage se refait).
  /**
   * V4-195 (Clignotement) : le personnage passé sur le Plan Éthéré à la fin de son tour (tiré plus bas) ; aucun PNJ ne
   * le vise, et aucune zone de ce tour des PNJ ne le prend (`horsDeLEthere`).
   */
  let pjEthere = false;
  const horsDeLEthere = (ids: string[]): string[] => (pjEthere ? ids.filter((id) => id !== pj.id) : ids);
  // V4-195 (Couteau de glace) : un sort d'attaque qui explose autour de sa cible prend aussi ses voisines (le lanceur
  // compris, s'il s'y tient) ; la cible visée reste la première, celle de l'attaque.
  const zoneDuSort = (m: MecaniqueSort): ZoneDeSort | null => {
    if (m.zone || m.genre !== "attack" || !m.effets) return m.zone;
    const e = eclatsDuSort(m.effets);
    return e ? { shape: "sphere", size: e.rayonM, origin: "point" } : null;
  };
  const viseeDAbord = (ids: string[], viseeId: string): string[] => (ids.includes(viseeId) ? [viseeId, ...ids.filter((id) => id !== viseeId)] : ids);
  let ficheDesReflexes: Awaited<ReturnType<typeof resolveCharacterActionContext>> | undefined;
  let reflexes: { rang: number; etape: "entre" | "reste" } | null = null;
  if (!avantLePjSeulement && combat.round === 1 && pj.entity_id) {
    const usageDuPj = turnUsageOf(pj.turn_usage);
    if (secondTourOuvert(usageDuPj, combat.round)) {
      const ouvert = rangDuSecondTourOuvert(usageDuPj);
      if (ouvert !== null) reflexes = { rang: ouvert, etape: "reste" };
    } else {
      ficheDesReflexes = await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
      const rang = rangDuSecondTour(pj.initiative, ficheDesReflexes?.sheet.secondTurnOffset ?? 0);
      if (rang !== null) reflexes = { rang, etape: "entre" };
    }
  }
  const partage = reflexes ? partagerAutourDuSecondTour(ordre.slice(rangPj + 1), reflexes.rang) : null;
  // Ceux qui suivent le personnage dans l'ordre, puis ceux d'avant : un tour de table, jusqu'à lui.
  // V4-188 : une monture contrôlée n'a plus de tour à elle : elle agit à celui de son cavalier.
  const suite = (
    avantLePjSeulement
      ? ordre.slice(0, rangPj)
      : reflexes?.etape === "entre"
        ? partage!.avant
        : [...(partage ? partage.ensuite : ordre.slice(rangPj + 1)), ...ordre.slice(0, rangPj)]
  ).filter((p) => !montureControlee(Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []));

  const entites = suite.map((p) => p.entity_id).filter((id): id is string => id !== null);
  const fiches = new Map<string, ReturnType<typeof npcAttacks>>();
  /** Le modificateur de Sagesse (Médecine) de chaque fiche allégée, pour stabiliser un allié. */
  const medecine = new Map<string, number>();
  /** V3.2-127 : la vitesse au sol de chaque fiche allégée, en mètres. */
  const vitesses = new Map<string, number>();
  /** V4-138 : toutes les vitesses de la fiche (marche, vol, nage), pour le familier qui rejoint l'ennemi de son maître. */
  const vitessesDesFiches = new Map<string, CreatureSpeeds>();
  /** V3.2-161 : les fiches allégées entières (sauvegardes d'une cible de sort) et les sorts de ceux qui en lancent. */
  const statblocks = new Map<string, StatblockBlockData>();
  const incantations = new Map<string, IncantationPnj>();
  /** V4-115 : l'incantation d'une créature dont une action légendaire lance un sort (sa mécanique se charge aussi). */
  const incantationsLegendaires = new Map<string, IncantationPnj>();
  /** V4-198 : les PNJ qui savent une illusion (à volonté comprise), pour couvrir leur fuite. */
  const illusionnistes = new Map<string, IncantationPnj>();
  /** V4-197 (Voleur de sorts) : les sorts qu'une ligne s'est fait voler, qu'elle ne peut plus lancer (remplis avec les effets des lignes). */
  const sortsPerdus = new Map<string, Set<string>>();
  const incantationDe = (l: CombatParticipantRow, depuis: Map<string, IncantationPnj> = incantations): IncantationPnj | undefined => {
    const inc = l.entity_id ? depuis.get(l.entity_id) : undefined;
    const perdus = sortsPerdus.get(l.id);
    return inc && perdus ? { ...inc, sorts: inc.sorts.filter((x) => !perdus.has(x.key)) } : inc;
  };
  /** V4-104 : la multiattaque, les usages (recharge 5-6, x par jour) et les capacités à sauvegarde qu'ils bornent, par fiche. */
  const multiattaques = new Map<string, Multiattack>();
  const ressources = new Map<string, RuleResource[]>();
  const capacites = new Map<string, NpcSaveAction[]>();
  /** V4-184 : les capacités à sauvegarde que sa multiattaque utilise en plus (« and uses Dreadful Glare »), par fiche. */
  const capacitesDeMultiattaque = new Map<string, NpcSaveAction[]>();
  /** V4-184 : ses capacités à sauvegarde en action bonus, sans borne, jusqu'à son prochain tour (Gémissement), par fiche. */
  const capacitesBonus = new Map<string, NpcSaveAction[]>();
  /** V4-184 : le Chant envoûtant (harpie), par fiche. */
  const chants = new Map<string, ProfilDeChant>();
  /** V4-184 : l'Aura de ténèbres (mante obscure) et les Rugissements (sphinx valeureux), par fiche. */
  const aurasDeTenebres = new Map<string, ProfilDAuraDeTenebres>();
  const rugissements = new Map<string, ProfilDeRugissements>();
  /** V4-184 : la Vue du cœur (esprit follet), par fiche. */
  const vuesDuCoeur = new Map<string, ProfilDeVueDuCoeur>();
  const cauchemars = new Map<string, ProfilDeCauchemar>();
  const destructionsDeMetal = new Map<string, ProfilDeDestructionDeMetal>();
  const dominations = new Map<string, ProfilDeDomination>();
  /** V4-184 : l'Animation des arbres (sylvanien), par fiche. */
  const animationsDesArbres = new Map<string, ProfilDAnimationDesArbres>();
  /** V4-184 : le Regard troublant (diable des chaînes), par fiche. */
  const regards = new Map<string, ProfilDeRegard>();
  /** V4-184 : Ramener (ettercap en action bonus, enlaceur dans sa multiattaque), par fiche. */
  const ramenes = new Map<string, { profil: ProfilDeRamener; parLaMultiattaque: boolean }>();
  /** V4-184 : le Cri de guerre (géant du givre), par fiche. */
  const cris = new Map<string, ProfilDeCriDeGuerre>();
  /** V4-184 : le Souffle répulsif (dragons de bronze), à la place d'une attaque de sa multiattaque ou en action entière. */
  const repulsifs = new Map<string, { cap: NpcSaveAction; dansLaMultiattaque: boolean; effet?: EffetDeSouffle }>();
  /** V4-139 : les actions de chaque fiche, pour son action bonus (Ruse, bond, téléport, Foulée brumeuse). */
  const actionsDesFiches = new Map<string, ActionDeFiche[]>();
  /** V4-115 (F3, D11 + F5) : les actions légendaires et la Régénération de chaque fiche. */
  const legendairesDe = new Map<string, (ActionLegendaire & ActionDeFiche)[]>();
  const regenerations = new Map<string, Regeneration>();
  /** V4-142 : engloutir (action bonus) et se fractionner (réaction), par fiche. */
  const engloutissements = new Map<string, ProfilDEngloutissement>();
  /** V4-184 : la Projection du kraken, par fiche. */
  const projections = new Map<string, ProfilDeProjection>();
  /** V4-184 : les Antennes de l'oxydeur que sa multiattaque utilise, par fiche. */
  const antennes = new Map<string, ProfilDAntennes>();
  /** V4-184 : le Piqué du rukh et le Saut éthéré de l'araignée de phase, par fiche. */
  const piques = new Map<string, ProfilDePique>();
  const sautsEtheres = new Map<string, { nom: string }>();
  /** V4-184 : Consumer la vie et Disparition (feu follet), la Foulée éthérée (horriflamme), par fiche. */
  const consumeurs = new Map<string, ProfilDeConsumerLaVie>();
  const disparitions = new Map<string, { nom: string }>();
  const fouleesEtherees = new Map<string, { nom: string }>();
  /** V4-184 : Fuite brumeuse (vampire), par entité. */
  const fuitesBrumeuses = new Map<string, { nom: string }>();
  /** V4-184 : la Métamorphose (diablotin, quasit, succube, guenaude nocturne), son coût et les vitesses de la fiche. */
  const metamorphoses = new Map<string, { profil: ProfilDeMetamorphose; bonus: boolean; speed: string }>();
  /** V4-184 : la vraie forme d'une créature dont des actions ne se jouent que dans certaines formes (lycanthropes, vampire), et la lycanthropie. */
  const vraiesFormes = new Map<string, string>();
  const lycanthropies = new Map<string, ProfilDeLycanthropie>();
  /** V4-184 : les Têtes multiples (hydre) et l'attaque que sa multiattaque répète une fois par tête, par fiche. */
  const tetesDesFiches = new Map<string, { profil: ProfilDeTetes; morsure: string }>();
  /** V4-184 : la Création de spectre (âme-en-peine), par fiche. */
  const leveesDesFiches = new Map<string, ProfilDeLevee>();
  /** V4-184 : la Hantise cauchemardesque (guenaude nocturne) et son DD. */
  const hantisesDesFiches = new Map<string, { dc: number }>();
  /** V4-184 : le Cri du criard (réaction) et la Marche des arbres de la dryade (action bonus), par fiche. */
  const crisDeCriard = new Map<string, ProfilDeCri>();
  const marchesDesArbres = new Map<string, ProfilDeMarcheDesArbres>();
  const divisions = new Map<string, ProfilDeDivision>();
  /** V4-176 : le Moulinet (gnoll, hyène géante), par fiche. */
  const moulinets = new Map<string, ProfilDeMoulinet>();
  /** V4-184 : le Nuage d'encre (pieuvres), par fiche, avec ses vitesses de nage et à pied (mètres). */
  const encres = new Map<string, { profil: ProfilDeNuageDEncre; nage: number | null; pied: number }>();
  // V4-188 : la fiche de la monture d'un PNJ en selle (sa vitesse porte son cavalier), sautée de la suite.
  const monturesMontees = suite.flatMap((p) => {
    const s = lireSelle(Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []);
    const m = s?.role === "cavalier" ? lignes.find((l) => l.id === s.autreId) : undefined;
    return m?.entity_id && !entites.includes(m.entity_id) ? [m.entity_id] : [];
  });
  for (const b of await listBlocksByTypeForEntities(supabase, [...entites, ...monturesMontees], "statblock")) {
    const parsed = zStatblockBlockData.safeParse(b.data);
    if (!parsed.success) continue;
    // V4-184 : l'Origine draconique du demi-dragon : ses dégâts « du type choisi » deviennent ce type (Griffe, Souffle).
    const origine = typeDOrigineDraconique(parsed.data);
    if (origine) parsed.data.actions = avecOrigineDraconique(parsed.data.actions, origine);
    if (parsed.data.legendary_actions.length > 0) legendairesDe.set(b.entity_id, parsed.data.legendary_actions.map((a) => ({ ...a, id: a.id ?? idDeCreature(a.name) })));
    const regen = regenerationDesTraits(parsed.data.traits);
    const englouti = engloutissementDe(parsed.data.actions);
    if (englouti) engloutissements.set(b.entity_id, englouti);
    // V4-184 : la Projection du kraken, quand sa multiattaque l'utilise.
    const projection = projectionDe(parsed.data.actions);
    const multiDeLaFiche = parsed.data.actions.find((a) => /^multiattack\b/i.test(a.name.trim()))?.text.toLowerCase() ?? "";
    if (projection && multiDeLaFiche.includes(abilityName(projection.nom).toLowerCase())) projections.set(b.entity_id, projection);
    const antennesDeLaFiche = antennesDe(parsed.data.actions);
    if (antennesDeLaFiche && antennesDeLaFiche.parLaMultiattaque > 0) antennes.set(b.entity_id, antennesDeLaFiche);
    const pique = piqueDe(parsed.data.actions.filter((a) => a.play?.cost === "bonus"), vitesseDeVol(parsed.data.speed));
    if (pique) piques.set(b.entity_id, pique);
    const saut = sautEthereDe(parsed.data.actions.filter((a) => a.play?.cost === "bonus"));
    if (saut) sautsEtheres.set(b.entity_id, saut);
    const enBonusDeLaFiche = parsed.data.actions.filter((a) => a.play?.cost === "bonus");
    const consumer = consumerLaVieDe(enBonusDeLaFiche);
    if (consumer) consumeurs.set(b.entity_id, consumer);
    const disparition = disparitionDe(enBonusDeLaFiche);
    if (disparition) disparitions.set(b.entity_id, disparition);
    const foulee = fouleeEthereeDe(parsed.data.actions.filter((a) => a.play?.cost !== "bonus"));
    if (foulee) fouleesEtherees.set(b.entity_id, foulee);
    const metamorphose = metamorphoseDe(parsed.data.actions);
    if (metamorphose) {
      const bonus = parsed.data.actions.find((a) => a.name === metamorphose.nom)?.play?.cost === "bonus";
      metamorphoses.set(b.entity_id, { profil: metamorphose, bonus, speed: parsed.data.speed });
    }
    const vraie = vraieFormeDe(parsed.data.actions);
    if (vraie) vraiesFormes.set(b.entity_id, vraie);
    const fuite = fuiteBrumeuseDe(parsed.data.traits, parsed.data.actions);
    if (fuite) fuitesBrumeuses.set(b.entity_id, fuite);
    const levee = leveeDe(parsed.data.actions);
    if (levee) leveesDesFiches.set(b.entity_id, levee);
    const lycan = lycanthropieDe(parsed.data.actions);
    if (lycan) lycanthropies.set(b.entity_id, lycan);
    const hantise = hantiseDe(parsed.data.actions);
    if (hantise?.dc) hantisesDesFiches.set(b.entity_id, { dc: hantise.dc });
    const criDeCriard = criDe(parsed.data.reactions);
    if (criDeCriard) crisDeCriard.set(b.entity_id, criDeCriard);
    const chant = chantEnvoutantDe(parsed.data.actions);
    if (chant) chants.set(b.entity_id, chant);
    const tenebres = auraDeTenebresDe(parsed.data.actions);
    if (tenebres) aurasDeTenebres.set(b.entity_id, tenebres);
    const rugir = rugissementsDe(parsed.data.actions);
    if (rugir) rugissements.set(b.entity_id, rugir);
    const vue = vueDuCoeurDe(parsed.data.actions);
    if (vue) vuesDuCoeur.set(b.entity_id, vue);
    const cauchemar = cauchemarDe(enBonusDeLaFiche);
    if (cauchemar) cauchemars.set(b.entity_id, cauchemar);
    const ronger = destructionDeMetalDe(parsed.data.actions);
    if (ronger) destructionsDeMetal.set(b.entity_id, ronger);
    const domination = dominationDeLEspritDe(parsed.data.actions);
    if (domination) dominations.set(b.entity_id, domination);
    const animation = animationDesArbresDe(parsed.data.actions);
    if (animation) animationsDesArbres.set(b.entity_id, animation);
    const marche = marcheDesArbresDe(enBonusDeLaFiche);
    if (marche) marchesDesArbres.set(b.entity_id, marche);
    const moulinet = moulinetDe(parsed.data.actions);
    if (moulinet) moulinets.set(b.entity_id, moulinet);
    const division = divisionDe(parsed.data.reactions);
    if (division) divisions.set(b.entity_id, division);
    const encre = nuageDEncreDe(parsed.data.reactions);
    if (encre) encres.set(b.entity_id, { profil: encre, nage: vitesseDeNage(parsed.data.speed), pied: speedInMetres(parsed.data.speed) });
    if (regen) regenerations.set(b.entity_id, regen);
    fiches.set(b.entity_id, npcAttacks(parsed.data.actions));
    statblocks.set(b.entity_id, parsed.data);
    actionsDesFiches.set(b.entity_id, parsed.data.actions);
    // V4-104 : sa multiattaque (F2), ses usages bornés (A6) et les actions à sauvegarde qu'ils bornent.
    const multi = multiattaqueDesActions(parsed.data.actions);
    if (multi) multiattaques.set(b.entity_id, multi);
    const texteMulti = parsed.data.actions.find((a) => /^(multiattack|attaques multiples)\b/i.test(a.name.trim()))?.text;
    const citees = texteMulti
      ? actionsUtiliseesParLaMultiattaque(texteMulti, parsed.data.actions.map((a) => a.name)).flatMap((nom) => {
          const lue = npcSaveActionFromAction(parsed.data.actions.find((a) => a.name === nom)!, { repetee: true, tours: true });
          return lue ? [lue] : [];
        })
      : [];
    if (citees.length > 0) capacitesDeMultiattaque.set(b.entity_id, citees);
    const tetes = tetesMultiplesDe(parsed.data.traits);
    const morsure = texteMulti ? morsuresParTete(texteMulti) : null;
    if (tetes && morsure) tetesDesFiches.set(b.entity_id, { profil: tetes, morsure });
    const usagesDeLaFiche = creatureResourcesFrom(parsed.data.actions);
    const enBonus = parsed.data.actions
      .filter((a) => a.play?.cost === "bonus" && !usagesDeLaFiche.some((r) => r.key === abilityKey(a.name)))
      .flatMap((a) => {
        const lue = npcSaveActionFromAction(a, { tours: true });
        return lue?.jusquAuProchainTour ? [lue] : [];
      });
    // V4-184 : une action bonus bornée qui tient son état (Regard pétrifiant du basilic, de la méduse : Recharge).
    const enBonusBornees = parsed.data.actions
      .filter((a) => a.play?.cost === "bonus" && usagesDeLaFiche.some((r) => r.key === abilityKey(a.name)))
      .flatMap((a) => {
        const lue = npcSaveActionFromAction(a, { repetee: true, tours: true });
        return lue && (lue.repetee || lue.jusquAuProchainTour) && !lue.failDamage ? [lue] : [];
      });
    if (enBonus.length + enBonusBornees.length > 0) capacitesBonus.set(b.entity_id, [...enBonus, ...enBonusBornees]);
    const regard = regardDeDebutDeTourDe(parsed.data.reactions);
    if (regard) regards.set(b.entity_id, regard);
    const cri = criDeGuerreDe(parsed.data.actions);
    if (cri) cris.set(b.entity_id, cri);
    // V4-184 : le souffle secondaire d'un dragon métallique (répulsif, ou en deux temps : Sommeil, Paralysie).
    // Ou qui gêne (Lenteur du cuivre, Affaiblissement de l'or) : son effet tient sur qui le rate.
    const repulsif = souffleRepulsifDe(parsed.data.actions) ?? souffleEnDeuxTempsDe(parsed.data.actions) ?? souffleQuiGeneDe(parsed.data.actions);
    if (repulsif) repulsifs.set(b.entity_id, repulsif);
    const ramene = ramenerDe(parsed.data.actions);
    if (ramene) ramenes.set(b.entity_id, { profil: ramene, parLaMultiattaque: ramene.cout !== "bonus" && texteMulti !== undefined && texteMulti.includes(abilityName(ramene.nom)) });
    // V4-184 : les réactions bornées (Dévier le projectile, Recharge 5-6 ; Nuage d'encre, 1/jour) se rechargent aussi au début de son tour.
    const usages = creatureResourcesFrom([...parsed.data.actions, ...parsed.data.reactions]);
    if (usages.length > 0) {
      ressources.set(b.entity_id, usages);
      const bornees = parsed.data.actions.flatMap((a) => {
        // Une action bonus bornée se joue en action bonus (`capaciteBonus`), pas à la place de ses attaques.
        const lue = usages.some((r) => r.key === abilityKey(a.name)) && a.play?.cost !== "bonus" ? npcSaveActionFromAction(a, { repetee: true, tours: true }) : null;
        return lue ? [lue] : [];
      });
      if (bornees.length > 0) capacites.set(b.entity_id, bornees);
    }
    const incantation = incantationDuPnj(parsed.data.actions);
    if (incantation && incantation.sorts.some((s) => s.usages !== null)) incantations.set(b.entity_id, incantation);
    if (incantation && incantation.sorts.some((s) => SORTS_DE_FUITE.has(s.key))) illusionnistes.set(b.entity_id, incantation);
    // V4-115 (F3) : une action légendaire qui lance un sort de l'incantation (« uses Spellcasting to cast Scorching Ray »).
    if (incantation && parsed.data.legendary_actions.some((a) => sortDeLegendaire(a.text, incantation))) incantationsLegendaires.set(b.entity_id, incantation);
    vitesses.set(b.entity_id, speedInMetres(parsed.data.speed));
    vitessesDesFiches.set(b.entity_id, vitessesDeLaPhrase(parsed.data.speed));
    const competence = Object.entries(parsed.data.skills ?? {}).find(([cle]) => /^m[eé]dec?ine$/i.test(cle))?.[1];
    medecine.set(b.entity_id, competence ?? abilityModifier(parsed.data.abilities.wis));
  }

  // V4-177 : un compagnon bâti comme un personnage (fiche de classe, sans fiche allégée) joue avec le profil tiré de sa fiche.
  const sansFiche = entites.filter((id) => !statblocks.has(id) && id !== params.pcEntityId);
  const usagesDesLignes = new Map(lignes.flatMap((l) => (l.entity_id && sansFiche.includes(l.entity_id) ? [[l.entity_id, (l.resources_used ?? {}) as Record<string, number>] as const] : [])));
  const lignesDesEntites = new Map(lignes.flatMap((l) => (l.entity_id && sansFiche.includes(l.entity_id) ? [[l.entity_id, l.id] as const] : [])));
  const compagnons = await profilsDesCompagnonsAFiche(supabase, { entityIds: sansFiche, campaignId: params.campaignId, locale: params.locale ?? "fr", usagesDesLignes, lignesDesEntites });
  for (const [id, { profil }] of compagnons) {
    statblocks.set(id, profil.statblock);
    fiches.set(id, profil.attaques);
    actionsDesFiches.set(id, []);
    if (profil.multiattaque) multiattaques.set(id, profil.multiattaque);
    if (profil.incantation) incantations.set(id, profil.incantation);
    vitesses.set(id, profil.vitesse);
    medecine.set(id, profil.medecine);
  }

  // V4-142 : au début du passage, juste après le tour du personnage, une créature touchée qui se fractionne (pouding noir) :
  // la nouvelle ligne joue juste après celle d'origine, ce round déjà. Pas à la reprise (le passage a déjà commencé).
  const faitsDeDivision: string[] = [];
  if (divisions.size > 0 && !params.reprise) {
    const d = await fractionnerEnDebutDePassage(supabase, { combat, lignes, statblocks, pcEntityId: params.pcEntityId, scene, definitions, callerId: params.callerId });
    if (d.nees.length > 0) {
      lignes = d.lignes;
      for (const n of d.nees) {
        for (const liste of [suite, ordre]) {
          const i = liste.findIndex((x) => x.id === n.apres);
          if (i >= 0) liste.splice(i + 1, 0, n.ligne);
          const j = liste.findIndex((x) => x.id === n.apres);
          if (j >= 0) liste[j] = lignes.find((x) => x.id === n.apres)!;
        }
      }
    }
    faitsDeDivision.push(...d.faits);
  }

  // V3.2-161 : la mécanique de leurs sorts, et ce que le personnage en a reconnu (V3.2-147). Rien sans lanceur de sorts.
  const [mecaniques, connuDuPj] =
    incantations.size > 0 || incantationsLegendaires.size > 0
      ? await Promise.all([
          chargerSortsDesPnj(supabase, { campaignId: params.campaignId, incantations: [...incantations.values(), ...incantationsLegendaires.values()], locale: params.locale ?? "fr" }),
          listFacetDiscoveries(supabase, { campaignId: params.campaignId, entityIds: [...new Set([...incantations.keys(), ...incantationsLegendaires.keys()])], userId: params.callerId }),
        ])
      : [new Map<string, MecaniqueSort>(), new Map<string, Set<string>>()];
  // V3.2-222 : le sac des lanceurs (ce qu'ils tiennent, leurs composantes) et le réglage « Composantes coûteuses ».
  // Deux lectures de plus, seulement quand un PNJ du combat lance des sorts.
  const sacs = new Map<string, { row: BlockRow; avant: InventoryBlockData; data: InventoryBlockData }>();
  let couteuses = false;
  if (incantations.size > 0) {
    const [blocsSac, reglages] = await Promise.all([listBlocksByTypeForEntities(supabase, [...incantations.keys()], "inventory"), readTableSettings(supabase, params.campaignId)]);
    for (const b of blocsSac) {
      const lu = zInventoryBlockData.safeParse(b.data);
      if (lu.success) sacs.set(b.entity_id, { row: b, avant: lu.data, data: lu.data });
      else console.error("V3.2-222 : sac de PNJ illisible, ses composantes ne sont pas vérifiées", b.entity_id, lu.error.issues);
    }
    couteuses = reglages !== "not_found" && reglages.solo_costly_components;
  }
  // V4-179 : les zones qui durent du combat (un Silence), lues une fois, seulement quand un objet de sort est posé.
  const zonesLues: { zones: ZonePosee[]; campDe: (id: string) => string | null } =
    lignes.some((l) => estObjetDeSort(l) && posOf(l) !== null)
      ? await lireLesZones(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes, pcEntityIds: new Set([params.pcEntityId]), callerIsGm: true }).catch((err: unknown) => {
          console.error("V4-179 : zones du combat illisibles, ni Silence ni mur n'y sont lus", combat.id, err);
          return { zones: [] as ZonePosee[], campDe: () => null };
        })
      : { zones: [], campDe: () => null };
  const zonesDuCombat = zonesLues.zones;
  /** V3.2-222 — le contrôle des composantes d'un sort pour ce PNJ : ses états, ce qu'il tient, son sac (V4-179 : et ceux de la zone où il se tient). */
  const composantesDuPnj = (p: CombatParticipantRow, m: MecaniqueSort, incantation: IncantationPnj) => {
    const items = p.entity_id ? (sacs.get(p.entity_id)?.data.items ?? []) : [];
    const nom = (i: InventoryBlockData["items"][number]) => ("label" in i ? i.label : i.ref.kind === "rule" ? i.ref.key : "");
    const tenus: ObjetTenu[] = items.filter(tenuEnMain).map((i) => (estFocalisation(nom(i)) ? { focalisation: true } : i.slot === "two_hands" ? { arme: { deuxMains: true } } : {}));
    const traits = p.entity_id ? (statblocks.get(p.entity_id)?.traits ?? []) : [];
    return verifierComposantes({
      composantes: m.composantes ?? [],
      material: m.material,
      etats: [...(Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []), ...etatsDeLaScene(zonesDuCombat, at[p.id] ?? posOf(p))],
      tenus,
      mageDeGuerre: traits.some((t) => /war caster|mage de guerre/i.test(t.name)),
      couteuses,
      sansMateriel: incantation.sansMateriel === true,
      objets: items.map((i) => ({ id: i.id, nom: nom(i), qty: i.qty, valeurPo: null })),
    });
  };
  /** Les usages dépensés par participant (`resources_used`), et les sorts vus par le personnage, par PNJ. */
  const usagesApres = new Map<string, Record<string, number>>();
  const sortsVus = new Map<string, Set<string>>();
  /** V4-65 : la concentration qu'un sort de PNJ vient de poser, par participant. */
  const concentrationsApres = new Map<string, { label: string }>();
  // V4-198 : la concentration qu'un PNJ tient sur une image hors combat passe sur sa ligne quand il entre au combat ;
  // la scène la suit (`concentrationsPnj`), relue ici et réécrite avec elle.
  const concentrationsPnj: Record<string, { sort: string; combatId?: string }> = { ...(scene.concentrationsPnj ?? {}) };
  let concentrationsPnjChange = false;
  for (const l of lignes) {
    const e = l.entity_id ? concentrationsPnj[l.entity_id] : undefined;
    if (!e || !l.entity_id || e.combatId === combat.id) continue;
    const tenue = concentrationDeLaLigne(l);
    if (tenue === null) concentrationsApres.set(l.id, { label: e.sort });
    if (tenue === null || tenue === e.sort) concentrationsPnj[l.entity_id] = { sort: e.sort, combatId: combat.id };
    else delete concentrationsPnj[l.entity_id];
    concentrationsPnjChange = true;
  }
  // V4-198 : les usages bornés qu'il a déjà dépensés depuis son dernier repos long (hors combat, ou dans un combat d'avant) reviennent sur sa ligne.
  const incantationDuJour = (entityId: string) => incantations.get(entityId) ?? illusionnistes.get(entityId);
  for (const l of lignes) {
    const inc = l.entity_id ? incantationDuJour(l.entity_id) : undefined;
    if (!inc || !l.entity_id) continue;
    const reportes = usagesReportes(inc, usagesAvantLeRepos(scene.usagesPnj?.[l.entity_id], minutesAbsolues(scene.time)), (l.resources_used ?? {}) as Record<string, number>);
    if (reportes) usagesApres.set(l.id, reportes);
  }
  let ficheDuPj: Awaited<ReturnType<typeof resolveCharacterActionContext>> | undefined = ficheDesReflexes;
  /** V4-169 : sa fiche avec ses propres auras, pour ses sauvegardes seulement (lue au premier jet de sauvegarde). */
  let ficheDesSauvegardes: CharacterActionContext | undefined;
  /**
   * V4-197 (Esquive cavalière) : l'Esquive totale qu'un compagnon reçoit des auras du personnage (sa fiche déjà lue),
   * quand l'effet soumet aussi le personnage à la même sauvegarde (`vises`).
   */
  const esquiveDuCompagnon = (l: CombatParticipantRow, vises: readonly string[]): string[] => (l.is_ally && vises.includes(pj.id) && ficheDuPj ? esquiveDesAurasDuPjPour(ficheDuPj, pj, l) : []);
  /** V4-152 : l'abri qu'une ligne reçoit des auras (Châtiment de protection) ; rien n'est lu si aucun PJ n'en porte la marque. */
  const abriDeLaLigne = (cible: CombatParticipantRow) =>
    abriRecuDesAuras(supabase, {
      campaignId: params.campaignId,
      locale: params.locale ?? "fr",
      participants: lignes,
      pcEntityIds: new Set(pj.entity_id ? [pj.entity_id] : []),
      cible,
      ...(ficheDuPj ? { loaded: [ficheDuPj] } : {}),
    });

  /** V4-184 : ses PV au début du passage (la malédiction du lycanthrope joue quand il tombe pendant celui-ci). */
  const pvDuPjAuDebut = pj.hp_current ?? 0;
  // Le personnage à terre : mourant (un allié peut le stabiliser), stabilisé ou mort. Lu seulement s'il est à 0 PV.
  const etatPj = (pj.hp_current ?? 0) <= 0 && pj.entity_id ? await getEntityRuntimeState(supabase, pj.entity_id, params.campaignId) : null;
  let pjMourant = etatPj !== null && isDying({ hp: etatPj.hp, deathSaves: etatPj.death_saves });
  /** V4-175 : mort (trois échecs), un allié peut le relever dans le délai d'un sort. */
  let pjMort = etatPj !== null && etatPj.death_saves.fail >= 3;

  const pv = new Map(lignes.map((p) => [p.id, p.hp_current ?? 0]));
  const zones = new Map(scene.present.map((p) => [p.entityId, p.zone as ZoneCombat]));
  const faits: string[] = [...finDuTourDuPj, ...faitsDeDivision];
  const effets: ResolvedEffect[] = [];
  // V4-130 : le tour du personnage s'achève ; sa Rage, que rien n'a prolongée pendant ce tour, retombe.
  // Pas à la reprise (son tour est déjà fini), ni quand les PNJ jouent avant lui.
  if (!avantLePjSeulement && !params.reprise) {
    const finDeRage = await rageEnFinDeTour(supabase, {
      campaignId: params.campaignId,
      ligne: pj,
      stampDeSonTour: ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, rangPj),
      callerId: params.callerId,
      callerIsGm: true,
      locale: params.locale ?? "fr",
    });
    if (finDeRage) faits.push(finDeRage);
  }
  // V4-70 : les marques des bottes (V3.1-148) en solo, comme à la bascule de la table (`combats.ts`).
  // Le tour du personnage s'achève : ses Vexations et marques « Étudié » d'un round passé tombent.
  const etatsDe = (p: CombatParticipantRow): string[] => (Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []);
  /** Les marques déjà retirées dans ce tour, pour ne pas les retirer deux fois (`participant:<id>|<marque>`). */
  const marquesRetirees = new Set<string>();
  const retirerMarque = (p: CombatParticipantRow, key: string) => {
    const cle = `participant:${p.id}|${key}`;
    if (marquesRetirees.has(cle)) return;
    marquesRetirees.add(cle);
    effets.push({ action: "remove_condition", who: `participant:${p.id}`, key });
  };
  /** V4-248 : les marques de soins bloqués posées pendant ce passage (la ligne lue n'en sait rien encore). */
  const soinsBloquesPoses = new Map<string, Set<string>>();
  const etatsDesSoins = (p: CombatParticipantRow): string[] => [...etatsDe(p).filter((c) => !marquesRetirees.has(`participant:${p.id}|${c}`)), ...(soinsBloquesPoses.get(p.id) ?? [])];
  /** Cette créature ne peut pas regagner de PV pour l'instant : personne ne gaspille un soin sur elle. */
  const soinsEmpeches = (p: CombatParticipantRow): boolean => soinsBloques(etatsDesSoins(p));
  const rouvrirLesSoins = (p: CombatParticipantRow, marques: readonly string[]) => {
    for (const m of marques) {
      soinsBloquesPoses.get(p.id)?.delete(m);
      retirerMarque(p, m);
    }
  };
  /** V4-66 : les esquives posées pendant ce tour des PNJ (la ligne lue n'en sait rien encore). */
  const esquivesPosees = new Set<string>();
  /** Les états d'un participant tels que ce tour les a laissés : sans les marques retirées, avec les esquives posées. */
  const etatsActuels = (p: CombatParticipantRow): string[] => {
    const restent = etatsDe(p).filter((c) => !marquesRetirees.has(`participant:${p.id}|${c}`));
    return esquivesPosees.has(p.id) && !restent.includes(DODGE_MARKER) ? [...restent, DODGE_MARKER] : restent;
  };
  /** V4-184 : une action « (Wolf or Hybrid Form Only) » ne se joue que dans les formes qu'elle nomme (la marque `forme:`, sinon la vraie). */
  const dansSaForme = (p: CombatParticipantRow) => {
    const vraie = p.entity_id ? vraiesFormes.get(p.entity_id) : undefined;
    if (!vraie) return () => true;
    const forme = formeTenue(etatsActuels(p)) ?? vraie;
    return (a: { name: string }) => utilisableDansLaForme(a.name, forme);
  };
  /** V4-184 : l'état des têtes de chaque hydre pendant ce passage (sa marque n'est écrite qu'à la fin, `ecrireLesTetes`). */
  const etatsDesTetes = new Map<string, EtatDesTetes>();
  const feuAvantSonTour = new Set<string>();
  const tetesDe = (l: CombatParticipantRow): EtatDesTetes => {
    const profil = l.entity_id ? tetesDesFiches.get(l.entity_id)?.profil : undefined;
    if (!profil) return { vivantes: 1, mortes: 0, repere: 0 };
    const e = etatsDesTetes.get(l.id) ?? etatDesTetes(etatsDe(l), profil, l.hp_max ?? l.hp_current ?? 0);
    etatsDesTetes.set(l.id, e);
    return e;
  };
  const esquiver = (p: CombatParticipantRow) => {
    esquivesPosees.add(p.id);
    effets.push({ action: "apply_condition", who: `participant:${p.id}`, key: DODGE_MARKER });
  };
  /** V4-139 : l'usage borné d'une action bonus reste-t-il (recharge prête, utilisations du jour) ? */
  const usageDisponible = (p: CombatParticipantRow) => (cle: string) => {
    const r = p.entity_id ? ressources.get(p.entity_id)?.find((x) => x.key === cle) : undefined;
    return !r || usagesRestants(usagesApres.get(p.id) ?? ((p.resources_used ?? {}) as Record<string, number>), r) > 0;
  };
  /**
   * V4-184 — le milieu d'un PNJ : sous l'eau quand le personnage l'est (son souffle suivi, V4-110), ou quand il ne
   * fait que ramper hors de l'eau (3 m au plus à pied, et nage) ; sa Vitesse de nage en mètres.
   */
  const milieuDe = (l: { entity_id: string | null }): MilieuDuPnj => {
    const fiche = l.entity_id ? statblocks.get(l.entity_id) : undefined;
    const nage = fiche ? vitesseDeNage(fiche.speed) : null;
    const pied = fiche ? speedInMetres(fiche.speed) : speedInMetres("");
    return { sousLEau: Object.keys(scene.sousLEau ?? {}).length > 0 || (nage !== null && pied <= 3.01 && nage > pied), nage };
  };
  // V4-197 (Aura d'entrain) : un compagnon qui débute ce tour des PNJ dans l'aura du personnage va plus loin.
  // La fiche du personnage n'est lue que s'il a un compagnon posé ; rien sinon.
  const vitesseDAura = new Map<string, number>();
  const compagnonsPoses = lignes.filter((l) => l.is_ally && l.id !== pj.id && l.entity_id !== null && l.pos_x !== null && l.pos_y !== null);
  if (compagnonsPoses.length > 0 && pj.entity_id && pj.pos_x !== null && pj.pos_y !== null) {
    ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
    if (ficheDuPj && ficheDuPj.sheet.features.some((f) => (f.auras ?? []).length > 0)) {
      for (const c of compagnonsPoses) {
        const pieds = vitesseDesAurasDuPjPour(ficheDuPj, pj, c);
        if (pieds > 0) vitesseDAura.set(c.entity_id!, feetToPlanMetres(pieds));
      }
    }
  }
  /** V4-184 : sa Vitesse du tour, en mètres : sous l'eau, sa nage si elle passe sa Vitesse au sol. */
  const vitesseDuMilieu = (l: { entity_id: string | null }): number => {
    const pied = ((l.entity_id ? vitesses.get(l.entity_id) : undefined) ?? speedInMetres("")) + (l.entity_id ? (vitesseDAura.get(l.entity_id) ?? 0) : 0);
    const m = milieuDe(l);
    return m.sousLEau && m.nage !== null && m.nage > pied ? m.nage : pied;
  };
  /** V4-140 : ceux qui ont déjà joué leur action bonus ce tour (une seule par tour). */
  const bonusJoues = new Set<string>();
  /** V4-197 (Foulée féerique, humeur furibonde) : l'avantage à la prochaine attaque de l'esprit, ce tour. */
  const avantagesDeFoulee = new Set<string>();
  /** Sa Vitesse ce tour : ralentie (bottes, Visée), divisée par deux sous un Souffle de lenteur (V4-184). */
  /**
   * V4-184 : affaibli par un Souffle affaiblissant (sa marque) : le désavantage en Force, et le malus aux dégâts du souffle
   * d'un dragon du combat (sinon 2, le plus petit : « subtracts 2 (1d4) »).
   */
  const affaibliDe = (p: CombatParticipantRow) => {
    const malus = [...repulsifs.values()].flatMap((r) => r.effet?.modifiers.filter((m) => m.target === "damage" && typeof m.value === "number").map((m) => -Number(m.value)) ?? []);
    return affaiblissementDuSouffle(etatsActuels(p), malus.length > 0 ? Math.max(...malus) : 2);
  };
  const vitesseDuPnj = (p: CombatParticipantRow, metres: number) => {
    // V4-258 : la léthargie d'une aura se pose et tombe au début de ce tour même : lue telle qu'elle est à cet instant.
    const etats = [...etatsDe(p).filter((c) => c !== MARQUE_LETHARGIE), ...(clesDEtats(p).includes(MARQUE_LETHARGIE) ? [MARQUE_LETHARGIE] : [])];
    return vitesseRalentie(metres, etats) / (estRalentiParSouffle(etats) ? 2 : 1);
  };
  /** V4-139 : son action bonus jouée ; son usage borné, s'il en a un, est dépensé (écrit en fin de tour). */
  const depenserActionBonus = (p: CombatParticipantRow, usage: string | null) => {
    bonusJoues.add(p.id);
    if (usage) usagesApres.set(p.id, depenserUsage(usagesApres.get(p.id) ?? ((p.resources_used ?? {}) as Record<string, number>), usage));
  };
  /**
   * V4-187 — le PNJ dont la Bourrasque a soufflé la torche (marque `lumiere:soufflee:`) la rallume
   * en action Bonus, s'il a une boîte d'allume-feu dans son inventaire du wiki. Coût : une lecture
   * de son inventaire, seulement quand sa ligne porte une flamme soufflée.
   */
  const rallumerSaFlamme = async (pnj: CombatParticipantRow) => {
    const etats = etatsActuels(pnj);
    if (!pnj.entity_id || bonusJoues.has(pnj.id) || (pv.get(pnj.id) ?? 0) <= 0 || !etats.some((c) => c.startsWith(MARQUE_SOUFFLEE))) return;
    const [sac] = await listBlocksByTypeForEntities(supabase, [pnj.entity_id], "inventory");
    const lu = sac ? zInventoryBlockData.safeParse(sac.data) : null;
    const cles = lu?.success ? lu.data.items.flatMap((i) => ("ref" in i && i.ref.kind === "rule" ? [i.ref.key] : [])) : [];
    const rallume = lumiereARallumer(etats, cles);
    const lumiere = rallume ? lumiereDeLObjet(rallume.cle) : null;
    if (!rallume || !lumiere) return;
    depenserActionBonus(pnj, null);
    for (const c of etats.filter((x) => x.startsWith(MARQUE_SOUFFLEE))) retirerMarque(pnj, c);
    effets.push({ action: "apply_condition", who: `participant:${pnj.id}`, key: marqueDeLumiere(rallume.cle) });
    faits.push(`${pnj.label} rallume ${lumiere.defini} (boîte d'allume-feu, action bonus).`);
  };
  /**
   * V4-140 — se cacher en action bonus après son attaque : aucun ennemi debout à son contact, un test de
   * Discrétion (d20 du serveur) d'au moins 15, et plus haut que la Perception passive du personnage, qui le
   * verrait sinon. Caché, son total est ce contre quoi on le cherchera (`stealth_total`, comme pour le personnage).
   */
  /** V4-198 : il ne tient aucune concentration (ni avant ce tour, ni posée ce tour). */
  const peutSeConcentrer = (pnj: CombatParticipantRow) => (pnj.concentration ?? null) === null && !concentrationsApres.has(pnj.id);
  /**
   * V4-198 — se cacher dans une illusion (tendre une embuscade), son action : qui sait Image silencieuse ou
   * Image majeure, ne peut frapper personne ce tour et n'a aucun ennemi debout à son contact s'entoure d'une
   * image (une pile de caisses), tenue par sa concentration, et s'y cache : un test de Discrétion (d20 du
   * serveur) plus haut que la Perception passive du personnage. Le personnage le trouve en cherchant, ou en
   * perçant l'image (Étude, toucher). `false` : il ne le fait pas.
   */
  const seCacherDansUneIllusion = async (pnj: CombatParticipantRow): Promise<boolean> => {
    const incantation = pnj.entity_id ? illusionnistes.get(pnj.entity_id) : undefined;
    const fiche = pnj.entity_id ? statblocks.get(pnj.entity_id) : undefined;
    if (!incantation || !fiche || !pnj.entity_id || !scene.locationId || clesDEtats(pnj).includes("hidden") || (pv.get(pnj.id) ?? 0) <= 0) return false;
    const auContact = lignes.some((l) => l.is_ally !== pnj.is_ally && (pv.get(l.id) ?? 0) > 0 && !estNeutralise(etatsActuels(l)) && (contactEntre(pnj, l) ?? (l.id === pj.id && present.find((x) => x.entityId === pnj.entity_id)?.zone === "engaged")));
    if (auContact) return false;
    const utilises = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
    const cache = illusionDeCachette({ incantation, utilises, lanceurId: pnj.entity_id, lanceurNom: pnj.label, locationId: scene.locationId, piece: pieceCourante(scene), maintenant: minutesAbsolues(scene.time), id: `pnj:${pnj.id}:${combat.round}`, peutSeConcentrer: peutSeConcentrer(pnj) });
    if (!cache) return false;
    if (cache.sort.usages !== null) usagesApres.set(pnj.id, { ...utilises, [cleDUsage(cache.sort)]: (utilises[cleDUsage(cache.sort)] ?? 0) + 1 });
    concentrationsApres.set(pnj.id, { label: cache.illusion.sortNom });
    concentrationsPnj[pnj.entity_id] = { sort: cache.illusion.sortNom, combatId: combat.id };
    concentrationsPnjChange = true;
    illusionsDesPnj.push(cache.illusion);
    const total = serverRng.nextInt(20) + 1 + bonusDeDiscretion(fiche);
    if (pj.entity_id) ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
    const passive = ficheDuPj?.sheet.passives.perception.value ?? 10;
    const vu = (connuDuPj.get(pnj.entity_id) ?? new Set<string>()).has(facetteSortReconnu(cache.sort.key)) ? cache.illusion.sortNom : "un sort";
    if (passive >= total) {
      faits.push(`${pnj.label} lance ${vu} : ${CACHETTE} apparaît, où il se glisse ; ${pj.label} l'y voit entrer (Discrétion : ${total}).`);
      return true;
    }
    effets.push({ action: "apply_condition", who: `participant:${pnj.id}`, key: "hidden" });
    await updateCombatParticipant(supabase, pnj.id, { stealthTotal: total });
    faits.push(`${pnj.label} lance ${vu} : ${CACHETTE} apparaît, et il disparaît derrière (Discrétion : ${total}).`);
    return true;
  };
  const seCacherApres = async (pnj: CombatParticipantRow) => {
    if (!pnj.entity_id || bonusJoues.has(pnj.id) || (pv.get(pnj.id) ?? 0) <= 0) return;
    const geste = cacheBonus(actionsDesFiches.get(pnj.entity_id) ?? [], usageDisponible(pnj), lightingAt(scene.time));
    const fiche = statblocks.get(pnj.entity_id);
    if (!geste || !fiche) return;
    const auContact = lignes.some((l) => l.is_ally !== pnj.is_ally && (pv.get(l.id) ?? 0) > 0 && !estNeutralise(etatsActuels(l)) && (contactEntre(pnj, l) ?? (l.id === pj.id && present.find((x) => x.entityId === pnj.entity_id)?.zone === "engaged")));
    if (auContact) return;
    depenserActionBonus(pnj, geste.usage);
    // V4-149 : en plein soleil (le Nimbe sacré compris), la Sensibilité au soleil lui donne le désavantage.
    const auSoleil = await soleilSurSesTests(pnj);
    const d1 = serverRng.nextInt(20) + 1;
    const naturel = auSoleil === "disadvantage" ? Math.min(d1, serverRng.nextInt(20) + 1) : d1;
    const total = naturel + bonusDeDiscretion(fiche);
    if (pj.entity_id) ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
    const passive = ficheDuPj?.sheet.passives.perception.value ?? 10;
    const issue = peutSeCacherEnCombat({ total, ennemisAuContact: 0 });
    const lu = `Discrétion : ${total} (dé : ${naturel})`;
    if (!issue.cache || passive >= total) {
      faits.push(`${pnj.label} tente de se cacher (${abilityName(geste.nom)}, action bonus ; ${lu}) : ${issue.cache ? `${pj.label} le voit encore` : "raté"}.`);
      return;
    }
    effets.push({ action: "apply_condition", who: `participant:${pnj.id}`, key: "hidden" });
    await updateCombatParticipant(supabase, pnj.id, { stealthTotal: total });
    faits.push(`${pnj.label} se cache (${abilityName(geste.nom)}, action bonus ; ${lu}).`);
  };
  /**
   * V4-140 — le sort de soin qu'il lance en action bonus : un allié debout (ou lui-même) en péril, le plus
   * blessé ; un sort au contact (Soins) seulement à son contact sur le plan. `null` : rien à soigner.
   */
  const soinBonus = (pnj: CombatParticipantRow, allies: readonly CombatParticipantRow[], cout: "bonus" | "action" = "bonus") => {
    const incantation = incantationDe(pnj);
    const fiche = pnj.entity_id ? statblocks.get(pnj.entity_id) : undefined;
    if (!incantation || !fiche || (cout === "bonus" && bonusJoues.has(pnj.id))) return null;
    const utilises = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
    // V4-177 : en action, un sort de soin ordinaire (Soins) ; tous les PV d'un coup restent au Mot de pouvoir guérisseur.
    const sort = incantation.sorts.find((x) => {
      const m = mecaniques.get(x.key);
      const bonCout = cout === "bonus" ? x.cout === "bonus" : !x.cout && m !== undefined && !spellSummary(m.effets).healFull;
      return bonCout && m?.genre === "heal" && (x.usages === null || (utilises[cleDUsage(x)] ?? 0) < x.usages);
    });
    if (!sort) return null;
    const auContact = sort.key === "cure-wounds";
    // V4-177 : en action, un allié tombé à 0 PV (encore au combat, pas mort) se relève aussi d'un soin.
    const blesses = [pnj, ...allies]
      .filter((l) => ((pv.get(l.id) ?? 0) > 0 || (cout === "action" && etat(l) === "combat" && !etatsDe(l).includes("dead") && !estObjetDeSort(l))) && l.hp_max !== null && (pv.get(l.id) ?? 0) * 2 <= l.hp_max)
      .filter((l) => !soinsEmpeches(l))
      .filter((l) => !auContact || l.id === pnj.id || (contactEntre(pnj, l) ?? true))
      .sort((a, b) => (pv.get(a.id) ?? 0) / (a.hp_max ?? 1) - (pv.get(b.id) ?? 0) / (b.hp_max ?? 1));
    const cible = blesses[0];
    const m = mecaniques.get(sort.key)!;
    const montant = cible ? lancerUnSoin(m, sort.niveauLance ?? m.niveau, abilityModifier(fiche.abilities[incantation.caracteristique])) : null;
    return cible && montant !== null && montant > 0 ? { sort, cible, montant, nom: m.nom } : null;
  };
  /**
   * V4-177 — une activation de soin de la fiche d'un compagnon (Second souffle, Survivance), jouée par
   * `activateFeature` comme le personnage la jouerait : usages dépensés sur sa fiche, sans budget du tour
   * (le passage des PNJ tient le sien). Sur soi s'il est en péril, sinon sur les alliés en péril. Rend
   * `true` si elle a été jouée. Coût : l'activation, puis une lecture des lignes pour les PV rendus.
   */
  const soinParAptitude = async (pnj: CombatParticipantRow, allies: readonly CombatParticipantRow[], cout: ActivationDeSoin["cout"]): Promise<boolean> => {
    const lu = pnj.entity_id ? compagnons.get(pnj.entity_id) : undefined;
    if (!lu || !pnj.entity_id || (cout === "bonus" && bonusJoues.has(pnj.id))) return false;
    const enPeril = (l: CombatParticipantRow) => l.hp_max !== null && etat(l) === "combat" && !etatsDe(l).includes("dead") && !estObjetDeSort(l) && !soinsEmpeches(l) && (pv.get(l.id) ?? 0) * 2 <= l.hp_max;
    for (const a of lu.profil.soins.filter((x) => x.cout === cout)) {
      const cibles = a.surSoi ? (enPeril(pnj) ? [pnj] : []) : [pnj, ...allies].filter(enPeril);
      if (cibles.length === 0) continue;
      const r = await activateFeature(supabase, {
        entityId: pnj.entity_id,
        campaignId: params.campaignId,
        ruleKey: a.ruleKey,
        activationId: a.activationId,
        variantId: a.variantId,
        // Une seule cible pour un soin qui en vise une (Étincelle divine) : la plus mal en point.
        targetParticipantIds: a.surSoi ? [] : a.variantId ? [cibles.sort((x, y) => (pv.get(x.id) ?? 0) / (x.hp_max ?? 1) - (pv.get(y.id) ?? 0) / (y.hp_max ?? 1))[0]!.id] : cibles.map((c) => c.id),
        callerId: params.callerId,
        callerIsGm: true,
        locale: params.locale ?? "fr",
        skipBudget: true,
      });
      if (!r.ok) continue;
      if (cout === "bonus") depenserActionBonus(pnj, null);
      decompter(lu, a.ressources);
      await relireApresActivation(cibles);
      faits.push(`${pnj.label} : ${a.label}${cout === "bonus" ? " (action bonus)" : ""}.${r.changes.length > 0 ? ` ${r.changes.join(" ")}` : ""}`);
      return true;
    }
    return false;
  };
  /**
   * V4-197 (Courroux offert) — une activation qu'un jeton accorde à un compagnon bâti comme un personnage, en action
   * Bonus (les embruns d'un Courroux des mers reçu), jouée par `activateFeature` sur l'ennemi debout le plus proche :
   * les valeurs figées du jeton (DD, dés) font le reste. Sans plan, le premier ennemi debout ; hors de portée, rien.
   * Rend `true` si elle a été jouée. Coût : aucune lecture de plus (les effets des lignes sont déjà lus), puis
   * l'activation et une lecture des lignes.
   */
  const jetonEnActionBonus = async (pnj: CombatParticipantRow): Promise<boolean> => {
    if (!pnj.entity_id || bonusJoues.has(pnj.id) || (pv.get(pnj.id) ?? 0) <= 0) return false;
    // Le jeton se pose sur l'entité d'un personnage joueur, sur la ligne de combat d'un autre compagnon.
    const effets = effetsDesLignes.get(pnj.id) ?? [];
    const accordees = [...grantedActivations(effets, pnj.entity_id), ...grantedActivations(effets, `participant:${pnj.id}`)];
    if (accordees.length === 0) return false;
    const loin = (l: CombatParticipantRow) => (at[pnj.id] && at[l.id] ? distance(at[pnj.id]!, at[l.id]!) : 0);
    const cible = lignes.filter((l) => campDe(l) !== campDe(pnj) && auCombat(l) && !estObjetDeSort(l)).sort((a, b) => loin(a) - loin(b))[0];
    if (!cible) return false;
    for (const a of accordees) {
      const r = await activateFeature(supabase, {
        entityId: pnj.entity_id,
        campaignId: params.campaignId,
        ruleKey: a.ruleKey,
        activationId: a.activationId,
        variantId: null,
        targetParticipantIds: [cible.id],
        callerId: params.callerId,
        callerIsGm: true,
        locale: params.locale ?? "fr",
        skipBudget: true,
        coutAttendu: "bonus",
        ligneDuPorteur: pnj.id,
      });
      if (!r.ok) continue;
      depenserActionBonus(pnj, null);
      await relireApresActivation([cible]);
      faits.push(`${pnj.label} vise ${cible.label} (action bonus).${r.changes.length > 0 ? ` ${r.changes.join(" ")}` : ""}`);
      return true;
    }
    return false;
  };
  /** V4-177 — une activation jouée : une utilisation de moins de chacune de ses ressources, pour la suite du passage. */
  const decompter = (lu: { restantes: Record<string, number> }, ressources: readonly string[]) => {
    for (const k of ressources) if (lu.restantes[k] !== undefined) lu.restantes[k] = Math.max(0, lu.restantes[k]! - 1);
  };
  /** V4-177 — après une activation de la fiche d'un compagnon, ce qu'elle a écrit : les PV et les états des lignes touchées. */
  const relireApresActivation = async (touchees: readonly CombatParticipantRow[]) => {
    const relues = await listCombatParticipants(supabase, combat.id);
    for (const c of touchees) {
      const x = relues.find((l) => l.id === c.id);
      if (!x) continue;
      if (x.hp_current !== null) pv.set(c.id, x.hp_current);
      c.conditions = x.conditions;
    }
  };
  /** Le type de créature d'une ligne, lu sur sa fiche allégée (`undead`), en minuscules ; `null` : inconnu. */
  const typeDeCreature = (l: CombatParticipantRow): string | null => {
    const t = l.entity_id ? statblocks.get(l.entity_id)?.creature_type : undefined;
    return t ? t.trim().split(/\s|\(/)[0]!.toLowerCase() : null;
  };
  /** Une défense de la fiche allégée d'une ligne contre un type de dégâts (`resistant`, `immune`) ; rien : aucune connue. */
  const defenseContre = (l: CombatParticipantRow, type: string): "immune" | "resistant" | null => {
    const d = l.entity_id ? statblocks.get(l.entity_id)?.defenses : undefined;
    const lit = (liste: readonly string[] | undefined) => (liste ?? []).some((x) => x.toLowerCase().includes(type.toLowerCase()));
    return lit(d?.damage_immunities) ? "immune" : lit(d?.damage_resistances) ? "resistant" : null;
  };
  /**
   * V4-177 — une aptitude offensive de la fiche d'un compagnon, en action (Renvoi des morts-vivants, Étincelle divine
   * qui blesse, souffle), jouée par `activateFeature` comme le personnage la jouerait : ses usages se dépensent sur sa
   * fiche, les sauvegardes des cibles sont lancées par le serveur.
   * - Une zone filtrée par type (Renvoi) ne se joue que si un ennemi de ce type est debout ; elle les prend tous.
   * - Une zone sans filtre (souffle) se pose vers la cible du tour, comme le souffle d'un PNJ (`areaTargetsInScene`) :
   *   jouée seulement si elle prend un ennemi et aucun allié.
   * - Une aptitude qui vise une créature va à la cible du tour, avec la variante de dégâts qu'elle ne réduit pas.
   * Une ressource qu'un soin de sa fiche dépense aussi n'est pas prise quand il n'en reste qu'une (`garderPourSoigner`).
   * Rend `true` si elle a été jouée. Coût : l'activation, puis une lecture des lignes.
   */
  const aptitudeOffensive = async (pnj: CombatParticipantRow, ennemis: readonly CombatParticipantRow[], visee: CombatParticipantRow | undefined): Promise<boolean> => {
    const lu = pnj.entity_id ? compagnons.get(pnj.entity_id) : undefined;
    if (!lu || !pnj.entity_id || ennemis.length === 0) return false;
    const cible = visee && ennemis.some((e) => e.id === visee.id) ? visee : ennemis[0]!;
    const posDe = (l: CombatParticipantRow) => (plan ? (at[l.id] ?? null) : null);
    const zoneDe = (l: CombatParticipantRow): ZoneCombat =>
      l.id === pj.id ? "engaged" : plan && at[l.id] && at[pj.id] ? zoneFromDistance(distance(at[l.id]!, at[pj.id]!)) : l.entity_id ? (zones.get(l.entity_id) ?? "engaged") : "engaged";
    // Une utilisation gardée pour chaque allié debout à ses côtés (le personnage compris).
    const reserve = reserveDeSoin(lignes.filter((l) => l.id !== pnj.id && l.is_ally === pnj.is_ally && (pv.get(l.id) ?? 0) > 0 && etat(l) === "combat" && !estObjetDeSort(l)).length);
    const essais = lu.profil.offensives.flatMap((a) => {
      if (garderPourSoigner(a, lu.profil.soins, lu.restantes, reserve)) return [];
      if (a.zone && a.typesDeCreature) {
        const prises = ennemis.filter((e) => a.typesDeCreature!.includes(typeDeCreature(e) ?? ""));
        return prises.length > 0 ? [{ a, cibles: prises, rang: 0, aire: null }] : [];
      }
      if (a.zone) {
        if (!a.aire) return [];
        // Loin, sans plan, une zone qui part de lui ne l'atteint pas.
        if (!plan && zoneDe(cible) === "far" && (a.aire.origin === "self" || a.aire.shape === "cone" || a.aire.shape === "line")) return [];
        const debout = lignes.filter((l) => l.id !== pnj.id && (pv.get(l.id) ?? 0) > 0 && !estObjetDeSort(l));
        const autres = debout.map((l) => ({ id: l.id, pos: posDe(l), ennemi: l.is_ally !== pnj.is_ally && ennemis.some((e) => e.id === l.id), zone: zoneDe(l) }));
        // Sur le plan, la visée qui prend le plus d'ennemis sans allié (`meilleureVisee`) ; sans plan, la cible du tour et ceux au contact.
        const lanceurPos = posDe(pnj);
        const places = autres.flatMap((o) => (o.pos ? [{ id: o.id, pos: o.pos, ennemi: o.ennemi }] : []));
        if (lanceurPos && places.length === autres.length) {
          const v = meilleureVisee({ aire: a.aire, lanceur: { id: pnj.id, pos: lanceurPos }, autres: places, cibleDuTour: cible.id });
          if (!v) return [];
          const prisesPlan = v.ids.flatMap((id) => lignes.filter((l) => l.id === id));
          return [{ a, cibles: prisesPlan, rang: 1 - prisesPlan.length / 10, aire: v.point }];
        }
        const ids = horsDeLEthere(areaTargetsInScene({ zone: a.aire, lanceur: { id: pnj.id, pos: lanceurPos }, cible: { id: cible.id, pos: posDe(cible) }, autres }));
        const prises = ids.flatMap((id) => lignes.filter((l) => l.id === id));
        if (prises.some((l) => l.is_ally === pnj.is_ally) || !prises.some((l) => ennemis.some((e) => e.id === l.id))) return [];
        // Plus d'ennemis pris, mieux c'est ; elle passe après une aptitude qui ne vise qu'une créature à dégâts égaux.
        return [{ a, cibles: prises, rang: 1 - prises.length / 10, aire: posDe(cible) }];
      }
      if (a.typesDeCreature && !a.typesDeCreature.includes(typeDeCreature(cible) ?? "")) return [];
      const defense = a.typeDeDegats ? defenseContre(cible, a.typeDeDegats) : null;
      if (defense === "immune") return [];
      return [{ a, cibles: [cible], rang: defense === "resistant" ? 2 : 1, aire: null }];
    });
    for (const { a, cibles, aire } of essais.sort((x, y) => x.rang - y.rang)) {
      const r = await activateFeature(supabase, {
        entityId: pnj.entity_id,
        campaignId: params.campaignId,
        ruleKey: a.ruleKey,
        activationId: a.activationId,
        variantId: a.variantId,
        targetParticipantIds: cibles.map((c) => c.id),
        ...(aire ? { area: { point: aire, aim: aire } } : {}),
        callerId: params.callerId,
        callerIsGm: true,
        locale: params.locale ?? "fr",
        skipBudget: true,
      });
      if (!r.ok) continue;
      decompter(lu, a.ressources);
      await relireApresActivation(cibles);
      faits.push(`${pnj.label} : ${a.label}, sur ${cibles.map((c) => c.label).join(", ")}.${r.changes.length > 0 ? ` ${r.changes.join(" ")}` : ""}`);
      return true;
    }
    return false;
  };
  /**
   * V4-177 — Fougue : son action faite, un compagnon qui en a l'usage reprend une action, une fois par tour.
   * La cible : la même si elle tient, sinon un ennemi à portée de ses armes, sinon (s'il lance des sorts) le
   * premier ennemi debout. `activateFeature` refuse sans usage. Rend la cible et si ses armes l'atteignent, ou `null`.
   */
  const fougueDe = async (pnj: CombatParticipantRow, cible: CombatParticipantRow, auContact: boolean): Promise<{ cible: CombatParticipantRow; aPortee: boolean } | null> => {
    const lu = pnj.entity_id ? compagnons.get(pnj.entity_id) : undefined;
    if (!lu || !pnj.entity_id || lu.profil.relances.length === 0 || (pv.get(pnj.id) ?? 0) <= 0) return null;
    const debout = (l: CombatParticipantRow) => l.is_ally !== pnj.is_ally && (pv.get(l.id) ?? 0) > 0 && etat(l) === "combat" && !etatsDe(l).includes("dead") && !estObjetDeSort(l);
    const aPortee = debout(cible) ? cible : (lignes.find((l) => debout(l) && (!auContact || contactEntre(pnj, l) === true)) ?? null);
    const auSort = lu.profil.incantation ? (lignes.find(debout) ?? null) : null;
    const suivante = aPortee ? { cible: aPortee, aPortee: true } : auSort ? { cible: auSort, aPortee: false } : null;
    if (!suivante) return null;
    for (const a of lu.profil.relances) {
      const r = await activateFeature(supabase, {
        entityId: pnj.entity_id,
        campaignId: params.campaignId,
        ruleKey: a.ruleKey,
        activationId: a.activationId,
        variantId: null,
        targetParticipantIds: [],
        callerId: params.callerId,
        callerIsGm: true,
        locale: params.locale ?? "fr",
        skipBudget: true,
      });
      if (!r.ok) continue;
      faits.push(`${pnj.label} : ${a.label}, une action de plus.`);
      return suivante;
    }
    return null;
  };
  /** V4-107 (B5) : les effets du combat, lus une fois, seulement si un compagnon a une règle qui lit les marques de sa cible. */
  let effetsDuCombatLus: Awaited<ReturnType<typeof effetsDuCombat>> | undefined;
  /** V4-195 (Malédiction) : les PNJ qui ont raté le JS du début de leur tour : ils perdent leur action ce tour. */
  const actionsPerdues = new Set<string>();
  /**
   * V4-177 — l'attaque d'un compagnon contre cette cible, refaite avec les faits du jet quand sa fiche a une règle qui
   * les lit (Marque du chasseur : 1d6 de force contre la proie qu'il a marquée). Sinon, l'attaque telle quelle.
   */
  const attaqueContre = async (pnj: CombatParticipantRow, cible: CombatParticipantRow, attaque: NpcAttack): Promise<NpcAttack> => {
    const lu = pnj.entity_id ? compagnons.get(pnj.entity_id) : undefined;
    const arme = lu?.armes.find((a) => a.label === attaque.name);
    if (!lu || !arme || !pnj.entity_id || !lisLesMarques(lu.sheet.situationalModifiers ?? [])) return attaque;
    effetsDuCombatLus ??= await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: new Set(pj.entity_id ? [pj.entity_id] : []), callerIsGm: true });
    const pcIds = new Set(pj.entity_id ? [pj.entity_id] : []);
    // Posée par sa fiche (son entité) ou par le tour des PNJ (sa ligne).
    const parFiche = marquesSurLaCible(effetsDuCombatLus, cible, pnj.entity_id, pcIds);
    const porteur = cible.entity_id && pcIds.has(cible.entity_id) ? cible.entity_id : `participant:${cible.id}`;
    const parLigne = marquesDe(effetsDuCombatLus.filter((e) => e.bearer === porteur), `participant:${pnj.id}`);
    const marques = [...new Set([...parFiche.marques, ...parLigne.marques])];
    if (marques.length === 0) return attaque;
    return attaqueDeLArme(lu.sheet, arme, { situations: [...new Set([...parFiche.situations, ...parLigne.situations])], cible: etatsActuels(cible), marques });
  };
  /**
   * V4-193 — ce que ses effets qui durent donnent à une ligne sans fiche de personnage (Bénédiction, Bouclier de la
   * foi posés sur un PNJ). Le personnage et un compagnon à fiche les lisent déjà sur leur fiche. Coût (QUOTAS) : les
   * effets du combat, lus une fois pour tout le tour des PNJ (`effetsDuCombatLus`).
   */
  const effetsDeLaLigne = async (l: CombatParticipantRow): Promise<CeQueDonnentSesEffets | null> => {
    if (l.id === pj.id || (l.entity_id !== null && compagnons.has(l.entity_id))) return null;
    const pcIds = new Set(pj.entity_id ? [pj.entity_id] : []);
    effetsDuCombatLus ??= await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIds, callerIsGm: true });
    const r = ceQueDonnentSesEffets(effetsDuCombatLus, porteurDeLaLigne(l, pcIds));
    return r.vide ? null : r;
  };
  if (!enAttente) for (const l of lignes) for (const key of expiredMasteryMarkers(etatsDe(l), { startingSource: null, endingSource: pj.id, round: combat.round, bearer: l.id })) retirerMarque(l, key);
  /** V3.2-97 : les dégâts de chaque coup qui touche le personnage, pour ses jets de concentration. */
  const coupsSurPj: number[] = [];
  let present = scene.present;
  /** V4-198 : les illusions que les PNJ en fuite ont posées ce tour, écrites avec la scène. */
  const illusionsDesPnj: Illusion[] = [];
  /** V4-180 : ce que les PNJ ont lâché (Injonction « Lâche ») et reprennent ; la scène l'écrit à la fin. */
  let solDesPnj = { ...scene };

  // V3.2-127 (ADR 0132) : le plan de la pièce, quand les participants y sont posés. Les PNJ s'y déplacent,
  // et le mobilier abrite leurs cibles. Sans plan, le combat se joue par zones, comme avant.
  const at: Record<string, Point> = {};
  for (const l of lignes) if (l.pos_x !== null && l.pos_y !== null) at[l.id] = { x: Number(l.pos_x), y: Number(l.pos_y) };
  let plan: SpacePlan | null = null;
  /** V4-184 : la clé de la pièce dans le bloc « Plans des pièces » (une retouche : la grille rongée par l'oxydeur). */
  let cleDeLaPiece: string | null = null;
  /** V4-91 : le sol du lieu est difficile (marais, éboulis, neige dehors) : sur le plan, chaque mètre leur coûte double, comme au personnage. */
  let lieuDifficile = false;
  if (at[pj.id] && Object.keys(at).length >= 2) {
    try {
      const luDuPlan = await planDeLaPiece(supabase, scene);
      plan = luDuPlan?.plan ?? null;
      cleDeLaPiece = luDuPlan?.spaceKey ?? null;
      const partie = luDuPlan ? await getCampaignById(supabase, params.campaignId) : null;
      if (luDuPlan && partie) lieuDifficile = await solDifficileDuLieu(supabase, { scene, exposure: luDuPlan.exposure, worldId: partie.world_id, campaignId: params.campaignId });
    } catch (e) {
      console.error("Plan de la pièce illisible pour le tour des PNJ : combat par zones", e);
    }
  }
  const bouges = new Set<string>();
  const surLePlanPnj = (p: CombatParticipantRow) => plan !== null && at[p.id] !== undefined && at[pj.id] !== undefined;
  /** V4-119 : les armes du ruleset et leurs bottes, lues une fois, seulement si un PNJ qui a le trait Maîtrise des armes frappe. */
  let armesDuRuleset: ArmeAvecBotte[] | undefined;
  /**
   * V4-247 (Duel forcé) — les lignes en laisse (la marque `en_laisse`) : la ligne de leur source et la longueur de la laisse.
   * Lues une fois avant le tour des PNJ (`lireLesLaisses`), seulement si une ligne porte la marque.
   */
  let laisses = new Map<string, { ancreId: string; rayon: number; nom: string }>();
  /** Le pas volontaire de cette ligne, borné par sa laisse ; `null` s'il tient tel quel (ou sans laisse). */
  const bornerLePas = (id: string, de: Point, vers: Point): Point | null => {
    const l = laisses.get(id);
    const ancre = l ? at[l.ancreId] : undefined;
    if (!l || !ancre || !horsDeLaLaisse(de, vers, ancre, l.rayon)) return null;
    return bornerALaLaisse(de, vers, ancre, l.rayon);
  };
  /** V4-179 : le pas d'un PNJ vers sa cible (`moveToward`), arrêté avant un mur qui bloque le passage (Mur de force, de pierre). */
  // V4-181 : le Mur de vent n'arrête que certains : ses états (Forme gazeuse), et (`passant`) le familier qui vole, de taille P ou moins.
  const allerVers = (plan0: NonNullable<typeof plan>, places: Record<string, Point>, id: string, cibleId: string, metres: number, passant?: Passant, terrain?: TerrainDuPlan, teleporte = false) => {
    const de = places[id];
    // V4-187 : dans une ligne de vent qui souffle contre lui (Bourrasque), chaque mètre vers son porteur lui coûte le double,
    // combiné (le plus fort l'emporte) au terrain du pas (V4-91 : zones difficiles, espace des autres).
    const vise = places[cibleId];
    const contraires = de && vise ? ventsContraires(zonesDuCombat, de, vise) : [];
    const facteurDuTerrain = terrain?.facteur;
    const terrainDuPas: TerrainDuPlan | undefined =
      contraires.length > 0
        ? { ...terrain, facteur: (pt) => Math.max(facteurDuTerrain ? facteurDuTerrain(pt) : 1, contraires.some((z) => dansLaZone(z, pt)) ? FACTEUR_TERRAIN_DIFFICILE : 1) }
        : terrain;
    const m = moveToward(plan0, places, id, cibleId, metres, terrainDuPas);
    const ligne = lignes.find((l) => l.id === id);
    // V4-193 (Cercle magique) : son type de créature, pour les barrières par type.
    const brut = ligne && ligne.id !== pj.id && ligne.entity_id ? statblocks.get(ligne.entity_id)?.creature_type : undefined;
    // Un téléport ne bute pas sur une barrière par type : il la franchit sur une sauvegarde (`franchirParTeleport`).
    const qui: Passant = { ...passant, etats: ligne ? etatsDe(ligne).map(cleDEtat) : [], type: brut && !teleporte ? typeDeCreatureSrd(brut) : null };
    const arret = m && de && zonesDuCombat.length > 0 ? arretAvantLeMur(zonesDuCombat, de, m.point, qui) : null;
    const pas = m && arret ? { ...m, point: arret.point, metres: arret.metres } : m;
    // V4-247 (Duel forcé) : en laisse, son pas volontaire s'arrête à la longueur de la laisse.
    const borne = pas && de ? bornerLePas(id, de, pas.point) : null;
    if (!pas || (!arret && !borne)) return m;
    const point = borne ?? pas.point;
    const cible = places[cibleId];
    return { point, metres: borne && de ? Math.min(pas.metres, distance(de, point)) : pas.metres, contact: cible !== undefined && distance(point, cible) <= CONTACT_METRES + 1e-9 };
  };
  /** V4-184 : après son pas à pied (`pas`, ou sur place), le saut d'un téléport de `porteeM` vers la place libre vue la plus proche de la cible. */
  const sauterVers = (pas: { point: Point; metres: number } | null | undefined, pnj: CombatParticipantRow, cible: CombatParticipantRow, porteeM: number) => {
    const depart = pas?.point ?? at[pnj.id];
    const vise = at[cible.id];
    if (!plan || !depart || !vise) return null;
    const point = arriveeDansLaPiece({ plan, at: { ...at, [pnj.id]: depart }, moiId: pnj.id, porteeM, vise: { pres: vise } });
    if (!point) return null;
    return { point, metres: (pas?.metres ?? 0) + distance(depart, point), contact: distance(point, vise) <= CONTACT_METRES + 1e-9 };
  };
  /** V4-132 : les zones posées sur le plan (chausse-trappes, billes, Toile), lues au premier pas, et celles déjà frappées dans ce tour des PNJ. */
  let zonesDuPlan: { scene: ScèneDesZones; worldId: string } | null | undefined;
  const frappesDeZone = new Set<string>();
  /** V4-132 : les mètres que chaque PNJ a parcourus pendant ce tour (pour la traversée prudente, à mi-vitesse). */
  const parcourus = new Map<string, number>();
  const deplacer = async (pnj: CombatParticipantRow, point: Point) => {
    const avant = at[pnj.id];
    at[pnj.id] = point;
    bouges.add(pnj.id);
    // V4-132 (règles 2014) : tant que ce pas tient dans la moitié de sa Vitesse, il traverse prudemment (rien ne le presse).
    const longueur = avant ? distance(avant, point) : 0;
    const dejaParcouru = parcourus.get(pnj.id) ?? 0;
    parcourus.set(pnj.id, dejaParcouru + longueur);
    const prudent = avant !== undefined && vaPrudemment(dejaParcouru, longueur, vitesseRalentie(pnj.entity_id ? (vitesses.get(pnj.entity_id) ?? speedInMetres("")) : speedInMetres(""), etatsDe(pnj)));
    // V4-132 : un PNJ qui entre dans une zone posée en subit le coup PENDANT son pas (dégâts et états tenus en mémoire,
    // comme les siens) ; retenu (chausse-trappes ratées, piège), il s'arrête là où il est entré.
    if (avant && plan && pnj.id !== pj.id && pj.entity_id) {
      if (zonesDuPlan === undefined) {
        try {
          const scene = await lireLesZones(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes, pcEntityIds: new Set([pj.entity_id]), callerIsGm: true });
          const partie = scene.zones.length > 0 ? await getCampaignById(supabase, params.campaignId) : null;
          zonesDuPlan = partie ? { scene, worldId: partie.world_id } : null;
        } catch (e) {
          console.error("Zones du plan illisibles au pas des PNJ : jouées après leur tour", e);
          zonesDuPlan = null;
        }
      }
      if (zonesDuPlan) {
        const r = await coupsDuPasEnMemoire(supabase, { campaignId: params.campaignId, worldId: zonesDuPlan.worldId, combat, lignes, pcEntityIds: new Set([pj.entity_id]), scene: zonesDuPlan.scene, mover: pnj, avant, apres: point, callerId: params.callerId, frappes: frappesDeZone, ...(prudent ? { prudent: true } : {}) });
        faits.push(...r.phrases);
        if (r.arret) {
          at[pnj.id] = r.arret;
          point = r.arret;
        }
        for (const d of r.degats) await toucher(pnj, d.amount, [], [d.damage_type]);
        if (r.conditions.length > 0) await toucher(pnj, 0, r.conditions);
      }
    }
    const pjPos = at[pj.id];
    if (pjPos && pnj.entity_id) present = present.map((p) => (p.entityId === pnj.entity_id ? { ...p, zone: zoneFromDistance(distance(point, pjPos)) } : p));
    // V4-188 : sa monture le porte : elle le suit, à son contact (la place libre la plus proche de la sienne).
    const selleDuPas = lireSelle(clesDEtats(pnj));
    const portee = selleDuPas?.role === "cavalier" && plan ? lignes.find((l) => l.id === selleDuPas.autreId && at[l.id]) : undefined;
    if (portee && plan) {
      const d = at[portee.id]!;
      const place = freePlaces(plan, at, portee.id)
        .filter((q) => distance(q, point) <= CONTACT_METRES + 1e-6)
        .sort((a, b) => distance(a, d) - distance(b, d))[0];
      if (place) {
        at[portee.id] = place;
        bouges.add(portee.id);
      }
    }
  };

  // V4-105 (D8, D9, D10) : les états de chacun, ceux posés pendant ce tour compris (un coup qui renverse compte pour le suivant),
  // et la source des états liés (Charmé, Effrayé, Empoigné), lue seulement si une ligne en porte un.
  const etatsPoses = new Map<string, string[]>();
  const clesDEtats = (row: CombatParticipantRow) =>
    [
      ...(Array.isArray(row.conditions) ? row.conditions.filter((c): c is string => typeof c === "string") : []),
      ...(etatsPoses.get(row.id) ?? []),
    ].filter((c) => !marquesRetirees.has(`participant:${row.id}|${c}`));
  const lignesLiees = lignes.filter((l) => clesDEtats(l).some((c) => c === "charmed" || c === "frightened" || c === "grappled"));
  const effetsLies =
    lignesLiees.length > 0
      ? await listFeatureEffectsForBearers(supabase, {
          campaignId: params.campaignId,
          entityIds: lignesLiees.flatMap((l) => (l.entity_id ? [l.entity_id] : [])),
          participantIds: lignesLiees.map((l) => l.id),
        })
      : [];
  // V4-171 : les PNJ que le personnage a renvoyés (Renvoi des morts-vivants) : Neutralisés, ils passent leur tour à s'éloigner de lui.
  const renvoyes = new Set(
    effetsLies.flatMap((r) => {
      const payload = r.payload as { effectId?: unknown; source?: unknown } | null;
      return r.combat_participant_id && r.source_key === CONDUIT_DU_CLERC && payload?.effectId === EFFET_RENVOYEE && payload.source === pj.entity_id ? [r.combat_participant_id] : [];
    }),
  );
  // V4-130 (D8, D9) : les briques des effets que porte le personnage (Témérité : les attaques contre lui ont l'avantage). Une lecture.
  const pjEntite = pj.entity_id;
  const effetsDuPj = pjEntite
    ? (await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: [pjEntite], participantIds: [] }))
        .filter((r) => r.entity_id === pjEntite)
        .flatMap((r) => {
          const e = effectFromRow(r, pjEntite);
          return e ? [e] : [];
        })
    : [];
  const briquesDuPj = effetsDuPj.map(briquesDeLEffet);
  // V4-195 (Clignotement) : la fin du tour du personnage, juste avant ceux des PNJ : le d6 ; sur 4 à 6, il est sur le
  // Plan Éthéré jusqu'au début de son prochain tour, et aucun PNJ ne le vise ce round. Rien n'est écrit : le passage
  // ne dure que ce tour des PNJ (une reprise après une réaction le perd : il n'y a pas de réaction quand nul ne le vise).
  if (!params.reprise && !avantLePjSeulement && pjEntite && (pv.get(pj.id) ?? 0) > 0) {
    const clignote = clignoteALaFinDuTour(effetsDuPj, pjEntite, serverRng);
    if (clignote) {
      pjEthere = clignote.ethere;
      faits.push(phraseDuClignotement(clignote, pj.label));
    }
  }
  /**
   * V4-195 (Image miroir) — un PNJ vient de toucher le personnage par un jet d'attaque : un d6 par double restant ; un
   * 3 ou plus, un double prend le coup à sa place (aucun dégât, aucun effet). Le compte restant s'écrit sur la ligne
   * de l'effet ; le dernier double parti, l'effet tombe. Un assaillant qui voit au travers n'est pas trompé.
   * Rend la phrase du journal, et `detourne`.
   */
  const doublesDuPj = async (assaillant: CombatParticipantRow): Promise<{ phrase: string; detourne: boolean } | null> => {
    const effet = pjEntite ? effetADoubles(effetsDuPj, pjEntite) : undefined;
    if (!effet || effet.doubles === undefined) return null;
    const fiche = assaillant.entity_id ? statblocks.get(assaillant.entity_id) : undefined;
    if (voitAuTraversDesDoubles({ conditions: etatsActuels(assaillant), senses: sensesFromStatBlock(fiche?.senses).senses })) return null;
    const coup = coupSurLesDoubles(effet.doubles, serverRng);
    if (coup.detourne) {
      effet.doubles = coup.restants;
      if (coup.restants === 0) await deleteFeatureEffect(supabase, effet.instanceId);
      else await updateFeatureEffect(supabase, effet.instanceId, { payload: effectToRow(effet, effet.ruleKey ?? "").payload as unknown as Json });
    }
    return { phrase: phraseDesDoubles(coup, pj.label), detourne: coup.detourne };
  };
  /**
   * V4-195 (Image miroir) — un sort d'attaque d'un PNJ qui touche le personnage : le même d6 par réplique qu'un coup
   * d'arme ; une réplique détruite prend le sort (ni dégâts ni état pour le personnage).
   */
  const detournerSurUnDouble = async (lanceur: CombatParticipantRow, mecanique: MecaniqueSort, lance: { faits: string[]; degats: Map<string, number>; ratees: string[] }): Promise<void> => {
    if (mecanique.genre !== "attack" || !lance.ratees.includes(pj.id)) return;
    const doubles = await doublesDuPj(lanceur);
    if (!doubles) return;
    faits.push(doubles.phrase);
    if (!doubles.detourne) return;
    lance.degats.delete(pj.id);
    lance.ratees.splice(lance.ratees.indexOf(pj.id), 1);
  };
  /** V4-175 : les effets qu'un allié a déjà tenté de lever ce passage (un seul essai chacun). */
  const finsTentees = new Set<string>();
  /** V4-175 : les lignes qu'un allié a déjà tenté de relever ce passage (un seul essai chacune). */
  const relevesTentes = new Set<string>();
  /** V4-175 : qui est mort, lu au besoin (la fiche d'un compagnon à terre, une lecture chacune). */
  const morts = new Map<string, boolean>();
  /** V4-175 : la partie (son ruleset), lue au premier sort qui lève un effet. */
  let partieDesFins: Awaited<ReturnType<typeof getCampaignById>> | undefined;
  /**
   * V4-175 : les effets des autres lignes que le personnage, lus en une requête par passage : le malus du retour
   * d'un PNJ revenu d'entre les morts (ses jets d'attaque et de sauvegarde), et ce qu'un allié peut dissiper.
   */
  const autresLignes = lignes.filter((x) => x.id !== pj.id);
  const effetsDesLignes = new Map<string, ActiveDurableEffect[]>();
  {
    const rows = await listFeatureEffectsForBearers(supabase, {
      campaignId: params.campaignId,
      entityIds: autresLignes.flatMap((x) => (x.entity_id ? [x.entity_id] : [])),
      participantIds: autresLignes.map((x) => x.id),
    });
    for (const x of autresLignes) {
      effetsDesLignes.set(
        x.id,
        rows.flatMap((r) => {
          if (r.combat_participant_id === x.id) return effectFromRow(r, `participant:${x.id}`) ?? [];
          if (x.entity_id !== null && r.combat_participant_id === null && r.entity_id === x.entity_id) return effectFromRow(r, x.entity_id) ?? [];
          return [];
        })
      );
    }
  }
  for (const [id, effets] of effetsDesLignes) {
    const perdus = sortsVoles(effets, "vole");
    if (perdus.length > 0) sortsPerdus.set(id, new Set(perdus));
  }
  /**
   * V4-175 : le malus du retour d'un PNJ au moment du jet (un repos long compté par jour de jeu entier). Un compagnon
   * bâti comme un personnage (sans fiche allégée) le lit déjà sur sa fiche : rien ici, pour ne pas le compter deux fois.
   */
  const malusDuRetourDe = (l: CombatParticipantRow): number =>
    l.id === pj.id || (l.entity_id !== null && !statblocks.has(l.entity_id)) ? 0 : -(effetsDesLignes.get(l.id) ?? []).reduce((n, e) => n + (e.malusDuRetour !== undefined ? malusDuRetourDUnPnj(e.malusDuRetour, e.revenuA, scene.time) : 0), 0);
  /** V4-114 : le personnage suit déjà un ordre imposé ; un PNJ ne lui en redonne pas un. */
  let pjSousConduite = effetsDuPj.some((e) => e.conduct);
  // V4-114 (C18) : les conduites imposées (Injonction, Suggestion, Confusion) portées par les PNJ, lues une fois par tour des PNJ.
  // V4-184 : la même lecture donne aussi les sommeils qu'une action secoue (Souffle de sommeil).
  const effetsDesPnj = (await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: [], participantIds: lignes.filter((l) => l.id !== pj.id).map((l) => l.id) }))
    .filter((r) => r.combat_participant_id !== null)
    .flatMap((r) => {
      const e = effectFromRow(r, `participant:${r.combat_participant_id}`);
      return e ? [{ ligneId: r.combat_participant_id as string, e }] : [];
    });
  // V4-184 : ce qui finit à la mort de sa source (Domination de l'esprit de l'aboleth) tombe dès qu'elle est tombée,
  // tuée par le personnage depuis le dernier passage ; sa ligne relue à 0 PV ou disparue du combat.
  const sourcesTombees = new Set(
    [...effetsDuPj, ...effetsDesPnj.map((x) => x.e)].flatMap((e) =>
      e.source.startsWith("participant:") && !lignes.some((l) => `participant:${l.id}` === e.source && (l.hp_current ?? 0) > 0) ? [e.source] : [],
    ),
  );
  const mortes = finissentALaMortDe([...effetsDuPj, ...effetsDesPnj.map((x) => x.e)], sourcesTombees);
  if (mortes.length > 0) {
    const partis = await expireFeatureEffects(supabase, { campaignId: params.campaignId, events: mortes.map((subject) => ({ kind: "game_event" as const, event: "dies" as const, subject })), callerId: params.callerId, callerIsGm: true, combatId: combat.id });
    const fini = (e: ActiveDurableEffect) => mortes.includes(e.source) && e.endsOn.some((f) => f.event === "dies" && f.subject === "source");
    for (const e of partis) faits.push(`${e.label} prend fin : sa source est tombée.`);
    for (let i = effetsDuPj.length - 1; i >= 0; i--) if (fini(effetsDuPj[i]!)) effetsDuPj.splice(i, 1);
    for (let i = effetsDesPnj.length - 1; i >= 0; i--) if (fini(effetsDesPnj[i]!.e)) effetsDesPnj.splice(i, 1);
    pjSousConduite = effetsDuPj.some((e) => e.conduct);
  }
  // V4-184 : le Sanctuaire d'un PNJ tombe au bout d'une minute (10 rounds depuis sa pose).
  for (const l of lignes)
    for (const m of sanctuairesEchus(clesDEtats(l), combat.round)) {
      retirerMarque(l, m);
      faits.push(`Le Sanctuaire ${deNom(l.label)} prend fin (une minute écoulée).`);
    }
  // V4-195 (Lien de protection) : porteur et source trop loin l'un de l'autre sur le plan (après le pas du personnage) :
  // l'effet tombe. Sans positions, il tient. Effets déjà lus.
  const ligneDeLaCle = (cle: string) => lignes.find((l) => `participant:${l.id}` === cle || (l.entity_id !== null && l.entity_id === cle));
  const separes = effetsRompusParLaDistance([...effetsDuPj, ...effetsDesPnj.map((x) => x.e)], (cle) => {
    const l = ligneDeLaCle(cle);
    return l ? (at[l.id] ?? posOf(l)) : null;
  }, (e) => {
    const porteur = ligneDeLaCle(e.bearer);
    const o = porteur && e.ruleKey ? lignes.find((l) => estObjetDeSort(l) && l.summoned_by === porteur.id && l.rule_key === e.ruleKey) : undefined;
    return o ? (at[o.id] ?? posOf(o)) : null;
  });
  if (separes.length > 0) {
    await expireFeatureEffects(supabase, { campaignId: params.campaignId, events: [{ kind: "ended", effectInstanceIds: separes.map((e) => e.instanceId) }], callerId: params.callerId, callerIsGm: true, combatId: combat.id });
    for (const e of separes) faits.push(phraseDeLaSeparation(e, ligneDeLaCle(e.bearer)?.label ?? e.label));
    const parti = (e: ActiveDurableEffect) => separes.some((x) => x.instanceId === e.instanceId);
    for (let i = effetsDuPj.length - 1; i >= 0; i--) if (parti(effetsDuPj[i]!)) effetsDuPj.splice(i, 1);
    for (let i = effetsDesPnj.length - 1; i >= 0; i--) if (parti(effetsDesPnj[i]!.e)) effetsDesPnj.splice(i, 1);
  }
  // V4-197 (Linceul d'ombre) : le personnage finit son tour dans la Lumière vive (à sa place, les zones comprises) : l'effet tombe.
  if (!params.reprise && !avantLePjSeulement && pjEntite && effetsDuPj.some((e) => e.endsOn.some((f) => f.event === "turn_end_in_bright_light"))) {
    const ici = at[pj.id] ?? posOf(pj);
    const lumiere = await lumiereEnPlace(supabase, { combat, rows: lignes, who: { ...pj, pos_x: ici?.x ?? null, pos_y: ici?.y ?? null }, campaignId: params.campaignId, locale: params.locale ?? "fr", regne: true });
    const eteints = finissentEnPleineLumiere(effetsDuPj, pjEntite, lumiere);
    if (eteints.length > 0) {
      await expireFeatureEffects(supabase, { campaignId: params.campaignId, events: [{ kind: "ended", effectInstanceIds: eteints.map((e) => e.instanceId) }], callerId: params.callerId, callerIsGm: true, combatId: combat.id });
      for (const e of eteints) faits.push(`${e.label} : ${pj.label} finit son tour en Lumière vive, l'effet prend fin.`);
      for (let i = effetsDuPj.length - 1; i >= 0; i--) if (eteints.some((x) => x.instanceId === effetsDuPj[i]!.instanceId)) effetsDuPj.splice(i, 1);
    }
  }
  const conduites = new Map(effetsDesPnj.flatMap((x) => (x.e.conduct ? [[x.ligneId, x.e] as const] : [])));
  /** V4-184 : qui est Charmé par quel PNJ (« ligne:pnj ») : la proie de Dévorer les souvenirs de l'aboleth. */
  const charmesPar = new Set([
    ...effetsDuPj.flatMap((e) => (e.conditions.includes("charmed") && e.source.startsWith("participant:") ? [`${pj.id}:${e.source.slice("participant:".length)}`] : [])),
    ...effetsDesPnj.flatMap((x) => (x.e.conditions.includes("charmed") && x.e.source.startsWith("participant:") ? [`${x.ligneId}:${x.e.source.slice("participant:".length)}`] : [])),
  ]);
  /** V4-184 : qui dort d'un sommeil qu'une créature à son contact secoue par une action (sa ligne → les effets qui le tiennent). */
  const sommeils = new Map<string, string[]>();
  /** V4-195 : les états que ces effets tiennent (Motif hypnotique : Charmé, Neutralisé ; pas d'Inconscient). */
  const etatsSecoues = new Map<string, string[]>();
  for (const x of effetsDesPnj.filter((y) => reveilleParUneAction(y.e))) {
    sommeils.set(x.ligneId, [...(sommeils.get(x.ligneId) ?? []), x.e.instanceId]);
    etatsSecoues.set(x.ligneId, [...(etatsSecoues.get(x.ligneId) ?? []), ...x.e.conditions]);
  }
  const sommeilsDuPj = effetsDuPj.filter(reveilleParUneAction);
  if (sommeilsDuPj.length > 0) {
    sommeils.set(pj.id, sommeilsDuPj.map((e) => e.instanceId));
    etatsSecoues.set(pj.id, sommeilsDuPj.flatMap((e) => e.conditions));
  }
  /** V4-114 : les ordres d'un seul tour déjà suivis (Injonction), retirés en fin de tour. */
  const conduitesSuivies: string[] = [];
  /** V4-114 : la source d'une conduite imposée (sa ligne), qu'elle soit portée par son entité ou sa ligne. */
  const sourceDeLaConduite = (e: ActiveDurableEffect) => lignes.find((l) => l.entity_id === e.source || `participant:${l.id}` === e.source) ?? null;
  /**
   * V4-114 (Domination) — le camp où se bat une ligne : sous l'ordre « Sers », celui de sa source ; sinon le sien.
   * Ses anciens alliés la voient comme une ennemie, et elle eux.
   */
  const campDe = (l: CombatParticipantRow): boolean => {
    // V4-180 : le personnage dominé (Domination lancée par un PNJ) se bat lui aussi pour le camp de sa source.
    const e = l.id === pj.id ? effetsDuPj.find((x) => x.conduct?.order === "serve") : conduites.get(l.id);
    if (e?.conduct?.order !== "serve") return l.is_ally;
    const maitre = sourceDeLaConduite(e);
    return maitre && maitre.id !== l.id ? maitre.is_ally : l.is_ally;
  };
  /** V4-182 : les zones du combat, lues une fois, au premier pas d'un PNJ sur le plan. */
  let zonesDuTerrain: ZonesDuTerrain | null | undefined;
  /**
   * V4-182 — le terrain du pas d'un PNJ sur le plan (`terrainPourLePas`) : le sol du lieu, les zones de terrain
   * difficile qui le touchent, et l'espace des autres, alliés ou non selon son camp (sous Domination, celui de sa source).
   */
  /**
   * V4-182 — la taille d'un occupant pour le terrain, sans lire la base : la fiche du personnage n'est relue que si
   * un autre geste l'a déjà chargée (sinon taille moyenne, celle de presque tout personnage joueur).
   */
  const tailleSansLecture = (l: CombatParticipantRow): Taille =>
    l.id === pj.id
      ? (ficheDuPj?.sheet.size?.value ?? TAILLE_PJ_PAR_DEFAUT)
      : (tailleDeLaLigne(etatsActuels(l), l.entity_id ? statblocks.get(l.entity_id)?.size : null) ?? TAILLE_PJ_PAR_DEFAUT);
  const terrainDuPnj = async (pnj: CombatParticipantRow): Promise<TerrainDuPlan> => {
    if (zonesDuTerrain === undefined) zonesDuTerrain = await lireZonesDuTerrain(supabase, { campaignId: params.campaignId, combatId: combat.id, rows: lignes });
    const autres: AutreSurLePlan[] = [];
    for (const l of lignes) {
      if (l.id === pnj.id || !at[l.id]) continue;
      autres.push({
        point: at[l.id]!,
        taille: tailleSansLecture(l),
        allie: campDe(l) === campDe(pnj),
        neutralise: (pv.get(l.id) ?? 0) <= 0 || profilDe(l).etats.includes("incapacitated"),
      });
    }
    const soi = tailleSansLecture(pnj);
    const facteurDesZones = facteurDesZonesPour(zonesDuTerrain, pnj);
    // V4-258 : une créature intangible traverse créatures et objets, comme un terrain difficile (elle ne s'y arrête pas).
    const siens = effetsDesLignes.get(pnj.id) ?? [];
    const terrain = terrainPourLePas({ allure: { mode: "marche", aTerre: false, traine: false, vitesses: {} }, soi, autres: traverseLesCreatures(siens) ? autres.map((o) => ({ ...o, neutralise: true })) : autres, lieuDifficile, ...(facteurDesZones ? { facteurDesZones } : {}) });
    return traverseLesObjets(siens) ? { ...terrain, traverseLesMeubles: true } : terrain;
  };
  /** V4-193 : le type d'une source d'état (clé du SRD), lu sur sa fiche allégée ; le personnage et une source inconnue : `null`. */
  const typeDeLaSourceDEtat = (sourceId: string): string | null => {
    const id = sourceId.startsWith("participant:") ? sourceId.slice("participant:".length) : sourceId;
    const l = lignes.find((x) => x.id === id || (x.entity_id !== null && x.entity_id === id));
    const brut = l && l.id !== pj.id && l.entity_id ? statblocks.get(l.entity_id)?.creature_type : undefined;
    return brut ? typeDeCreatureSrd(brut) : null;
  };
  const pcIdsDuProfil = new Set(pj.entity_id ? [pj.entity_id] : []);
  // V4-195 (Épine mentale) : les états du personnage tels que les voit `vuPar` ; révélé à ce PNJ, il n'est pour lui ni Invisible ni Caché.
  const etatsDuPjVusPar = (vuPar: CombatParticipantRow | undefined) =>
    vuPar && pjEntite ? etatsVusPar(clesDEtats(pj), effetsDuPj, pjEntite, [vuPar.id, `participant:${vuPar.id}`, ...(vuPar.entity_id ? [vuPar.entity_id] : [])]) : clesDEtats(pj);
  const profilDe = (row: CombatParticipantRow, vuPar?: CombatParticipantRow) => {
    const effets = [
      ...(row.id === pj.id ? briquesDuPj : []),
      // V4-114 : les restrictions d'une conduite imposée (Confusion : ni action Bonus ni Réaction).
      ...(conduites.has(row.id) ? [briquesDeLEffet(conduites.get(row.id)!)] : []),
      // V4-193 (Protection contre le mal et le bien sur un PNJ) : l'immunité selon la source des effets qu'il porte, déjà lus avec ses états liés.
      ...(row.id === pj.id
        ? []
        : effetsLies
            .filter((e) => e.combat_participant_id === row.id)
            .flatMap((e) => {
              const lu = effectFromRow(e, `participant:${row.id}`);
              return lu?.immuniteContre ? [{ sourceId: lu.source, immuniteContre: lu.immuniteContre }] : [];
            })),
      // V4-193 (Cercle magique) : les jets subis et l'immunité selon la source que donne la zone où il se tient.
      ...briquesDesZones(zonesDuCombat, { id: porteurDeLaLigne(row, pcIdsDuProfil), team: campDeLaLigne(row, pcIdsDuProfil), pos: at[row.id] ?? posOf(row) }, zonesLues.campDe),
    ];
    // V4-195 (Apaisement des émotions) : l'immunité qu'un effet donne à un PNJ réprime aussi l'état déjà posé (Charmé, Effrayé).
    const immunitesDuPnj =
      row.id === pj.id
        ? []
        : immunitesDEtat(effetsLies.filter((e) => e.combat_participant_id === row.id).flatMap((e) => effectFromRow(e, `participant:${row.id}`)?.modifiers ?? []));
    return profilDEtats({
      conditions: conditionsWithSource(row.id === pj.id ? etatsDuPjVusPar(vuPar) : clesDEtats(row), effetsLies.filter((e) => e.combat_participant_id === row.id || (row.entity_id !== null && e.entity_id === row.entity_id))),
      ...(effets.length > 0 ? { effets } : {}),
      ...(immunitesDuPnj.length > 0 ? { immunites: immunitesDuPnj } : {}),
      typeDeLaSource: typeDeLaSourceDEtat,
      definitions,
    });
  };
  const idsDe = (row: CombatParticipantRow) => [row.id, `participant:${row.id}`, ...(row.entity_id ? [row.entity_id] : [])];

  // V4-68 : les empoignades tenues (avec leur source), lues dans les effets déjà chargés. Une prise dont l'agrippeur
  // est tombé, neutralisé, ou n'est plus à son contact (repoussé par le personnage) cesse, avant que quiconque agisse.
  let prises = effetsLies.flatMap((e) => {
    const x = priseDeLEffet(e);
    return x ? [x] : [];
  });
  /** Les effets d'empoignade à retirer en fin de tour, et les empoignades posées pendant ce tour (leur source, à écrire). */
  const prisesFinies: string[] = [];
  const prisesPosees: { cibleId: string; sourceId: string }[] = [];
  const contactEntre = (a: CombatParticipantRow, b: CombatParticipantRow): boolean | null => {
    if (at[a.id] && at[b.id]) return distance(at[a.id]!, at[b.id]!) <= CONTACT_METRES + 0.01;
    if (a.id === pj.id && b.entity_id) return zones.get(b.entity_id) === "engaged";
    if (b.id === pj.id && a.entity_id) return zones.get(a.entity_id) === "engaged";
    return null;
  };
  /** V4-175 : les alliés d'un PNJ (son camp, lui exclu), le personnage d'abord. */
  const alliesDe = (pnj: CombatParticipantRow, camp: boolean) =>
    lignes.filter((l) => l.id !== pnj.id && campDe(l) === camp).sort((a, b) => Number(b.id === pj.id) - Number(a.id === pj.id));
  /**
   * V4-175 — une ligne morte : le personnage à trois échecs ; un compagnon à fiche à 0 PV et trois échecs (un PNJ
   * à fiche de stats seule est à terre, pas mort) ; une créature sans fiche, à 0 PV.
   */
  const estMort = async (l: CombatParticipantRow): Promise<boolean> => {
    if (l.id === pj.id) return pjMort;
    if ((pv.get(l.id) ?? 0) > 0) return false;
    if (!l.entity_id) return true;
    if (!morts.has(l.id)) {
      const e = await getEntityRuntimeState(supabase, l.entity_id, params.campaignId);
      morts.set(l.id, e !== null && e.death_saves.fail >= 3);
    }
    return morts.get(l.id)!;
  };
  /** V4-175 — les effets qu'une ligne porte (sur sa fiche ou sa ligne) ; ceux du personnage sont déjà lus. */
  const effetsDeLAllie = async (l: CombatParticipantRow): Promise<ActiveDurableEffect[]> => (l.id === pj.id ? effetsDuPj : (effetsDesLignes.get(l.id) ?? []));
  /** V4-142 : la prise cesse ; l'entrave qu'elle tenait (« Restrained until the grapple ends ») tombe avec elle. */
  const leverLaPrise = (cible: CombatParticipantRow) => {
    retirerMarque(cible, "grappled");
    if (clesDEtats(cible).includes(MARQUE_ENTRAVE_PAR_PRISE)) {
      retirerMarque(cible, "restrained");
      retirerMarque(cible, MARQUE_ENTRAVE_PAR_PRISE);
    }
  };
  const finirPrise = (x: { cibleId: string; effetId: string }) => {
    const cible = lignes.find((l) => l.id === x.cibleId);
    if (cible) leverLaPrise(cible);
    prisesFinies.push(x.effetId);
    prises = prises.filter((y) => y.effetId !== x.effetId);
  };
  for (const x of [...prises]) {
    const source = lignes.find((l) => l.id === x.sourceId);
    const cible = lignes.find((l) => l.id === x.cibleId);
    if (!cible) continue;
    if (!source || empoignadeRompue({ sourcePv: pv.get(source.id) ?? 0, sourceEtats: clesDEtats(source), auContact: contactEntre(source, cible), definitions })) {
      finirPrise(x);
      faits.push(`${cible.label} n'est plus empoigné${source ? ` par ${source.label}` : ""}.`);
    }
  }
  /** V4-58 : la taille du personnage, lue sur sa fiche (son espèce) ; Moyenne si la fiche manque. */
  const tailleDuPj = async (): Promise<Taille> => {
    if (!pj.entity_id) return TAILLE_PJ_PAR_DEFAUT;
    ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
    return ficheDuPj?.sheet.size.value ?? TAILLE_PJ_PAR_DEFAUT;
  };
  /** Le DD de lutte d'un participant : la fiche du personnage, ou la fiche allégée d'un PNJ. */
  const ddDeLutteDe = async (ligne: CombatParticipantRow): Promise<number> => {
    if (ligne.id === pj.id && pj.entity_id) {
      ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
      return ficheDuPj ? ddDeLutte({ forMod: modDeLutte(ficheDuPj.sheet), maitrise: ficheDuPj.sheet.proficiencyBonus }) : 10;
    }
    const fiche = ligne.entity_id ? statblocks.get(ligne.entity_id) : undefined;
    // V4-142 : le DD d'évasion que sa fiche écrit (« escape DC 19 »), sinon celui de la lutte.
    return fiche ? (ddDEvasion(fiche.actions) ?? ddDeLaFiche(fiche)) : 10;
  };
  /** V4-68 : un PNJ empoigné tente de se dégager (son action) : Athlétisme ou Acrobaties, le meilleur, contre le DD de l'agrippeur. */
  const seDegager = async (pnj: CombatParticipantRow, fiche: StatblockBlockData, avecFenetre = true): Promise<boolean | "pause"> => {
    const x = prises.find((y) => y.cibleId === pnj.id);
    const agrippeur = x ? lignes.find((l) => l.id === x.sourceId) : undefined;
    const dd = agrippeur ? await ddDeLutteDe(agrippeur) : 10;
    const profil = profilDe(pnj);
    // V4-149 : la Sensibilité au soleil pèse sur ses tests en plein soleil (le Nimbe sacré compris).
    const auSoleil = await soleilSurSesTests(pnj);
    // V4-198 : l'agrippeur dont la fiche le dit (la Mimique) impose le désavantage, au PNJ comme au personnage.
    const ficheAgrippeur = agrippeur && agrippeur.id !== pj.id && agrippeur.entity_id ? statblocks.get(agrippeur.entity_id) : undefined;
    const parLAgrippeur = ficheAgrippeur && evasionAuDesavantage([...ficheAgrippeur.traits, ...ficheAgrippeur.actions]) ? "disadvantage" : "normal";
    const choix = meilleurJet(
      // V4-184 : affaibli par un souffle, son Athlétisme (Force) avec le désavantage.
      (["athletics", "acrobatics"] as const).map((k) => ({ cle: k, bonus: modificateurJetPnj(fiche, { kind: "skill", key: k, label: k }), issue: issueEnForceAffaiblie(combinerTous(testSelonEtats(profil, { ability: k === "athletics" ? "str" : "dex" }).avantage, auSoleil, parLAgrippeur), k === "athletics" ? "str" : "dex", etatsActuels(pnj)) }))
    );
    const jet = resoudreJetPnj(choix.bonus, dd, serverRng, choix.issue, etatsActuels(pnj));
    const lu = `${choix.cle === "athletics" ? "Athlétisme" : "Acrobaties"} : ${jet.automatique ? "raté d'office" : `${jet.total} contre DD ${dd}`}`;
    // V4-150 : il se dégage de la prise du personnage ; celui-ci peut réagir à ce test réussi (Mots cinglants).
    if (avecFenetre && jet.reussi && !jet.automatique && agrippeur?.id === pj.id && pj.entity_id) {
      ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
      const fenetre = ficheDuPj
        ? await fenetreSurTestDePnj(supabase, { campaignId: params.campaignId, callerId: params.callerId, locale: params.locale ?? "fr", pc: ficheDuPj, pnjParticipantId: pnj.id, label: `${pnj.label} tente de se dégager : ${jet.total}`, natural: jet.naturel, total: jet.total, dc: dd })
        : null;
      if (fenetre?.kind === "window") {
        pause = {
          combatId: combat.id,
          pnjParticipantId: pnj.id,
          ...(avantLePjSeulement ? { avantLePj: true } : {}),
          naturel: jet.naturel,
          total: jet.total,
          degats: 0,
          critique: false,
          ca: 0,
          phrase: `${pnj.label} tente de se dégager (prise de ${agrippeur.label}) : ${lu}`,
          types: "",
          degagement: true,
        };
        faits.push(`${pnj.label} tente de se dégager (${lu})… ${pj.label} peut réagir.`);
        return "pause";
      }
      if (fenetre?.kind === "continue" && !fenetre.reussi) {
        faits.push(`${pnj.label} tente de se dégager (prise de ${agrippeur.label}) : ${lu} — raté${fenetre.names ? ` (${fenetre.names})` : ""}.`);
        return false;
      }
    }
    if (!jet.reussi) {
      faits.push(`${pnj.label} tente de se dégager${agrippeur ? ` (prise de ${agrippeur.label})` : ""} : ${lu} — raté.`);
      return false;
    }
    faits.push(`${pnj.label} se dégage (${lu})${agrippeur ? ` : ${agrippeur.label} ne le tient plus` : ""}.`);
    if (x) finirPrise(x);
    else leverLaPrise(pnj);
    return true;
  };

  // V4-123 : les créatures convoquées encore au combat, avec l'ordre reçu.
  let convoques = (scene.convoques ?? []).filter((x) => x.combatId === combat.id && lignes.some((l) => l.id === x.participantId));
  const convoquesAvant = scene.convoques;
  // ADR 0122 : le but et le moral fixés à l'ouverture. Un combat ouvert par le MJ n'en a pas : les PNJ veulent vaincre et ne lâchent pas.
  const minds = scene.combatMinds?.combatId === combat.id ? scene.combatMinds : null;
  const esprits = new Map<string, EspritDeCombat>(Object.entries(minds?.esprits ?? {}));
  const etat = (p: { entity_id: string | null }): EtatDeCombat => (p.entity_id ? (esprits.get(p.entity_id)?.etat ?? "combat") : "combat");
  // V4-93 : un ennemi assommé (Inconscient à 1 PV) ne se bat plus ; le combat peut finir sans qu'il tombe à 0.
  const assomme = (id: string) => {
    const l = lignes.find((x) => x.id === id);
    return l ? clesDEtats(l).includes("unconscious") : false;
  };
  const auCombat = (p: { id: string; entity_id: string | null }) => (pv.get(p.id) ?? 0) > 0 && etat(p) === "combat" && !assomme(p.id);
  const campAgresseur = lignes.find((p) => p.entity_id === minds?.agresseurId)?.is_ally ?? pj.is_ally;
  let espritsChanges = false;
  // V3.2-220 : les familiers au combat (entité -> son maître) ; ils aident, n'attaquent jamais, et disparaissent à 0 PV.
  const maitreDuFamilier = new Map(Object.entries(scene.familiers ?? {}).flatMap(([maitre, f]) => (f.absent ? [] : [[f.entityId, maitre] as const])));
  let aideRecue = scene.aideRecue ?? [];
  let aideChangee = false;
  let aSauter = enAttente !== null;
  const bonusCaPj = params.reprise?.bonusCaPj ?? 0;
  let pause: NonNullable<typeof scene.npcEnPause> | null = null;
  /**
   * V4-173 — pendant une action légendaire (entre deux tours) : qui finissait, et qui joue ensuite (`null` : fin du
   * round). Une pause sur les dégâts du personnage reprend alors au tour qui suit (`pauseLegendaireSi`).
   */
  let contexteLegendaire: { prochain: string | null; finissant: string } | null = null;
  /** V4-173 : la reprise doit pouvoir retrouver un PNJ ; sans tour de PNJ autour (le personnage seul), pas de pause. */
  const pausePossible = () => contexteLegendaire === null || contexteLegendaire.prochain !== null || contexteLegendaire.finissant !== pj.id;
  const pauseLegendaireSi = (base: NonNullable<typeof pause>): NonNullable<typeof pause> =>
    contexteLegendaire
      ? { ...base, pnjParticipantId: contexteLegendaire.prochain ?? contexteLegendaire.finissant, legendaire: { fin: contexteLegendaire.prochain === null, finissantAvant: contexteLegendaire.finissant } }
      : base;

  // V4-65 : le personnage peut-il frapper au passage celui qui fuit son allonge ? Conscient, libre d'agir, sa réaction libre ce round.
  const usagePj = zTurnUsage.safeParse(pj.turn_usage);
  let pjPeutFrapper =
    (pv.get(pj.id) ?? 0) > 0 &&
    empecheDAgir(Array.isArray(pj.conditions) ? pj.conditions.filter((c): c is string => typeof c === "string") : [], [], definitions) === null &&
    reactionLibreCeRound(usagePj.success ? usagePj.data : EMPTY_TURN_USAGE, combat.round);
  // V4-189 : l'allonge du personnage pour l'attaque d'opportunité qu'il porte (une arme Allonge en main : 3 m). Sa
  // fiche n'est lue que sur le plan, quand un ennemi se tient à une telle portée de lui.
  let allongeDuPj = CONTACT_METRES;
  const posDuPj = at[pj.id];
  if (pjPeutFrapper && plan && pj.entity_id && posDuPj && lignes.some((l) => l.is_ally !== pj.is_ally && at[l.id] && distance(at[l.id]!, posDuPj) <= ALLONGE_LA_PLUS_LONGUE_M + 0.01)) {
    ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
    if (ficheDuPj) allongeDuPj = allongeDesArmesTenues(armesEnMain(ficheDuPj), ficheDuPj.sheet.allongeAMainsNues ?? 0);
  }
  const reponseOpportunite = enAttente?.opportunite ? (params.reprise?.opportunite ?? { frappe: false, faits: [] }) : null;
  if (reponseOpportunite) faits.push(...reponseOpportunite.faits);
  // V4-65 : une attaque d'opportunité restée sans réponse (le personnage a joué une autre phrase) : il l'a laissé partir.
  const oubliee =
    !enAttente && (scene.npcEnPause?.opportunite || scene.npcEnPause?.pret?.declencheur === "sortie") && scene.npcEnPause.combatId === combat.id
      ? lignes.find((l) => l.id === scene.npcEnPause!.pnjParticipantId)
      : undefined;
  // V4-197 (Vengeur implacable) : le coup au passage était déjà joué, la place restait à choisir : il reste sur place.
  const coupDejaJoue = oubliee && scene.npcEnPause?.demiDeplacement ? scene.npcEnPause.demiDeplacement.faits : null;
  if (coupDejaJoue) faits.push(...coupDejaJoue);
  // V4-67 : une action prête offerte et restée sans réponse (une autre phrase) : « Pas encore ».
  const pretOublie = !enAttente && scene.npcEnPause?.pret && scene.npcEnPause.combatId === combat.id ? scene.npcEnPause.pnjParticipantId : null;
  // Celui qui ne faisait que se déplacer (`vers`) rejouera son tour normalement : rien à achever.
  if (oubliee && !scene.npcEnPause?.vers && (pv.get(oubliee.id) ?? 0) > 0) {
    faits.push(dire({ sorte: "fuite", acteur: refDeLigne(oubliee, pj.entity_id), texte: `${oubliee.label} s'enfuit.` }));
    present = present.filter((p) => p.entityId !== oubliee.entity_id);
  }
  // V4-67 : les actions préparées (Se tenir prêt). Celle du personnage attend son déclencheur pendant ce tour.
  let preparees = scene.actionsPreparees ?? [];
  let prepareesChangees = false;
  let prepPj = preparationDe(preparees, combat.id, pj.id);
  const retirerPrep = (participantId: string) => {
    preparees = retirerPreparation(preparees, participantId);
    prepareesChangees = true;
    if (participantId === pj.id) prepPj = null;
  };
  // V4-67 : la carte de l'action prête est restée sans réponse et le personnage a rejoué : son tour a commencé, elle est perdue.
  if (pretOublie && prepPj && pj.entity_id) {
    faits.push(await perdrePreparationDuPj(supabase, { entityId: pj.entity_id, campaignId: params.campaignId, callerId: params.callerId, label: pj.label, prep: prepPj }));
    retirerPrep(pj.id);
  }
  /** Le personnage est-il au contact de ce PNJ ? Sur le plan, la distance ; sinon sa zone. */
  const auContactDuPjPour = (pnj: CombatParticipantRow): boolean =>
    surLePlanPnj(pnj) ? distance(at[pnj.id]!, at[pj.id]!) <= CONTACT_METRES + 0.01 : pnj.entity_id !== null && present.find((p) => p.entityId === pnj.entity_id)?.zone === "engaged";
  /** V4-67 : le personnage a-t-il une arme à distance ? Lu une fois, au premier déclenchement qui en a besoin. */
  let pjTireADistance: boolean | null = null;
  /**
   * V4-67 (esquisse B, choix de l'auteur) — les ennemis que l'action prête atteint à cet instant : au contact,
   * ou tous ceux qui tiennent debout avec une arme à distance ou un sort ; aucun pour un recul. Celui qui a
   * déclenché vient en premier.
   */
  const ciblesDuPret = async (prep: NonNullable<typeof prepPj>, declencheur: CombatParticipantRow): Promise<CombatParticipantRow[]> => {
    if (prep.action === "recul" || !pj.entity_id) return [];
    const ennemis = lignes.filter((l) => l.is_ally !== pj.is_ally && auCombat(l)).sort((a, b) => (a.id === declencheur.id ? -1 : b.id === declencheur.id ? 1 : 0));
    if (prep.action === "sort") return ennemis;
    const auContact = ennemis.filter(auContactDuPjPour);
    if (auContact.length === ennemis.length) return auContact;
    pjTireADistance ??= await aUneArmeADistance(supabase, { campaignId: params.campaignId, locale: params.locale ?? "fr", entityId: pj.entity_id });
    return pjTireADistance ? ennemis : auContact;
  };
  /**
   * V4-67 — un événement du tour de ce PNJ (il approche, attaque, lance un sort, s'enfuit) : si c'est le
   * déclencheur de l'action préparée du personnage (`preparationDeclenchee`) et qu'elle atteint quelqu'un,
   * le tour se met en pause et le fil propose les cibles (esquisse B, choix de l'auteur : la personne qui joue
   * choisit, rien ne part d'office). `reprendre` : ce qu'il reste à ce PNJ à faire après la réponse (ses attaques).
   * Rend `true` quand le tour attend : l'appelant arrête la boucle.
   */
  const surveiller = async (kind: Declencheur, pnj: CombatParticipantRow, reprendre?: { cibleId: string; suite: string[] }): Promise<boolean> => {
    if (!prepPj || !pj.entity_id) return false;
    const evt = { kind, auteurId: pnj.id, ennemi: pnj.is_ally !== pj.is_ally };
    const libre = { reactionLibre: pjPeutFrapper, peutAgir: pjPeutFrapper, aPortee: true };
    if (!preparationDeclenchee(prepPj, evt, libre)) return false;
    // Un coup subi avant le déclenchement : sa concentration se joue d'abord ; un sort préparé qui s'y dissipe ne s'offre pas.
    if (prepPj.action === "sort") {
      if (coupsSurPj.length > 0) {
        faits.push(...(await jetsDeConcentration(supabase, { campaignId: params.campaignId, callerId: params.callerId, pjEntityId: pj.entity_id, pjLabel: pj.label, coups: coupsSurPj.splice(0), aTerre: (pv.get(pj.id) ?? 0) <= 0, locale: params.locale ?? "fr" })));
      }
      if (!(await sortEncoreTenu(supabase, { entityId: pj.entity_id, campaignId: params.campaignId, prep: prepPj }))) {
        faits.push(`${prepPj.sortLabel ?? "Le sort préparé"} s'est dissipé avec la concentration de ${pj.label} : rien ne part.`);
        retirerPrep(pj.id);
        return false;
      }
    }
    const cibles = await ciblesDuPret(prepPj, pnj);
    // Personne à portée de l'action : elle attend un autre déclencheur, sans bruit.
    if (prepPj.action !== "recul" && cibles.length === 0) return false;
    faits.push(`${pnj.label} ${PRET_DECLENCHE_FR[kind]} : ${pj.label} peut lâcher son action prête.`);
    pause = {
      combatId: combat.id,
      pnjParticipantId: pnj.id,
      ...(avantLePjSeulement ? { avantLePj: true } : {}),
      naturel: 0,
      total: 0,
      degats: 0,
      critique: false,
      ca: 0,
      phrase: "",
      types: "",
      pret: { declencheur: kind, cibles: cibles.map((c) => c.id) },
      ...(reprendre && reprendre.suite.length > 0 ? { cibleId: reprendre.cibleId, suite: reprendre.suite } : {}),
    };
    return true;
  };
  /**
   * V4-67 — la réponse du personnage : l'action prête part contre la cible choisie (ou le recul), avec sa
   * réaction. Rend `false` quand rien n'est parti (plus d'arme pour l'atteindre) : l'action attend encore.
   */
  const jouerPret = async (declencheur: CombatParticipantRow, cible: CombatParticipantRow | null): Promise<boolean> => {
    if (!prepPj || !pj.entity_id) return false;
    const prep = prepPj;
    if (prep.action === "recul") {
      retirerPrep(pj.id);
      pjPeutFrapper = false;
      faits.push(...(await reculPrepare(declencheur)));
      return true;
    }
    if (!cible) return false;
    const r = await declencherPreparationDuPj(supabase, {
      campaignId: params.campaignId,
      callerId: params.callerId,
      locale: params.locale ?? "fr",
      combat,
      pj: { ...pj, entity_id: pj.entity_id },
      cible,
      prep,
      aDistance: !auContactDuPjPour(cible),
    });
    faits.push(...r.faits);
    if (!r.joue) return false;
    retirerPrep(pj.id);
    pjPeutFrapper = false;
    for (const e of r.effets) {
      effets.push(e);
      if (e.action === "deal_damage" && e.who.startsWith("participant:")) {
        const id = e.who.slice("participant:".length);
        pv.set(id, Math.max(0, (pv.get(id) ?? 0) - e.amount));
      }
    }
    return true;
  };
  /**
   * V4-67 — le recul préparé : sur le plan, la place libre qui l'éloigne le plus de ses ennemis, au plus de sa
   * Vitesse (`placeDeRecul`) ; sans plan, ceux du combat à son contact passent à « proche ». Quitter une allonge
   * sans s'être désengagé provoque les attaques d'opportunité de ceux qui le peuvent (`opportunitesContreLePj`).
   */
  const reculPrepare = async (declencheur: CombatParticipantRow): Promise<string[]> => {
    const opportunite = { campaignId: params.campaignId, callerId: params.callerId, locale: params.locale ?? "fr", combatId: combat.id, pcEntityId: params.pcEntityId };
    if (plan && at[pj.id]) {
      ficheDuPj ??= pj.entity_id ? await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr") : undefined;
      const vitesse = feetToPlanMetres(ficheDuPj?.sheet.speed.value ?? 30);
      const ennemis = lignes.filter((l) => l.is_ally !== pj.is_ally && (pv.get(l.id) ?? 0) > 0 && at[l.id]).map((l) => at[l.id]!);
      const avant = at[pj.id]!;
      const dest = placeDeRecul({ places: freePlaces(plan, at, pj.id), depuis: avant, ennemis, portee: vitesse });
      if (!dest) return [`${declencheur.label} déclenche le recul que ${pj.label} tenait prêt, mais il ne trouve pas où reculer.`];
      at[pj.id] = dest;
      bouges.add(pj.id);
      present = present.map((p) => {
        const ligne = lignes.find((l) => l.entity_id === p.entityId);
        return ligne && at[ligne.id] ? { ...p, zone: zoneFromDistance(distance(at[ligne.id]!, dest)) } : p;
      });
      const oa = await opportunitesContreLePj(supabase, { ...opportunite, depart: { kind: "plan", avant, apres: dest, at: { ...at } } });
      return [`${declencheur.label} déclenche l'action préparée : ${pj.label} recule (${metresFr(Math.round(distance(avant, dest) * 100) / 100)}).`, ...oa];
    }
    const duCombat = new Set(lignes.flatMap((l) => (l.entity_id && l.id !== pj.id ? [l.entity_id] : [])));
    const avant = new Map(present.map((p) => [p.entityId, p.zone] as const));
    present = present.map((p) => (duCombat.has(p.entityId) && p.zone === "engaged" && p.disposition !== "familier" ? { ...p, zone: "near" } : p));
    const oa = await opportunitesContreLePj(supabase, { ...opportunite, depart: { kind: "zones", avant, apres: new Map(present.map((p) => [p.entityId, p.zone] as const)) } });
    return [`${declencheur.label} déclenche l'action préparée : ${pj.label} recule et rompt le contact.`, ...oa];
  };
  /**
   * V4-65 : sur le plan, ce pas l'emmène hors de l'allonge du personnage, qui peut le frapper au passage
   * (un ennemi seulement, le personnage libre de réagir). Tout le pas compte, le long du chemin marché qui contourne le mobilier (`walkPath`).
   */
  const quitteLAllongeDuPj = (pnj: CombatParticipantRow, vers: Point): boolean =>
    pjPeutFrapper &&
    pj.entity_id !== null &&
    pnj.is_ally !== pj.is_ally &&
    at[pnj.id] !== undefined &&
    at[pj.id] !== undefined &&
    sortDeLAllongeSurLeTrajet({ trajet: plan ? walkPath(plan, at[pnj.id]!, vers) : [at[pnj.id]!, vers], ennemi: at[pj.id]!, allonge: allongeDuPj });
  /** Le bonus d'abri de sa cible sur le plan (`null` : entièrement à l'abri). Les créatures debout sur la ligne donnent un demi-abri ; une créature à terre ne fait pas écran. */
  /** V4-188 : l'abri que la pièce donne sans plan, lu une fois par tour des PNJ, au premier coup qui le demande. */
  let abriDuLieu: Awaited<ReturnType<typeof abriDuLieuSansPlan>> | undefined;
  const abriDuLieuLu = async () => {
    if (abriDuLieu !== undefined) return abriDuLieu;
    try {
      abriDuLieu = await abriDuLieuSansPlan(supabase, scene);
    } catch (e) {
      console.error("Abri du lieu sans plan non lu : l'attaque se joue sans", e);
      abriDuLieu = null;
    }
    return abriDuLieu;
  };
  const abriContre = (pnj: CombatParticipantRow, cible: CombatParticipantRow): number | null => {
    const autres = Object.entries(at).filter(([id]) => id !== pnj.id && id !== cible.id && (pv.get(id) ?? 0) > 0).map(([, p]) => p);
    return coverAcBonus(coverBetween(plan!, at[pnj.id]!, at[cible.id]!, autres));
  };
  /** V4-104 : le bonus de sauvegarde d'un participant (le personnage par sa fiche, un PNJ par sa fiche allégée ; sinon +0). */
  const sauvegardeDe = async (ligne: CombatParticipantRow, ability: Ability): Promise<number> => {
    if (ligne.id === pj.id && pj.entity_id) {
      ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
      // V4-169 : ses propres auras (Aura de protection) comptent à ses sauvegardes ; sa fiche n'est relue qu'une fois, et seulement si l'une le couvre.
      if (ficheDuPj) ficheDesSauvegardes ??= await ficheAvecSesPropresAuras(supabase, { ctx: ficheDuPj, ligne: pj, campaignId: params.campaignId, locale: params.locale ?? "fr", lignes });
      // V4-152 : l'abri reçu d'une aura (Châtiment de protection) compte aussi aux sauvegardes de Dextérité.
      const abri = ability === "dex" ? (await abriDeLaLigne(ligne)).bonus : 0;
      return ((ficheDesSauvegardes ?? ficheDuPj)?.sheet.savingThrows[ability].mod ?? 0) + abri;
    }
    const fiche = ligne.entity_id ? statblocks.get(ligne.entity_id) : undefined;
    // V4-176 : Bénédiction (marque posée par un PNJ lanceur) : +1d4, lancé par le serveur avec la sauvegarde.
    const beni = desDeBenediction(clesDEtats(ligne)).length > 0 ? serverRng.nextInt(4) + 1 : 0;
    // V4-193 : ses effets qui durent (Bénédiction du personnage : 1d4 lancé par le serveur à chaque sauvegarde).
    const effets = (await effetsDeLaLigne(ligne))?.sauvegarde(ability);
    const desDesEffets = (effets?.des ?? []).reduce((t, d) => t + lancerUnDeDeBonus(d, serverRng).total, 0);
    // V4-94 : son Épuisement (marque de sa ligne) retranche 2 par niveau.
    return (fiche ? bonusDeFicheAllegee(fiche)(ability) : 0) + beni + (effets?.valeur ?? 0) + desDesEffets + malusDEpuisement(epuisementDesEtats(etatsActuels(ligne))) + malusDuRetourDe(ligne);
  };
  const etatFr = (cle: string) => MARQUES_DE_SOUFFLE_FR[cle] ?? (CONDITION_LABELS_FR[cle.charAt(0).toUpperCase() + cle.slice(1)] ?? cle).toLowerCase();

  /** V4-104 (F2) : les attaques qu'il enchaîne ce tour — sa multiattaque dans le mode de l'attaque choisie, sinon elle seule. */
  /** V4-197 (Désarmement, esquisse A) : l'attaque de l'arme tombée (marque `desarme`), qu'il ne joue plus ; `null` : aucune. */
  const armeTombee = (pnj: CombatParticipantRow): string | null =>
    pnj.entity_id && etatsActuels(pnj).includes(MARQUE_DESARME) ? attaqueDesarmee(actionsDesFiches.get(pnj.entity_id) ?? []) : null;
  const sequenceDuTour = (pnj: CombatParticipantRow, choisie: NpcAttack, zone: ZoneCombat): NpcAttack[] => {
    // V4-184 : l'hydre mord autant de fois qu'elle a de têtes vivantes.
    const tetes = pnj.entity_id ? tetesDesFiches.get(pnj.entity_id) : undefined;
    if (tetes) {
      const morsure = (fiches.get(pnj.entity_id!) ?? []).find((a) => a.name.toLowerCase() === tetes.morsure.toLowerCase());
      return morsure ? Array.from({ length: tetesDe(pnj).vivantes }, () => morsure) : [choisie];
    }
    const multi = pnj.entity_id ? multiattaques.get(pnj.entity_id) : undefined;
    if (!multi || !pnj.entity_id) return [choisie];
    const auContact = zone !== "far" && choisie.melee;
    // V4-184 : dans la forme qu'il tient (la Morsure du loup-garou, pas en forme humaine).
    const forme = dansSaForme(pnj);
    const tombee = armeTombee(pnj);
    const seq = sequenceDeMultiattaque(multi, fiches.get(pnj.entity_id) ?? [], (a) => (auContact ? a.melee : a.ranged) && forme(a) && a.name !== tombee);
    return seq.length > 0 ? seq : [choisie];
  };

  /**
   * V4-104 — ses attaques contre une cible, dans l'ordre, chacune par l'effet « jet d'attaque » (`resoudreAttaquePnj`) :
   * dégâts, états posés à la touche, sauvegardes. S'arrête si la cible tombe. Rend `true` quand le tour se met en pause
   * pour la réaction du personnage (V3.2-221) : les attaques qui restent attendent la reprise (`suite`).
   */
  /**
   * V4-109 (A8) — la première réaction de la fiche du personnage qui répond à ce que fait ce PNJ ennemi (un sort
   * qu'il lance, un coup qu'il porte), à la distance du plan ou de sa zone. `null` : rien à offrir.
   */
  /** V4-173 — la marque de Défense contre les attaques multiples que ce PNJ reçoit du personnage qu'il vient de toucher, ou `null`. */
  const defenseMultiDuPj = async (pnj: CombatParticipantRow): Promise<string | null> => {
    if (!pj.entity_id) return null;
    ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
    if (!ficheDuPj) return null;
    return poserDefenseMultiattaque({ aLOption: clesDesAptitudes(ficheDuPj.sheet.features).includes(DEFENSE_MULTIATTAQUE), touche: true, assaillant: pnj.id, round: combat.round, etatsDuRodeur: clesDEtats(pj) });
  };
  const reactionOfferteAuPj = async (pnj: CombatParticipantRow, evenement: "spell_cast" | "damaged", viseCeluiQuiReagit?: boolean): Promise<ReactionOfferte | null> => {
    if (!pj.entity_id || pnj.is_ally === pj.is_ally) return null;
    ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
    if (!ficheDuPj) return null;
    const distanceM = at[pnj.id] && at[pj.id] ? distance(at[pnj.id]!, at[pj.id]!) : distanceDeZone(pnj.entity_id ? (zones.get(pnj.entity_id) ?? null) : null);
    const offres = await reactionsDuPj(supabase, {
      ctx: ficheDuPj,
      campaignId: params.campaignId,
      combat,
      ligne: pj,
      evenement: { event: evenement, relation: evenement === "damaged" ? "self" : "enemy", distanceM, ...(viseCeluiQuiReagit !== undefined ? { viseCeluiQuiReagit } : {}) },
    });
    return offres[0] ?? null;
  };
  /**
   * V4-106 (E6) — ce que les règles d'une cible font à sa sauvegarde contre cette source : la fiche du personnage
   * (Résistance naine, Ascendance féerique), ou les traits de la fiche allégée d'un PNJ (Résistance à la magie).
   * La fiche du personnage n'est lue ici que si elle l'est déjà.
   */
  /** V4-149 : le type d'une ligne en clé du SRD, pour les sauvegardes qu'elle impose (le Périmètre sacré contre un Fiélon ou un Mort-vivant). */
  const typesDeLaSource = (l: CombatParticipantRow): Pick<SourceDeSauvegarde, "typesDeCreature"> => {
    const brut = l.entity_id ? statblocks.get(l.entity_id)?.creature_type : undefined;
    // V4-95 : le type et ses sous-types (« Fiélon (démon) » : `fiend`, `demon`, pour l'Armure démoniaque).
    const cles = brut ? etiquettesDeCreature(brut) : [];
    return cles.length > 0 ? { typesDeCreature: cles } : {};
  };
  /** V4-149 : l'avantage en situation d'une cible contre le souffle ou la capacité d'une créature (son type seul compte ici). */
  const avantageContreLaCreature = (cible: CombatParticipantRow, ability: Ability, source: CombatParticipantRow): Ability[] =>
    typesDeLaSource(source).typesDeCreature && situationDeSauvegarde(cible, ability, typesDeLaSource(source)) === "advantage" ? [ability] : [];
  const situationDeSauvegarde = (ligne: CombatParticipantRow, ability: Ability, source: SourceDeSauvegarde): Avantage => {
    const faitsDuJet = faitsDeSauvegarde(source, etatsActuels(ligne), definitions);
    if (ligne.id === pj.id) return ficheDuPj ? sauvegardeEnSituation(ficheDuPj.sheet, ability, faitsDuJet).avantage : "normal";
    return jetEnSituation(modificateursDesTraits(traitsDeLaCreature(ligne)), ["save", `save.${ability}`], faitsDuJet).avantage;
  };
  /** Les traits d'une ligne : sa fiche allégée ; V4-258, ceux de la forme d'une créature convoquée, gardés dans la scène. */
  const traitsDeLaCreature = (l: CombatParticipantRow): { name: string }[] | undefined =>
    (l.entity_id ? statblocks.get(l.entity_id)?.traits : undefined) ?? convoques.find((x) => x.participantId === l.id)?.traits?.map((name) => ({ name }));
  /**
   * V4-106 (E7) — le personnage est-il en plein soleil ? Dehors (la météo du lieu) et en plein jour. Lu une fois,
   * et seulement quand un PNJ qui y est sensible attaque : la partie et le contexte météo (quelques lectures).
   */
  let pleinSoleil: boolean | undefined;
  const enPleinSoleil = async (): Promise<boolean> => {
    if (pleinSoleil !== undefined) return pleinSoleil;
    // V4-190 : la même lecture que les tests du PNJ hors combat (`sceneEnPleinSoleil`).
    pleinSoleil = await sceneEnPleinSoleil(supabase, { campaignId: params.campaignId, scene });
    return pleinSoleil;
  };
  /**
   * V4-106 (E7) — les situations d'une attaque de PNJ : un de ses alliés debout, non Neutralisé, au contact de la
   * cible (sur le plan ; sans plan, au contact du personnage quand c'est lui la cible, sinon on ne sait pas), et le
   * plein soleil, lu seulement si une de ses règles le demande.
   */
  const situationsDAttaque = async (pnj: CombatParticipantRow, cible: CombatParticipantRow, lumiere: boolean): Promise<Situation[]> => {
    const out: Situation[] = [];
    const allies = lignes.filter((l) => l.id !== pnj.id && l.is_ally === pnj.is_ally && (pv.get(l.id) ?? 0) > 0);
    const surLePlan = plan !== null && at[cible.id] !== undefined;
    const contact = surLePlan
      ? allieAuContact(at[cible.id]!, allies.map((l) => ({ pos: at[l.id] ?? null, conditions: etatsActuels(l) })), definitions)
      : cible.id === pj.id && allies.some((l) => l.entity_id !== null && present.find((x) => x.entityId === l.entity_id)?.zone === "engaged" && !estNeutralise(etatsActuels(l)));
    if (contact) out.push("ally_adjacent_to_target");
    // V4-149 : ou dans une zone de lumière du soleil (l'aura du Nimbe sacré).
    if (lumiere && ((await enPleinSoleil()) || (await auSoleilDUneZone(pnj)))) out.push("in_sunlight");
    return out;
  };
  /** V4-95 : les plus proches d'un PNJ en fureur, à 18 m, à égalité ; sans plan, ceux à son contact, sinon tous les autres debout. */
  const lesPlusProchesDuPnj = (pnj: CombatParticipantRow): string[] => {
    const autres = lignes.filter((l) => l.id !== pnj.id && auCombat(l));
    if (surLePlanPnj(pnj)) {
      const d = autres.flatMap((l) => (at[l.id] ? [{ id: l.id, d: distance(at[pnj.id]!, at[l.id]!) }] : [])).filter((x) => x.d <= 18.01);
      if (d.length === 0) return [];
      const min = Math.min(...d.map((x) => x.d));
      return d.filter((x) => x.d <= min + 0.01).map((x) => x.id);
    }
    const contact = autres.filter((l) => contactEntre(pnj, l) === true).map((l) => l.id);
    return contact.length > 0 ? contact : autres.map((l) => l.id);
  };
  /**
   * V4-95 — la cible d'un tir, détournée par le Bouclier d'attraction des projectiles que porte le personnage (sa
   * malédiction qui tient) : sur le plan par la distance, sans plan par les zones (une cible engagée avec lui). Une lecture des
   * malédictions d'objet du personnage, une fois pour tout le passage des PNJ.
   */
  let maledictionsDuPj: ActiveDurableEffect[] | null = null;
  const tirAttire = async (tireur: CombatParticipantRow, visee: CombatParticipantRow): Promise<CombatParticipantRow> => {
    if (visee.id === pj.id || visee.id === tireur.id || !pj.entity_id) return visee;
    const surLePlan = Boolean(at[pj.id] && at[visee.id]);
    // Sans plan, les zones se comptent depuis le personnage : seule une cible engagée avec lui est à portée.
    const zoneDeLaVisee = surLePlan || !visee.entity_id ? null : (zones.get(visee.entity_id) ?? null);
    if (!surLePlan && zoneDeLaVisee === null) return visee;
    maledictionsDuPj ??= (await listItemCurseEffectsForEntity(supabase, pj.entity_id)).flatMap((r) => effectFromRow(r, pj.entity_id!) ?? []);
    if (!maledictionsDuPj.some(attireLesTirs) || (pv.get(pj.id) ?? 0) <= 0) return visee;
    if (!surLePlan) return attireeEnZones({ zoneDeLaCible: zoneDeLaVisee!, maledictions: maledictionsDuPj }) ? pj : visee;
    const id = cibleAttireeParUnBouclier({ cible: { id: visee.id, pos: at[visee.id]! }, tireurId: tireur.id, porteurs: [{ id: pj.id, pos: at[pj.id]!, maledictions: maledictionsDuPj }] });
    return id === pj.id ? pj : visee;
  };
  /**
   * `sansFenetre` (V4-115) : une action légendaire, jouée entre deux tours, n'ouvre pas de fenêtre de réaction
   * (Bouclier, Représailles) : la reprise du tour des PNJ ne sait reprendre qu'au tour d'un PNJ.
   */
  /** V4-224 : ceux qui ont réagi pendant ce passage (sa ligne relue ne le dit pas encore). */
  const ontReagi = new Set<string>();
  const reactionLibreDe = (l: CombatParticipantRow) =>
    !ontReagi.has(l.id) && (pv.get(l.id) ?? 0) > 0 && peutReagir({ ...l, hp_current: pv.get(l.id) ?? l.hp_current, conditions: clesDEtats(l) }, scene, definitions) && reactionLibreCeRound(usageDe(l), combat.round);
  const reagirEntrePnj = async (l: CombatParticipantRow) => {
    ontReagi.add(l.id);
    await depenserReaction(supabase, l, combat, params.callerId);
  };
  /** V4-224 : deux places échangées sur le plan (écrites en fin de tour avec les autres pas). */
  const echangerLesPlaces = (a: CombatParticipantRow, b: CombatParticipantRow) => {
    const ici = at[a.id];
    const la = at[b.id];
    if (!ici || !la) return;
    at[a.id] = la;
    at[b.id] = ici;
    bouges.add(a.id);
    bouges.add(b.id);
  };
  /**
   * V4-224 — Détourner l'attaque (chef gobelin) quand un autre PNJ l'attaque (un compagnon du personnage) : un allié
   * debout, de taille permise, à portée sur le plan (sans plan : dans la même zone que lui), le plus de PV d'abord.
   */
  const detournementEntrePnj = (assaillant: CombatParticipantRow, l: CombatParticipantRow): { nom: string; allie: CombatParticipantRow } | null => {
    const profil = l.entity_id ? detournementDe(statblocks.get(l.entity_id)?.reactions ?? []) : null;
    if (!profil || !reactionLibreDe(l)) return null;
    const zoneDe = (x: CombatParticipantRow) => (x.entity_id ? (zones.get(x.entity_id) ?? null) : null);
    const candidats = lignes.flatMap((x): { id: string; taille: ReturnType<typeof tailleDeLaLigne>; pv: number; distance: number | null }[] => {
      if (x.id === l.id || x.id === pj.id || x.id === assaillant.id || x.is_ally !== l.is_ally || !auCombat(x)) return [];
      const taille = tailleDeLaLigne(etatsActuels(x), x.entity_id ? statblocks.get(x.entity_id)?.size : null);
      if (at[l.id] && at[x.id]) return [{ id: x.id, taille, pv: pv.get(x.id) ?? 0, distance: distance(at[l.id]!, at[x.id]!) }];
      return zoneDe(x) !== null && zoneDe(x) === zoneDe(l) ? [{ id: x.id, taille, pv: pv.get(x.id) ?? 0, distance: null }] : [];
    });
    const choisi = alliesDuDetournement(profil, candidats)[0];
    const allie = choisi ? lignes.find((x) => x.id === choisi.id) : undefined;
    return allie ? { nom: profil.nom, allie } : null;
  };
  /** V4-224 — la Parade ou le Bouclier du PNJ touché par un autre PNJ, s'ils font rater le coup. */
  const paradeEntrePnj = (l: CombatParticipantRow, coup: { total: number; naturel: number; ca: number; corpsACorps: boolean }) => {
    const fiche = l.entity_id ? statblocks.get(l.entity_id) : undefined;
    if (!fiche) return null;
    const r = reactionDeCa(fiche.reactions);
    const utilises = usagesApres.get(l.id) ?? ((l.resources_used ?? {}) as Record<string, number>);
    return paradeContreUnPnj({
      reactions: fiche.reactions,
      etats: clesDEtats(l),
      ...coup,
      armeEnMain: npcAttacks(fiche.actions).some((a) => a.melee),
      usagesDuBouclier: r?.bouclier ? (utilises[r.bouclier.cle] ?? 0) : 0,
      reactionLibre: reactionLibreDe(l),
    });
  };
  /**
   * V4-224 — Dévier le projectile (géant de pierre) touché par le tir d'un autre PNJ : les dégâts baissent de ses dés ;
   * réduits à 0, il renvoie la force du coup au tireur (sa sauvegarde, ratée les dégâts). Rend les dégâts qui restent.
   */
  const deviationEntrePnj = async (tireur: CombatParticipantRow, l: CombatParticipantRow, coup: { aDistance: boolean; type: string | null; degats: number }): Promise<{ degats: number; phrase: string } | null> => {
    const profil = l.entity_id ? deviationDe(statblocks.get(l.entity_id)?.reactions ?? []) : null;
    if (!profil || !deviationDeclenchee(profil, coup) || (profil.usage && !usageDisponible(l)(profil.usage)) || !reactionLibreDe(l)) return null;
    await reagirEntrePnj(l);
    if (profil.usage) usagesApres.set(l.id, depenserUsage(usagesApres.get(l.id) ?? ((l.resources_used ?? {}) as Record<string, number>), profil.usage));
    const [reduite] = lancerLesDegats([profil.reduction], serverRng);
    const reste = Math.max(0, coup.degats - reduite!.montant);
    let phrase = ` ${l.label} réagit (${abilityName(profil.nom)}) : il dévie le projectile, les dégâts baissent de ${reduite!.montant} (${coup.degats} → ${reste}).`;
    if (reste === 0 && profil.renvoi && (pv.get(tireur.id) ?? 0) > 0) {
      const jet = resoudreJetPnj(await sauvegardeDe(tireur, profil.renvoi.ability), profil.renvoi.dd, serverRng);
      const [renvoi] = lancerLesDegats([profil.renvoi.degats], serverRng);
      const lu = `sauvegarde de ${ABILITY_LABELS[profil.renvoi.ability]} : ${jet.total} (dé : ${jet.naturel}) contre DD ${profil.renvoi.dd}`;
      phrase += jet.reussi ? ` Il renvoie la force du coup sur ${tireur.label} (${lu}) : réussie, sans dégâts.` : ` Il renvoie la force du coup sur ${tireur.label} (${lu}) : ratée, ${renvoi!.montant} dégâts de force.`;
      if (!jet.reussi) await toucher(tireur, renvoi!.montant, [], [profil.renvoi.degats.type]);
    }
    return { degats: reste, phrase };
  };
  /** V4-313 — un coup et sa ligne de chiffres : la ligne va au journal, le fait typé à côté, pour la plume. */
  const direLeCoup = (ligne: string, c: { pnj: CombatParticipantRow; cible: CombatParticipantRow; arme?: string; type?: string; total: number; ca: number | null; naturel: number; issue: Issue; degats?: number; circonstances?: readonly Circonstance[] }): string => {
    const porte = c.issue === "reussite" || c.issue === "critique";
    const part = porte ? partDesPv(c.degats ?? 0, c.cible.hp_max) : undefined;
    return dire({
      sorte: "coup", acteur: refDeLigne(c.pnj, pj.entity_id), cible: refDeLigne(c.cible, pj.entity_id), texte: ligne, issue: c.issue,
      ...(c.arme ? { moyen: { cle: c.type ?? "", nom: c.arme } } : {}),
      mesures: { total: c.total, de: c.naturel, ...(c.ca !== null ? { dd: c.ca } : {}), ...(porte && c.degats ? { degats: c.degats } : {}), ...(part !== undefined ? { part_pv: part } : {}) },
      circonstances: [
        ...(c.circonstances ?? []),
        ...(c.cible.id === pj.id || saigne(typesDeLaSource(c.cible).typesDeCreature) ? (["saigne"] as const) : []),
        ...(c.cible.hp_max && (pv.get(c.cible.id) ?? 0) <= c.cible.hp_max / 2 ? (["deja_blesse"] as const) : []),
      ],
    });
  };
  /** Le coup que la réaction du personnage tenait en suspens, tranché : manqué, c'est elle qui l'a arrêté. */
  const coupRepris = (ligne: string, e: NonNullable<typeof scene.npcEnPause>, pnj: CombatParticipantRow, cible: CombatParticipantRow, touche: boolean, degats: number): string =>
    direLeCoup(ligne, {
      pnj, cible, ...(e.action ? { arme: e.action } : {}), type: clesDesTypesDeDegats(e.types)[0], total: e.total, ca: e.ca, naturel: e.naturel, degats,
      issue: !touche ? "echec" : e.critique ? "critique" : "reussite", circonstances: touche ? [] : ["pare"],
    });
  /**
   * V4-224 — `opts.des` : les dés du premier coup, rejoués (l'attaque détournée sur un allié garde son jet) ;
   * `opts.sansDetour` : la nouvelle cible ne détourne pas à son tour.
   */
  const frapper = async (pnj: CombatParticipantRow, cibleVisee: CombatParticipantRow, attaques: readonly NpcAttack[], avantDepart: string, bonusAbri: number, sansFenetre = false, opts?: { des?: readonly number[]; sansDetour?: true }): Promise<boolean> => {
    auteurDuCoup = pnj;
    let avant = avantDepart;
    // V4-95 : le Bouclier d'attraction des projectiles du personnage attire un tir qui vise une créature à 3 m de lui.
    const cible = attaques.length > 0 && attaques.every((x) => x.ranged && !x.melee) ? await tirAttire(pnj, cibleVisee) : cibleVisee;
    if (cible !== cibleVisee) faits.push(`Le tir ${deNom(pnj.label)} visait ${cibleVisee.label}, mais le bouclier maudit de ${cible.label} l'attire à lui.`);
    // V4-152 : l'abri d'une aura (Châtiment de protection du personnage) ne s'ajoute pas à celui du plan : le plus fort compte.
    const abriDAura = await abriDeLaLigne(cible);
    // V4-188 : sans positions sur le plan, la pièce (un comptoir, des tonneaux) abrite une cible qui n'est pas au contact.
    const duLieu = bonusAbri === 0 && !(surLePlanPnj(pnj) && at[cible.id]) && contactEntre(pnj, cible) === false ? await abriDuLieuLu() : null;
    const abriDeBase = duLieu?.bonus ?? bonusAbri;
    const abri = abriLePlusFort(abriDeBase, abriDAura.bonus) ?? abriDeBase;
    // V4-176 : il attaque, son Sanctuaire tombe ; la cible sous Sanctuaire exige d'abord une sauvegarde de Sagesse, ratée il perd ses attaques sur elle.
    for (const key of sansSanctuaire(clesDEtats(pnj))) retirerMarque(pnj, key);
    const sanctuaire = sanctuaireDe(clesDEtats(cible));
    if (sanctuaire && sanctuaire.lanceurId !== pnj.id && attaques.length > 0) {
      const jet = resoudreJetPnj(await sauvegardeDe(pnj, "wis"), sanctuaire.dd, serverRng);
      if (!jet.reussi) {
        faits.push(`${pnj.label} veut frapper ${cible.label}, mais le Sanctuaire le retient (sauvegarde de Sagesse : ${jet.total} contre DD ${sanctuaire.dd}) : il perd son attaque.`);
        return false;
      }
    }
    for (const [i, attaqueLue] of attaques.entries()) {
      if ((pv.get(cible.id) ?? 0) <= 0) break;
      // V4-177 : un compagnon à fiche refait son attaque contre une cible qu'il a marquée (Marque du chasseur).
      const attaqueDeBase = await attaqueContre(pnj, cible, attaqueLue);
      // V4-176 : Bénédiction (marque posée par un PNJ lanceur) : +1d4 au jet, une fois, sauf si sa fiche la compte déjà.
      const beni = desDeBenediction(clesDEtats(pnj)).filter((d) => !(attaqueDeBase.attackDice ?? []).some((x) => x.label === d.label));
      const attaque = beni.length > 0 ? { ...attaqueDeBase, attackDice: [...(attaqueDeBase.attackDice ?? []), ...beni] } : attaqueDeBase;
      // V4-181 : un Mur de vent sur la ligne de tir dévie la flèche ou le carreau, qui rate.
      // V4-181 : à travers un Mur prismatique, toute attaque à distance non magique (la couche rouge).
      const devie = attaque.ranged && at[pnj.id] && at[cible.id] ? murQuiDevie(zonesDuCombat, at[pnj.id]!, at[cible.id]!, { projectile: estUnProjectile({ texte: attaque.name }), magique: false }) : null;
      if (devie) {
        faits.push(`${avant ? `${pnj.label}${avant.replace(/ et$/, "")}, puis` : pnj.label} tire (${attaque.name}) : ${devie.label} arrête le tir, l'attaque rate.`);
        avant = "";
        continue;
      }
      // V4-193 : la CA que ses effets donnent à un PNJ visé (Bouclier de la foi, Peau d'écorce).
      const effetsCible = await effetsDeLaLigne(cible);
      const ca = cible.ac === null ? null : (effetsCible ? effetsCible.ca(cible.ac) : cible.ac) + abri + (cible.id === pj.id ? bonusCaPj : 0);
      const sauvegardes: Partial<Record<Ability, number>> = {};
      for (const e of attaque.onHit ?? []) if (e.action === "saving_throw") sauvegardes[e.ability as Ability] = await sauvegardeDe(cible, e.ability as Ability);
      // V4-70 : un PNJ sapé (Sape du personnage) fait sa prochaine attaque avec le désavantage ; la marque est consommée.
      // V4-66 : contre une cible qui esquive, le désavantage ; aidé (l'action Aider du personnage), l'avantage à sa première attaque.
      const aide = i === 0 && pnj.entity_id !== null && aideRecue.includes(pnj.entity_id);
      if (aide) {
        aideRecue = aideRecue.filter((id) => id !== pnj.entity_id);
        aideChangee = true;
      }
      const furie = avantagesDeFoulee.delete(pnj.id);
      // V4-173 : la Défense contre les attaques multiples posée par son premier coup compte pour les suivants.
      const etatsCible = [...etatsActuels(cible), ...clesDEtats(cible).filter((c) => lireDefenseMultiattaque(c) !== null && !etatsActuels(cible).includes(c))];
      // V4-140 : caché (sa Ruse au tour d'avant), il attaque avec l'avantage, et l'attaque le révèle.
      const cacheAvant = etatsActuels(pnj).filter((c) => perceptionConditions([c])[0] === "hidden");
      for (const key of cacheAvant) retirerMarque(pnj, key);
      // V4-184 : invisible par sa Disparition (feu follet), il attaque avec l'avantage ; le jet d'attaque y met fin.
      const disparuAvant = etatsActuels(pnj).includes(MARQUE_DE_DISPARITION);
      if (disparuAvant) finirLaDisparition(pnj);
      // V4-184 : le Cri de guerre d'un géant du givre lui donne l'avantage.
      const crie = avantageDuCri(clesDEtats(pnj));
      // V4-184 : affaibli par un souffle, le désavantage à ses attaques de Force (au corps à corps) et le malus aux dégâts.
      const affaibli = affaibliDe(pnj);
      const enForce = attaque.melee && !attaque.ranged;
      const marques = advantageFromMarkers({ attackerSource: pnj.id, attackerConditions: etatsActuels(pnj), targetConditions: etatsCible, chosen: aide || furie || crie || cacheAvant.length > 0 || disparuAvant ? "advantage" : "normal" });
      for (const key of marques.removeFromAttacker) retirerMarque(pnj, key);
      for (const key of marques.removeFromTarget) retirerMarque(cible, key);
      // V4-130 : Coup déchirant — +5 à la prochaine attaque d'une autre créature que le barbare contre cette cible ; la marque est consommée.
      const dechirant = bonusDechirant(etatsCible, pnj.id);
      if (dechirant.marque) retirerMarque(cible, dechirant.marque);
      // V4-106 (E7) : ses traits en situation (Tactique de meute, Sensibilité au soleil).
      const traitsEnSituation = modificateursDesTraits(traitsDeLaCreature(pnj));
      const enSituation =
        traitsEnSituation.length > 0
          ? jetEnSituation(traitsEnSituation, ["attack", "attack.weapon"], { situations: await situationsDAttaque(pnj, cible, traitsEnSituation.some((m) => m.if?.op === "situation" && m.if.key === "in_sunlight")), cible: etatsActuels(cible) })
          : null;
      // V4-193 : ce que ses effets qui durent donnent à son attaque (Bénédiction : +1d4, lancé avec le jet).
      const effetsDuPnj = (await effetsDeLaLigne(pnj))?.attaque;
      // V4-92 : par vent fort, une attaque à distance avec une arme a le désavantage (la scène dit le vent du personnage).
      const dansLeVent = attaque.ranged && !attaque.melee && ventFortSurLaScene(scene, pj.entity_id);
      // V4-197 (Loup, Lion) : les effets d'un barbare autour du coup, lus dans les effets du combat (une fois pour le tour des PNJ).
      effetsDuCombatLus ??= await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: new Set(pj.entity_id ? [pj.entity_id] : []), callerIsGm: true });
      const fauves = fauvesDeLAttaque({ effets: effetsDuCombatLus, lignes, pcEntityIds: new Set(pj.entity_id ? [pj.entity_id] : []), attaquant: pnj, cible, posDe: (l) => at[l.id] ?? null });
      const notes = [
        ...(aide ? ["aidé : avantage"] : []),
        ...(furie ? ["furibonde : avantage"] : []),
        ...(crie ? ["cri de guerre : avantage"] : []),
        ...(affaibli ? [`affaibli : ${enForce ? "désavantage, " : ""}-${affaibli.malusAuxDegats} aux dégâts`] : []),
        ...(effetsDuPnj?.des ?? []).map((d) => `${d.label} : ${deDeBonusSigne(d)}`),
        ...(cacheAvant.length > 0 ? ["caché : avantage, l'attaque le révèle"] : []),
        ...(disparuAvant ? ["invisible : avantage, l'attaque le fait reparaître"] : []),
        ...(dechirant.bonus > 0 ? ["garde déchirée : +5"] : []),
        // V4-177 : les dés de la fiche d'un compagnon lancés avec le jet (Bénédiction).
        ...(attaque.attackDice ?? []).map((d) => `${d.label} : ${deDeBonusSigne(d)}`),
        ...marques.notes.map((n) => n.replace(/\.$/, "").replace(/ à ce jet$/, "")),
        ...(enSituation && enSituation.avantage !== "normal" ? [`${enSituation.raisons.join(", ")} : ${enSituation.avantage === "advantage" ? "avantage" : "désavantage"}`] : []),
        ...(dansLeVent ? [`${RAISON_DU_VENT_FORT} : désavantage`] : []),
        ...(fauves ? [`${fauves.raisons.join(", ")} : ${fauves.avantage === "advantage" ? "avantage" : "désavantage"}`] : []),
      ];
      const sape = notes.length > 0 ? ` (${notes.join(" ; ")})` : "";
      // V4-105 (D9, D10) : ce que les états font à cette attaque (au corps à corps, il est au contact) et aux sauvegardes de la cible.
      const profilCible = profilDe(cible, pnj);
      const situation = situationDAttaque({ assaillant: profilDe(pnj), cible: profilCible, cibleIds: idsDe(cible), auContact: attaque.melee && !attaque.ranged, jetsPropres: true, typeDeLAssaillant: typesDeLaSource(pnj).typesDeCreature?.[0] ?? null, sensDeLAssaillant: sensesFromStatBlock(pnj.entity_id ? statblocks.get(pnj.entity_id)?.senses : undefined).senses });
      // V4-125 : Insaisissable — aucune attaque contre le personnage n'a l'avantage (sa fiche, lue une fois pour le tour).
      if (cible.id === pj.id && pj.entity_id) ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
      // V4-106 (E6) : chaque sauvegarde de la touche, contre les états qu'elle évite (Résistance naine contre un venin qui empoisonne).
      // V4-130 : pour le personnage, l'avantage de sa fiche s'y ajoute (Rage en Force, Sens du danger).
      const etatsEnJeu = new Map<Ability, string[]>();
      for (const e of attaque.onHit ?? []) if (e.action === "saving_throw") etatsEnJeu.set(e.ability as Ability, [...(etatsEnJeu.get(e.ability as Ability) ?? []), ...etatsEnJeuDeLaSauvegarde(e)]);
      const ficheCible = cible.id === pj.id ? ficheDuPj?.sheet : undefined;
      const saveOutcomes = issuesAvecEsquive(
        Object.fromEntries(ABILITIES.flatMap((a) => {
          const parSesEtats = sauvegardeSelonEtats(profilCible, a);
          // V4-149 : et contre le type de l'assaillant (Périmètre sacré contre un Fiélon ou un Mort-vivant).
          const enSituationSave = etatsEnJeu.has(a) ? issueAvecSituation(parSesEtats, situationDeSauvegarde(cible, a, { etats: etatsEnJeu.get(a)!, ...typesDeLaSource(pnj) })) : parSesEtats;
          const issueLue = ficheCible ? issueAvecLaFiche(enSituationSave, avantageDeSauvegardeDeLaFiche(ficheCible, a, etatsCible)) : enSituationSave;
          // V4-184 : la cible affaiblie par un souffle fait ses sauvegardes de Force avec le désavantage.
          const issue = a === "str" && affaibliDe(cible) ? issueAvecSituation(issueLue, "disadvantage") : issueLue;
          return issue ? [[a, issue] as const] : [];
        })),
        etatsCible
      );
      const insaisissable = cible.id === pj.id && ficheDuPj?.sheet.elusive ? { conditions: etatsCible } : undefined;
      // V4-94 : son Épuisement (marque de sa ligne) retranche 2 par niveau au jet d'attaque.
      const bonusEnPlus = dechirant.bonus + malusDEpuisement(epuisementDesEtats(etatsDe(pnj))) + malusDuRetourDe(pnj) + (effetsDuPnj?.valeur ?? 0);
      const desEnPlus = [
        ...(effetsDuPnj?.des ?? []).map((d) => ({ count: d.count, faces: d.faces, label: d.label, ...(d.soustrait ? { soustrait: true as const } : {}) })),
        // V4-247 (Voile défensif) : les dés que la cible retire de chaque attaque contre elle.
        ...profilCible.desContre.map((d) => ({ count: d.count, faces: d.faces, label: "défense de la cible", soustrait: true as const })),
      ];
      const attaqueAvecBonus =
        bonusEnPlus !== 0 || desEnPlus.length > 0 ? { ...attaque, attackBonus: attaque.attackBonus + bonusEnPlus, ...(desEnPlus.length > 0 ? { attackDice: [...(attaque.attackDice ?? []), ...desEnPlus] } : {}) } : attaque;
      const attaqueJouee = affaibli ? { ...attaqueAvecBonus, damage: attaqueAvecBonus.damage.map((d, i) => (i === 0 ? { ...d, bonus: d.bonus - affaibli.malusAuxDegats } : d)) } : attaqueAvecBonus;
      // V4-184 : son avantage par les marques, et le désavantage d'un souffle affaiblissant à ses attaques de Force.
      const avantageDesMarques = affaibli && enForce ? combinerTous(marques.advantage, "disadvantage") : marques.advantage;
      const avantageDuJet = combinerTous(...[situation.avantage, ...(enSituation ? [enSituation.avantage] : []), ...(effetsDuPnj ? [effetsDuPnj.etat] : []), ...(dansLeVent ? (["disadvantage"] as const) : []), ...(fauves ? [fauves.avantage] : [])]);
      const optionsDuJet = {
        attacksAgainst: { advantage: avantageDuJet, critOnHit: situation.critiqueAuContact, noCrit: situation.critiqueJamais || ficheCible?.sansCritiqueSubi === true },
        saveOutcomes,
        ...(insaisissable ? { insaisissable } : {}),
      };
      // V4-154 : les dés gardés, pour refaire l'issue d'une sauvegarde changée par une réaction sans rien relancer.
      const des = desEnregistres(i === 0 && opts?.des ? desRejoues(opts.des, serverRng) : serverRng);
      const jet = resoudreAttaquePnj(attaqueJouee, ca, des.rng, sauvegardes, avantageDesMarques, optionsDuJet);
      const siSauvegardeReussie = (ability: Ability) =>
        resoudreAttaquePnj(attaqueJouee, ca, desRejoues(des.tirages, serverRng), { ...sauvegardes, [ability]: (sauvegardes[ability] ?? 0) + 100 }, avantageDesMarques, optionsDuJet);
      const tir = attaque.ranged && !attaque.melee;
      const leCoup = { pnj, cible, arme: attaque.name, type: jet.typesPortes[0] ?? attaque.damage[0]?.type.toLowerCase(), total: jet.total, ca, naturel: jet.naturel };
      const enTir: Circonstance[] = tir ? ["tir"] : [];
      const types = [...new Set(attaque.damage.map((d) => DAMAGE_TYPE_LABELS_FR[d.type] ?? d.type))].join(" et ");
      const abriLu = abri > 0 ? ` (${abriDAura.bonus >= abri && abriDAura.source ? `${nomDeLAbri(abri)?.toLowerCase()}, ${abriDAura.source}` : duLieu && duLieu.bonus >= abri ? `${nomDeLAbri(abri)?.toLowerCase()}, ${duLieu.source}` : "abri"} : +${abri})` : "";
      const suites = [
        ...jet.sauvegardes.map((s) => ` Sauvegarde de ${ABILITY_LABELS[s.ability as Ability] ?? s.ability} : ${s.total} contre DD ${s.dc} — ${s.passed ? "réussie" : "ratée"}.`),
        ...jet.etats.map((e) => ` ${cible.label} est ${etatFr(e)}.`),
      ].join("");
      // V4-224 : un PNJ touché par l'attaque d'un autre PNJ réagit comme contre le personnage : le chef gobelin
      // détourne l'attaque sur un allié (le même dé, relu contre lui), la Parade ou le Bouclier font rater le coup.
      if (cible.id !== pj.id && jet.touche && ca !== null) {
        const detour = !opts?.sansDetour ? detournementEntrePnj(pnj, cible) : null;
        if (detour) {
          await reagirEntrePnj(cible);
          echangerLesPlaces(cible, detour.allie);
          faits.push(`${pnj.label}${avant} attaque ${cible.label} avec ${attaque.name}${sape} : ${jet.total} (dé : ${jet.naturel}) contre CA ${ca}${abriLu} — touché, mais ${cible.label} réagit (${abilityName(detour.nom)}) : ${detour.allie.label} prend sa place et devient la cible.`);
          return frapper(pnj, detour.allie, attaques.slice(i), "", bonusAbri, sansFenetre, { des: des.tirages, sansDetour: true });
        }
        const parade = paradeEntrePnj(cible, { total: jet.total, naturel: jet.naturel, ca, corpsACorps: attaque.melee && !attaque.ranged });
        if (parade) {
          if (parade.reaction) await reagirEntrePnj(cible);
          if (parade.bouclier) {
            if (parade.bouclier.usages !== null) usagesApres.set(cible.id, depenserUsage(usagesApres.get(cible.id) ?? ((cible.resources_used ?? {}) as Record<string, number>), parade.bouclier.cle));
            effets.push({ action: "apply_condition", who: `participant:${cible.id}`, key: SHIELD_MARKER });
            etatsPoses.set(cible.id, [...(etatsPoses.get(cible.id) ?? []), SHIELD_MARKER]);
          }
          const comment = parade.bouclier ? `il lance Bouclier (${abilityName(parade.nom)}, +5 à la CA, ${parade.ca})` : parade.reaction ? `${abilityName(parade.nom)} : CA ${parade.ca}` : `son Bouclier tient encore, CA ${parade.ca}`;
          faits.push(direLeCoup(`${pnj.label}${avant} attaque ${cible.label} avec ${attaque.name}${sape} : ${jet.total} (dé : ${jet.naturel}) contre CA ${ca}${abriLu} — paré : ${cible.label} réagit (${comment}).`, { ...leCoup, issue: "echec", circonstances: ["pare", ...enTir] }));
          avant = "";
          continue;
        }
      }
      // V3.2-221 : le personnage touché peut réagir (Bouclier) ; le tour s'arrête et lui demande, avant tout dégât.
      if (!sansFenetre && cible.id === pj.id && jet.touche && ca !== null && pj.entity_id) {
        const phrase = `${pnj.label}${avant} attaque ${cible.label} avec ${attaque.name}${sape} : ${jet.total} (dé : ${jet.naturel}) contre CA ${ca}${abriLu}`;
        const fenetre = await fenetreSurAttaqueDePnj(supabase, {
          campaignId: params.campaignId,
          callerId: params.callerId,
          locale: params.locale ?? "fr",
          pcEntityId: pj.entity_id,
          pnjParticipantId: pnj.id,
          label: `${pnj.label} attaque ${cible.label} : ${jet.total}`,
          natural: jet.naturel,
          total: jet.total,
          ac: ca,
          critRange: 20,
        ...(jet.avantage ? { advantage: jet.avantage } : {}),
        });
        if (fenetre.kind === "window") {
          const suite = attaques.slice(i + 1).map((a) => a.name);
          pause = {
            combatId: combat.id,
            pnjParticipantId: pnj.id,
            ...(avantLePjSeulement ? { avantLePj: true } : {}),
            naturel: jet.naturel,
            total: jet.total,
            degats: jet.degats,
            critique: jet.critique,
            ca,
            phrase,
            action: attaque.name,
            types,
            parts: jet.parts,
            ...(jet.etats.length > 0 ? { etats: jet.etats } : {}),
            ...(suite.length > 0 ? { suite, abri: bonusAbri } : {}),
          };
          faits.push(`${pnj.label}${avant} attaque ${cible.label} avec ${attaque.name}${sape} : ${jet.total} (dé : ${jet.naturel}), le coup porte… ${cible.label} peut réagir.`);
          return true;
        }
        if (!fenetre.touche) {
          faits.push(direLeCoup(`${phrase} — raté (réaction).`, { ...leCoup, issue: "echec", circonstances: ["pare", ...enTir] }));
          avant = "";
          continue;
        }
      }
      // V4-195 (Image miroir) : la touche sur le personnage peut frapper l'un de ses doubles à sa place.
      const doubles = cible.id === pj.id && jet.touche ? await doublesDuPj(pnj) : null;
      if (doubles?.detourne) {
        faits.push(`${pnj.label}${avant} attaque ${cible.label} avec ${attaque.name}${sape} : ${jet.total} (dé : ${jet.naturel}) contre CA ${ca}${abriLu} — touché. ${doubles.phrase}`);
        avant = "";
        continue;
      }
      if (doubles) faits.push(doubles.phrase);
      const verdict = jet.touche === null ? "" : jet.touche ? ` contre CA ${ca}${abriLu} — touché` : ` contre CA ${ca}${abriLu} — raté`;
      // V4-154 : la sauvegarde que la touche impose au personnage, ratée : une réaction de sa fiche peut la changer (Contre-charme, Indomptable).
      const rateeParLePj = !sansFenetre && cible.id === pj.id && jet.touche && (pv.get(pj.id) ?? 0) > 0 && ficheDuPj ? jet.sauvegardes.find((x) => !x.passed && !x.automatic) : undefined;
      if (rateeParLePj && ficheDuPj) {
        const carac = ABILITY_LABELS[rateeParLePj.ability as Ability] ?? rateeParLePj.ability;
        const fenetre = await fenetreSurSauvegardeDuPj(supabase, {
          campaignId: params.campaignId,
          callerId: params.callerId,
          locale: params.locale ?? "fr",
          pc: ficheDuPj,
          pnjParticipantId: pnj.id,
          label: `${attaque.name} de ${pnj.label} : sauvegarde de ${carac} de ${cible.label}, ${rateeParLePj.total} contre DD ${rateeParLePj.dc}`,
          natural: rateeParLePj.roll ?? 0,
          total: rateeParLePj.total,
          dc: rateeParLePj.dc,
          conditions: jet.etats,
        });
        const reussie = siSauvegardeReussie(rateeParLePj.ability as Ability);
        if (fenetre.kind === "window") {
          const suite = attaques.slice(i + 1).map((a) => a.name);
          pause = {
            combatId: combat.id,
            pnjParticipantId: pnj.id,
            ...(avantLePjSeulement ? { avantLePj: true } : {}),
            naturel: jet.naturel,
            total: jet.total,
            degats: jet.degats,
            critique: jet.critique,
            ca: ca ?? 0,
            phrase: `${pnj.label}${avant} attaque ${cible.label} avec ${attaque.name}${sape} : ${jet.total} (dé : ${jet.naturel})${verdict}`,
            action: attaque.name,
            types,
            parts: jet.parts,
            ...(jet.etats.length > 0 ? { etats: jet.etats } : {}),
            sauvegardeDuCoup: { ability: rateeParLePj.ability as Ability, dc: rateeParLePj.dc, total: rateeParLePj.total, degats: reussie.degats, etats: reussie.etats },
            ...(suite.length > 0 ? { suite, abri: bonusAbri } : {}),
          };
          faits.push(`${pnj.label}${avant} attaque ${cible.label} avec ${attaque.name}${sape} : ${jet.total} (dé : ${jet.naturel})${verdict}, ${jet.degats} dégâts ; ${cible.label} rate sa sauvegarde de ${carac} (${rateeParLePj.total} contre DD ${rateeParLePj.dc})… ${cible.label} peut réagir.`);
          return true;
        }
        if (fenetre.names && fenetre.reussi) {
          faits.push(`${cible.label} réussit sa sauvegarde de ${carac} après ${fenetre.names}.`);
          jet.degats = reussie.degats;
          jet.etats = reussie.etats;
          jet.sauvegardes = reussie.sauvegardes;
        }
      }
      // V4-150 : le personnage touché peut réagir aux dégâts (Mots cinglants, Esquive instinctive) ; le tour attend.
      let degats = jet.degats;
      let reactionAuxDegats = "";
      // V4-224 : le géant de pierre touché par le tir d'un autre PNJ dévie le projectile.
      const deviation = cible.id !== pj.id && jet.touche ? await deviationEntrePnj(pnj, cible, { aDistance: attaque.ranged && !attaque.melee, type: jet.typesPortes[0] ?? null, degats }) : null;
      if (deviation) degats = deviation.degats;
      // V4-173 : une attaque légendaire (sans autre fenêtre) ouvre celle des dégâts sur son dernier coup (Défense du chasseur supérieure).
      const fenetreLegendaire = sansFenetre && contexteLegendaire !== null && pausePossible() && i === attaques.length - 1;
      // V4-138 : son familier touché, le personnage peut lui donner la Résistance (Engagement du maître des chaînes, sa Réaction).
      const familierDuPj = cible.id !== pj.id && cible.entity_id !== null && pj.entity_id !== null && maitreDuFamilier.get(cible.entity_id) === pj.entity_id;
      // V4-197 (Champ protecteur) : un compagnon touché, le personnage qui protège ses alliés peut réduire les dégâts.
      const compagnonTouche = cible.id !== pj.id && !familierDuPj && cible.is_ally === pj.is_ally && pj.entity_id !== null;
      if (compagnonTouche && ficheDuPj === undefined && jet.touche && degats > 0) ficheDuPj = await resolveCharacterActionContext(supabase, pj.entity_id!, params.campaignId, params.locale ?? "fr");
      const allieProtege = compagnonTouche && ficheDuPj !== undefined && ficheDuPj !== null && protegeSesAllies(ficheDuPj.sheet.features);
      if ((!sansFenetre || fenetreLegendaire) && (cible.id === pj.id || familierDuPj || allieProtege) && jet.touche && degats > 0 && pj.entity_id) {
        ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
        const fenetre = ficheDuPj
          ? await fenetreSurDegatsDePnj(supabase, { campaignId: params.campaignId, callerId: params.callerId, locale: params.locale ?? "fr", pc: ficheDuPj, pnjParticipantId: pnj.id, label: `${pnj.label} blesse ${cible.label} : ${degats} dégâts`, degats, typeDeDegats: jet.typesPortes[0] ?? null, ...(familierDuPj && cible.entity_id ? { familier: cible.entity_id } : allieProtege ? { allie: `participant:${cible.id}` } : {}) })
          : null;
        if (fenetre?.kind === "window") {
          const suite = attaques.slice(i + 1).map((a) => a.name);
          pause = pauseLegendaireSi({
            combatId: combat.id,
            pnjParticipantId: pnj.id,
            ...(avantLePjSeulement ? { avantLePj: true } : {}),
            naturel: jet.naturel,
            total: jet.total,
            degats,
            critique: jet.critique,
            ca: ca ?? 0,
            phrase: `${pnj.label}${avant} attaque ${cible.label} avec ${attaque.name}${sape} : ${jet.total} (dé : ${jet.naturel})${verdict}`,
            action: attaque.name,
            types,
            parts: jet.parts,
            surLesDegats: true,
            // V4-197 : le compagnon protégé (Champ protecteur, Égide projetée) reste la cible du coup repris.
            ...(familierDuPj || allieProtege ? { cibleId: cible.id } : {}),
            ...(jet.etats.length > 0 ? { etats: jet.etats } : {}),
            ...(suite.length > 0 ? { suite, abri: bonusAbri } : {}),
          });
          faits.push(`${pnj.label}${avant} attaque ${cible.label} avec ${attaque.name}${sape} : ${jet.total} (dé : ${jet.naturel})${verdict}, ${degats} dégâts… ${cible.label} peut réagir.`);
          return true;
        }
        if (fenetre?.kind === "continue" && fenetre.names) {
          reactionAuxDegats = ` (${fenetre.names})`;
          degats = fenetre.degats;
        }
      }
      const ligneDuCoup =
        `${pnj.label}${avant} attaque ${cible.label} avec ${attaque.name}${sape} : ${jet.total} (dé : ${jet.naturel})${verdict}` +
        `${jet.critique ? " — critique" : jet.naturel === 1 ? " — échec critique" : ""}.` +
        (jet.touche ? ` Dégâts : ${degats}${types ? ` ${types}` : ""}${reactionAuxDegats}.${suites}${deviation ? deviation.phrase : ""}` : "");
      faits.push(
        jet.touche === null
          ? ligneDuCoup
          : direLeCoup(ligneDuCoup, {
              ...leCoup, degats, issue: jet.critique ? "critique" : jet.touche ? "reussite" : jet.naturel === 1 ? "fumble" : "echec",
              circonstances: [...enTir, ...(!jet.touche && ca !== null ? ceQuiArrete({ total: jet.total, ca, abri, fiche: ficheCible }) : [])],
            })
      );
      // V4-173 (Défense contre les attaques multiples) : touché par ce PNJ, le rôdeur lui impose le Désavantage à ses autres attaques ce tour.
      const defenseMulti = jet.touche && cible.id === pj.id ? await defenseMultiDuPj(pnj) : null;
      const pvAvantLeCoup = pv.get(cible.id) ?? 0;
      const etatsAvantLeCoup = clesDEtats(cible);
      // V4-247 (Armure d'Agathys) : touché au corps à corps tant qu'il lui reste des PV temporaires, le personnage rend des
      // dégâts à l'assaillant (ses PV temporaires de début de tour, moins ce qu'il a déjà subi ce tour).
      const pvTemporairesDuPj = Math.max(0, (pj.temp_hp ?? 0) - coupsSurPj.reduce((t, n) => t + n, 0));
      const represailles = jet.touche && cible.id === pj.id && attaque.melee && !attaque.ranged && pvTemporairesDuPj > 0 ? (ficheDuPj?.sheet.retaliation ?? []) : [];
      coupAuContactEnCours = attaque.melee && !attaque.ranged;
      if (jet.touche) await toucher(cible, degats, defenseMulti ? [...jet.etats, defenseMulti] : jet.etats, jet.typesPortes, jet.parts);
      for (const r of represailles) {
        await toucher(pnj, r.amount, [], [r.type]);
        faits.push(`${r.label} : ${pnj.label} subit ${r.amount} dégâts ${DAMAGE_TYPE_LABELS_FR[r.type] ?? r.type}.`);
      }
      coupAuContactEnCours = false;
      // V4-258 : ce que la touche d'une créature convoquée fait en plus ; ce que subit qui la touche ; sa riposte.
      if (attaque.melee) noterLeContact(pnj, cible);
      if (jet.touche && attaque.cavaliers) await suitesDeLaTouche(pnj, cible, attaque, etatsAvantLeCoup);
      if (jet.touche && attaque.melee && !attaque.ranged) await brulerQuiTouche(pnj, cible);
      if (blessures.size > 0) await jouerLesRipostes();
      if (jet.touche && (pv.get(pnj.id) ?? 0) <= 0 && convoques.some((x) => x.participantId === cible.id)) return false;
      // V4-176 : des dégâts sur une créature déjà En péril ouvrent son Moulinet (joué après ses attaques).
      if (jet.touche && pnj.entity_id && moulinets.has(pnj.entity_id) && moulinetDeclenche({ pvAvant: pvAvantLeCoup, pvMax: cible.hp_max ?? 0, degats })) moulinetsOuverts.add(pnj.id);
      // V4-142 : la touche qui empoigne sous condition de taille (Morsure du ver pourpre), avec sa source et son entrave.
      if (jet.touche) await priseALaTouchePourDe(pnj, cible, attaque.name, jet.etats);
      // V4-184 : le Drain de vie (âme-en-peine, spectre, golem d'argile) : le maximum de PV baisse d'autant que les dégâts subis.
      if (jet.touche) await drainerLeMaximum(pnj, cible, attaque.name, Math.max(0, pvAvantLeCoup - (pv.get(cible.id) ?? 0)), jet.parts);
      // V4-247 (Griffes du slaad) : la touche qui empêche de regagner des PV jusqu'au début du prochain tour de la source.
      if (jet.touche) bloquerLesSoins(pnj, cible, attaque.name);
      // V4-184 : la touche qui pétrifie en deux temps (Morsure pétrifiante de la cocatrice) : sa sauvegarde, tenue comme un regard.
      if (jet.touche && (await petrificationApresLaTouche(pnj, cible, attaque.name))) return true;
      // V4-184 : la Morsure du lycanthrope qui maudit le personnage.
      if (jet.touche) await maledictionApresLaTouche(pnj, cible, attaque.name);
      // V4-119 : la botte de son arme, s'il a le trait Maîtrise des armes (choix de l'auteur), comme le personnage.
      if (jet.touche !== null) faits.push(...(await jouerBotte(pnj, cible, attaque, jet.touche)));
      avant = "";
      // V4-109 (esquisse A) : touché au contact, le personnage peut rendre le coup (Représailles) ; le tour attend.
      if (!sansFenetre && jet.touche && degats > 0 && cible.id === pj.id && attaque.melee && (pv.get(pj.id) ?? 0) > 0) {
        const offre = await reactionOfferteAuPj(pnj, "damaged");
        if (offre) {
          const suite = attaques.slice(i + 1).map((a) => a.name);
          pause = {
            combatId: combat.id,
            pnjParticipantId: pnj.id,
            ...(avantLePjSeulement ? { avantLePj: true } : {}),
            naturel: 0,
            total: 0,
            degats: 0,
            critique: false,
            ca: 0,
            phrase: "",
            types: "",
            reactionPj: { kind: "represailles", regle: offre.regle, label: offre.label },
            cibleId: pj.id,
            ...(suite.length > 0 ? { suite, abri: bonusAbri } : {}),
          };
          faits.push(`${pj.label} peut rendre le coup à ${pnj.label} (${offre.label}).`);
          return true;
        }
      }
      // V4-197 (Revitalisation, choix de l'auteur : proposée) : un compagnon vient de tomber à 0 PV ; le personnage
      // peut le rattraper (sa Réaction, une ressource de sa fiche) ; le tour attend sa réponse.
      if (!sansFenetre && jet.touche && cible.id !== pj.id && cible.is_ally && pj.entity_id && (pv.get(cible.id) ?? 0) <= 0 && (pv.get(pj.id) ?? 0) > 0) {
        const pjAJour = { ...pj, hp_current: pv.get(pj.id) ?? pj.hp_current, ...(at[pj.id] ? { pos_x: at[pj.id]!.x, pos_y: at[pj.id]!.y } : {}) };
        const tombee = { ...cible, hp_current: 0, ...(at[cible.id] ? { pos_x: at[cible.id]!.x, pos_y: at[cible.id]!.y } : {}) };
        const [qui] = await rattrapeursPossibles(supabase, { tombee, participants: [pjAJour, tombee], round: combat.round, campaignId: params.campaignId, locale: params.locale ?? "fr", pcEntityIds: [pj.entity_id] });
        if (qui) {
          const suite = attaques.slice(i + 1).map((a) => a.name);
          pause = {
            combatId: combat.id,
            pnjParticipantId: pnj.id,
            ...(avantLePjSeulement ? { avantLePj: true } : {}),
            naturel: 0,
            total: 0,
            degats: 0,
            critique: false,
            ca: 0,
            phrase: "",
            types: "",
            reactionPj: { kind: "rattrapage", regle: qui.ruleKey, label: qui.label, pv: qui.pv },
            cibleId: cible.id,
            ...(suite.length > 0 ? { suite, abri: bonusAbri } : {}),
          };
          faits.push(`${pj.label} peut rattraper ${cible.label} (${qui.label}).`);
          return true;
        }
      }
    }
    await seReplierParTeleport(pnj);
    return false;
  };
  // --- V4-258 : les pouvoirs des créatures convoquées, au tour des PNJ (fonctions pures : `pouvoirsDuConvoque.ts`) ---
  /** Sans plan, qui s'est battu au corps à corps avec qui pendant ce tour (les deux sens) : la seule trace d'un voisinage. */
  const contacts = new Map<string, Set<string>>();
  const noterLeContact = (a: CombatParticipantRow, b: CombatParticipantRow) => {
    contacts.set(a.id, new Set([...(contacts.get(a.id) ?? []), b.id]));
    contacts.set(b.id, new Set([...(contacts.get(b.id) ?? []), a.id]));
  };
  /** Sans plan, cette ligne est-elle tout près de la créature convoquée : sa cible au corps à corps, ou qui l'a combattue de près ce tour. */
  const presDuConvoque = (x: ConvoqueEnScene, l: CombatParticipantRow): boolean =>
    contacts.get(x.participantId)?.has(l.id) === true || (x.ordre?.cibleId === l.id && x.attaques[0]?.melee === true);
  /** Qui a blessé une créature qui riposte, en attendant sa réaction : le dernier coup reçu. */
  const blessures = new Map<string, { auteurId: string; auContact: boolean }>();
  const noterLaBlessure = (id: string) => {
    if (auteurDuCoup && auteurDuCoup.id !== id && convoques.some((x) => x.participantId === id && x.riposte)) blessures.set(id, { auteurId: auteurDuCoup.id, auContact: coupAuContactEnCours });
  };
  /** Un geste d'une créature hors de son tour : les coups sont les siens, puis ceux de qui jouait reprennent. */
  const auNomDe = async <T>(l: CombatParticipantRow, geste: () => Promise<T>): Promise<T> => {
    const avant = { auteur: auteurDuCoup, contact: coupAuContactEnCours };
    auteurDuCoup = l;
    coupAuContactEnCours = false;
    try {
      return await geste();
    } finally {
      auteurDuCoup = avant.auteur;
      coupAuContactEnCours = avant.contact;
    }
  };
  /** Sa réaction à qui la blesse : au contact, elle rend le coup ; sinon, sur le plan, elle avance vers lui de sa part de Vitesse. */
  const jouerLesRipostes = async () => {
    for (const [id, b] of [...blessures]) {
      blessures.delete(id);
      const x = convoques.find((y) => y.participantId === id);
      const l = lignes.find((y) => y.id === id);
      const auteur = lignes.find((y) => y.id === b.auteurId);
      if (!x?.riposte || !l || !auteur || auteur.is_ally === l.is_ally || (pv.get(auteur.id) ?? 0) <= 0 || !reactionLibreDe(l)) continue;
      const { nom, attaque, part } = x.riposte;
      const arme = x.attaques.find((a) => nomSansMention(a.name) === nomSansMention(attaque));
      if (contactEntre(l, auteur) ?? b.auContact) {
        if (!arme) continue;
        await reagirEntrePnj(l);
        faits.push(`${l.label} réagit (${nom}) et frappe ${auteur.label} en retour.`);
        await auNomDe(l, () => frapper(l, auteur, [arme], "", 0, true));
      } else if (surLePlanPnj(l) && at[auteur.id]) {
        const pas = await avancerVers(l, x, auteur, part);
        if (!pas) continue;
        await reagirEntrePnj(l);
        faits.push(`${l.label} réagit (${nom}) et se rapproche ${deNom(auteur.label)} (${metresFr(pas.metres)}).`);
      }
    }
  };
  /** Le pas d'une créature convoquée vers une ligne sur le plan, écrit ; `null` : elle n'a pas bougé. */
  const avancerVers = async (l: CombatParticipantRow, x: ConvoqueEnScene, vers: CombatParticipantRow, part = 1): Promise<{ metres: number; contact: boolean } | null> => {
    if (!plan || !x.vitesse || !at[l.id] || !at[vers.id]) return null;
    const pas = allerVers(plan, at, l.id, vers.id, vitesseDuPnj(l, x.vitesse.metres) * part, { ...(x.vitesse.vol ? { vole: true } : {}) }, await terrainDuPnj(l));
    if (!pas || pas.metres <= 0) return null;
    await deplacer(l, pas.point);
    return { metres: pas.metres, contact: contactEntre(l, vers) === true };
  };
  /** Qui vient de toucher au corps à corps une créature qui brûle à la touche. Les effets du combat sont déjà lus (`frapper`). */
  const brulerQuiTouche = async (pnj: CombatParticipantRow, cible: CombatParticipantRow) => {
    for (const { zone, coup } of coupsALaTouche(effetsDuCombatLus ?? [], porteurDeLaLigne(cible, pcIdsDesZones))) {
      const issue = resoudreCoup(coup, null, serverRng);
      if (!issue.degats) continue;
      const { amount, damage_type } = issue.degats;
      await auNomDe(cible, () => toucher(pnj, amount, [], [damage_type]));
      faits.push(`${zone.label} : ${pnj.label} subit ${amount} dégâts ${DAMAGE_TYPE_LABELS_FR[damage_type] ?? damage_type}.`);
    }
  };
  /** Les téléportations qu'une touche a données ce tour : la créature s'en sert, ses coups portés, pour se mettre à l'écart. */
  const teleportsGagnes = new Map<string, { nom: string; metres: number }>();
  /** `play.riders` : l'état jusqu'à la fin du prochain tour de la cible, les PV temporaires à qui en a le plus besoin, la téléportation. */
  const suitesDeLaTouche = async (pnj: CombatParticipantRow, cible: CombatParticipantRow, attaque: NpcAttack, etatsAvant: readonly string[]) => {
    const nom = nomSansMention(attaque.name);
    const immunites = cible.entity_id ? (statblocks.get(cible.entity_id)?.defenses?.condition_immunities ?? []) : [];
    const poses = (pv.get(cible.id) ?? 0) > 0 ? etatsDesCavaliers(attaque.cavaliers!, etatsAvant).filter((e) => !immuniseALEtat(immunites, e)) : [];
    if (poses.length > 0) {
      await toucher(cible, 0, poses);
      const estPj = cible.id === pj.id && pj.entity_id !== null;
      const effet = tenueDuCavalier({ nom, etats: poses, porteur: porteurDeLaLigne(cible, pcIdsDesZones), cibleId: cible.id, attaquantId: pnj.id, round: combat.round, aSonTour: false });
      await ecrireLaTenue(supabase, { campaignId: params.campaignId, callerIsGm: true, ligne: cible, estPj, effet });
      faits.push(`${nom} : ${cible.label} est ${poses.map((e) => etatFr(e)).join(" et ")} jusqu'à la fin de son prochain tour.`);
    }
    for (const c of attaque.cavaliers!) {
      if (c.kind === "teleport") teleportsGagnes.set(pnj.id, { nom, metres: c.metres });
      if (c.kind !== "temp_hp") continue;
      const montant = lancerDes(c, serverRng);
      const candidats = lignes
        .filter((l) => campDe(l) === campDe(pnj) && !estObjetDeSort(l))
        .map((l) => ({ id: l.id, label: l.label, pv: pv.get(l.id) ?? 0, pvMax: l.hp_max ?? 1, temp: l.temp_hp ?? 0, distance: at[l.id] && at[cible.id] ? distance(at[l.id]!, at[cible.id]!) : contactEntre(l, cible) === true ? CONTACT_METRES : null }));
      const recoit = beneficiaireDesPvTemporaires(candidats, pnj.id, c.metres, montant);
      if (!recoit) continue;
      effets.push({ action: "temp_hp", who: `participant:${recoit.id}`, amount: montant });
      faits.push(`${nom} : ${recoit.label} reçoit ${montant} PV temporaires.`);
    }
  };
  /** Blessée à moitié ou plus, elle use de la téléportation gagnée pour s'éloigner de ses ennemis ; sinon elle reste au contact. */
  const seReplierParTeleport = async (pnj: CombatParticipantRow) => {
    const t = teleportsGagnes.get(pnj.id);
    teleportsGagnes.delete(pnj.id);
    const vivant = pv.get(pnj.id) ?? 0;
    if (!t || !plan || !surLePlanPnj(pnj) || vivant <= 0 || vivant > (pnj.hp_max ?? vivant) / 2) return;
    const ennemis = lignes.filter((l) => campDe(l) !== campDe(pnj) && auCombat(l) && !estObjetDeSort(l) && at[l.id]).map((l) => at[l.id]!);
    const point = arriveeDansLaPiece({ plan, at, moiId: pnj.id, porteeM: t.metres, vise: { loinDe: ennemis } });
    if (!point) return;
    const franchi = await franchirParTeleport(pnj, at[pnj.id]!, point);
    if (franchi) faits.push(franchi.phrase);
    if (franchi && !franchi.reussi) return;
    const metres = distance(at[pnj.id]!, point);
    await deplacer(pnj, point);
    faits.push(`${pnj.label} se téléporte à l'écart (${t.nom}, ${metresFr(metres)}).`);
  };
  /**
   * Une créature convoquée vient de tomber à 0 PV : ce qui frappe à sa chute (`vanish`), une fois, autour d'elle.
   * L'effet est retiré d'abord : la fin de ce tour, qui écrit ses dégâts, ne le rejoue pas. Coût (QUOTAS) : la lecture
   * partagée des effets du combat, un retrait par explosion.
   */
  const tombesVus = new Set<string>();
  const eclatsDesTombes = async () => {
    for (const x of convoques) {
      const l = lignes.find((y) => y.id === x.participantId);
      if (!l || (pv.get(l.id) ?? 0) > 0 || tombesVus.has(l.id)) continue;
      tombesVus.add(l.id);
      effetsDuCombatLus ??= await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIdsDesZones, callerIsGm: true });
      const cle = porteurDeLaLigne(l, pcIdsDesZones);
      const siens = effetsDuCombatLus.filter((e) => e.bearer === cle && e.zone?.hits?.some((h) => h.when.includes("vanish")));
      if (siens.length === 0) continue;
      for (const e of siens) await deleteFeatureEffect(supabase, e.instanceId);
      effetsDuCombatLus = effetsDuCombatLus.filter((e) => !siens.includes(e));
      const { campDe: campsDesZones } = zonesDesLignes(siens, lignes, pcIdsDesZones);
      const autour = zonesDuPorteurADistance(siens, cle);
      faits.push(`${l.label} tombe : ${[...new Set(siens.map((e) => e.label))].join(", ")}.`);
      await auNomDe(l, async () => {
        for (const v of lignes) {
          if (v.id === l.id || estObjetDeSort(v) || (pv.get(v.id) ?? 0) <= 0) continue;
          const pos = at[l.id] && at[v.id] ? pointADistance(distance(at[l.id]!, at[v.id]!)) : presDuConvoque(x, v) ? pointADistance(0) : null;
          const dus = coupsDuMoment({ zones: autour, creature: { id: porteurDeLaLigne(v, pcIdsDesZones), team: campDeLaLigne(v, pcIdsDesZones), pos }, moment: "vanish", campDe: campsDesZones, dejaFrappe: () => false });
          faits.push(...(await subirLesCoups(v, dus, (zone) => `${v.label} est pris par ${zone}`)));
        }
      });
    }
  };
  /**
   * V4-109 (A10) — des dégâts sur une ligne. Le personnage qui tomberait à 0 PV voit sa règle de chute
   * (Acharnement) tranchée ICI, coup par coup, pour que la suite du tour des PNJ le sache debout ; la
   * décision part avec l'effet (`at_zero`), que le cœur commun suit sans trancher deux fois.
   */
  let chuteDuPj: Awaited<ReturnType<typeof reglesDeChute>>[string] | null | undefined;
  /**
   * V4-167 — les défenses du personnage aux dégâts (Rage, Protégé de dame Nature), avec ce que donnent les zones
   * où il se tient (Sanctuaire de dame Nature). Lues au premier coup typé qui le touche, une fois par tour.
   */
  let defensesDuPjLues: DamageDefenses | null | undefined;
  const defensesDuPj = async (): Promise<DamageDefenses | null> => {
    if (defensesDuPjLues !== undefined) return defensesDuPjLues;
    if (!pj.entity_id) return (defensesDuPjLues = null);
    ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
    if (!ficheDuPj) return (defensesDuPjLues = null);
    // Les zones où il se tient (Sanctuaire de dame Nature) : rien n'est lu sans objet de sort sur le plan.
    const deZones = await effetsDesZonesPour(supabase, { campaignId: params.campaignId, lignes, pcEntityIds: new Set([pj.entity_id]), cible: pj, callerIsGm: true });
    const fiche = deZones.length > 0 ? ((await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr", { receivedAuras: deZones })) ?? ficheDuPj) : ficheDuPj;
    // V4-188 : plongé, il résiste au feu (tout ce qui est sous l'eau).
    const plonge = scene.sousLEau?.[pj.entity_id] !== undefined || etatsDe(pj).includes(MARQUE_SOUS_L_EAU);
    // V4-195 (Résistance, le sort mineur) : le dé de réduction, lancé une fois pour ce tour du PNJ.
    return (defensesDuPjLues = defensesAvecReductions(defensesSousLEau(fiche.sheet.damageDefenses ?? undefined, plonge), fiche.sheet.damageReduction, serverRng) ?? null);
  };
  /** V4-197 : les défenses d'un compagnon, de sa fiche allégée et des auras du personnage ; lues une fois par tour. */
  const defensesDesCompagnons = new Map<string, DamageDefenses | undefined>();
  const defensesDuCompagnon = async (l: CombatParticipantRow): Promise<DamageDefenses | undefined> => {
    if (defensesDesCompagnons.has(l.id)) return defensesDesCompagnons.get(l.id);
    const d = l.entity_id ? statblocks.get(l.entity_id)?.defenses : undefined;
    const base = d ? defensesFromStatBlock(d) : undefined;
    if (pj.entity_id) ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
    const deLAura = ficheDuPj ? defensesDesAurasDuPjPour(ficheDuPj, pj, l) : [];
    const avecAura = deLAura.length > 0 ? defensesAvecLesZones(base, deLAura) : base;
    const lues: DamageDefenses | undefined = avecAura ? { resist: [...avecAura.resist], vulnerable: [...avecAura.vulnerable], immune: [...avecAura.immune] } : undefined;
    defensesDesCompagnons.set(l.id, lues);
    return lues;
  };
  /** V4-114 : le PNJ qui agit, auteur des coups portés (les fins « du camp de la source », Suggestion). */
  let auteurDuCoup: CombatParticipantRow | null = null;
  /** V4-189 : le coup en cours est une attaque au corps à corps (un PNJ qui veut arrêter sans tuer peut assommer). */
  let coupAuContactEnCours = false;
  /** V4-189 : le personnage, assommé ce tour par un PNJ qui voulait l'arrêter : à 1 PV, sans connaissance, il a perdu. */
  let pjAssomme = false;
  /** V4-197 (Égide arcanique) : les points de la garde magique du personnage, lus au premier coup qu'il prend. */
  let reservoirDuPj: number | undefined;
  /** V4-197 (Égide projetée) : la ligne de l'allié dont le coup repris passe d'abord sur la garde du personnage. */
  let gardeProjeteeSur: string | null = null;
  let gardeDuCoup: string | null = null;
  const coupPorte = async (
    id: string,
    brut: number,
    types: readonly string[] = [],
    /** V4-167 : les parts typées d'un coup (une arme et du feu) : chacune suit sa défense. */
    parts?: readonly PartDeDegats[],
  ): Promise<Extract<ResolvedEffect, { action: "deal_damage" }>> => {
    // V4-167 : sur le personnage, des dégâts typés suivent ses Résistances, Immunités et Vulnérabilités.
    let degats = brut;
    if (id === pj.id && brut > 0 && (types.length > 0 || (parts?.length ?? 0) > 0)) {
      const defenses = (await defensesDuPj()) ?? undefined;
      const parParts = parts && parts.length > 0 ? degatsParPartsSelonLesDefenses(brut, parts, defenses) : null;
      const unSeul = parParts ? null : degatsSelonLesDefenses(brut, types, defenses);
      const raisons = parParts ? parParts.reasons.map((r) => r.reason) : unSeul?.reason ? [unSeul.reason] : [];
      // V4-195 : la réduction d'un dé ne joue qu'une fois par tour (Résistance) : le premier coup réduit l'use.
      const typesDuCoup = parParts ? (parts ?? []).map((p) => p.type) : types;
      if (defensesDuPjLues && defenses?.reduction?.some((r) => typesDuCoup.some((t) => t.toLowerCase() === r.type))) defensesDuPjLues = { ...defensesDuPjLues, reduction: [] };
      if (raisons.length > 0) {
        degats = parParts ? parParts.amount : unSeul!.amount;
        // V4-195 : « réduit » (Résistance, le sort mineur) : les dégâts diminués d'un dé.
        const dit = (r: string) => (r === "resist" ? "résiste" : r === "immune" ? "est immunisé·e" : r === "reduced" ? "réduit d'un dé les dégâts" : "est vulnérable");
        const quoi = parParts ? parParts.reasons.map((r) => `${dit(r.reason)}${r.reason === "reduced" ? "" : " aux dégâts"} ${DAMAGE_TYPE_LABELS_FR[r.type] ?? r.type}`).join(", ") : dit(raisons[0]!);
        faits.push(`${pj.label} ${quoi} : ${degats} dégâts au lieu de ${brut}.`);
      }
    }
    // V4-197 : un compagnon (allié du personnage) suit aussi ses Résistances, Immunités et Vulnérabilités, et celles
    // que lui donnent les auras du personnage (Aura de garde).
    const allie = id !== pj.id && brut > 0 && (types.length > 0 || (parts?.length ?? 0) > 0) ? lignes.find((l) => l.id === id && l.is_ally) : undefined;
    if (allie) {
      const defenses = await defensesDuCompagnon(allie);
      if (defenses) {
        const parParts = parts && parts.length > 0 ? degatsParPartsSelonLesDefenses(brut, parts, defenses) : null;
        const unSeul = parParts ? null : degatsSelonLesDefenses(brut, types, defenses);
        const raisons = parParts ? parParts.reasons.map((r) => r.reason) : unSeul?.reason ? [unSeul.reason] : [];
        if (raisons.length > 0) {
          degats = parParts ? parParts.amount : unSeul!.amount;
          const dit = (r: string) => (r === "resist" ? "résiste" : r === "immune" ? "est immunisé·e" : r === "reduced" ? "réduit d'un dé les dégâts" : "est vulnérable");
          faits.push(`${allie.label} ${dit(raisons[0]!)} : ${degats} dégâts au lieu de ${brut}.`);
        }
      }
    }
    // V4-197 (Bastion de loi) : un compagnon dépense d'office le jeton qui réduit ses dégâts, un usage par coup.
    let jetonDepense = false;
    const protege = id !== pj.id && degats > 0 ? lignes.find((l) => l.id === id && l.is_ally) : undefined;
    const jetons = protege ? (effetsDesLignes.get(protege.id) ?? []).filter((e) => e.tokenGrants !== null && e.tokenUsesLeft > 0) : [];
    if (protege && jetons.length > 0 && pj.entity_id) {
      ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
      const regles = ficheDuPj?.sheet.features ?? [];
      const porteurs = [`participant:${protege.id}`, ...(protege.entity_id ? [protege.entity_id] : [])];
      const r = reductionParJeton(jetons, porteurs, degats, (cle, act) => regles.find((f) => f.key === cle)?.activation?.activations.find((a) => a.id === act), serverRng);
      if (r) {
        await consumeGrantedToken(supabase, jetons, { instanceId: r.instanceId, bearer: r.bearer });
        effetsDesLignes.set(protege.id, (effetsDesLignes.get(protege.id) ?? []).flatMap((e) => (e.instanceId !== r.instanceId || e.tokenUnlimited ? [e] : e.tokenUsesLeft > 1 ? [{ ...e, tokenUsesLeft: e.tokenUsesLeft - 1 }] : [])));
        faits.push(`${protege.label} dépense un dé de ${r.label} : ${degats - r.reduction} dégâts au lieu de ${degats}.`);
        degats -= r.reduction;
        jetonDepense = true;
      }
    }
    // V4-197 (Égide arcanique) : la garde magique du personnage prend les coups d'abord. L'application (`turn.ts`) les
    // retire de ses points ; ici, seulement ce qui passe sur ses PV, que le tour suit.
    let surSesPv = degats;
    const projetee = id !== pj.id && id === gardeProjeteeSur;
    if ((id === pj.id || projetee) && degats > 0 && pj.entity_id) {
      reservoirDuPj ??= reservoirDesUsages((await getEntityRuntimeState(supabase, pj.entity_id, params.campaignId)).resources)?.restant ?? 0;
      const pris = Math.min(reservoirDuPj, degats);
      if (pris > 0) {
        reservoirDuPj -= pris;
        surSesPv -= pris;
        faits.push(`${LIBELLE_RESERVOIR} de ${pj.label} prend ${pris} dégâts${projetee ? ` à la place de ${lignes.find((l) => l.id === id)?.label ?? "son allié"}` : ""}${surSesPv > 0 ? ` ; ${surSesPv} passent` : ""}.`);
      }
    }
    const avant = pv.get(id) ?? 0;
    const apres = Math.max(0, avant - surSesPv);
    if (degats > 0) noterLaBlessure(id);
    const effet: Extract<ResolvedEffect, { action: "deal_damage" }> = { action: "deal_damage", who: `participant:${id}`, amount: degats, ...(auteurDuCoup ? { by: `participant:${auteurDuCoup.id}` } : {}), ...(jetonDepense ? { token_spent: true as const } : {}), ...(projetee && gardeDuCoup ? { absorbed_by: { who: `participant:${pj.id}`, key: gardeDuCoup } } : {}) };
    // V4-189 (SRD 5.2.1, « Assommer une créature ») : qui veut arrêter sans tuer (ADR 0122, but « arreter ») assomme le
    // personnage d'un coup au corps à corps qui l'aurait mis à 0 PV : 1 PV et Inconscient, sauf tué sur le coup.
    const butDeLAuteur = auteurDuCoup?.entity_id ? esprits.get(auteurDuCoup.entity_id)?.but : undefined;
    if (id === pj.id && avant > 0 && apres === 0 && coupAuContactEnCours && butDeLAuteur === "arreter" && surSesPv - avant < (pj.hp_max ?? Number.POSITIVE_INFINITY)) {
      pv.set(id, ASSOMMER.pv);
      pjAssomme = true;
      faits.push(`${auteurDuCoup!.label} assomme ${pj.label} au lieu de lui porter le coup fatal : ${ASSOMMER.pv} PV, sans connaissance.`);
      return { ...effet, knock_out: true };
    }
    if (id === pj.id && avant > 0 && apres === 0 && pj.entity_id) {
      if (chuteDuPj === undefined) {
        chuteDuPj = (await reglesDeChute(supabase, { keys: [`participant:${pj.id}`], participants: lignes, pcEntityIds: new Set([pj.entity_id]), campaignId: params.campaignId, locale: params.locale ?? "fr" }))[`participant:${pj.id}`] ?? null;
      }
      // Tué sur le coup (les dégâts restants atteignent les PV max) : aucune règle ne joue.
      if (chuteDuPj && surSesPv - avant < (pj.hp_max ?? Number.POSITIVE_INFINITY)) {
        const d20 = chuteDuPj.sauvegarde?.d20s[0];
        const decision = decisionDeChute(chuteDuPj.op, {
          label: chuteDuPj.label,
          qui: chuteDuPj.nom,
          degats: surSesPv,
          critique: false,
          types: [],
          ...(chuteDuPj.ressource ? { ressource: chuteDuPj.ressource } : {}),
          ...(chuteDuPj.sauvegarde && d20 !== undefined ? { sauvegarde: { d20, bonus: chuteDuPj.sauvegarde.bonus } } : {}),
          ...(chuteDuPj.pv !== undefined ? { pv: chuteDuPj.pv } : {}),
        });
        if (decision.depense && chuteDuPj.ressource) chuteDuPj = { ...chuteDuPj, ressource: { ...chuteDuPj.ressource, disponible: false } };
        if (decision.jet && chuteDuPj.sauvegarde) chuteDuPj = { ...chuteDuPj, sauvegarde: { ...chuteDuPj.sauvegarde, d20s: chuteDuPj.sauvegarde.d20s.slice(1) } };
        if (decision.fait) faits.push(decision.fait);
        pv.set(id, decision.reste ? (chuteDuPj.pv ?? 1) : 0);
        return {
          ...effet,
          at_zero: {
            stays: decision.reste,
            text: decision.fait,
            depense: decision.depense,
            ...(chuteDuPj.pv !== undefined ? { pv: chuteDuPj.pv } : {}),
            // V4-138 : le Présent des sauveurs se paie sur la fiche de l'occultiste.
            ...(decision.depense && chuteDuPj.ressource?.entityId ? { depensePar: chuteDuPj.ressource.entityId } : {}),
          },
        };
      }
    }
    pv.set(id, apres);
    return effet;
  };
  /**
   * V4-149 (D5) — les zones qui durent autour d'une ligne (le Nimbe sacré d'un paladin) : sur le plan, à leurs places
   * (les jetons tels que ce tour les a déplacés) ; sans plan, les zones qui suivent le personnage, lues à la distance
   * de la zone de combat de la ligne (`zonesDuPorteurADistance`). Coût (QUOTAS) : les effets du combat, une lecture
   * partagée par tout le tour des PNJ (`effetsDuCombatLus`), puis rien.
   */
  const pcIdsDesZones = new Set(pj.entity_id ? [pj.entity_id] : []);
  const zonesAutourDe = async (ligne: CombatParticipantRow): Promise<{ zones: ZonePosee[]; pos: Point | null; campDe: (id: string) => string | null }> => {
    effetsDuCombatLus ??= await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIdsDesZones, callerIsGm: true });
    const avecZone = effetsDuCombatLus.filter((e) => e.zone !== undefined);
    if (avecZone.length === 0) return { zones: [], pos: null, campDe: () => null };
    if (surLePlanPnj(ligne)) {
      // Les places et les états de ce tour (un paladin tombé Neutralisé éteint son Nimbe).
      const placees = lignes.map((l) => ({ ...l, conditions: etatsActuels(l), ...(at[l.id] ? { pos_x: at[l.id]!.x, pos_y: at[l.id]!.y } : {}) }));
      const lu = zonesDesLignes(avecZone, placees, pcIdsDesZones);
      return { zones: lu.zones, pos: at[ligne.id]!, campDe: lu.campDe };
    }
    const metres = distanceDeZone(ligne.entity_id ? (zones.get(ligne.entity_id) ?? null) : null);
    if (metres === null || !pj.entity_id) return { zones: [], pos: null, campDe: () => null };
    const duPj = zonesAllumees(zonesDuPorteurADistance(avecZone, pj.entity_id), () => etatsActuels(pj), definitions);
    return { zones: duPj, pos: pointADistance(metres), campDe: zonesDesLignes(avecZone, lignes, pcIdsDesZones).campDe };
  };
  /**
   * V4-247 (Cercle de pouvoir) — contre cette source magique, une sauvegarde réussie pour moitié n'inflige-t-elle rien
   * à cette ligne ? Sa fiche (le personnage qui porte le sort), puis les zones où elle se tient (un allié dans
   * l'émanation). Coût (QUOTAS) : la lecture partagée des effets du combat (`zonesAutourDe`), puis rien.
   */
  const reussiteSansDegatsDe = async (ligne: CombatParticipantRow, source: SourceDeSauvegarde): Promise<boolean> => {
    const faits = faitsDeSauvegarde(source, etatsActuels(ligne), definitions);
    if (ligne.id === pj.id && ficheDuPj && reussiteSansDegatsEnSituation(ficheDuPj.sheet.situationalModifiers, faits)) return true;
    const autour = await zonesAutourDe(ligne);
    if (!autour.pos || autour.zones.length === 0) return false;
    const creature = { id: porteurDeLaLigne(ligne, pcIdsDesZones), team: campDeLaLigne(ligne, pcIdsDesZones), pos: autour.pos };
    return modificateursDesZones(autour.zones, creature, autour.campDe).some((z) => reussiteSansDegatsEnSituation(z.modifiers, faits));
  };
  /**
   * V4-195 (Toile d'araignée) — le feu d'un PNJ sur les toiles du plan, ou l'extinction de ses feux au début de son
   * tour : les marques s'écrivent sur l'objet du sort, et la mémoire du tour les reprend (qui commence son tour plus
   * loin dans ce passage brûle aussi). Rien sans objet de sort posé ; une panne se dit à la console.
   */
  const lignesPlacees = () => lignes.map((l) => ({ ...l, conditions: etatsActuels(l) as unknown as Json, ...(at[l.id] ? { pos_x: at[l.id]!.x, pos_y: at[l.id]!.y } : {}) }));
  const reprendreLesEtats = (etats: ReadonlyMap<string, string[]>) => {
    if (etats.size > 0) lignes = lignes.map((l) => (etats.has(l.id) ? { ...l, conditions: etats.get(l.id)! as unknown as Json } : l));
  };
  const feuDuPnjSurLesToiles = async (pnj: CombatParticipantRow, auFeu: ((pt: Point) => boolean) | null): Promise<string[]> => {
    if (!auFeu || !lignes.some((l) => estObjetDeSort(l))) return [];
    try {
      const feu = await exposerLesToilesAuFeu(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes: lignesPlacees(), pcEntityIds: pcIdsDesZones, callerIsGm: true, exposant: pnj.id, auFeu });
      reprendreLesEtats(feu.etats);
      return feu.phrases.map((x) => `${x}.`);
    } catch (err) {
      console.error("V4-195 : toile non enflammée par un PNJ", pnj.id, err);
      return [];
    }
  };
  const feuxEteintsDuPnj = async (pnj: CombatParticipantRow): Promise<string[]> => {
    if (!lignes.some((l) => estObjetDeSort(l))) return [];
    try {
      const fin = await eteindreLesFeuxDe(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes: lignesPlacees(), pcEntityIds: pcIdsDesZones, callerIsGm: true, ligneId: pnj.id, finir: false });
      reprendreLesEtats(fin.etats);
      return fin.phrases.map((x) => `${x}.`);
    } catch (err) {
      console.error("V4-195 : feux d'un PNJ non éteints", pnj.id, err);
      return [];
    }
  };
  /** V4-149 (E7) — la ligne est-elle en plein soleil par une zone (l'aura du Nimbe sacré) ? */
  const auSoleilDUneZone = async (ligne: CombatParticipantRow): Promise<boolean> => {
    const z = await zonesAutourDe(ligne);
    return enPleinSoleilDansLesZones(z.zones, z.pos);
  };
  /**
   * V4-149 (E7) — la Sensibilité au soleil d'un PNJ sur ses tests (se dégager, se cacher) : le désavantage en plein
   * soleil, dehors de jour ou dans le Nimbe sacré. Rien n'est lu si ses traits ne disent rien du soleil.
   */
  const soleilSurSesTests = async (pnj: CombatParticipantRow): Promise<Avantage> => {
    const traits = pnj.entity_id ? modificateursDesTraits(statblocks.get(pnj.entity_id)?.traits) : [];
    if (!litLeSoleil(traits, ["check"])) return "normal";
    return testAuSoleil(traits, (await enPleinSoleil()) || (await auSoleilDUneZone(pnj))).avantage;
  };
  /**
   * V4-192 (D11) — au début du tour d'un PNJ en solo, ce que ses effets lui font à chaque tour (dégâts, soins, PV
   * temporaires, dés du serveur), puis ses sauvegardes refaites à ce moment (`repeat_save.on: turn_start`).
   * Coût (QUOTAS) : les effets du combat, lus une fois pour tout le tour des PNJ (`effetsDuCombatLus`) ; une
   * lecture de plus seulement pour une sauvegarde à refaire.
   */
  const periodiquesAuDebutDuTour = async (pnj: CombatParticipantRow): Promise<string[]> => {
    effetsDuCombatLus ??= await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIdsDesZones, callerIsGm: true });
    const cle = porteurDeLaLigne(pnj, pcIdsDesZones);
    const dits: string[] = [];
    // V4-195 (Tempête de neige) : dans une zone qui éteint les flammes, l'effet En feu tombe avant de brûler.
    if (effetsDuCombatLus.some((e) => e.bearer === cle && ((estFeuGregeois(e.ruleKey) && e.effectId === EN_FEU) || e.tags?.includes("open_flame")))) {
      const autour = await zonesAutourDe(pnj);
      const eteints = feuxEteintsParLesZones(effetsDuCombatLus, cle, autour.zones, autour.pos);
      if (eteints) {
        for (const id of eteints.instanceIds) await deleteFeatureEffect(supabase, id);
        effetsDuCombatLus = effetsDuCombatLus.filter((e) => !eteints.instanceIds.includes(e.instanceId));
        dits.push(`${eteints.zone} éteint les flammes de ${pnj.label}.`);
      }
    }
    for (const du of periodiquesDuMoment(effetsDuCombatLus, cle, "turn_start")) {
      if ((pv.get(pnj.id) ?? 0) <= 0) break;
      const lu = effetDuPeriodique(du, `participant:${pnj.id}`, serverRng);
      if (lu.effet.action === "deal_damage") await toucher(pnj, lu.montant, [], lu.effet.damage_type ? [lu.effet.damage_type] : []);
      else if (lu.effet.action === "heal" && soinsEmpeches(pnj)) {
        dits.push(`${du.label} : ${phraseDeSoinBloque(pnj.label)}`);
        continue;
      } else if (lu.effet.action === "heal") {
        pv.set(pnj.id, Math.min(pnj.hp_max ?? Number.MAX_SAFE_INTEGER, (pv.get(pnj.id) ?? 0) + lu.montant));
        effets.push(lu.effet);
      } else effets.push(lu.effet);
      dits.push(`${pnj.label} (${du.label}) : ${lu.phrase}.`);
    }
    if ((pv.get(pnj.id) ?? 0) > 0 && effetsDuCombatLus.some((e) => e.bearer === cle && e.repeatSave?.on === "turn_start")) {
      const jets = await rollRepeatSavesAtTurnEnd(supabase, { campaignId: params.campaignId, combatId: combat.id, ending: pnj, actorUserId: params.callerId, quand: "turn_start" });
      for (const j of jets) {
        // V4-195 (Malédiction) : un JS qui ne finit rien ; raté, le PNJ perd son action ce tour.
        if (j.retenu) actionsPerdues.add(pnj.id);
        dits.push(j.suite && !j.suite.includes("l'effet prend fin") ? `${pnj.label} (${j.label}) : sauvegarde ${j.suite}.` : j.passed ? `${pnj.label} se libère de ${j.label} (sauvegarde réussie).` : `${pnj.label} reste sous l'effet de ${j.label} (sauvegarde ratée).`);
      }
    }
    return dits;
  };
  /**
   * V4-193 (Cercle magique) — un PNJ qui se téléporte à travers une barrière par type : une sauvegarde de Charisme
   * par barrière, dés du serveur (règle 8). `null` : aucune barrière franchie.
   */
  const franchirParTeleport = async (pnj: CombatParticipantRow, de: Point, vers: Point): Promise<{ reussi: boolean; phrase: string } | null> => {
    if (!zonesDuCombat.some((z) => z.zone.barrier)) return null;
    const brut = pnj.entity_id ? statblocks.get(pnj.entity_id)?.creature_type : undefined;
    const barrieres = barrieresALaTeleportation(zonesDuCombat, de, vers, brut ? typeDeCreatureSrd(brut) : null);
    if (barrieres.length === 0) return null;
    const morceaux: string[] = [];
    for (const b of barrieres) {
      const parSesEtats = sauvegardeSelonEtats(profilDe(pnj), "cha");
      let total: number | null = null;
      if (parSesEtats !== "fail") {
        const d1 = serverRng.nextInt(20) + 1;
        const d2 = parSesEtats === "advantage" || parSesEtats === "disadvantage" ? serverRng.nextInt(20) + 1 : d1;
        const d20 = parSesEtats === "advantage" ? Math.max(d1, d2) : parSesEtats === "disadvantage" ? Math.min(d1, d2) : d1;
        total = d20 + (await sauvegardeDe(pnj, "cha"));
      }
      const reussi = total !== null && total >= b.dc;
      morceaux.push(`${b.zone.label} : sauvegarde de Charisme ${total === null ? "ratée d'office" : `${total} contre DD ${b.dc}, ${reussi ? "réussie" : "ratée"}`}`);
      if (!reussi) return { reussi: false, phrase: `${pnj.label} tente de se téléporter à travers ${b.zone.label} (${morceaux.join(" ; ")}) : la magie le repousse, il reste où il est.` };
    }
    return { reussi: true, phrase: `${pnj.label} franchit par téléportation ${barrieres.map((b) => b.zone.label).join(" et ")} (${morceaux.join(" ; ")}).` };
  };
  /**
   * V4-149 (D5) — au début du tour d'un PNJ, les coups des zones où il se tient (le Nimbe sacré : Charisme + maîtrise
   * de dégâts radiants), dés et sauvegardes du serveur (règle 8). Rend les phrases du journal.
   */
  const imposeeParLaZone = issuesImposeesParLesZones(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes, pcEntityIds: pcIdsDesZones, callerIsGm: true, horsDuTourDeLaLanceuse: true });
  const coupsDeZoneAuDebutDuTour = async (pnj: CombatParticipantRow): Promise<string[]> => {
    const { zones: autour, pos, campDe } = await zonesAutourDe(pnj);
    const cle = porteurDeLaLigne(pnj, pcIdsDesZones);
    const creature = { id: cle, team: campDeLaLigne(pnj, pcIdsDesZones) };
    // V4-258 : ce qu'une aura lui faisait « jusqu'au début de son prochain tour » finit ici, avant qu'elle ne le reprenne.
    const lus = effetsDuCombatLus ?? [];
    const finies = lus.filter((e) => e.bearer === cle && e.source === cle && e.effectId.startsWith(PREFIXE_DE_TENUE) && e.remainingRounds !== null);
    if (finies.length > 0) {
      effetsDuCombatLus = lus.filter((e) => !finies.includes(e));
      for (const e of finies) await deleteFeatureEffect(supabase, e.instanceId);
      for (const etat of new Set(finies.flatMap((e) => e.conditions))) if (!effetsDuCombatLus.some((e) => e.bearer === cle && e.conditions.includes(etat))) retirerMarque(pnj, etat);
    }
    const dus: CoupDue[] = pos && autour.length > 0 ? coupsDuMoment({ zones: autour, creature: { ...creature, pos }, moment: "turn_start", campDe, dejaFrappe: () => false }) : [];
    // V4-258 : sans plan, l'aura d'une créature convoquée debout, sur qui la combat de près ; et la brûlure de qui est lié à elle par une empoignade.
    if (!surLePlanPnj(pnj) && lus.some((e) => e.zone)) {
      const { campDe: campsDesZones } = zonesDesLignes(lus.filter((e) => e.zone !== undefined), lignes, pcIdsDesZones);
      for (const x of convoques) {
        if (x.participantId === pnj.id || (pv.get(x.participantId) ?? 0) <= 0 || !presDuConvoque(x, pnj)) continue;
        dus.push(...coupsDuMoment({ zones: zonesDuPorteurADistance(lus, `participant:${x.participantId}`), creature: { ...creature, pos: pointADistance(0) }, moment: "turn_start", campDe: campsDesZones, dejaFrappe: () => false }));
      }
    }
    dus.push(...coupsDEmpoignade(lus, cle));
    const dits = await subirLesCoups(pnj, dus, (zone) => `${pnj.label} débute son tour dans ${zone}`);
    const restent = finies.flatMap((e) => e.conditions).filter((c) => !clesDEtats(pnj).includes(c));
    if (restent.length > 0) dits.push(`${pnj.label} n'est plus sous l'effet de l'aura (${[...new Set(restent)].map((c) => nomDEtat(c, definitions).toLowerCase()).join(", ")}).`);
    return dits;
  };
  /** Des coups de zone sur une ligne : sauvegardes et dés du serveur, dégâts et états en mémoire, tenues et concentration écrites. `recit` ouvre la phrase. */
  const subirLesCoups = async (pnj: CombatParticipantRow, dus: readonly CoupDue[], recit: (zone: string) => string): Promise<string[]> => {
    const dits: string[] = [];
    for (const du of dus) {
      if ((pv.get(pnj.id) ?? 0) <= 0) break;
      let total: number | null = null;
      if (du.coup.save) {
        const carac = du.coup.save.ability;
        // V4-197 (Auréole) : ce que le personnage qui a posé la zone impose encore à chaque sauvegarde.
        const imposee = await imposeeParLaZone(du, pnj);
        const selonLesEtats = sauvegardeSelonEtats(profilDe(pnj), carac);
        const parSesEtats = imposee === "fail" ? "fail" : imposee === "disadvantage" ? issueAvecSituation(selonLesEtats, "disadvantage") : selonLesEtats;
        if (parSesEtats !== "fail") {
          const d1 = serverRng.nextInt(20) + 1;
          const d2 = parSesEtats === "advantage" || parSesEtats === "disadvantage" ? serverRng.nextInt(20) + 1 : d1;
          const d20 = parSesEtats === "advantage" ? Math.max(d1, d2) : parSesEtats === "disadvantage" ? Math.min(d1, d2) : d1;
          total = d20 + (await sauvegardeDe(pnj, carac));
        }
      }
      const issue = resoudreCoup(du.coup, total, serverRng);
      const immunites = pnj.entity_id ? (statblocks.get(pnj.entity_id)?.defenses?.condition_immunities ?? []) : [];
      const poses = issue.conditions.filter((c) => !immuniseALEtat(immunites, c));
      // V4-258 : un état retiré au début de ce tour et repris aussitôt compte de nouveau.
      for (const c of poses) marquesRetirees.delete(`participant:${pnj.id}|${c}`);
      await toucher(pnj, issue.degats?.amount ?? 0, poses, issue.degats ? [issue.degats.damage_type] : []);
      // V4-258 : le coup qui dit combien de temps ses états tiennent (`hold`) : l'effet qui les retirera.
      if (du.coup.hold && poses.length > 0) await ecrireLaTenue(supabase, { campaignId: params.campaignId, callerIsGm: true, ligne: pnj, estPj: pnj.id === pj.id && pj.entity_id !== null, effet: tenueDuCoup(du, poses, porteurDeLaLigne(pnj, pcIdsDesZones), combat.round, pnj.id) });
      if (issue.degatsEnPlus) await toucher(pnj, issue.degatsEnPlus.amount, [], [issue.degatsEnPlus.damage_type]);
      const morceaux = [
        ...(du.coup.save ? [`sauvegarde de ${ABILITY_LABELS[du.coup.save.ability]} ${issue.sauvegarde === null ? "ratée d'office" : `${issue.sauvegarde} contre DD ${du.coup.save.dc}, ${issue.reussie ? "réussie" : "ratée"}`}`] : []),
        ...(issue.degats ? [`${issue.degats.amount} dégâts ${DAMAGE_TYPE_LABELS_FR[issue.degats.damage_type] ?? issue.degats.damage_type}`] : []),
        ...(issue.degatsEnPlus ? [`${issue.degatsEnPlus.amount} dégâts ${DAMAGE_TYPE_LABELS_FR[issue.degatsEnPlus.damage_type] ?? issue.degatsEnPlus.damage_type}`] : []),
        ...poses.map((c) => (c === MARQUE_LETHARGIE ? "léthargique" : nomDEtat(c, definitions).toLowerCase())),
      ];
      if (morceaux.length > 0) dits.push(`${recit(du.zone.label)} : ${morceaux.join(", ")}.`);
      // V4-195 (Tempête de neige) : le coup raté rompt aussi sa Concentration, et ce qu'elle tenait.
      const tenue = pnj.concentration as { label?: unknown } | null;
      if (issue.rompConcentration && tenue) {
        await patchCombatParticipant(supabase, { participantId: pnj.id, patch: { concentration: null }, actorUserId: params.callerId, note: `Concentration rompue (${du.zone.label})` });
        pnj.concentration = null;
        dits.push(`${pnj.label} perd sa concentration${typeof tenue.label === "string" ? ` sur ${tenue.label}` : ""}.`);
      }
    }
    return dits;
  };
  /**
   * V4-119 — la botte de l'arme d'un PNJ qui a le trait « Maîtrise des armes » (`bottesDesPnj.ts`), jouée par le même
   * `masteryOnAttack` que le personnage : marques (Sape, Vexation, Ralentissement), Écorchure, Renversement (le jet de
   * Constitution de la cible, au serveur), Poussée (le déplacement forcé, brique C11). Enchaînement et Coup double ne
   * changent rien seuls : ils restent une indication. Une attaque qui s'arrête pour la réaction du personnage n'en joue pas.
   */
  const jouerBotte = async (pnj: CombatParticipantRow, cible: CombatParticipantRow, attaque: NpcAttack, touche: boolean): Promise<string[]> => {
    const fiche = pnj.entity_id ? statblocks.get(pnj.entity_id) : undefined;
    if (!fiche || !maitriseLesArmes(fiche.traits)) return [];
    armesDuRuleset ??= await armesAvecBottes(supabase, params.campaignId);
    const botte = botteDeLAttaque(attaque.name, armesDuRuleset);
    if (!botte) return [];
    const mod = modDeLAttaquePnj({ attackBonus: attaque.attackBonus, cr: fiche.challenge_rating });
    const issue = masteryOnAttack({
      mastery: botte,
      verdict: touche ? "hit" : "miss",
      targetKey: `participant:${cible.id}`,
      sourceId: pnj.id,
      round: combat.round,
      abilityMod: mod,
      proficiencyBonus: maitriseDuFp(fiche.challenge_rating),
      damageType: attaque.damage[0]?.type ?? null,
    });
    const dits: string[] = [];
    for (const e of issue.effects) {
      if (e.action === "deal_damage") {
        // V4-109 : l'Écorchure peut aussi faire tomber le personnage ; sa règle de chute se tranche au coup.
        effets.push(await coupPorte(cible.id, e.amount));
        if (cible.id === pj.id) coupsSurPj.push(e.amount);
        dits.push(`Écorchure : ${cible.label} subit ${e.amount} dégâts malgré le raté.`);
      } else if (e.action === "apply_condition") {
        effets.push(e);
        dits.push(botte === "sap" ? `Sape : ${cible.label} aura le désavantage à sa prochaine attaque.` : botte === "slow" ? `Ralentissement : la Vitesse de ${cible.label} baisse de 3 m.` : `Vexation : ${pnj.label} aura l'avantage à sa prochaine attaque contre ${cible.label}.`);
      }
    }
    if (issue.toppleSave && (pv.get(cible.id) ?? 0) > 0) {
      const jetCon = serverRng.nextInt(20) + 1 + (await sauvegardeDe(cible, "con"));
      const renverse = jetCon < issue.toppleSave.dc;
      if (renverse) await toucher(cible, 0, ["prone"]);
      dits.push(`Renversement : ${cible.label} ${renverse ? "rate sa sauvegarde de Constitution et tombe à terre" : "réussit sa sauvegarde de Constitution"}.`);
    }
    if (issue.push && (pv.get(cible.id) ?? 0) > 0) dits.push(await pousseeDuPnj(pnj, cible, issue.push.metres));
    return dits;
  };
  /**
   * V4-119 — Poussée d'un PNJ : la cible (taille G au plus) recule en ligne droite, sur le plan ou d'une zone ; sans attaque d'opportunité.
   * V4-147 — le même déplacement forcé pour un sort de PNJ (Vague tonnante : 3 m, toute taille) : `quoi` nomme la cause,
   * `sens` dit s'il éloigne ou attire, `sansLimiteDeTaille` lève la borne de la botte.
   */
  const pousseeDuPnj = async (
    pnj: CombatParticipantRow,
    cible: CombatParticipantRow,
    metres: number,
    options: { quoi?: string; sens?: SensDuDeplacement; sansLimiteDeTaille?: boolean } = {}
  ): Promise<string> => {
    const quoi = options.quoi ?? "Poussée";
    const sens = options.sens ?? "eloigner";
    if (!options.sansLimiteDeTaille) {
      const taille = cible.id === pj.id ? await tailleDuPj() : tailleDe(cible.entity_id ? statblocks.get(cible.entity_id)?.size : null);
      if (!pousseePossible(taille)) return `${quoi} : ${cible.label} est de bien trop grande taille pour reculer.`;
    }
    const recit = (m: number) => (sens === "eloigner" ? `${quoi} : ${cible.label} recule de ${metresFr(m)}.` : `${quoi} : ${pnj.label} attire ${cible.label} de ${metresFr(m)}.`);
    if (plan && at[pnj.id] && at[cible.id]) {
      const r = pousserSurLePlan({ plan, at, sourceId: pnj.id, cibleId: cible.id, metres, sens });
      if (!r || r.metres === 0) return `${quoi} : ${cible.label} bute contre un obstacle et ne bouge pas.`;
      if (cible.id === pj.id) {
        at[pj.id] = r.point;
        bouges.add(pj.id);
        present = present.map((p) => {
          const ligne = lignes.find((l) => l.entity_id === p.entityId);
          return ligne && at[ligne.id] ? { ...p, zone: zoneFromDistance(distance(at[ligne.id]!, r.point)) } : p;
        });
      } else await deplacer(cible, r.point);
      return recit(r.metres);
    }
    // Sans plan : la zone de celui qui bouge vis-à-vis du personnage (la cible, ou le PNJ quand c'est le personnage qui bouge).
    const quiChange = cible.id === pj.id ? pnj : cible;
    present = present.map((p) => (p.entityId === quiChange.entity_id ? { ...p, zone: zoneApresDeplacementForce(p.zone, metres, sens) } : p));
    return recit(metres);
  };
  /**
   * V4-115 (F5) — un coup d'une créature sur une autre qui régénère (le troll) : le type des dégâts portés reste
   * en marque sur sa ligne (« Feu subi ») jusqu'au début de son tour, qui la lit. Le montant ne change pas : la
   * marque ne sert qu'à la Régénération. Sans Régénération, rien n'est posé.
   */
  const subisDuPassage = new Map<string, Set<string>>();
  const marquerSubis = (cible: CombatParticipantRow, types: readonly string[]) => {
    // V4-142 : la foudre ou le tranchant subis fractionnent aussi le pouding (lu au début du passage suivant).
    // V4-184 : le feu subi empêche aussi les têtes de l'hydre de repousser.
    if (cible.id === pj.id || !cible.entity_id || (!regenerations.has(cible.entity_id) && !divisions.has(cible.entity_id) && !tetesDesFiches.has(cible.entity_id))) return;
    for (const type of new Set(types.map((x) => x.toLowerCase()))) {
      effets.push({ action: "apply_condition", who: `participant:${cible.id}`, key: marqueDeDegats(type) });
      // Son tour peut venir plus loin dans ce même passage : la marque n'est pas encore sur sa ligne relue.
      subisDuPassage.set(cible.id, new Set([...(subisDuPassage.get(cible.id) ?? []), type]));
    }
  };
  /** V4-154 : l'effet qui tient l'état d'un sort de PNJ sur une ligne (le personnage le porte par son entité, ADR 0073). */
  const tenirLEtatDuSort = async (
    ligne: CombatParticipantRow,
    t: {
      sortKey: string;
      nom: string;
      etats: readonly string[];
      concentration: boolean;
      repete: { ability: Ability; dc: number } | null;
      lanceurId: string;
      jusquAuProchainTourDe?: string;
      aggrave?: AggravationDEtat;
      modifiers?: Modifier[];
      restrictions?: ActionRestriction[];
      finDuProchainTourDuPorteur?: true;
      rounds?: number;
      finSurDegats?: true;
      finDuProchainTourDe?: string;
    },
  ) => {
    const parEntite = ligne.id === pj.id && pj.entity_id !== null;
    const effet = effetDEtatsDuSort({ ...t, porteur: parEntite ? pj.entity_id! : `participant:${ligne.id}`, round: combat.round });
    const row = effectToRow(effet, t.sortKey);
    await insertFeatureEffect(supabase, {
      campaignId: params.campaignId,
      bearer: parEntite ? { entityId: pj.entity_id! } : { participantId: ligne.id },
      label: row.label,
      sourceKey: row.source_key,
      modifiers: row.modifiers as unknown as Json,
      duration: row.duration as unknown as Json,
      payload: row.payload as unknown as Json,
    });
  };
  /**
   * V4-104 — une capacité à sauvegarde du PNJ jouée contre ses cibles (`ids`) : la sauvegarde de chacune, la fenêtre
   * de réaction du personnage sur la sienne ratée, les états tenus (V4-176 sauvegarde refaite, V4-184 jusqu'à son
   * prochain tour) et l'immunité d'une réussite (V4-184). Rend `pause` (le tour attend le personnage), `fini` (une
   * réaction aux dégâts subis l'arrête) ou `suite`.
   */
  const jouerCapacite = async (pnj: CombatParticipantRow, cap: NpcSaveAction, idsVises: readonly string[]): Promise<"pause" | "fini" | "suite"> => {
    // V4-184 : le basilic, la méduse qui se voit dans un miroir de sa zone fait aussi la sauvegarde.
    const reflet = cap.reflet && !idsVises.includes(pnj.id) ? await refletDansLaZone(pnj, cap, idsVises) : null;
    if (reflet) faits.push(`${pnj.label} voit son reflet dans ${reflet} et fait aussi la sauvegarde.`);
    const ids = reflet ? [...idsVises, pnj.id] : idsVises;
    const prises = ids.map((id) => lignes.find((p) => p.id === id)!);
    // V4-197 (Esquive cavalière) : sa fiche lue avant les compagnons, qui peuvent recevoir l'Esquive de son aura.
    if (ids.includes(pj.id) && pj.entity_id && prises.some((x) => x.id !== pj.id && x.is_ally)) ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
    const avecBonus = await Promise.all(
      prises.map(async (p) => ({
        id: p.id,
        sauvegardes: { [cap.ability]: await sauvegardeDe(p, cap.ability) },
        // V4-130 : l'avantage de la fiche du personnage aussi (Sens du danger contre un souffle).
        avantage: [
          ...sauvegardesAvecAvantage(etatsActuels(p)),
          ...(p.id === pj.id && ficheDuPj && avantageDeSauvegardeDeLaFiche(ficheDuPj.sheet, cap.ability, etatsActuels(p)) === "advantage" ? [cap.ability] : []),
          // V4-149 : le Périmètre sacré contre le souffle d'un Fiélon ou d'un Mort-vivant.
          ...avantageContreLaCreature(p, cap.ability, pnj),
        ],
        // V4-184 : affaibli par un souffle, le désavantage à ses sauvegardes de Force.
        ...(cap.ability === "str" && affaibliDe(p) ? { desavantage: ["str" as const] } : {}),
        // V4-125 : Esquive totale du personnage (sa fiche est déjà lue par `sauvegardeDe`).
        ...(p.id === pj.id && (ficheDuPj?.sheet.evasionAbilities ?? []).length > 0 ? { evasion: ficheDuPj!.sheet.evasionAbilities, conditions: etatsActuels(p) } : {}),
        // V4-197 (Esquive cavalière) : un compagnon dans l'aura du personnage.
        ...(p.id !== pj.id && esquiveDuCompagnon(p, ids).length > 0 ? { evasion: esquiveDuCompagnon(p, ids), conditions: etatsActuels(p) } : {}),
      })),
    );
    const r = resoudreSauvegardePnj(cap, avecBonus, serverRng);
    const carac = ABILITY_LABELS[cap.ability];
    // V4-184 : deux types (Morsure du vampire : « perforants et nécrotiques ») ; le nom sans sa mention de forme.
    const type = r.parts.map((x) => DAMAGE_TYPE_LABELS_FR[x.type] ?? x.type).join(" et ");
    faits.push(`${pnj.label} utilise ${nomSansForme(abilityName(cap.name))}${cap.failDamage ? ` (dégâts : ${r.degatsLances} ${type})` : ""}.`);
    let enPause = false;
    // V4-173 : les dégâts du personnage en dernier, après la zone entière (une réaction aux dégâts subis peut les changer).
    let degatsDuPjCap: number | undefined;
    for (const issue of r.issues) {
      const p = prises.find((x) => x.id === issue.id)!;
      // V4-153 : le personnage rate sa sauvegarde ; une réaction de sa fiche peut la changer (Contre-charme, Indomptable).
      if (p.id === pj.id && !issue.passed && !issue.automatic && (pv.get(pj.id) ?? 0) > 0 && ficheDuPj) {
        const derobade = (ficheDuPj.sheet.evasionAbilities ?? []).length > 0 ? { conditions: [...etatsActuels(p)], evasion: [...ficheDuPj.sheet.evasionAbilities] } : undefined;
        const fenetre = await fenetreSurSauvegardeDuPj(supabase, {
          campaignId: params.campaignId,
          callerId: params.callerId,
          locale: params.locale ?? "fr",
          pc: ficheDuPj,
          pnjParticipantId: pnj.id,
          label: `${abilityName(cap.name)} : sauvegarde de ${carac} de ${p.label}, ${issue.total} contre DD ${cap.dc}`,
          natural: issue.roll,
          total: issue.total,
          dc: cap.dc,
          conditions: cap.failCondition ? [cap.failCondition] : [],
        });
        if (fenetre.kind === "window") {
          pause = {
            combatId: combat.id,
            pnjParticipantId: pnj.id,
            ...(avantLePjSeulement ? { avantLePj: true } : {}),
            naturel: issue.roll,
            total: issue.total,
            degats: 0,
            critique: false,
            ca: 0,
            phrase: `${p.label} rate sa sauvegarde de ${carac} (${issue.total} contre DD ${cap.dc})`,
            types: type,
            sauvegardeDuPj: {
              nom: abilityName(cap.name),
              ability: cap.ability,
              dc: cap.dc,
              degatsLances: r.degatsLances,
              typeDegats: cap.failDamage?.type ?? null,
              etat: cap.failCondition,
              moitie: cap.halfOnSuccess,
              ...(derobade ? { derobade } : {}),
              ...(cap.repetee ? { repetee: true as const } : {}),
              ...(cap.aggrave ? { aggrave: cap.aggrave } : {}),
              ...(cap.etatsLies ? { etatsLies: cap.etatsLies } : {}),
              ...(cap.rounds ? { rounds: cap.rounds } : {}),
              ...(cap.concentration ? { concentration: true as const } : {}),
              ...(cap.jusquAuProchainTour ? { prochainTour: true as const } : {}),
              ...(cap.immunite ? { immunite: true as const } : {}),
            },
          };
          faits.push(`${p.label} rate sa sauvegarde de ${carac} (${issue.total} contre DD ${cap.dc})… ${p.label} peut réagir.`);
          enPause = true;
          continue;
        }
        if (fenetre.names && fenetre.reussi) {
          const refaite = issueDeSauvegardeRefaite(cap, r.degatsLances, true, derobade);
          faits.push(`${p.label} réussit sa sauvegarde de ${carac} après ${fenetre.names}${refaite.degats > 0 ? ` : ${refaite.degats} dégâts ${type}` : ""}.`);
          await toucher(p, 0, refaite.etats);
          await tenirSiRepetee(cap, p, refaite.etats, pnj);
          await immuniserSiReussie(cap, p, true, pnj);
          degatsDuPjCap = refaite.degats;
          continue;
        }
      }
      faits.push(
        `${p.label} ${issue.passed ? "réussit" : "rate"} sa sauvegarde de ${carac} (${issue.total} contre DD ${cap.dc})` +
          `${issue.degats > 0 ? ` : ${issue.degats} dégâts ${type}` : ""}${issue.etats.length > 0 ? `${issue.degats > 0 ? " et" : " :"} ${issue.etats.map(etatFr).join(", ")}` : ""}.`
      );
      await immuniserSiReussie(cap, p, issue.passed, pnj);
      // V4-184 : le Souffle répulsif repousse qui le rate, droit loin de la créature.
      if (cap.pousse && !issue.passed) faits.push(await pousseeDuPnj(pnj, p, cap.pousse, { quoi: abilityName(cap.name), sansLimiteDeTaille: true }));
      if (p.id === pj.id) {
        await toucher(p, 0, issue.etats);
        await tenirSiRepetee(cap, p, issue.etats, pnj);
        degatsDuPjCap = issue.degats;
        continue;
      }
      const pvAvant = pv.get(p.id) ?? 0;
      // V4-184 : deux dégâts typés (Morsure du vampire) suivent chacun sa défense, au prorata de ce qui touche.
      const partsDuCoup = r.parts.length > 1 && r.degatsLances > 0 ? r.parts.map((x) => ({ type: x.type, amount: Math.round((x.amount * issue.degats) / r.degatsLances) })) : undefined;
      await toucher(p, issue.degats, issue.etats, r.parts.map((x) => x.type), partsDuCoup);
      await tenirSiRepetee(cap, p, issue.etats, pnj);
      // V4-184 : le maximum de PV qui baisse des dégâts subis (Drain de vie de la nécrophage, Morsure du vampire).
      if (issue.degats > 0) await drainerLeMaximum(pnj, p, cap.name, Math.max(0, pvAvant - (pv.get(p.id) ?? 0)), r.parts);
    }
    if (enPause) return "pause";
    const pvDuPjAvant = pv.get(pj.id) ?? 0;
    if (degatsDuPjCap !== undefined && (await degatsSansAttaqueSurLePj(pnj, degatsDuPjCap, cap.failDamage?.type ?? null, `${abilityName(cap.name)} de ${pnj.label} atteint ${pj.label}`))) return "fini";
    if (degatsDuPjCap !== undefined && degatsDuPjCap > 0) await drainerLeMaximum(pnj, pj, cap.name, Math.max(0, pvDuPjAvant - (pv.get(pj.id) ?? 0)), r.parts);
    return "suite";
  };
  /** V4-176 : l'état d'une capacité à sauvegarde refaite (Effroi, Visage troublant), tenu par un effet qui dure sur qui l'a raté. */
  const tenirSiRepetee = async (cap: Pick<NpcSaveAction, "name" | "ability" | "dc" | "repetee" | "jusquAuProchainTour" | "aggrave" | "rounds" | "concentration">, ligne: CombatParticipantRow, etats: readonly string[], source: CombatParticipantRow) => {
    // V4-184 : le souffle qui gêne (Lenteur, Affaiblissement) : sa marque, ses modificateurs et restrictions, sa durée.
    const gene = repulsifs.get(source.entity_id ?? "")?.effet;
    if (gene && etats.includes(gene.marque)) {
      if ((pv.get(ligne.id) ?? 0) <= 0) return;
      await tenirLEtatDuSort(ligne, {
        sortKey: abilityKey(cap.name),
        nom: abilityName(cap.name),
        etats: [gene.marque],
        concentration: false,
        repete: gene.repete ? { ability: cap.ability, dc: cap.dc } : null,
        lanceurId: source.id,
        modifiers: gene.modifiers,
        restrictions: gene.restrictions,
        ...(gene.finDeSonProchainTour ? { finDuProchainTourDuPorteur: true as const } : {}),
        ...(gene.rounds ? { rounds: gene.rounds } : {}),
      });
      return;
    }
    if ((!cap.repetee && !cap.jusquAuProchainTour && !cap.rounds) || etats.length === 0 || (pv.get(ligne.id) ?? 0) <= 0) return;
    // V4-184 : un état pour un temps, sans sauvegarde refaite (« Frightened condition for 1 minute » du premier Rugissement).
    if (!cap.repetee && !cap.jusquAuProchainTour) {
      await tenirLEtatDuSort(ligne, { sortKey: abilityKey(cap.name), nom: abilityName(cap.name), etats, concentration: false, repete: null, lanceurId: source.id, rounds: cap.rounds! });
      return;
    }
    // V4-184 : jusqu'à la fin du prochain tour de la créature (Regard effroyable, Gémissement) : l'effet tombe avec ce tour.
    if (cap.jusquAuProchainTour) {
      await tenirLEtatDuSort(ligne, { sortKey: abilityKey(cap.name), nom: abilityName(cap.name), etats, concentration: false, repete: null, lanceurId: source.id, jusquAuProchainTourDe: source.id });
      return;
    }
    await tenirLEtatDuSort(ligne, { sortKey: abilityKey(cap.name), nom: abilityName(cap.name), etats, concentration: cap.concentration === true, repete: { ability: cap.ability, dc: cap.dc }, lanceurId: source.id, ...(cap.aggrave ? { aggrave: cap.aggrave } : {}), ...(cap.rounds ? { rounds: cap.rounds } : {}) });
  };
  /** V4-184 : une créature secoue un allié endormi (Souffle de sommeil) : l'effet prend fin, Inconscient avec lui. */
  const reveiller = async (qui: CombatParticipantRow, dormeur: CombatParticipantRow) => {
    const ids = sommeils.get(dormeur.id) ?? [];
    sommeils.delete(dormeur.id);
    const etatsTenus = [...new Set(etatsSecoues.get(dormeur.id) ?? ["unconscious"])];
    etatsSecoues.delete(dormeur.id);
    await expireFeatureEffects(supabase, { campaignId: params.campaignId, events: [{ kind: "ended", effectInstanceIds: ids }], callerId: params.callerId, callerIsGm: true, combatId: combat.id });
    for (const etat of etatsTenus) retirerMarque(dormeur, etat);
    // V4-195 : un Motif hypnotique n'endort pas : la créature sort de son hébétude.
    faits.push(etatsTenus.includes("unconscious") ? `${qui.label} secoue ${dormeur.label}, qui se réveille.` : `${qui.label} secoue ${dormeur.label}, qui sort de son hébétude.`);
  };
  /** V4-184 : une réussite contre une capacité qui en immunise (Regard effroyable, Gémissement) : la marque sur sa ligne. */
  const immuniserSiReussie = async (cap: Pick<NpcSaveAction, "name" | "immunite">, ligne: CombatParticipantRow, reussie: boolean, source: CombatParticipantRow) => {
    if (!reussie || !cap.immunite) return;
    const marque = marqueDImmunite(abilityKey(cap.name), source.id);
    if (!clesDEtats(ligne).includes(marque)) await toucher(ligne, 0, [marque]);
  };
  /** V4-184 : les cibles d'une capacité que leur réussite d'avant immunise ne sont plus visées. */
  const sansImmunises = (cap: NpcSaveAction, source: CombatParticipantRow, ids: readonly string[]) =>
    cap.immunite ? ids.filter((id) => !estImmunise(clesDEtats(lignes.find((l) => l.id === id)!), abilityKey(cap.name), source.id)) : [...ids];
  /**
   * V4-184 — les cibles d'une capacité jouée hors du choix de son action (citée par sa multiattaque, en action
   * bonus) : sans zone, sa cible du tour, sinon l'ennemi debout le plus proche, à 18 m au plus sur le plan (« within
   * 60 feet ») ; avec une zone, ceux qu'elle prend. Jamais d'immunisés ; rien si aucun ennemi pris ne manque l'état
   * qu'elle impose, ou si elle prend autant d'alliés que d'ennemis.
   */
  const ciblesDeCapacite = (pnj: CombatParticipantRow, cap: NpcSaveAction, cible: CombatParticipantRow | null): string[] => {
    const camp = campDe(pnj);
    const ennemisDebout = lignes.filter((l) => l.id !== pnj.id && campDe(l) !== camp && auCombat(l) && !estObjetDeSort(l));
    const loin = (l: CombatParticipantRow) => (at[pnj.id] && at[l.id] ? distance(at[pnj.id]!, at[l.id]!) : null);
    // V4-184 : déjà pétrifiée (l'état aggravé), elle ne manque plus rien non plus.
    const manque = (l: CombatParticipantRow) =>
      !cap.failCondition || cap.failDamage !== null || ![cap.failCondition, ...(cap.aggrave?.conditions ?? [])].some((c) => clesDEtats(l).includes(c));
    // V4-184 : Dévorer les souvenirs (aboleth) : une créature qu'il tient, Charmée par lui ou empoignée, même de son camp.
    if (cap.proies) {
      const { etats, portee } = cap.proies;
      // V4-184 : la Morsure du vampire : une créature Empoignée, Neutralisée ou Entravée, d'où que vienne l'état ; un ennemi.
      const tenue = (l: CombatParticipantRow) =>
        cap.proies!.quiconque
          ? campDe(l) !== camp && etats.some((e) => clesDEtats(l).includes(e))
          : (etats.includes("grappled") && prises.some((x) => x.cibleId === l.id && x.sourceId === pnj.id)) || (etats.includes("charmed") && charmesPar.has(`${l.id}:${pnj.id}`));
      const proie = lignes
        .filter((l) => l.id !== pnj.id && auCombat(l) && !estObjetDeSort(l) && tenue(l) && (loin(l) ?? (cap.proies!.quiconque && contactEntre(pnj, l) === false ? Number.POSITIVE_INFINITY : 0)) <= portee + 0.01)
        .sort((a, b) => Number(b.id === pj.id) - Number(a.id === pj.id))[0];
      return proie ? [proie.id] : [];
    }
    if (!cap.zone) {
      // V4-184 : les Tentacules du chtuul ne visent que la créature qu'il empoigne.
      const aPortee = (l: CombatParticipantRow) => (cap.surSaProie ? prises.some((x) => x.cibleId === l.id && x.sourceId === pnj.id) : (loin(l) ?? 0) <= 18.01);
      const candidates = sansImmunises(cap, pnj, ennemisDebout.filter((l) => aPortee(l) && manque(l)).map((l) => l.id));
      const choisie = (cible && candidates.includes(cible.id) ? cible.id : null) ?? [...candidates].sort((a, b) => (loin(lignes.find((l) => l.id === a)!) ?? 0) - (loin(lignes.find((l) => l.id === b)!) ?? 0))[0];
      return choisie ? [choisie] : [];
    }
    const visee = cible && ennemisDebout.some((l) => l.id === cible.id) ? cible : (ennemisDebout.find((l) => l.id === pj.id) ?? ennemisDebout[0]);
    if (!visee) return [];
    const autres = lignes
      .filter((p) => p.id !== pnj.id && (pv.get(p.id) ?? 0) > 0 && !estObjetDeSort(p))
      .filter((p) => !abriTotalDEngloutissement({ id: pnj.id, conditions: etatsActuels(pnj) }, { id: p.id, conditions: etatsActuels(p) }))
      .map((p) => ({
        id: p.id,
        pos: plan ? (at[p.id] ?? null) : null,
        ennemi: campDe(p) !== camp,
        zone: p.id === pj.id ? ("engaged" as const) : plan && at[p.id] && at[pj.id] ? zoneFromDistance(distance(at[p.id]!, at[pj.id]!)) : p.entity_id ? (zones.get(p.entity_id) ?? "engaged") : "engaged",
      }));
    const ids = horsDeLEthere(sansImmunises(cap, pnj, areaTargetsInScene({ zone: cap.zone, lanceur: { id: pnj.id, pos: plan ? (at[pnj.id] ?? null) : null }, cible: { id: visee.id, pos: plan ? (at[visee.id] ?? null) : null }, autres })));
    const ennemisPris = ids.filter((id) => autres.some((o) => o.id === id && o.ennemi));
    // V4-184 : « each enemy » (Rugissements) : ses alliés dans la zone ne sont pas pris.
    if (cap.ennemisSeulement) return ennemisPris.some((id) => manque(lignes.find((l) => l.id === id)!)) ? ennemisPris : [];
    if (ennemisPris.length * 2 <= ids.length || !ennemisPris.some((id) => manque(lignes.find((l) => l.id === id)!))) return [];
    return ids;
  };
  /**
   * V4-184 — le miroir où la créature se voit, dans la zone de son regard : un miroir posé sur le plan (son centre dans
   * le cône), ou celui que tient le personnage pris dans la zone (un miroir équipé de son sac ; choix d'auteur : le
   * tenir, c'est le brandir). `null` : aucun. Coût : une lecture du sac du personnage, seulement pour un regard qui le prend.
   */
  const refletDansLaZone = async (pnj: CombatParticipantRow, cap: NpcSaveAction, ids: readonly string[]): Promise<string | null> => {
    const premier = ids[0];
    if (plan && cap.zone && premier && at[pnj.id] && at[premier]) {
      const miroirs = miroirsDuPlan(plan.furniture).map((m) => ({ id: `miroir:${m.id}`, pos: { x: m.x + m.w / 2, y: m.y + m.d / 2 }, ennemi: false, zone: "near" as const }));
      if (miroirs.length > 0) {
        const pris = areaTargetsInScene({ zone: cap.zone, lanceur: { id: pnj.id, pos: at[pnj.id]! }, cible: { id: premier, pos: at[premier]! }, autres: miroirs });
        if (pris.some((id) => id.startsWith("miroir:"))) return "un miroir";
      }
    }
    if (ids.includes(pj.id) && pj.entity_id) {
      const sac = await loadInventory(supabase, pj.entity_id);
      if (sac?.data.items.some((i) => i.equipped === true && "ref" in i && i.ref.kind === "rule" && i.ref.key === "mirror")) return `le miroir que tient ${pj.label}`;
    }
    return null;
  };
  /**
   * V4-184 — le Chant envoûtant de la harpie, son action, quand elle ne chante pas déjà (sa concentration) : les ennemis
   * des types qu'il prend (le personnage compte pour un Humanoïde : toutes les espèces du SRD 2024 le sont), dans
   * l'émanation, ni immunisés, ni déjà envoûtés par une harpie. Ratée, Charmé, Neutralisé et la marque d'attirance,
   * tenus par sa concentration. `null` : elle ne chante pas.
   */
  const chanter = async (pnj: CombatParticipantRow): Promise<"pause" | "fini" | "suite" | null> => {
    const chant = pnj.entity_id ? chants.get(pnj.entity_id) : undefined;
    if (!chant || (pnj.concentration ?? null) !== null || concentrationsApres.has(pnj.id)) return null;
    const camp = campDe(pnj);
    // Une fiche saisie en français dit « humanoïde », « géant ».
    const typeDe = (l: CombatParticipantRow) =>
      (l.id === pj.id ? "humanoid" : ((l.entity_id ? statblocks.get(l.entity_id)?.creature_type : undefined) ?? "").toLowerCase()).replace(/^humanoïde/, "humanoid").replace(/^géant/, "giant");
    const portee = chant.cap.zone?.size ?? 0;
    const ids = lignes
      .filter((l) => l.id !== pnj.id && campDe(l) !== camp && auCombat(l) && !estObjetDeSort(l))
      .filter((l) => chant.types.some((t) => typeDe(l).startsWith(t)))
      .filter((l) => !clesDEtats(l).some((c) => c.startsWith(MARQUE_D_ATTIRANCE)))
      .filter((l) => !(at[pnj.id] && at[l.id]) || distance(at[pnj.id]!, at[l.id]!) <= portee + 0.01)
      .map((l) => l.id);
    const visees = sansImmunises(chant.cap, pnj, ids);
    if (visees.length === 0) return null;
    concentrationsApres.set(pnj.id, { label: abilityName(chant.cap.name) });
    faits.push(`${pnj.label} entonne une mélodie envoûtante (${abilityName(chant.cap.name)}, concentration).`);
    return jouerCapacite(pnj, { ...chant.cap, etatsLies: [...(chant.cap.etatsLies ?? []), marqueDAttirance(pnj.id)] }, visees);
  };
  /**
   * V4-184 — l'Aura de ténèbres de la mante obscure, son action (1/jour), quand un ennemi debout est à sa portée et
   * qu'elle ne se concentre sur rien : des Ténèbres magiques sur 4,5 m qui la suivent, tenues par sa concentration
   * (10 minutes au plus). Elle voit à l'aveugle ; ceux qui s'y trouvent ne voient plus rien (perception par les zones).
   * Vrai si elle l'a fait.
   */
  const auraDeTenebres = async (pnj: CombatParticipantRow): Promise<boolean> => {
    const p = pnj.entity_id ? aurasDeTenebres.get(pnj.entity_id) : undefined;
    if (!p || (pnj.concentration ?? null) !== null || concentrationsApres.has(pnj.id)) return false;
    const cle = abilityKey(p.nom);
    if (!usageDisponible(pnj)(cle)) return false;
    const proche = lignes.some((l) => campDe(l) !== campDe(pnj) && auCombat(l) && (at[pnj.id] && at[l.id] ? distance(at[pnj.id]!, at[l.id]!) <= p.metres + 0.01 : contactEntre(pnj, l) === true));
    if (!proche) return false;
    const effet = { ...effetDEtatsDuSort({ sortKey: cle, nom: abilityName(p.nom), porteur: `participant:${pnj.id}`, lanceurId: pnj.id, etats: [], concentration: true, repete: null, round: combat.round, rounds: p.rounds }), zone: zoneDAuraDeTenebres(p) };
    const row = effectToRow(effet, cle);
    await insertFeatureEffect(supabase, {
      campaignId: params.campaignId,
      bearer: { participantId: pnj.id },
      label: row.label,
      sourceKey: row.source_key,
      modifiers: row.modifiers as unknown as Json,
      duration: row.duration as unknown as Json,
      payload: row.payload as unknown as Json,
    });
    usagesApres.set(pnj.id, depenserUsage(usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>), cle));
    concentrationsApres.set(pnj.id, { label: abilityName(p.nom) });
    faits.push(`${pnj.label} s'entoure de ténèbres magiques (${abilityName(p.nom)}, ${metresFr(p.metres)} à la ronde, concentration) : aucune lumière ni vision dans le noir n'y perce.`);
    return true;
  };
  /**
   * V4-184 — l'Animation des arbres du sylvanien, son action (1/jour), sur le plan : jusqu'à deux arbres posés à 18 m,
   * les plus proches de ses ennemis, deviennent des lignes de combat de sa fiche (ses PV maximum, sa CA, son camp),
   * marquées `arbre_anime:<sylvanien>` (un arbre n'anime pas d'arbre). Chacun entre à une place libre au pied de son
   * arbre, au même rang d'initiative, et joue juste après lui, ce round déjà. Vrai s'il l'a fait. Coût : par arbre, une
   * insertion et une écriture de ligne.
   */
  /**
   * V4-184 — la Création de spectre de l'âme-en-peine, son action : un cadavre d'Humanoïde à 3 m, tombé depuis une
   * minute au plus (`zero_hp_at`, ou à 0 PV pendant ce passage), se lève en Spectre de la fiche du ruleset, de son camp,
   * sous son contrôle (sept au plus). Il joue juste après elle, ce round déjà, contre le personnage d'abord. Le corps
   * porte la marque `spectre_leve` (un esprit ne se lève qu'une fois). Coût : la fiche du spectre lue une fois, une
   * insertion et une écriture de ligne. Vrai si elle l'a fait.
   */
  /**
   * La fiche d'une créature du ruleset de la partie (Spectre levé, lycanthrope devenu) : son bloc de statistiques et
   * les attaques que le moteur sait jouer (six au plus). Coût : une lecture de l'entrée. Null si l'entrée manque.
   */
  const ficheDuRuleset = async (cle: string) => {
    partieDesFins ??= await getCampaignById(supabase, params.campaignId);
    const blocs = partieDesFins ? await resolveEntryBlocksInRuleset(supabase, partieDesFins.ruleset_id, cle) : null;
    const stat = zStatBlockBlockData.safeParse(blocs?.blocksByType.get("stat_block"));
    if (!stat.success) return null;
    const actionsLues = zActionsBlockData.safeParse(blocs?.blocksByType.get("actions"));
    const actions = actionsLues.success ? actionsLues.data.actions.map((a) => ({ name: a.name, text: a.description ?? "" })) : [];
    const attaques = npcAttacks(actions).slice(0, 6).map((a) => {
      const d = drainDuMaximum(actions.find((x) => x.name === a.name)?.text ?? "");
      return { name: a.name, melee: a.melee, ranged: a.ranged, attackBonus: a.attackBonus, damage: a.damage.slice(0, 6), ...(d ? { drain: d } : {}) };
    });
    return { stat: stat.data, attaques, nom: blocs?.name ?? cle };
  };
  const leverUnSpectre = async (pnj: CombatParticipantRow): Promise<boolean> => {
    const p = pnj.entity_id ? leveesDesFiches.get(pnj.entity_id) : undefined;
    if (!p || !pnj.entity_id) return false;
    const deja = convoques.filter((x) => x.maitreId === pnj.entity_id && lignes.some((l) => l.id === x.participantId && (pv.get(l.id) ?? 0) > 0)).length;
    const candidats = lignes
      .filter((l) => l.id !== pj.id && l.id !== pnj.id && (pv.get(l.id) ?? 0) <= 0 && !estObjetDeSort(l) && l.entity_id !== null)
      .map((l) => {
        const date = zDateDeMort.safeParse(l.zero_hp_at);
        const tombeCePassage = (l.hp_current ?? 0) > 0;
        const loin = at[pnj.id] && at[l.id] ? distance(at[pnj.id]!, at[l.id]!) : contactEntre(pnj, l) === false ? Number.POSITIVE_INFINITY : 0;
        return {
          id: l.id,
          type: statblocks.get(l.entity_id!)?.creature_type ?? "",
          mortAuRound: tombeCePassage ? combat.round : date.success && date.data.combat?.id === combat.id ? date.data.combat.round : null,
          distance: loin,
          leve: clesDEtats(l).includes(MARQUE_SPECTRE_LEVE),
        };
      });
    const corpsId = corpsALever(p, candidats, { round: combat.round, deja });
    const corps = corpsId ? lignes.find((l) => l.id === corpsId) : undefined;
    if (!corps) return false;
    const fiche = await ficheDuRuleset(p.creature);
    if (!fiche) {
      console.error(`[V4-184] Création de spectre : fiche « ${p.creature} » introuvable dans le ruleset`);
      return false;
    }
    const { stat, attaques } = fiche;
    // Le nom de l'entrée n'est jamais traduit : celui du SRD, en français.
    const nom = p.creature === "specter" ? "spectre" : fiche.nom.toLowerCase();
    const label = `${nom} levé de ${corps.label}`.slice(0, 80);
    const nee = await insertCombatParticipant(supabase, {
      combatId: pnj.combat_id,
      sourceKind: "statblock",
      entityId: null,
      ruleKey: p.creature,
      label,
      ac: stat.armor_class,
      hpMax: stat.hit_points,
      hpCurrent: stat.hit_points,
      isAlly: pnj.is_ally,
      displayOrder: Number(pnj.display_order) + 0.5,
    });
    const place = at[corps.id] ?? null;
    const placee = await updateCombatParticipant(supabase, nee.id, { initiative: pnj.initiative, ...(place ? { position: place } : {}) });
    lignes = [...lignes, placee];
    pv.set(placee.id, placee.hp_current ?? 0);
    if (place) at[placee.id] = place;
    effets.push({ action: "apply_condition", who: `participant:${corps.id}`, key: MARQUE_SPECTRE_LEVE });
    corps.conditions = [...etatsDe(corps), MARQUE_SPECTRE_LEVE];
    convoques = [...convoques, { combatId: combat.id, participantId: placee.id, maitreId: pnj.entity_id, noms: [label], attaques, parTour: 1, ordre: { cibleId: pj.id } }];
    const rang = suite.findIndex((x) => x.id === pnj.id);
    if (rang >= 0) suite.splice(rang + 1, 0, placee);
    faits.push(`${pnj.label} lève l'esprit de ${corps.label} (${abilityName(p.nom)}) : ${label} se dresse sur son cadavre et joue juste après ${pnj.label}.`);
    return true;
  };
  const animerLesArbres = async (pnj: CombatParticipantRow): Promise<boolean> => {
    const p = pnj.entity_id ? animationsDesArbres.get(pnj.entity_id) : undefined;
    if (!p || !plan || !at[pnj.id] || estUnArbreAnime(clesDEtats(pnj))) return false;
    const cle = abilityKey(p.nom);
    if (!usageDisponible(pnj)(cle)) return false;
    const ennemis = lignes.filter((l) => campDe(l) !== campDe(pnj) && auCombat(l) && at[l.id]).map((l) => at[l.id]!);
    if (ennemis.length === 0) return false;
    const arbres = arbresAAnimer(p, arbresDuPlan(plan.furniture), at[pnj.id]!, ennemis);
    if (arbres.length === 0) return false;
    usagesApres.set(pnj.id, depenserUsage(usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>), cle));
    const nees: CombatParticipantRow[] = [];
    for (const [i, arbre] of arbres.entries()) {
      const centre = { x: arbre.x + arbre.w / 2, y: arbre.y + arbre.d / 2 };
      const place = [...freePlaces(plan, at, pnj.id)].sort((a, b) => distance(a, centre) - distance(b, centre))[0];
      const nee = await insertCombatParticipant(supabase, {
        combatId: pnj.combat_id,
        sourceKind: pnj.source_kind === "statblock" || pnj.source_kind === "custom" ? pnj.source_kind : "entity",
        entityId: pnj.entity_id,
        ruleKey: pnj.rule_key,
        label: `arbre animé ${i + 1}`,
        ac: pnj.ac,
        hpMax: pnj.hp_max,
        hpCurrent: pnj.hp_max,
        isAlly: pnj.is_ally,
        displayOrder: Number(pnj.display_order) + 0.5 + i / 10,
      });
      const placee = await updateCombatParticipant(supabase, nee.id, {
        initiative: pnj.initiative,
        conditions: [marqueDArbreAnime(pnj.id)] as unknown as Json,
        ...(place ? { position: place } : {}),
      });
      lignes = [...lignes, placee];
      pv.set(placee.id, placee.hp_current ?? 0);
      if (place) at[placee.id] = place;
      nees.push(placee);
    }
    // Ils jouent juste après lui, ce round déjà.
    const rang = suite.findIndex((x) => x.id === pnj.id);
    if (rang >= 0) suite.splice(rang + 1, 0, ...nees);
    faits.push(`${pnj.label} anime ${nees.length === 1 ? "un arbre" : `${nees.length} arbres`} (${abilityName(p.nom)}) : ${nees.map((n) => n.label).join(" et ")} ${nees.length === 1 ? "se met" : "se mettent"} en marche et ${nees.length === 1 ? "joue" : "jouent"} juste après ${pnj.label}.`);
    return true;
  };
  /**
   * V4-184 — la Vue du cœur de l'esprit follet, son action, une fois par cœur : un ennemi debout à son contact (le
   * personnage d'abord) fait une sauvegarde de Charisme (célestes, fiélons, morts-vivants la ratent d'office) ;
   * ratée, il connaît ses émotions et son alignement (le récit le dit). Choix d'auteur : il ne sonde un cœur qu'une
   * fois (marque `coeur_lu:<esprit>`), réussie ou ratée. Vrai s'il l'a fait.
   */
  const lireLeCoeur = async (pnj: CombatParticipantRow): Promise<boolean> => {
    const v = pnj.entity_id ? vuesDuCoeur.get(pnj.entity_id) : undefined;
    if (!v) return false;
    const marque = marqueDeCoeurLu(pnj.id);
    const cible = lignes
      .filter((l) => l.id !== pnj.id && campDe(l) !== campDe(pnj) && auCombat(l) && !estObjetDeSort(l) && contactEntre(pnj, l) === true && !clesDEtats(l).includes(marque))
      .sort((a, b) => Number(b.id === pj.id) - Number(a.id === pj.id))[0];
    if (!cible) return false;
    const type = cible.id === pj.id ? "humanoid" : ((cible.entity_id ? statblocks.get(cible.entity_id)?.creature_type : undefined) ?? "").toLowerCase();
    const dOffice = v.ratentDOffice.some((t) => type.startsWith(t));
    const jet = resoudreJetPnj(await sauvegardeDe(cible, v.ability), v.dc, serverRng, dOffice ? "fail" : null);
    const lu = jet.automatique ? "ratée d'office" : `${jet.total} (dé : ${jet.naturel}) contre DD ${v.dc}`;
    await toucher(cible, 0, [marque]);
    faits.push(
      jet.reussi
        ? `${pnj.label} sonde le cœur de ${cible.label} (${abilityName(v.nom)} ; sauvegarde de ${ABILITY_LABELS[v.ability]} : ${lu}), en vain.`
        : `${pnj.label} sonde le cœur de ${cible.label} (${abilityName(v.nom)} ; sauvegarde de ${ABILITY_LABELS[v.ability]} : ${lu}) et connaît désormais ses émotions et son alignement.`
    );
    return true;
  };
  /**
   * V4-184 — le Cauchemar de l'incube, son action bonus (Recharge 6) : un ennemi debout et éveillé à sa portée (18 m
   * sur le plan ; sans plan, toujours), celui à 20 PV ou moins d'abord, puis le personnage, fait une sauvegarde de
   * Sagesse. Ratée : à 20 PV ou moins, il s'endort une heure (Inconscient tenu par un effet que des dégâts font
   * tomber, et qu'une action à son contact secoue : `reveilleParUneAction`) ; sinon, 4d8 dégâts psychiques. Vrai si le
   * tour s'arrête (une réaction du personnage aux dégâts subis).
   */
  const cauchemar = async (pnj: CombatParticipantRow): Promise<boolean> => {
    const c = pnj.entity_id ? cauchemars.get(pnj.entity_id) : undefined;
    if (!c || bonusJoues.has(pnj.id) || (pv.get(pnj.id) ?? 0) <= 0) return false;
    const cle = abilityKey(c.nom);
    if (!usageDisponible(pnj)(cle)) return false;
    const loin = (l: CombatParticipantRow) => (at[pnj.id] && at[l.id] ? distance(at[pnj.id]!, at[l.id]!) : 0);
    const cible = lignes
      .filter((l) => l.id !== pnj.id && campDe(l) !== campDe(pnj) && auCombat(l) && !estObjetDeSort(l) && !clesDEtats(l).includes("unconscious") && loin(l) <= c.portee + 0.01)
      .sort((a, b) => Number(issueDuCauchemar(c, pv.get(b.id) ?? 0) === "endort") - Number(issueDuCauchemar(c, pv.get(a.id) ?? 0) === "endort") || Number(b.id === pj.id) - Number(a.id === pj.id))[0];
    if (!cible) return false;
    depenserActionBonus(pnj, cle);
    const nom = abilityName(c.nom);
    const jet = resoudreJetPnj(await sauvegardeDe(cible, c.ability), c.dc, serverRng, null);
    const lu = `sauvegarde de ${ABILITY_LABELS[c.ability]} : ${jet.total} (dé : ${jet.naturel}) contre DD ${c.dc}`;
    if (jet.reussi) {
      faits.push(`${pnj.label} plonge ${cible.label} dans un cauchemar (${nom}, action bonus ; ${lu}) : ${cible.label} s'en arrache.`);
      return false;
    }
    if (issueDuCauchemar(c, pv.get(cible.id) ?? 0) === "endort") {
      await toucher(cible, 0, ["unconscious"]);
      await tenirLEtatDuSort(cible, { sortKey: cle, nom, etats: ["unconscious"], concentration: false, repete: null, lanceurId: pnj.id, rounds: c.rounds, finSurDegats: true });
      faits.push(`${pnj.label} plonge ${cible.label} dans un cauchemar (${nom}, action bonus ; ${lu}) : ${cible.label} sombre dans un sommeil agité pour une heure, jusqu'à subir des dégâts ou qu'une créature à son contact l'éveille.`);
      return false;
    }
    let degats = c.des.bonus;
    for (let i = 0; i < c.des.count; i++) degats += serverRng.nextInt(c.des.faces) + 1;
    faits.push(`${pnj.label} plonge ${cible.label} dans un cauchemar (${nom}, action bonus ; ${lu}) : ${degats} dégâts ${DAMAGE_TYPE_LABELS_FR[c.type] ?? c.type}.`);
    if (cible.id === pj.id) return degatsSansAttaqueSurLePj(pnj, degats, c.type, `${nom} de ${pnj.label} atteint ${pj.label}`);
    await toucher(cible, degats, [], [c.type]);
    return false;
  };
  /**
   * V4-184 — l'action bonus d'une créature convoquée (la monture d'outre-monde), une fois jusqu'à un Repos long (son
   * usage sur sa ligne) : le Contact guérisseur d'abord, sur l'allié à son contact tombé à la moitié de ses PV ou moins
   * (son maître d'abord) ; sinon le Regard fiélon sur sa cible ordonnée, ou l'ennemi le plus proche, à sa portée et pas
   * encore effrayé : une sauvegarde de Sagesse contre le DD de son maître ; ratée, Effrayé jusqu'à la fin du prochain
   * tour du maître.
   */
  /**
   * V4-197 (Convocation de fée) — la Foulée féerique de l'esprit, son action Bonus à chaque tour, avant son action : il
   * se téléporte (sa portée, sur le plan) au plus près de sa cible quand il n'est pas à son contact, puis son humeur
   * joue. Furibonde : l'avantage à sa prochaine attaque de ce tour. Rieuse : la créature ennemie qu'il voit à 3 m ou
   * moins (sa cible d'abord), pas déjà charmée ni immunisée, fait une sauvegarde de Sagesse contre le DD de son maître ;
   * ratée, Charmée par son maître et par lui, 1 minute ou jusqu'à ce qu'elle subisse des dégâts. Espiègle : un cube de
   * 3 m de ténèbres magiques sur un point à 1,50 m de lui (sur sa cible à son contact, sinon sur lui), sur son objet de
   * sort, jusqu'à la fin de son prochain tour. Sans plan, la téléportation et le cube restent au récit.
   */
  const jouerLaFoulee = async (pnj: CombatParticipantRow, convoque: ConvoqueEnScene, visee: CombatParticipantRow | undefined, f: Extract<NonNullable<ConvoqueEnScene["bonus"]>[number], { kind: "foulee" }>) => {
    depenserActionBonus(pnj, null);
    const loin = (l: CombatParticipantRow) => (at[pnj.id] && at[l.id] ? distance(at[pnj.id]!, at[l.id]!) : null);
    const ennemi = (l: CombatParticipantRow) => l.is_ally !== pnj.is_ally && auCombat(l) && !estObjetDeSort(l);
    const cible = visee && ennemi(visee) ? visee : lignes.filter(ennemi).sort((a, b) => (loin(a) ?? 0) - (loin(b) ?? 0))[0];
    let saut = "";
    const ecart = cible ? loin(cible) : null;
    if (cible && ecart !== null && ecart > CONTACT_METRES + 1e-9) {
      const arrivee = sauterVers(null, pnj, cible, f.portee);
      const franchi = arrivee && at[pnj.id] ? await franchirParTeleport(pnj, at[pnj.id]!, arrivee.point) : null;
      if (franchi) faits.push(franchi.phrase);
      if (arrivee && (!franchi || franchi.reussi)) {
        await deplacer(pnj, arrivee.point);
        saut = arrivee.contact ? ` au contact ${deNom(cible.label)}` : ` vers ${cible.label} (${metresFr(arrivee.metres)})`;
      }
    } else if (cible && ecart === null) saut = ` près ${deNom(cible.label)}`;
    faits.push(`${pnj.label} use de sa ${f.nom} (action bonus) : elle se téléporte${saut || " d'un pas, sur place"}.`);
    if (f.humeur === "furibonde") {
      avantagesDeFoulee.add(pnj.id);
      faits.push(`Furibonde, elle aura l'avantage à sa prochaine attaque de ce tour.`);
      return;
    }
    if (f.humeur === "rieuse" && f.dc !== null) {
      const proche = (l: CombatParticipantRow) => {
        const d = loin(l);
        return d !== null ? d <= 3 + 0.01 : contactEntre(pnj, l) !== false;
      };
      const immunise = (l: CombatParticipantRow) => (l.entity_id ? (statblocks.get(l.entity_id)?.defenses?.condition_immunities ?? []) : []).some((x) => /^(?:charm|charme)/i.test(x.normalize("NFD").replace(/\p{M}/gu, "")));
      const prend = (l: CombatParticipantRow) => ennemi(l) && proche(l) && !clesDEtats(l).includes("charmed") && !immunise(l);
      const charmee = cible && prend(cible) ? cible : lignes.filter(prend).sort((a, b) => (loin(a) ?? 0) - (loin(b) ?? 0))[0];
      if (!charmee) return;
      const jet = resoudreJetPnj(await sauvegardeDe(charmee, "wis"), f.dc, serverRng, null);
      const lu = `sauvegarde de Sagesse : ${jet.total} (dé : ${jet.naturel}) contre DD ${f.dc}`;
      if (jet.reussi) {
        faits.push(`Rieuse, elle charme ${charmee.label} d'un éclat de rire (${lu}), sans effet.`);
        return;
      }
      const maitre = lignes.find((l) => l.entity_id === convoque.maitreId);
      await toucher(charmee, 0, ["charmed"]);
      await tenirLEtatDuSort(charmee, { sortKey: f.cle, nom: f.nom, etats: ["charmed"], concentration: false, repete: null, lanceurId: maitre?.id ?? pnj.id, rounds: 10, finSurDegats: true });
      faits.push(`Rieuse, elle charme ${charmee.label} d'un éclat de rire (${lu}) : Charmé par ${maitre?.label ?? pnj.label} et par elle, 1 minute ou jusqu'à ce qu'il subisse des dégâts.`);
      return;
    }
    if (f.humeur === "espiegle") {
      if (!surLePlanPnj(pnj)) {
        faits.push(`Espiègle, elle emplit de ténèbres magiques un cube de 3 m tout près d'elle, jusqu'à la fin de son prochain tour.`);
        return;
      }
      const surLaCible = cible && at[cible.id] && contactEntre(pnj, cible) === true;
      const centre = surLaCible ? at[cible.id]! : at[pnj.id]!;
      const objet = await insertSummonedParticipant(supabase, {
        id: randomUUID(),
        summoner: { ...pnj, pos_x: centre.x, pos_y: centre.y },
        ruleKey: CLE_TENEBRES_DE_FOULEE,
        label: `Ténèbres (${f.nom})`,
        ac: null,
        hpMax: null,
        controlledBy: null,
        sourceRuleKey: CLE_TENEBRES_DE_FOULEE,
      });
      const effet = { ...effetDEtatsDuSort({ sortKey: CLE_TENEBRES_DE_FOULEE, nom: objet.label, porteur: `participant:${pnj.id}`, lanceurId: pnj.id, etats: [], concentration: false, repete: null, round: combat.round, finDuProchainTourDuPorteur: true }), zone: zoneDeTenebresDeFoulee() };
      const row = effectToRow(effet, CLE_TENEBRES_DE_FOULEE);
      await insertFeatureEffect(supabase, {
        campaignId: params.campaignId,
        bearer: { participantId: pnj.id },
        label: row.label,
        sourceKey: row.source_key,
        modifiers: row.modifiers as unknown as Json,
        duration: row.duration as unknown as Json,
        payload: row.payload as unknown as Json,
      });
      faits.push(`Espiègle, elle emplit de ténèbres magiques un cube de 3 m ${surLaCible ? `sur ${cible!.label}` : "autour d'elle"}, jusqu'à la fin de son prochain tour : aucune lumière ni vision dans le noir n'y perce.`);
    }
  };
  type SoinEnScene = Extract<NonNullable<ConvoqueEnScene["bonus"]>[number], { kind: "soin" }>;
  /** Ceux de son camp tombés à la moitié de leurs PV ou moins, le personnage d'abord, puis les plus bas. */
  const alliesASoigner = (pnj: CombatParticipantRow) =>
    lignes
      .filter((l) => l.id !== pnj.id && l.is_ally === pnj.is_ally && !estObjetDeSort(l) && l.hp_max !== null && (pv.get(l.id) ?? 0) <= l.hp_max / 2 && !soinsEmpeches(l))
      .sort((a, b) => Number(b.id === pj.id) - Number(a.id === pj.id) || (pv.get(a.id) ?? 0) - (pv.get(b.id) ?? 0));
  const poserLeSoin = (pnj: CombatParticipantRow, soin: SoinEnScene, blesse: CombatParticipantRow, cout: string) => {
    const montant = lancerDes(soin, serverRng);
    const avant = pv.get(blesse.id) ?? 0;
    pv.set(blesse.id, Math.min(blesse.hp_max ?? avant + montant, avant + montant));
    effets.push({ action: "heal", who: `participant:${blesse.id}`, amount: montant });
    faits.push(`${pnj.label} pose son ${soin.nom} sur ${blesse.label} (${cout}) : ${montant} points de vie rendus.`);
  };
  /**
   * V4-258 — le soin qui coûte son action (une fois) : elle le pose plutôt que d'attaquer quand un allié à la moitié de
   * ses PV est à son contact, ou qu'elle peut le rejoindre sur le plan. Vrai si son action est prise.
   */
  const soignerPlutotQuAttaquer = async (pnj: CombatParticipantRow, convoque: ConvoqueEnScene): Promise<boolean> => {
    const utilises = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
    const soin = (convoque.bonus ?? []).find((b): b is SoinEnScene => b.kind === "soin" && b.action === true && !(utilises[b.cle] ?? 0));
    const blesses = soin ? alliesASoigner(pnj) : [];
    if (!soin || blesses.length === 0) return false;
    let blesse = blesses.find((l) => contactEntre(pnj, l) ?? true);
    if (!blesse && plan && convoque.vitesse) {
      const terrain = await terrainDuPnj(pnj);
      const metres = vitesseDuPnj(pnj, convoque.vitesse.metres);
      blesse = blesses.find((l) => allerVers(plan!, at, pnj.id, l.id, metres, convoque.vitesse?.vol ? { vole: true } : {}, terrain)?.contact);
      const pas = blesse ? await avancerVers(pnj, convoque, blesse) : null;
      if (!blesse || !pas?.contact) return false;
      faits.push(`${pnj.label} rejoint ${blesse.label} (${metresFr(pas.metres)}).`);
    }
    if (!blesse) return false;
    usagesApres.set(pnj.id, depenserUsage(utilises, soin.cle));
    poserLeSoin(pnj, soin, blesse, "son action");
    return true;
  };
  const bonusDuConvoque = async (pnj: CombatParticipantRow, convoque: ConvoqueEnScene, visee: CombatParticipantRow | undefined) => {
    if (bonusJoues.has(pnj.id)) return;
    const utilises = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
    const libres = (convoque.bonus ?? []).filter((b) => !(utilises[b.cle] ?? 0));
    const loin = (l: CombatParticipantRow) => (at[pnj.id] && at[l.id] ? distance(at[pnj.id]!, at[l.id]!) : 0);
    const foulee = libres.find((b) => b.kind === "foulee");
    if (foulee?.kind === "foulee") {
      await jouerLaFoulee(pnj, convoque, visee, foulee);
      return;
    }
    const soin = libres.find((b) => b.kind === "soin" && !b.action);
    if (soin?.kind === "soin") {
      const blesse = alliesASoigner(pnj).find((l) => contactEntre(pnj, l) ?? true);
      if (blesse) {
        depenserActionBonus(pnj, soin.cle);
        poserLeSoin(pnj, soin, blesse, "action bonus");
        return;
      }
    }
    const regard = libres.find((b) => b.kind === "regard");
    if (regard?.kind !== "regard") return;
    const prend = (l: CombatParticipantRow) => l.is_ally !== pnj.is_ally && auCombat(l) && !estObjetDeSort(l) && !clesDEtats(l).includes(regard.etat) && loin(l) <= regard.portee + 0.01;
    const cible = visee && prend(visee) ? visee : lignes.filter(prend).sort((a, b) => loin(a) - loin(b))[0];
    if (!cible) return;
    depenserActionBonus(pnj, regard.cle);
    const jet = resoudreJetPnj(await sauvegardeDe(cible, regard.ability), regard.dc, serverRng, null);
    const lu = `sauvegarde de ${ABILITY_LABELS[regard.ability]} : ${jet.total} (dé : ${jet.naturel}) contre DD ${regard.dc}`;
    if (jet.reussi) {
      faits.push(`${pnj.label} darde son ${regard.nom} sur ${cible.label} (action bonus ; ${lu}), sans effet.`);
      return;
    }
    await toucher(cible, 0, [regard.etat]);
    await tenirLEtatDuSort(cible, { sortKey: regard.cle, nom: regard.nom, etats: [regard.etat], concentration: false, repete: null, lanceurId: pnj.id, finDuProchainTourDe: convoque.maitreId });
    faits.push(`${pnj.label} darde son ${regard.nom} sur ${cible.label} (action bonus ; ${lu}) : ${cible.label} prend peur (Effrayé) jusqu'à la fin du prochain tour de ${pj.label}.`);
  };
  /**
   * V4-184 — la Destruction de métal de l'oxydeur, son action, sur le plan : aucun ennemi à son contact, il ronge le
   * meuble de métal à sa portée qui le sépare de l'ennemi le plus proche (une grille, une herse) ; le meuble devient
   * brisé (une retouche `break` du plan de la pièce), un passage à double coût. Vrai s'il l'a fait. Coût : le bloc
   * « Plans des pièces » relu et une écriture, seulement quand un tel meuble est là.
   */
  const rongerLeMetal = async (pnj: CombatParticipantRow): Promise<boolean> => {
    const p = pnj.entity_id ? destructionsDeMetal.get(pnj.entity_id) : undefined;
    if (!p || !plan || !cleDeLaPiece || !at[pnj.id]) return false;
    const ennemis = lignes.filter((l) => campDe(l) !== campDe(pnj) && auCombat(l) && !estObjetDeSort(l) && at[l.id]);
    if (ennemis.length === 0 || ennemis.some((l) => contactEntre(pnj, l) === true)) return false;
    const proche = [...ennemis].sort((a, b) => distance(at[pnj.id]!, at[a.id]!) - distance(at[pnj.id]!, at[b.id]!))[0]!;
    const meuble = metalARonger(p, plan.furniture, at[pnj.id]!, at[proche.id]!);
    if (!meuble) return false;
    const r = await ajouterRetouchesAuPlan(supabase, { locationId: scene.locationId, spaceKey: cleDeLaPiece, edits: [{ kind: "break", id: meuble.id }], callerId: params.callerId, changeSource: "user", scene });
    if (!r.ok) {
      console.error("V4-184 : la Destruction de métal n'a pas pu être notée au plan", scene.locationId, r.reason);
      return false;
    }
    plan = { ...plan, furniture: plan.furniture.map((f) => (f.id === meuble.id ? { ...f, broken: true } : f)) };
    faits.push(`${pnj.label} ronge ${meuble.landmark} (${abilityName(p.nom)}) : le métal tombe en rouille et ouvre un passage vers ${proche.label}.`);
    return true;
  };
  /**
   * V4-184 — les Rugissements du sphinx valeureux, son action tant qu'un usage reste : le rugissement qui vient (ses
   * usages dépensés le disent), sur ses ennemis dans l'émanation. `null` : il ne rugit pas.
   */
  const rugir = async (pnj: CombatParticipantRow): Promise<"pause" | "fini" | "suite" | null> => {
    const r = pnj.entity_id ? rugissements.get(pnj.entity_id) : undefined;
    const res = r && pnj.entity_id ? ressources.get(pnj.entity_id)?.find((x) => x.key === r.cle) : undefined;
    if (!r || !res) return null;
    const utilises = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
    if (usagesRestants(utilises, res) <= 0) return null;
    const cap = r.rugissements[Math.min(utilises[r.cle] ?? 0, r.rugissements.length - 1)]!;
    const ids = ciblesDeCapacite(pnj, cap, null);
    if (ids.length === 0) return null;
    usagesApres.set(pnj.id, depenserUsage(utilises, r.cle));
    faits.push(`${pnj.label} rugit (${r.nom} : ${abilityName(cap.name)}).`);
    return jouerCapacite(pnj, cap, ids);
  };
  /**
   * V4-184 — qui est envoûté par son chant marche vers elle au plus direct, de toute sa Vitesse, jusqu'à son contact.
   * Choix d'auteur : joué au début du tour de la harpie (le personnage envoûté, Neutralisé, ne joue pas son tour).
   */
  const attirerParLeChant = async (pnj: CombatParticipantRow) => {
    const chant = pnj.entity_id ? chants.get(pnj.entity_id) : undefined;
    if (!chant || (pv.get(pnj.id) ?? 0) <= 0) return;
    for (const l of lignes) {
      if (l.id === pnj.id || !estAttirePar(clesDEtats(l), pnj.id) || (pv.get(l.id) ?? 0) <= 0 || contactEntre(pnj, l) === true) continue;
      if (l.id === pj.id) ficheDuPj ??= pj.entity_id ? await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr") : undefined;
      const vitesse = l.id === pj.id ? feetToPlanMetres(ficheDuPj?.sheet.speed.value ?? 30) : vitesseDuMilieu(l);
      faits.push(await pousseeDuPnj(pnj, l, vitesse, { quoi: `${abilityName(chant.cap.name)} (envoûtement)`, sens: "attirer", sansLimiteDeTaille: true }));
    }
  };
  /**
   * V4-184 — la Domination de l'esprit de l'aboleth (2/jour), que sa multiattaque utilise « si elle est disponible » à
   * la place de Dévorer les souvenirs : un ennemi debout à 9 m (sans plan, toujours), pas encore Charmé ni sous un ordre
   * imposé, sa cible du tour d'abord, puis le personnage, fait une sauvegarde de Sagesse. Ratée : Charmé, il se bat pour
   * le camp de l'aboleth (l'ordre « Sers ») tant qu'il vit, et refait la sauvegarde à chaque dégât subi (un seul effet,
   * `effetDeDomination`). Vrai s'il l'a tentée (son usage est dépensé, réussie ou non).
   */
  const dominer = async (pnj: CombatParticipantRow, visee: CombatParticipantRow): Promise<"pause" | "fait" | null> => {
    const d = pnj.entity_id ? dominations.get(pnj.entity_id) : undefined;
    if (!d) return null;
    const cle = abilityKey(d.nom);
    if (!usageDisponible(pnj)(cle)) return null;
    const loin = (l: CombatParticipantRow) => (at[pnj.id] && at[l.id] ? distance(at[pnj.id]!, at[l.id]!) : 0);
    const prend = (l: CombatParticipantRow) =>
      l.id !== pnj.id && campDe(l) !== campDe(pnj) && auCombat(l) && !estObjetDeSort(l) && !clesDEtats(l).includes("charmed") && !(l.id === pj.id ? pjSousConduite : conduites.has(l.id)) && loin(l) <= d.portee + 0.01;
    const cible = prend(visee) ? visee : lignes.filter(prend).sort((a, b) => Number(b.id === pj.id) - Number(a.id === pj.id) || loin(a) - loin(b))[0];
    if (!cible) return null;
    usagesApres.set(pnj.id, depenserUsage(usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>), cle));
    const bonus = await sauvegardeDe(cible, d.ability);
    const avantage = cible.id === pj.id && ficheDuPj && avantageDeSauvegardeDeLaFiche(ficheDuPj.sheet, d.ability, etatsActuels(cible)) === "advantage";
    const jet = resoudreJetPnj(bonus, d.dc, serverRng, avantage ? "advantage" : null);
    const nom = abilityName(d.nom);
    const carac = ABILITY_LABELS[d.ability];
    const lu = `sauvegarde de ${carac} : ${jet.total} (dé : ${jet.naturel}) contre DD ${d.dc}`;
    if (jet.reussi) {
      faits.push(`${pnj.label} tente de dominer l'esprit de ${cible.label} (${nom} ; ${lu}) : ${cible.label} lui résiste.`);
      return "fait";
    }
    // Le personnage qui rate : une réaction de sa fiche peut changer l'issue (Contre-charme, Indomptable) ; le tour attend.
    if (cible.id === pj.id && (pv.get(pj.id) ?? 0) > 0 && ficheDuPj) {
      const fenetre = await fenetreSurSauvegardeDuPj(supabase, {
        campaignId: params.campaignId,
        callerId: params.callerId,
        locale: params.locale ?? "fr",
        pc: ficheDuPj,
        pnjParticipantId: pnj.id,
        label: `${nom} : sauvegarde de ${carac} de ${pj.label}, ${jet.total} contre DD ${d.dc}`,
        natural: jet.naturel,
        total: jet.total,
        dc: d.dc,
        conditions: ["charmed"],
      });
      if (fenetre.kind === "window") {
        pause = {
          combatId: combat.id,
          pnjParticipantId: pnj.id,
          ...(avantLePjSeulement ? { avantLePj: true } : {}),
          naturel: jet.naturel,
          total: jet.total,
          degats: 0,
          critique: false,
          ca: 0,
          phrase: `${pnj.label} tente de dominer l'esprit de ${pj.label} (${nom}) : ${pj.label} rate sa sauvegarde de ${carac} (${jet.total} contre DD ${d.dc})`,
          types: "",
          sauvegardeDuPj: { nom, ability: d.ability, dc: d.dc, degatsLances: 0, typeDegats: null, etat: "charmed", moitie: false, domination: true },
        };
        faits.push(`${pnj.label} tente de dominer l'esprit de ${pj.label} (${nom}) : ${pj.label} rate sa sauvegarde de ${carac} (${jet.total} contre DD ${d.dc})… ${pj.label} peut réagir.`);
        return "pause";
      }
      if (fenetre.names && fenetre.reussi) {
        faits.push(`${pnj.label} tente de dominer l'esprit de ${pj.label} (${nom}) : ${pj.label} réussit sa sauvegarde de ${carac} après ${fenetre.names}.`);
        return "fait";
      }
    }
    await poserLaDomination(pnj, cible, d);
    faits.push(`${pnj.label} domine l'esprit de ${cible.label} (${nom} ; ${lu}) : Charmé, ${cible.label} se bat pour son camp tant que ${pnj.label} vit, et refait la sauvegarde à chaque blessure.`);
    return "fait";
  };
  /** V4-184 — l'effet de la Domination posé sur qui a raté (un seul : Charmé, l'ordre « Sers », la sauvegarde à chaque dégât). */
  const poserLaDomination = async (pnj: CombatParticipantRow, cible: CombatParticipantRow, d: ProfilDeDomination) => {
    const cle = abilityKey(d.nom);
    const parEntite = cible.id === pj.id && pj.entity_id !== null;
    const effet = effetDeDomination(d, { cle, porteur: parEntite ? pj.entity_id! : `participant:${cible.id}`, source: `participant:${pnj.id}`, round: combat.round });
    const row = effectToRow(effet, cle);
    const ecrit = await insertFeatureEffect(supabase, {
      campaignId: params.campaignId,
      bearer: parEntite ? { entityId: pj.entity_id! } : { participantId: cible.id },
      label: row.label,
      sourceKey: row.source_key,
      modifiers: row.modifiers as unknown as Json,
      duration: row.duration as unknown as Json,
      payload: row.payload as unknown as Json,
    });
    await toucher(cible, 0, ["charmed"]);
    charmesPar.add(`${cible.id}:${pnj.id}`);
    if (cible.id === pj.id) pjSousConduite = true;
    else conduites.set(cible.id, { ...effet, instanceId: ecrit?.id ?? effet.instanceId });
  };
  /** V4-184 — après ses attaques, la capacité que sa multiattaque utilise en plus (Regard effroyable de la momie). Rend `true` si le tour s'arrête. */
  const capacitesCiteesApres = async (pnj: CombatParticipantRow, cible: CombatParticipantRow): Promise<boolean> => {
    // V4-184 : « uses either Consume Memories or Dominate Mind if available » : la Domination d'abord, tant qu'elle reste.
    const domine = (pv.get(pnj.id) ?? 0) > 0 ? await dominer(pnj, cible) : null;
    if (domine === "pause") return true;
    if (domine === "fait") return false;
    const caps = pnj.entity_id ? capacitesDeMultiattaque.get(pnj.entity_id) : undefined;
    if (!caps || (pv.get(pnj.id) ?? 0) <= 0) return false;
    for (const cap of caps) {
      const ids = ciblesDeCapacite(pnj, cap, cible);
      if (ids.length === 0) continue;
      if ((await jouerCapacite(pnj, cap, ids)) !== "suite") return true;
    }
    return false;
  };
  /**
   * V4-184 — Ramener : l'enlaceur tire toutes les créatures qu'il empoigne, l'ettercap une créature entravée (par sa
   * toile : le moteur ne garde pas la source d'une entrave, il prend un ennemi entravé à sa portée), le personnage
   * d'abord. Déjà à son contact, la proie n'est pas tirée. Rend `true` s'il a tiré quelqu'un.
   */
  const ramener = async (pnj: CombatParticipantRow): Promise<boolean> => {
    const r = pnj.entity_id ? ramenes.get(pnj.entity_id) : undefined;
    if (!r || (pv.get(pnj.id) ?? 0) <= 0) return false;
    const p = r.profil;
    const camp = campDe(pnj);
    const aPortee = (l: CombatParticipantRow) => {
      if (p.portee === null) return true;
      if (at[pnj.id] && at[l.id]) return distance(at[pnj.id]!, at[l.id]!) <= p.portee + 0.01;
      return !(l.id === pj.id && pnj.entity_id && zones.get(pnj.entity_id) === "far");
    };
    const liees =
      p.etat === "grappled"
        ? prises.filter((x) => x.sourceId === pnj.id).flatMap((x) => lignes.filter((l) => l.id === x.cibleId))
        : lignes.filter((l) => campDe(l) !== camp && clesDEtats(l).includes("restrained"));
    const proies = liees.filter((l) => (pv.get(l.id) ?? 0) > 0 && contactEntre(pnj, l) !== true && aPortee(l)).sort((a, b) => Number(b.id === pj.id) - Number(a.id === pj.id));
    const tirees = p.toutes ? proies : proies.slice(0, 1);
    if (tirees.length === 0) return false;
    if (!r.parLaMultiattaque) depenserActionBonus(pnj, null);
    for (const l of tirees) faits.push(await pousseeDuPnj(pnj, l, p.metres, { quoi: `${abilityName(p.nom)}${r.parLaMultiattaque ? "" : " (action bonus)"}`, sens: "attirer", sansLimiteDeTaille: true }));
    return true;
  };
  /**
   * V4-184 — le Regard troublant, juste avant le tour du personnage (« starts its turn within 30 feet ») : sa
   * réaction, une sauvegarde sans fenêtre de réaction ; ratée, l'état jusqu'à la fin de son tour (l'effet tombe avec
   * la fin du round qui suit, juste après le tour du diable), réussie, l'immunité.
   */
  const regardsAvantLeTourDuPj = async () => {
    if (regards.size === 0 || (pv.get(pj.id) ?? 0) <= 0) return;
    for (const l of lignes) {
      const g = l.entity_id ? regards.get(l.entity_id) : undefined;
      if (!g || !auCombat(l) || !peutReagir(l, scene, definitions) || !reactionLibreCeRound(usageDe(l), combat.round)) continue;
      const cap = g.sauvegarde;
      if (estImmunise(clesDEtats(pj), abilityKey(cap.name), l.id) || (cap.failCondition !== null && clesDEtats(pj).includes(cap.failCondition))) continue;
      const d = at[l.id] && at[pj.id] ? distance(at[l.id]!, at[pj.id]!) : null;
      if (d !== null ? d > g.metres + 0.01 : l.entity_id !== null && zones.get(l.entity_id) === "far") continue;
      await depenserReaction(supabase, l, combat, params.callerId);
      const jet = resoudreJetPnj(await sauvegardeDe(pj, cap.ability), cap.dc, serverRng);
      const lu = `sauvegarde de ${ABILITY_LABELS[cap.ability]} : ${jet.total} (dé : ${jet.naturel}) contre DD ${cap.dc}`;
      if (jet.reussi) {
        faits.push(`${pj.label} soutient le regard ${deNom(l.label)} (${abilityName(cap.name)}, réaction ; ${lu}) et n'y sera plus sensible.`);
        await immuniserSiReussie(cap, pj, true, l);
        continue;
      }
      const etats = cap.failCondition ? [cap.failCondition] : [];
      faits.push(`${pj.label} croise le regard ${deNom(l.label)} (${abilityName(cap.name)}, réaction ; ${lu}) : ${etats.map(etatFr).join(", ")} jusqu'à la fin de son tour.`);
      await toucher(pj, 0, etats);
      await tenirSiRepetee(cap, pj, etats, l);
    }
  };
  /**
   * V4-184 — le Cri de guerre (géant du givre), en action bonus au début de son tour : l'avantage de son cri d'avant
   * tombe (« until the start of the giant's next turn »), puis, sa recharge prête et un ennemi debout, des PV
   * temporaires et l'avantage aux attaques, sur lui ou sur l'allié au contact qui n'en a pas (`cibleDuCri`).
   */
  const criDeGuerre = async (pnj: CombatParticipantRow, allies: readonly CombatParticipantRow[], sansBonus: boolean) => {
    const marque = marqueDeCriDeGuerre(pnj.id);
    // Son cri d'avant tombe, sauf sur qui le reçoit de nouveau (la marque y reste).
    const tomber = (garder: string | null) => {
      for (const l of lignes) if (l.id !== garder && clesDEtats(l).includes(marque)) retirerMarque(l, marque);
    };
    const c = pnj.entity_id ? cris.get(pnj.entity_id) : undefined;
    const camp = campDe(pnj);
    if (!c || sansBonus || bonusJoues.has(pnj.id) || (pv.get(pnj.id) ?? 0) <= 0 || (c.usage && !usageDisponible(pnj)(c.usage)) || !lignes.some((l) => campDe(l) !== camp && auCombat(l))) {
      tomber(null);
      return;
    }
    const auContact = (l: CombatParticipantRow) => lignes.some((e) => campDe(e) !== camp && auCombat(e) && contactEntre(l, e) === true);
    const versCri = (l: CombatParticipantRow) => ({ id: l.id, pv: pv.get(l.id) ?? 0, pvTemporaires: l.temp_hp ?? 0, auContact: auContact(l), ligne: l });
    const cible = cibleDuCri(versCri(pnj), allies.filter((l) => l.id !== pnj.id && l.id !== pj.id && auCombat(l) && !estObjetDeSort(l)).map(versCri));
    tomber(cible?.id ?? null);
    if (!cible) return;
    const { count, faces, bonus } = c.pvTemporaires;
    let pvTemp = bonus;
    for (let i = 0; i < count; i++) pvTemp += serverRng.nextInt(faces) + 1;
    effets.push({ action: "temp_hp", who: `participant:${cible.id}`, amount: pvTemp });
    if (!clesDEtats(cible.ligne).includes(marque)) await toucher(cible.ligne, 0, [marque]);
    depenserActionBonus(pnj, c.usage);
    faits.push(`${pnj.label} pousse son ${abilityName(c.nom)} (action bonus) : ${cible.id === pnj.id ? "il" : cible.ligne.label} gagne ${pvTemp} points de vie temporaires et l'avantage à ses attaques jusqu'au prochain tour ${deNom(pnj.label)}.`);
  };
  /** V4-184 — sa capacité à sauvegarde en action bonus (Gémissement du manteleur). Rend `true` si le tour s'arrête. */
  const capaciteBonus = async (pnj: CombatParticipantRow): Promise<boolean> => {
    const caps = pnj.entity_id ? capacitesBonus.get(pnj.entity_id) : undefined;
    if (!caps || bonusJoues.has(pnj.id) || (pv.get(pnj.id) ?? 0) <= 0) return false;
    for (const cap of caps) {
      // V4-184 : bornée (Recharge 4-6 du basilic), seulement quand l'usage reste ; il est dépensé.
      const cle = abilityKey(cap.name);
      const bornee = ressources.get(pnj.entity_id!)?.some((r) => r.key === cle) === true;
      if (bornee && !usageDisponible(pnj)(cle)) continue;
      const ids = ciblesDeCapacite(pnj, cap, null);
      if (ids.length === 0) continue;
      depenserActionBonus(pnj, bornee ? cle : null);
      return (await jouerCapacite(pnj, cap, ids)) !== "suite";
    }
    return false;
  };
  /**
   * V4-114 (C18) — la conduite imposée par le sort d'un PNJ (l'ordre d'Injonction, la table de Confusion), rangée sur
   * la ligne de qui a raté (le personnage : son entité), comme `soloSpells` pour le personnage qui lance. Son état
   * (Charmé de Suggestion) suit le chemin des sorts qui imposent ; l'effet ne porte que la conduite. Une cible qui
   * joue plus loin dans ce tour des PNJ la suit déjà.
   */
  const poserLesConduites = async (poses: readonly ActiveDurableEffect[], lanceur: CombatParticipantRow, sortKey: string, nom: string, quoi: string) => {
    for (const c of poses) {
      const ligne = lignes.find((l) => l.id === c.bearer);
      if (!ligne || !c.conduct || (pv.get(ligne.id) ?? 0) <= 0) continue;
      const parEntite = ligne.id === pj.id && pj.entity_id !== null;
      const porteur = parEntite ? pj.entity_id! : `participant:${ligne.id}`;
      // L'ordre d'un seul tour (Injonction) finit avec le prochain tour du porteur, sous la clé que lisent ses fins de tour.
      const effet: ActiveDurableEffect = { ...c, bearer: porteur, source: `participant:${lanceur.id}`, label: nom, conditions: [], untilTurnEnd: c.untilTurnEnd ? { ...c.untilTurnEnd, actor: porteur } : null };
      const row = effectToRow(effet, sortKey);
      const ecrit = await insertFeatureEffect(supabase, {
        campaignId: params.campaignId,
        bearer: parEntite ? { entityId: pj.entity_id! } : { participantId: ligne.id },
        label: row.label,
        sourceKey: row.source_key,
        modifiers: row.modifiers as unknown as Json,
        duration: row.duration as unknown as Json,
        payload: row.payload as unknown as Json,
      });
      if (ligne.id === pj.id) pjSousConduite = true;
      else conduites.set(ligne.id, { ...effet, instanceId: ecrit.id });
      faits.push(c.conduct.table ? `${ligne.label} est sous ${quoi} : son comportement se tire au d${c.conduct.table.die} au début de chacun de ses tours.` : c.untilTurnEnd ? `${ligne.label} suivra l'ordre à son prochain tour.` : `${ligne.label} suit l'ordre tant que dure le sort.`);
    }
  };
  /** Les dégâts et les états d'un coup qui porte, sur la ligne de la cible. */
  const toucher = async (cible: CombatParticipantRow, degats: number, etats: readonly string[], types: readonly string[] = [], parts?: readonly PartDeDegats[]) => {
    if (degats > 0) {
      const coup = await coupPorte(cible.id, degats, types, parts);
      effets.push(coup);
      if (cible.id === pj.id && coup.amount > 0) coupsSurPj.push(coup.amount);
      if (coup.amount > 0) marquerSubis(cible, types);
    }
    for (const key of etats) effets.push({ action: "apply_condition", who: `participant:${cible.id}`, key });
    if (etats.length > 0) etatsPoses.set(cible.id, [...(etatsPoses.get(cible.id) ?? []), ...etats]);
  };
  /**
   * V4-173 — des dégâts sans attaque sur le personnage (sort à sauvegarde, souffle) : une réaction aux dégâts subis
   * (Défense du chasseur supérieure) peut les changer ; le tour attend, comme après un coup (`surLesDegats`), et la
   * reprise les applique puis passe au PNJ suivant. À appeler en dernier : ce qui suit dans la même action est déjà joué.
   * Vrai si le tour s'arrête. Coût : la garde de `fenetreSurDegatsDePnj` (aucune lecture sans réaction aux dégâts).
   */
  const degatsSansAttaqueSurLePj = async (pnj: CombatParticipantRow, montant: number, typeCle: string | null, phrase: string, horsAttaque = true): Promise<boolean> => {
    let degats = montant;
    let note = "";
    if (degats > 0 && (pv.get(pj.id) ?? 0) > 0 && pj.entity_id && pausePossible()) {
      ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
      const types = typeCle ? (DAMAGE_TYPE_LABELS_FR[typeCle.toLowerCase()] ?? typeCle) : "";
      const fenetre = ficheDuPj
        ? await fenetreSurDegatsDePnj(supabase, { campaignId: params.campaignId, callerId: params.callerId, locale: params.locale ?? "fr", pc: ficheDuPj, pnjParticipantId: pnj.id, label: `${phrase} : ${degats} dégâts`, degats, ...(typeCle ? { type: typeCle.toLowerCase() } : {}), horsAttaque })
        : null;
      if (fenetre?.kind === "window") {
        pause = pauseLegendaireSi({ combatId: combat.id, pnjParticipantId: pnj.id, ...(avantLePjSeulement ? { avantLePj: true } : {}), naturel: 0, total: 0, degats, critique: false, ca: 0, phrase, types, surLesDegats: true });
        faits.push(`${phrase} : ${degats} dégâts${types ? ` ${types}` : ""}… ${pj.label} peut réagir.`);
        return true;
      }
      if (fenetre?.kind === "continue" && fenetre.names) {
        note = ` ${pj.label} réagit (${fenetre.names}) : ${fenetre.degats} dégâts au lieu de ${degats}.`;
        degats = fenetre.degats;
      }
    }
    if (note) faits.push(note.trim());
    await toucher(pj, degats, [], typeCle ? [typeCle.toLowerCase()] : []);
    return false;
  };

  /** V4-142 : la taille d'une ligne (le personnage par sa fiche, un PNJ par sa marque de division ou sa fiche). */
  const tailleDeLaCible = async (l: CombatParticipantRow): Promise<Taille | null> =>
    l.id === pj.id ? await tailleDuPj() : tailleDeLaLigne(etatsActuels(l), l.entity_id ? statblocks.get(l.entity_id)?.size : null);
  /**
   * V4-142 — la touche qui empoigne (« If the target is a Large or smaller creature, it has the Grappled condition
   * (escape DC 19), and it has the Restrained condition until the grapple ends ») : la prise garde sa source (pour
   * s'en dégager et pour être engloutie), et l'entrave tombe avec elle (marque `entrave_par_prise`).
   */
  /** V4-184 — la sauvegarde de la touche qui pétrifie, sur une cible debout pas encore entravée ni pétrifiée. Rend `true` si le tour s'arrête. */
  /**
   * V4-184 — la baisse du maximum de PV que porte une action (« its Hit Point maximum decreases by an amount equal to
   * the damage taken ») : la ligne de combat perd autant de PV maximum ; le personnage porte en plus un effet qui dure
   * jusqu'à son repos long (`effetDeDrain`, lu par sa fiche). Un maximum ramené à 0 tue. Coût : une écriture de ligne,
   * et pour le personnage une insertion d'effet (et son état de jeu s'il en meurt).
   */
  /** V4-247 — la marque de soins bloqués que pose la touche, si l'action le dit (sa fiche, ou l'attaque chiffrée d'une convocation). */
  const bloquerLesSoins = (source: CombatParticipantRow, cible: CombatParticipantRow, nomDeLAction: string): void => {
    const action = source.entity_id ? actionsDesFiches.get(source.entity_id)?.find((a) => a.name === nomDeLAction) : undefined;
    const bloque = action ? bloqueLesSoinsALaTouche(action.text) : convoques.find((x) => x.participantId === source.id)?.attaques.find((a) => a.name === nomDeLAction)?.soinsBloques === true;
    if (!bloque) return;
    const marque = marqueDeSoinsBloques(source.id);
    // V4-248 : la marque du round d'avant, tombée au début de ce tour, se repose ; son retrait est déjà dans la file.
    if (!etatsDesSoins(cible).includes(marque)) {
      marquesRetirees.delete(`participant:${cible.id}|${marque}`);
      soinsBloquesPoses.set(cible.id, new Set([...(soinsBloquesPoses.get(cible.id) ?? []), marque]));
      effets.push({ action: "apply_condition", who: `participant:${cible.id}`, key: marque });
    }
    faits.push(`${cible.label} ne peut plus regagner de points de vie avant le début du prochain tour ${deNom(source.label)}.`);
  };
  const drainerLeMaximum = async (source: CombatParticipantRow, cible: CombatParticipantRow, nomDeLAction: string, subis: number, parts: readonly { type: string; amount: number }[]): Promise<void> => {
    const action = source.entity_id ? actionsDesFiches.get(source.entity_id)?.find((a) => a.name === nomDeLAction) : undefined;
    // V4-184 : un spectre levé (sans fiche du wiki) porte son drain sur son attaque chiffrée.
    const drain = action ? drainDuMaximum(action.text) : (convoques.find((x) => x.participantId === source.id)?.attaques.find((a) => a.name === nomDeLAction)?.drain ?? null);
    if (!drain || cible.hp_max === null) return;
    const montant = Math.min(cible.hp_max, montantDuDrain(drain, { subis, parts }));
    if (montant <= 0) return;
    const maxApres = cible.hp_max - montant;
    if (cible.id === pj.id && pj.entity_id) {
      const effet = effetDeDrain({ cle: abilityKey(nomDeLAction), nom: abilityName(nomDeLAction), montant, porteur: pj.entity_id, sourceId: source.id, round: combat.round });
      const row = effectToRow(effet, effet.effectId);
      await insertFeatureEffect(supabase, { campaignId: params.campaignId, bearer: { entityId: pj.entity_id }, label: row.label, sourceKey: row.source_key, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
    }
    await updateCombatParticipant(supabase, cible.id, { hpMax: maxApres });
    cible.hp_max = maxApres;
    faits.push(`Le maximum de points de vie ${deNom(cible.label)} baisse de ${montant} (${nomSansForme(abilityName(nomDeLAction))}) : ${maxApres}${cible.id === pj.id ? ", jusqu'à son prochain repos long" : ""}.`);
    if (maxApres === 0) {
      faits.push(`${cible.label} meurt, son maximum de points de vie ramené à 0.`);
      if (cible.id === pj.id && pj.entity_id) {
        const etat = await getEntityRuntimeState(supabase, pj.entity_id, params.campaignId);
        if (etat && etat.death_saves.fail < 3) {
          const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
          await applyRuntimeStateChange(supabase, { entityId: pj.entity_id, campaignId: params.campaignId, patch: { death_saves: { success: etat.death_saves.success, fail: 3 } }, note: `Maximum de PV ramené à 0 par ${source.label}`, sessionId, actor: "system", actorUserId: null });
          if (etatPj) etatPj.death_saves = { ...etatPj.death_saves, fail: 3 };
          pjMourant = false;
        }
      }
    }
    // « and the vampire regains Hit Points equal to that amount » : la source regagne autant de PV.
    if (drain.soigneLaSource) {
      const avant = pv.get(source.id) ?? 0;
      const apres = Math.min(source.hp_max ?? avant + montant, avant + montant);
      if (apres > avant && soinsEmpeches(source)) faits.push(phraseDeSoinBloque(source.label));
      else if (apres > avant) {
        pv.set(source.id, apres);
        effets.push({ action: "heal", who: `participant:${source.id}`, amount: apres - avant });
        faits.push(`${source.label} regagne ${apres - avant} PV.`);
      }
    }
  };
  /**
   * V4-184 — la Morsure d'un lycanthrope sur le personnage ou un compagnon (un Humanoïde) : sa sauvegarde de Constitution (d20 du serveur) ;
   * ratée, la malédiction le gagne (effet qui dure sur son entité, étiqueté `curse`, levé par Délivrance des malédictions) ;
   * réussie, il est immunisé contre la malédiction de ce lycanthrope (marque sur sa ligne, le combat dure moins de 24 h).
   * Une seule malédiction par sorte de lycanthrope. V4-224 : un compagnon Humanoïde du personnage aussi (l'effet sur son entité).
   */
  const malediction = new Map<string, { devient: string; pv: number; par: string }>();
  /** V4-224 : les compagnons humanoïdes maudits pendant ce passage (par ligne), et les malédictions qu'ils portaient déjà (lues une fois). */
  const maledictionDesCompagnons = new Map<string, { devient: string; pv: number; par: string }>();
  let maledictionsDejaPortees: ActiveDurableEffect[] | null = null;
  const maledictionsDesCompagnons = async (): Promise<ActiveDurableEffect[]> => {
    const ids = lignes.filter((l) => l.id !== pj.id && l.is_ally === pj.is_ally && l.entity_id !== null).map((l) => l.entity_id!);
    maledictionsDejaPortees ??= ids.length === 0 ? [] : (await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: ids, participantIds: [] })).flatMap((r) => (r.entity_id ? (effectFromRow(r, r.entity_id) ?? []) : [])).filter((e) => e.effectId.startsWith("lycanthropie:"));
    return maledictionsDejaPortees;
  };
  /** V4-224 : un compagnon du personnage, Humanoïde, qu'une Morsure de lycanthrope peut maudire. */
  const compagnonHumanoide = (l: CombatParticipantRow) => l.id !== pj.id && l.is_ally === pj.is_ally && l.entity_id !== null && (typesDeLaSource(l).typesDeCreature ?? []).includes("humanoid");
  const maledictionApresLaTouche = async (pnj: CombatParticipantRow, cible: CombatParticipantRow, nomDeLAttaque: string): Promise<void> => {
    const surLePj = cible.id === pj.id;
    const porteur = surLePj ? pjEntite : compagnonHumanoide(cible) ? cible.entity_id : null;
    if (!porteur || (pv.get(cible.id) ?? 0) <= 0) return;
    const action = pnj.entity_id ? actionsDesFiches.get(pnj.entity_id)?.find((a) => a.name === nomDeLAttaque) : undefined;
    const cap = action ? maledictionALaTouche(action.text) : null;
    if (!cap) return;
    const cle = cleDeMalediction(cap.devient);
    const deja = surLePj ? malediction.has(cle) || estDejaMaudit(effetsDuPj, porteur, cap.devient) : maledictionDesCompagnons.has(cible.id) || estDejaMaudit(await maledictionsDesCompagnons(), porteur, cap.devient);
    if (deja || estImmunise(clesDEtats(cible), cle, pnj.id)) return;
    const naturel = serverRng.nextInt(20) + 1;
    const total = naturel + (await sauvegardeDe(cible, cap.ability));
    const lu = `sauvegarde de Constitution : ${total} (dé : ${naturel}) contre DD ${cap.dc}`;
    if (total >= cap.dc) {
      await toucher(cible, 0, [marqueDImmunite(cle, pnj.id)]);
      faits.push(`${cible.label} résiste à la malédiction de ${pnj.label} (${lu}) et n'y craint plus rien de sa part pendant 24 heures.`);
      return;
    }
    const lue = { devient: cap.devient, pv: cap.pv, par: nomSansForme(pnj.label) };
    if (surLePj) malediction.set(cle, lue);
    else maledictionDesCompagnons.set(cible.id, lue);
    const nom = `Malédiction du lycanthrope (${nomSansForme(pnj.label)})`;
    const effet = effectToRow(effetDeMalediction({ devient: cap.devient, nom, porteur, source: `participant:${pnj.id}`, round: combat.round ?? null }), cle);
    await insertFeatureEffect(supabase, { campaignId: params.campaignId, bearer: { entityId: porteur }, label: effet.label, sourceKey: effet.source_key, modifiers: effet.modifiers as unknown as Json, duration: effet.duration as unknown as Json, payload: effet.payload as unknown as Json });
    faits.push(`La malédiction de ${pnj.label} gagne ${cible.label} (${lu}) : seule Délivrance des malédictions peut la lever.`);
  };
  const petrificationApresLaTouche = async (pnj: CombatParticipantRow, cible: CombatParticipantRow, nomDeLAttaque: string): Promise<boolean> => {
    const action = pnj.entity_id ? actionsDesFiches.get(pnj.entity_id)?.find((a) => a.name === nomDeLAttaque) : undefined;
    const cap = action ? petrificationALaTouche(action) : null;
    if (!cap || (pv.get(cible.id) ?? 0) <= 0) return false;
    if ([cap.failCondition, ...(cap.aggrave?.conditions ?? [])].some((c) => c !== null && clesDEtats(cible).includes(c))) return false;
    if (sansImmunises(cap, pnj, [cible.id]).length === 0) return false;
    return (await jouerCapacite(pnj, cap, [cible.id])) !== "suite";
  };
  const priseALaTouchePourDe = async (pnj: CombatParticipantRow, cible: CombatParticipantRow, nomDeLAttaque: string, dejaPoses: readonly string[]) => {
    const action = pnj.entity_id ? actionsDesFiches.get(pnj.entity_id)?.find((a) => a.name === nomDeLAttaque) : undefined;
    const prise = action ? priseALaTouche(action.text) : null;
    if (!prise || (pv.get(cible.id) ?? 0) <= 0 || prises.some((x) => x.cibleId === cible.id && x.sourceId === pnj.id)) return;
    if (prise.tailleMax) {
      const taille = await tailleDeLaCible(cible);
      if (taille && TAILLES.indexOf(taille) > TAILLES.indexOf(prise.tailleMax)) return;
    }
    const etats = [...(dejaPoses.includes("grappled") ? [] : ["grappled"]), ...(prise.entrave ? ["restrained", MARQUE_ENTRAVE_PAR_PRISE] : [])];
    await toucher(cible, 0, etats);
    prisesPosees.push({ cibleId: cible.id, sourceId: pnj.id });
    prises = [...prises, { cibleId: cible.id, sourceId: pnj.id, effetId: "" }];
    faits.push(`${cible.label} est empoigné par ${pnj.label} (évasion DD ${prise.dd})${prise.entrave ? ", et entravé tant que dure la prise" : ""}.`);
  };
  /**
   * V4-176 — un sort de renfort en action bonus (Aide divine du prêtre, de l'acolyte, du couatl), quand un ennemi
   * se bat encore : Bénédiction (lui et deux alliés à 9 m, sa concentration ; jamais le personnage, que sa fiche
   * lit), sinon Sanctuaire sur l'allié debout le plus blessé, en péril. Marques `benediction:` et `sanctuaire:`.
   */
  /** V4-184 : les effets déjà dissipés pendant ce passage. */
  const dissipes: string[] = [];
  const renfortBonus = async (pnj: CombatParticipantRow, allies: readonly CombatParticipantRow[]) => {
    const incantation = incantationDe(pnj);
    if (!incantation || bonusJoues.has(pnj.id) || (pv.get(pnj.id) ?? 0) <= 0) return;
    if (!lignes.some((l) => campDe(l) !== campDe(pnj) && auCombat(l))) return;
    const utilises = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
    const dispo = (key: string) => incantation.sorts.find((x) => x.key === key && x.cout === "bonus" && (x.usages === null || (utilises[cleDUsage(x)] ?? 0) < x.usages));
    const depenser = (sort: (typeof incantation.sorts)[number]) => {
      depenserActionBonus(pnj, null);
      if (sort.usages !== null) usagesApres.set(pnj.id, { ...utilises, [cleDUsage(sort)]: (utilises[cleDUsage(sort)] ?? 0) + 1 });
    };
    const aPortee = (l: CombatParticipantRow) => (at[pnj.id] && at[l.id] ? distance(at[pnj.id]!, at[l.id]!) : null);
    const concentre = (pnj.concentration ?? null) !== null || concentrationsApres.has(pnj.id);
    // V4-184 : l'Arme spirituelle (fanatique de secte) : lancée, elle frappe aussitôt ; elle flotte encore, elle refrappe
    // (action bonus). Sans jeton : elle frappe l'ennemi debout le plus proche à 18 m du lanceur, le personnage d'abord.
    const fiche = pnj.entity_id ? statblocks.get(pnj.entity_id) : undefined;
    const armeEnJeu = aSonArmeSpirituelle(clesDEtats(pnj), pnj.id);
    const armeALancer = armeEnJeu || concentre || incantation.bonusAttaque === null ? undefined : dispo("spiritual-weapon");
    if ((armeEnJeu || armeALancer) && fiche && incantation.bonusAttaque !== null) {
      const ennemis = lignes.filter((l) => campDe(l) !== campDe(pnj) && auCombat(l)).map((l) => ({ id: l.id, pv: pv.get(l.id) ?? 0, distance: aPortee(l), ligne: l }));
      const cible = cibleDArmeSpirituelle(ennemis, pj.id);
      if (cible) {
        const marque = marqueDArmeSpirituelle(pnj.id);
        if (armeALancer) {
          await toucher(pnj, 0, [marque]);
          await tenirLEtatDuSort(pnj, { sortKey: "spiritual-weapon", nom: "Arme spirituelle", etats: [marque], concentration: true, repete: null, lanceurId: pnj.id });
          concentrationsApres.set(pnj.id, { label: "Arme spirituelle" });
          depenser(armeALancer);
          faits.push(`${pnj.label} lance Arme spirituelle (action bonus) : une arme de force paraît près de ${cible.ligne.label}, tant qu'il se concentre.`);
        } else {
          depenserActionBonus(pnj, null);
          faits.push(`${pnj.label} fait frapper son Arme spirituelle (action bonus).`);
        }
        const attaque = attaqueDArmeSpirituelle({ bonusAttaque: incantation.bonusAttaque, modIncantation: abilityModifier(fiche.abilities[incantation.caracteristique]), niveau: armeALancer?.niveauLance ?? null });
        await frapper(pnj, cible.ligne, [attaque], "", 0, true);
        return;
      }
    }
    // V4-184 : Restauration partielle sur l'allié (ou lui-même) au contact qu'un état grave tient (Paralysé d'abord).
    const restauration = dispo("lesser-restoration");
    const aRestaurer = restauration ? cibleDeRestauration([pnj, ...allies].filter((l) => l.id !== pj.id && (pv.get(l.id) ?? 0) > 0).map((l) => ({ id: l.id, etats: clesDEtats(l), distance: l.id === pnj.id ? 0 : aPortee(l) }))) : null;
    if (restauration && aRestaurer) {
      const l = lignes.find((x) => x.id === aRestaurer.id)!;
      retirerMarque(l, aRestaurer.etat);
      depenser(restauration);
      faits.push(`${pnj.label} lance Restauration partielle (action bonus) sur ${l.id === pnj.id ? "lui-même" : l.label} : ${etatFr(aRestaurer.etat)} prend fin.`);
      return;
    }
    // V4-184 : Dissipation de la magie sur l'allié (ou lui-même) que des sorts du camp adverse gênent le plus, à 36 m.
    const dissipation = dispo("dispel-magic");
    const aDissiper = dissipation
      ? cibleDeDissipation(
          [pnj, ...allies].filter((l) => l.id !== pj.id && (pv.get(l.id) ?? 0) > 0).map((l) => ({
            id: l.id,
            distance: l.id === pnj.id ? 0 : aPortee(l),
            effets: effetsDesPnj.filter((x) => x.ligneId === l.id && dissipes.every((d) => d !== x.e.instanceId)).flatMap((x) => {
              const source = ligneDeLaCle(x.e.source);
              return source && campDe(source) !== campDe(pnj) ? [{ instanceId: x.e.instanceId, label: x.e.label, conditions: x.e.conditions, spellLevel: x.e.spellLevel ?? null }] : [];
            }),
          })),
        )
      : null;
    if (dissipation && aDissiper) {
      const l = lignes.find((x) => x.id === aDissiper.id)!;
      // V4-224 : un sort de niveau 3 au plus (ou celui de l'emplacement) prend fin ; au-delà, un test de sa caractéristique
      // d'incantation contre 10 + le niveau du sort (d20 du serveur). Un effet au niveau inconnu tombe comme avant.
      const tranche = dissiper(
        { spells: { max_level: dissipation.niveauLance ?? 3, check_bonus: fiche ? abilityModifier(fiche.abilities[incantation.caracteristique]) : 0 }, which: "all" },
        aDissiper.effets.map((e) => ({ instanceId: e.instanceId, label: e.label, spellLevel: e.spellLevel ?? 0, tags: [], conditions: [] })),
        [],
        serverRng,
      );
      const ids = tranche.ended.map((e) => e.instanceId);
      dissipes.push(...aDissiper.effets.map((e) => e.instanceId));
      if (ids.length > 0) await expireFeatureEffects(supabase, { campaignId: params.campaignId, events: [{ kind: "ended", effectInstanceIds: ids }], callerId: params.callerId, callerIsGm: true, combatId: combat.id });
      for (const x of effetsDesPnj) if (ids.includes(x.e.instanceId)) for (const c of x.e.conditions) if (clesDEtats(l).includes(c)) retirerMarque(l, c);
      depenser(dissipation);
      const lu = (c: { roll: number; total: number; dc: number }) => `test : ${c.total} (dé : ${c.roll}) contre DD ${c.dc}`;
      const finis = tranche.ended.map((e) => (e.check ? `${e.label} (${lu(e.check)})` : e.label));
      const tenus = tranche.resisted.map((e) => `${e.label} (${lu(e.check)})`);
      faits.push(
        `${pnj.label} lance Dissipation de la magie (action bonus) sur ${l.id === pnj.id ? "lui-même" : l.label} : ` +
          [...(finis.length > 0 ? [`${finis.join(", ")} prend fin`] : []), ...(tenus.length > 0 ? [`${tenus.join(", ")} tient`] : [])].join(" ; ") +
          ".",
      );
      return;
    }
    const benediction = concentre ? undefined : dispo("bless");
    if (benediction) {
      // V4-184 : le personnage allié du lanceur aussi, par les modificateurs que sa fiche lit (pas de marque).
      const ids = ciblesDeBenediction(pnj.id, allies.filter((l) => auCombat(l) && (l.id !== pj.id || pj.entity_id !== null)).map((l) => ({ id: l.id, pv: pv.get(l.id) ?? 0, distance: aPortee(l) })));
      const cibles = ids.flatMap((id) => lignes.filter((l) => l.id === id));
      for (const l of cibles) {
        if (l.id === pj.id) {
          await tenirLEtatDuSort(l, { sortKey: "bless", nom: "Bénédiction", etats: [], concentration: true, repete: null, lanceurId: pnj.id, modifiers: modificateursDeBenediction() });
          continue;
        }
        const marque = marqueDeBenediction(pnj.id);
        await toucher(l, 0, [marque]);
        await tenirLEtatDuSort(l, { sortKey: "bless", nom: "Bénédiction", etats: [marque], concentration: true, repete: null, lanceurId: pnj.id });
      }
      concentrationsApres.set(pnj.id, { label: "Bénédiction" });
      depenser(benediction);
      faits.push(`${pnj.label} lance Bénédiction (action bonus) sur ${cibles.map((l) => (l.id === pnj.id ? "lui-même" : l.label)).join(", ")} : +1d4 à leurs attaques et sauvegardes, tant qu'il se concentre.`);
      return;
    }
    const sanctuaire = incantation.dd !== null ? dispo("sanctuary") : undefined;
    if (!sanctuaire) return;
    const protege = [pnj, ...allies]
      .filter((l) => l.id !== pj.id && auCombat(l) && l.hp_max !== null && (pv.get(l.id) ?? 0) * 2 <= l.hp_max && !sanctuaireDe(clesDEtats(l)))
      .filter((l) => l.id === pnj.id || (aPortee(l) ?? 0) <= 9.01)
      .sort((a, b) => (pv.get(a.id) ?? 0) / (a.hp_max ?? 1) - (pv.get(b.id) ?? 0) / (b.hp_max ?? 1))[0];
    if (!protege) return;
    await toucher(protege, 0, [marqueDeSanctuaire(pnj.id, incantation.dd!, combat.round)]);
    depenser(sanctuaire);
    faits.push(`${pnj.label} lance Sanctuaire (action bonus) sur ${protege.id === pnj.id ? "lui-même" : protege.label} : qui veut le frapper doit d'abord réussir une sauvegarde de Sagesse (DD ${incantation.dd}).`);
  };
  /** V4-176 : ceux dont un coup a blessé une créature déjà En péril pendant ce tour (leur Moulinet peut suivre). */
  const moulinetsOuverts = new Set<string>();
  /**
   * V4-176 — le Moulinet (gnoll, hyène géante), en action bonus juste après ses attaques : la moitié de sa
   * Vitesse, puis l'attaque nommée par la fiche, contre l'ennemi debout le plus proche qu'il atteint ainsi (sa
   * cible d'avant d'abord). S'il quitte l'allonge du personnage, le tour attend sa réponse (l'attaque
   * d'opportunité), puis il frappe. Rend `true` si le tour attend une réponse du personnage.
   */
  const moulinetApres = async (pnj: CombatParticipantRow, cibleDAvant: CombatParticipantRow, vitesse: number): Promise<boolean> => {
    const ouvert = moulinetsOuverts.delete(pnj.id);
    const profil = pnj.entity_id ? moulinets.get(pnj.entity_id) : undefined;
    if (!ouvert || !profil || !pnj.entity_id || bonusJoues.has(pnj.id) || (pv.get(pnj.id) ?? 0) <= 0) return false;
    if (profil.usage && !usageDisponible(pnj)(profil.usage)) return false;
    const attaque = (fiches.get(pnj.entity_id) ?? []).find((a) => abilityName(a.name).toLowerCase() === profil.attaque.toLowerCase());
    if (!attaque) return false;
    const demi = vitesse * profil.fractionDeVitesse;
    const camp = campDe(pnj);
    const candidates = lignes
      .filter((l) => l.id !== pnj.id && campDe(l) !== camp && auCombat(l))
      .sort((a, b) => Number(b.id === cibleDAvant.id) - Number(a.id === cibleDAvant.id) || (at[a.id] && at[b.id] && at[pnj.id] ? distance(at[pnj.id]!, at[a.id]!) - distance(at[pnj.id]!, at[b.id]!) : 0));
    for (const cible of candidates) {
      if (surLePlanPnj(pnj) && at[cible.id]) {
        const auContact = contactEntre(pnj, cible) === true;
        const m = auContact || !(attaque.melee && !attaque.ranged) ? null : moveToward(plan!, at, pnj.id, cible.id, demi);
        if (!auContact && attaque.melee && !attaque.ranged && !m?.contact) continue;
        // Son bond le sort de l'allonge du personnage, sans se désengager : le tour attend sa réponse (V4-65), puis il frappe.
        if (m && m.metres > 0 && quitteLAllongeDuPj(pnj, m.point)) {
          depenserActionBonus(pnj, profil.usage);
          faits.push(`${pnj.label} enchaîne (${abilityName(profil.nom)}, action bonus) et quitte l'allonge de ${pj.label} sans se désengager : ${pj.label} peut le frapper au passage.`);
          pause = {
            combatId: combat.id,
            pnjParticipantId: pnj.id,
            ...(avantLePjSeulement ? { avantLePj: true } : {}),
            naturel: 0,
            total: 0,
            degats: 0,
            critique: false,
            ca: 0,
            phrase: ` bondit (${metresFr(m.metres)}) et`,
            types: "",
            opportunite: true,
            vers: m.point,
            cibleId: cible.id,
            suite: [attaque.name],
          };
          return true;
        }
        const abri = (() => {
          const avant = m && m.metres > 0 ? at[pnj.id] : undefined;
          if (m && m.metres > 0) at[pnj.id] = m.point;
          const b = abriContre(pnj, cible);
          if (avant) at[pnj.id] = avant;
          return b;
        })();
        if (abri === null) continue;
        depenserActionBonus(pnj, profil.usage);
        if (m && m.metres > 0) deplacer(pnj, m.point);
        faits.push(`${pnj.label} enchaîne (${abilityName(profil.nom)}, action bonus)${m && m.metres > 0 ? ` : il bondit de ${metresFr(m.metres)}` : ""}.`);
        return frapper(pnj, cible, [attaque], "", abri);
      }
      // Sans plan : le personnage s'il est au contact (ou à moins de la moitié de sa Vitesse, « près »), sinon sa cible d'avant.
      const zoneDuPnj = present.find((x) => x.entityId === pnj.entity_id)?.zone;
      if (cible.id === pj.id ? zoneDuPnj === "far" : cible.id !== cibleDAvant.id) continue;
      depenserActionBonus(pnj, profil.usage);
      if (cible.id === pj.id && zoneDuPnj === "near") present = present.map((x) => (x.entityId === pnj.entity_id ? { ...x, zone: "engaged" } : x));
      faits.push(`${pnj.label} enchaîne (${abilityName(profil.nom)}, action bonus).`);
      return frapper(pnj, cible, [attaque], "", 0);
    }
    return false;
  };
  /** V4-142 : celles que cette créature a englouties, encore en vie. */
  const engloutiesPar = (source: CombatParticipantRow) => lignes.filter((l) => engloutiPar(etatsActuels(l)) === source.id && (pv.get(l.id) ?? 0) > 0);
  /**
   * V4-142 — engloutir (action bonus du ver pourpre, du béhir, du remorhaz, de la tarasque) : une créature qu'elle
   * empoigne, assez petite, fait sa sauvegarde ; ratée, elle est engloutie : plus empoignée, Aveuglée et Entravée, à
   * l'abri total de ce qui vient du dehors (marque `englouti_par:<ligne>`). Le personnage d'abord, s'il est tenu.
   */
  const engloutirApres = async (pnj: CombatParticipantRow, mode: "bonus" | "action" | "multi" = "bonus"): Promise<boolean> => {
    const profil = pnj.entity_id ? engloutissements.get(pnj.entity_id) : undefined;
    // V4-184 : la grenouille et le crapaud géants engloutissent de leur action, sans sauvegarde (`parAction`) ; le
    // kraken, par sa multiattaque, les dégâts d'abord (`parLaMultiattaque`).
    const sonMode = profil?.parAction ? "action" : profil?.parLaMultiattaque ? "multi" : "bonus";
    if (!profil || sonMode !== mode || (mode === "bonus" && bonusJoues.has(pnj.id)) || (pv.get(pnj.id) ?? 0) <= 0 || engloutiesPar(pnj).length >= profil.max) return false;
    const enAction = mode === "action";
    const cout = mode === "action" ? "action" : mode === "multi" ? "dans sa multiattaque" : "action bonus";
    const tenues = prises.filter((x) => x.sourceId === pnj.id).sort((a, b) => Number(b.cibleId === pj.id) - Number(a.cibleId === pj.id));
    for (const x of tenues) {
      const cible = lignes.find((l) => l.id === x.cibleId);
      if (!cible || (pv.get(cible.id) ?? 0) <= 0) continue;
      const taille = await tailleDeLaCible(cible);
      const tropGrande = taille !== null && taille !== undefined && TAILLES.indexOf(taille) > TAILLES.indexOf(profil.tailleMax);
      // Le kraken tente sa chance sur toute prise : trop grande, elle subit les dégâts sans être engloutie.
      if (tropGrande && mode !== "multi") continue;
      if (mode === "bonus") depenserActionBonus(pnj, null);
      const issue = issuesAvecEsquive({ [profil.ability]: sauvegardeSelonEtats(profilDe(cible), profil.ability) ?? undefined }, etatsActuels(cible))[profil.ability] ?? null;
      const jet = enAction ? null : resoudreJetPnj(await sauvegardeDe(cible, profil.ability), profil.dd, serverRng, issue);
      const lu = jet ? `${cout} ; sauvegarde de ${ABILITY_LABELS[profil.ability]} : ${jet.automatique ? "ratée d'office" : `${jet.total} (dé : ${jet.naturel}) contre DD ${profil.dd}`}` : `${cout}, sans sauvegarde`;
      if (jet?.reussi) {
        faits.push(`${pnj.label} tente d'engloutir ${cible.label} (${abilityName(profil.nom)}, ${lu}) : ${cible.label} lui échappe.`);
        return true;
      }
      // V4-184 : le kraken mord d'abord (dés du serveur) ; trop grande, ou morte de la morsure, la proie n'est pas engloutie.
      if (profil.parLaMultiattaque) {
        const parts = lancerLesDegats(profil.parLaMultiattaque.degatsALEchec, serverRng).filter((y) => y.montant > 0);
        for (const y of parts) await toucher(cible, y.montant, [], [y.type]);
        const morsure = parts.map((y) => `${y.montant} dégâts ${DAMAGE_TYPE_LABELS_FR[y.type] ?? y.type}`).join(" et ");
        if (tropGrande || (pv.get(cible.id) ?? 0) <= 0) {
          faits.push(`${pnj.label} tente d'engloutir ${cible.label} (${abilityName(profil.nom)}, ${lu})${morsure ? ` : ${morsure}` : ""}${tropGrande ? `, mais ${cible.label} est trop grand pour être englouti` : ""}.`);
          return true;
        }
        faits.push(`${pnj.label} referme sa gueule sur ${cible.label}${morsure ? ` : ${morsure}` : ""}.`);
      }
      lacherLaPrise(x, cible, pnj);
      await toucher(cible, 0, etatsDeLEngloutie(pnj.id, profil.parLaMultiattaque?.aveugle ?? true));
      if (enAction) engloutisCePassage.add(cible.id);
      const sucs = profil.parAction ? (profil.parAction.recrache ? "ses sucs le rongent à la fin de son prochain tour, puis il le recrache" : "ses sucs le rongent à la fin de chacun de ses tours") : "ses sucs le rongent au début de chacun de ses tours";
      faits.push(
        `${pnj.label} engloutit ${cible.label} (${abilityName(profil.nom)}, ${lu}) : ${cible.label} n'est plus empoigné, mais ${profil.parLaMultiattaque?.aveugle === false ? "" : "aveuglé et "}entravé, ` +
          `à l'abri de tout ce qui vient du dehors ; il ne peut frapper que ${pnj.label}, et ${sucs}.`
      );
      return true;
    }
    return false;
  };
  /** La prise que `pnj` tenait sur `cible` prend fin (engloutie, lancée) : plus empoignée, ni entravée par elle. */
  const lacherLaPrise = (x: (typeof prises)[number], cible: CombatParticipantRow, pnj: CombatParticipantRow) => {
    retirerMarque(cible, "grappled");
    if (clesDEtats(cible).includes(MARQUE_ENTRAVE_PAR_PRISE)) retirerMarque(cible, MARQUE_ENTRAVE_PAR_PRISE);
    prisesFinies.push(x.effetId);
    prises = prises.filter((y) => y !== x);
    const poses = prisesPosees.findIndex((y) => y.cibleId === cible.id && y.sourceId === pnj.id);
    if (poses >= 0) prisesPosees.splice(poses, 1);
  };
  /**
   * V4-184 — la Projection du kraken (une capacité de sa multiattaque) : il lance une proie qu'il empoigne, assez petite,
   * le personnage d'abord. La prise prend fin ; elle vole droit loin de lui (`pousseeDuPnj`), puis fait sa sauvegarde :
   * ratée, les dégâts de la chute et À terre ; réussie, la moitié. Dés du serveur. Rend `true` s'il a lancé quelqu'un.
   */
  const projeter = async (pnj: CombatParticipantRow): Promise<boolean> => {
    const profil = pnj.entity_id ? projections.get(pnj.entity_id) : undefined;
    if (!profil || (pv.get(pnj.id) ?? 0) <= 0) return false;
    const tenues = prises.filter((x) => x.sourceId === pnj.id).sort((a, b) => Number(b.cibleId === pj.id) - Number(a.cibleId === pj.id));
    for (const x of tenues) {
      const cible = lignes.find((l) => l.id === x.cibleId);
      if (!cible || (pv.get(cible.id) ?? 0) <= 0) continue;
      const taille = await tailleDeLaCible(cible);
      if (taille && TAILLES.indexOf(taille) > TAILLES.indexOf(profil.tailleMax)) continue;
      lacherLaPrise(x, cible, pnj);
      const vol = await pousseeDuPnj(pnj, cible, profil.metres, { quoi: abilityName(profil.nom), sansLimiteDeTaille: true });
      const issue = issuesAvecEsquive({ [profil.ability]: sauvegardeSelonEtats(profilDe(cible), profil.ability) ?? undefined }, etatsActuels(cible))[profil.ability] ?? null;
      const jet = resoudreJetPnj(await sauvegardeDe(cible, profil.ability), profil.dd, serverRng, issueEnForceAffaiblie(issue, profil.ability, etatsActuels(cible)));
      const parts = lancerLesDegats(profil.degats, serverRng)
        .map((y) => ({ ...y, montant: jet.reussi ? (profil.moitieSiReussie ? Math.floor(y.montant / 2) : 0) : y.montant }))
        .filter((y) => y.montant > 0);
      const etats = !jet.reussi && profil.etat ? [profil.etat] : [];
      if (parts.length === 0 && etats.length > 0) await toucher(cible, 0, etats);
      for (const [i, y] of parts.entries()) await toucher(cible, y.montant, i === 0 ? etats : [], [y.type]);
      const lu = `sauvegarde de ${ABILITY_LABELS[profil.ability]} : ${jet.automatique ? "ratée d'office" : `${jet.total} (dé : ${jet.naturel}) contre DD ${profil.dd}`}`;
      const degats = parts.map((y) => `${y.montant} dégâts ${DAMAGE_TYPE_LABELS_FR[y.type] ?? y.type}`).join(" et ");
      faits.push(
        `${pnj.label} lance ${cible.label} (${abilityName(profil.nom)}) : ${vol} ${cible.label} ${jet.reussi ? "réussit" : "rate"} sa ${lu}` +
          `${degats ? ` : ${degats}` : ""}${etats.length > 0 ? `${degats ? " et" : " :"} ${etats.map(etatFr).join(", ")}` : ""}.`
      );
      return true;
    }
    return false;
  };
  /**
   * V4-184 — les Antennes de l'oxydeur, autant de fois que sa multiattaque le dit : sur un objet de métal non magique
   * que le personnage porte ou tient, à son contact (les objets des autres ne sont pas tenus par le moteur). Sa
   * sauvegarde de Dextérité ratée, l'objet rouille (−1), ou tombe en morceaux (`rouilleSolo.ts`).
   */
  const antennesDuPnj = async (pnj: CombatParticipantRow, cible: CombatParticipantRow) => {
    const profil = pnj.entity_id ? antennes.get(pnj.entity_id) : undefined;
    if (!profil || cible.id !== pj.id || !pj.entity_id || (pv.get(pnj.id) ?? 0) <= 0 || (pv.get(pj.id) ?? 0) <= 0 || contactEntre(pnj, pj) === false) return;
    ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
    for (let i = 0; i < profil.parLaMultiattaque; i++) {
      const issue = issuesAvecEsquive({ [profil.ability]: sauvegardeSelonEtats(profilDe(pj), profil.ability) ?? undefined }, etatsActuels(pj))[profil.ability] ?? null;
      const r = await antennesSurLePj(supabase, {
        entityId: pj.entity_id,
        campaignId: params.campaignId,
        ligneId: pj.id,
        rulesetId: ficheDuPj?.rulesetId ?? null,
        locale: params.locale ?? "fr",
        callerId: params.callerId,
        qui: pnj.label,
        nom: abilityName(profil.nom),
        dd: profil.dd,
        saveMod: await sauvegardeDe(pj, profil.ability),
        issue,
      });
      if (!r) return;
      faits.push(r.phrase);
      if (r.ac !== undefined) pj.ac = r.ac;
    }
  };
  /**
   * V4-184 — le Cri du criard (sa réaction), au début du passage des PNJ : le personnage s'est approché à 9 m (sur le
   * plan ; sans plan, il n'est pas « loin »). Il hurle une minute, audible à 90 m (marque `hurle:<round>`) ; il ne
   * recommence qu'une fois la minute passée. Le moteur ne fait venir personne : le récit l'entend.
   */
  const crisDesCriards = async () => {
    for (const l of lignes) {
      const c = l.entity_id ? crisDeCriard.get(l.entity_id) : undefined;
      if (!c || l.id === pj.id || !auCombat(l) || hurleEncore(etatsActuels(l), combat.round)) continue;
      if (!peutReagir(l, scene, definitions) || !reactionLibreCeRound(usageDe(l), combat.round)) continue;
      const proche = at[l.id] && at[pj.id] ? distance(at[l.id]!, at[pj.id]!) <= c.metres + 0.01 : l.entity_id !== null && zones.get(l.entity_id) !== "far";
      if (!proche || (pv.get(pj.id) ?? 0) <= 0) continue;
      await depenserReaction(supabase, l, combat, params.callerId);
      for (const key of marquesDeCri(etatsActuels(l))) retirerMarque(l, key);
      await toucher(l, 0, [marqueDeCri(combat.round)]);
      faits.push(`${l.label} pousse un cri strident (${abilityName(c.nom)}, réaction) : on l'entend à ${c.portee} m à la ronde, pendant une minute.`);
    }
  };
  /**
   * V4-184 — la Marche des arbres (dryade, action bonus), au début de son tour, sur le plan : au contact d'un arbre et
   * loin de sa cible, elle passe d'un arbre à un autre, à la place libre la plus proche de la cible (un téléport : ni
   * attaque d'opportunité, ni zone traversée). Choix d'auteur : tout arbre posé compte pour un grand arbre.
   */
  const marcherDArbreEnArbre = (pnj: CombatParticipantRow, cible: CombatParticipantRow | undefined, sansBonus: boolean) => {
    const m = pnj.entity_id ? marchesDesArbres.get(pnj.entity_id) : undefined;
    if (!m || !cible || sansBonus || bonusJoues.has(pnj.id) || !plan || !surLePlanPnj(pnj) || !at[pnj.id] || !at[cible.id]) return;
    if (contactEntre(pnj, cible) === true) return;
    const saut = marcheVersLaCible(m, arbresDuPlan(plan.furniture), at[pnj.id]!, at[cible.id]!, freePlaces(plan, at, pnj.id));
    if (!saut) return;
    depenserActionBonus(pnj, null);
    at[pnj.id] = saut.point;
    bouges.add(pnj.id);
    faits.push(`${pnj.label} entre dans ${saut.depart.landmark} et ressort d'${saut.arrivee.landmark.replace(/^un /, "un autre ")} (${abilityName(m.nom)}, action bonus).`);
  };
  /** V4-184 : la Disparition du feu follet prend fin (son jet d'attaque, Consumer la vie) : il reparaît. */
  const finirLaDisparition = (pnj: CombatParticipantRow) => {
    retirerMarque(pnj, MARQUE_DE_DISPARITION);
    if (etatsActuels(pnj).includes("invisible")) retirerMarque(pnj, "invisible");
  };
  /**
   * V4-184 — Consumer la vie (feu follet, action bonus) : le personnage à 0 PV, encore en vie, à son contact. Sa
   * sauvegarde de Constitution (d20 du serveur) ; ratée, il meurt (trois échecs aux jets contre la mort, écrits sur son
   * état de jeu) et le feu follet regagne 3d6 PV. Les autres créatures à 0 PV ne sont pas visées : le moteur ne tient pas
   * leur mort à part de leur chute. Met fin à sa Disparition. Rend `true` s'il l'a tenté.
   */
  const consumerLaVie = async (pnj: CombatParticipantRow): Promise<boolean> => {
    const profil = pnj.entity_id ? consumeurs.get(pnj.entity_id) : undefined;
    if (!profil || !pj.entity_id || bonusJoues.has(pnj.id) || (pv.get(pnj.id) ?? 0) <= 0 || (pv.get(pj.id) ?? 0) > 0) return false;
    if (at[pnj.id] && at[pj.id] ? distance(at[pnj.id]!, at[pj.id]!) > profil.metres + 0.01 : contactEntre(pnj, pj) !== true) return false;
    const etat = await getEntityRuntimeState(supabase, pj.entity_id, params.campaignId);
    if (!etat || etat.death_saves.fail >= 3) return false;
    depenserActionBonus(pnj, null);
    finirLaDisparition(pnj);
    const issue = issuesAvecEsquive({ [profil.ability]: sauvegardeSelonEtats(profilDe(pj), profil.ability) ?? undefined }, etatsActuels(pj))[profil.ability] ?? null;
    const jet = resoudreJetPnj(await sauvegardeDe(pj, profil.ability), profil.dd, serverRng, issue);
    const lu = `sauvegarde de ${ABILITY_LABELS[profil.ability]} : ${jet.automatique ? "ratée d'office" : `${jet.total} (dé : ${jet.naturel}) contre DD ${profil.dd}`}`;
    if (jet.reussi) {
      faits.push(`${pnj.label} tente de consumer la vie de ${pj.label} (${abilityName(profil.nom)}, action bonus) : ${lu}, ${pj.label} y résiste.`);
      return true;
    }
    const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
    await applyRuntimeStateChange(supabase, {
      entityId: pj.entity_id,
      campaignId: params.campaignId,
      patch: { death_saves: { success: etat.death_saves.success, fail: 3 } },
      note: `Vie consumée par ${pnj.label}`,
      sessionId,
      actor: "system",
      actorUserId: null,
    });
    if (etatPj) etatPj.death_saves = { ...etatPj.death_saves, fail: 3 };
    pjMourant = false;
    const soin = rollDice(profil.soin.count, profil.soin.faces, serverRng).total + profil.soin.bonus;
    const avant = pv.get(pnj.id) ?? 0;
    const apres = soinsEmpeches(pnj) ? avant : Math.min(pnj.hp_max ?? avant + soin, avant + soin);
    pv.set(pnj.id, apres);
    if (apres > avant) effets.push({ action: "heal", who: `participant:${pnj.id}`, amount: apres - avant });
    faits.push(`${pnj.label} consume la vie de ${pj.label} (${abilityName(profil.nom)}, action bonus) : ${lu}. ${pj.label} meurt ; ${pnj.label} regagne ${apres - avant} points de vie.`);
    return true;
  };
  /**
   * V4-184 — Disparition (feu follet, action bonus) : ses attaques faites, son action bonus encore libre, il devient
   * Invisible (avec sa lumière) jusqu'à son prochain jet d'attaque ou Consumer la vie (marque `disparu`).
   */
  const disparaitre = async (pnj: CombatParticipantRow) => {
    const d = pnj.entity_id ? disparitions.get(pnj.entity_id) : undefined;
    if (!d || bonusJoues.has(pnj.id) || (pv.get(pnj.id) ?? 0) <= 0 || etatsActuels(pnj).includes(MARQUE_DE_DISPARITION)) return;
    if (!lignes.some((l) => campDe(l) !== campDe(pnj) && auCombat(l))) return;
    depenserActionBonus(pnj, null);
    await toucher(pnj, 0, ["invisible", MARQUE_DE_DISPARITION]);
    faits.push(`${pnj.label} s'éteint et disparaît (${abilityName(d.nom)}, action bonus) : invisible jusqu'à sa prochaine attaque.`);
  };
  /**
   * V4-184 — le Piqué du rukh (action bonus, Recharge 5-6) : il s'élève avec une proie qu'il empoigne (le personnage
   * d'abord), sans attaque d'opportunité, et la lâche ; la prise prend fin. Elle tombe de la moitié de son vol (il monte
   * droit, choix d'auteur) : 1d6 par 3 m, À terre ; le personnage qui tombe lentement (Feuille morte) n'a rien. Dés du serveur.
   */
  const piqueApres = async (pnj: CombatParticipantRow) => {
    const profil = pnj.entity_id ? piques.get(pnj.entity_id) : undefined;
    if (!profil || bonusJoues.has(pnj.id) || (pv.get(pnj.id) ?? 0) <= 0) return;
    if (profil.usage && !usageDisponible(pnj)(profil.usage)) return;
    const tenues = prises.filter((x) => x.sourceId === pnj.id).sort((a, b) => Number(b.cibleId === pj.id) - Number(a.cibleId === pj.id));
    for (const x of tenues) {
      const cible = lignes.find((l) => l.id === x.cibleId);
      if (!cible || (pv.get(cible.id) ?? 0) <= 0) continue;
      if (cible.id === pj.id && pj.entity_id) ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
      depenserActionBonus(pnj, profil.usage);
      lacherLaPrise(x, cible, pnj);
      const chute = degatsDeChute({ metres: profil.metres, ...(cible.id === pj.id && ficheDuPj ? { capacites: ficheDuPj.sheet.worldCapabilities } : {}) });
      const montant = chute.des > 0 ? rollDice(chute.des, 6, serverRng).total : 0;
      const etats = chute.aTerre && !etatsActuels(cible).includes("prone") ? ["prone"] : [];
      if (montant > 0 || etats.length > 0) await toucher(cible, montant, etats, montant > 0 ? ["bludgeoning"] : []);
      const haut = `${String(profil.metres).replace(".", ",")} m`;
      faits.push(
        `${pnj.label} s'élève avec ${cible.label} (${abilityName(profil.nom)}, action bonus) et l'y lâche, à ${haut} : ` +
          (chute.lente ? `${cible.label} descend lentement, sans dégâts.` : `${montant} dégâts contondants${etats.length > 0 ? " et à terre" : ""}.`)
      );
      return;
    }
  };
  /**
   * V4-184 — le Saut éthéré de l'araignée de phase (action bonus) : au début de son tour, sur le plan éthéré, elle
   * revient pour mordre ; ses morsures faites, son action bonus encore libre, elle y repart (`sautEthere`). Là-bas,
   * ni elle ni ceux du plan matériel ne s'atteignent (marque `sur_le_plan_ethere`, lue par l'abri total).
   */
  const sauterDansLEther = (pnj: CombatParticipantRow, moment: "debut" | "apres", sansBonus: boolean) => {
    const saut = pnj.entity_id ? sautsEtheres.get(pnj.entity_id) : undefined;
    if (!saut || sansBonus || (pv.get(pnj.id) ?? 0) <= 0) return;
    const etheree = etatsActuels(pnj).includes(MARQUE_ETHEREE);
    const geste = sautEthere(moment, { etheree, bonusLibre: !bonusJoues.has(pnj.id), ennemiDebout: lignes.some((l) => campDe(l) !== campDe(pnj) && auCombat(l)) });
    if (!geste) return;
    depenserActionBonus(pnj, null);
    if (geste === "revenir") {
      retirerMarque(pnj, MARQUE_ETHEREE);
      faits.push(`${pnj.label} reparaît sur le plan matériel (${abilityName(saut.nom)}, action bonus).`);
    } else {
      effets.push({ action: "apply_condition", who: `participant:${pnj.id}`, key: MARQUE_ETHEREE });
      // Lue aussitôt par l'abri total dans ce passage (les autres ne la visent plus).
      pnj.conditions = [...etatsDe(pnj), MARQUE_ETHEREE];
      faits.push(`${pnj.label} s'efface dans le plan éthéré (${abilityName(saut.nom)}, action bonus) : on ne peut plus l'atteindre.`);
    }
  };
  /** V4-184 : ceux qu'une grenouille ou un crapaud a engloutis dans ce passage (la grenouille ne les ronge qu'au tour d'après). */
  const engloutisCePassage = new Set<string>();
  /**
   * V4-184 — à la fin du passage des PNJ (la fin de leurs tours), les sucs de la grenouille et du crapaud géants : le crapaud
   * ronge à chacun de ses tours ; la grenouille, une fois, au tour d'après l'engloutissement, puis recrache, À terre, ce qui
   * a survécu. Dés du serveur.
   */
  const sucsEnFinDeTour = async () => {
    for (const ventre of lignes) {
      const profil = ventre.entity_id ? engloutissements.get(ventre.entity_id) : undefined;
      if (!profil?.parAction || (pv.get(ventre.id) ?? 0) <= 0) continue;
      for (const dedans of engloutiesPar(ventre)) {
        if (profil.parAction.recrache && engloutisCePassage.has(dedans.id)) continue;
        const parts = lancerLesDegats(profil.degats, serverRng).filter((x) => x.montant > 0);
        for (const x of parts) await toucher(dedans, x.montant, [], [x.type]);
        const lu = parts.map((x) => `${x.montant} dégâts ${DAMAGE_TYPE_LABELS_FR[x.type] ?? x.type}`).join(" et ");
        if (lu) faits.push(`${dedans.label}, englouti par ${ventre.label}, subit ${lu}.`);
        if (!profil.parAction.recrache || (pv.get(dedans.id) ?? 0) <= 0) continue;
        for (const key of etatsLevesParLaRegurgitation(etatsActuels(dedans))) retirerMarque(dedans, key);
        if (!etatsActuels(dedans).includes("prone")) {
          effets.push({ action: "apply_condition", who: `participant:${dedans.id}`, key: "prone" });
          etatsPoses.set(dedans.id, [...(etatsPoses.get(dedans.id) ?? []), "prone"]);
        }
        faits.push(`${ventre.label} recrache ${dedans.label}, à terre près de lui.`);
      }
    }
  };

  // V4-109 (esquisse A) : une réaction offerte restée sans réponse (une autre phrase) : laisser faire. Le sort qui
  // attendait part (ses dégâts, son usage, sa concentration) ; un coup non rendu ne laisse rien à jouer.
  const reactionOubliee = !enAttente && scene.npcEnPause?.reactionPj && scene.npcEnPause.combatId === combat.id ? scene.npcEnPause : null;
  const sortOublie = reactionOubliee?.reactionPj?.sort;
  if (reactionOubliee && sortOublie) {
    const lanceur = lignes.find((l) => l.id === reactionOubliee.pnjParticipantId);
    faits.push(...sortOublie.faits);
    // V4-195 (Image miroir) : le sort d'attaque qui part touche peut-être une réplique du personnage.
    const doublesDuSort = sortOublie.attaqueSurLePj && lanceur ? await doublesDuPj(lanceur) : null;
    if (doublesDuSort) faits.push(doublesDuSort.phrase);
    for (const [id, montant] of Object.entries(sortOublie.degats)) {
      if ((pv.get(id) ?? 0) <= 0 || (id === pj.id && doublesDuSort?.detourne)) continue;
      const coup = await coupPorte(id, montant, clesDesTypesDeDegats(reactionOubliee.types));
      effets.push(coup);
      if (id === pj.id && coup.amount > 0) coupsSurPj.push(coup.amount);
    }
    if (lanceur && sortOublie.usage) {
      const utilises = usagesApres.get(lanceur.id) ?? ((lanceur.resources_used ?? {}) as Record<string, number>);
      usagesApres.set(lanceur.id, { ...utilises, [`spell:${sortOublie.cle}`]: (utilises[`spell:${sortOublie.cle}`] ?? 0) + 1 });
    }
    if (lanceur && sortOublie.concentration) concentrationsApres.set(lanceur.id, { label: sortOublie.concentration });
  }

  /**
   * V4-115 (F3) — à la fin du tour d'une autre créature, chaque créature légendaire debout et libre d'agir joue
   * une action légendaire si son budget le permet (`choisirActionLegendaire` : une attaque contre un ennemi, sinon
   * une capacité à sauvegarde). Le budget dépensé, et le verrou d'une action « pas avant son prochain tour »,
   * s'écrivent avec ses autres usages. Rien n'ouvre de fenêtre de réaction ici (`frapper(…, sansFenetre)`).
   */
  /**
   * V4-115 (F3) — une action légendaire qui lance un sort de son incantation (« Fiery Rays » : Scorching Ray) : le même
   * `resoudreSortDePnj` que son tour, sur sa cible ou ceux que la zone prend ; l'usage du sort part s'il est compté. Pas
   * de fenêtre de réaction ici (comme ses attaques légendaires) : le Contresort du personnage ne s'offre pas hors tour.
   */
  const sortLegendaire = async (
    l: CombatParticipantRow,
    cible: CombatParticipantRow,
    autres: Parameters<typeof areaTargetsInScene>[0]["autres"],
    lu: { incantation: IncantationPnj; sort: SortDePnj; mecanique: MecaniqueSort },
    nom: string,
  ): Promise<void> => {
    const { incantation, sort, mecanique } = lu;
    const zone = zoneDuSort(mecanique);
    const ids = viseeDAbord(horsDeLEthere(zone ? areaTargetsInScene({ zone, lanceur: { id: l.id, pos: plan ? (at[l.id] ?? null) : null }, cible: { id: cible.id, pos: plan ? (at[cible.id] ?? null) : null }, autres, ...(zone !== mecanique.zone ? { lanceurDedans: true } : {}) }) : [cible.id]), cible.id);
    const source: SourceDeSauvegarde = { sort: true, etats: spellSummary(mecanique.effets).conditions, ...typesDeLaSource(l) };
    const cibles: CibleDeSort[] = [];
    for (const id of ids) {
      const p = lignes.find((x) => x.id === id);
      if (!p) continue;
      // V4-195 (Couteau de glace) : un sort d'attaque qui explose demande la sauvegarde de ses éclats.
      const carac = mecanique.sauvegarde?.caracteristique ?? (mecanique.genre === "attack" && mecanique.effets ? (eclatsDuSort(mecanique.effets)?.effet.ability as Ability | undefined) : undefined);
      const bonus = carac ? await sauvegardeDe(p, carac) : 0;
      const profil = profilDe(p);
      cibles.push({ id: p.id, label: p.label, ac: p.ac, bonusSauvegarde: () => bonus, selonEtats: (c) => issueAvecSituation(sauvegardeSelonEtats(profil, c), situationDeSauvegarde(p, c, source)) });
    }
    const connu = connuDuPj.get(l.entity_id!) ?? new Set<string>();
    const lance = resoudreSortDePnj({
      lanceur: l.label,
      cibles,
      incantation,
      mecanique,
      niveauLance: sort.niveauLance,
      nomVu: connu.has(facetteSortReconnu(sort.key)) ? mecanique.nom : null,
      modIncantation: abilityModifier(statblocks.get(l.entity_id!)!.abilities[incantation.caracteristique]),
      usages: usagesApres.get(l.id) ?? ((l.resources_used ?? {}) as Record<string, number>),
    });
    // V4-118 (H13) : ses tables sans remise gardent leurs tirages sur sa ligne.
    if (lance.tirages) usagesApres.set(l.id, { ...(usagesApres.get(l.id) ?? ((l.resources_used ?? {}) as Record<string, number>)), ...lance.tirages });
    faits.push(`${l.label} joue une action légendaire : ${nom}.`, ...lance.faits);
    await detournerSurUnDouble(l, mecanique, lance);
    const utilises = usagesApres.get(l.id) ?? ((l.resources_used ?? {}) as Record<string, number>);
    if (sort.usages !== null) usagesApres.set(l.id, { ...utilises, [cleDUsage(sort)]: (utilises[cleDUsage(sort)] ?? 0) + 1 });
    if (mecanique.concentration) concentrationsApres.set(l.id, { label: mecanique.nom });
    const etatsDuSort = mecanique.impose ? spellSummary(mecanique.effets).conditions : [];
    // V4-173 : les dégâts du personnage en dernier ; une réaction aux dégâts subis peut les changer (le tour attend).
    for (const id of ids) {
      const p = lignes.find((x) => x.id === id);
      if (!p) continue;
      const montant = lance.degats.get(id) ?? 0;
      await toucher(p, id === pj.id ? 0 : montant, lance.ratees.includes(id) ? etatsDuSort : [], mecanique.typeDegats ? [mecanique.typeDegats] : []);
      // V4-195 (Couteau de glace) : l'explosion, de son propre type.
      const eclat = id === pj.id ? 0 : (lance.eclats?.degats.get(id) ?? 0);
      if (eclat > 0) await toucher(p, eclat, [], lance.eclats?.type ? [lance.eclats.type] : []);
    }
    const sansPause = ids.includes(pj.id) && !(await degatsSansAttaqueSurLePj(l, lance.degats.get(pj.id) ?? 0, mecanique.typeDegats ?? null, `${mecanique.nom} de ${l.label} atteint ${pj.label}`, mecanique.genre !== "attack"));
    const eclatSurPj = lance.eclats?.degats.get(pj.id) ?? 0;
    if (sansPause && eclatSurPj > 0) await degatsSansAttaqueSurLePj(l, eclatSurPj, lance.eclats?.type ?? null, `L'explosion de ${mecanique.nom} atteint ${pj.label}`);
  };
  const actionsLegendairesApres = async (finissantId: string, prochain: string | null): Promise<void> => {
    contexteLegendaire = { prochain, finissant: finissantId };
    try {
      await actionsLegendairesEntre(finissantId);
    } finally {
      contexteLegendaire = null;
    }
  };
  const actionsLegendairesEntre = async (finissantId: string): Promise<void> => {
    for (const l of lignes) {
      // V4-173 : une pause sur les dégâts du personnage arrête là les actions légendaires de ce passage.
      if (pause) return;
      if (l.id === finissantId || !l.entity_id || !auCombat(l)) continue;
      const liste = legendairesDe.get(l.entity_id);
      const fiche = statblocks.get(l.entity_id);
      if (!liste || !fiche || empecheDAgir(etatsActuels(l))) continue;
      const cible = [pj, ...lignes].find((x) => x.is_ally !== l.is_ally && auCombat(x) && !(pjEthere && x.id === pj.id));
      if (!cible) continue;
      const attaquesDeLaFiche = fiches.get(l.entity_id) ?? [];
      const sequenceDe = (a: ActionDeFiche): NpcAttack[] => {
        const directe = npcAttackFromAction(a);
        if (directe) return [directe];
        return (attaquesCitees(a.text, fiche.actions.map((x) => x.name)) ?? []).flatMap((nom) => attaquesDeLaFiche.filter((x) => x.name === nom).slice(0, 1));
      };
      const contact = () => contactEntre(l, cible) ?? true;
      const bougeDe = (a: ActionDeFiche) => a.play?.moves ?? deplacementDuTexte(a.text);
      const utilises = usagesApres.get(l.id) ?? ((l.resources_used ?? {}) as Record<string, number>);
      // Un sort de son incantation que l'action lance, si le moteur sait le jouer et qu'il lui en reste l'usage.
      const sortDe = (a: ActionDeFiche) => {
        const incantation = incantationDe(l) ?? incantationDe(l, incantationsLegendaires);
        const sort = incantation ? sortDeLegendaire(a.text, incantation) : null;
        const mecanique = sort ? mecaniques.get(sort.key) : undefined;
        if (!incantation || !sort || !mecanique) return null;
        if (sort.usages !== null && (utilises[cleDUsage(sort)] ?? 0) >= sort.usages) return null;
        const sait = (mecanique.genre === "save" && mecanique.sauvegarde !== null && incantation.dd !== null) || (mecanique.genre === "attack" && incantation.bonusAttaque !== null) || mecanique.genre === "damage";
        return sait ? { incantation, sort, mecanique } : null;
      };
      const jouable = (a: ActionLegendaire & ActionDeFiche): GenreLegendaire | null => {
        const seq = sequenceDe(a);
        if (seq.length > 0) return !seq.every((x) => x.melee && !x.ranged) || contact() || bougeDe(a) ? "attaque" : null;
        const cap = npcSaveActionFromAction(a);
        if (!cap) return sortDe(a) ? "sort" : null;
        const zone = l.id === pj.id ? "engaged" : surLePlanPnj(l) && at[pj.id] ? zoneFromDistance(distance(at[l.id]!, at[pj.id]!)) : (zones.get(l.entity_id!) ?? "engaged");
        return zone === "far" && cap.zone?.origin === "self" && cap.zone.size < 18 ? null : "sauvegarde";
      };
      const choix = choisirActionLegendaire(liste, utilises, budgetLegendaire({ nbActions: liste.length, uses: usesLegendaires(undefined, fiche.traits, liste.length), dansLAntre: dansSonAntre(l.conditions) }), jouable);
      if (!choix) continue;
      const a = choix.action;
      usagesApres.set(l.id, depenserActionLegendaire(utilises, a));
      const nom = abilityName(a.name);
      if (choix.genre === "attaque") {
        const seq = sequenceDe(a);
        const bouge = bougeDe(a);
        if (seq.every((x) => x.melee && !x.ranged) && !contact() && bouge) {
          if (surLePlanPnj(l)) {
            const portee = bouge.metres ?? vitesseDuMilieu(l) * (bouge.speed_fraction ?? 1);
            const m = allerVers(plan!, at, l.id, cible.id, portee);
            if (m) await deplacer(l, m.point);
          } else {
            present = present.map((p) => (p.entityId === l.entity_id ? { ...p, zone: "engaged" } : p));
            zones.set(l.entity_id, "engaged");
          }
          if (!contact()) {
            faits.push(`${l.label} s'approche de ${cible.label} (action légendaire : ${nom}).`);
            continue;
          }
        }
        const bonus = surLePlanPnj(l) && at[cible.id] ? abriContre(l, cible) : 0;
        if (bonus === null) {
          faits.push(`${l.label} n'a aucune ligne d'attaque sur ${cible.label} (action légendaire : ${nom}).`);
          continue;
        }
        await frapper(l, cible, seq, ` (action légendaire : ${nom})`, bonus, true);
        continue;
      }
      const autres = lignes
        .filter((p) => p.id !== l.id && (pv.get(p.id) ?? 0) > 0)
        // V4-142 : une créature engloutie est à l'abri total de ce qui vient du dehors.
        .filter((p) => !abriTotalDEngloutissement({ id: l.id, conditions: etatsActuels(l) }, { id: p.id, conditions: etatsActuels(p) }))
        .map((p) => ({
          id: p.id,
          pos: plan ? (at[p.id] ?? null) : null,
          ennemi: p.is_ally !== l.is_ally,
          zone: p.id === pj.id ? ("engaged" as const) : plan && at[p.id] && at[pj.id] ? zoneFromDistance(distance(at[p.id]!, at[pj.id]!)) : p.entity_id ? (zones.get(p.entity_id) ?? "engaged") : "engaged",
        }));
      if (choix.genre === "sort") {
        await sortLegendaire(l, cible, autres, sortDe(a)!, nom);
        continue;
      }
      const cap = npcSaveActionFromAction(a)!;
      const prises = horsDeLEthere(areaTargetsInScene({ zone: cap.zone, lanceur: { id: l.id, pos: plan ? (at[l.id] ?? null) : null }, cible: { id: cible.id, pos: plan ? (at[cible.id] ?? null) : null }, autres })).flatMap((id) => lignes.filter((x) => x.id === id));
      const avecBonus = await Promise.all(prises.map(async (p) => ({ id: p.id, sauvegardes: { [cap.ability]: await sauvegardeDe(p, cap.ability) }, avantage: [...sauvegardesAvecAvantage(etatsActuels(p)), ...avantageContreLaCreature(p, cap.ability, l)] })));
      const r = resoudreSauvegardePnj(cap, avecBonus, serverRng);
      const type = cap.failDamage ? (DAMAGE_TYPE_LABELS_FR[cap.failDamage.type] ?? cap.failDamage.type) : "";
      faits.push(`${l.label} utilise ${nom} (action légendaire${cap.failDamage ? ` ; dégâts : ${r.degatsLances} ${type}` : ""}).`);
      for (const issue of r.issues) {
        const p = prises.find((x) => x.id === issue.id)!;
        faits.push(
          `${p.label} ${issue.passed ? "réussit" : "rate"} sa sauvegarde de ${ABILITY_LABELS[cap.ability]} (${issue.total} contre DD ${cap.dc})` +
            `${issue.degats > 0 ? ` : ${issue.degats} dégâts ${type}` : ""}${issue.etats.length > 0 ? `${issue.degats > 0 ? " et" : " :"} ${issue.etats.map(etatFr).join(", ")}` : ""}.`
        );
        await toucher(p, p.id === pj.id ? 0 : issue.degats, issue.etats, cap.failDamage ? [cap.failDamage.type] : []);
      }
      // V4-173 : les dégâts du personnage en dernier ; une réaction aux dégâts subis peut les changer.
      const issueDuPj = r.issues.find((x) => x.id === pj.id);
      if (issueDuPj) await degatsSansAttaqueSurLePj(l, issueDuPj.degats, cap.failDamage?.type ?? null, `${nom} de ${l.label} atteint ${pj.label}`);
    }
  };
  /** V4-173 : la Défense contre les attaques multiples tombe à la fin du tour de l'assaillant. */
  /**
   * V4-184 — un tour vient de finir (`finissantId`) : chaque hydre qui y a subi 25 dégâts ou plus perd une tête (sans
   * tête, elle meurt) ; si c'était le sien, ses têtes mortes repoussent par deux, sauf après du feu, et elle regagne 20 PV.
   */
  const compterLesTetes = (finissantId: string): void => {
    if (tetesDesFiches.size === 0) return;
    for (const l of lignes) {
      const fiche = l.entity_id ? tetesDesFiches.get(l.entity_id) : undefined;
      if (!fiche || (pv.get(l.id) ?? 0) <= 0) continue;
      const r = apresUnTour(tetesDe(l), pv.get(l.id) ?? 0, fiche.profil);
      let etat = r.etat;
      if (r.morte) {
        effets.push({ action: "deal_damage", who: `participant:${l.id}`, amount: pv.get(l.id) ?? 0 });
        pv.set(l.id, 0);
        faits.push(`${l.label} perd sa dernière tête et meurt (${abilityName(fiche.profil.nom)}).`);
      } else if (r.teteMorte) faits.push(`Une tête de ${l.label} meurt (${fiche.profil.seuil} dégâts ou plus ce tour) : ${etat.vivantes} ${etat.vivantes > 1 ? "têtes restent" : "tête reste"}.`);
      if (l.id === finissantId && !r.morte) {
        const pousse = finDeSonTour(etat, fiche.profil, { feu: feuAvantSonTour.has(l.id) || typesSubis([...(subisDuPassage.get(l.id) ?? [])].map(marqueDeDegats)).some((t) => fiche.profil.arretePar.includes(t)), pv: pv.get(l.id) ?? 0, pvMax: l.hp_max ?? 0 });
        // V4-248 : ses têtes repoussent, mais aucun PV ne revient tant que ses soins sont bloqués.
        const f = soinsEmpeches(l) ? { ...pousse, soin: 0 } : pousse;
        if (f.poussees > 0) {
          pv.set(l.id, (pv.get(l.id) ?? 0) + f.soin);
          if (f.soin > 0) effets.push({ action: "heal", who: `participant:${l.id}`, amount: f.soin });
          faits.push(`${f.poussees} têtes repoussent à ${l.label}, qui en compte ${f.etat.vivantes}${f.soin > 0 ? ` et regagne ${f.soin} PV` : ""}.`);
        } else if (etat.mortes > 0) faits.push(`Le feu empêche les têtes de ${l.label} de repousser.`);
        etat = f.etat;
        feuAvantSonTour.delete(l.id);
      }
      etatsDesTetes.set(l.id, etat);
    }
  };
  /** V4-184 : la marque des têtes de chaque hydre, réécrite une fois à la fin du passage. */
  const ecrireLesTetes = (): void => {
    for (const [id, e] of etatsDesTetes) {
      const l = lignes.find((x) => x.id === id);
      if (!l) continue;
      const avant = marqueDesTetesDans(etatsDe(l));
      const apres = marqueDesTetes(e);
      if (avant === apres) continue;
      if (avant) retirerMarque(l, avant);
      effets.push({ action: "apply_condition", who: `participant:${l.id}`, key: apres });
    }
  };
  const eteindreDefensesMulti = (finissantId: string): void => {
    for (const l of lignes) for (const key of defensesMultiattaqueEteintes(clesDEtats(l), finissantId)) retirerMarque(l, key);
  };
  /**
   * V4-184 — le Nuage d'encre (pieuvre géante : blessée depuis son dernier tour ; pieuvre : le personnage finit son
   * tour à son contact), sous l'eau : le personnage sous l'eau (son souffle suivi, V4-110), ou une créature qui ne fait
   * que ramper hors de l'eau (3 m au plus à pied, et nage). Sa réaction et son usage dépensés ; sur le plan, un objet
   * « Nuage d'encre » posé à sa place porte la zone (Cube à Visibilité nulle, 1 minute, ADR 0162), qu'elle quitte en
   * nageant au plus loin du personnage. Sans plan, elle s'éloigne (zone « loin »).
   */
  const nuagesDEncre = async () => {
    const pjSousLEau = Object.keys(scene.sousLEau ?? {}).length > 0;
    for (const l of lignes) {
      const e = l.entity_id ? encres.get(l.entity_id) : undefined;
      if (!e || l.id === pj.id || !auCombat(l) || !peutReagir(l, scene, definitions) || !reactionLibreCeRound(usageDe(l), combat.round)) continue;
      if (e.profil.usage && !usageDisponible(l)(e.profil.usage)) continue;
      const sousLEau = pjSousLEau || (e.nage !== null && e.pied <= 3.01 && e.nage > e.pied);
      const pjAuContact = contactEntre(l, pj) === true;
      if (!nuageDEncreDeclenche(e.profil, { sousLEau, blessee: typesSubis(clesDEtats(l)).length > 0, pjAuContact })) continue;
      await depenserReaction(supabase, l, combat, params.callerId);
      if (e.profil.usage) usagesApres.set(l.id, depenserUsage(usagesApres.get(l.id) ?? ((l.resources_used ?? {}) as Record<string, number>), e.profil.usage));
      const nom = abilityName(e.profil.nom);
      const nage = e.nage ?? e.pied;
      if (surLePlanPnj(l)) {
        const objet = await insertSummonedParticipant(supabase, {
          id: randomUUID(),
          summoner: { ...l, pos_x: at[l.id]!.x, pos_y: at[l.id]!.y },
          ruleKey: CLE_NUAGE_D_ENCRE,
          label: nom,
          ac: null,
          hpMax: null,
          controlledBy: null,
          sourceRuleKey: CLE_NUAGE_D_ENCRE,
        });
        const effet: ActiveDurableEffect = {
          instanceId: `reaction:${CLE_NUAGE_D_ENCRE}:${l.id}`,
          effectId: CLE_NUAGE_D_ENCRE,
          activationId: `reaction:${CLE_NUAGE_D_ENCRE}`,
          label: nom,
          bearer: `participant:${l.id}`,
          source: `participant:${l.id}`,
          conditions: [],
          modifiers: [],
          concentration: false,
          endsOn: [],
          remainingRounds: ROUNDS_DU_NUAGE_D_ENCRE,
          untilTurnEnd: null,
          untilRest: false,
          tokenGrants: null,
          tokenUsesLeft: 0,
          startedRound: combat.round,
          zone: zoneDEncre(e.profil.cote),
        };
        const row = effectToRow(effet, CLE_NUAGE_D_ENCRE);
        await insertFeatureEffect(supabase, {
          campaignId: params.campaignId,
          bearer: { participantId: l.id },
          label: row.label,
          sourceKey: row.source_key,
          modifiers: row.modifiers as unknown as Json,
          duration: row.duration as unknown as Json,
          payload: row.payload as unknown as Json,
        });
        const pas = stepAway(plan!, at, l.id, pj.id, nage);
        if (pas && pas.metres > 0) deplacer(l, pas.point);
        faits.push(
          `${l.label} lâche son ${nom} (réaction) : un Cube d'encre de ${metresFr(e.profil.cote)} à Visibilité nulle (${objet.label}, 1 minute)` +
            (pas && pas.metres > 0 ? `, et nage de ${metresFr(pas.metres)} au loin.` : "."),
        );
      } else {
        if (l.entity_id) present = present.map((p) => (p.entityId === l.entity_id ? { ...p, zone: "far" } : p));
        faits.push(`${l.label} lâche son ${nom} (réaction) : l'eau se trouble d'encre noire, et elle nage au loin (${metresFr(nage)}).`);
      }
    }
  };
  // V4-142 : la fin du tour du personnage. Englouti, s'il a porté assez de dégâts depuis l'intérieur (lus contre les PV que la
  // créature avait à la fin du passage d'avant, `MARQUE_PV_ENGLOUTISSEMENT`), elle fait sa sauvegarde de Constitution ou
  // régurgite ce qu'elle a englouti, À terre. Une créature morte libère ce qu'elle avait englouti (il s'en extrait, À terre).
  /** Blessée de l'intérieur d'au moins son seuil depuis `avant` : sauvegarde de Constitution, ratée elle régurgite tout, À terre. */
  const regurgiterSiBlesse = (ventre: CombatParticipantRow, avant: number) => {
    const profil = ventre.entity_id ? engloutissements.get(ventre.entity_id) : undefined;
    const dedans = profil ? engloutiesPar(ventre) : [];
    if (!profil || dedans.length === 0 || !doitRegurgiter({ pvAvant: avant, pvApres: pv.get(ventre.id) ?? 0, seuil: profil.seuil })) return;
    const fiche = ventre.entity_id ? statblocks.get(ventre.entity_id) : undefined;
    const jet = resoudreJetPnj(fiche ? bonusDeFicheAllegee(fiche)("con") : 0, profil.ddRegurgiter, serverRng, null, etatsActuels(ventre));
    const lu = `sauvegarde de Constitution : ${jet.total} (dé : ${jet.naturel}) contre DD ${profil.ddRegurgiter}`;
    if (jet.reussi) {
      faits.push(`${ventre.label} encaisse ${avant - (pv.get(ventre.id) ?? 0)} dégâts venus de l'intérieur et garde ce qu'il a englouti (${lu}).`);
      return;
    }
    for (const l of dedans) {
      for (const key of etatsLevesParLaRegurgitation(etatsActuels(l))) retirerMarque(l, key);
      if (!etatsActuels(l).includes("prone")) {
        effets.push({ action: "apply_condition", who: `participant:${l.id}`, key: "prone" });
        etatsPoses.set(l.id, [...(etatsPoses.get(l.id) ?? []), "prone"]);
      }
    }
    faits.push(`${ventre.label}, blessé de l'intérieur, rate sa ${lu} : il régurgite ${dedans.map((l) => l.label).join(", ")}, à terre près de lui.`);
  };
  if (!params.reprise && !avantLePjSeulement && engloutissements.size > 0) {
    for (const ventre of lignes) {
      const profil = ventre.entity_id ? engloutissements.get(ventre.entity_id) : undefined;
      const dedans = profil ? engloutiesPar(ventre) : [];
      if (!profil || dedans.length === 0) continue;
      const liberer = (fait: string) => {
        for (const l of dedans) {
          for (const key of etatsLevesParLaRegurgitation(etatsActuels(l))) retirerMarque(l, key);
          if (!etatsActuels(l).includes("prone")) {
            effets.push({ action: "apply_condition", who: `participant:${l.id}`, key: "prone" });
            etatsPoses.set(l.id, [...(etatsPoses.get(l.id) ?? []), "prone"]);
          }
        }
        faits.push(fait);
      };
      const qui = dedans.map((l) => l.label).join(", ");
      if ((pv.get(ventre.id) ?? 0) <= 0) {
        liberer(`${qui} ${dedans.length > 1 ? "s'extraient" : "s'extrait"} du cadavre de ${ventre.label}, à terre.`);
        continue;
      }
      const avant = ((ventre.resources_used ?? {}) as Record<string, number>)[MARQUE_PV_ENGLOUTISSEMENT];
      if (!dedans.some((l) => l.id === pj.id) || avant === undefined) continue;
      regurgiterSiBlesse(ventre, avant);
    }
  }
  /**
   * V4-184 : un PNJ englouti (un allié du personnage) qui blesse de l'intérieur, pendant son tour, celle qui l'a
   * englouti : les PV de celle-ci au début de son tour, comparés à la fin, sous le même seuil que pour le personnage.
   */
  const pvDuVentreAuDebut = new Map<string, { ventreId: string; pv: number }>();
  const noterLeVentre = (pnj: CombatParticipantRow) => {
    const ventreId = engloutiPar(etatsActuels(pnj));
    if (ventreId !== null && (pv.get(ventreId) ?? 0) > 0) pvDuVentreAuDebut.set(pnj.id, { ventreId, pv: pv.get(ventreId) ?? 0 });
  };
  const regurgiterApresSonTour = (finissantId: string) => {
    const lu = pvDuVentreAuDebut.get(finissantId);
    pvDuVentreAuDebut.delete(finissantId);
    const ventre = lu ? lignes.find((l) => l.id === lu.ventreId) : undefined;
    if (!lu || !ventre || (pv.get(ventre.id) ?? 0) <= 0) return;
    regurgiterSiBlesse(ventre, lu.pv);
  };

  // V4-184 : le Nuage d'encre, à la fin du tour du personnage (sa réaction) : sous l'eau, la pieuvre blessée (ou que le
  // personnage serre de près) lâche un Cube d'encre à Visibilité nulle là où elle est, puis nage au plus loin de lui.
  if (!params.reprise && !avantLePjSeulement && encres.size > 0) await nuagesDEncre();
  // V4-184 : le Cri du criard, quand le personnage s'est approché pendant son tour (sa réaction).
  if (!params.reprise && !avantLePjSeulement && crisDeCriard.size > 0) await crisDesCriards();

  /** V4-115 : la créature dont le tour vient de finir ; après la reprise d'un tour en pause, aucune (le tour d'avant est déjà passé). */
  let finissant: string | null = enAttente || avantLePjSeulement ? null : pj.id;

  // V4-94 : une contagion qui se propage par émanation (Fièvre rieuse) ? Une lecture pour tout le passage.
  const emanation = plan
    ? await emanationEnJeu(supabase, { campaignId: params.campaignId, lignes }).catch((err: unknown) => {
        console.error("[V4-94] Contagions du passage des PNJ illisibles", err);
        return false;
      })
    : false;

  /**
   * V4-197 (Déplacement exaltant, esquisse B) — un ennemi finit son tour au contact du personnage : la danse se joue
   * d'office (`dansePnjFinissant`). Rien n'est lu sans contact ; la fiche du personnage est celle du passage.
   */
  const danseApres = async (finissantId: string): Promise<void> => {
    if (pause || !pj.entity_id) return;
    const fin = lignes.find((l) => l.id === finissantId);
    if (!fin || fin.id === pj.id || fin.is_ally === pj.is_ally || (pv.get(pj.id) ?? 0) <= 0) return;
    const contact = at[pj.id] && at[fin.id] ? distance(at[pj.id]!, at[fin.id]!) <= CONTACT_METRES + 1e-9 : present.find((x) => x.entityId === fin.entity_id)?.zone === "engaged";
    if (!contact) return;
    try {
      if (ficheDuPj === undefined) ficheDuPj = await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
      if (!ficheDuPj) return;
      const r = await dansePnjFinissant(supabase, {
        campaignId: params.campaignId,
        combat,
        callerId: params.callerId,
        ctx: ficheDuPj,
        pj,
        finissant: fin,
        lignes,
        debout: (l) => (pv.get(l.id) ?? 0) > 0 && (l.id === pj.id || auCombat(l)) && peutReagir({ ...l, hp_current: pv.get(l.id) ?? l.hp_current }, scene, definitions),
        at,
        plan,
        present,
        etatsDe: (l) => etatsActuels(l),
        locale: params.locale ?? "fr",
        demiVitesseDe: (l) => {
          const v = l.entity_id ? vitessesDesFiches.get(l.entity_id) : undefined;
          return Math.floor(((v ? vitesseDeDeplacement(v) : 9) / 2) * 10) / 10;
        },
      });
      if (!r) return;
      faits.push(...r.faits);
      // V4-197 (Frappes agiles) : la frappe à mains nues portée avant l'écart.
      if (r.frappe && (pv.get(fin.id) ?? 0) > 0) effets.push(await coupPorte(fin.id, r.frappe.degats, ["bludgeoning"]));
      for (const [id, point] of Object.entries(r.positions)) {
        at[id] = point;
        bouges.add(id);
      }
      if (r.present) present = present.map((x) => r.present!.find((y) => y.entityId === x.entityId) ?? x);
    } catch (err) {
      console.error("[V4-197] Déplacement exaltant impossible", err);
    }
  };

  /**
   * V4-197 (Branches de l'arbre, proposée comme la Revitalisation) — un ennemi commence son tour à portée du personnage
   * qui le voit : sa réaction `pull_near` (Rage active, Réaction libre) s'offre sur une carte du fil, avant que l'ennemi
   * agisse. Aucune lecture sans telle réaction sur la fiche du passage.
   */
  const brancheReprise = enAttente?.reactionPj?.kind === "branches" ? enAttente.pnjParticipantId : null;
  const attiresCeTour = new Set<string>();
  const brancheAuDebut = async (pnj: CombatParticipantRow): Promise<Branche | null> => {
    if (!pj.entity_id || pnj.is_ally === pj.is_ally || !auCombat(pnj) || (pv.get(pj.id) ?? 0) <= 0) return null;
    if (ficheDuPj === undefined) ficheDuPj = await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
    if (!ficheDuPj || !ficheDuPj.sheet.features.some((f) => f.activation?.activations.some((a) => opDAttirer(a) !== null))) return null;
    if (!peutReagir({ ...pj, hp_current: pv.get(pj.id) ?? pj.hp_current }, scene, definitions) || !reactionLibreCeRound(usageDe(pj), combat.round)) return null;
    const distanceM = at[pj.id] && at[pnj.id] ? distance(at[pj.id]!, at[pnj.id]!) : distanceDeZone(present.find((x) => x.entityId === pnj.entity_id)?.zone ?? null);
    if (distanceM === null || !voitLEnnemi(etatsActuels(pj), etatsActuels(pnj), Object.fromEntries(Object.entries(ficheDuPj.sheet.senses ?? {}).flatMap(([k, v]) => (v && v.value > 0 ? [[k, v.value]] : []))))) return null;
    return brancheDeLaFiche(ficheDuPj, { relation: "enemy", distanceM }, params.locale ?? "fr");
  };
  /** Le PNJ attiré : sa place près du personnage (le plan ; sans plan, au contact), puis la Vitesse 0 de ce tour. */
  const attirerPresDuPj = (pnj: CombatParticipantRow) => {
    attiresCeTour.add(pnj.id);
    if (plan && at[pj.id] && at[pnj.id]) {
      const place = placeAupresDansLaPiece({ plan, at, presId: pj.id, cibleId: pnj.id, rayonM: 1.5 });
      if (place) {
        at[pnj.id] = place;
        bouges.add(pnj.id);
      }
    } else present = present.map((x) => (x.entityId === pnj.entity_id ? { ...x, zone: "engaged" } : x));
  };

  // V4-247 (Duel forcé) : les laisses du combat, lues seulement si une ligne en porte la marque (les effets du combat, lecture partagée).
  if (lignes.some((l) => etatsDe(l).includes(MARQUE_EN_LAISSE))) {
    effetsDuCombatLus ??= await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIdsDesZones, callerIsGm: true });
    const ligneDe = (cle: string) => lignes.find((l) => porteurDeLaLigne(l, pcIdsDesZones) === cle || `participant:${l.id}` === cle);
    laisses = new Map(
      effetsDuCombatLus.flatMap((e) => {
        const porteur = e.laisse !== undefined ? ligneDe(e.bearer) : undefined;
        const source = e.laisse !== undefined ? ligneDe(e.source) : undefined;
        return porteur && source && e.laisse !== undefined ? [[porteur.id, { ancreId: source.id, rayon: e.laisse, nom: e.label }] as const] : [];
      }),
    );
  }
  for (const pnj of suite) {
    // V4-258 : ce que les gestes d'avant laissent en suspens : une riposte, l'explosion d'une créature tombée.
    await jouerLesRipostes();
    await eclatsDesTombes();
    // V4-188 : montée par son cavalier plus tôt dans ce round, une monture contrôlée n'a plus de tour à elle.
    if (montureControlee(clesDEtats(pnj))) continue;
    // V4-115 (F3) : les actions légendaires après le tour de la créature d'avant (jamais pendant qu'on saute ceux qui ont joué).
    if (!(aSauter && enAttente)) {
      if (finissant && legendairesDe.size > 0) await actionsLegendairesApres(finissant, pnj.id);
      // V4-173 : arrêté sur les dégâts d'une action légendaire ; la reprise joue le tour de ce PNJ.
      if (pause) break;
      if (finissant) compterLesTetes(finissant);
      if (finissant) eteindreDefensesMulti(finissant);
      if (finissant && pvDuVentreAuDebut.size > 0) regurgiterApresSonTour(finissant);
      if (finissant) await danseApres(finissant);
      finissant = pnj.id;
      if (engloutissements.size > 0) noterLeVentre(pnj);
    } else if (pnj.id === enAttente.pnjParticipantId) finissant = pnj.id;
    // V4-114 : après les actions légendaires d'une autre créature, c'est lui qui porte les coups.
    auteurDuCoup = pnj;
    // V4-173 : la reprise d'une pause venue d'une action légendaire : ses dégâts sur le personnage, après sa réaction,
    // puis le tour de ce PNJ se joue (en fin de round, rien de plus : son tour était déjà joué).
    if (aSauter && enAttente?.legendaire) {
      if (pnj.id !== enAttente.pnjParticipantId) continue;
      aSauter = false;
      const degatsRepris = Math.max(0, params.reprise?.degats ?? enAttente.degats);
      faits.push(coupRepris(`${enAttente.phrase}. Dégâts : ${degatsRepris}${enAttente.types ? ` ${enAttente.types}` : ""}${degatsRepris !== enAttente.degats ? ` (${enAttente.degats} avant la réaction)` : ""}.`, enAttente, pnj, pj, true, degatsRepris));
      await toucher(pj, degatsRepris, enAttente.etats ?? [], clesDesTypesDeDegats(enAttente.types), enAttente.parts);
      eteindreDefensesMulti(enAttente.legendaire.finissantAvant);
      if (enAttente.legendaire.fin) {
        eteindreDefensesMulti(pnj.id);
        finissant = null;
        continue;
      }
    } else if (aSauter && enAttente?.reactionPj?.kind === "branches") {
      // V4-197 (Branches de l'arbre) : la réponse est jouée (sa sauvegarde) ; attiré ou non, le PNJ joue tout son tour.
      if (pnj.id !== enAttente.pnjParticipantId) continue;
      aSauter = false;
      faits.push(...(params.reprise?.reaction?.faits ?? []));
      if (params.reprise?.reaction?.attire) attirerPresDuPj(pnj);
    } else if (aSauter && enAttente) {
      if (pnj.id !== enAttente.pnjParticipantId) continue;
      aSauter = false;
      // V4-109 (esquisse A) : la réaction du personnage est jouée ; le sort contré se dissipe, sinon il part ;
      // après Représailles, le PNJ achève sa multiattaque s'il tient debout.
      if (enAttente.reactionPj) {
        const reponse = params.reprise?.reaction;
        faits.push(...(reponse?.faits ?? []));
        const sortEnAttente = enAttente.reactionPj.sort;
        if (enAttente.reactionPj.kind === "contresort" && sortEnAttente) {
          // Dissipé : aucun effet, et l'usage n'est pas dépensé (comme l'emplacement d'un sort, règles 2024).
          if (reponse?.annule && !reponse.seulSurSoi) continue;
          // V4-197 (Voleur de sorts) : annulé pour le personnage seul ; le sort part (son usage aussi) pour les autres.
          let epargne = reponse?.annule === true && reponse.seulSurSoi === true ? pj.id : null;
          // V4-195 (Image miroir) : le sort d'attaque qui part touche peut-être une réplique du personnage.
          if (!epargne && sortEnAttente.attaqueSurLePj) {
            const doubles = await doublesDuPj(pnj);
            if (doubles) faits.push(doubles.phrase);
            if (doubles?.detourne) epargne = pj.id;
          }
          const autresCibles = Object.keys(sortEnAttente.degats).some((id) => id !== epargne) || (sortEnAttente.etats?.ratees ?? []).some((id) => id !== epargne);
          if (!epargne || autresCibles) faits.push(...sortEnAttente.faits.filter((f) => !epargne || !f.startsWith(`${pj.label} : `)));
          for (const [id, montant] of Object.entries(sortEnAttente.degats)) {
            if (id === epargne || (pv.get(id) ?? 0) <= 0) continue;
            const coup = await coupPorte(id, montant, clesDesTypesDeDegats(enAttente.types));
            effets.push(coup);
            if (id === pj.id && coup.amount > 0) coupsSurPj.push(coup.amount);
          }
          if (sortEnAttente.usage) {
            const utilises = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
            usagesApres.set(pnj.id, { ...utilises, [`spell:${sortEnAttente.cle}`]: (utilises[`spell:${sortEnAttente.cle}`] ?? 0) + 1 });
          }
          if (sortEnAttente.concentration) concentrationsApres.set(pnj.id, { label: sortEnAttente.concentration });
          // V4-154 : l'état du sort qui part, sur ceux qui ont raté (sans nouvelle fenêtre : la réaction du personnage est prise).
          const tenu = sortEnAttente.etats;
          for (const id of (tenu?.ratees ?? []).filter((x) => x !== epargne)) {
            const ligne = lignes.find((l) => l.id === id);
            if (!tenu || !ligne || (pv.get(id) ?? 0) <= 0) continue;
            await toucher(ligne, 0, tenu.etats);
            if (tenu.concentration || tenu.repete) await tenirLEtatDuSort(ligne, { sortKey: sortEnAttente.cle, nom: sortEnAttente.nom, etats: tenu.etats, concentration: tenu.concentration, repete: tenu.repete, lanceurId: pnj.id });
          }
          // V4-114 : la conduite qu'il impose (relue comme une ligne d'effet).
          const conduitesEnAttente = (sortEnAttente.conduites ?? []).filter((c) => !epargne || (c.bearer !== `participant:${epargne}` && c.bearer !== pj.entity_id)).flatMap((c) => {
            const e = effectFromRow({ id: "en-attente", ...c }, c.bearer);
            return e ? [e] : [];
          });
          await poserLesConduites(conduitesEnAttente, pnj, sortEnAttente.cle, sortEnAttente.nom, sortEnAttente.nom);
          continue;
        }
        if ((pv.get(pnj.id) ?? 0) <= 0 || !auCombat(pnj)) continue;
        const restantes = (enAttente.suite ?? []).flatMap((nom) => (pnj.entity_id ? (fiches.get(pnj.entity_id)?.filter((a) => a.name === nom).slice(0, 1) ?? []) : []));
        // V4-197 (Revitalisation) : rattrapé, le compagnon reste la cible de la suite ; laissé à terre, le personnage l'est.
        const rattrape = enAttente.reactionPj.kind === "rattrapage" ? lignes.find((l) => l.id === enAttente.cibleId && (pv.get(l.id) ?? 0) > 0) : undefined;
        const cibleDeLaSuite = rattrape ?? pj;
        if (restantes.length > 0 && (pv.get(cibleDeLaSuite.id) ?? 0) > 0 && (await frapper(pnj, cibleDeLaSuite, restantes, "", enAttente.abri ?? 0))) break;
        continue;
      }
      // V4-67 (esquisse B) : la réponse à l'action prête ; puis il achève son tour (sa fuite, ou ses attaques).
      if (enAttente.pret) {
        const choix = params.reprise?.pret?.cibleId ?? null;
        const cibleChoisie = choix && enAttente.pret.cibles.includes(choix) ? (lignes.find((l) => l.id === choix) ?? null) : null;
        const agir = enAttente.pret.cibles.length === 0 ? choix !== null : cibleChoisie !== null && auCombat(cibleChoisie);
        if (agir) await jouerPret(pnj, cibleChoisie);
        else faits.push(`${pj.label} garde son action prête.`);
        if ((pv.get(pnj.id) ?? 0) <= 0) continue;
        if (enAttente.pret.declencheur === "sortie") {
          faits.push(dire({ sorte: "fuite", acteur: refDeLigne(pnj, pj.entity_id), texte: `${pnj.label} s'enfuit.` }));
          present = present.filter((p) => p.entityId !== pnj.entity_id);
          continue;
        }
        const visee = lignes.find((l) => l.id === enAttente.cibleId);
        const restantes = (enAttente.suite ?? []).flatMap((nom) => (pnj.entity_id ? (fiches.get(pnj.entity_id)?.filter((a) => a.name === nom).slice(0, 1) ?? []) : []));
        if (!visee || restantes.length === 0 || (pv.get(visee.id) ?? 0) <= 0) continue;
        const bonus = surLePlanPnj(pnj) && at[visee.id] ? abriContre(pnj, visee) : 0;
        if (bonus === null) {
          faits.push(`${pnj.label} n'a aucune ligne d'attaque sur ${visee.label}, entièrement à l'abri.`);
          continue;
        }
        if (await frapper(pnj, visee, restantes, "", bonus)) break;
        continue;
      }
      // V4-65 : la frappe au passage est jouée (ou refusée) ; s'il tient encore debout, il achève sa fuite, ou son pas et son attaque.
      if (enAttente.opportunite) {
        if ((pv.get(pnj.id) ?? 0) <= 0) continue;
        if (!enAttente.vers) {
          faits.push(dire({ sorte: "fuite", acteur: refDeLigne(pnj, pj.entity_id), texte: `${pnj.label} s'enfuit.` }));
          present = present.filter((p) => p.entityId !== pnj.entity_id);
          continue;
        }
        await deplacer(pnj, enAttente.vers);
        const visee = lignes.find((l) => l.id === enAttente.cibleId);
        const attaquesRestantes = (enAttente.suite ?? []).flatMap((nom) => (pnj.entity_id ? (fiches.get(pnj.entity_id)?.filter((a) => a.name === nom).slice(0, 1) ?? []) : []));
        if (!visee || attaquesRestantes.length === 0 || !at[visee.id]) {
          // Sa cible n'est plus là : il fait son pas, sans attaque (la phrase d'ouverture « … et » se referme).
          if (enAttente.phrase) faits.push(enAttente.phrase.startsWith(" ") ? `${pnj.label}${enAttente.phrase.replace(/ et$/, "")}.` : enAttente.phrase);
          continue;
        }
        const bonus = abriContre(pnj, visee);
        if (bonus === null) {
          faits.push(`${pnj.label} n'a aucune ligne d'attaque sur ${visee.label}, entièrement à l'abri.`);
          continue;
        }
        if (await frapper(pnj, visee, attaquesRestantes, enAttente.phrase, bonus)) break;
        continue;
      }
      // V4-150 : la réaction du personnage au dégagement (Mots cinglants) est jouée ; l'issue du test est refaite.
      if (enAttente.degagement) {
        const reussi = params.reprise!.reussi ?? true;
        if (!reussi) faits.push(`${enAttente.phrase} — raté après la réaction de ${pj.label}.`);
        else {
          const x = prises.find((y) => y.cibleId === pnj.id);
          faits.push(`${enAttente.phrase} — réussi : ${pnj.label} se dégage.`);
          if (x) finirPrise(x);
          else leverLaPrise(pnj);
        }
        continue;
      }
      // V4-153 : la réaction du personnage à sa sauvegarde ratée est jouée ; l'issue est refaite, sans relancer de dé.
      if (enAttente.sauvegardeDuPj) {
        const sv = enAttente.sauvegardeDuPj;
        const reussi = params.reprise!.reussi ?? false;
        // V4-184 : la Domination de l'esprit, tranchée par sa réaction.
        const domination = sv.domination && pnj.entity_id ? dominations.get(pnj.entity_id) : undefined;
        if (domination) {
          if (reussi) faits.push(`${pj.label} réussit finalement sa sauvegarde de ${ABILITY_LABELS[sv.ability]} contre ${sv.nom} : son esprit reste libre.`);
          else {
            await poserLaDomination(pnj, pj, domination);
            faits.push(`${enAttente.phrase}, même après sa réaction : Charmé, ${pj.label} se bat pour le camp ${deNom(pnj.label)} tant que ${pnj.label} vit.`);
          }
          continue;
        }
        const refaite = issueDeSauvegardeRefaite(
          { name: sv.nom, ability: sv.ability, dc: sv.dc, zone: null, failDamage: sv.typeDegats ? { count: 0, faces: 0, bonus: 0, type: sv.typeDegats } : null, failCondition: sv.etat, halfOnSuccess: sv.moitie, ...(sv.etatsLies ? { etatsLies: sv.etatsLies } : {}) },
          sv.degatsLances,
          reussi,
          sv.derobade,
        );
        const quoi = `${refaite.degats > 0 ? ` : ${refaite.degats} dégâts${enAttente.types ? ` ${enAttente.types}` : ""}` : ""}${refaite.etats.length > 0 ? `${refaite.degats > 0 ? " et" : " :"} ${refaite.etats.map(etatFr).join(", ")}` : ""}`;
        faits.push(reussi ? `${pj.label} réussit finalement sa sauvegarde de ${ABILITY_LABELS[sv.ability]} contre ${sv.nom}${quoi}.` : `${enAttente.phrase}, même après sa réaction${quoi}.`);
        // V4-173 : les dégâts, ensuite, peuvent encore appeler une réaction aux dégâts subis (Défense du chasseur supérieure).
        await toucher(pj, 0, refaite.etats);
        // V4-176 : l'état qu'elle secoue par une sauvegarde refaite à la fin de ses tours, tenu par un effet qui dure.
        if (sv.repetee && refaite.etats.length > 0) await tenirLEtatDuSort(pj, { sortKey: abilityKey(sv.nom), nom: sv.nom, etats: refaite.etats, concentration: sv.concentration === true, repete: { ability: sv.ability, dc: sv.dc }, lanceurId: pnj.id, ...(sv.aggrave ? { aggrave: sv.aggrave } : {}), ...(sv.rounds ? { rounds: sv.rounds } : {}) });
        // V4-184 : jusqu'à la fin de son prochain tour ; réussie, l'immunité de 24 heures.
        await tenirSiRepetee({ name: sv.nom, ability: sv.ability, dc: sv.dc, ...(sv.prochainTour ? { jusquAuProchainTour: true as const } : {}) }, pj, refaite.etats, pnj);
        await immuniserSiReussie({ name: sv.nom, ...(sv.immunite ? { immunite: true as const } : {}) }, pj, reussi, pnj);
        if (await degatsSansAttaqueSurLePj(pnj, refaite.degats, clesDesTypesDeDegats(enAttente.types)[0] ?? null, `${sv.nom} de ${pnj.label} atteint ${pj.label}`)) break;
        continue;
      }
      // V4-154 : la sauvegarde que le sort imposait au personnage est tranchée par sa réaction.
      if (enAttente.sortDuPnj) {
        const sp = enAttente.sortDuPnj;
        const reussi = params.reprise!.reussi ?? false;
        const subis = reussi ? sp.degatsSiReussi : enAttente.degats;
        faits.push(
          reussi
            ? `${pj.label} réussit finalement sa sauvegarde contre ${sp.nom}${subis > 0 ? ` : ${subis} dégâts${enAttente.types ? ` ${enAttente.types}` : ""}` : ""}.`
            : `${enAttente.phrase}, même après sa réaction${subis > 0 ? ` : ${subis} dégâts${enAttente.types ? ` ${enAttente.types}` : ""} et` : " :"} ${sp.etats.map(etatFr).join(", ")}.`
        );
        await toucher(pj, 0, reussi ? [] : sp.etats);
        if (!reussi && (sp.concentration || sp.repete)) await tenirLEtatDuSort(pj, { ...sp, repete: sp.repete ?? null });
        // V4-114 : la conduite qu'il impose (Suggestion), s'il rate encore.
        const conduiteEnAttente = !reussi && sp.conduite ? effectFromRow({ id: "en-attente", ...sp.conduite }, sp.conduite.bearer) : null;
        if (conduiteEnAttente) await poserLesConduites([conduiteEnAttente], pnj, sp.sortKey, sp.nom, sp.nom);
        // V4-173 : les dégâts, ensuite, peuvent encore appeler une réaction aux dégâts subis (Défense du chasseur supérieure).
        if (await degatsSansAttaqueSurLePj(pnj, subis, clesDesTypesDeDegats(enAttente.types)[0] ?? null, `${sp.nom} de ${pnj.label} atteint ${pj.label}`)) break;
        continue;
      }
      // V4-154 : la sauvegarde que la touche imposait est tranchée par la réaction ; réussie, ses dégâts et états d'une réussite.
      if (enAttente.sauvegardeDuCoup) {
        const sc = enAttente.sauvegardeDuCoup;
        const reussi = params.reprise!.reussi ?? false;
        const degatsCoup = reussi ? sc.degats : enAttente.degats;
        const etatsCoup = reussi ? sc.etats : (enAttente.etats ?? []);
        const ligneDuCoup =
          `${enAttente.phrase}. Dégâts : ${degatsCoup}${enAttente.types ? ` ${enAttente.types}` : ""}.` +
          ` ${pj.label} ${reussi ? "réussit finalement" : "rate, même après sa réaction,"} sa sauvegarde de ${ABILITY_LABELS[sc.ability]}${etatsCoup.length > 0 ? ` : ${etatsCoup.map(etatFr).join(", ")}` : ""}.`;
        faits.push(coupRepris(ligneDuCoup, enAttente, pnj, pj, true, degatsCoup));
        await toucher(pj, degatsCoup, etatsCoup, clesDesTypesDeDegats(enAttente.types), enAttente.parts);
        if (enAttente.action) bloquerLesSoins(pnj, pj, enAttente.action);
        const restantesCoup = (enAttente.suite ?? []).flatMap((nom) => (pnj.entity_id ? (fiches.get(pnj.entity_id)?.filter((a) => a.name === nom).slice(0, 1) ?? []) : []));
        if (restantesCoup.length > 0 && (await frapper(pnj, pj, restantesCoup, "", enAttente.abri ?? 0))) break;
        continue;
      }
      let touche = enAttente.surLesDegats ? true : params.reprise!.touche;
      // V4-195 (Image miroir) : la touche confirmée après la réaction (Bouclier passé) peut encore frapper un double.
      // Sur les dégâts, les doubles ont déjà été lancés avant la pause ; un projectile qui touche d'office ne les trompe pas.
      let parUnDouble = false;
      if (touche && !enAttente.surLesDegats && !enAttente.parBouclier) {
        const doubles = await doublesDuPj(pnj);
        if (doubles?.detourne) {
          faits.push(`${enAttente.phrase} — touché. ${doubles.phrase}`);
          touche = false;
          parUnDouble = true;
        } else if (doubles) faits.push(doubles.phrase);
      }
      if (enAttente.parBouclier) faits.push(`${enAttente.phrase}${touche ? ` : le sort touche d'office. Dégâts : ${enAttente.degats}${enAttente.types ? ` ${enAttente.types}` : ""}.` : " : Bouclier arrête les projectiles, aucun dégât."}`);
      // V4-150 : la fenêtre portait sur les dégâts (Mots cinglants, Esquive instinctive) : ils arrivent modifiés.
      let degatsRepris = enAttente.surLesDegats ? Math.max(0, params.reprise!.degats ?? enAttente.degats) : enAttente.degats;
      // Après la réaction à l'attaque (Bouclier passé, le coup porte encore), les dégâts ouvrent à leur tour leur fenêtre.
      if (touche && !enAttente.surLesDegats && !enAttente.parBouclier && degatsRepris > 0 && pj.entity_id) {
        ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
        const fenetre = ficheDuPj
          ? await fenetreSurDegatsDePnj(supabase, { campaignId: params.campaignId, callerId: params.callerId, locale: params.locale ?? "fr", pc: ficheDuPj, pnjParticipantId: pnj.id, label: `${pnj.label} blesse ${pj.label} : ${degatsRepris} dégâts`, degats: degatsRepris, typeDeDegats: clesDesTypesDeDegats(enAttente.types)[0] ?? null })
          : null;
        if (fenetre?.kind === "window") {
          pause = { ...enAttente, phrase: `${enAttente.phrase} — touché${enAttente.critique ? " — critique" : ""}`, surLesDegats: true };
          faits.push(`${enAttente.phrase} — touché, ${degatsRepris} dégâts… ${pj.label} peut réagir.`);
          break;
        }
        if (fenetre?.kind === "continue") degatsRepris = fenetre.degats;
      }
      const vise = (enAttente.surLesDegats && enAttente.cibleId ? lignes.find((l) => l.id === enAttente.cibleId) : undefined) ?? pj;
      if (enAttente.surLesDegats) faits.push(coupRepris(`${enAttente.phrase}. Dégâts : ${degatsRepris}${enAttente.types ? ` ${enAttente.types}` : ""}${degatsRepris !== enAttente.degats ? ` (${enAttente.degats} avant la réaction)` : ""}.`, enAttente, pnj, vise, true, degatsRepris));
      else if (!enAttente.parBouclier && !parUnDouble) faits.push(coupRepris(`${enAttente.phrase}${touche ? ` — touché${enAttente.critique ? " — critique" : ""}. Dégâts : ${degatsRepris}${enAttente.types ? ` ${enAttente.types}` : ""}.` : " — raté."}`, enAttente, pnj, vise, touche, degatsRepris));
      // V4-138 : la fenêtre portait sur les dégâts subis par le familier du personnage (Engagement du maître des chaînes).
      const frappe = vise;
      if (touche && params.reprise!.prisPar && frappe.id !== pj.id) {
        gardeProjeteeSur = frappe.id;
        gardeDuCoup = params.reprise!.prisPar.key;
      }
      if (touche) await toucher(frappe, degatsRepris, enAttente.etats ?? [], clesDesTypesDeDegats(enAttente.types), enAttente.parts);
      if (touche && enAttente.action) bloquerLesSoins(pnj, frappe, enAttente.action);
      gardeProjeteeSur = null;
      // V4-104 : le reste de sa multiattaque, après la réaction.
      const restantes = (enAttente.suite ?? []).flatMap((nom) => (pnj.entity_id ? (fiches.get(pnj.entity_id)?.filter((a) => a.name === nom).slice(0, 1) ?? []) : []));
      if (restantes.length > 0 && (await frapper(pnj, frappe, restantes, "", enAttente.abri ?? 0))) break;
      continue;
    }
    // V4-197 (Branches de l'arbre) : avant tout ce qui ouvre son tour, la carte du fil ; le tour des PNJ attend.
    if (pnj.id !== brancheReprise && !avantLePjSeulement) {
      const branche = await brancheAuDebut(pnj).catch((err: unknown) => {
        console.error("[V4-197] Branches de l'arbre impossibles", err);
        return null;
      });
      if (branche) {
        pause = { combatId: combat.id, pnjParticipantId: pnj.id, naturel: 0, total: 0, degats: 0, critique: false, ca: 0, phrase: "", types: "", reactionPj: { kind: "branches", regle: branche.regle, label: branche.label }, cibleId: pnj.id };
        faits.push(`${pnj.label} commence son tour : ${pj.label} peut l'attirer (${branche.label}).`);
        break;
      }
    }
    // V4-94 : au début de son tour, le PNJ dans l'émanation d'un malade de Fièvre rieuse fait son jet (positions en mémoire).
    if (emanation && (pv.get(pnj.id) ?? 0) > 0 && at[pnj.id]) {
      faits.push(
        ...(await propagationAuDebutDuTour(supabase, { campaignId: params.campaignId, callerId: params.callerId, combatId: combat.id, entrantId: pnj.id, lignes, positions: at, moteur: MOTEUR_DES_AFFLICTIONS }).catch((err: unknown) => {
          console.error("[V4-94] Propagation au tour du PNJ", err);
          return [];
        })),
      );
    }
    // V4-115 (D11 + F5) : la Régénération au début de son tour, sauf après les dégâts qui l'en empêchent ; à 0 PV,
    // le troll ne revient que s'il en porte la marque (posée à sa chute), sinon il meurt. Ses marques de dégâts tombent.
    {
      // V4-197 (Convocation d'aberration) : une créature convoquée régénère selon sa forme (le slaad), lue à sa convocation.
      const regenDuConvoque = convoques.find((x) => x.participantId === pnj.id)?.regeneration;
      const regen: Regeneration | undefined = pnj.entity_id
        ? regenerations.get(pnj.entity_id)
        : regenDuConvoque
          ? { label: regenDuConvoque.nom, brique: { when: "turn_start", kind: "heal", amount: { op: "num", value: regenDuConvoque.pv } }, revientDeZero: false, auMoinsUnPv: true }
          : undefined;
      const etatsDebut = [...etatsDe(pnj), ...[...(subisDuPassage.get(pnj.id) ?? [])].map(marqueDeDegats)];
      subisDuPassage.delete(pnj.id);
      // V4-184 : le feu subi depuis son dernier tour, lu avant que ses marques tombent, empêche ses têtes de repousser.
      const tetesP = pnj.entity_id ? tetesDesFiches.get(pnj.entity_id)?.profil : undefined;
      if (tetesP && typesSubis(etatsDebut).some((t) => tetesP.arretePar.includes(t))) feuAvantSonTour.add(pnj.id);
      const aZero = (pv.get(pnj.id) ?? 0) <= 0;
      if (regen && (!aZero || etatsDebut.includes(MARQUE_REGENERE_A_ZERO)) && etat(pnj) === "combat") {
        const subis = typesSubis(etatsDebut);
        const d = regenererAuDebutDuTour(regen, { qui: pnj.label, pv: pv.get(pnj.id) ?? 0, pvMax: pnj.hp_max ?? 0, subis, soinsBloques: soinsEmpeches(pnj) });
        if (d.soin > 0) {
          pv.set(pnj.id, (pv.get(pnj.id) ?? 0) + d.soin);
          effets.push({ action: "heal", who: `participant:${pnj.id}`, amount: d.soin });
        }
        if (d.soin > 0 || d.meurt || soinsEmpeches(pnj) || periodiqueEmpeche(regen.brique, subis)) faits.push(d.fait);
      }
      for (const m of [...marquesDeDegats(etatsDebut), ...(etatsDebut.includes(MARQUE_REGENERE_A_ZERO) ? [MARQUE_REGENERE_A_ZERO] : [])]) retirerMarque(pnj, m);
      // V4-115 (F3) : son budget d'actions légendaires revient entier, ses verrous tombent.
      const utilisesL = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
      if (pnj.entity_id && legendairesDe.has(pnj.entity_id) && budgetEntame(utilisesL)) usagesApres.set(pnj.id, rendreLeBudgetLegendaire(utilisesL));
    }
    // V4-142 : au début de chacun de ses tours, ses sucs rongent ce qu'elle a englouti (dés du serveur). V4-184 : la
    // grenouille et le crapaud, eux, à la fin de leurs tours (`sucsEnFinDeTour`).
    const sucs = pnj.entity_id ? engloutissements.get(pnj.entity_id) : undefined;
    if (sucs && !sucs.parAction && (pv.get(pnj.id) ?? 0) > 0) {
      for (const dedans of engloutiesPar(pnj)) {
        const parts = lancerLesDegats(sucs.degats, serverRng).filter((x) => x.montant > 0);
        for (const x of parts) await toucher(dedans, x.montant, [], [x.type]);
        const lu = parts.map((x) => `${x.montant} dégâts ${DAMAGE_TYPE_LABELS_FR[x.type] ?? x.type}`).join(" et ");
        if (lu) faits.push(`${dedans.label}, englouti par ${pnj.label}, subit ${lu}.`);
      }
    }
    // V4-192 (D11) : l'effet de chaque tour qu'il porte (Châtiment de fournaise : 1d6 de feu), puis la sauvegarde
    // refaite au début du tour ; une réussite finit l'effet. Une panne n'emporte pas le tour.
    if (auCombat(pnj) && (pv.get(pnj.id) ?? 0) > 0) {
      try {
        faits.push(...(await periodiquesAuDebutDuTour(pnj)));
      } catch (err) {
        console.error("Effets de chaque tour au début du tour d'un PNJ impossibles", pnj.id, err);
      }
    }
    // V4-149 (D5) : les zones où il débute son tour (le Nimbe sacré d'un paladin). Une panne n'emporte pas le tour.
    if (auCombat(pnj)) {
      try {
        // V4-195 (Toile d'araignée) : un round a passé depuis le feu qu'il a mis à une toile : il s'éteint d'abord.
        faits.push(...(await feuxEteintsDuPnj(pnj)));
        faits.push(...(await coupsDeZoneAuDebutDuTour(pnj)));
      } catch (err) {
        console.error("Coups de zone au début du tour d'un PNJ impossibles", pnj.id, err);
      }
    }
    // V4-66 : son tour commence, son esquive du round d'avant tombe (« jusqu'au début de votre prochain tour »).
    // V4-172 : son Hésitation (Technique de la Paume) aussi.
    for (const key of expiredMasteryMarkers(etatsDe(pnj), { startingSource: pnj.id, endingSource: null, round: combat.round, bearer: pnj.id })) if (key === DODGE_MARKER || key === SHIELD_MARKER || key === MARQUE_HESITATION || key === MARQUE_IMMOBILISE) retirerMarque(pnj, key);
    // V4-197 (Branches de l'arbre) : attiré au début de ce tour, sa Vitesse tombe à 0 jusqu'à la fin du tour (la marque
    // tombe au début de son prochain tour), posée après celles qui tombent.
    if (attiresCeTour.has(pnj.id)) {
      pnj.conditions = [...etatsDe(pnj).filter((c) => c !== MARQUE_IMMOBILISE), MARQUE_IMMOBILISE];
      marquesRetirees.delete(`participant:${pnj.id}|${MARQUE_IMMOBILISE}`);
      effets.push({ action: "apply_condition", who: `participant:${pnj.id}`, key: MARQUE_IMMOBILISE });
    }
    // V4-119 : ses propres bottes s'éteignent sur les autres : Sape et Ralentissement au début de son tour ; Vexation à la fin
    // de son tour suivant celui où il l'a posée (lue ici, au début du tour d'après : round − 1).
    for (const l of lignes) {
      if (l.id === pnj.id) continue;
      // V4-184 : la Protection qu'il a donnée au porteur de son amulette tombe au début de son tour.
      for (const key of protectionsDuGardien(etatsDe(l), pnj.id)) retirerMarque(l, key);
      // V4-247 : les soins qu'il bloquait reprennent au début de son tour.
      rouvrirLesSoins(l, marquesDeSoinsEteintes(etatsDesSoins(l), { entrant: pnj.id, enJeu: () => true }));
      for (const key of etatsDe(l)) {
        const m = parseMasteryMarker(key);
        if (m && m.source === pnj.id && (m.kind === "sap" || m.kind === "slow" || m.round < combat.round - 1)) retirerMarque(l, key);
      }
    }
    // V4-123 : une créature convoquée joue l'ordre de son maître : attaquer sa cible, sinon esquiver (règles 2024).
    const convoque = convoques.find((x) => x.participantId === pnj.id);
    if (convoque) {
      if (!auCombat(pnj)) continue;
      const empecheC = empecheDAgir(etatsDe(pnj), [], definitions) ?? (actionsPerdues.has(pnj.id) ? "son action perdue ce tour" : null);
      if (empecheC) {
        faits.push(`${pnj.label} ne peut pas agir (${empecheC}).`);
        continue;
      }
      // V4-197 (Convocation d'aberration) : l'aura de sa forme (les murmures du flagelleur mental) au début de son tour, sur
      // chaque créature autre que son maître à sa portée, sur le plan (sans plan, le moteur ne sait pas qui est si près).
      if (convoque.aura && at[pnj.id]) {
        const a = convoque.aura;
        const ids = lignes.filter((l) => l.id !== pnj.id && l.entity_id !== convoque.maitreId && auCombat(l) && !estObjetDeSort(l) && at[l.id] && distance(at[pnj.id]!, at[l.id]!) <= a.metres + 1e-9).map((l) => l.id);
        if (ids.length > 0) {
          const cap: NpcSaveAction = { name: a.nom, ability: a.ability, dc: a.dc, zone: null, failDamage: { count: a.count, faces: a.faces, bonus: 0, type: a.type }, failCondition: null, halfOnSuccess: false };
          if ((await jouerCapacite(pnj, cap, ids)) !== "suite") break;
        }
      }
      // V4-184 : un spectre levé par une âme-en-peine (son maître n'est pas le personnage) vise l'ennemi debout le plus proche
      // quand sa cible est tombée.
      const cibleDOrdre = convoque.ordre?.cibleId ? lignes.find((l) => l.id === convoque.ordre!.cibleId && l.is_ally !== pnj.is_ally) : undefined;
      // V4-197 (Compagnon primitif) : son maître Neutralisé (ou à terre), la bête agit d'elle-même, sur l'ennemi le plus proche.
      const ligneDuMaitre = convoque.compagnon ? lignes.find((l) => l.entity_id === convoque.maitreId) : undefined;
      const maitreNeutralise = ligneDuMaitre !== undefined && ((pv.get(ligneDuMaitre.id) ?? 0) <= 0 || empecheDAgir(etatsDe(ligneDuMaitre), [], definitions) !== null);
      const sansMaitrePj = (convoque.maitreId !== pj.entity_id || maitreNeutralise) && !(cibleDOrdre && auCombat(cibleDOrdre));
      const repli = sansMaitrePj
        ? lignes.filter((l) => l.is_ally !== pnj.is_ally && auCombat(l) && !estObjetDeSort(l)).sort((a, b) => (at[pnj.id] && at[a.id] && at[b.id] ? distance(at[pnj.id]!, at[a.id]!) - distance(at[pnj.id]!, at[b.id]!) : Number(b.id === pj.id) - Number(a.id === pj.id)))[0]
        : undefined;
      const cible = repli ?? cibleDOrdre;
      const cibleId = cible?.id ?? convoque.ordre?.cibleId ?? null;
      // V4-184 : son action bonus (Contact guérisseur, Regard fiélon de la monture d'outre-monde), avant son action.
      await bonusDuConvoque(pnj, convoque, cible);
      if (await soignerPlutotQuAttaquer(pnj, convoque)) continue;
      if (!cible || !auCombat(cible)) {
        if (cibleId) convoques = convoques.map((x) => (x.participantId === pnj.id ? { ...x, ordre: undefined } : x));
        faits.push(`${pnj.label}, ${cibleId ? "sa cible hors de combat" : "sans ordre"}, prend l'action Esquiver.`);
        esquiver(pnj);
        continue;
      }
      if (convoque.attaques.length === 0) {
        faits.push(`${pnj.label} n'a aucune attaque que le moteur sache jouer : elle prend l'action Esquiver.`);
        esquiver(pnj);
        continue;
      }
      // V4-197 (Coordination facilitée) : l'ordre peut la faire frapper en force plutôt que de son type habituel.
      const enForce = convoque.ordre?.force === true;
      // V4-258 : sur le plan, elle rejoint d'abord sa cible (sa Vitesse, son vol) ; hors d'atteinte, elle tire si elle le peut.
      let premiere = convoque.attaques[0]!;
      if (convoque.vitesse && surLePlanPnj(pnj) && at[cible.id] && premiere.melee && !premiere.ranged && contactEntre(pnj, cible) !== true) {
        const pas = await avancerVers(pnj, convoque, cible);
        if (pas?.contact) faits.push(`${pnj.label} rejoint ${cible.label} (${metresFr(pas.metres)}).`);
        else {
          const tir = convoque.attaques.find((a) => a.ranged);
          if (!tir) {
            faits.push(pas ? `${pnj.label} avance vers ${cible.label} (${metresFr(pas.metres)}) sans l'atteindre.` : `${pnj.label} ne trouve pas de chemin jusqu'à ${cible.label}.`);
            continue;
          }
          premiere = tir;
        }
      }
      const sequence = Array.from({ length: convoque.parTour }, () => (enForce ? { ...premiere, damage: premiere.damage.map((d) => ({ ...d, type: "force" })) } : premiere));
      const bonusC = surLePlanPnj(pnj) && at[cible.id] ? abriContre(pnj, cible) : 0;
      if (bonusC === null) {
        faits.push(`${pnj.label} n'a aucune ligne d'attaque sur ${cible.label}, entièrement à l'abri : elle prend l'action Esquiver.`);
        esquiver(pnj);
        continue;
      }
      if (convoque.compagnon) {
        // L'ordre ne vaut que pour ce tour : au suivant, sans nouvel ordre, elle esquive.
        convoques = convoques.map((x) => (x.participantId === pnj.id ? { ...x, ordre: undefined } : x));
        // V4-197 (Fureur bestiale) : sa première touche du tour sur la proie marquée par son maître ajoute le dé de la Marque.
        const pcIds = new Set(pj.entity_id ? [pj.entity_id] : []);
        effetsDuCombatLus ??= convoque.marqueDuMaitre ? await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIds, callerIsGm: true }) : effetsDuCombatLus;
        const marquee = convoque.marqueDuMaitre !== undefined && effetsDuCombatLus !== undefined && marquesSurLaCible(effetsDuCombatLus, cible, convoque.maitreId, pcIds).marques.includes(MARQUE_DU_CHASSEUR);
        let interrompu = false;
        let marqueDonnee = !marquee;
        // V4-197 (Charge de la bête des terres) : sur l'ordre de charger, sa première frappe prend l'élan, si elle a la
        // place de courir 6 m en ligne droite jusqu'à sa cible (sur le plan ; sans plan, la phrase suffit).
        const placeDElan = !at[pnj.id] || !at[cible.id] || distance(at[pnj.id]!, at[cible.id]!) + 1e-9 >= (convoque.charge?.minM ?? 0);
        let elan = convoque.charge !== undefined && convoque.ordre?.charge === true && placeDElan;
        if (convoque.charge && convoque.ordre?.charge && !placeDElan) faits.push(`${pnj.label} n'a pas la place de prendre son élan : elle frappe sans charger.`);
        for (const a of sequence) {
          const avantLeCoup = pv.get(cible.id) ?? 0;
          const avecMarque = marqueDonnee ? a : { ...a, damage: [...a.damage, { count: convoque.marqueDuMaitre!.count, faces: convoque.marqueDuMaitre!.faces, bonus: 0, type: "force" }] };
          const coup = elan && convoque.charge ? { ...avecMarque, damage: [...avecMarque.damage, { count: convoque.charge.des.count, faces: convoque.charge.des.faces, bonus: 0, type: a.damage[0]?.type ?? "bludgeoning" }] } : avecMarque;
          if (await frapper(pnj, cible, [coup], "", bonusC)) {
            interrompu = true;
            break;
          }
          const touche = (pv.get(cible.id) ?? 0) < avantLeCoup;
          if (touche) marqueDonnee = true;
          if (elan && convoque.charge) {
            elan = false;
            if (touche && (pv.get(cible.id) ?? 0) > 0 && renverseeParLaCharge(convoque.charge, tailleSansLecture(cible)) && !etatsDe(cible).includes("prone")) {
              cible.conditions = [...etatsDe(cible), "prone"];
              effets.push({ action: "apply_condition", who: `participant:${cible.id}`, key: "prone" });
              faits.push(`${pnj.label} charge ${cible.label}, qui tombe À terre.`);
            }
          }
          if ((pv.get(cible.id) ?? 0) <= 0) break;
        }
        if (interrompu) break;
        // V4-197 (Coordination facilitée) : l'action commune qu'elle prend en plus, par son action Bonus.
        const commune = convoque.ordre?.commune;
        if (commune === "dodge") {
          esquiver(pnj);
          faits.push(`${pnj.label} prend aussi l'action Esquiver.`);
        } else if (commune === "help" && ligneDuMaitre?.entity_id) {
          aideRecue = [...aideRecue.filter((id) => id !== ligneDuMaitre.entity_id), ligneDuMaitre.entity_id];
          aideChangee = true;
          faits.push(`${pnj.label} aide ${ligneDuMaitre.label} : avantage à sa prochaine attaque.`);
        } else if (commune === "disengage" || commune === "dash") {
          faits.push(`${pnj.label} prend aussi l'action ${commune === "dash" ? "Foncer" : "Se désengager"}.`);
        }
        continue;
      }
      // V4-197 (Asservissement) : sa première touche du tour sur une créature sous le maléfice de son maître (un effet du
      // maître dont l'id a ce préfixe) inflige les dés de ce sort en plus.
      const contre = convoque.contreMarque;
      if (contre) {
        const pcIds = new Set(pj.entity_id ? [pj.entity_id] : []);
        effetsDuCombatLus ??= await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIds, callerIsGm: true });
        const porteur = porteurDeLaLigne(cible, pcIds);
        const marquee = effetsDuCombatLus.some((e) => e.bearer === porteur && e.source === convoque.maitreId && e.effectId.startsWith(contre.effectPrefix));
        if (marquee) {
          let donne = false;
          let interrompu = false;
          for (const a of sequence) {
            const avantLeCoup = pv.get(cible.id) ?? 0;
            const coup = donne ? a : { ...a, damage: [...a.damage, { count: contre.count, faces: contre.faces, bonus: 0, type: contre.damageType }] };
            if (await frapper(pnj, cible, [coup], "", bonusC)) {
              interrompu = true;
              break;
            }
            if ((pv.get(cible.id) ?? 0) < avantLeCoup) donne = true;
            if ((pv.get(cible.id) ?? 0) <= 0) break;
          }
          if (interrompu) break;
          continue;
        }
      }
      if (await frapper(pnj, cible, sequence, "", bonusC)) break;
      continue;
    }
    if (!auCombat(pnj) || !pnj.entity_id) continue;
    const toutesSesAttaques = fiches.get(pnj.entity_id);
    if (!toutesSesAttaques) continue; // ni fiche allégée ni fiche de personnage lisible : rien à jouer (V4-177)
    // V4-104 (A6) : au début de son tour, le d6 de chaque capacité « Recharge » dépensée, lancé par le serveur.
    const usagesBornes = ressources.get(pnj.entity_id);
    if (usagesBornes) {
      const r = rechargerAuDebutDuTour(usagesBornes, usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>), serverRng);
      if (r.rolls.length > 0) usagesApres.set(pnj.id, r.used);
      for (const j of r.rolls.filter((x) => x.recharged)) faits.push(`${pnj.label} : ${usagesBornes.find((u) => u.key === j.key)?.label.en ?? j.key} est de nouveau prête (d6 : ${j.roll}).`);
    }
    // V4-67 : ce qu'il tenait prêt depuis son tour d'avant, et qui n'est pas parti, est perdu.
    if (preparationDe(preparees, combat.id, pnj.id)) retirerPrep(pnj.id);
    // V4-184 : ralenti par un Souffle de lenteur, il joue son action, pas d'action bonus (« not both »).
    if (estRalentiParSouffle(etatsDe(pnj))) bonusJoues.add(pnj.id);
    // V3.2-118 : paralysé, étourdi, inconscient… il ne fait rien de son tour (ni moral, ni attaque). V4-184 : réveillé
    // plus tôt dans ce passage (un allié l'a secoué), il joue.
    const empeche = empecheDAgir(etatsActuels(pnj), [], definitions) ?? (actionsPerdues.has(pnj.id) ? "son action perdue ce tour" : null);
    if (empeche) {
      // V4-171 : renvoyé, il s'éloigne du personnage autant qu'il peut (sa Vitesse), sans rien faire d'autre.
      if (renvoyes.has(pnj.id) && (pv.get(pnj.id) ?? 0) > 0 && !interditParEtats(profilDe(pnj), "movement", EMPTY_TURN_BUDGET)) {
        const metres = vitesseDuPnj(pnj, vitesseDuMilieu(pnj));
        faits.push(await pousseeDuPnj(pj, pnj, metres, { quoi: "Renvoi des morts-vivants", sansLimiteDeTaille: true }));
        continue;
      }
      faits.push(`${pnj.label} ne peut pas agir (${empeche}).`);
      continue;
    }
    // V4-132 : en feu, il prend son action pour s'éteindre (il se jette À terre et se roule au sol), comme le dit la règle.
    const flammes = (pv.get(pnj.id) ?? 0) > 0 ? effetsDuCombatLus?.find((e) => e.bearer === `participant:${pnj.id}` && estFeuGregeois(e.ruleKey) && e.effectId === EN_FEU) : undefined;
    const extinction = flammes ? extinctionDe(flammes.ruleKey ?? "") : null;
    if (flammes && extinction?.kind === "check") {
      // V4-132 (SRD 5.1) : la flasque de 2014 s'éteint par un test de Dextérité DD 10 (dés du serveur, règle 8).
      const t = await testDeCaracteristique(supabase, { campaignId: params.campaignId, ligne: pnj, estPj: false, ability: extinction.ability, dc: extinction.dc, userId: params.callerId, locale: params.locale ?? "fr" });
      if (t?.reussi) await deleteFeatureEffect(supabase, flammes.instanceId);
      faits.push(t?.reussi ? `${pnj.label} éteint ses flammes (${t.detail}).` : `${pnj.label} n'arrive pas à éteindre ses flammes${t ? ` (${t.detail})` : ""}.`);
      continue;
    }
    if (flammes) {
      await deleteFeatureEffect(supabase, flammes.instanceId);
      if (!clesDEtats(pnj).includes("prone")) effets.push({ action: "apply_condition", who: `participant:${pnj.id}`, key: "prone" });
      faits.push(`${pnj.label} se jette à terre et se roule au sol pour éteindre les flammes.`);
      continue;
    }
    // V4-184 : un allié endormi par un souffle à sa portée : il le secoue, de son action, avant de se battre.
    const dormeur = lignes.find((l) => l.id !== pnj.id && campDe(l) === campDe(pnj) && (pv.get(l.id) ?? 0) > 0 && sommeils.has(l.id) && contactEntre(pnj, l) !== false);
    if (dormeur) {
      await reveiller(pnj, dormeur);
      continue;
    }
    // V4-68 : à terre, il se relève d'abord (la moitié de sa Vitesse), s'il peut bouger ; empoigné, il ne le peut pas.
    let demiVitesse = false;
    if (clesDEtats(pnj).includes("prone") && (pv.get(pnj.id) ?? 0) > 0) {
      const immobile = interditParEtats(profilDe(pnj), "movement", EMPTY_TURN_BUDGET);
      if (immobile) faits.push(`${pnj.label} reste à terre : ${immobile === "effect" ? "il ne peut pas bouger" : nomDEtat(immobile, definitions).toLowerCase()}, il ne peut pas se relever.`);
      else {
        retirerMarque(pnj, "prone");
        demiVitesse = true;
        faits.push(dire({ sorte: "se_releve", acteur: refDeLigne(pnj, pj.entity_id), texte: `${pnj.label} se relève.` }));
      }
    }
    const maitre = maitreDuFamilier.get(pnj.entity_id);
    if (maitre !== undefined) {
      const ligneMaitre = lignes.find((p) => p.entity_id === maitre);
      if (ligneMaitre && auCombat(ligneMaitre)) {
        // V4-138 : sur le plan, il rejoint l'ennemi le plus proche de son maître (vol ou nage de l'Engagement compris) ;
        // l'Aide sur une attaque vise une créature à 1,5 m de lui : hors de portée, il approche sans aider.
        const ennemi = surLePlanPnj(pnj) && at[ligneMaitre.id]
          ? lignes.filter((l) => l.is_ally !== pj.is_ally && auCombat(l) && at[l.id]).sort((a, b) => distance(at[a.id]!, at[ligneMaitre.id]!) - distance(at[b.id]!, at[ligneMaitre.id]!))[0]
          : undefined;
        if (ennemi && distance(at[pnj.id]!, at[ennemi.id]!) > CONTACT_METRES + 0.01) {
          if (pj.entity_id === maitre) ficheDuPj ??= await resolveCharacterActionContext(supabase, maitre, params.campaignId, params.locale ?? "fr");
          const engage = pj.entity_id === maitre && (ficheDuPj?.sheet.features.some((f) => f.key === ENGAGEMENT_DU_MAITRE) ?? false);
          const v = vitesseDuFamilier(vitessesDesFiches.get(pnj.entity_id) ?? {}, engage);
          const taille = tailleDe(pnj.entity_id ? statblocks.get(pnj.entity_id)?.size : null);
          const m = v.metres > 0 ? allerVers(plan!, at, pnj.id, ennemi.id, vitesseDuPnj(pnj, vitesseRalentie(v.metres, etatsDe(pnj))) / (demiVitesse ? 2 : 1), { vole: v.mode === "fly", taille: taille ?? undefined }) : null;
          const verbe = v.mode === "fly" ? "vole" : v.mode === "swim" ? "nage" : "file";
          if (m && m.metres > 0) await deplacer(pnj, m.point);
          if (!m?.contact) {
            faits.push(m && m.metres > 0 ? `${pnj.label} ${verbe} vers ${ennemi.label} (${metresFr(m.metres)}) sans l'atteindre.` : `${pnj.label} ne trouve pas de chemin jusqu'à ${ennemi.label}.`);
            continue;
          }
          faits.push(`${pnj.label} ${verbe} et rejoint ${ennemi.label} (${metresFr(m.metres)}).`);
        }
        faits.push(faitDAide(pnj.label, ligneMaitre.label));
        if (!aideRecue.includes(maitre)) {
          aideRecue = [...aideRecue, maitre];
          aideChangee = true;
        }
      } else {
        faits.push(`${pnj.label} prend l'action Esquiver.`);
        esquiver(pnj);
      }
      continue;
    }
    const surLePlan = surLePlanPnj(pnj);
    // V4-182 : son pas sur le plan paie le terrain : sol du lieu, zones qui le touchent, espace des autres
    // (un ennemi de sa taille barre le passage). Debout : il s'est relevé avant de bouger.
    const terrain = surLePlan ? await terrainDuPnj(pnj) : undefined;
    // Sur le plan, la zone se lit dans la distance au personnage.
    const zone: ZoneCombat = surLePlan && at[pj.id] ? zoneFromDistance(distance(at[pnj.id]!, at[pj.id]!)) : (zones.get(pnj.entity_id) ?? "engaged");
    // V4-119 : Ralenti par la botte du personnage, 3 m de moins (sans cumul) jusqu'au début de son prochain tour.
    let vitesse = vitesseDuPnj(pnj, vitesseDuMilieu(pnj)) / (demiVitesse ? 2 : 1);
    // V4-114 : sous l'emprise d'une Domination, il se bat pour le camp de sa source (et les autres le savent).
    const campDuPnj = campDe(pnj);
    const allies = lignes.filter((p) => p.id !== pnj.id && campDe(p) === campDuPnj);
    const adversaires = lignes.filter((p) => p.id !== pnj.id && campDe(p) !== campDuPnj);
    // V4-188 : à pied, sans ennemi au contact, à côté d'une monture dressée de son camp, libre et plus grande que lui :
    // il monte (la moitié de sa Vitesse) ; contrôlée, elle le porte dès ce tour, à sa vitesse.
    if (!lireSelle(clesDEtats(pnj)) && !conduites.get(pnj.id)?.conduct && !adversaires.some((a) => auCombat(a) && contactEntre(pnj, a) === true)) {
      const tailleDuPnj = tailleDe(statblocks.get(pnj.entity_id)?.size) ?? TAILLE_PJ_PAR_DEFAUT;
      const monture = allies.find((m) => {
        // Sans plan, deux créatures du même camp dans la même zone vis-à-vis du personnage sont tenues pour voisines.
        const voisine = contactEntre(pnj, m) ?? (pnj.entity_id !== null && m.entity_id !== null && zones.get(pnj.entity_id) !== undefined && zones.get(pnj.entity_id) === zones.get(m.entity_id));
        if (!auCombat(m) || !m.entity_id || lireSelle(clesDEtats(m)) || !montureDressee(m.label) || !voisine) return false;
        const tailleM = tailleDe(statblocks.get(m.entity_id)?.size);
        return tailleM !== null && !("refus" in monterEnSelle({ vitesseM: vitesse, restantM: vitesse, cavalier: tailleDuPnj, monture: { taille: tailleM, distanceM: null, auContact: true } }));
      });
      if (monture?.entity_id) {
        const marques = marquesDeSelle({ cavalierId: pnj.id, montureId: monture.id, controlee: true });
        for (const [ligne, marque] of [[pnj, marques.cavalier], [monture, marques.monture]] as const) {
          effets.push({ action: "apply_condition", who: `participant:${ligne.id}`, key: marque });
          etatsPoses.set(ligne.id, [...(etatsPoses.get(ligne.id) ?? []), marque]);
        }
        faits.push(`${pnj.label} saute en selle sur ${monture.label}.`);
      }
    }
    // V4-188 : en selle sur une monture contrôlée, il va à la vitesse de sa monture.
    const selleDuPnj = lireSelle(clesDEtats(pnj));
    const montureDuPnj = selleDuPnj?.role === "cavalier" ? lignes.find((l) => l.id === selleDuPnj.autreId) : undefined;
    const vitesseMontee = montureDuPnj?.entity_id && montureControlee(clesDEtats(montureDuPnj)) ? vitesses.get(montureDuPnj.entity_id) : undefined;
    if (vitesseMontee !== undefined) vitesse = vitesseRalentie(vitesseMontee, etatsDe(pnj)) / (demiVitesse ? 2 : 1);

    // V4-114 (C18) : une conduite imposée passe avant son but de combat et son moral (ADR 0122) : Injonction,
    // Suggestion, Confusion (tirée au d10 par le serveur au début de son tour). Le moteur tranche le geste (règle 8).
    let motifDeFuite: string | null = null;
    /** V4-114 : sous l'emprise d'une Domination, il ne teste pas son moral. */
    let sousEmprise = false;
    /** « Cesse le combat » : le camp qu'il n'attaque plus (celui de la source). */
    let campEpargne: boolean | null = null;
    const imposee = conduites.get(pnj.id);
    if (imposee?.conduct) {
      if (imposee.untilTurnEnd) conduitesSuivies.push(imposee.instanceId);
      const source = sourceDeLaConduite(imposee);
      const aPortee = lignes.filter((l) => l.id !== pnj.id && auCombat(l) && contactEntre(pnj, l) === true).map((l) => l.id);
      // V4-95 : la fureur du berserker vise la créature la plus proche à 18 m (à égalité, tirée au hasard).
      const plusProches = imposee.conduct.order === "berserk" ? lesPlusProchesDuPnj(pnj) : undefined;
      if (plusProches && plusProches.length === 0) {
        await deleteFeatureEffect(supabase, imposee.instanceId);
        faits.push(`${pnj.label} : personne à portée, ${imposee.label.toLowerCase()} retombe.`);
      }
      // V4-247 (Couronne du dément) : la source désigne une créature au contact, du camp opposé au sien ; le moteur choisit pour elle.
      const choisies =
        imposee.conduct.order === "attack_chosen" && source
          ? aPortee.filter((id) => {
              const l = lignes.find((x) => x.id === id);
              return l !== undefined && l.id !== source.id && campDe(l) !== campDe(source);
            })
          : undefined;
      const conduite = conduiteDuTour(imposee.conduct, serverRng, { aPortee, ...(plusProches ? { plusProches } : {}), ...(choisies ? { choisies } : {}) });
      const g = conduite.geste;
      const visee = (g.kind === "attack_random" || g.kind === "berserk") && g.targetId ? (lignes.find((l) => l.id === g.targetId) ?? null) : null;
      const fait = faitDeConduite({ nom: pnj.label, sourceNom: source?.label ?? "sa source", conduite, libelle: imposee.label, cibleNom: visee?.label ?? null });
      if (g.kind === "serve") {
        // Domination : son tour suit sa tactique, pour le camp de sa source (plus haut), sans test de moral.
        faits.push(fait);
        sousEmprise = true;
      } else if (g.kind === "flee") {
        motifDeFuite = `obéit à l'ordre « Fuis » ${source ? deNom(source.label) : "de sa source"}`;
      } else if (g.kind === "no_attack") {
        faits.push(fait);
        campEpargne = source ? campDe(source) : null;
      } else if (g.kind === "free") {
        faits.push(fait);
      } else if (g.kind === "grovel") {
        faits.push(fait);
        if (!clesDEtats(pnj).includes("prone")) {
          effets.push({ action: "apply_condition", who: `participant:${pnj.id}`, key: "prone" });
          etatsPoses.set(pnj.id, [...(etatsPoses.get(pnj.id) ?? []), "prone"]);
        }
        continue;
      } else if (g.kind === "approach") {
        faits.push(fait);
        if (source && source.id !== pnj.id) {
          const m = surLePlan && at[source.id] ? allerVers(plan!, at, pnj.id, source.id, vitesse, undefined, terrain) : null;
          if (m && m.metres > 0) await deplacer(pnj, m.point);
          else if (!surLePlan && source.id === pj.id) present = present.map((p) => (p.entityId === pnj.entity_id ? { ...p, zone: zone === "far" ? "near" : "engaged" } : p));
          if (source.id === pj.id && (await surveiller("approche", pnj))) break;
        }
        continue;
      } else if (g.kind === "berserk") {
        // V4-95 : droit vers sa proie, puis l'attaque au contact ; loin, son tour s'arrête au bout du mouvement.
        if (!visee) continue;
        faits.push(fait);
        if (!g.auContact && surLePlan && at[visee.id]) {
          const m = allerVers(plan!, at, pnj.id, visee.id, vitesse, undefined, terrain);
          if (m && m.metres > 0) await deplacer(pnj, m.point);
          if (!m?.contact) continue;
        } else if (!g.auContact) {
          continue;
        }
        const coup = (fiches.get(pnj.entity_id) ?? []).find((a) => a.melee);
        if (coup && (await frapper(pnj, visee, [coup], "", 0))) break;
        continue;
      } else if (g.kind === "attack_random") {
        faits.push(fait);
        const auContact = (fiches.get(pnj.entity_id) ?? []).find((a) => a.melee);
        if (visee && auContact) {
          if (await frapper(pnj, visee, [auContact], "", 0)) break;
        }
        continue;
      } else if (g.kind === "wander") {
        // Confusion 1 : tout son mouvement dans la direction tirée, sur le plan (murs et places prises tranchés par le pas).
        // Sans plan, rien ne dit où le mène l'est ou l'ouest : il reste dans sa zone, le récit dit qu'il erre.
        const depart = at[pnj.id];
        const pas = surLePlan && depart ? stepToward(plan!, at, pnj.id, pointDErrance(depart, g.direction, vitesse), vitesse, terrain) : null;
        if (!pas || pas.metres <= 0) {
          faits.push(surLePlan ? `${fait.replace(/\.$/, "")}, mais aucun passage ne s'ouvre de ce côté.` : fait);
          continue;
        }
        const posPj = at[pj.id];
        const quitteLAllonge = posPj !== undefined && campDuPnj !== campDe(pj) && distance(depart!, posPj) <= allongeDuPj + 0.01 && distance(pas.point, posPj) > allongeDuPj + 0.01;
        faits.push(`${fait.replace(/\.$/, "")} (${String(pas.metres).replace(".", ",")} m).`);
        // V4-65 : il quitte l'allonge du personnage sans se désengager : le personnage peut le frapper au passage.
        if (quitteLAllonge && pjPeutFrapper && pj.entity_id) {
          faits.push(`${pnj.label} quitte l'allonge de ${pj.label}, qui peut le frapper au passage.`);
          pause = { combatId: combat.id, pnjParticipantId: pnj.id, ...(avantLePjSeulement ? { avantLePj: true } : {}), naturel: 0, total: 0, degats: 0, critique: false, ca: 0, phrase: "", types: "", opportunite: true, vers: pas.point, suite: [] };
          break;
        }
        await deplacer(pnj, pas.point);
        continue;
      } else {
        // Halte, Lâche, et Confusion 2 à 6 : il ne fait rien de son tour.
        faits.push(fait);
        // V4-180 : ce qu'il lâche tombe à ses pieds (sur le plan, à sa place) ; il le reprendra.
        if (g.kind === "drop" && pnj.entity_id && !armesDuPnjAuSol(solDesPnj, pnj.entity_id)) {
          const ici = surLePlan ? at[pnj.id] : undefined;
          solDesPnj = poserAuSol(solDesPnj, pnj.entity_id, [{ itemId: ARMES_DU_PNJ, label: "ses armes", ...(ici ? { point: ici } : {}) }]);
          faits.push(`Les armes ${deNom(pnj.label)} tombent à ses pieds.`);
        }
        continue;
      }
    }

    // V4-180 : ses armes au sol. À ses pieds, il les reprend d'une interaction gratuite (SRD 5.2.1) ; poussé au loin,
    // il y retourne d'abord (son mouvement s'y dépense) et, s'il ne les atteint pas, son tour s'y passe.
    const tombees = pnj.entity_id ? armesDuPnjAuSol(solDesPnj, pnj.entity_id) : null;
    if (tombees && pnj.entity_id) {
      const reprise = repriseDesArmes(tombees.point, surLePlan ? at[pnj.id] : undefined);
      if (reprise === "a_portee") {
        solDesPnj = retirerDuSol(solDesPnj, pnj.entity_id, ARMES_DU_PNJ);
        faits.push(`${pnj.label} ramasse ${tombees.label} (interaction gratuite).`);
      } else {
        const pas = stepToward(plan!, at, pnj.id, tombees.point!, vitesse, terrain);
        // V4-247 (Duel forcé) : en laisse, il ne va pas chercher son arme plus loin que la laisse.
        const borne = pas && at[pnj.id] ? bornerLePas(pnj.id, at[pnj.id]!, pas.point) : null;
        if (pas && pas.metres > 0) await deplacer(pnj, borne ?? pas.point);
        if (pas?.reached) {
          vitesse = Math.max(0, vitesse - pas.metres);
          solDesPnj = retirerDuSol(solDesPnj, pnj.entity_id, ARMES_DU_PNJ);
          faits.push(`${pnj.label} retourne ramasser ${tombees.label} (${String(pas.metres).replace(".", ",")} m, interaction gratuite).`);
        } else {
          faits.push(`${pnj.label} court vers ${tombees.label}, restées au sol, sans les atteindre ce tour.`);
          continue;
        }
      }
    }

    // V4-140 : un lycanthrope prend sa forme hybride à son premier tour de combat (action bonus, profil inchangé).
    const forme = changementDeFormeBonus(actionsDesFiches.get(pnj.entity_id) ?? []);
    const utilisesForme = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
    // V4-114 : Confusion lui ôte l'action Bonus.
    const sansBonus = (imposee?.restrictions ?? []).includes("no_bonus_action");
    // V4-184 : sur le plan éthéré, l'araignée de phase revient pour mordre (Saut éthéré, action bonus).
    sauterDansLEther(pnj, "debut", sansBonus);
    // V4-184 : le personnage déjà tombé à son contact : le feu follet consume sa vie (action bonus).
    if (!sansBonus) await consumerLaVie(pnj);
    // V4-184 : la dryade passe d'un arbre à l'autre pour approcher le personnage (Marche des arbres, action bonus).
    marcherDArbreEnArbre(pnj, campDe(pj) !== campDe(pnj) && auCombat(pj) ? pj : undefined, sansBonus);
    // V4-184 : ceux qu'envoûte son Chant marchent vers la harpie.
    await attirerParLeChant(pnj);
    // V4-184 : un lycanthrope que le moteur lit (sa forme, sa taille) passe par sa propre tenue, plus bas.
    if (forme && !lycanthropies.has(pnj.entity_id) && !sansBonus && !bonusJoues.has(pnj.id) && !(utilisesForme[forme.cle] ?? 0) && adversaires.some(auCombat)) {
      depenserActionBonus(pnj, null);
      usagesApres.set(pnj.id, { ...utilisesForme, [forme.cle]: 1 });
      faits.push(`${pnj.label} prend sa forme hybride (${abilityName(forme.nom)}, action bonus) ; son profil ne change pas.`);
    }
    // V4-140 : un sort de soin en action bonus (Bénédiction de la licorne, Aide divine) sur l'allié le plus blessé, en péril.
    const soin = sansBonus ? null : soinBonus(pnj, allies);
    if (soin) {
      depenserActionBonus(pnj, null);
      const utilisesSoin = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
      if (soin.sort.usages !== null) usagesApres.set(pnj.id, { ...utilisesSoin, [cleDUsage(soin.sort)]: (utilisesSoin[cleDUsage(soin.sort)] ?? 0) + 1 });
      const avant = pv.get(soin.cible.id) ?? 0;
      const apres = Math.min(soin.cible.hp_max ?? avant + soin.montant, avant + soin.montant);
      pv.set(soin.cible.id, apres);
      effets.push({ action: "heal", who: `participant:${soin.cible.id}`, amount: soin.montant });
      const qui = soin.cible.id === pnj.id ? "lui-même" : soin.cible.label;
      faits.push(`${pnj.label} lance ${soin.nom} sur ${qui} (action bonus) : ${soin.montant} points de vie rendus.`);
    } else if (!(await soinParAptitude(pnj, allies, "bonus")) && !sansBonus && !(await jetonEnActionBonus(pnj))) await renfortBonus(pnj, allies);
    // V4-187 : la torche que le vent a soufflée, il la rallume (boîte d'allume-feu, action Bonus).
    if (!sansBonus) await rallumerSaFlamme(pnj);
    // V4-184 : Gémissement (action bonus) : effrayés jusqu'à la fin de son prochain tour, ceux qui ne s'en sont pas encore immunisés.
    if (!sansBonus && (await capaciteBonus(pnj))) break;
    // V4-184 : le Cauchemar de l'incube (action bonus, Recharge 6) : endormi à 20 PV ou moins, blessé sinon.
    if (!sansBonus && (await cauchemar(pnj))) break;
    // V4-184 : le Cri de guerre (géant du givre) ; l'avantage de son cri d'avant tombe ici, au début de son tour.
    await criDeGuerre(pnj, allies, sansBonus);
    // V4-184 : Ramener (ettercap, action bonus) : la proie entravée par sa toile, tirée vers lui.
    if (!sansBonus && !bonusJoues.has(pnj.id) && ramenes.get(pnj.entity_id)?.parLaMultiattaque === false) await ramener(pnj);

    // Le test de moral, au début de son tour (ADR 0122, point 3) ; sous un ordre imposé, l'ordre décide (V4-114).
    const esprit = esprits.get(pnj.entity_id);
    if (esprit && !motifDeFuite && !sousEmprise) {
      const pvMax = pnj.hp_max ?? 0;
      const declencheurs = declencheursDeMoral({
        pv: pv.get(pnj.id) ?? 0,
        pvMax,
        alliesTombes: allies.filter((p) => !auCombat(p)).map((p) => p.id),
        alliesDebout: allies.filter(auCombat).length,
        ennemisDebout: adversaires.filter(auCombat).length,
        testes: esprit.testes,
      });
      const { esprit: apres, jet } = testDeMoral(esprit, declencheurs, { engage: zone === "engaged", pv: pv.get(pnj.id) ?? 0, pvMax }, serverRng);
      if (jet) {
        esprits.set(pnj.entity_id, apres);
        espritsChanges = true;
        const lu = `moral : ${jet.total} (dé : ${jet.naturel}) contre DD ${jet.dd}`;
        if (apres.etat === "fuite") motifDeFuite = `perd courage (${lu})`;
        if (apres.etat === "rendu") {
          faits.push(dire({ sorte: "reddition", acteur: refDeLigne(pnj, pj.entity_id), texte: `${pnj.label} perd courage (${lu}) et se rend.` }));
          continue;
        }
        if (!motifDeFuite) faits.push(dire({ sorte: "tient_bon", acteur: refDeLigne(pnj, pj.entity_id), texte: `${pnj.label} tient bon (${lu}).` }));
      }
    }
    // V4-78 : une proie levée au bout d'une traque ne se bat pas.
    if (esprit?.proie && !motifDeFuite && !sousEmprise) motifDeFuite = "prend peur";
    // V4-247 (Duel forcé) : en laisse, il ne peut pas s'éloigner volontairement de sa source : il reste au combat.
    const laisse = motifDeFuite ? laisses.get(pnj.id) : undefined;
    if (motifDeFuite && laisse) {
      faits.push(`${pnj.label} ${motifDeFuite}, mais ne peut pas s'éloigner de ${lignes.find((l) => l.id === laisse.ancreId)?.label ?? "son adversaire"} (${laisse.nom}) : il reste et se bat.`);
      motifDeFuite = null;
    }
    // La fuite : son moral a lâché (ADR 0122), ou l'ordre « Fuis » (V4-114).
    if (motifDeFuite) {
      // V4-184 : l'horriflamme fuit par la Foulée éthérée (son action, un téléport : ni prise ni attaque d'opportunité).
      const foulee = fouleesEtherees.get(pnj.entity_id);
      if (foulee) {
        faits.push(dire({ sorte: "fuite", acteur: refDeLigne(pnj, pj.entity_id), texte: `${pnj.label} ${motifDeFuite} et s'efface dans le plan éthéré (${abilityName(foulee.nom)}) : il quitte le combat.` }));
        for (const x of prises.filter((y) => y.cibleId === pnj.id)) lacherLaPrise(x, pnj, lignes.find((l) => l.id === x.sourceId) ?? pnj);
        present = present.filter((p) => p.entityId !== pnj.entity_id);
        continue;
      }
      if (clesDEtats(pnj).includes("grappled")) {
        // V4-68 : empoigné, il ne peut pas s'éloigner : il se débat d'abord ; dégagé, il s'enfuit.
        faits.push(dire({ sorte: "fuite", acteur: refDeLigne(pnj, pj.entity_id), circonstances: ["retenu"], texte: `${pnj.label} ${motifDeFuite} et veut s'enfuir, mais il est empoigné.` }));
        const fiche = statblocks.get(pnj.entity_id);
        // V4-150 : pas de fenêtre ici (la fuite suivrait la reprise) : le test de dégagement se joue d'un trait.
        if (!fiche || (await seDegager(pnj, fiche, false)) !== true) continue;
      }
      // V4-184 : un fiélon qui se métamorphose fuit dans la forme qui vole le mieux (le corbeau du diablotin, la chauve-souris
      // du quasit), ou reprend sa vraie forme pour retrouver ses ailes (la succube déguisée). Son action, ou son action bonus.
      const meta = pnj.entity_id ? metamorphoses.get(pnj.entity_id) : undefined;
      const tenue = formeTenue(etatsActuels(pnj));
      const envol = meta && (!meta.bonus || !bonusJoues.has(pnj.id)) ? formeDEnvol(meta.profil, tenue, meta.speed) : null;
      if (meta && envol) {
        if (meta.bonus) depenserActionBonus(pnj, null);
        if (tenue) retirerMarque(pnj, `${PREFIXE_FORME}${tenue}`);
        if (envol.forme) {
          // V4-184 : la taille de la forme, quand la fiche la dit (la chauve-souris Très petite du vampire).
          const taille = meta.profil.formes.find((f) => f.nom === envol.forme)?.taille;
          const tailleTenue = taille ? etatsActuels(pnj).find((c) => c.startsWith("taille:")) : undefined;
          if (tailleTenue) retirerMarque(pnj, tailleTenue);
          const marques = [`${PREFIXE_FORME}${envol.forme}`, ...(taille ? [marqueDeTaille(taille)] : [])];
          for (const key of marques) effets.push({ action: "apply_condition", who: `participant:${pnj.id}`, key });
          pnj.conditions = [...etatsDe(pnj).filter((c) => c !== tailleTenue), ...marques];
        }
        const vol = String(envol.vol).replace(".", ",");
        const geste = envol.forme
          ? `prend la forme d'${["araignée", "chauve-souris", "brume"].includes(FORMES_FR[envol.forme] ?? "") ? "une" : "un"} ${FORMES_FR[envol.forme] ?? envol.forme} (${abilityName(meta.profil.nom)}${meta.bonus ? ", action bonus" : ""}, vol ${vol} m)`
          : `reprend sa vraie forme et ses ailes (${abilityName(meta.profil.nom)}${meta.bonus ? ", action bonus" : ""}, vol ${vol} m)`;
        motifDeFuite = `${motifDeFuite}, ${geste}`;
      }
      // V4-198 : qui sait une illusion couvre sa fuite (son action, si la métamorphose ne l'a pas prise).
      const illusionniste = pnj.entity_id ? illusionnistes.get(pnj.entity_id) : undefined;
      if (illusionniste && pnj.entity_id && !(meta && envol && !meta.bonus) && scene.locationId) {
        const utilises = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
        const couverture = illusionDeFuite({ incantation: illusionniste, utilises, lanceurId: pnj.entity_id, lanceurNom: pnj.label, locationId: scene.locationId, piece: pieceCourante(scene), maintenant: minutesAbsolues(scene.time), id: `pnj:${pnj.id}:${combat.round}`, peutSeConcentrer: peutSeConcentrer(pnj) });
        if (couverture) {
          if (couverture.sort.usages !== null) usagesApres.set(pnj.id, { ...utilises, [cleDUsage(couverture.sort)]: (utilises[cleDUsage(couverture.sort)] ?? 0) + 1 });
          if (couverture.illusion.concentration) {
            concentrationsApres.set(pnj.id, { label: couverture.illusion.sortNom });
            concentrationsPnj[pnj.entity_id] = { sort: couverture.illusion.sortNom, combatId: combat.id };
            concentrationsPnjChange = true;
          }
          illusionsDesPnj.push(couverture.illusion);
          faits.push(couverture.fait);
        }
      }
      // V4-67 : sa fuite déclenche ce que le personnage tenait prêt (« le premier qui s'enfuit ») ; touché à mort, il ne part pas.
      if (prepPj?.declencheur === "sortie") {
        faits.push(`${pnj.label} ${motifDeFuite} et tourne les talons.`);
        if (await surveiller("sortie", pnj)) break;
        faits.pop();
      }
      // V4-65 : il quitte l'allonge du personnage sans se désengager ; le personnage peut le frapper au passage (esquisse B, choix de l'auteur).
      // V4-189 : sur le plan, à portée de son allonge (3 m avec une arme Allonge).
      const auContactDuPj = surLePlanPnj(pnj) ? distance(at[pnj.id]!, at[pj.id]!) <= allongeDuPj + 0.01 : zone === "engaged";
      // V4-139 : une action bonus qui le désengage (Ruse, Fuite agile) : il part sans attaque d'opportunité.
      const desengage = auContactDuPj ? desengagementBonus(actionsDesFiches.get(pnj.entity_id) ?? [], usageDisponible(pnj), milieuDe(pnj)) : null;
      if (desengage) {
        depenserActionBonus(pnj, desengage.usage);
        faits.push(dire({ sorte: "fuite", acteur: refDeLigne(pnj, pj.entity_id), texte: `${pnj.label} ${motifDeFuite}, se désengage (${abilityName(desengage.nom)}, action bonus) et s'enfuit.` }));
        present = present.filter((p) => p.entityId !== pnj.entity_id);
        continue;
      }
      if (pjPeutFrapper && auContactDuPj && pj.entity_id) {
        faits.push(`${pnj.label} ${motifDeFuite} et tourne les talons : il quitte l'allonge de ${pj.label}, qui peut le frapper au passage.`);
        pause = { combatId: combat.id, pnjParticipantId: pnj.id, ...(avantLePjSeulement ? { avantLePj: true } : {}), naturel: 0, total: 0, degats: 0, critique: false, ca: 0, phrase: "", types: "", opportunite: true };
        break;
      }
      faits.push(dire({ sorte: "fuite", acteur: refDeLigne(pnj, pj.entity_id), texte: `${pnj.label} ${motifDeFuite} et s'enfuit.` }));
      present = present.filter((p) => p.entityId !== pnj.entity_id);
      continue;
    }

    // Son protégé meurt à terre : il vient le stabiliser plutôt que frapper.
    const secouru = pjMourant && pj.entity_id ? aSecourir(esprit, [pj.entity_id], zone) : null;
    if (secouru && etatPj && pj.entity_id) {
      const soin = jetDeSecours(medecine.get(pnj.entity_id) ?? 0, serverRng);
      const lu = `Médecine : ${soin.total} (dé : ${soin.naturel}) contre DD 10`;
      if (zone === "near") present = present.map((p) => (p.entityId === pnj.entity_id ? { ...p, zone: "engaged" } : p));
      if (soin.reussi) {
        faits.push(`${pnj.label}${zone === "near" ? " accourt et" : ""} stabilise ${pj.label} (${lu}).`);
        const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
        await applyRuntimeStateChange(supabase, {
          entityId: pj.entity_id,
          campaignId: params.campaignId,
          patch: { death_saves: { success: 3, fail: etatPj.death_saves.fail } },
          note: `Stabilisé par ${pnj.label}`,
          sessionId,
          actor: "system",
          actorUserId: null,
        });
        pjMourant = false;
      } else {
        faits.push(`${pnj.label}${zone === "near" ? " accourt et" : ""} tente de stabiliser ${pj.label} (${lu}) — raté.`);
      }
      continue;
    }

    // V4-175 : un allié du PNJ est mort (le personnage ou un compagnon à trois échecs, une créature sans fiche à 0 PV) ;
    // s'il sait le relever (Retour à la vie), il le fait, à son contact, dans le délai du sort que la date de la mort
    // permet de lire. Hors délai, il ne le tente pas : le moteur le sait avant lui. La partie solo ne finit alors pas
    // (ADR 0124). Les deux camps le font : un prêtre adverse relève aussi les siens.
    if (esprit?.but !== "survivre") {
      const incantation = incantationDe(pnj);
      const utilises = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
      const sortRelever = incantation?.sorts.find((x) => {
        const m = mecaniques.get(x.key);
        return !x.cout && m?.genre === "raise" && composantesDuPnj(pnj, m, incantation).ok && (x.usages === null || (utilises[cleDUsage(x)] ?? 0) < x.usages);
      });
      const m = sortRelever ? mecaniques.get(sortRelever.key) : undefined;
      const noeud = m ? spellSummary(m.effets).raise : null;
      let releve = false;
      if (sortRelever && m && noeud) {
        for (const allie of alliesDe(pnj, campDuPnj)) {
          if (relevesTentes.has(allie.id) || !(await estMort(allie)) || !(contactEntre(pnj, allie) ?? true)) continue;
          relevesTentes.add(allie.id);
          const r = await releverUnMort(supabase, {
            campaignId: params.campaignId,
            spellKey: m.key,
            spellLabel: m.nom,
            casterId: pnj.entity_id,
            targetId: `participant:${allie.id}`,
            targetLabel: allie.label,
            resolu: releveeDuSort(noeud, serverRng),
          });
          if (!r.ok) continue;
          if (sortRelever.usages !== null) usagesApres.set(pnj.id, { ...utilises, [cleDUsage(sortRelever)]: (utilises[cleDUsage(sortRelever)] ?? 0) + 1 });
          pv.set(allie.id, r.hp);
          morts.set(allie.id, false);
          if (allie.id === pj.id) pjMort = false;
          faits.push(`${pnj.label} lance ${m.nom} sur ${allie.label}.`, ...r.facts);
          releve = true;
          break;
        }
      }
      if (releve) continue;
    }

    // V4-175 : un sort hostile tient un allié du PNJ (posé par un adversaire, un état ou une malédiction) ; s'il sait
    // le lever (Dissipation de la magie, une Restauration, Délivrance des malédictions), il le fait, à son contact pour
    // un sort au contact. Le noyau tranche ce qui tombe (`dissiper`), test d'incantation compris (règle 8).
    const incantationFin = esprit?.but !== "survivre" ? incantationDe(pnj) : undefined;
    const ficheFin = statblocks.get(pnj.entity_id);
    const utilisesFin = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
    const leveurs =
      incantationFin && ficheFin
        ? incantationFin.sorts.filter((x) => {
            const m = mecaniques.get(x.key);
            return m?.genre === "end_effect" && !x.cout && composantesDuPnj(pnj, m, incantationFin).ok && (x.usages === null || (utilisesFin[cleDUsage(x)] ?? 0) < x.usages);
          })
        : [];
    if (leveurs.length > 0 && incantationFin && ficheFin) {
      const sources = new Set(adversaires.flatMap((l) => [`participant:${l.id}`, ...(l.entity_id ? [l.entity_id] : [])]));
      let leve = false;
      for (const allie of alliesDe(pnj, campDuPnj)) {
        if ((pv.get(allie.id) ?? 0) <= 0) continue;
        const hostiles = (await effetsDeLAllie(allie)).filter((e) => sources.has(e.source) && !finsTentees.has(e.instanceId));
        if (hostiles.length === 0) continue;
        const leveur = leveurs.find((x) => {
          const noeud = spellSummary(mecaniques.get(x.key)!.effets).endEffect;
          if (!noeud) return false;
          // Dissipation de la magie porte à 36 m ; Délivrance des malédictions et les Restaurations, au contact (SRD 5.2.1).
          if (noeud.spells === undefined && !(contactEntre(pnj, allie) ?? true)) return false;
          return hostiles.some((e) => (noeud.spells && e.spellLevel !== undefined) || (noeud.tags ?? []).some((t) => (e.tags ?? []).includes(t as never)) || (noeud.conditions ?? []).some((c) => e.conditions.includes(c)));
        });
        const m = leveur ? mecaniques.get(leveur.key) : undefined;
        const noeud = m ? spellSummary(m.effets).endEffect : null;
        if (!leveur || !m || !noeud) continue;
        partieDesFins ??= await getCampaignById(supabase, params.campaignId);
        if (!partieDesFins) break;
        const niveau = leveur.niveauLance ?? m.niveau;
        const resolu = finDuSortDUnPnj(noeud, niveau, abilityModifier(ficheFin.abilities[incantationFin.caracteristique]));
        const r = await finDEffetsSolo(supabase, {
          campaignId: params.campaignId,
          rulesetId: partieDesFins.ruleset_id,
          callerId: params.callerId,
          casterEntityId: pnj.entity_id,
          spellLabel: m.nom,
          targetId: `participant:${allie.id}`,
          targetLabel: allie.label,
          text: "",
          resolu,
          rng: serverRng,
        });
        if (leveur.usages !== null) usagesApres.set(pnj.id, { ...utilisesFin, [cleDUsage(leveur)]: (utilisesFin[cleDUsage(leveur)] ?? 0) + 1 });
        for (const e of hostiles) finsTentees.add(e.instanceId);
        faits.push(`${pnj.label} lance ${m.nom} sur ${allie.label}.`, ...r);
        leve = true;
        break;
      }
      if (leve) continue;
    }

    // Celui qui menace ce qu'il défend : l'agresseur pour la défense, la cible pour l'attaque.
    const menace = campDuPnj === campAgresseur ? minds?.cibleId : minds?.agresseurId;
    // V4-105 (D10) : un Charmé ne vise pas celle qui le charme ; un Effrayé ne s'approche pas de sa source ; Vitesse 0, il ne bouge pas.
    const profilPnj = profilDe(pnj);
    const ennemisTous = adversaires
      .filter(auCombat)
      .filter((p) => peutNuireA(profilPnj, idsDe(p)))
      // V4-114 : « Cesse le combat » (Suggestion) : ni la source ni son camp.
      .filter((p) => campEpargne === null || campDe(p) !== campEpargne)
      // V4-142 : l'engloutie est à l'abri total du dehors et ne vise que celle qui l'a engloutie ; celle-ci la ronge sans la frapper.
      // V4-195 (Clignotement) : sur le Plan Éthéré, le personnage est hors de portée de ce plan.
      .filter((p) => !(pjEthere && p.id === pj.id))
      .filter((p) => engloutiPar(etatsActuels(p)) === null && !abriTotalDEngloutissement({ id: pnj.id, conditions: etatsActuels(pnj) }, { id: p.id, conditions: etatsActuels(p) }))
      .map((p) => ({ id: p.id, joueur: p.id === pj.id, pv: pv.get(p.id) ?? 0, menace: p.entity_id !== null && p.entity_id === menace }));
    // V4-125 : le personnage est Caché. Sa Perception passive le trouve sans rien dépenser ; sinon il vise un autre
    // ennemi, ou, faute d'autre, il prend l'action Chercher (test de Perception contre le total de Discrétion).
    let ennemis = ennemisTous;
    // V4-195 (Épine mentale) : révélé à ce PNJ, le personnage ne lui est pas caché.
    const cacheDuPj = etatsDuPjVusPar(pnj).some((c) => perceptionConditions([c])[0] === "hidden") ? etatsActuels(pj).filter((c) => perceptionConditions([c])[0] === "hidden") : [];
    if (cacheDuPj.length > 0 && ennemisTous.some((e) => e.joueur)) {
      const fichePnj = statblocks.get(pnj.entity_id);
      const bonus = fichePnj ? bonusDePerception(fichePnj) : 0;
      const seuil = pj.stealth_total ?? DD_SE_CACHER;
      // V4-190 : la Sensibilité au soleil pèse sur sa Perception (désavantage, −5 à la passive).
      const auSoleil = await soleilSurSesTests(pnj);
      const passive = 10 + bonus + (auSoleil === "advantage" ? 5 : auSoleil === "disadvantage" ? -5 : 0) >= seuil;
      const autres = ennemisTous.filter((e) => !e.joueur);
      if (passive) {
        for (const key of cacheDuPj) retirerMarque(pj, key);
        faits.push(`${pnj.label} repère ${pj.label}, qui n'est plus caché.`);
      } else if (autres.length > 0) {
        ennemis = autres;
      } else {
        const r = chercherLeCache({ bonusPerception: bonus, stealthTotal: seuil, avantage: auSoleil }, serverRng);
        const lu = r.parPassive ? "" : ` (Perception${auSoleil === "disadvantage" ? " en plein soleil, avec désavantage" : ""} : ${r.jet.total}, dé : ${r.jet.naturel})`;
        if (r.trouve) for (const key of cacheDuPj) retirerMarque(pj, key);
        faits.push(r.trouve ? `${pnj.label} cherche et trouve ${pj.label}${lu} : il n'est plus caché.` : `${pnj.label} cherche ${pj.label} sans le trouver${lu}.`);
        continue;
      }
    }
    // V4-195 (Sanctuaire) : pour viser le personnage protégé, le PNJ fait d'abord le JS de la garde (une fois par tour) ;
    // raté, il choisit un autre ennemi, ou renonce à l'attaque s'il n'en a pas d'autre.
    const garde = pjEntite && ennemis.some((e) => e.joueur) ? effetsDuPj.find((e) => e.garde)?.garde : undefined;
    if (garde) {
      const fichePnj = statblocks.get(pnj.entity_id);
      const bonus = fichePnj ? modificateurJetPnj(fichePnj, { kind: "save", key: garde.ability, label: ABILITY_LABELS[garde.ability] }) : 0;
      const jet = resoudreJetPnj(bonus, garde.dc, serverRng, sauvegardeSelonEtats(profilDe(pnj), garde.ability), etatsActuels(pnj));
      const nom = effetsDuPj.find((e) => e.garde)?.label ?? "Sanctuaire";
      if (!jet.reussi) {
        ennemis = ennemis.filter((e) => !e.joueur);
        faits.push(`${pnj.label} ne peut se résoudre à viser ${pj.label} (${nom} : sauvegarde de ${ABILITY_LABELS[garde.ability]} ratée)${ennemis.length > 0 ? " et choisit une autre cible" : ""}.`);
      } else {
        faits.push(`${pnj.label} passe outre ${nom} (sauvegarde de ${ABILITY_LABELS[garde.ability]} réussie).`);
      }
    }
    // V4-195 (Sanctuaire) : un compagnon protégé (le personnage a posé la garde sur lui) : même JS, une fois par tour et par
    // compagnon visé ; raté, le PNJ ne le vise pas. Les effets du combat sont lus une fois par round (déjà partagés).
    if (ennemis.some((e) => !e.joueur)) {
      const pcIdsGarde = new Set(pjEntite ? [pjEntite] : []);
      effetsDuCombatLus ??= await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIdsGarde, callerIsGm: true });
      const fichePnj = statblocks.get(pnj.entity_id);
      const retenus = new Set<string>();
      for (const e of ennemis) {
        if (e.joueur) continue;
        const ligne = lignes.find((l) => l.id === e.id);
        if (!ligne) continue;
        const porteur = porteurDeLaLigne(ligne, pcIdsGarde);
        const protection = effetsDuCombatLus.find((x) => x.bearer === porteur && x.garde);
        if (!protection?.garde) continue;
        const g = protection.garde;
        const bonus = fichePnj ? modificateurJetPnj(fichePnj, { kind: "save", key: g.ability, label: ABILITY_LABELS[g.ability] }) : 0;
        const jet = resoudreJetPnj(bonus, g.dc, serverRng, sauvegardeSelonEtats(profilDe(pnj), g.ability), etatsActuels(pnj));
        if (!jet.reussi) {
          retenus.add(e.id);
          faits.push(`${pnj.label} ne peut se résoudre à viser ${ligne.label} (${protection.label} : sauvegarde de ${ABILITY_LABELS[g.ability]} ratée).`);
        } else {
          faits.push(`${pnj.label} passe outre ${protection.label} sur ${ligne.label} (sauvegarde de ${ABILITY_LABELS[g.ability]} réussie).`);
        }
      }
      if (retenus.size > 0) ennemis = ennemis.filter((e) => !retenus.has(e.id));
    }
    // V4-184 : un lycanthrope dans sa vraie forme prend sa forme hybride (action bonus), où toutes ses attaques se jouent,
    // à sa taille (« Large wolf-humanoid hybrid ») ; la tactique fixe du moteur, au premier tour où il peut agir.
    const lycan = lycanthropies.get(pnj.entity_id);
    // Une forme prise avant V4-184 (l'usage noté, sans marque) se tient sans geste ni phrase.
    const dejaHybride = forme !== null && (utilisesForme[forme.cle] ?? 0) > 0;
    if (lycan && formeTenue(etatsActuels(pnj)) === null && (dejaHybride || ((!lycan.bonus || (!bonusJoues.has(pnj.id) && !sansBonus)) && adversaires.some(auCombat)))) {
      if (lycan.bonus && !dejaHybride) depenserActionBonus(pnj, null);
      const tailleTenue = etatsActuels(pnj).find((c) => c.startsWith("taille:"));
      if (tailleTenue) retirerMarque(pnj, tailleTenue);
      const marques = [`${PREFIXE_FORME}${FORME_HYBRIDE}`, marqueDeTaille(lycan.hybride)];
      for (const key of marques) effets.push({ action: "apply_condition", who: `participant:${pnj.id}`, key });
      pnj.conditions = [...etatsDe(pnj).filter((c) => c !== tailleTenue), ...marques];
      if (!dejaHybride) faits.push(`${pnj.label} prend sa forme ${FORMES_DE_LYCANTHROPE_FR[FORME_HYBRIDE]} (${abilityName(lycan.nom)}${lycan.bonus ? ", action bonus" : ""}) : taille ${TAILLES_FR[lycan.hybride].toLowerCase()}.`);
    }
    // V4-184 : seulement les attaques de la forme qu'il tient.
    // V4-197 (Désarmement, esquisse A) : sans l'attaque de l'arme tombée ; sans autre attaque, il la ramasse (son action).
    const tombee = armeTombee(pnj);
    const attaques = toutesSesAttaques.filter(dansSaForme(pnj)).filter((a) => a.name !== tombee);
    if (tombee && attaques.length === 0 && toutesSesAttaques.length > 0) {
      retirerMarque(pnj, MARQUE_DESARME);
      faits.push(`${pnj.label} ramasse son arme (${tombee}) : son action y passe.`);
      continue;
    }
    let action = tactiqueDuPnj({ zone, attaques, ennemis, ...(esprit ? { but: esprit.but } : {}) });
    const ficheDuPnj = statblocks.get(pnj.entity_id);
    // V4-193 (Frappe piégeuse) : tenu par un effet dont on se libère par une action (des plantes qui l'Entravent), il
    // tente de s'en libérer (son action) : le test de l'effet contre son DD figé ; réussi, l'effet et ses états tombent.
    if (ficheDuPnj) {
      const pcIdsLib = new Set(pj.entity_id ? [pj.entity_id] : []);
      effetsDuCombatLus ??= await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: pcIdsLib, callerIsGm: true });
      const portes = clesDEtats(pnj);
      // V4-195 (Détection des pensées) : sondé, il chasse l'intrus de son esprit quand il n'a personne à frapper ce tour.
      const lib = liberationsDesEffets(effetsDuCombatLus, porteurDeLaLigne(pnj, pcIdsLib)).find((l) => l.conditions.some((c) => portes.includes(c)) || (l.finALaSource !== undefined && action.kind !== "attack"));
      if (lib) {
        const skill = lib.skill && lib.skill in SKILL_ABILITIES ? (lib.skill as Skill) : null;
        const bonus = skill ? modificateurJetPnj(ficheDuPnj, { kind: "skill", key: skill, label: skill }) : Math.floor((ficheDuPnj.abilities[lib.ability] - 10) / 2);
        const issue = combinerTous(testSelonEtats(profilDe(pnj), { ability: lib.ability }).avantage, await soleilSurSesTests(pnj));
        const jet = resoudreJetPnj(bonus, lib.dc, serverRng, issue, etatsActuels(pnj));
        const lu = jet.automatique ? "raté d'office" : `${jet.total} contre DD ${lib.dc}`;
        if (jet.reussi) {
          await deleteFeatureEffect(supabase, lib.zoneId);
          effetsDuCombatLus = effetsDuCombatLus.filter((e) => e.instanceId !== lib.zoneId);
          for (const c of lib.conditions) retirerMarque(pnj, c);
          if (lib.finALaSource) {
            await finirLeSortDeLaSource(supabase, { campaignId: params.campaignId, callerId: params.callerId, callerIsGm: true, fin: lib.finALaSource, label: lib.label });
            effetsDuCombatLus = effetsDuCombatLus.filter((e) => !(e.bearer === lib.finALaSource!.source && (e.tags ?? []).some((t) => lib.finALaSource!.tags.includes(t))));
          }
          faits.push(lib.finALaSource ? `${pnj.label} chasse l'intrus de son esprit (${lu}) : le sort prend fin.` : `${pnj.label} se libère de ${lib.label} (${lu}).`);
        } else {
          faits.push(`${pnj.label} tente de se libérer de ${lib.label} (${lu}) — raté.`);
        }
        continue;
      }
    }
    // V4-68 : empoigné, il se dégage (son action) quand la prise le gêne : il vise un autre que son agrippeur, ou ne peut l'atteindre.
    if (ficheDuPnj && clesDEtats(pnj).includes("grappled")) {
      const tenu = prises.find((x) => x.cibleId === pnj.id);
      const viseeId = action.kind === "attack" ? action.targetId : null;
      const visee = viseeId ? lignes.find((l) => l.id === viseeId) : undefined;
      const aDistance = action.kind === "attack" && action.attack.ranged && !action.attack.melee;
      const auContactDeSaCible = aDistance || (visee ? (contactEntre(pnj, visee) ?? zone === "engaged") : false);
      const viseLAgrippeur = tenu !== undefined && visee?.id === tenu.sourceId;
      if (doitSeDegager({ but: esprit?.but ?? "vaincre", fuit: false, viseLAgrippeur, auContactDeSaCible })) {
        if ((await seDegager(pnj, ficheDuPnj)) === "pause") break;
        continue;
      }
    }
    // V4-132 : pris dans un piège à mâchoires, il s'en libère (son action) quand sa cible n'est pas à sa portée :
    // Force (Athlétisme) contre le DD du piège, figé à la pose ; chaque test raté lui inflige le dégât du piège.
    if (ficheDuPnj && clesDEtats(pnj).includes(MARQUE_PRIS_AU_PIEGE)) {
      const viseeId = action.kind === "attack" ? action.targetId : null;
      const visee = viseeId ? lignes.find((l) => l.id === viseeId) : undefined;
      const aDistance = action.kind === "attack" && action.attack.ranged && !action.attack.melee;
      const aPortee = aDistance || (visee ? (contactEntre(pnj, visee) ?? zone === "engaged") : false);
      if (!aPortee) {
        effetsDuCombatLus ??= await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combat.id, participants: lignes, pcEntityIds: new Set(pj.entity_id ? [pj.entity_id] : []), callerIsGm: true });
        const piege = effetsDuCombatLus.flatMap((e) => e.zone?.hits ?? []).find((h) => h.escape && (h.conditions ?? []).includes(MARQUE_PRIS_AU_PIEGE))?.escape;
        const dd = piege?.dc ?? 13;
        const bonus = modificateurJetPnj(ficheDuPnj, { kind: "skill", key: "athletics", label: "athletics" });
        const jet = resoudreJetPnj(bonus, dd, serverRng, testSelonEtats(profilDe(pnj), { ability: "str" }).avantage);
        const lu = `Athlétisme : ${jet.automatique ? "raté d'office" : `${jet.total} contre DD ${dd}`}`;
        if (jet.reussi) {
          retirerMarque(pnj, MARQUE_PRIS_AU_PIEGE);
          faits.push(`${pnj.label} se libère du piège à mâchoires (${lu}).`);
        } else {
          const blesse = piege?.fail_damage ? Math.max(0, evaluate(piege.fail_damage.amount, {}, serverRng, "roll").value) : 0;
          if (blesse > 0) await toucher(pnj, blesse, [], [piege?.fail_damage?.damage_type ?? "piercing"]);
          faits.push(`${pnj.label} tente de se libérer du piège à mâchoires (${lu}) : raté${blesse > 0 ? `, ${blesse} dégât${blesse > 1 ? "s" : ""} perforant${blesse > 1 ? "s" : ""}` : ""}.`);
        }
        continue;
      }
    }
    // V4-68 (ADR 0122) : qui veut arrêter sans tuer empoigne sa cible, puis la jette à terre ; ensuite il frappe.
    if (ficheDuPnj && esprit?.but === "arreter" && action.kind === "attack") {
      const cibleId = action.targetId;
      const cible = lignes.find((l) => l.id === cibleId)!;
      const contact = cible.id === pj.id ? zone === "engaged" || (surLePlan && distance(at[pnj.id]!, at[pj.id]!) <= CONTACT_METRES + 0.01) : (contactEntre(pnj, cible) ?? false);
      const zoneCible: ZoneCombat = contact ? "engaged" : cible.id === pj.id ? zone : "near";
      const tailleCible = cible.id === pj.id ? await tailleDuPj() : cible.entity_id ? tailleDe(statblocks.get(cible.entity_id)?.size) : null;
      const geste = tactiqueDeLutte({
        but: esprit.but,
        peutEmpoigner: aDesMains(ficheDuPnj.creature_type) && empoignadePossible({ tailleSoi: tailleDe(ficheDuPnj.size) ?? "medium", tailleCible, mainLibre: true, geste: "grapple" }).ok,
        zone: zoneCible,
        cibleEmpoigneeParSoi: prises.some((x) => x.cibleId === cible.id && x.sourceId === pnj.id),
        cibleATerre: clesDEtats(cible).includes("prone"),
      });
      const immobile = interditParEtats(profilPnj, "movement", EMPTY_TURN_BUDGET) !== null;
      let atteint = contact;
      let approche = "";
      if (geste && !contact && !immobile) {
        if (surLePlan && at[cible.id]) {
          const m = allerVers(plan!, at, pnj.id, cible.id, vitesse, undefined, terrain);
          // Un pas qui sort de l'allonge du personnage : le chemin habituel (et son attaque d'opportunité) s'en charge.
          if (m && m.metres > 0 && !quitteLAllongeDuPj(pnj, m.point)) {
            await deplacer(pnj, m.point);
            approche = ` s'approche (${metresFr(m.metres)}) et`;
            atteint = m.contact;
            if (!m.contact) {
              faits.push(dire({ sorte: "approche", acteur: refDeLigne(pnj, pj.entity_id), cible: refDeLigne(cible, pj.entity_id), texte: `${pnj.label} s'approche de ${cible.label} (${metresFr(m.metres)}).` }));
              continue;
            }
          }
        } else if (!surLePlan && cible.id === pj.id && zone === "near") {
          present = present.map((x) => (x.entityId === pnj.entity_id ? { ...x, zone: "engaged" } : x));
          approche = " s'approche et";
          atteint = true;
        }
      }
      if (geste && atteint) {
        const dd = ddDeLaFiche(ficheDuPnj);
        const profilCible = profilDe(cible);
        const issues = issuesAvecEsquive({ str: sauvegardeSelonEtats(profilCible, "str") ?? undefined, dex: sauvegardeSelonEtats(profilCible, "dex") ?? undefined }, etatsActuels(cible));
        const choix = meilleurJet(await Promise.all((["str", "dex"] as const).map(async (a) => ({ cle: a, bonus: await sauvegardeDe(cible, a), issue: issueEnForceAffaiblie(issues[a] ?? null, a, etatsActuels(cible)) }))));
        const jet = resoudreJetPnj(choix.bonus, dd, serverRng, choix.issue);
        const verbe = geste === "grapple" ? "empoigner" : "jeter à terre";
        const tente = `${pnj.label}${approche} tente ${verbe === "empoigner" ? "d'" : "de "}${verbe} ${cible.label} : sauvegarde de ${ABILITY_LABELS[choix.cle]} (${jet.automatique ? "ratée d'office" : `${jet.total} contre DD ${dd}`})`;
        if (jet.reussi) faits.push(`${tente} — réussie.`);
        else if (geste === "grapple") {
          faits.push(`${tente} — ratée : ${cible.label} est empoigné par ${pnj.label}.`);
          await toucher(cible, 0, ["grappled"]);
          prisesPosees.push({ cibleId: cible.id, sourceId: pnj.id });
          prises = [...prises, { cibleId: cible.id, sourceId: pnj.id, effetId: "" }];
        } else {
          faits.push(`${tente} — ratée : ${cible.label} tombe à terre.`);
          await toucher(cible, 0, ["prone"]);
        }
        continue;
      }
    }
    const versQui = action.kind === "attack" ? action.targetId : action.kind === "approach" ? (ennemis.find((e) => e.joueur) ?? ennemis[0])?.id : undefined;
    const ligneVisee = versQui ? lignes.find((p) => p.id === versQui) : undefined;
    const doitApprocher = (action.kind === "attack" && action.approche) || action.kind === "approach";
    if (doitApprocher && ligneVisee) {
      const immobile = interditParEtats(profilPnj, "movement", EMPTY_TURN_BUDGET);
      const effraye = !peutSApprocher(profilPnj, idsDe(ligneVisee));
      if (immobile || effraye) {
        const repli = tactiqueDuPnj({ zone: "far", attaques, ennemis, ...(esprit ? { but: esprit.but } : {}) });
        action = repli.kind === "attack" ? repli : { kind: "dodge" };
        faits.push(
          effraye
            ? `${pnj.label} n'ose pas s'approcher de ${ligneVisee.label}.`
            : `${pnj.label} ne peut pas bouger (${immobile === null || immobile === "effect" ? "un effet" : nomDEtat(immobile, definitions)}).`
        );
      }
    }

    // V4-151 : Mot de pouvoir guérisseur (son action) sur l'allié le plus mal en point, lui compris : tombé à 0 PV
    // (encore au combat), ou à la moitié de ses PV ou moins. Tous ses PV, ses états levés ; À terre, s'il a sa Réaction.
    const incantationSoin = incantationDe(pnj);
    const ficheSoin = statblocks.get(pnj.entity_id);
    if (incantationSoin && ficheSoin && esprit?.but !== "survivre") {
      const utilises = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
      const sortTotal = incantationSoin.sorts.find((x) => {
        const m = mecaniques.get(x.key);
        return !x.cout && m?.genre === "heal" && spellSummary(m.effets).healFull && composantesDuPnj(pnj, m, incantationSoin).ok && (x.usages === null || (utilises[cleDUsage(x)] ?? 0) < x.usages);
      });
      const enPeril = sortTotal
        ? [pnj, ...allies]
            .filter((l) => l.hp_max !== null && etat(l) === "combat" && !etatsDe(l).includes("dead") && !estObjetDeSort(l) && !soinsEmpeches(l) && (pv.get(l.id) ?? 0) * 2 <= l.hp_max)
            .sort((a, b) => (pv.get(a.id) ?? 0) / (a.hp_max ?? 1) - (pv.get(b.id) ?? 0) / (b.hp_max ?? 1))[0]
        : undefined;
      if (sortTotal && enPeril) {
        const m = mecaniques.get(sortTotal.key)!;
        const lance = lancerUnSoinTotal(m, sortTotal.niveauLance ?? m.niveau, { id: `participant:${enPeril.id}`, pv: { current: pv.get(enPeril.id) ?? 0, max: enPeril.hp_max!, temp: enPeril.temp_hp ?? 0 } });
        if (lance) {
          if (sortTotal.usages !== null) usagesApres.set(pnj.id, { ...utilises, [cleDUsage(sortTotal)]: (utilises[cleDUsage(sortTotal)] ?? 0) + 1 });
          pv.set(enPeril.id, enPeril.hp_max!);
          effets.push({ action: "heal", who: `participant:${enPeril.id}`, amount: lance.soin });
          const qui = enPeril.id === pnj.id ? "lui-même" : enPeril.label;
          faits.push(`${pnj.label} prononce ${m.nom} sur ${qui} : tous ses points de vie rendus (${lance.soin}).`);
          const releves = await trancherLesRelevers(supabase, { campaignId: params.campaignId, combat, lignes, effets: lance.leves.filter((e) => etatsActuels(enPeril).includes(e.key)), ligneDe: (who) => lignes.find((l) => `participant:${l.id}` === who), callerIsGm: true });
          effets.push(...releves.effets);
          faits.push(...releves.faits);
          continue;
        }
      }
    }

    // V4-177 : un sort de soin en action (Soins) sur l'allié le plus mal en point, lui compris, tombé à 0 PV compris.
    // V4-177 : d'abord une aptitude de soin de sa fiche (Survivance), qui ne coûte pas d'emplacement.
    if (esprit?.but !== "survivre" && (await soinParAptitude(pnj, allies, "action"))) continue;
    // V4-177 : une aptitude offensive de sa fiche (Renvoi des morts-vivants, Étincelle divine), sur la cible du tour.
    if (
      esprit?.but !== "survivre" &&
      (await aptitudeOffensive(
        pnj,
        ennemis.flatMap((e) => lignes.filter((l) => l.id === e.id)),
        lignes.find((l) => l.id === (action.kind === "attack" ? action.targetId : ennemis[0]?.id)),
      ))
    )
      continue;
    const soinEnAction = esprit?.but !== "survivre" ? soinBonus(pnj, allies, "action") : null;
    if (soinEnAction) {
      const utilisesSoin = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
      if (soinEnAction.sort.usages !== null) usagesApres.set(pnj.id, { ...utilisesSoin, [cleDUsage(soinEnAction.sort)]: (utilisesSoin[cleDUsage(soinEnAction.sort)] ?? 0) + 1 });
      const avant = pv.get(soinEnAction.cible.id) ?? 0;
      pv.set(soinEnAction.cible.id, Math.min(soinEnAction.cible.hp_max ?? avant + soinEnAction.montant, avant + soinEnAction.montant));
      effets.push({ action: "heal", who: `participant:${soinEnAction.cible.id}`, amount: soinEnAction.montant });
      const qui = soinEnAction.cible.id === pnj.id ? "lui-même" : soinEnAction.cible.label;
      faits.push(`${pnj.label} lance ${soinEnAction.nom} sur ${qui} : ${soinEnAction.montant} points de vie rendus.`);
      continue;
    }

    // V3.2-161 : un sort de sa fiche, s'il frappe plus fort que sa meilleure arme à portée (`sortDuTour`).
    // V3.2-162 : un sort de zone touche tous ceux qui s'y trouvent (`areaTargetsInScene`), et vaut ses dégâts fois les ennemis pris.
    /**
     * V4-177 — son sort du tour, en fonction : joué pour son action, puis pour celle que Fougue lui rend. `moyenneArme` : ce que
     * vaut son arme à portée (`null` : aucune) ; `viseeId` : la cible, si ce n'est pas celle de la tactique. Rend `"pause"` quand
     * le tour attend une réaction du personnage, `"joue"` quand le sort est parti, `null` quand aucun ne vaut mieux.
     */
    const sortDeLAction = async (moyenneArme: number | null, viseeId?: string): Promise<"pause" | "joue" | null> => {
      const entityId = pnj.entity_id;
      if (!entityId) return null;
      const incantation = incantationDe(pnj);
      if (incantation && ennemis.length > 0) {
        const utilises = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
        const visee = lignes.find((p) => p.id === (viseeId ?? (action.kind === "attack" ? action.targetId : (ennemis.find((e) => e.joueur) ?? ennemis[0]!).id)))!;
        // Les autres debout, avec leur place sur le plan et leur zone vis-à-vis du personnage.
        const autres = lignes
          .filter((p) => p.id !== pnj.id && (pv.get(p.id) ?? 0) > 0)
          // V4-142 : une créature engloutie est à l'abri total de ce qui vient du dehors.
          .filter((p) => !abriTotalDEngloutissement({ id: pnj.id, conditions: etatsActuels(pnj) }, { id: p.id, conditions: etatsActuels(p) }))
          .map((p) => ({
            id: p.id,
            pos: plan ? (at[p.id] ?? null) : null,
            ennemi: campDe(p) !== campDuPnj,
            zone: p.id === pj.id ? ("engaged" as const) : plan && at[p.id] && at[pj.id] ? zoneFromDistance(distance(at[p.id]!, at[pj.id]!)) : p.entity_id ? (zones.get(p.entity_id) ?? "engaged") : "engaged",
          }));
        // V3.2-164 : ses alliés pris dans la zone comptent contre le sort ; un évocateur (Sculpter les sorts) en épargne 1 + le niveau.
        const sesAllies = new Set(autres.filter((o) => !o.ennemi).map((o) => o.id));
        const sculpte = sculpteLesSorts(statblocks.get(entityId)?.traits);
        const ciblesPour = (m: MecaniqueSort, niveau: number) => {
          const zone = zoneDuSort(m);
          const prises = viseeDAbord(horsDeLEthere(areaTargetsInScene({ zone, lanceur: { id: pnj.id, pos: plan ? (at[pnj.id] ?? null) : null }, cible: { id: visee.id, pos: plan ? (at[visee.id] ?? null) : null }, autres, ...(zone !== m.zone ? { lanceurDedans: true } : {}) })), visee.id);
          const epargnes = epargnerAllies({ cibles: prises, allies: sesAllies, sculpte, ecole: m.ecole ?? null, niveau });
          // V4-195 (Motif hypnotique) : qui ne voit pas le motif (Aveuglé) n'est pas pris dans la zone.
          const horsDuFiltre = (id: string) => {
            const ligne = lignes.find((l) => l.id === id);
            return ligne !== undefined && exclueParSesEtats(m.effets?.targets.filter, etatsActuels(ligne));
          };
          return { cibles: prises.filter((id) => !epargnes.includes(id) && !horsDuFiltre(id)), epargnes };
        };
        // V3.2-222 : bâillonné, les mains prises, ou sans sa composante coûteuse, un sort ne part pas.
        // V4-139 : son action lance les sorts de son incantation ; ceux de ses actions bonus et réactions ont leur propre coût.
        // V4-180 : un sort au filtre de type (Domination de bête) ne vise qu'une cible de type connu qui y entre ; le personnage est humanoïde.
        const blocDeLaVisee = visee.entity_id ? statblocks.get(visee.entity_id) : undefined;
        const typeDeLaVisee = visee.id === pj.id ? "humanoid" : blocDeLaVisee ? typeDeCreatureSrd(blocDeLaVisee.creature_type) : null;
        const permise = {
          ...incantation,
          sorts: incantation.sorts.filter((s) => {
            const m = mecaniques.get(s.key);
            // V4-184 : déjà concentré sur un sort lancé ce tour (Arme spirituelle, Bénédiction), il n'en lance pas un second.
            if (m?.concentration && concentrationsApres.has(pnj.id)) return false;
            return !s.cout && (!m || (composantesDuPnj(pnj, m, incantation).ok && sortPermisSurLaCible(m.effets?.targets.filter, typeDeLaVisee, etatsActuels(visee))));
          }),
        };
        // V4-187 — Bourrasque (`viseeDeBourrasque`) : souffler la flamme nue du personnage, chasser un gaz de l'autre camp
        // qui le couvre, lui ou ses alliés, ou repousser le personnage collé à lui quand il ne frappe pas au corps à corps.
        const bourrasque = incantation.sorts.find((s) => s.key === CLE_BOURRASQUE && !s.cout && (s.usages === null || (utilises[cleDUsage(s)] ?? 0) < s.usages));
        const posPnj = at[pnj.id];
        const posPj = at[pj.id];
        if (bourrasque && plan && posPnj && posPj && !concentrationsApres.has(pnj.id) && !pnj.concentration) {
          if (pj.entity_id && distance(posPnj, posPj) <= PORTEE_DE_BOURRASQUE) ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
          const lesSiens = lignes.filter((l) => (l.id === pnj.id || campDe(l) === campDuPnj) && (pv.get(l.id) ?? 0) > 0 && at[l.id]);
          const ligneDeLaSource = (source: string) => lignes.find((l) => (source.startsWith("participant:") ? l.id === source.slice("participant:".length) : l.entity_id === source));
          const gaz = zonesDuCombat
            .filter((z) => z.zone.scene?.gas)
            .map((z) => {
              const lanceurDuGaz = ligneDeLaSource(z.source);
              return { zone: z, centre: z.centre, couvreLesSiens: lesSiens.some((l) => dansLaZone(z, at[l.id]!)), desSiens: lanceurDuGaz !== undefined && campDe(lanceurDuGaz) === campDuPnj };
            });
          const choix = viseeDeBourrasque({
            lanceur: posPnj,
            pj: posPj,
            flammePj: ficheDuPj ? flammesNuesPortees(ficheDuPj.activeEffects).length > 0 : false,
            armeAuContact: action.kind === "attack" && action.attack.melee,
            gaz,
          });
          const phrases = choix ? await lancerBourrasqueDuPnj(supabase, { campaignId: params.campaignId, combatId: combat.id, callerId: params.callerId, pnj, vers: choix.vers, dd: incantation.dd ?? 13, round: combat.round }) : null;
          if (choix && phrases) {
            if (bourrasque.usages !== null) usagesApres.set(pnj.id, { ...utilises, [cleDUsage(bourrasque)]: (utilises[cleDUsage(bourrasque)] ?? 0) + 1 });
            concentrationsApres.set(pnj.id, { label: "Bourrasque" });
            const nuage = choix.raison === "gaz" ? gaz.find((g) => g.centre === choix.vers)?.zone.label : undefined;
            faits.push(`${pnj.label} lance Bourrasque ${nuage ? `sur ${nuage}` : `vers ${pj.label}`} (action). ${phrases.map((x) => (x.endsWith(".") ? x : `${x}.`)).join(" ")}`);
            // Le vent a pu repousser le personnage, souffler sa torche et chasser un gaz : sa place, sa fiche et les zones se relisent.
            const fraiches = await listCombatParticipants(supabase, combat.id);
            const relu = fraiches.find((l) => l.id === pj.id);
            if (relu && relu.pos_x !== null && relu.pos_y !== null) at[pj.id] = { x: Number(relu.pos_x), y: Number(relu.pos_y) };
            ficheDuPj = undefined;
            if (gaz.length > 0) {
              const zonesApres = await lireLesZones(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes: fraiches, pcEntityIds: new Set([params.pcEntityId]), callerIsGm: true });
              zonesDuCombat.splice(0, zonesDuCombat.length, ...zonesApres.zones);
            }
            return "joue";
          }
        }
        const cle = sortDuTour({
          sorts: sortsJouables(permise, mecaniques, utilises, (m, niveau) => {
            const { cibles } = ciblesPour(m, niveau);
            return { ennemis: cibles.filter((id) => !sesAllies.has(id)).length, allies: cibles.filter((id) => sesAllies.has(id)).length };
          }),
          moyenneArme,
          ...(esprit ? { but: esprit.but } : {}),
          // V4-154 : un sort qui impose un état que sa cible ne porte pas passe d'abord.
          etatsDeLaCible: etatsActuels(visee),
          // V4-114 : un sort de conduite aussi, tant qu'elle ne suit aucun ordre.
          cibleSousConduite: visee.id === pj.id ? pjSousConduite : conduites.has(visee.id),
        });
        const sort = cle ? incantation.sorts.find((x) => x.key === cle) : undefined;
        const mecanique = cle ? mecaniques.get(cle) : undefined;
        if (sort && mecanique) {
          // V3.2-222 : la composante que le sort consume quitte son sac (écrit en fin de tour ; « Annuler ce tour » le rend).
          const controle = composantesDuPnj(pnj, mecanique, incantation);
          const sac = sacs.get(entityId);
          if (controle.ok && controle.consume && sac) {
            const objet = sac.data.items.find((i) => i.id === controle.consume)!;
            const reste = objet.qty - 1;
            sac.data = { ...sac.data, items: reste > 0 ? sac.data.items.map((i) => (i.id === objet.id ? { ...i, qty: reste } : i)) : sac.data.items.filter((i) => i.id !== objet.id) };
          }
          // V4-195 (Lenteur) : un sort à composante somatique peut échouer, ses gestes trop lents ; l'usage part quand même.
          const echec = mecanique.composantes?.includes("S") ? ((await effetsDeLaLigne(pnj))?.echecDesSortsGestuels ?? 0) : 0;
          if (echec > 0 && serverRng.nextInt(100) < echec) {
            const vu = (connuDuPj.get(entityId) ?? new Set<string>()).has(facetteSortReconnu(sort.key)) ? mecanique.nom : "un sort";
            faits.push(`${pnj.label} lance ${vu}, mais ses gestes trop lents le font échouer (${echec} % de chances).`);
            if (sort.usages !== null) usagesApres.set(pnj.id, { ...utilises, [cleDUsage(sort)]: (utilises[cleDUsage(sort)] ?? 0) + 1 });
            return "joue";
          }
          const cibles: CibleDeSort[] = [];
          const prises = ciblesPour(mecanique, sort.niveauLance ?? mecanique.niveau);
          // V4-195 (Toile d'araignée) : un sort de feu qui atteint une toile y met le feu, case par case.
          if (mecanique.typeDegats === "fire" && plan) faits.push(...(await feuDuPnjSurLesToiles(pnj, auFeuSurLePlan(zoneDuSort(mecanique), at[pnj.id] ?? null, at[visee.id] ?? null))));
          // V4-197 (Esquive cavalière) : sa fiche lue avant les compagnons, qui peuvent recevoir l'Esquive de son aura.
          if (prises.cibles.includes(pj.id) && pj.entity_id) ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
          for (const id of prises.cibles) {
            const ligne = lignes.find((p) => p.id === id)!;
            let bonusSauvegarde: BonusDeSauvegarde = () => 0;
            if (ligne.id === pj.id && pj.entity_id) {
              ficheDuPj ??= await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale ?? "fr");
              // V4-169 : ses propres auras (Aura de protection) comptent aussi contre un sort.
              if (ficheDuPj) ficheDesSauvegardes ??= await ficheAvecSesPropresAuras(supabase, { ctx: ficheDuPj, ligne: pj, campaignId: params.campaignId, locale: params.locale ?? "fr", lignes });
              const jets = (ficheDesSauvegardes ?? ficheDuPj)?.sheet.savingThrows;
              bonusSauvegarde = (c) => jets?.[c].mod ?? 0;
            } else if (ligne.entity_id && statblocks.has(ligne.entity_id)) {
              const deLaFiche = bonusDeFicheAllegee(statblocks.get(ligne.entity_id)!);
              const epuise = malusDEpuisement(epuisementDesEtats(etatsActuels(ligne))) + malusDuRetourDe(ligne);
              bonusSauvegarde = (c) => deLaFiche(c) + epuise;
            }
            const profilCibleDuSort = profilDe(ligne);
            // V4-106 (E6) : un sort, et les états qu'il impose (Résistance à la magie, Ascendance féerique contre un charme).
            const sourceDuSort: SourceDeSauvegarde = { sort: true, etats: spellSummary(mecanique.effets).conditions, ...typesDeLaSource(pnj) };
            cibles.push({
              id: ligne.id,
              label: ligne.label,
              ac: ligne.ac,
              bonusSauvegarde,
              // V4-130 : pour le personnage, l'avantage de sa fiche s'y ajoute (Rage en Force, Sens du danger).
              selonEtats: (c) => {
                const enSituationSave = issueAvecSituation(sauvegardeSelonEtats(profilCibleDuSort, c), situationDeSauvegarde(ligne, c, sourceDuSort));
                const fichePj = ligne.id === pj.id ? ficheDuPj?.sheet : undefined;
                return fichePj ? issueAvecLaFiche(enSituationSave, avantageDeSauvegardeDeLaFiche(fichePj, c, etatsActuels(ligne))) : enSituationSave;
              },
              // V4-125 : Esquive totale du personnage ; V4-197 (Esquive cavalière) : un compagnon dans l'aura du personnage.
              // V4-247 (Cercle de pouvoir) : une réussite pour moitié qui n'inflige rien.
              ...(await (async () => {
                const evasion = ligne.id === pj.id ? (ficheDuPj?.sheet.evasionAbilities ?? []) : esquiveDuCompagnon(ligne, prises.cibles);
                const sansDegats = mecanique.sauvegarde?.surReussite === "half" && (await reussiteSansDegatsDe(ligne, sourceDuSort));
                return evasion.length > 0 || sansDegats ? { derobade: { conditions: etatsActuels(ligne), evasion, ...(sansDegats ? { reussiteSansDegats: true } : {}) } } : {};
              })()),
              // V4-151 : ses PV, que lit un mot de pouvoir (le moteur les connaît ; le PNJ, non : il l'a choisi sans eux).
              ...(ligne.hp_max !== null ? { pv: { current: pv.get(ligne.id) ?? ligne.hp_current ?? 0, max: ligne.hp_max, temp: ligne.temp_hp ?? 0 } } : {}),
            });
          }
          const fiche = statblocks.get(entityId)!;
          const connu = connuDuPj.get(entityId) ?? new Set<string>();
          const lance = resoudreSortDePnj({
            lanceur: pnj.label,
            cibles,
            incantation,
            mecanique,
            niveauLance: sort.niveauLance,
            // V3.2-147 : le nom seulement s'il est reconnu ; sinon « un sort ».
            nomVu: connu.has(facetteSortReconnu(sort.key)) ? mecanique.nom : null,
            modIncantation: abilityModifier(fiche.abilities[incantation.caracteristique]),
            // V4-114 (C18) : l'ordre qu'il donne (Injonction, Suggestion), choisi selon son but de combat.
            variante: mecanique.effets ? (ordreDuPnj(esprit?.but, spellSummary(mecanique.effets).orders)?.variant ?? null) : null,
            usages: usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>),
          });
          // V4-118 (H13) : ses tables sans remise gardent leurs tirages sur sa ligne.
          if (lance.tirages) usagesApres.set(pnj.id, { ...(usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>)), ...lance.tirages });
          // V4-109 (esquisse A) : le personnage peut contrer ce sort ; le sort résolu attend sa réponse, sans rien appliquer.
          // V4-197 : une réaction au sort qui le vise (Voleur de sorts) ne s'offre que s'il est parmi les cibles.
          const contre = (pv.get(pj.id) ?? 0) > 0 ? await reactionOfferteAuPj(pnj, "spell_cast", prises.cibles.includes(pj.id)) : null;
          if (contre) {
            const nomVu = connu.has(facetteSortReconnu(sort.key)) ? mecanique.nom : "un sort";
            pause = {
              combatId: combat.id,
              pnjParticipantId: pnj.id,
              ...(avantLePjSeulement ? { avantLePj: true } : {}),
              naturel: 0,
              total: 0,
              degats: 0,
              critique: false,
              ca: 0,
              phrase: "",
              types: "",
              reactionPj: {
                kind: "contresort",
                regle: contre.regle,
                label: contre.label,
                sort: {
                  nom: nomVu,
                  cle: sort.key,
                  degats: Object.fromEntries(lance.degats),
                  faits: lance.faits,
                  usage: sort.usages !== null,
                  ...(mecanique.concentration ? { concentration: mecanique.nom } : {}),
                  // V4-154 : s'il n'est pas contré, l'état qu'il impose à ceux qui ont raté.
                  ...(() => {
                    const r = spellSummary(mecanique.effets);
                    const etats = mecanique.impose ? r.conditions : [];
                    if (etats.length === 0 || lance.ratees.length === 0) return {};
                    const repete = repeteDuMot(lance) ?? (r.repeatSave && mecanique.sauvegarde && incantation.dd !== null ? { ability: mecanique.sauvegarde.caracteristique, dc: incantation.dd } : null);
                    return { etats: { ratees: [...lance.ratees], etats: [...etats], concentration: mecanique.concentration === true, repete } };
                  })(),
                  // V4-114 : la conduite qu'il impose, rangée s'il part.
                  ...(lance.conduites?.length ? { conduites: lance.conduites.map((c) => ({ bearer: c.bearer, ...effectToRow(c, sort.key) })) } : {}),
                  niveau: sort.niveauLance ?? mecanique.niveau,
                  carac: incantation.caracteristique,
                  ...(nomVu !== mecanique.nom ? { nomReel: mecanique.nom } : {}),
                  ...(mecanique.genre === "attack" && lance.ratees.includes(pj.id) ? { attaqueSurLePj: true as const } : {}),
                },
              },
            };
            faits.push(`${pnj.label} commence à lancer ${nomVu}… ${pj.label} peut ${contre.emplacement ? "le contrer" : "réagir"} (${contre.label}${contre.emplacement ? `, emplacement de niveau ${contre.emplacement.level}` : ""}).`);
            return "pause";
          }
          // V3.2-221 — Projectile magique sur le personnage : Bouclier peut le parer (immunité tant qu'il dure).
          const surPj = lance.degats.get(pj.id);
          if (sort.key === PROJECTILE_MAGIQUE && surPj !== undefined && pj.entity_id) {
            if (bonusCaPj > 0) {
              lance.degats.delete(pj.id);
              faits.push(`${pnj.label} lance ${connu.has(facetteSortReconnu(sort.key)) ? mecanique.nom : "un sort"} sur ${pj.label} : Bouclier arrête les projectiles, aucun dégât.`);
            } else {
              const fenetre = await fenetreSurAttaqueDePnj(supabase, {
                campaignId: params.campaignId,
                callerId: params.callerId,
                locale: params.locale ?? "fr",
                pcEntityId: pj.entity_id,
                pnjParticipantId: pnj.id,
                label: `${pnj.label} lance ${mecanique.nom} sur ${pj.label}`,
                // Un sort qui touche d'office : un « jet » à hauteur de la CA, que Bouclier annule (immunité).
                natural: null,
                total: pj.ac ?? 10,
                ac: pj.ac ?? 10,
                critRange: 20,
              });
              if (fenetre.kind === "window") {
                pause = {
                  combatId: combat.id,
                  pnjParticipantId: pnj.id,
                  ...(avantLePjSeulement ? { avantLePj: true } : {}),
                  naturel: 0,
                  total: pj.ac ?? 10,
                  degats: surPj,
                  critique: false,
                  ca: pj.ac ?? 10,
                  phrase: `${pnj.label} lance ${mecanique.nom} sur ${pj.label}`,
                  types: mecanique.typeDegats ? (DAMAGE_TYPE_LABELS_FR[mecanique.typeDegats.toLowerCase()] ?? mecanique.typeDegats) : "",
                  parBouclier: true,
                };
                if (sort.usages !== null) usagesApres.set(pnj.id, { ...utilises, [cleDUsage(sort)]: (utilises[cleDUsage(sort)] ?? 0) + 1 });
                faits.push(`${pnj.label} lance ${mecanique.nom} sur ${pj.label}… ${pj.label} peut réagir.`);
                return "pause";
              }
            }
          }
          if (!(sort.key === PROJECTILE_MAGIQUE && bonusCaPj > 0 && surPj !== undefined)) faits.push(...lance.faits);
          // V4-195 (Image miroir) : un sort d'attaque qui touche le personnage peut frapper une réplique à sa place.
          await detournerSurUnDouble(pnj, mecanique, lance);
          // V4-154 : l'état que le sort impose à ceux qui ont raté (tenu par sa concentration, ou refait à la fin de leurs tours).
          // Le personnage qui a raté peut d'abord réagir à sa sauvegarde (Contre-charme, Indomptable) ; le tour attend.
          const resumeDuSort = spellSummary(mecanique.effets);
          const etatsDuSort = mecanique.impose ? resumeDuSort.conditions : [];
          // V4-151 : la sauvegarde répétée d'un mot de pouvoir (Étourdissant) vient de l'effet qu'il a posé.
          const repete = repeteDuMot(lance) ?? (resumeDuSort.repeatSave && mecanique.sauvegarde && incantation.dd !== null ? { ability: mecanique.sauvegarde.caracteristique, dc: incantation.dd } : null);
          const tenuDuSort = { sortKey: sort.key, nom: mecanique.nom, etats: etatsDuSort, concentration: mecanique.concentration === true, repete, lanceurId: pnj.id };
          let pauseSurLeSort = false;
          for (const id of etatsDuSort.length > 0 ? lance.ratees : []) {
            const ligne = lignes.find((l) => l.id === id);
            if (!ligne || (pv.get(id) ?? 0) <= 0) continue;
            const jetDuPj = id === pj.id && mecanique.sauvegarde && incantation.dd !== null ? lance.jets?.[id] : undefined;
            if (jetDuPj && !jetDuPj.automatic && ficheDuPj) {
              const carac = ABILITY_LABELS[mecanique.sauvegarde!.caracteristique];
              const fenetre = await fenetreSurSauvegardeDuPj(supabase, {
                campaignId: params.campaignId,
                callerId: params.callerId,
                locale: params.locale ?? "fr",
                pc: ficheDuPj,
                pnjParticipantId: pnj.id,
                label: `${connu.has(facetteSortReconnu(sort.key)) ? mecanique.nom : "Un sort"} de ${pnj.label} : sauvegarde de ${carac} de ${pj.label}, ${jetDuPj.total} contre DD ${incantation.dd}`,
                natural: jetDuPj.roll,
                total: jetDuPj.total,
                dc: incantation.dd!,
                conditions: etatsDuSort,
              });
              const degatsSiRate = lance.degats.get(pj.id) ?? 0;
              const derobe = (ficheDuPj.sheet.evasionAbilities ?? []).includes(mecanique.sauvegarde!.caracteristique as Ability);
              const degatsSiReussi = degatsAvecDerobade({ degats: derobe ? degatsSiRate * 2 : degatsSiRate, reussie: true, moitieSurReussite: mecanique.sauvegarde!.surReussite === "half", ability: mecanique.sauvegarde!.caracteristique, evasion: ficheDuPj.sheet.evasionAbilities ?? [], conditions: etatsActuels(pj), ...((await reussiteSansDegatsDe(pj, { sort: true })) ? { reussiteSansDegats: true } : {}) });
              if (fenetre.kind === "window") {
                lance.degats.delete(pj.id);
                pause = {
                  combatId: combat.id,
                  pnjParticipantId: pnj.id,
                  ...(avantLePjSeulement ? { avantLePj: true } : {}),
                  naturel: jetDuPj.roll,
                  total: jetDuPj.total,
                  degats: degatsSiRate,
                  critique: false,
                  ca: 0,
                  phrase: `${pj.label} rate sa sauvegarde de ${carac} (${jetDuPj.total} contre DD ${incantation.dd})`,
                  types: mecanique.typeDegats ? (DAMAGE_TYPE_LABELS_FR[mecanique.typeDegats.toLowerCase()] ?? mecanique.typeDegats) : "",
                  sortDuPnj: {
                    ...tenuDuSort,
                    degatsSiReussi,
                    // V4-114 : la conduite qu'il impose au personnage (Suggestion), rangée s'il rate encore.
                    ...(() => {
                      const c = lance.conduites?.find((x) => x.bearer === pj.id);
                      return c ? { conduite: { bearer: c.bearer, ...effectToRow(c, sort.key) } } : {};
                    })(),
                  },
                };
                faits.push(`${pj.label} peut réagir à sa sauvegarde ratée.`);
                pauseSurLeSort = true;
                continue;
              }
              if (fenetre.names && fenetre.reussi) {
                faits.push(`${pj.label} réussit sa sauvegarde de ${carac} après ${fenetre.names}.`);
                if (degatsSiReussi > 0) lance.degats.set(pj.id, degatsSiReussi);
                else lance.degats.delete(pj.id);
                continue;
              }
            }
            await toucher(ligne, 0, etatsDuSort);
            if (tenuDuSort.concentration || repete) await tenirLEtatDuSort(ligne, tenuDuSort);
          }
          // V4-114 (C18) : l'ordre ou la table de conduite, sur la ligne de qui a raté (sans fenêtre : sa réaction est jouée plus haut).
          // Le personnage qui réagit à sa sauvegarde ratée : la sienne attend sa réponse.
          await poserLesConduites((lance.conduites ?? []).filter((c) => !(pauseSurLeSort && c.bearer === pj.id)), pnj, sort.key, mecanique.nom, connu.has(facetteSortReconnu(sort.key)) ? mecanique.nom : "un sort");
          // V4-151 : Vitesse 0 d'un mot de pouvoir (sans état) jusqu'au début du prochain tour du lanceur, sur la ligne qui le subit.
          for (const a of lance.motDePouvoir?.tenus.filter((t) => t.conditions.length === 0 && t.modifiers.length > 0) ?? []) {
            const ligne = lignes.find((l) => l.id === a.bearer);
            if (!ligne || (pv.get(ligne.id) ?? 0) <= 0) continue;
            const parEntite = ligne.id === pj.id && pj.entity_id !== null;
            const row = effectToRow({ ...a, bearer: parEntite ? pj.entity_id! : `participant:${ligne.id}`, source: `participant:${pnj.id}`, label: mecanique.nom }, sort.key);
            await insertFeatureEffect(supabase, {
              campaignId: params.campaignId,
              bearer: parEntite ? { entityId: pj.entity_id! } : { participantId: ligne.id },
              label: row.label,
              sourceKey: row.source_key,
              modifiers: row.modifiers as unknown as Json,
              duration: row.duration as unknown as Json,
              payload: row.payload as unknown as Json,
            });
          }
          if (prises.epargnes.length > 0) {
            const noms = prises.epargnes.map((id) => lignes.find((p) => p.id === id)!.label);
            faits.push(`${pnj.label} façonne le sort pour épargner ${noms.join(", ")} (Sculpter les sorts).`);
          }
          if (sort.usages !== null) usagesApres.set(pnj.id, { ...utilises, [cleDUsage(sort)]: (utilises[cleDUsage(sort)] ?? 0) + 1 });
          // V4-65 : un sort de concentration la pose sur sa ligne (et remplace la précédente) ; un coup pourra la rompre.
          if (mecanique.concentration) concentrationsApres.set(pnj.id, { label: mecanique.nom });
          // Sous les yeux du personnage, s'il est conscient : il sait désormais que ce PNJ lance des sorts.
          if ((pv.get(pj.id) ?? 0) > 0) sortsVus.set(entityId, new Set([...(sortsVus.get(entityId) ?? []), sort.key]));
          // V4-173 : les dégâts du personnage en dernier, après ceux des autres : une réaction aux dégâts subis peut les changer.
          let degatsDuPj: number | undefined;
          for (const [id, montant] of lance.degats) {
            if (id === pj.id) {
              degatsDuPj = montant;
              continue;
            }
            const coup = await coupPorte(id, montant, mecanique.typeDegats ? [mecanique.typeDegats.toLowerCase()] : []);
            effets.push(coup);
            if (id === pj.id && coup.amount > 0) coupsSurPj.push(coup.amount);
            const touchee = lignes.find((x) => x.id === id);
            if (touchee && montant > 0 && mecanique.typeDegats) marquerSubis(touchee, [mecanique.typeDegats]);
          }
          // V4-195 (Couteau de glace) : l'explosion autour de la cible, de son propre type ; le personnage en dernier.
          for (const [id, montant] of lance.eclats?.degats ?? []) {
            if (id === pj.id) continue;
            const typeEclat = lance.eclats?.type ? [lance.eclats.type.toLowerCase()] : [];
            effets.push(await coupPorte(id, montant, typeEclat));
            const touchee = lignes.find((x) => x.id === id);
            if (touchee && montant > 0 && typeEclat.length > 0) marquerSubis(touchee, typeEclat);
          }
          // V4-147 (brique C11) : le sort repousse ou attire ceux qu'il emporte (Vague tonnante : 3 m sur un échec), encore debout.
          const pousse = spellSummary(mecanique.effets).push;
          if (pousse) {
            for (const id of lance.ratees) {
              const cible = lignes.find((l) => l.id === id);
              if (cible && (pv.get(id) ?? 0) > 0 && !(pauseSurLeSort && id === pj.id)) faits.push(await pousseeDuPnj(pnj, cible, pousse.metres, { quoi: connu.has(facetteSortReconnu(sort.key)) ? mecanique.nom : "Le sort", sens: sensDe(pousse.direction), sansLimiteDeTaille: true }));
            }
          }
          if (pauseSurLeSort) return "pause";
          if (degatsDuPj !== undefined && (await degatsSansAttaqueSurLePj(pnj, degatsDuPj, mecanique.typeDegats ?? null, `${connu.has(facetteSortReconnu(sort.key)) ? mecanique.nom : "Le sort"} de ${pnj.label} atteint ${pj.label}`, mecanique.genre !== "attack"))) return "pause";
          const eclatDuPj = lance.eclats?.degats.get(pj.id) ?? 0;
          if (eclatDuPj > 0 && (await degatsSansAttaqueSurLePj(pnj, eclatDuPj, lance.eclats?.type ?? null, `L'explosion ${connu.has(facetteSortReconnu(sort.key)) ? `de ${mecanique.nom}` : "du sort"} de ${pnj.label} atteint ${pj.label}`))) return "pause";
          // V4-67 : il vient de lancer un sort ; le personnage peut lâcher ce qu'il tenait prêt.
          if (await surveiller("sort", pnj)) return "pause";
          return "joue";
        }
      }
      return null;
    };
    /**
     * V4-177 — Fougue : son action faite (un sort ou ses attaques), il en reprend une. Un sort s'il vaut mieux que son
     * arme (`sortDeLAction`), sinon ses attaques, sur la même cible si elle tient, sinon sur un ennemi à portée.
     * Rend `true` quand le tour attend une réaction du personnage.
     */
    const actionDeFougue = async (cibleDAvant: CombatParticipantRow, abriDAvant: number): Promise<boolean> => {
      const arme = action.kind === "attack" ? action.attack : null;
      const relance = await fougueDe(pnj, cibleDAvant, arme ? arme.melee && !arme.ranged : true);
      if (!relance || !pnj.entity_id) return false;
      const sequence = arme ? sequenceDuTour(pnj, arme, zone) : [];
      const aPortee = relance.aPortee && sequence.length > 0;
      const sortEnPlus = await sortDeLAction(aPortee ? sequence.reduce((t, a) => t + moyenneDegats(a), 0) : null, relance.cible.id);
      if (sortEnPlus === "pause") return true;
      if (sortEnPlus === "joue" || !aPortee) return false;
      return frapper(pnj, relance.cible, sequence, "", relance.cible.id === cibleDAvant.id ? abriDAvant : 0);
    };
    const sortJoue = await sortDeLAction(action.kind === "attack" ? moyenneDegats(action.attack) : null);
    if (sortJoue === "pause") break;
    if (sortJoue === "joue") {
      const visee = lignes.find((l) => l.id === (action.kind === "attack" ? action.targetId : ennemis[0]?.id));
      if (visee && (await actionDeFougue(visee, 0))) break;
      continue;
    }

    // V4-184 : le Chant envoûtant de la harpie, son action, tant qu'elle ne chante pas déjà ; l'Aura de ténèbres
    // de la mante obscure ; les Rugissements du sphinx valeureux.
    if (esprit?.but !== "survivre") {
      // V4-198 : sans coup à porter ce tour, l'illusionniste s'entoure d'une image et s'y cache.
      if (action.kind !== "attack" && (await seCacherDansUneIllusion(pnj))) continue;
      if (await auraDeTenebres(pnj)) continue;
      if (await animerLesArbres(pnj)) continue;
      if (await leverUnSpectre(pnj)) continue;
      if (await lireLeCoeur(pnj)) continue;
      if (await rongerLeMetal(pnj)) continue;
      const rugi = await rugir(pnj);
      if (rugi !== null) {
        if (rugi !== "suite") break;
        continue;
      }
      const chante = await chanter(pnj);
      if (chante !== null) {
        if (chante !== "suite") break;
        continue;
      }
    }
    // V4-104 (A6) : une capacité bornée par ses usages (souffle, toile), quand elle vaut mieux que ses attaques.
    // V4-195 : le Souffle du dragon qu'un sort lui a donné, sans borne d'usages tant que le sort dure.
    const souffle = souffleDuDragonPorte(effetsDesLignes.get(pnj.id) ?? []);
    const sesCapacites = [...(capacites.get(pnj.entity_id) ?? []), ...(souffle ? [souffle] : [])];
    if (sesCapacites.length > 0 && ennemis.length > 0 && esprit?.but !== "survivre") {
      const utilises = usagesApres.get(pnj.id) ?? ((pnj.resources_used ?? {}) as Record<string, number>);
      const visee = lignes.find((p) => p.id === (action.kind === "attack" ? action.targetId : (ennemis.find((e) => e.joueur) ?? ennemis[0]!).id))!;
      const autres = lignes
        .filter((p) => p.id !== pnj.id && (pv.get(p.id) ?? 0) > 0)
        // V4-142 : une créature engloutie est à l'abri total de ce qui vient du dehors.
        .filter((p) => !abriTotalDEngloutissement({ id: pnj.id, conditions: etatsActuels(pnj) }, { id: p.id, conditions: etatsActuels(p) }))
        .map((p) => ({
          id: p.id,
          pos: plan ? (at[p.id] ?? null) : null,
          ennemi: campDe(p) !== campDuPnj,
          zone: p.id === pj.id ? ("engaged" as const) : plan && at[p.id] && at[pj.id] ? zoneFromDistance(distance(at[p.id]!, at[pj.id]!)) : p.entity_id ? (zones.get(p.entity_id) ?? "engaged") : "engaged",
        }));
      const valeurArmes = action.kind === "attack" ? sequenceDuTour(pnj, action.attack, zone).reduce((s, a) => s + moyenneDegats(a), 0) : 0;
      let choix: { cap: NpcSaveAction; cle: string | null; cibles: string[]; valeur: number } | null = null;
      for (const cap of sesCapacites) {
        const res = cap === souffle ? null : ressources.get(pnj.entity_id)?.find((r) => r.key === abilityKey(cap.name));
        if (cap !== souffle && (!res || usagesRestants(utilises, res) <= 0)) continue;
        // Loin, un souffle court ne l'atteint pas.
        if (zone === "far" && cap.zone?.origin === "self" && cap.zone.size < 18) continue;
        const cibles = horsDeLEthere(sansImmunises(cap, pnj, areaTargetsInScene({ zone: cap.zone, lanceur: { id: pnj.id, pos: plan ? (at[pnj.id] ?? null) : null }, cible: { id: visee.id, pos: plan ? (at[visee.id] ?? null) : null }, autres })));
        const prisEnnemis = cibles.filter((id) => autres.some((o) => o.id === id && o.ennemi)).length;
        const prisAllies = cibles.length - prisEnnemis;
        // Un état seul (la Toile) : d'abord, tant que la cible ne le porte pas.
        // V4-184 : ni sur qui porte déjà l'état aggravé (Pétrifié par le Souffle de la gorgone).
        const dejaPris = [cap.failCondition, ...(cap.aggrave?.conditions ?? [])].some((c) => c !== null && etatsDe(visee).includes(c));
        const valeur = cap.failDamage ? moyenneSauvegarde(cap) * (prisEnnemis - prisAllies) : cap.failCondition && !dejaPris ? Number.POSITIVE_INFINITY : 0;
        if (valeur > valeurArmes && (!choix || valeur > choix.valeur)) choix = { cap, cle: res?.key ?? null, cibles, valeur };
      }
      if (choix) {
        const issue = await jouerCapacite(pnj, choix.cap, choix.cibles);
        if (choix.cle) usagesApres.set(pnj.id, depenserUsage(utilises, choix.cle));
        if (issue !== "suite") break;
        continue;
      }
    }

    if (action.kind === "dodge") {
      // V4-66 (CAP §2 ter) : un allié du personnage sans attaque utile l'aide ; sinon il esquive vraiment (la marque, jusqu'à son prochain tour).
      const pjAuContact = lignes.some(
        (e) => campDe(e) !== campDe(pj) && (pv.get(e.id) ?? 0) > 0 && (plan && at[e.id] && at[pj.id] ? distance(at[e.id]!, at[pj.id]!) <= CONTACT_METRES + 0.01 : e.entity_id !== null && zones.get(e.entity_id) === "engaged")
      );
      const aider = aideDuPnjAllie({ action: "dodge", allieDuPj: campDuPnj === campDe(pj), survivre: esprit?.but === "survivre", pjDebout: (pv.get(pj.id) ?? 0) > 0, pjAuContact });
      if (aider && pj.entity_id) {
        faits.push(faitDAide(pnj.label, pj.label));
        if (!aideRecue.includes(pj.entity_id)) {
          aideRecue = [...aideRecue, pj.entity_id];
          aideChangee = true;
        }
        continue;
      }
      faits.push(`${pnj.label} esquive (action Esquiver) : les attaques contre ${pnj.label} ont le désavantage jusqu'à son prochain tour.`);
      esquiver(pnj);
      continue;
    }
    // V4-67 (CAP §2 ter) : le garde qui défend, indemne et loin du contact, ne frappant qu'au corps à corps, tient sa place
    // et se tient prêt à frapper le premier qui vient à lui (le personnage qui avance dans son allonge, `pretsContreLePj`).
    const avancerait = action.kind === "approach" || (action.kind === "attack" && (action.approche || (surLePlan && action.attack.melee && !action.attack.ranged && !auContactDuPjPour(pnj))));
    if (
      avancerait &&
      campDuPnj !== campDe(pj) &&
      pnjSeTientPret({ but: esprit?.but ?? null, pvPleins: (pv.get(pnj.id) ?? 0) >= (pnj.hp_max ?? 0), auContactDUnEnnemi: auContactDuPjPour(pnj), contactSeulement: attaques.length > 0 && attaques.every((a) => a.melee && !a.ranged), peutAgir: true })
    ) {
      preparees = poserPreparation(preparees, { combatId: combat.id, participantId: pnj.id, declencheur: "approche", action: "attaque", round: combat.round });
      prepareesChangees = true;
      faits.push(`${pnj.label} tient sa place, une attaque prête pour le premier qui vient à lui.`);
      continue;
    }
    // V4-139 : sans plan, loin de tout, une action bonus qui le déplace d'au moins sa Vitesse (Ruse, charge, téléport) l'amène au contact : il frappe.
    if (action.kind === "approach" && !surLePlan) {
      const bond = choisirDeplacementBonus(deplacementsBonus(actionsDesFiches.get(pnj.entity_id) ?? [], vitesse, milieuDe(pnj)), vitesse, usageDisponible(pnj));
      const auContact = bond ? tactiqueDuPnj({ zone: "near", attaques, ennemis, ...(esprit ? { but: esprit.but } : {}) }) : null;
      if (bond && auContact?.kind === "attack") {
        depenserActionBonus(pnj, bond.usage);
        faits.push(`${pnj.label} utilise ${phraseDeDeplacement(bond)}.`);
        action = auContact;
      }
    }
    if (action.kind === "approach") {
      const m = surLePlan ? allerVers(plan!, at, pnj.id, pj.id, vitesse) : null;
      if (m) await deplacer(pnj, m.point);
      else present = present.map((p) => (p.entityId === pnj.entity_id ? { ...p, zone: "near" } : p));
      faits.push(dire({ sorte: "approche", acteur: refDeLigne(pnj, pj.entity_id), texte: `${pnj.label} s'approche${m ? ` (${metresFr(m.metres)})` : ""}.` }));
      // V4-67 : il arrive vers le personnage, qui guettait l'approche.
      if (await surveiller("approche", pnj)) break;
      continue;
    }

    const cible = lignes.find((p) => p.id === action.targetId)!;
    let avant = action.approche ? " s'approche et" : "";
    let bonusAbri = 0;
    if (surLePlan && at[cible.id]) {
      avant = "";
      let vers: Point | null = null;
      /** Il se déplace sans pouvoir frapper ce tour : ce que dit le fil. */
      let sansAttaque: string | null = null;
      /** V4-139 : l'action bonus qui l'a mené au contact ; un téléport ne quitte aucune allonge en marchant. */
      let bondPris: DeplacementBonus | null = null;
      if (action.attack.melee && !action.attack.ranged) {
        // Au corps à corps : il faut d'abord le contact.
        let m = allerVers(plan!, at, pnj.id, cible.id, vitesse, undefined, terrain);
        // V4-139 : sa Vitesse ne suffit pas ; une action bonus qui le déplace (Ruse, bond, charge, téléport, Foulée brumeuse) peut l'y mener.
        if (!m?.contact) {
          let bond: DeplacementBonus | null = null;
          for (const o of deplacementsParPreference(deplacementsBonus(actionsDesFiches.get(pnj.entity_id) ?? [], vitesse, milieuDe(pnj)), usageDisponible(pnj))) {
            // V4-184 : un téléport ne suit pas le chemin à pied : il marche sa Vitesse, puis saute en ligne droite (portée
            // du téléport) vers une place libre qu'il voit, au plus près de sa cible (`arriveeDansLaPiece`).
            const plus = o.genre === "teleport" ? sauterVers(m, pnj, cible, o.metres) : allerVers(plan!, at, pnj.id, cible.id, vitesse + o.metres, undefined, terrain);
            if (!plus?.contact) continue;
            // V4-193 (Cercle magique) : se téléporter à travers une barrière par type demande une sauvegarde de Charisme.
            const franchi = o.genre === "teleport" && at[pnj.id] ? await franchirParTeleport(pnj, at[pnj.id]!, plus.point) : null;
            if (franchi && !franchi.reussi) {
              depenserActionBonus(pnj, o.usage);
              faits.push(franchi.phrase);
              break;
            }
            if (franchi) faits.push(franchi.phrase);
            m = plus;
            bond = o;
            break;
          }
          if (bond) {
            depenserActionBonus(pnj, bond.usage);
            faits.push(`${pnj.label} utilise ${phraseDeDeplacement(bond)}.`);
            bondPris = bond;
          }
        }
        if (m && m.metres > 0) {
          vers = m.point;
          avant = ` s'approche (${metresFr(m.metres)}) et`;
        }
        if (!m?.contact) {
          if (!m || m.metres <= 0) {
            faits.push(`${pnj.label} ne trouve pas de chemin jusqu'à ${cible.label}.`);
            continue;
          }
          sansAttaque = `${pnj.label} s'approche de ${cible.label} (${metresFr(m.metres)}).`;
        }
      } else {
        // Un tireur à découvert gagne d'abord un abri.
        const a = seekCover(plan!, at, pnj.id, cible.id, vitesse, terrain);
        // V4-247 (Duel forcé) : en laisse, l'abri trop loin de sa source ne se prend pas.
        if (a && !(at[pnj.id] && bornerLePas(pnj.id, at[pnj.id]!, a.point))) {
          vers = a.point;
          avant = ` se met à l'abri (${COVER_LABEL_FR[a.level]}, ${metresFr(a.metres)}) et`;
        }
      }
      // V4-65 : ce pas le sort de l'allonge du personnage, sans se désengager : le tour attend sa réponse (la carte du fil).
      if (vers && bondPris?.genre !== "teleport" && quitteLAllongeDuPj(pnj, vers)) {
        faits.push(`${pnj.label} quitte l'allonge de ${pj.label} sans se désengager : ${pj.label} peut le frapper au passage.`);
        pause = {
          combatId: combat.id,
          pnjParticipantId: pnj.id,
          ...(avantLePjSeulement ? { avantLePj: true } : {}),
          naturel: 0,
          total: 0,
          degats: 0,
          critique: false,
          ca: 0,
          phrase: sansAttaque ?? avant,
          types: "",
          opportunite: true,
          vers,
          cibleId: cible.id,
          suite: sansAttaque ? [] : sequenceDuTour(pnj, action.attack, zone).map((a) => a.name),
        };
        break;
      }
      if (vers) await deplacer(pnj, vers);
      if (sansAttaque) {
        faits.push(sansAttaque);
        if (await surveiller("approche", pnj)) break;
        continue;
      }
      // V4-67 : son pas l'amène au personnage, qui guettait l'approche : le tour attend sa réponse, avant l'attaque.
      if (vers && prepPj?.declencheur === "approche") {
        faits.push(`${pnj.label}${avant.replace(/ et$/, "")}.`);
        if (await surveiller("approche", pnj, { cibleId: cible.id, suite: sequenceDuTour(pnj, action.attack, zone).map((a) => a.name) })) break;
        faits.pop();
      }
      const bonus = abriContre(pnj, cible);
      if (bonus === null) {
        faits.push(`${pnj.label} n'a aucune ligne d'attaque sur ${cible.label}, entièrement à l'abri.`);
        continue;
      }
      bonusAbri = bonus;
    }

    // V4-67 : sans plan, « s'approche et attaque » : l'approche déclenche ce que le personnage tenait prêt, avant le coup.
    if (!surLePlan && action.approche && prepPj?.declencheur === "approche") {
      faits.push(dire({ sorte: "approche", acteur: refDeLigne(pnj, pj.entity_id), texte: `${pnj.label} s'approche.` }));
      present = present.map((p) => (p.entityId === pnj.entity_id ? { ...p, zone: "engaged" } : p));
      if (await surveiller("approche", pnj, { cibleId: cible.id, suite: sequenceDuTour(pnj, action.attack, zone).map((a) => a.name) })) break;
      faits.pop();
    }
    // V4-176 : seul un coup de ce tour-ci ouvre son Moulinet.
    moulinetsOuverts.delete(pnj.id);
    // V4-184 : la grenouille ou le crapaud géant engloutit, de son action, ce qu'il tient ; ventre plein, il ne mord plus.
    const avale = engloutissements.get(pnj.entity_id)?.parAction;
    if (avale && (await engloutirApres(pnj, "action"))) continue;
    if (avale?.sansAttaque && engloutiesPar(pnj).length > 0) {
      faits.push(`${pnj.label}, qui garde ${engloutiesPar(pnj).map((l) => l.label).join(", ")} englouti, ne peut pas utiliser ${avale.sansAttaque} : il digère.`);
      continue;
    }
    // V4-104 (F2) : sa multiattaque entière, dans le mode de l'attaque choisie par la tactique.
    // V4-184 : Ramener dans sa multiattaque (enlaceur) : ce qu'il empoigne déjà vient à ses crocs avant ses attaques ; sinon après.
    const ramenerParLaMulti = ramenes.get(pnj.entity_id)?.parLaMultiattaque === true;
    const rameneAvant = ramenerParLaMulti && (await ramener(pnj));
    // V4-184 : le Souffle répulsif, quand il prend plus d'ennemis que d'alliés et qu'un ennemi pris est encore debout :
    // à la place de sa dernière attaque (dans sa multiattaque), ou de toute son action s'il en prend au moins deux (dragonnet).
    const repulsif = repulsifs.get(pnj.entity_id);
    // V4-195 (Lenteur) : une seule attaque par action ; sa multiattaque se réduit à son premier coup.
    const sequenceEntiere = sequenceDuTour(pnj, action.attack, zone);
    const ralenti = sequenceEntiere.length > 1 && (await effetsDeLaLigne(pnj))?.uneSeuleAttaque === true;
    if (ralenti) faits.push(`${pnj.label}, ralenti, ne porte qu'une attaque de sa multiattaque.`);
    const sequence = ralenti ? sequenceEntiere.slice(0, 1) : sequenceEntiere;
    const prisParLeSouffle = repulsif ? ciblesDeCapacite(pnj, repulsif.cap, cible) : [];
    const ennemisDuSouffle = prisParLeSouffle.filter((id) => campDe(lignes.find((l) => l.id === id)!) !== campDuPnj).length;
    const souffleAuLieuDeFrapper = repulsif !== undefined && !repulsif.dansLaMultiattaque && ennemisDuSouffle >= 2;
    const souffleDansLaMulti = repulsif !== undefined && repulsif.dansLaMultiattaque && sequence.length > 1 && ennemisDuSouffle >= 1;
    if (souffleAuLieuDeFrapper) {
      if ((await jouerCapacite(pnj, repulsif.cap, prisParLeSouffle)) !== "suite") break;
      continue;
    }
    if (await frapper(pnj, cible, souffleDansLaMulti ? sequence.slice(0, -1) : sequence, avant, bonusAbri)) break;
    if (souffleDansLaMulti && (pv.get(pnj.id) ?? 0) > 0) {
      const encore = ciblesDeCapacite(pnj, repulsif.cap, cible);
      if (encore.length > 0 && (await jouerCapacite(pnj, repulsif.cap, encore)) !== "suite") break;
    }
    // V4-195 (Hâte) : l'action en plus du PNJ hâté, une seule attaque, sur la même cible si elle tient encore.
    if ((pv.get(pnj.id) ?? 0) > 0 && (pv.get(cible.id) ?? 0) > 0 && sequenceEntiere.length > 0 && (await effetsDeLaLigne(pnj))?.actionEnPlusLimitee === true) {
      faits.push(`${pnj.label}, hâté, porte une attaque de plus (l'action en plus de Hâte).`);
      if (await frapper(pnj, cible, sequenceEntiere.slice(0, 1), "", bonusAbri)) break;
    }
    if (ramenerParLaMulti && !rameneAvant) await ramener(pnj);
    // V4-184 : ce que sa multiattaque utilise en plus de ses attaques (Regard effroyable de la momie).
    // V4-184 : ou l'engloutissement du kraken, s'il tient une proie (« uses Fling, Lightning Strike, or Swallow »).
    const avaleParLaMulti = engloutissements.get(pnj.entity_id)?.parLaMultiattaque !== undefined && (await engloutirApres(pnj, "multi"));
    // Sinon, la Projection d'une proie qu'il tient encore (son ventre plein, ou elle seule à sa portée).
    const projete = !avaleParLaMulti && projections.has(pnj.entity_id) && (await projeter(pnj));
    // V4-184 : les Antennes de l'oxydeur, après sa Morsure.
    if (antennes.has(pnj.entity_id)) await antennesDuPnj(pnj, cible);
    if (!avaleParLaMulti && !projete && multiattaques.has(pnj.entity_id) && (await capacitesCiteesApres(pnj, cible))) break;
    // V4-177 : Fougue, une seconde action (un sort ou ses attaques).
    if (await actionDeFougue(cible, bonusAbri)) break;
    // V4-67 : il vient d'attaquer ; le personnage peut lâcher ce qu'il tenait prêt (« s'il attaque »).
    if (await surveiller("attaque", pnj)) break;
    // V4-176 : son coup a blessé une créature déjà En péril : son Moulinet, en action bonus.
    if (await moulinetApres(pnj, cible, vitesse)) break;
    // V4-142 : son attaque faite, il engloutit en action bonus ce qu'il tient (ver pourpre).
    await engloutirApres(pnj);
    // V4-184 : le Piqué du rukh (sa proie lâchée de haut) ; le Saut éthéré de l'araignée de phase, qui repart après ses morsures.
    await piqueApres(pnj);
    // V4-184 : le feu follet consume la vie du personnage tombé à son contact, sinon il disparaît.
    if (!(await consumerLaVie(pnj))) await disparaitre(pnj);
    sauterDansLEther(pnj, "apres", (imposee?.restrictions ?? []).includes("no_bonus_action"));
    // V4-140 : son attaque faite, il se cache en action bonus (Fuite agile, Discrétion de l'ombre), loin du contact.
    await seCacherApres(pnj);
  }
  await jouerLesRipostes();
  await eclatsDesTombes();
  // V4-184 : la fin des tours de la grenouille et du crapaud géants : leurs sucs.
  if (pause === null && !avantLePjSeulement) await sucsEnFinDeTour();
  // V4-115 (F3) : après le tour du dernier, avant celui du personnage.
  if (pause === null && finissant && legendairesDe.size > 0) await actionsLegendairesApres(finissant, null);
  if (pause === null && finissant) compterLesTetes(finissant);
  if (pause === null && finissant && pvDuVentreAuDebut.size > 0) regurgiterApresSonTour(finissant);
  if (pause === null && finissant) eteindreDefensesMulti(finissant);
  ecrireLesTetes();
  if (pause === null && finissant) await danseApres(finissant);
  // V4-184 : juste avant le tour du personnage, le regard qui répond au début de son tour (diable des chaînes).
  if (pause === null && !avantLePjSeulement) await regardsAvantLeTourDuPj();

  // V4-184 : le vampire tombé à 0 PV se fait brume (Fuite brumeuse, sans action) et s'échappe vers son lieu de repos.
  for (const l of lignes) {
    const fuite = l.entity_id ? fuitesBrumeuses.get(l.entity_id) : undefined;
    if (!fuite || (pv.get(l.id) ?? 0) > 0 || formeTenue(etatsActuels(l)) === "mist" || etatsActuels(l).includes("dead")) continue;
    // V4-224 : en plein soleil ou dans l'eau, il ne peut pas se métamorphoser (« If the vampire isn't in sunlight or running
    // water ») : sans Métamorphose, la Fuite brumeuse le laisse détruit. L'eau : un combat sous l'eau, sa marque, ou une
    // case d'eau peinte sous lui (toute eau compte comme courante).
    const obstacles = zObstacles.safeParse(combat.obstacles);
    const dansLEau = Object.keys(scene.sousLEau ?? {}).length > 0 || etatsActuels(l).includes(MARQUE_SOUS_L_EAU) || (obstacles.success && at[l.id] !== undefined && surDeLEau(obstacles.data, at[l.id]!));
    const auSoleil = !dansLEau && ((await enPleinSoleil()) || (await auSoleilDUneZone(l)));
    if (dansLEau || auSoleil) {
      effets.push({ action: "apply_condition", who: `participant:${l.id}`, key: "dead" });
      faits.push(`${l.label} tombe à 0 point de vie ${dansLEau ? "dans l'eau" : "en plein soleil"} : il ne peut pas se dissoudre en brume (${abilityName(fuite.nom)}), et il est détruit.`);
      continue;
    }
    const tailleTenue = etatsActuels(l).find((c) => c.startsWith("taille:"));
    if (tailleTenue) retirerMarque(l, tailleTenue);
    const tenue = formeTenue(etatsActuels(l));
    if (tenue) retirerMarque(l, `${PREFIXE_FORME}${tenue}`);
    for (const key of [`${PREFIXE_FORME}mist`, marqueDeTaille("medium")]) effets.push({ action: "apply_condition", who: `participant:${l.id}`, key });
    faits.push(`${l.label} tombe à 0 point de vie, mais se dissout en brume (${abilityName(fuite.nom)}) et s'échappe vers son lieu de repos : il quitte le combat.`);
    present = present.filter((p) => p.entityId !== l.entity_id);
  }
  // V4-184 (choix de l'auteur, 20 décembre 2026) : le personnage maudit par un lycanthrope qui tombe à 0 PV ne tombe pas :
  // il devient ce lycanthrope, à 10 PV, sous la coupe du MJ. En solo, sa partie s'arrête comme après une mort (trois
  // échecs, ADR 0123), et la relève peut prendre la suite (ADR 0130).
  if (pause === null && pvDuPjAuDebut > 0 && (pv.get(pj.id) ?? 0) <= 0 && pj.entity_id) {
    const deja = effetsDuPj.find((e) => e.bearer === pj.entity_id && e.effectId.startsWith("lycanthropie:"));
    const maudit = [...malediction.values()][0] ?? (deja ? { devient: deja.effectId.slice("lycanthropie:".length), pv: 10, par: /\((.+)\)$/.exec(deja.label)?.[1] ?? deja.label } : null);
    if (maudit) {
      const etat = await getEntityRuntimeState(supabase, pj.entity_id, params.campaignId);
      if (etat && etat.death_saves.fail < 3) {
        const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
        await applyRuntimeStateChange(supabase, { entityId: pj.entity_id, campaignId: params.campaignId, patch: { death_saves: { success: etat.death_saves.success, fail: 3 } }, note: `Devenu lycanthrope (malédiction de ${maudit.par})`, sessionId, actor: "system", actorUserId: null });
      }
      pjMourant = false;
      pjMort = true;
      faits.push(`${pj.label} ne tombe pas : la malédiction de ${maudit.par} l'emporte, et ${pj.label} se relève lycanthrope comme lui, à ${maudit.pv} PV, perdu pour les siens. Sa partie s'arrête là ; la relève peut prendre la suite.`);
    }
  }
  // V4-224 : un compagnon maudit par un lycanthrope (ce passage ou avant) qui tombe à 0 PV
  // se relève lycanthrope, comme à la table : sa ligne reste à 0 PV, stabilisée, hors du plan, et une ligne du lycanthrope
  // du ruleset prend sa place (même initiative, même case), à 10 PV, dans l'autre camp, et joue contre le personnage
  // (créature sans maître, l'ennemi le plus proche quand il tombe). Coût : la fiche lue, une insertion, une écriture.
  const devenusLycanthropes: CombatParticipantRow[] = [];
  if (pause === null) {
    const tombes = lignes.filter((l) => l.id !== pj.id && l.is_ally === pj.is_ally && l.entity_id !== null && (l.hp_current ?? 0) > 0 && (pv.get(l.id) ?? 0) <= 0);
    const anciennes = tombes.length > 0 && tombes.some((l) => !maledictionDesCompagnons.has(l.id)) ? await maledictionsDesCompagnons() : [];
    for (const l of tombes) {
      const ancienne = anciennes.find((e) => e.bearer === l.entity_id);
      const maudit = maledictionDesCompagnons.get(l.id) ?? (ancienne ? { devient: ancienne.effectId.slice("lycanthropie:".length), pv: 10, par: /\((.+)\)$/.exec(ancienne.label)?.[1] ?? ancienne.label } : null);
      if (!maudit) continue;
      const fiche = await ficheDuRuleset(maudit.devient.toLowerCase());
      if (!fiche) {
        console.error(`[V4-224] Compagnon devenu lycanthrope : fiche « ${maudit.devient} » introuvable dans le ruleset`);
        continue;
      }
      devenusLycanthropes.push(l);
      const label = `${l.label} (lycanthrope)`.slice(0, 80);
      const nee = await insertCombatParticipant(supabase, {
        combatId: l.combat_id,
        sourceKind: "statblock",
        entityId: null,
        ruleKey: maudit.devient.toLowerCase(),
        label,
        ac: fiche.stat.armor_class,
        hpMax: fiche.stat.hit_points,
        hpCurrent: maudit.pv,
        isAlly: !l.is_ally,
        displayOrder: Number(l.display_order) + 0.5,
      });
      const place = at[l.id] ?? null;
      const placee = await updateCombatParticipant(supabase, nee.id, { initiative: l.initiative, ...(place ? { position: place } : {}) });
      // Ce qui suit (la fin du combat, le moral) le voit debout, de l'autre camp.
      lignes = [...lignes, placee];
      pv.set(placee.id, maudit.pv);
      if (place) at[placee.id] = place;
      convoques = [...convoques, { combatId: combat.id, participantId: placee.id, maitreId: l.entity_id!, noms: [label], attaques: fiche.attaques, parTour: 1, ordre: { cibleId: pj.id } }];
      faits.push(`${l.label} ne tombe pas : la malédiction de ${maudit.par} l'emporte, et ${l.label} se relève lycanthrope (sa ligne « ${label} »), à ${maudit.pv} PV, et se retourne contre ${pj.label}.`);
    }
  }
  // V3.2-220 : un familier à 0 PV disparaît ; un nouvel Appel de familier le rappellera.
  let familiers = scene.familiers;
  for (const l of lignes) {
    const maitre = l.entity_id ? maitreDuFamilier.get(l.entity_id) : undefined;
    if (maitre === undefined || (pv.get(l.id) ?? 0) > 0 || !familiers?.[maitre]) continue;
    faits.push(`${l.label} tombe à 0 point de vie et disparaît.`);
    present = present.filter((p) => p.entityId !== l.entity_id);
    familiers = { ...familiers, [maitre]: { ...familiers[maitre]!, absent: true } };
  }
  // V4-123 : une créature convoquée à 0 PV disparaît (sa ligne quitte le combat).
  // V4-195 : sauf un mort-vivant animé, qui a sa page : il est détruit, reste à terre, et quitte la suite de son maître.
  const mortsDetruits = new Set<string>();
  // V4-197 (Compagnon primitif) : la bête garde ses PV d'un combat à l'autre ; à 0, elle meurt (sa page reste), et son
  // maître a une heure pour la ramener.
  let betes = scene.compagnons;
  for (const [maitre, c] of Object.entries(scene.compagnons ?? {})) {
    if (c.mortA !== undefined) continue;
    const l = lignes.find((y) => y.entity_id === c.entityId);
    if (!l) continue;
    const reste = Math.max(0, pv.get(l.id) ?? l.hp_current ?? 0);
    if (reste <= 0) {
      faits.push(`${l.label} tombe à 0 point de vie : la bête meurt. ${lignes.find((y) => y.entity_id === maitre)?.label ?? "Son maître"} a une heure pour la ramener (une action Magie et un emplacement de sort).`);
      betes = { ...betes, [maitre]: { ...c, pv: 0, mortA: enMinutesDuMonde(scene.time) } };
      convoques = convoques.filter((y) => y.participantId !== l.id);
      continue;
    }
    const garde = l.hp_max !== null && reste >= l.hp_max ? null : reste;
    if (garde !== c.pv) betes = { ...betes, [maitre]: { ...c, pv: garde } };
  }
  for (const x of [...convoques]) {
    const l = lignes.find((y) => y.id === x.participantId);
    if (!l || (pv.get(l.id) ?? 0) > 0 || x.compagnon) continue;
    if (l.entity_id && (scene.mortsAnimes?.[x.maitreId] ?? []).some((m) => m.entityId === l.entity_id)) {
      faits.push(`${l.label} tombe à 0 point de vie : le mort-vivant est détruit.`);
      mortsDetruits.add(l.entity_id);
      convoques = convoques.filter((y) => y.participantId !== l.id);
      continue;
    }
    faits.push(`${l.label} tombe à 0 point de vie et disparaît.`);
    await deleteCombatParticipant(supabase, l.id);
    convoques = convoques.filter((y) => y.participantId !== l.id);
  }
  // ADR 0122, point 5 : plus aucun ennemi du personnage ne veut ou ne peut se battre.
  // V4-114 : un ennemi dominé par le personnage se bat de son côté.
  const gagne = lignes.some((p) => campDe(p) !== campDe(pj)) && lignes.filter((p) => campDe(p) !== campDe(pj)).every((p) => !auCombat(p));
  // Ou bien le personnage est à terre et personne ne se bat plus de son côté.
  const perdu = !gagne && ((pv.get(pj.id) ?? 0) <= 0 || pjAssomme) && lignes.filter((p) => campDe(p) === campDe(pj) && p.id !== pj.id).every((p) => !auCombat(p));
  const fini = pause === null && (gagne || perdu);
  if (fini && gagne) faits.push(dire({ sorte: "fin_du_combat", texte: "Le combat est terminé." }));
  if (fini && perdu) faits.push(`Le combat est terminé : ${pj.label} est ${pjAssomme ? "sans connaissance" : "à terre"}, et personne ne se bat plus de son côté.`);
  // V4-70 : le tour du personnage commence, ses Sapes posées au round d'avant tombent (« jusqu'au début de votre prochain tour »).
  // V4-66 : son esquive aussi (la marque sur sa ligne, `bearer`).
  // V4-188 : l'esquive d'une monture contrôlée tombe au début du tour de son cavalier (elle agit à son tour).
  const porteur = (l: CombatParticipantRow) => (montureControlee(etatsDe(l)) && lireSelle(etatsDe(l))?.autreId === pj.id ? pj.id : l.id);
  if (pause === null && !fini) for (const l of lignes) for (const key of expiredMasteryMarkers(etatsDe(l), { startingSource: pj.id, endingSource: null, round: combat.round, bearer: porteur(l) })) retirerMarque(l, key);
  // V4-248 : la source tombée, partie ou en fuite ne jouera plus de tour : les soins qu'elle bloquait reprennent.
  if (pause === null) {
    const enJeu = (id: string) => lignes.some((l) => l.id === id && (pv.get(l.id) ?? 0) > 0 && etat(l) === "combat");
    for (const l of lignes) rouvrirLesSoins(l, marquesDeSoinsEteintes(etatsDesSoins(l), { entrant: null, enJeu }));
  }
  // V4-66 : l'aide du personnage à un allié dure jusqu'au début de son prochain tour ; celle qu'il reçoit (du familier) reste pour son tour.
  if (pause === null && aideRecue.some((id) => id !== pj.entity_id)) {
    aideRecue = aideRecue.filter((id) => id === pj.entity_id);
    aideChangee = true;
  }
  // V4-67 : le combat fini, plus rien n'attend ; le tour du personnage commence, ce qu'il tenait prêt et qui n'est pas parti est perdu.
  if (fini && preparees.some((p) => p.combatId === combat.id)) {
    preparees = preparees.filter((p) => p.combatId !== combat.id);
    prepareesChangees = true;
  }
  if (pause === null && prepPj && pj.entity_id) {
    faits.push(await perdrePreparationDuPj(supabase, { entityId: pj.entity_id, campaignId: params.campaignId, callerId: params.callerId, label: pj.label, prep: prepPj }));
    retirerPrep(pj.id);
  }
  // V4-126 : le premier tour du round 1 et ceux d'entre les deux rangs joués, le second tour du Voleur s'ouvre (un tour neuf).
  if (reflexes?.etape === "entre" && pause === null && !fini) {
    const relue = (await listCombatParticipants(supabase, combat.id)).find((l) => l.id === pj.id);
    const stamp = ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, rangPj);
    await updateCombatParticipant(supabase, pj.id, { turnUsage: ouvrirLeSecondTour(turnUsageOf(relue?.turn_usage ?? pj.turn_usage), { stamp, round: combat.round, rang: reflexes.rang }) as unknown as Json });
    faits.push(`${pj.label} joue un second tour (Réflexes de voleur).`);
  }
  if (faits.length === 0 && effets.length === 0 && !prepareesChangees) return [];

  // Les PV : le même cœur que la table, qui écrit la ligne du participant et l'état de jeu du personnage.
  const { changes } = effets.length > 0
    ? await applyResolvedEffects(supabase, {
        campaignId: params.campaignId,
        callerId: params.callerId,
        actor: null,
        scene,
        spend: null,
        effects: effets,
        note: "Tour des PNJ",
        fromEventId: null,
        combatId: combat.id,
      })
    : { changes: [] as string[] };

  // V4-224 : la ligne du compagnon devenu lycanthrope quitte le plan (sa ligne lycanthrope y est) ; sa fiche, s'il en a
  // une, est stabilisée (trois réussites), comme celle d'un personnage à la table.
  for (const l of devenusLycanthropes) {
    await updateCombatParticipant(supabase, l.id, { position: null });
    if (l.entity_id && compagnons.has(l.entity_id)) {
      await applyRuntimeStateChange(supabase, { entityId: l.entity_id, campaignId: params.campaignId, patch: { death_saves: { success: 3, fail: 0 } }, note: "Devenu lycanthrope", sessionId: await getOrOpenSessionForCampaign(supabase, params.campaignId), actor: "system", actorUserId: null });
    }
  }

  // V4-68 : les empoignades posées ce tour gardent leur source ; celles qui ont cessé perdent leur effet.
  for (const x of prisesPosees) {
    const source = lignes.find((l) => l.id === x.sourceId);
    if (source) await poserEtatAvecSource(supabase, { campaignId: params.campaignId, ligneId: x.cibleId, etat: "grappled", source: { id: source.id, label: source.label }, round: combat.round });
  }
  for (const id of prisesFinies) if (id !== "") await deleteFeatureEffect(supabase, id);
  // V4-114 : un ordre d'un seul tour (Injonction) suivi est fini.
  for (const id of conduitesSuivies) await deleteFeatureEffect(supabase, id);

  // V4-132 : sur le plan, les zones posées se jouent au pas de chaque PNJ (`deplacer`) ; ce relevé de fin de tour
  // joue ce qui reste (une zone qui suit une créature, sortir d'une Toile), sans refrapper une zone datée.
  if (bouges.size > 0 && pj.entity_id) faits.push(...(await zonesAuPasDesPnj(supabase, { campaignId: params.campaignId, callerId: params.callerId, combat, pcEntityId: pj.entity_id, bouges: [...bouges].filter((id) => id !== pj.id).map((id) => ({ id, apres: at[id]! })) })));

  // V3.2-97 : touché pendant qu'il se concentre, le personnage fait un jet de Constitution par coup ; à 0 PV, la concentration tombe d'office.
  if (coupsSurPj.length > 0 && pj.entity_id) {
    faits.push(...(await jetsDeConcentration(supabase, { campaignId: params.campaignId, callerId: params.callerId, pjEntityId: pj.entity_id, pjLabel: pj.label, coups: coupsSurPj, aTerre: (pv.get(pj.id) ?? 0) <= 0, locale: params.locale ?? "fr" })));
  }

  // V4-167 (ADR 0164) : touché, le druide sous Forme sauvage la perd s'il tombe à 0 PV ou sous un état qui neutralise.
  if (coupsSurPj.length > 0 && pj.entity_id) {
    faits.push(...(await formesSauvagesInterrompues(supabase, { campaignId: params.campaignId, entityIds: [pj.entity_id], callerId: params.callerId, callerIsGm: true, noms: new Map([[pj.entity_id, pj.label]]) })));
    // V4-171 : de même, son Renvoi des morts-vivants tombe.
    faits.push(...(await renvoisInterrompus(supabase, { campaignId: params.campaignId, lignes: [pj, ...suite], callerId: params.callerId, callerIsGm: true })));
  }

  // V3.2-118 : les fins de tour des PNJ (sauvegardes refaites), puis le début du tour du personnage (la durée de ses sorts).
  // V4-126 : avant le second tour du Voleur, le round 1 n'est pas fini : les durées ne se décomptent qu'une fois par round.
  if (pause === null) faits.push(...(await finDuRoundSolo(supabase, { campaignId: params.campaignId, callerId: params.callerId, combatId: combat.id, pjEntityId: params.pcEntityId, pnjs: suite.filter((p) => (pv.get(p.id) ?? 0) > 0), decompter: reflexes?.etape !== "entre", zones: lignes.some(estObjetDeSort) })));
  // V4-70 : les déclencheurs du début de son tour (Héros du champ d'honneur, Ralliement héroïque de Survivant).
  if (pause === null && !fini) {
    faits.push(...(await debutDuTourDuPersonnage(supabase, { entityId: params.pcEntityId, campaignId: params.campaignId, callerId: params.callerId, combatId: combat.id, locale: params.locale ?? "fr", ...(ficheDuPj ? { ctx: ficheDuPj } : {}) })));
    // V4-94 : il commence son tour près d'un malade de Fièvre rieuse : le jet de la règle.
    faits.push(
      ...(await propagationAuDebutDuTour(supabase, { campaignId: params.campaignId, callerId: params.callerId, combatId: combat.id, entrantId: pj.id, positions: at, moteur: MOTEUR_DES_AFFLICTIONS }).catch((err: unknown) => {
        console.error("Propagation d'une contagion au début du tour impossible", pj.id, err);
        return [] as string[];
      })),
    );
    // V4-114 (esquisse solo A) : sous Confusion, le serveur tire son d10 au début de son tour ; le bandeau le relit.
    // La marque de son prochain tour : le round avance en fin de tour des PNJ (sauf quand ils jouaient avant lui).
    if (pjSousConduite) {
      const stamp = ownTurnStamp({ round: avantLePjSeulement ? combat.round : combat.round + 1, turnIndex: combat.turn_index }, rangPj);
      faits.push(...(await tirerLaConduiteALaBascule(supabase, { campaignId: params.campaignId, stamp, lignes, entrant: pj, isPc: true, callerId: params.callerId, journal: false })));
    }
  }

  const inventairesAvant: { entity_id: string; inventory: unknown }[] = [];
  // V3.2-222 : les sacs des PNJ dont un sort a consumé une composante, une écriture chacun ; le relevé d'avant va au journal.
  for (const [entityId, sac] of sacs) {
    if (sac.data === sac.avant) continue;
    const ecrit = await updateBlockWithVersionCheck(supabase, {
      id: sac.row.id,
      expectedVersion: sac.row.version,
      display: sac.row.display,
      data: sac.data as unknown as Json,
      visibilityLevel: sac.row.visibility_level,
      visibilityScopeId: sac.row.visibility_scope_id,
    });
    if (ecrit) inventairesAvant.push({ entity_id: entityId, inventory: sac.avant });
    else console.error("V3.2-222 : le sac du PNJ a changé entre-temps, sa composante consumée n'est pas retirée", entityId);
  }
  let capture: { gardeEntityId: string; gardeLabel: string; pjEntityId: string; pjLabel: string } | null = null;
  // ADR 0123, après les dégâts (un achevé ne doit pas les annuler) : ce que les vainqueurs font de lui, selon leur but.
  // Un personnage déjà mort n'a plus rien à craindre.
  if (fini && perdu && pj.entity_id && !(etatPj && etatPj.death_saves.fail >= 3)) {
    const vainqueurs = lignes.filter((p) => p.is_ally !== pj.is_ally && auCombat(p) && p.entity_id && esprits.has(p.entity_id));
    const { sort, par } = sortDuVaincu(vainqueurs.map((p) => esprits.get(p.entity_id!)!));
    if (par !== null) {
      const auteur = vainqueurs[par]!;
      const issue = await sortDuPersonnageVaincu(supabase, { campaignId: params.campaignId, callerId: params.callerId, pjEntityId: pj.entity_id, pjLabel: pj.label, vainqueur: auteur.label, vainqueurEntityId: auteur.entity_id, sort });
      faits.push(issue.fait);
      if (issue.inventaireAvant) inventairesAvant.push(issue.inventaireAvant);
      if (sort === "detrousse") present = present.filter((p) => p.entityId !== auteur.entity_id);
      if (sort === "capture" && auteur.entity_id) capture = { gardeEntityId: auteur.entity_id, gardeLabel: auteur.label, pjEntityId: pj.entity_id, pjLabel: pj.label };
    }
  }
  // V3.2-161 : les usages de sorts dépensés, sur la ligne de combat (relevée avant : « Annuler ce tour » les rend).
  // V4-65 : et la concentration posée, dans la même écriture.
  // V4-142 : les PV de chaque créature qui garde le personnage englouti, pour lire à la fin de son tour à lui les dégâts portés de l'intérieur.
  for (const ventre of lignes) {
    if (!ventre.entity_id || !engloutissements.has(ventre.entity_id) || (pv.get(ventre.id) ?? 0) <= 0) continue;
    if (!engloutiesPar(ventre).some((l) => l.id === pj.id)) continue;
    usagesApres.set(ventre.id, { ...(usagesApres.get(ventre.id) ?? ((ventre.resources_used ?? {}) as Record<string, number>)), [MARQUE_PV_ENGLOUTISSEMENT]: pv.get(ventre.id) ?? 0 });
  }
  // V4-177 : les emplacements qu'un compagnon à fiche a dépensés dans ce passage, recopiés dans l'état de jeu de sa fiche.
  for (const l of lignes) {
    const lu = l.entity_id ? compagnons.get(l.entity_id) : undefined;
    const apres = usagesApres.get(l.id);
    if (!lu || !apres || !l.entity_id) continue;
    const avant = (l.resources_used ?? {}) as Record<string, number>;
    const delta = (cle: string) => Math.max(0, (apres[cle] ?? 0) - (avant[cle] ?? 0));
    const slots = Object.fromEntries(
      Object.keys(apres)
        .flatMap((k) => (/^emplacement:\d+$/.test(k) ? [k.slice("emplacement:".length)] : []))
        .map((n) => [n, (lu.usesFiche[n] ?? 0) + delta(cleDEmplacement(Number(n)))] as const)
        .filter(([n, v]) => v !== (lu.usesFiche[n] ?? 0)),
    );
    const pacte = delta(cleDEmplacement("pacte"));
    if (Object.keys(slots).length === 0 && pacte === 0) continue;
    await applyRuntimeStateChange(supabase, {
      entityId: l.entity_id,
      campaignId: params.campaignId,
      patch: { ...(Object.keys(slots).length > 0 ? { spell_slots_used: slots } : {}), ...(pacte > 0 ? { pact_slots_used: lu.pacteFiche + pacte } : {}) },
      note: `Emplacements de sorts dépensés en combat par ${l.label}`,
      actor: "system",
      actorUserId: null,
    });
  }
  for (const participantId of new Set([...usagesApres.keys(), ...concentrationsApres.keys()])) {
    const resourcesUsed = usagesApres.get(participantId);
    const concentration = concentrationsApres.get(participantId);
    await patchCombatParticipant(supabase, {
      participantId,
      patch: { ...(resourcesUsed ? { resourcesUsed } : {}), ...(concentration ? { concentration } : {}) },
      actorUserId: params.callerId,
      note: "Sort lancé par un PNJ",
    });
  }
  // V3.2-127 : les places gagnées sur le plan, une écriture par PNJ qui a bougé.
  for (const id of bouges) await updateCombatParticipant(supabase, id, { position: at[id]! });
  // V4-187 : un PNJ qui entre de lui-même dans la ligne d'un vent (la Bourrasque du personnage) y voit sa flamme nue soufflée.
  // Rien n'est lu si aucun PNJ qui a bougé ne porte de flamme (le cas courant) ; sinon ses lignes et les zones, une fois.
  const flammesEnMarche = [...bouges].filter((id) => id !== pj.id && sansFlammeNue(etatsActuels(lignes.find((l) => l.id === id) ?? pj)) !== null);
  if (flammesEnMarche.length > 0) {
    try {
      const fraiches = await listCombatParticipants(supabase, combat.id);
      const vents = (await lireLesZones(supabase, { campaignId: params.campaignId, combatId: combat.id, lignes: fraiches, pcEntityIds: new Set([params.pcEntityId]), callerIsGm: true })).zones.filter((z) => z.zone.aimed && z.zone.wind);
      for (const vent of vents) {
        const dedans = fraiches.filter((l) => flammesEnMarche.includes(l.id) && vent.bearer !== `participant:${l.id}`);
        faits.push(...(await eteindreLesFlammesPortees(supabase, { campaignId: params.campaignId, lignes: dedans, vent, callerIsGm: true })).map((x) => `${x}.`));
      }
    } catch (e) {
      console.error("V4-187 : flammes des PNJ non soufflées après leurs pas", combat.id, e);
    }
  }
  // V3.2-221 : en pause, le round n'est pas fini ; la reprise le finira.
  // V4-126 : à la fin du premier tour du Voleur, le round 1 continue (son second tour vient).
  if (!avantLePjSeulement && pause === null && reflexes?.etape !== "entre") await updateCombat(supabase, combat.id, { round: combat.round + 1 });
  const pauseChangee = pause !== null || scene.npcEnPause !== undefined;
  const convoquesChanges = JSON.stringify(convoques) !== JSON.stringify(convoquesAvant ?? []) || (fini && convoques.length > 0);
  // V4-180 : combat fini, les PNJ ont repris ce qu'ils avaient lâché (la scène ne le garde que pour le combat).
  const entitesPnj = new Set(lignes.filter((l) => l.id !== pj.id).map((l) => l.entity_id));
  const solApres = fini ? (solDesPnj.auSol ?? []).filter((o) => !entitesPnj.has(o.entityId)) : (solDesPnj.auSol ?? []);
  const solChange = JSON.stringify(solApres) !== JSON.stringify(scene.auSol ?? []);
  // V4-184 : une guenaude nocturne ennemie qui a fui le combat, vivante, hantera le sommeil du personnage (Hantise cauchemardesque).
  const enFuite = lignes.filter(
    (l) => l.id !== pj.id && l.entity_id !== null && hantisesDesFiches.has(l.entity_id) && campDe(l) !== campDe(pj) && (pv.get(l.id) ?? 0) > 0 && scene.present.some((p) => p.entityId === l.entity_id) && !present.some((p) => p.entityId === l.entity_id)
  );
  const dejaHantes = pj.entity_id ? (scene.hantises?.[pj.entity_id] ?? []) : [];
  const nouvellesHantises = enFuite
    .filter((l) => !dejaHantes.some((h) => h.entityId === l.entity_id))
    .map((l) => ({ entityId: l.entity_id!, nom: l.label, dc: hantisesDesFiches.get(l.entity_id!)!.dc }));
  // Tombée dans un combat suivant, elle ne hante plus personne.
  const tombees = new Set(lignes.filter((l) => l.entity_id !== null && dejaHantes.some((h) => h.entityId === l.entity_id) && (pv.get(l.id) ?? 0) <= 0).map((l) => l.entity_id!));
  const hantisesChangent = nouvellesHantises.length > 0 || tombees.size > 0;
  // V4-198 : la concentration de chaque image passée sur une ligne de ce combat, relue ; rompue ou remplacée, l'entrée tombe.
  const suiviDesImages = () => {
    for (const [id, e] of Object.entries(concentrationsPnj)) {
      if (e.combatId !== combat.id) continue;
      const ligne = lignes.find((l) => l.entity_id === id);
      const finale = ligne ? (concentrationsApres.get(ligne.id)?.label ?? concentrationDeLaLigne(ligne)) : null;
      if (finale !== e.sort) {
        delete concentrationsPnj[id];
        concentrationsPnjChange = true;
      }
    }
    return concentrationsPnjChange;
  };
  const imagesChangent = suiviDesImages();
  // V4-198 : ce que ses lignes ont dépensé de ses sorts bornés revient à la scène, jusqu'à son repos long.
  const usagesPnj: Record<string, { retour: number; cles: Record<string, number> }> = { ...(scene.usagesPnj ?? {}) };
  const maintenant = minutesAbsolues(scene.time);
  const usagesNeufs = new Map<string, Record<string, number>>();
  for (const l of lignes) {
    const inc = l.entity_id ? incantationDuJour(l.entity_id) : undefined;
    if (!inc || !l.entity_id) continue;
    const avant = usagesAvantLeRepos(usagesPnj[l.entity_id], maintenant);
    const plusHauts = usagesReportes(inc, (usagesApres.get(l.id) ?? l.resources_used ?? {}) as Record<string, number>, avant);
    if (plusHauts) usagesNeufs.set(l.entity_id, plusHauts);
  }
  // Ses sorts lui reviennent à son repos long, d'après sa routine (une requête, seulement s'il en a dépensé).
  const vies = usagesNeufs.size > 0 ? await vieDesPnj(supabase, scene, params.campaignId, [...usagesNeufs.keys()]) : new Map();
  for (const [id, cles] of usagesNeufs) usagesPnj[id] = { retour: retourDesUsages(maintenant, vies.get(id) ?? null), cles };
  const usagesPnjChangent = usagesNeufs.size > 0;
  if (present !== scene.present || espritsChanges || fini || aideChangee || familiers !== scene.familiers || betes !== scene.compagnons || mortsDetruits.size > 0 || pauseChangee || prepareesChangees || convoquesChanges || solChange || hantisesChangent || illusionsDesPnj.length > 0 || imagesChangent || usagesPnjChangent) {
    // Combat fini : l'aide n'a plus d'objet.
    const apres = await getSceneState(supabase, params.campaignId);
    if (apres) {
      // V4-123 : le combat fini, les créatures convoquées n'ont plus de ligne : la scène les oublie.
      const state = {
        ...apres,
        present,
        familiers,
        ...(betes ? { compagnons: betes } : {}),
        aideRecue: aideRecue.length > 0 && !fini ? aideRecue : undefined,
        npcEnPause: pause ?? undefined,
        actionsPreparees: preparees.length > 0 ? preparees : undefined,
        convoques: convoques.length > 0 && !fini ? convoques : undefined,
        ...(mortsDetruits.size > 0 && apres.mortsAnimes
          ? { mortsAnimes: Object.fromEntries(Object.entries(apres.mortsAnimes).map(([maitre, liste]) => [maitre, liste.filter((m) => !mortsDetruits.has(m.entityId))])) }
          : {}),
        // Seules les entrées des PNJ changent ici ; celles du personnage, relues, restent.
        auSol: (() => {
          const garde = [...(apres.auSol ?? []).filter((o) => !entitesPnj.has(o.entityId)), ...solApres.filter((o) => entitesPnj.has(o.entityId))];
          return garde.length > 0 ? garde : undefined;
        })(),
      };
      if (pj.entity_id && hantisesChangent) {
        const gardees = [...(apres.hantises?.[pj.entity_id] ?? []).filter((h) => !tombees.has(h.entityId)), ...nouvellesHantises];
        const autres = { ...(apres.hantises ?? {}) };
        delete autres[pj.entity_id];
        state.hantises = gardees.length > 0 ? { ...autres, [pj.entity_id]: gardees } : Object.keys(autres).length > 0 ? autres : undefined;
      }
      if (usagesPnjChangent) state.usagesPnj = usagesPnj;
      if (concentrationsPnjChange) state.concentrationsPnj = Object.keys(concentrationsPnj).length > 0 ? concentrationsPnj : undefined;
      if (illusionsDesPnj.length > 0) state.illusions = illusionsDesPnj.reduce<Illusion[]>((toutes, i) => poserIllusion(toutes, i), apres.illusions ?? []);
      if (!fini && minds) state.combatMinds = { ...minds, esprits: Object.fromEntries(esprits) };
      else delete state.combatMinds;
      // V4-189 : le combat fini, un PNJ assommé reste sans connaissance une heure de jeu, là où il est tombé.
      const assommes = fini ? lignes.filter((l) => l.id !== pj.id && l.entity_id !== null && (pv.get(l.id) ?? 0) > 0 && etatsActuels(l).includes(MARQUE_ASSOMME)).map((l) => l.entity_id!) : [];
      await putSceneState(supabase, { campaignId: params.campaignId, state: laisserLesAssommes(state, assommes), updatedBy: params.callerId });
    }
  }
  // Après l'écriture de la scène : `endCombat` la relit pour avancer l'heure et oublier le combat.
  if (fini) await endCombat(supabase, { combatId: combat.id, actorUserId: params.callerId });
  // V4-240 : les créatures d'une menace tuées, elle recule ; à sa source, elle est détruite.
  if (fini && scene.menace) {
    try {
      const morts = new Set(lignes.filter((l) => l.entity_id !== null && (pv.get(l.id) ?? 0) <= 0).map((l) => l.entity_id!));
      faits.push(...(await apresLeCombatDeLaMenace(supabase, { campaignId: params.campaignId, callerId: params.callerId, scene, gagne, morts })));
    } catch (e) {
      // Le combat est déjà clos : la menace garde son étape.
      console.error("Combat contre une menace sans suite", e);
    }
  }
  // V5-45 : une créature unique tuée ne revient pas.
  if (fini && scene.uniques) {
    try {
      const morts = new Set(lignes.filter((l) => l.entity_id !== null && (pv.get(l.id) ?? 0) <= 0).map((l) => l.entity_id!));
      faits.push(...(await apresLeCombatDeLUnique(supabase, { campaignId: params.campaignId, callerId: params.callerId, scene, morts })));
    } catch (e) {
      // Le combat est déjà clos : on pourrait la recroiser.
      console.error("Mort d'une créature unique non retenue", e);
    }
  }
  // V4-359 : dans un niveau de donjon, ce qui est mort n'y vit plus, et ce qui a fui s'en souvient.
  if (fini && scene.niveau) {
    try {
      const entites = lignes.filter((l) => l.entity_id !== null);
      faits.push(...(await apresLeCombatDuDonjon(supabase, { campaignId: params.campaignId, callerId: params.callerId, gagne, presents: new Set(entites.map((l) => l.entity_id!)), morts: new Set(entites.filter((l) => (pv.get(l.id) ?? 0) <= 0).map((l) => l.entity_id!)) })));
    } catch (e) {
      // Le combat est déjà clos : au retour, le niveau n'en saura rien.
      console.error("Combat dans un donjon sans suite", e);
    }
  }
  // V4-216 : ce que le combat a coûté à la bande de cette route.
  if (fini && scene.bandeCroisee) {
    try {
      const morts = new Set(lignes.filter((l) => l.entity_id !== null && (pv.get(l.id) ?? 0) <= 0).map((l) => l.entity_id!));
      faits.push(...(await apresLeCombatDeLaBande(supabase, { campaignId: params.campaignId, callerId: params.callerId, scene, gagne, morts })));
    } catch (e) {
      // Le combat est déjà clos : la bande n'en saura rien.
      console.error("Combat contre une bande sans suite", e);
    }
  }
  // V4-78 : les bêtes tuées pèsent sur la réserve de la contrée et laissent une carcasse à dépecer.
  if (fini && scene.betes) {
    try {
      const morts = new Set(lignes.filter((l) => l.entity_id !== null && (pv.get(l.id) ?? 0) <= 0).map((l) => l.entity_id!));
      faits.push(...(await apresLeCombatDesBetes(supabase, { campaignId: params.campaignId, callerId: params.callerId, gagne, morts })));
    } catch (e) {
      // Le combat est déjà clos : la réserve et la carcasse sont perdues, le tour continue.
      console.error("Bêtes tuées non comptées", e);
    }
  }
  // V4-390 : les corps et les blessures graves, pour les décrire quand on les revoit. Une bête chassée laisse une carcasse,
  // une créature convoquée ou un familier disparaît.
  if (fini) {
    try {
      const sauf = new Set([...(scene.betes?.creatures ?? []).map((b) => b.entityId), ...maitreDuFamilier.keys(), ...(convoquesAvant ?? []).flatMap((c) => [c.participantId, ...lignes.flatMap((l) => (l.id === c.participantId && l.entity_id ? [l.entity_id] : []))])]);
      const fatals = await laisserLesCorps(supabase, { campaignId: params.campaignId, callerId: params.callerId, pcEntityId: pj.entity_id, lignes, pv, faits: [...(params.aRaconter ?? []), ...faitsRecueillis()], sauf, mortDit: (l) => etatsActuels(l).includes("dead") });
      // V4-410 : l'arme qui abat une créature nommée s'en souvient, et ce que cette créature portait lui survit.
      if (pj.entity_id) {
        const morts = new Set(lignes.filter((l) => (pv.get(l.id) ?? 0) <= 0).map((l) => l.id));
        const exploits = await hautsFaitsDuCombat(supabase, { campaignId: params.campaignId, userId: params.callerId, entityId: pj.entity_id, lignes, morts, fatals, chefId: scene.bandeCroisee?.chefId });
        faits.push(...exploits.faits);
        inventairesAvant.push(...exploits.avant);
      }
    } catch (e) {
      // Le combat est déjà clos : la scène ne gardera pas ses corps, le tour continue.
      console.error("Corps du combat non retenus", combat.id, e);
    }
  }
  // V4-93 : le combat fini, la moitié des munitions tirées revient au sac (une minute à les ramasser).
  if (fini) faits.push(...(await rendreLesMunitionsTirees(supabase, { campaignId: params.campaignId, callerId: params.callerId })));
  // ADR 0123 : le capturé est emmené une fois le combat clos (la scène ne bouge pas pendant un combat).
  if (fini && capture) faits.push(await emmenerEnCaptivite(supabase, { campaignId: params.campaignId, callerId: params.callerId, ...capture }));

  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
  const types = rangerLesFaits(surLesLignes(faitsRecueillis(), lignes, pj.entity_id), [...faits, ...changes]);
  const evenement = await insertSessionEvent(supabase, {
    sessionId,
    seq: await nextEventSeq(supabase, sessionId),
    kind: "rule_application",
    actor: "system",
    actorUserId: null,
    payload: {
      __v: 1,
      source: "npc_turns",
      // V3.2-67 : le combat que ce tour joue, et s'il le clôt — ce qui découpe le déroulé en rounds (`derouleDuCombat`).
      combat_id: combat.id,
      ...(fini ? { combat_fini: true } : {}),
      // V3.2-68 : ceux qui jouent avant le personnage au premier round : ce tour ne ferme pas de round.
      ...(avantLePjSeulement ? { avant_le_pj: true } : {}),
      // V4-126 : ceux d'entre les deux tours du Voleur : ce tour ne ferme pas le round 1 non plus.
      ...(reflexes?.etape === "entre" && !fini ? { second_tour: true } : {}),
      // V4-65 : l'attaque d'opportunité offerte au personnage (la carte du fil), puis la réponse qu'il y a faite.
      ...(pause?.reactionPj
        ? {
            reaction_pj: {
              pnj_participant_id: pause.pnjParticipantId,
              pnj_label: lignes.find((l) => l.id === pause!.pnjParticipantId)?.label ?? "",
              kind: pause.reactionPj.kind,
              label: pause.reactionPj.label,
              sort: pause.reactionPj.sort?.nom ?? null,
              // V4-197 (Revitalisation) : le compagnon tombé, nommé sur la carte.
              ...(pause.reactionPj.kind === "rattrapage" ? { cible: lignes.find((l) => l.id === pause!.cibleId)?.label ?? "" } : {}),
            },
          }
        : {}),
      ...(enAttente?.reactionPj ? { reprise_reaction: { pnj_participant_id: enAttente.pnjParticipantId, reagi: params.reprise?.reaction?.reagi === true } } : {}),
      ...(reactionOubliee ? { reprise_reaction: { pnj_participant_id: reactionOubliee.pnjParticipantId, reagi: false } } : {}),
      ...(pause?.opportunite ? { opportunite: { pnj_participant_id: pause.pnjParticipantId, pnj_label: lignes.find((l) => l.id === pause!.pnjParticipantId)?.label ?? "" } } : {}),
      ...(reponseOpportunite && enAttente ? { reprise_opportunite: { pnj_participant_id: enAttente.pnjParticipantId, frappe: reponseOpportunite.frappe } } : {}),
      ...(oubliee && scene.npcEnPause?.opportunite ? { reprise_opportunite: { pnj_participant_id: oubliee.id, frappe: coupDejaJoue !== null } } : {}),
      // V4-67 (esquisse B) : l'action prête offerte (la carte du fil et ses cibles), puis la réponse.
      ...(pause?.pret
        ? {
            pret: {
              pnj_participant_id: pause.pnjParticipantId,
              pnj_label: lignes.find((l) => l.id === pause!.pnjParticipantId)?.label ?? "",
              action: prepPj?.action ?? "attaque",
              ...(prepPj?.sortLabel ? { sort: prepPj.sortLabel } : {}),
              cibles: pause.pret.cibles.map((id) => ({ id, label: lignes.find((l) => l.id === id)?.label ?? "" })),
            },
          }
        : {}),
      ...(enAttente?.pret ? { reprise_pret: { pnj_participant_id: enAttente.pnjParticipantId, cible_label: enAttente.pret.cibles.includes(params.reprise?.pret?.cibleId ?? "") ? (lignes.find((l) => l.id === params.reprise?.pret?.cibleId)?.label ?? null) : null, recul: enAttente.pret.cibles.length === 0 && (params.reprise?.pret?.cibleId ?? null) !== null } } : {}),
      ...(pretOublie ? { reprise_pret: { pnj_participant_id: pretOublie, cible_label: null } } : {}),
      changes_text: [...faits, ...changes],
      ...(types ? { types } : {}),
      hints_text: [],
      ignored_text: [],
      // Les sacs d'autres fiches que le tour a remplis (un voleur), pour « Annuler ce tour ».
      ...(inventairesAvant.length > 0 ? { others_inventory_before: inventairesAvant } : {}),
    } as unknown as Json,
  });
  // V3.2-147 : les sorts vus, liés à ce tour : « sait lancer des sorts », et de quoi fixer le DD d'un jet d'Arcanes.
  for (const [npcId, vus] of sortsVus) {
    await revealFacets(supabase, { campaignId: params.campaignId, entityId: npcId, facets: [FACETTE_MAGIE, ...[...vus].map(facetteSortVu)], userId: params.callerId, sourceEventId: evenement.id });
  }
  return [...faits, ...changes];
}

/**
 * V3.2-118 — ce que la bascule de tour de la table fait (`combats.ts`), pour
 * le round solo, que personne ne bascule à la main : à la fin du tour de
 * chaque PNJ, ses sauvegardes refaites (Immobilisation de personne,
 * `rollRepeatSavesAtTurnEnd`) ; puis, le tour du personnage commençant, la
 * durée des effets qu'il a posés se décompte (`turn_start`). Les PNJ jouant
 * à la suite sans que le personnage agisse entre eux, faire leurs fins de
 * tour au bout du round revient au même.
 *
 * ADR 0118 §5 : seulement l'issue, jamais le dé ni le total d'un PNJ (le
 * journal du MJ les garde). Coût (docs/QUOTAS.md) : à chaque round de combat,
 * une lecture des effets du combat ; le reste seulement s'il y a un effet à
 * refaire ou à décompter.
 */
export async function finDuRoundSolo(
  supabase: TypedClient,
  params: {
    campaignId: string;
    callerId: string;
    combatId: string;
    pjEntityId: string;
    pnjs: readonly CombatParticipantRow[];
    /** V4-126 : `false` entre les deux tours du Voleur au round 1 — les sauvegardes des PNJ, pas le décompte des durées. */
    decompter?: boolean;
    /** V4-179 : un objet de sort est posé (un mur, un Silence) : les zones où chaque PNJ finit son tour le frappent. */
    zones?: boolean;
  }
): Promise<string[]> {
  const deZones = params.zones ? await zonesDeFinDeTourSolo(supabase, { campaignId: params.campaignId, callerId: params.callerId, combatId: params.combatId, pjEntityId: params.pjEntityId, ids: params.pnjs.map((p) => p.id) }) : [];
  // V4-130 : les effets que le personnage porte lui-même (Rage, Témérité) comptent aussi leurs rounds.
  const lignes = await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: [params.pjEntityId], participantIds: params.pnjs.map((p) => p.id) });
  const payload = (r: (typeof lignes)[number]) => (r.payload ?? {}) as { repeatSave?: unknown; source?: unknown };
  const faits: string[] = deZones.map((f) => `${f}.`);
  // V4-181 : le tour du personnage commence : ses zones qui dérivent (Brume mortelle) s'éloignent de lui.
  if (params.zones) faits.push(...(await deriveEnSolo(supabase, params)).map((f) => `${f}.`));
  // V4-195 (Toile d'araignée) : le tour du personnage commence : le feu qu'il a mis à une toile s'éteint (un round a
  // passé), puis une case qui brûle encore le frappe s'il s'y tient.
  if (params.zones) faits.push(...(await feuxAuDebutDuTourDuPj(supabase, params)).map((f) => `${f}.`));
  // V4-195 (Force fantasmagorique) : la fin du tour de chaque PNJ, ce que ses effets lui font alors (avant ses sauvegardes).
  const finitSonTour = (r: (typeof lignes)[number]) => (effectFromRow(r, params.pjEntityId)?.periodic ?? []).some((x) => x.when === "turn_end");
  if (lignes.some((r) => r.combat_participant_id !== null && params.pnjs.some((p) => p.id === r.combat_participant_id) && finitSonTour(r))) {
    const lignesDuCombat = await listCombatParticipants(supabase, params.combatId);
    for (const pnj of params.pnjs) {
      const ligne = lignesDuCombat.find((l) => l.id === pnj.id);
      if (ligne) faits.push(...(await periodiquesDeFinDeTourSolo(supabase, { ...params, ligne, lignesDuCombat, rows: lignes.filter((r) => r.combat_participant_id === pnj.id) })));
    }
  }
  for (const pnj of params.pnjs) {
    if (!lignes.some((r) => r.combat_participant_id === pnj.id && payload(r).repeatSave)) continue;
    const jets = await rollRepeatSavesAtTurnEnd(supabase, { campaignId: params.campaignId, combatId: params.combatId, ending: pnj, actorUserId: params.callerId });
    for (const j of jets) faits.push(j.suite ? `${pnj.label} (${j.label}) : sauvegarde ${j.suite}.` : j.passed ? `${pnj.label} se libère de ${j.label} (sauvegarde réussie).` : `${pnj.label} reste sous l'effet de ${j.label} (sauvegarde ratée).`);
  }
  // V4-181 : le tour du personnage commence : les JS des effets qu'il a posés et qui se refont alors (couche violette du Mur prismatique).
  for (const pnj of params.pnjs) {
    const dus = lignes.some((r) => {
      const rs = payload(r).repeatSave as { on?: unknown } | undefined;
      return r.combat_participant_id === pnj.id && payload(r).source === params.pjEntityId && rs?.on === "source_turn_start";
    });
    if (!dus) continue;
    const jets = await rollRepeatSavesAtTurnEnd(supabase, { campaignId: params.campaignId, combatId: params.combatId, ending: pnj, actorUserId: params.callerId, quand: "source_turn_start", source: params.pjEntityId });
    for (const j of jets) faits.push(`${pnj.label} (${j.label}) : sauvegarde ${j.suite ?? (j.passed ? "réussie, l'effet prend fin" : "ratée")}.`);
  }
  // V4-192 (D11) : le tour du personnage commence : ce que ses effets lui font à chaque tour (Héroïsme : des PV
  // temporaires), puis ses sauvegardes refaites à ce moment. Rien n'est lu s'il ne porte aucun de ces effets.
  if (params.decompter !== false) faits.push(...(await periodiquesDuPjEnSolo(supabase, { ...params, rows: lignes.filter((r) => r.entity_id === params.pjEntityId) })));
  const duree = (r: (typeof lignes)[number]) => (r.duration ?? {}) as { remainingRounds?: unknown; untilTurnEnd?: { actor?: unknown } | null };
  // V4-184 : la fin du tour de chaque PNJ pour ses états « jusqu'à la fin de son prochain tour » (Regard effroyable), et le
  // décompte des rounds de ce qu'il a posé (Nuage d'encre), comme celui du personnage.
  const evenements: ExpiryEvent[] = [];
  if (lignes.some((r) => payload(r).source === params.pjEntityId && typeof duree(r).remainingRounds === "number")) evenements.push({ kind: "turn_start", actor: params.pjEntityId });
  // V4-184 : ce que le personnage porte « jusqu'à la fin de son prochain tour » (Souffle de lenteur), compté en fin de round.
  if (lignes.some((r) => duree(r).untilTurnEnd?.actor === params.pjEntityId)) evenements.push({ kind: "turn_end", actor: params.pjEntityId });
  for (const pnj of params.pnjs) {
    const cle = `participant:${pnj.id}`;
    if (lignes.some((r) => duree(r).untilTurnEnd?.actor === cle)) evenements.push({ kind: "turn_end", actor: cle });
    if (lignes.some((r) => payload(r).source === cle && typeof duree(r).remainingRounds === "number")) evenements.push({ kind: "turn_start", actor: cle });
  }
  if (params.decompter !== false && evenements.length > 0) {
    const partis = await expireFeatureEffects(supabase, {
      campaignId: params.campaignId,
      events: evenements,
      callerId: params.callerId,
      callerIsGm: true,
      combatId: params.combatId,
      // V4-258 : ce qu'une aura fait « jusqu'au début de son prochain tour » finit au tour du PNJ, pas à la fin du round.
      epargner: lignes.flatMap((r) => (r.combat_participant_id !== null && payload(r).source === `participant:${r.combat_participant_id}` && r.source_key?.startsWith(PREFIXE_DE_TENUE) ? [r.source_key] : [])),
    });
    for (const e of partis) faits.push(`${e.label} prend fin : sa durée est écoulée.`);
  }
  return faits;
}


/**
 * V4-192 (D11) — au début du tour du personnage en solo, l'effet de chaque tour qu'il porte (Héroïsme : des PV
 * temporaires ; un Châtiment de fournaise d'un PNJ : du feu), dés du serveur, puis ses sauvegardes refaites au
 * début du tour. Coût (QUOTAS) : rien sans effet de chaque tour ni sauvegarde de début de tour ; sinon les lignes
 * du combat, une écriture des effets résolus, et la sauvegarde.
 */
async function periodiquesDuPjEnSolo(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; combatId: string; pjEntityId: string; rows: Awaited<ReturnType<typeof listFeatureEffectsForBearers>> },
): Promise<string[]> {
  const effets = p.rows.flatMap((r) => {
    const e = effectFromRow(r, p.pjEntityId);
    return e ? [e] : [];
  });
  const dus = periodiquesDuMoment(effets, p.pjEntityId, "turn_start");
  const aRefaire = effets.some((e) => e.repeatSave?.on === "turn_start");
  if (dus.length === 0 && !aRefaire) return [];
  const lignesDuCombat = await listCombatParticipants(supabase, p.combatId);
  const pj = lignesDuCombat.find((l) => l.entity_id === p.pjEntityId);
  if (!pj || (pj.hp_current ?? 1) <= 0) return [];
  const faits: string[] = [];
  // V4-195 (Tempête de neige) : sur le plan, dans une zone qui éteint les flammes, son effet En feu tombe avant de
  // brûler. Coût (QUOTAS) : les zones du combat, lues seulement quand le personnage est en feu et posé.
  let aLancer = dus;
  if (effets.some((e) => (estFeuGregeois(e.ruleKey) && e.effectId === EN_FEU) || e.tags?.includes("open_flame")) && posOf(pj)) {
    const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.combatId, lignes: lignesDuCombat, pcEntityIds: new Set([p.pjEntityId]), callerIsGm: true });
    const eteints = feuxEteintsParLesZones(effets, p.pjEntityId, scene.zones, posOf(pj));
    if (eteints) {
      for (const id of eteints.instanceIds) await deleteFeatureEffect(supabase, id);
      aLancer = dus.filter((du) => !eteints.instanceIds.includes(du.instanceId));
      faits.push(`${eteints.zone} éteint les flammes de ${pj.label}.`);
    }
  }
  if (aLancer.length > 0) {
    const resolus = aLancer.map((du) => ({ du, lu: effetDuPeriodique(du, `participant:${pj.id}`, serverRng) }));
    const dites = resolus.map(({ du, lu }) => `${pj.label} (${du.label}) : ${lu.phrase}`);
    await applyResolvedEffects(supabase, { campaignId: p.campaignId, callerId: p.callerId, actor: null, scene: null, spend: null, effects: resolus.map((r) => r.lu.effet), note: dites.join(" ; "), fromEventId: null, combatId: p.combatId, participants: lignesDuCombat });
    faits.push(...dites.map((d) => `${d}.`));
  }
  if (aRefaire) {
    const apres = (await listCombatParticipants(supabase, p.combatId)).find((l) => l.id === pj.id) ?? pj;
    if ((apres.hp_current ?? 1) > 0) {
      const jets = await rollRepeatSavesAtTurnEnd(supabase, { campaignId: p.campaignId, combatId: p.combatId, ending: apres, actorUserId: p.callerId, quand: "turn_start" });
      for (const j of jets) faits.push(j.suite && !j.suite.includes("l'effet prend fin") ? `${pj.label} (${j.label}) : sauvegarde ${j.suite}.` : j.passed ? `${pj.label} se libère de ${j.label} (sauvegarde réussie).` : `${pj.label} reste sous l'effet de ${j.label} (sauvegarde ratée).`);
    }
  }
  return faits;
}

/**
 * V4-195 (Force fantasmagorique) — à la fin du tour d'une créature en solo, ce que ses effets lui font à ce moment
 * (`periodic.when: turn_end` : les 2d8 psychiques de l'illusion), dés du serveur (règle 8). Coût (QUOTAS) : rien sans
 * un tel effet parmi `rows` ; sinon une écriture des effets résolus.
 */
async function periodiquesDeFinDeTourSolo(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; combatId: string; pjEntityId: string; ligne: CombatParticipantRow; lignesDuCombat: readonly CombatParticipantRow[]; rows: Awaited<ReturnType<typeof listFeatureEffectsForBearers>> },
): Promise<string[]> {
  if ((p.ligne.hp_current ?? 1) <= 0) return [];
  const cle = p.ligne.entity_id === p.pjEntityId ? p.pjEntityId : `participant:${p.ligne.id}`;
  const effets = p.rows.flatMap((r) => {
    const e = effectFromRow(r, p.pjEntityId);
    return e ? [e] : [];
  });
  const dus = periodiquesDuMoment(effets, cle, "turn_end");
  if (dus.length === 0) return [];
  const resolus = dus.map((du) => ({ du, lu: effetDuPeriodique(du, `participant:${p.ligne.id}`, serverRng) }));
  const dites = resolus.map(({ du, lu }) => `${p.ligne.label} (${du.label}) : ${lu.phrase}`);
  await applyResolvedEffects(supabase, { campaignId: p.campaignId, callerId: p.callerId, actor: null, scene: null, spend: null, effects: resolus.map((r) => r.lu.effet), note: dites.join(" ; "), fromEventId: null, combatId: p.combatId, participants: [...p.lignesDuCombat] });
  return dites.map((d) => `${d}.`);
}

/** Déplacé dans `concentrationDesPnj.ts` (V4-65), avec le jet des PNJ ; gardé ici pour les appelants existants. */
export { jetsDeConcentration };

/**
 * V4-179 — la fin du tour en solo dans les zones qui durent (Mur de feu) : les
 * lignes relues (les PV d'après le tour), puis les coups de `zonesAuMomentEnSolo`.
 * Coût : le combat, ses lignes et la partie, seulement quand un objet de sort est posé.
 */
/** V4-195 — les feux de toile au début du tour du personnage, en solo : l'extinction des siens, puis le feu qui reste. Une panne se dit à la console. */
async function feuxAuDebutDuTourDuPj(supabase: TypedClient, p: { campaignId: string; callerId: string; combatId: string; pjEntityId: string }): Promise<string[]> {
  try {
    const [combat, lues, partie] = await Promise.all([getCombatById(supabase, p.combatId), listCombatParticipants(supabase, p.combatId), getCampaignById(supabase, p.campaignId)]);
    const pj = lues.find((l) => l.entity_id === p.pjEntityId);
    if (!combat || combat.status !== "running" || !partie || !pj || !lues.some((l) => (Array.isArray(l.conditions) ? l.conditions : []).some((c) => typeof c === "string" && (c.startsWith(MARQUE_BRULE) || c.startsWith(MARQUE_EFFONDREE))))) return [];
    const pcEntityIds = new Set([p.pjEntityId]);
    // La toile que le personnage a posée sans appui s'effondre au début de son tour.
    const effondrees = (await effondrerLesZonesDe(supabase, { campaignId: p.campaignId, combatId: p.combatId, lignes: lues, pcEntityIds, callerIsGm: true, ligneId: pj.id }));
    const restantes = effondrees.length > 0 ? await listCombatParticipants(supabase, p.combatId) : lues;
    if (!restantes.some((l) => (Array.isArray(l.conditions) ? l.conditions : []).some((c) => typeof c === "string" && c.startsWith(MARQUE_BRULE)))) return effondrees;
    const eteints = await eteindreLesFeuxDe(supabase, { campaignId: p.campaignId, combatId: p.combatId, lignes: restantes, pcEntityIds, callerIsGm: true, ligneId: pj.id, finir: "toujours" });
    const lignes = eteints.phrases.length > 0 ? await listCombatParticipants(supabase, p.combatId) : restantes;
    const brules = await zonesAuMomentEnSolo(supabase, { campaignId: p.campaignId, worldId: partie.world_id, combat, lignes, pcEntityIds, creatures: lignes.filter((l) => l.id === pj.id), moment: "turn_start", callerId: p.callerId, seulement: (coup) => coup.where === "burning" });
    return [...effondrees, ...eteints.phrases, ...brules];
  } catch (err) {
    console.error("V4-195 : feux de toile au début du tour du personnage impossibles", p.combatId, err);
    return [];
  }
}

/** V4-181 — la dérive des zones du personnage au début de son tour, en solo (`deriveDesZones`). Une panne se dit à la console. */
async function deriveEnSolo(supabase: TypedClient, p: { campaignId: string; callerId: string; combatId: string; pjEntityId: string }): Promise<string[]> {
  try {
    const [combat, lignes, partie] = await Promise.all([getCombatById(supabase, p.combatId), listCombatParticipants(supabase, p.combatId), getCampaignById(supabase, p.campaignId)]);
    const pj = lignes.find((l) => l.entity_id === p.pjEntityId);
    if (!combat || combat.status !== "running" || !partie || !pj) return [];
    return await deriveDesZones(supabase, { campaignId: p.campaignId, worldId: partie.world_id, combat, lignes, pcEntityIds: new Set([p.pjEntityId]), starting: pj, callerId: p.callerId, callerIsGm: true });
  } catch (err) {
    console.error("V4-181 : dérive des zones en solo impossible", p.combatId, err);
    return [];
  }
}

async function zonesDeFinDeTourSolo(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; combatId: string; pjEntityId: string; ids: readonly string[] },
): Promise<string[]> {
  try {
    const [combat, lignes, partie] = await Promise.all([getCombatById(supabase, p.combatId), listCombatParticipants(supabase, p.combatId), getCampaignById(supabase, p.campaignId)]);
    if (!combat || combat.status !== "running" || !partie) return [];
    const creatures = lignes.filter((l) => p.ids.includes(l.id));
    return await zonesAuMomentEnSolo(supabase, { campaignId: p.campaignId, worldId: partie.world_id, combat, lignes, pcEntityIds: new Set([p.pjEntityId]), creatures, moment: "turn_end", callerId: p.callerId, zonesPortees: true });
  } catch (err) {
    console.error("V4-179 : zones de fin de tour en solo impossibles", p.combatId, err);
    return [];
  }
}
