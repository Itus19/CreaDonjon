import { bonusDePorteeDeLEcole, ecolesDuSort, porteeAllongee } from "@/src/core/rules/porteeDeLEcole";
import { sansComposantesVS } from "@/src/core/rules/sortsPsychiques";
import { retoucherHorsDeLaFiche } from "@/src/core/rules/patches";
import { PREFIXE_RESERVOIR, remplirLeReservoir } from "@/src/core/rules/reservoir";
import "server-only";
import { estUneDetection } from "@/src/core/rules/reveler";
import { ANIMATION_DES_MORTS_TABLE, animerDesMortsALaTable } from "@/src/server/services/mortsAnimesALaTable";
import { objetNomme } from "@/src/core/rules/objetDuMonde";
import type { TrapInstance } from "@/src/core/schemas/blocks/traps";
import { listBlocksByTypeForEntities, listEntitiesHoldingItem } from "@/src/server/repos/blocks";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { tropGrandPourEtreDeplace } from "@/src/core/rules/deplacementForce";
import { marqueApresActivation } from "@/src/core/rules/abri";
import { memoireMagique } from "@/src/core/rules/faveursEpiques";
import { SORCERY_INCARNATE, incarneePermise } from "@/src/core/rules/ensorceleur";
import { estObjetDeSort, objetDeSortDe, PREFIXE_PROPRE_OBJET, reglesDOrigine } from "@/src/core/rules/targeting";
import { passageDuPortail } from "@/src/core/rules/portail";
import { areaTargets, feetToPlanMetres, rangeCheck } from "@/src/core/rules/geometry";
import { consommerDepart, departDisponible, teleportHorsCombatRecent } from "@/src/core/rules/departDeTeleportation";
import { loadMonsterBlocks } from "@/src/server/services/participantSave";
import type { BonusDie } from "@/src/core/rules/sheet";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { CREDO, frappesDuDeluge, frappesRestantes, frapperDuDeluge, ouvrirLeDeluge, ONCE_DELUGE } from "@/src/core/rules/moine";
import { activationSansRessource, cibleAuHasard, viseSoiFauteDeCible, onceAJouer, onceApresLaRegle, planActivation, requirementMet, type ActivationRefusal } from "@/src/core/rules/activation";
import { saveRuleOutcome } from "@/src/core/rules/forcedSaveFailure";
import { aurasDeLaLanceusePourSauvegardes } from "@/src/server/services/combatAuras";
import { aDesDegatsEpargnes } from "@/src/core/rules/effectList";
import { jetDUtilisationDObjet, phraseDUtilisation, sansLesCharges } from "@/src/core/rules/utilisationDObjetsMagiques";
import { revelationSolo } from "@/src/server/services/revelerReleverDissiperSolo";
import { phrasesDesDefensesRevelees } from "@/src/server/services/defensesRevelees";
import { illusionsDeLObjetEnSolo } from "@/src/server/services/mondeRepondAuxSortsSolo";
import { estObjetJete } from "@/src/core/rules/objetsJetes";
import { aRetirerSousLePlafond, ligneFabriquee, sansLesLignesFabriquees, activationUnlocked, briquesDeLEffet, effectFromRow, effectToRow, grantedActivations, transfererEffet, withTokenValues, type ActiveDurableEffect, type GrantedActivation, type TransferResult } from "@/src/core/rules/durableEffects";
import { modifierLeSac } from "@/src/server/services/sacEcriture";
import { ecrireLeLienDArme, preparerLeLienDArme } from "@/src/server/services/armesLieesSac";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { consumeGrantedToken } from "@/src/server/services/grantedTokens";
import { jouerLaDerniereCharge } from "@/src/server/services/chargesObjet";
import { effectBranches, type EffectNode, type ResolvedEffect, type TriggerActorState, type TriggerContext } from "@/src/core/rules/triggers";
import { zActivationBlockData, type Activation, type ActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { zSpellCastingBlockData, zStatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import { avecLaFormeChoisie, CHOIX_FORMES_CONNUES, formeConnue, formeSauvagePermise, natureDeForme, porteeDuSortMineur } from "@/src/core/rules/druide";
import { avecLaCreatureChoisie, choixDesEffets, creatureAdmise, type NatureDeCreature } from "@/src/core/rules/convocation";
import { orderParticipants } from "@/src/server/services/combats";
import { getActiveCombatForCampaign, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { attackSightFor, lecteurDeLumiere, lightingOf, lumiereEnPlace, voitLePoint } from "@/src/server/services/combatPerception";
import { noterLaTeleportSansPlan, noterLeDepart, teleporterSurLePlan } from "@/src/server/services/combatPositions";
import { arriveeDansLaPiece, issueDArriveeOccupee, verifierEchange, verifierTeleportation, vuDansLaPiece } from "@/src/core/rules/teleportation";
import { planDeLaPiece, positionsDuCombat } from "@/src/server/services/scenePlan";
import { jouerDeplacementsForces } from "@/src/server/services/deplacementForceTable";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import { signerTeleport } from "@/src/server/services/jetonsDeDeplacement";
import { retenirLaReserve, type ReserveARepartir } from "@/src/server/services/jetonDeReserve";
import type { Repartition } from "@/src/core/rules/effectList";
import { repartitionDeLaPhrase } from "@/src/core/rules/repartitionDite";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { pieceCourante } from "@/src/core/rules/scene";
import { DAMAGE_TYPE_LABELS_FR } from "@/src/i18n/fr";
import { playFormsAndSummons } from "@/src/server/services/combatForms";
import { updateBlockWithVersionCheck } from "@/src/server/repos/blocks";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { jouerOuRendre, valeursDAvant, type Paiement } from "@/src/server/services/paiementDActivation";
import { deleteFeatureEffect, insertFeatureEffect, listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { CLE_DE_DE_VIE, deDeVieADepenser, desDeVieApresDepense } from "@/src/core/rules/pacteDeLaLame";
import { ressourcesDesLancersGratuits } from "@/src/core/rules/magicien";
import { lireEnPoints, pointsSansForcer, pratiquerLaMagie } from "@/src/server/services/magieDuMonde";
import { readSpellMechanics, resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { resolveEntryBlocksInRuleset } from "@/src/server/services/rules";
import { getCampaign } from "@/src/server/services/campaigns";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { choixEnAttente, tableNommee, type ChoixDeTable } from "@/src/core/rules/tirageAuChoix";
import { beteDuPartage } from "@/src/core/rules/compagnonPrimitif";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { breakConcentration, setConcentration } from "@/src/server/services/concentration";
import { armeALier } from "@/src/core/rules/armeImpregnee";
import { auFeuDeLaZone, auFeuDesCibles, brulent, CASE_DE_TOILE } from "@/src/core/rules/toileQuiBrule";
import { exposerLesToilesAuFeu } from "@/src/server/services/toileEnFeu";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { applySignedEngineChange, cleDesJetons, readCombatEffectsForEngine, readCombatParticipantsSigned, type EngineChangeLine } from "@/src/server/services/engineSigning";
import { ONCE_ATTAQUE_OFFERTE } from "@/src/core/rules/attaqueOfferte";
import { zonesDissipeesDansLeRayon } from "@/src/core/rules/zones";
import { lireLesZones } from "@/src/server/services/zonesLecture";
import { lierLesPvTemporaires } from "@/src/server/services/pvTemporairesLies";
import { applyResolvedEffects, resolveTargetedRoll, targetProfileFor, targetSaveBonus } from "@/src/server/services/targetedRoll";
import { TAILLES, tailleDe } from "@/src/core/rules/tailles";
import { ecrireLeTransfert, effetsDuCombat, marquesSurLaCible, porteurDeLaLigne, porteurTombe } from "@/src/server/services/marquesEtTransferts";
import { lisLesMarques } from "@/src/core/rules/situation";
import { choixParRegle, clesDesAptitudes, desSurLaCibleDuSort, resolveChoiceTarget, rollBonus } from "@/src/core/rules/sheet";
import { resolveTypedBonusDice } from "@/src/core/rules/action";
import type { TargetProfile } from "@/src/core/rules/targetRestriction";
import { serverRng } from "@/src/server/services/rng";
import { resoudreJetPnj } from "@/src/core/rules/npcRolls";
import { empecheDAgir, nomDEtat } from "@/src/core/rules/etats";
import { metresDe, vitessesDe } from "@/src/core/rules/vitessesCreature";
import { ABILITY_LABELS } from "@/src/core/rules/abilities";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import { donnerLOrdre } from "@/src/server/services/ordreALAllieTable";
import { evaluate } from "@/src/core/formula/evaluate";
import { coutDuSortDansLAttaque, ONCE_FRAPPE_AGILE, ouvreUneFrappeAgile } from "@/src/core/rules/collegesDuBarde";
import { actionAttaqueCeTour, actionBonusPriseCeTour, activationLimitAllows, depenserReactionPour, poserRepli, garderUnTotalCeTour, totalGardeCeTour, faitCeTour, metresParcourusCeTour, reecrireLesUsagesDuTour, spendTurnBudgetFor, usagesDuTour } from "@/src/server/services/turnBudgetWrite";
import { EMPTY_TURN_USAGE, limitKey, turnUsageOf, varianteSelonLesDegats, zTurnUsage } from "@/src/core/rules/rollWindow";
import { ONCE_PREMIERE_ATTAQUE, ONCE_RAGE_ENTREE, ONCE_RAGE_PROLONGEE, RAGE, RAGE_EFFECT } from "@/src/core/rules/barbare";
import { ONCE_MAGIE } from "@/src/core/rules/turnBudget";
import { ONCE_SORT_MINEUR_BLESSANT } from "@/src/core/rules/clerc";
import { applyCastOption } from "@/src/core/rules/turnBudget";
import { emplacementRenduSous, emplacementsOfferts } from "@/src/core/rules/emplacementsOfferts";
import { emplacementGardePour, maitriseAuTestDuSort } from "@/src/core/rules/briseurDeSorts";
import { SPELL_MOD_REF } from "@/src/core/rules/srdMapping";

/** V4-195 : Murmures dissonants, dont la cible qui rate fuit aussitôt par sa Réaction. */
const MURMURES_DISSONANTS = "dissonant-whispers";

/** V4-136 : la clé réservée d'un effet `restore_resource` qui rend des emplacements de pacte. */
const PACT_SLOTS_KEY = "pact_slots";
/** V4-167 : `spell_slot.<niveau>`, la clé réservée qui rend un emplacement ordinaire dépensé ; `null` pour une autre clé. */
function niveauDEmplacementRendu(cle: string): number | null {
  const m = /^spell_slot\.([1-9])$/.exec(cle);
  return m ? Number(m[1]) : null;
}

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-130 (ADR 0060 §5, ADR 0073) — jouer une règle : le service autour de
 * `planActivation`.
 *
 * L'entrée est déjà validée (Zod, route) et le droit d'écrire la fiche vérifié
 * (`canEditEntity`, route). Ici : la règle doit être une aptitude DE CE
 * personnage ; le noyau vérifie prérequis, ressources et cibles, LANCE LES DÉS
 * (le serveur, règle absolue 8) et rend un plan, que ce service applique :
 * usages consommés (état de jeu), effets immédiats et états (par
 * `applyResolvedEffects` : direct pour le MJ, signé pour un joueur sur ce qui
 * n'est pas à lui), effets qui durent (`entity_active_effects`, par instance
 * de combat ou par PJ), concentration. Un refus n'écrit rien.
 *
 * Les acteurs portent les clés de `applyResolvedEffects` : le personnage par
 * son entité, chaque participant par `participant:<id>`.
 */

export type ActivateFeatureFailure =
  | ActivationRefusal
  | "not_found"
  | "feature_not_owned"
  | "no_activation_block"
  | "no_combat"
  | "target_not_found"
  /** V4-107 : un objet de sort (l'Arme spirituelle) ne se cible pas. */
  | "untargetable"
  /** V3.1-165 (ADR 0076) : un sort que le personnage ne connaît pas, un emplacement épuisé, une option de lancement inconnue. */
  | "spell_not_known"
  | "no_slot_available"
  | "unknown_cast_option"
  /** V3.1-197 : une activation qu'un jeton accorde, sans effet actif qui le porte. */
  | "token_required"
  /** V3.1-169 (ADR 0077) : sur le plan, une cible ou une zone hors de portée ; une zone qui ne se pose pas (lanceur non posé, sans point, sans direction) ; une cible retirée qui n'était pas dans la zone. */
  | "out_of_range"
  | "area_unplaced"
  | "target_out_of_area"
  /** V3.1-181 (ADR 0078) : « une créature que vous voyez », et le lanceur ne la voit pas. */
  | "target_unseen"
  /** V4-195 (Sanctuaire) : toutes les cibles visées sont gardées et le JS de celui qui active est raté ; rien n'est dépensé. */
  | "target_warded"
  /** V3.1-183 : le consommable demandé n'est pas dans l'inventaire. */
  | "item_not_held"
  /** Fougue : une activation « une fois par tour » déjà jouée ce tour-ci (compté en combat seulement). */
  | "limit_reached"
  /** V4-122 : la forme choisie n'est ni listée par le sort, ni admise par sa fiche (type, FP). */
  | "creature_not_allowed"
  /** V4-113 (brique C12) : la téléportation vers un point trop loin, occupé, ou que le personnage ne voit pas. */
  | "teleport_too_far"
  | "teleport_occupied"
  | "teleport_unseen"
  /** V4-197 (Foulée d'ombre) : le point d'arrivée n'est pas dans la lumière que la règle demande. */
  | "teleport_unlit"
  /** V4-197 (Foulée des fées) : l'option d'après une téléportation, sans téléportation récente par la règle (ou déjà suivie d'une option). */
  | "no_teleport"
  /** V4-134 : la Sorcellerie innée pour 2 points (Sorcellerie incarnée) tant qu'il lui reste un usage. */
  | "innate_uses_left"
  /** V4-107 (D7) : déplacer un effet qui n'est pas posé par ce personnage, ou dont le porteur n'est pas tombé. */
  | "effect_not_movable"
  /** V4-146 : l'arme à imprégner (Arme sacrée) n'est pas une arme de corps à corps tenue. */
  | "weapon_not_held"
  /** V4-197 (Arme occulte) : le rituel de lien ne se fait pas en plein combat (il dure une heure). */
  | "bond_in_combat"
  /** V4-197 (Carte stellaire) : une activation `out_of_combat` (un rite d'une heure) ne se joue pas en plein combat. */
  | "rite_in_combat"
  | "cost_not_expected"
  /** V4-197 : le lien est refusé (`detail` : l'arme absente, liée à une autre créature, harmonisée, ou trop de liens). */
  | "bond_refused"
  /** V4-197 : l'arme à convoquer n'est liée à personne de ce nom, ou introuvable. */
  | "weapon_not_bonded";

export interface ActivateFeatureSuccess {
  ok: true;
  /** Ce qui s'est passé, en phrases (le journal en reçoit la version des joueurs). */
  changes: string[];
  /** Les effets qui durent posés, par porteur. */
  applied: { bearer: string; label: string }[];
  /** Usages consommés après l'activation. */
  used: Record<string, number>;
  /** V4-196 : hors solo, les illusions qu'un objet a fait paraître (une lame du Tarot), pour le bloc « Magie du lieu » du MJ. */
  illusions?: { apparence: string; dd: number }[];
  /** V3.1-165 (ADR 0076) : le budget du tour est dépassé (en combat) ; signalé, jamais bloquant (ADR 0029). */
  overBudget: boolean;
  /** V4-195 (Lenteur) : le sort a échoué sur le d100 ; une réaction jouée par sa fenêtre est perdue, ses opérations ne jouent pas. */
  sortEchoue?: true;
  /** V4-197 (Chaos maîtrisé) : deux dés tirés, l'un à garder (`tirageGarde`) ; rien de la table ne s'est appliqué. */
  tirageAuChoix?: ChoixDeTable;
  /**
   * V3.1-131 : le résultat par cible, pour la carte de l'onglet Actions. Une
   * joueuse n'en reçoit que le verdict (ADR 0070 : les chiffres d'un monstre
   * restent au MJ) ; `save` n'est rempli que pour le MJ.
   */
  /** V4-132 (SRD 5.1) : `hit`, le verdict d'un jet d'attaque de l'activation (`null` : CA inconnue). */
  targets: { participantId: string; label: string; saved: boolean | null; applied: string[]; save?: { roll: number; total: number; dc: number }; hit?: boolean | null }[];
  /** V4-147 (esquisse A) : à la table, qui bouge et de combien — la fenêtre « la cible bouge » ; rien n'a bougé d'office. */
  annonces?: AnnonceDeDeplacement[];
  /**
   * V4-197 (Châtiment d'exaltation, esquisse A) : le total tiré, à répartir ; rien n'est encore dépensé ni appliqué.
   * `parts` : la répartition proposée par défaut (parts égales), par participant visé.
   */
  partage?: { total: number; parts: Record<string, number> };
  /** V4-118 (H4, esquisse A) : la réserve de dégâts lancée, à répartir sous la rangée avant « Infliger » ; ses dégâts ne sont pas encore appliqués. */
  reserve?: ReserveARepartir;
}

/** Les caractéristiques qu'une liste d'effets fait sauvegarder (branches comprises), pour ne lire que ces bonus-là. */
/** V4-132 (SRD 5.1) : la liste fait-elle un jet d'attaque (la fiole lancée de 2014) ? La CA des cibles est alors lue. */
function faitUneAttaque(effects: readonly EffectNode[]): boolean {
  return effects.some((e) => e.action === "attack" || effectBranches(e).some((b) => faitUneAttaque(b)));
}

function savedAbilities(effects: readonly EffectNode[]): string[] {
  return [
    ...new Set(
      effects.flatMap((e) =>
        [
          ...(e.action === "saving_throw" ? [e.ability.toLowerCase()] : []),
          // V4-195 : la sauvegarde d'une cible non consentante (Agrandissement/rapetissement).
          ...(e.action === "apply_effect" && e.unwilling_save ? [e.unwilling_save.ability.toLowerCase()] : []),
          ...effectBranches(e).flatMap(savedAbilities),
        ]
      )
    ),
  ];
}

type ParamsDActivation = Parameters<typeof jouerLActivation>[1];

/** V4-166 : l'activation, et ce qu'elle a coûté rendu si une écriture échoue avant tout effet (`jouerOuRendre`). */
export async function activateFeature(supabase: TypedClient, params: ParamsDActivation): Promise<ActivateFeatureSuccess | { ok: false; reason: ActivateFeatureFailure; detail?: string }> {
  return jouerOuRendre((paiement) => jouerLActivation(supabase, params, paiement));
}

async function jouerLActivation(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string;
    ruleKey: string;
    activationId: string;
    variantId: string | null;
    /** V4-173 : sans variante nommée, celle qui répond à ce type de dégâts (une réaction aux dégâts subis). */
    typeDesDegats?: string;
    /** Participants du combat en cours visés (sans préfixe). Vide : sur soi, ou sans cible. */
    targetParticipantIds: readonly string[];
    callerId: string;
    /** Le MJ écrit directement ; un joueur écrit par changement signé ce qui n'est pas à lui (ADR 0041). */
    callerIsGm: boolean;
    locale: Locale;
    /**
     * V3.1-165 (ADR 0076) : `ruleKey` est un SORT que le personnage connaît ;
     * l'emplacement dépensé (`slot.level` des formules), et l'option de lancement
     * offerte par l'une de ses aptitudes (Sort accéléré).
     */
    spell?: {
      slotLevel: number;
      castOption?: { ruleKey: string; optionId: string };
      /** Lancé par un effet `cast_spell` gratuit : aucun emplacement. */
      free?: boolean;
      /** V4-197 (Bénédiction du dieu de la guerre) : ses effets se passent de concentration, durent au plus `maxRounds` et tombent si le lanceur est Neutralisé. */
      sansConcentration?: true;
      maxRounds?: number;
    };
    /** V3.1-165 : déjà payé ailleurs (une réaction jouée par sa fenêtre) : le budget du tour n'est pas touché. */
    skipBudget?: boolean;
    /** V3.1-183 (ADR 0078) : la quantité choisie (Imposition des mains), bornée par l'activation. */
    amount?: number;
    /** V4-146 : les états que le geste retire aussi à la cible (Toucher réparateur), vérifiés par le noyau. */
    retraits?: readonly string[];
    /** V4-146 : l'arme de corps à corps tenue à laquelle l'effet posé sur soi est lié (Arme sacrée) ; il tombe quand elle quitte la main. */
    armeLiee?: string;
    /** V4-197 (Charmantes défenses) : des nombres du jet que la suite lit (`roll.total` : les dégâts subis, après la réaction). */
    nombresDuJet?: Readonly<Record<string, number>>;
    /** V4-137 : jouée comme suite d'une réaction (`follow_up`), par la fenêtre du jet seulement. */
    enchainee?: true;
    /**
     * V4-197 (Châtiment d'exaltation, esquisse A) : un partage de PV temporaires choisi après le jet. Sans `parts`, en
     * combat, le serveur tire le total, le garde pour ce tour et le rend sans rien dépenser ; avec `parts` (par participant
     * visé), il joue l'activation avec ce total-là. Hors combat : parts égales, en un geste.
     */
    partage?: { parts?: Readonly<Record<string, number>> };
    /** V4-122 : la forme choisie pour une convocation à formes au choix (Appel de familier). */
    creature?: string;
    /** V4-179 : le sort est déjà lancé (solo, `castSpell`), sa concentration posée : elle n'est pas reposée ici. */
    concentrationTenue?: true;
    /**
     * V3.1-169 (ADR 0077) : une activation de zone posée sur le plan — le
     * point où elle est posée, et vers où vise un cône ou une ligne. Ses cibles
     * sont calculées ici ; `targetParticipantIds` dit alors, pour le MJ
     * seulement, celles qu'il garde (il en retire, n'en ajoute jamais).
     */
    area?: { point?: { x: number; y: number }; aim?: { x: number; y: number }; /** V4-197 (esquisse A) : partir de son objet de sort. */ origin?: "own_object" };
    /**
     * V4-113 (brique C12) : le point d'arrivée d'une téléportation, sur le plan
     * du combat. Vérifié ici (portée, espace inoccupé, vu) avant toute dépense ;
     * absent, la place se pose à la main (MJ) ou se dit au récit (hors plan).
     */
    destination?: { x: number; y: number };
    /**
     * V4-108 : les participants que la zone posée épargne (Esprits gardiens),
     * désignés au lancement. Chacun doit être du combat en cours.
     */
    sparedParticipantIds?: readonly string[];
    /** V4-118 (H4) : comment répartir une réserve de dégâts (la phrase du solo) ; à la table, les parts se choisissent après le jet. */
    repartition?: Repartition;
    /** V4-118 (H4, esquisse solo B) : la phrase du joueur ; sa consigne (« tout sur le chef ») répartit une réserve de dégâts. */
    phrase?: string;
    /** V4-197 (Arme occulte) : la ligne du sac à lier (`bond_weapon`) ou à convoquer (`summon_bonded`). */
    objetDuSac?: string;
    /** V4-197 (Égide arcanique) : le niveau de l'emplacement que l'aptitude dépense (`cost.any_slot`) ; sans lui, le plus bas qui reste. */
    emplacement?: number;
    /**
     * V4-197 (Égide arcanique) : la suite d'un sort (`trigger.on: spell_cast`), le niveau de l'emplacement que ce sort a
     * dépensé ; les formules le lisent (`slot.level`). Borné au plus haut niveau d'emplacement de la fiche.
     */
    apresUnSort?: { niveau: number };
    /** V4-197 : au-delà du nombre de liens permis, l'arme liée à laquelle on renonce. */
    renonce?: string;
    /**
     * V4-197 (Courroux offert) : le coût que l'appelant attend (le passage des PNJ joue un jeton à l'étape de l'action
     * Bonus) ; une activation d'un autre coût est refusée avant toute dépense.
     */
    coutAttendu?: "bonus";
    /**
     * V4-197 (Courroux offert) : la ligne de combat de l'acteur, quand un jeton a pu s'y poser (un compagnon qui n'est
     * pas un personnage joueur porte ses effets sur sa ligne) ; ses effets se lisent avec ceux de l'entité.
     */
    ligneDuPorteur?: string;
    /**
     * V4-197 (Chaos maîtrisé) : le dé gardé d'un double tirage en attente (`table_choice`). Seule la table se rejoue,
     * avec ce dé, sans coût ni limite ; une face que le serveur n'a pas tirée est refusée. L'appelant passe `skipBudget`.
     */
    tirageGarde?: number;
  },
  paiement: Paiement,
): Promise<ActivateFeatureSuccess | { ok: false; reason: ActivateFeatureFailure; detail?: string }> {
  const lue = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!lue) return { ok: false, reason: "not_found" };
  // V5-50 : quand la magie vient du monde, un sort lit le DD et l'attaque de ses compétences, et se paie en points.
  const enPoints = params.spell ? await lireEnPoints(supabase, lue, { campaignId: params.campaignId, cle: params.ruleKey }) : null;
  const ctx = enPoints?.ctx ?? lue;
  // Une règle ne se joue que si le personnage la possède : jamais par sa seule clé. Un sort : connu, ou accordé par une aptitude.
  // Un sort lancé par un effet gratuit (`cast_spell`) n'a pas à être connu : c'est l'aptitude qui l'accorde.
  const possede = ctx.sheet.features.some((f) => f.key === params.ruleKey);
  // V4-137 : une aptitude possédée qui dépense un emplacement (Frappe occulte) passe le niveau par `spell` ; elle n'a pas à être un sort connu.
  if (params.spell && !params.spell.free && !possede) {
    const connu =
      (ctx.spellcastingData?.known ?? []).some((k) => k.ref.kind === "rule" && k.ref.key === params.ruleKey) || ctx.sheet.grantedSpells.some((g) => g.key === params.ruleKey);
    if (!connu) return { ok: false, reason: "spell_not_known" };
  }
  // V3.1-163 (ADR 0101) : les activations que des jetons accordent à ce personnage (le dé d'Inspiration bardique reçu),
  // lues seulement si la règle n'est pas sur la fiche ou si elle déclare un jeton (une lecture des effets du porteur).
  let jetons: GrantedActivation[] | null = null;
  let effetsDuPorteur: ActiveDurableEffect[] = [];
  const lireJetons = async () => {
    const lignes = await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: [params.entityId], participantIds: params.ligneDuPorteur ? [params.ligneDuPorteur] : [] });
    effetsDuPorteur = lignes.flatMap((row) => {
      const e = effectFromRow(row, params.entityId);
      return e ? [e] : [];
    });
    jetons = grantedActivations(effetsDuPorteur, params.entityId);
    return jetons;
  };
  // V4-132 : un objet jeté ou posé (fiole d'acide, chausse-trappes) se joue tant qu'il est dans le sac ; son coût le consomme.
  const objetTenu =
    !params.spell && !possede && (ctx.inventoryData?.items ?? []).some((i) => "ref" in i && i.ref.kind === "rule" && i.ref.key === params.ruleKey && !(i.magic?.kind === "rule"));
  if (!params.spell && !possede && !objetTenu) {
    // Une règle absente de la fiche ne se joue que par un jeton actif qui en accorde CETTE activation.
    const accordees = await lireJetons();
    if (!accordees.some((j) => j.ruleKey === params.ruleKey && j.activationId === params.activationId)) return { ok: false, reason: "feature_not_owned" };
  }

  const resolved = await resolveEntryBlocksInRuleset(supabase, ctx.rulesetId, params.ruleKey);
  const lu = zActivationBlockData.safeParse(resolved?.blocksByType.get("activation"));
  if (!lu.success) return { ok: false, reason: "no_activation_block" };
  let block: ActivationBlockData = lu.data;
  // V4-197 (Maléfice occulte) : un sort (ou une règle hors de la fiche) se joue avec les retouches que les aptitudes déclarent vers lui.
  if (!possede) block = retoucherHorsDeLaFiche(ctx.sheet.features, params.ruleKey, block);
  // V4-132 : tenir l'objet ne suffit que pour une activation qui le consomme (pas un sort lancé par l'objet : `objetsQuiLancent`).
  if (objetTenu && !estObjetJete(block, params.ruleKey)) return { ok: false, reason: "feature_not_owned" };
  // V4-70 : une aptitude que le personnage possède se joue telle que sa fiche la lit, retouches comprises
  // (Décalage tactique ajoute du mouvement à Second souffle) ; les effets qui durent restent ceux de la base.
  const retouchee = possede ? ctx.sheet.features.find((f) => f.key === params.ruleKey)?.activation : undefined;
  // V4-197 (Implacable) : les jumelles qu'une retouche ajoute (`activations.relief`) se jouent aussi.
  if (retouchee) block = { ...block, activations: [...block.activations.map((a) => retouchee.activations.find((r) => r.id === a.id) ?? a), ...retouchee.activations.filter((r) => !block.activations.some((a) => a.id === r.id))] };
  // V4-130 : les effets qui durent retouchés aussi (Savoir primal, Rage aveugle ajoutent des modificateurs à la Rage).
  if (retouchee) block = { ...block, durable_effects: [...block.durable_effects.map((d) => retouchee.durable_effects.find((r) => r.id === d.id) ?? d), ...retouchee.durable_effects.filter((r) => !block.durable_effects.some((d) => d.id === r.id))] };
  // V4-130 : la Rage déjà active ne se relance pas : l'action Bonus la prolonge, sans usage (« prolonger la Rage »).
  if (params.ruleKey === RAGE && possede && !params.skipBudget && !params.spell) {
    if (jetons === null) await lireJetons();
    if (effetsDuPorteur.some((e) => e.ruleKey === RAGE && e.effectId === RAGE_EFFECT)) {
      const prolonge = await spendTurnBudgetFor(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, kind: "bonus", attacksPerAction: ctx.sheet.attacksPerAction, once: [ONCE_RAGE_PROLONGEE], callerIsGm: params.callerIsGm, callerId: params.callerId });
      return {
        ok: true,
        targets: [],
        changes: [
          "La Rage est prolongée jusqu'à la fin du prochain tour.",
          ...(prolonge?.interdit ? [`Interdit par son état (${prolonge.interdit}) : le MJ tranche.`] : prolonge?.over ? ["Budget du tour dépassé : le MJ tranche."] : []),
        ],
        applied: [],
        used: (await getEntityRuntimeState(supabase, params.entityId, params.campaignId)).resources,
        overBudget: prolonge?.over ?? false,
      };
    }
  }
  const found = block.activations.find((a) => a.id === params.activationId);
  if (!found) return { ok: false, reason: "unknown_activation" };
  if (params.coutAttendu && found.cost.action !== params.coutAttendu) return { ok: false, reason: "cost_not_expected" };
  // V4-137 : une activation enchaînée (`follow_up`, À terre de la Frappe occulte) ne se joue qu'après celle qui l'enchaîne.
  if (!params.enchainee && block.activations.some((a) => a.follow_up === found.id)) return { ok: false, reason: "unknown_activation" };
  // V3.1-197 : accordée par un jeton (la réaction de Majesté souveraine, l'Injonction de Mante de majesté) :
  // seulement tant qu'un effet actif de cette règle en porte le jeton. La fiche la cache ; le serveur tranche.
  // V4-197 (Inspiration martiale) : `token_only`, accordée par le jeton d'une autre règle (`token.grants_also`).
  const accordeeParJeton = found.token_only === true || block.durable_effects.some((d) => d.token?.grants === found.id);
  if (accordeeParJeton) {
    if (jetons === null) await lireJetons();
    if (!activationUnlocked(block, found.id, effetsDuPorteur, params.ruleKey)) return { ok: false, reason: "token_required" };
  }
  // Le jeton qui accorde cette activation (le plus ancien d'abord) : ses valeurs entrent dans les formules, et il perd un usage.
  // V4-197 (Bastion de loi) : un jeton qui a encore assez d'usages pour cette activation.
  const jeton = accordeeParJeton ? ((jetons ?? []) as GrantedActivation[]).find((j) => j.ruleKey === params.ruleKey && j.activationId === found.id && j.usesLeft >= (found.token_uses ?? 1)) ?? null : null;
  // V3.1-165 : l'option de lancement (Sort accéléré) change le coût du sort : son temps, et ses ressources s'ajoutent.
  let activation = found;
  /** V4-197 (Sorcellerie psionique) : ni composante verbale ni somatique (pas d'échec gestuel). */
  let sansComposantes = false;
  /** V4-197 (Créatures fantasmagoriques) : la version Illusion convoque une créature à la moitié de ses points de vie. */
  let moitieDesPvConvoques = false;
  if (params.spell?.castOption) {
    const ref = params.spell.castOption;
    const option = ctx.sheet.features
      .find((f) => f.key === ref.ruleKey)
      ?.activation?.activations.flatMap((a) => a.cast_options ?? [])
      .find((o) => o.id === ref.optionId);
    if (!option) return { ok: false, reason: "unknown_cast_option" };
    // V4-197 (Champion des anciens) : l'option ne vaut que pour un sort d'une action, et tant que l'activation qui l'offre
    // est permise (« tant que l'effet dure » : `requires`, lu avec les effets du lanceur).
    const hote = ctx.sheet.features.find((f) => f.key === ref.ruleKey)?.activation?.activations.find((a) => (a.cast_options ?? []).some((o) => o.id === ref.optionId));
    if (option.only_action_spells && found.cost.action !== "action" && found.cost.action !== "magic") return { ok: false, reason: "unknown_cast_option" };
    // V4-197 (Sorcellerie psionique) : seulement ses sorts ; payé à la place de l'emplacement, le sort part à son niveau.
    if (option.only_spells && !option.only_spells.includes(params.ruleKey)) return { ok: false, reason: "unknown_cast_option" };
    if (option.replaces_slot && params.spell.slotLevel !== (found.cost.slot?.level ?? 0)) return { ok: false, reason: "unknown_cast_option" };
    sansComposantes = option.no_components === true;
    moitieDesPvConvoques = option.summon_hp === "half";
    const soi = { conditions: [] as string[], features: clesDesAptitudes(ctx.sheet.features), numbers: {}, marks: ctx.activeEffects.map((e) => ({ effect: e.effectId, source: e.source })) };
    if (hote && !requirementMet(hote, { actors: { [params.entityId]: soi } }, params.entityId, serverRng)) return { ok: false, reason: "requires_not_met" };
    activation = { ...found, cost: applyCastOption(found.cost, option) };
    block = { ...block, activations: block.activations.map((a) => (a.id === found.id ? activation : a)) };
  }
  // V4-197 (Chaos maîtrisé) : le dé gardé rejoue la seule table en attente, sans rien payer une seconde fois.
  let tablesGardees: Record<string, number> | undefined;
  if (params.tirageGarde !== undefined) {
    const enAttente = (await getEntityRuntimeState(supabase, params.entityId, params.campaignId)).table_choice;
    if (!enAttente || enAttente.rule_key !== params.ruleKey || enAttente.activation_id !== found.id || !enAttente.tirages.some((t) => t.valeur === params.tirageGarde)) {
      return { ok: false, reason: "requires_not_met", detail: "tirage_inconnu" };
    }
    const table = tableNommee(found.effects, enAttente.label);
    if (!table) return { ok: false, reason: "unknown_activation" };
    const rejouee = { ...activation, effects: [table], variants: null, cost: { action: "none" as const, resources: [] } };
    delete rejouee.limit;
    delete rejouee.requires;
    delete rejouee.trigger;
    activation = rejouee;
    block = { ...block, activations: block.activations.map((a) => (a.id === found.id ? activation : a)) };
    tablesGardees = { [enAttente.label]: params.tirageGarde };
  }
  // V4-197 (Linceul d'ombre : Déluge ombreux) : un effet qui dure sur le personnage rend cette activation sans ressource.
  if (activation.cost.resources.length > 0 && activationSansRessource(ctx.activeEffects, params.ruleKey, activation.id)) {
    const gratuite: Activation = { ...activation, cost: { ...activation.cost, resources: [] } };
    block = { ...block, activations: block.activations.map((a) => (a.id === activation.id ? gratuite : a)) };
    activation = gratuite;
  }
  // Fougue : « une fois par tour » au clic. Une réaction jouée par sa fenêtre (`skipBudget`) a déjà été comptée par elle.
  const cleLimite = activation.limit && !params.skipBudget ? limitKey(params.ruleKey, activation.limit.group ?? activation.id) : undefined;
  if (cleLimite && activation.limit) {
    const permis = await activationLimitAllows(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, key: cleLimite, per: activation.limit.per, callerIsGm: params.callerIsGm });
    if (!permis) return { ok: false, reason: "limit_reached" };
  }
  // V4-197 (Carte stellaire) : un rite qui dure (une heure, pendant un repos) ne se joue pas en plein combat.
  if (activation.out_of_combat && (await getActiveCombatForCampaign(supabase, params.campaignId))?.status === "running") return { ok: false, reason: "rite_in_combat" };
  // V4-197 (Arme occulte) : lier une arme du sac, ou convoquer une arme liée, vérifié AVANT toute dépense.
  const lienDArme =
    activation.bond_weapon || activation.summon_bonded
      ? await preparerLeLienDArme(supabase, { activation, ctx, entityId: params.entityId, campaignId: params.campaignId, objetDuSac: params.objetDuSac, renonce: params.renonce, phrase: params.phrase })
      : null;
  if (lienDArme && !lienDArme.ok) return { ok: false, reason: lienDArme.reason, ...(lienDArme.detail ? { detail: lienDArme.detail } : {}) };
  // V4-195 (Lenteur) : un sort à composante somatique d'un lanceur ralenti échoue sur un d100 du serveur (25 %) : l'action
  // (son coût du tour) est perdue, pas l'emplacement ; rien d'autre ne se joue. Le compte du tour le note : relancer
  // le sort ce tour-ci est signalé hors budget (ADR 0029). Aucune lecture de plus (le bloc du sort est déjà lu).
  // Un sort de réaction joué par sa fenêtre (`skipBudget`) le lance aussi : la réaction, déjà comptée par la fenêtre, est perdue.
  const echecGestuel = params.spell && !params.enchainee && !sansComposantes ? (ctx.sheet.spellFailureSomatic ?? 0) : 0;
  const lanceDuSort = echecGestuel > 0 ? zSpellCastingBlockData.safeParse(resolved?.blocksByType.get("spell_casting")).data : undefined;
  const composantesDuSort = lanceDuSort?.components ?? [];
  // V4-197 (Sorts psychiques) : un Enchantement ou une Illusion de la liste se lance sans composante somatique.
  const sansGeste = lanceDuSort !== undefined && sansComposantesVS(ctx.sheet.features, { classLists: lanceDuSort.classes ?? [], school: lanceDuSort.school ?? null });
  if (echecGestuel > 0 && !sansGeste && composantesDuSort.includes("S") && serverRng.nextInt(100) < echecGestuel) {
    const perdu = params.skipBudget ? null : await spendTurnBudgetFor(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, kind: activation.cost.action, attacksPerAction: ctx.sheet.attacksPerAction, callerIsGm: params.callerIsGm, callerId: params.callerId });
    return {
      ok: true,
      sortEchoue: true,
      targets: [],
      changes: [
        `${ctx.entityName} lance ${activation.label.fr ?? params.ruleKey}, mais ses gestes trop lents le font échouer (${echecGestuel} % de chances) : ${params.skipBudget ? "la réaction" : "l'action"} est perdue, pas l'emplacement.`,
        ...(perdu?.interdit ? [`Interdit par son état (${perdu.interdit}) : le MJ tranche.`] : perdu?.over ? ["Budget du tour dépassé : le MJ tranche."] : []),
      ],
      applied: [],
      used: (await getEntityRuntimeState(supabase, params.entityId, params.campaignId)).resources,
      overBudget: perdu?.over ?? false,
    };
  }
  const variantId = params.variantId ?? varianteSelonLesDegats(activation, params.typeDesDegats);
  const variant = variantId ? activation.variants?.find((v) => v.id === variantId) : undefined;
  const effectNodes = variant ? variant.effects : activation.effects;

  const campaign = await getCampaign(supabase, params.campaignId);
  if (!campaign) return { ok: false, reason: "not_found" };

  // V4-122 : la forme choisie (Appel de familier) : une forme listée, ou une créature que sa fiche admet
  // (« une autre bête de FP 0 ») ; la liste d'effets convoque alors celle-là. Sans choix : la forme par défaut.
  // V4-167 (ADR 0164) : la forme de la Forme sauvage, une Bête permise à ce niveau de Druide (FP, vol), parmi les formes connues.
  const transformeEnBete = params.creature !== undefined && choixDesEffets(effectNodes) === null && effectNodes.some((e) => e.action === "transform");
  if (params.creature !== undefined && transformeEnBete) {
    const fiche = await resolveEntryBlocksInRuleset(supabase, ctx.rulesetId, params.creature);
    const stat = zStatBlockBlockData.safeParse(fiche?.blocksByType.get("stat_block"));
    const niveau = ctx.characterData.classes.find((c) => c.class.kind === "rule" && c.class.key === "druid")?.level ?? 0;
    const connues = (ctx.characterData.choices[CHOIX_FORMES_CONNUES] as string[] | undefined) ?? [];
    if (!stat.success) return { ok: false, reason: "creature_not_allowed", detail: params.creature };
    const permise = formeSauvagePermise(natureDeForme(stat.data), niveau, ctx.sheet.wildShapeCrMax);
    if (!permise.ok || !formeConnue(connues, params.creature, niveau)) return { ok: false, reason: "creature_not_allowed", detail: permise.ok ? "unknown_form" : permise.reason };
    const cle = params.creature;
    const choisie: Activation = variant
      ? { ...activation, variants: (activation.variants ?? []).map((v) => (v.id === variant.id ? { ...v, effects: avecLaFormeChoisie(v.effects, cle) } : v)) }
      : { ...activation, effects: avecLaFormeChoisie(activation.effects, cle) };
    block = { ...block, activations: block.activations.map((a) => (a.id === activation.id ? choisie : a)) };
  } else if (params.creature !== undefined) {
    const choix = choixDesEffets(effectNodes);
    if (!choix) return { ok: false, reason: "creature_not_allowed", detail: params.creature };
    let nature: NatureDeCreature | null = null;
    if (!choix.keys.includes(params.creature)) {
      const fiche = await resolveEntryBlocksInRuleset(supabase, ctx.rulesetId, params.creature);
      const stat = zStatBlockBlockData.safeParse(fiche?.blocksByType.get("stat_block"));
      nature = stat.success ? { creature_type: stat.data.creature_type, challenge_rating: stat.data.challenge_rating } : null;
    }
    if (!creatureAdmise(choix, params.creature, nature)) return { ok: false, reason: "creature_not_allowed", detail: params.creature };
    const cle = params.creature;
    const choisie: Activation = variant
      ? { ...activation, variants: (activation.variants ?? []).map((v) => (v.id === variant.id ? { ...v, effects: avecLaCreatureChoisie(v.effects, cle) } : v)) }
      : { ...activation, effects: avecLaCreatureChoisie(activation.effects, cle) };
    block = { ...block, activations: block.activations.map((a) => (a.id === activation.id ? choisie : a)) };
  }

  // Le combat en cours : seulement s'il y a des cibles à y lire.
  let combatId: string | null = null;
  let combatRow: CombatRow | null = null;
  let participants: CombatParticipantRow[] = [];
  let round: number | null = null;
  let currentTurn: string | null = null;
  const deZone = activation.targets.kind === "area" && activation.targets.area !== undefined;
  // V4-108 : des créatures épargnées se lisent dans le combat, même quand le sort vise son lanceur (Esprits gardiens).
  if (params.targetParticipantIds.length > 0 || deZone || (params.sparedParticipantIds?.length ?? 0) > 0) {
    const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
    if (!combat || combat.status !== "running") return { ok: false, reason: "no_combat" };
    combatId = combat.id;
    combatRow = combat;
    round = combat.round;
    // V3.1-107 (ADR 0069) : un joueur ne lit pas les participants ; le moteur les lit par une demande signée.
    participants = params.callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
    const enCours = orderParticipants(participants)[combat.turn_index];
    currentTurn = enCours ? (enCours.entity_id === params.entityId ? params.entityId : `participant:${enCours.id}`) : null;
  }
  const absente = params.targetParticipantIds.find((id) => !participants.some((p) => p.id === id));
  if (absente) return { ok: false, reason: "target_not_found", detail: absente };
  const objet = participants.find((p) => params.targetParticipantIds.includes(p.id) && estObjetDeSort(p));
  if (objet) return { ok: false, reason: "untargetable", detail: objet.label };

  // V3.1-169 (ADR 0077) : le plan. Une zone calcule ses cibles ; une portée se vérifie quand les deux sont posés.
  const posDe = (p: CombatParticipantRow | undefined) => (p && p.pos_x !== null && p.pos_y !== null ? { x: Number(p.pos_x), y: Number(p.pos_y) } : null);
  const lanceur = participants.find((p) => p.entity_id === params.entityId);
  // V4-197 (Foulée des fées) : l'option qui suit une téléportation (`after_teleport`). Sur un plan, la place de départ
  // notée à la téléportation est exigée (elle sera consommée) ; sans plan, rien ne se mesure : le MJ tranche.
  let departLu: { ligneId: string; combat: CombatRow } | null = null;
  let depart: { x: number; y: number } | null = null;
  /** V4-197 : sans plan, la téléportation notée dans l'état de jeu (`teleport:<règle>`), à remettre à zéro. */
  let teleportSansPlan: string | null = null;
  if (activation.after_teleport) {
    const combatTp = combatRow ?? (await getActiveCombatForCampaign(supabase, params.campaignId));
    const enCombat = combatTp && combatTp.status === "running" ? combatTp : null;
    const lignesTp = !enCombat ? [] : combatRow ? participants : params.callerIsGm ? await listCombatParticipants(supabase, enCombat.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: enCombat.id });
    const moiTp = lignesTp.find((p) => p.entity_id === params.entityId);
    if (enCombat && moiTp && posDe(moiTp)) {
      depart = departDisponible(turnUsageOf(moiTp.turn_usage).once, { round: enCombat.round, regles: activation.after_teleport.rules });
      if (!depart) return { ok: false, reason: "no_teleport" };
      departLu = { ligneId: moiTp.id, combat: enCombat };
    } else {
      const etatTp = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
      teleportSansPlan = teleportHorsCombatRecent(etatTp.resources, { regles: activation.after_teleport.rules, minute: Math.floor(Date.now() / 60000) });
      if (!teleportSansPlan) return { ok: false, reason: "no_teleport" };
    }
  }
  // V4-167 (Fureur élémentaire améliorée) : un sort mineur (sans emplacement) d'au moins 3 m porte plus loin.
  const porteeDeBase = activation.targets.range?.value;
  const porteeDuMineur = porteeDeBase !== undefined && params.spell && !activation.cost.slot ? porteeDuSortMineur(porteeDeBase, ctx.sheet.cantripRangeBonusM) : porteeDeBase;
  // V4-197 (Illusions améliorées) : un sort de l'école que la fiche allonge porte plus loin (3 m ou plus).
  const ecoleDuSort = params.spell ? (zSpellCastingBlockData.safeParse(resolved?.blocksByType.get("spell_casting")).data?.school ?? null) : null;
  const portee = porteeDuMineur !== undefined ? porteeAllongee(porteeDuMineur, bonusDePorteeDeLEcole(ctx.sheet.features, ecoleDuSort, params.ruleKey)) : porteeDuMineur;
  // V4-107 : « une créature à 1,50 m de l'arme » — la portée se mesure depuis l'objet que le sort a posé.
  const objetDuSort = activation.targets.range?.from === "spell_object" && lanceur ? objetDeSortDe(participants, lanceur.id, params.ruleKey) : null;
  const origine = objetDuSort ?? lanceur;
  // V4-197 (Invocation de réplique) : un sort peut partir de la réplique du lanceur. La portée et une zone posée en un
  // point se mesurent depuis le lanceur ou depuis elle, au plus favorable ; une zone qui part du lanceur (cône, ligne)
  // part d'elle quand la pose le demande (`area.origin`, esquisse A : les pastilles « Depuis »).
  const replique = params.spell && lanceur ? reglesDOrigine(ctx.activeEffects).map((cle) => objetDeSortDe(participants, lanceur.id, cle)).find((o) => o && posDe(o)) ?? null : null;
  const avertissements: string[] = [];
  let cibles: string[] = [...params.targetParticipantIds];
  // V4-197 (Bouffée de Sorcellerie sauvage) : « une créature au hasard » — en combat, le serveur la tire parmi les
  // créatures debout à portée, le lanceur compris ; hors combat, personne d'autre n'est là : la règle vise le lanceur.
  if (activation.targets.random && combatId !== null) {
    const candidates = participants.filter((p) => !estObjetDeSort(p) && (p.hp_current ?? 1) > 0 && (portee === undefined || rangeCheck(posDe(origine), posDe(p), portee) !== "out_of_range"));
    const tiree = cibleAuHasard(candidates, serverRng);
    cibles = tiree ? [tiree.id] : [];
    if (tiree) avertissements.push(`Le hasard désigne ${tiree.label}.`);
  }
  if (deZone && activation.targets.area) {
    const zoneDepuis = (depuis: CombatParticipantRow | undefined) =>
      areaTargets({
        area: activation.targets.area!,
        // V4-197 (Foulée provocatrice) : « l'espace que vous venez de quitter » : la zone part de la place de départ.
        caster: { id: depuis?.id ?? lanceur?.id ?? "", pos: activation.targets.area!.from_departure && depart && depuis === lanceur ? depart : posDe(depuis) },
        ...(params.area?.point ? { point: params.area.point } : {}),
        ...(params.area?.aim ? { aim: params.area.aim } : {}),
        ...(portee !== undefined ? { range: portee } : {}),
        others: participants.filter((p) => !estObjetDeSort(p)).map((p) => ({ id: p.id, pos: posDe(p) })),
      });
    const depuisLeLanceur = zoneDepuis(activation.targets.area.origin === "self" && params.area?.origin === "own_object" && replique ? replique : lanceur);
    const zone = !depuisLeLanceur.ok && depuisLeLanceur.reason === "out_of_range" && replique && activation.targets.area.origin !== "self" ? zoneDepuis(replique) : depuisLeLanceur;
    // V4-171 : sans plan (moins de deux jetons posés), les cibles nommées passent, comme une portée non vérifiée (le solo sans plan, Renvoi des morts-vivants).
    const sansPlan = !zone.ok && zone.reason === "no_position" && params.targetParticipantIds.length > 0 && participants.filter((p) => posDe(p)).length < 2;
    // V4-167 (Aval de la terre) : « les créatures que vous choisissez dans la zone » : la joueuse aussi garde celles qu'elle veut.
    const choisies = params.callerIsGm || activation.targets.area.chosen === true;
    if (!zone.ok) {
      if (!sansPlan) return { ok: false, reason: zone.reason === "out_of_range" ? "out_of_range" : "area_unplaced", detail: zone.reason };
      avertissements.push("Personne n'est posé sur le plan : la zone n'est pas mesurée, le MJ tranche.");
    } else if (choisies && params.targetParticipantIds.length > 0) {
      const hors = params.targetParticipantIds.find((id) => !zone.ids.includes(id));
      if (hors) return { ok: false, reason: "target_out_of_area", detail: hors };
    } else {
      cibles = zone.ids;
    }
  } else if (activation.targets.range?.from === "spell_object" && !objetDuSort && cibles.length > 0) {
    avertissements.push("L'objet du sort n'est pas sur le plan : portée non vérifiée, le MJ tranche.");
  } else if (portee !== undefined && cibles.length > 0) {
    for (const id of cibles) {
      const cible = participants.find((p) => p.id === id);
      const direct = rangeCheck(posDe(origine), posDe(cible), portee);
      const verdict = direct === "out_of_range" && replique && !objetDuSort ? rangeCheck(posDe(replique), posDe(cible), portee) : direct;
      if (verdict === "out_of_range") return { ok: false, reason: "out_of_range", detail: cible?.label ?? id };
      // Sans plan (moins de deux jetons posés), rien à dire : la table joue comme avant.
      if (verdict === "unverified" && participants.filter((p) => posDe(p)).length >= 2) avertissements.push(`Portée non vérifiée pour ${cible?.label ?? id} : le MJ tranche.`);
    }
  }

  const pcEntityIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  if (params.ruleKey === SORCERY_INCARNATE) {
    const maxInnee = ctx.sheet.resources.find((r) => r.key === "innate-sorcery")?.max ?? 0;
    if (!incarneePermise({ usagesInnee: state.resources["innate-sorcery"] ?? 0, maxInnee })) return { ok: false, reason: "innate_uses_left" };
  }

  // V3.1-181 (ADR 0078) : « une créature que vous voyez » — une cible non vue est refusée (rien n'est lu dans le cas courant).
  if (activation.targets.must_see && combatRow && lanceur && !deZone) {
    for (const id of cibles) {
      const cible = participants.find((p) => p.id === id);
      if (!cible || cible.id === lanceur.id) continue;
      const vue = await attackSightFor(supabase, { combat: combatRow, rows: participants, attacker: lanceur, target: cible, campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale, pcEntityIds, loaded: [ctx], callerIsGm: params.callerIsGm });
      if (vue.attackerSees === "unseen") return { ok: false, reason: "target_unseen", detail: cible.label };
    }
  }

  // V4-195 (Sanctuaire) : viser d'un jet d'attaque ou d'un sort qui inflige des dégâts le porteur d'une garde : le JS de celui
  // qui active d'abord (sa fiche, d20 du serveur, DD figé à la pose) ; raté, cette cible sort de l'activation (elle part
  // quand même, sans elle). Une zone n'est pas concernée. Coût (QUOTAS) : une lecture des effets du combat par telle activation.
  if (combatId !== null && !deZone && cibles.length > 0 && (faitUneAttaque(effectNodes) || JSON.stringify(effectNodes).includes('"action":"deal_damage"'))) {
    const effetsGardes = await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId, participants, pcEntityIds, callerIsGm: params.callerIsGm });
    const retenues = new Set<string>();
    // Couteau de glace : les cibles après la première ne sont prises que par l'explosion (une zone), pas visées.
    const explose = effectNodes.some((e) => e.action === "saving_throw" && e.splash_m !== undefined);
    for (const id of explose ? cibles.slice(0, 1) : cibles) {
      const cible = participants.find((p) => p.id === id);
      if (!cible || cible.id === lanceur?.id) continue;
      const porteurVise = porteurDeLaLigne(cible, pcEntityIds);
      const protection = effetsGardes.find((e) => e.bearer === porteurVise && e.garde);
      if (!protection?.garde) continue;
      const g = protection.garde;
      const jet = resoudreJetPnj(ctx.sheet.savingThrows[g.ability].mod, g.dc, serverRng);
      const lu = `sauvegarde de ${ABILITY_LABELS[g.ability]} : ${jet.total} (dé : ${jet.naturel}) contre DD ${g.dc}`;
      if (jet.reussi) avertissements.push(`${ctx.entityName} passe outre ${protection.label} de ${cible.label} (${lu}).`);
      else {
        retenues.add(id);
        avertissements.push(`${ctx.entityName} ne peut se résoudre à viser ${cible.label} (${protection.label}, ${lu}).`);
      }
    }
    // Sa cible retenue, l'explosion de Couteau de glace ne part pas non plus : ses voisines ne deviennent pas la cible.
    if (retenues.size > 0) cibles = explose ? [] : cibles.filter((id) => !retenues.has(id));
    // Plus aucune cible : refusé sans rien dépenser ; la règle laisse choisir une autre cible (sinon l'attaque ou le sort est perdu).
    if (cibles.length === 0) return { ok: false, reason: "target_warded", detail: avertissements.filter((a) => a.includes("ne peut se résoudre")).join(" ") };
  }

  // Les nombres de celui qui active : ce que ses formules lisent.
  const sheet = ctx.sheet;
  // V4-197 (Égide arcanique) : l'emplacement au choix qu'une aptitude dépense (`any_slot`), le plus bas qui reste sans choix.
  const auChoix = activation.cost.any_slot && !params.spell
    ? emplacementsOfferts({ base: activation.cost.any_slot.min_level, totaux: sheet.spellcasting?.slots ?? {}, depenses: state.spell_slots_used, pacte: sheet.spellcasting?.pactSlots ?? null, pacteDepense: state.pact_slots_used })
    : null;
  const emplacementAuChoix = auChoix ? (params.emplacement !== undefined ? auChoix.find((o) => o.niveau === params.emplacement) : auChoix[0]) : undefined;
  if (auChoix && !emplacementAuChoix) return { ok: false, reason: "no_slot_available" };
  // V4-197 : la suite d'un sort lit le niveau de son emplacement, borné au plus haut que la fiche connaisse.
  const plusHautNiveau = Math.max(0, ...Object.keys(sheet.spellcasting?.slots ?? {}).map(Number), sheet.spellcasting?.pactSlots?.slotLevel ?? 0);
  const niveauDeLaSuite = params.apresUnSort && activation.trigger?.on === "spell_cast" ? Math.min(params.apresUnSort.niveau, plusHautNiveau) : undefined;
  const actorNumbers = jeton ? withTokenValues(actorNumbersFor(ctx, params.ruleKey), jeton.values) : actorNumbersFor(ctx, params.ruleKey);
  // V4-197 (Briseur de sorts) : un sort lancé ici lit `spell_mod` comme au lancer de l'outil de dés (le test de
  // Dissipation de la magie), la maîtrise en plus pour le sort marqué.
  if (params.spell && sheet.spellcasting) {
    actorNumbers[SPELL_MOD_REF] = sheet.abilities[sheet.spellcasting.ability].mod + maitriseAuTestDuSort(sheet.features.flatMap((f) => f.modifiers), params.ruleKey, sheet.proficiencyBonus);
  }
  // V4-125 (Visée appliquée) : « seulement si vous ne vous êtes pas déplacé ce tour » — lu seulement quand la condition le demande.
  if (JSON.stringify(activation.requires ?? null).includes('"turn.moved"')) {
    actorNumbers["turn.moved"] = await metresParcourusCeTour(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, callerIsGm: params.callerIsGm });
  }
  // V4-133 (Entrechats dimensionnels) : « aussitôt après avoir effectué l'action Attaque ou Magie » — l'une ou l'autre datée de
  // son tour ; hors combat, il n'y a pas de tour : permis.
  if (JSON.stringify(activation.requires ?? null).includes('"turn.attack_or_magic"')) {
    const fait = await faitCeTour(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, cles: [ONCE_PREMIERE_ATTAQUE, ONCE_MAGIE], callerIsGm: params.callerIsGm });
    actorNumbers["turn.attack_or_magic"] = fait === false ? 0 : 1;
  }
  // V4-197 (Châtiment d'exaltation) : « immédiatement après avoir lancé Châtiment divin » — la règle jouée pendant son tour.
  if (activation.after_rule) {
    const apres = await faitCeTour(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, cles: activation.after_rule.map(onceApresLaRegle), callerIsGm: params.callerIsGm });
    if (apres === false) return { ok: false, reason: "requires_not_met" };
  }
  // V4-197 (Main guérisseuse) : à la place d'une frappe du Déluge de coups ; pas encore ouvert ce tour, il s'ouvre d'abord
  // (son activation paie l'action Bonus et le point de Credo), toutes ses frappes comptées, puis celle-ci en est retirée.
  if (activation.uses_flurry_strike) {
    const lu = await usagesDuTour(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, callerIsGm: params.callerIsGm });
    if (!lu) return { ok: false, reason: "requires_not_met" };
    const ouvert = (lu.once[ONCE_DELUGE] ?? "").startsWith(`${lu.stamp}|`);
    if (ouvert && frappesRestantes(lu.once, lu.stamp) <= 0) return { ok: false, reason: "requires_not_met" };
    if (!ouvert) {
      const deluge = await activateFeature(supabase, {
        entityId: params.entityId,
        campaignId: params.campaignId,
        ruleKey: CREDO,
        activationId: "flurry-of-blows",
        variantId: null,
        targetParticipantIds: [],
        callerId: params.callerId,
        callerIsGm: params.callerIsGm,
        locale: params.locale,
      });
      if (!deluge.ok) return deluge;
      const total = frappesDuDeluge(ctx.sheet.features.map((f) => f.key));
      await reecrireLesUsagesDuTour(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, callerIsGm: params.callerIsGm }, (once, stamp) => ouvrirLeDeluge(once, stamp, total));
    }
  }
  // V4-197 (Vœu d'hostilité) : « lorsque vous entreprenez l'action Attaque » — prise ou encore possible ce tour ; hors combat, permis.
  if (JSON.stringify(activation.requires ?? null).includes('"turn.attack_action"')) {
    const prise = await actionAttaqueCeTour(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, callerIsGm: params.callerIsGm });
    actorNumbers["turn.attack_action"] = prise === false ? 0 : 1;
  }
  // V4-171 (Incantation puissante améliorée) : « lorsque vous lancez un sort mineur de Clerc et infligez des dégâts » — daté du tour
  // par le lancer (`apresSortMineurDeClerc`) ; hors combat, il n'y a pas de tour : permis.
  if (JSON.stringify(activation.requires ?? null).includes('"turn.cantrip_damage"')) {
    const fait = await faitCeTour(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, cles: [ONCE_SORT_MINEUR_BLESSANT], callerIsGm: params.callerIsGm });
    actorNumbers["turn.cantrip_damage"] = fait === false ? 0 : 1;
  }
  // V4-172 (Foulée preste) : « aussitôt après une autre action Bonus » — l'action Bonus de son tour déjà dépensée ; hors combat, permis.
  if (JSON.stringify(activation.requires ?? null).includes('"turn.bonus_spent"')) {
    const prise = await actionBonusPriseCeTour(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, callerIsGm: params.callerIsGm });
    actorNumbers["turn.bonus_spent"] = prise === false ? 0 : 1;
  }
  // V4-133 (Fusion avec l'ombre) : « dans une zone de Lumière faible ou de Ténèbres » — la lumière à sa place sur le plan du combat
  // (l'ambiante, éclaircie par les lumières portées), sinon celle de la scène (solo hors combat).
  if (JSON.stringify(activation.requires ?? null).includes('"scene.shadow"')) {
    const actif = combatRow ?? (await getActiveCombatForCampaign(supabase, params.campaignId));
    const combat = actif && actif.status === "running" ? actif : null;
    const lignes = !combat || combatRow ? participants : params.callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
    const ligne = lignes.find((p) => p.entity_id === params.entityId);
    const lumiere = combat
      ? ligne
        ? await lumiereEnPlace(supabase, { combat, rows: lignes, who: ligne, campaignId: params.campaignId, locale: params.locale, loaded: [ctx], regne: true })
        : lightingOf(combat)
      : ((await getSceneState(supabase, params.campaignId))?.lighting ?? "bright");
    actorNumbers["scene.shadow"] = lumiere === "bright" ? 0 : 1;
  }
  // V4-197 (Réalité chimérique) : « pendant que le sort est en cours » — le sort à concentration en cours, d'un niveau 1 ou
  // plus, et ses écoles (`concentration.school.<école>`, 1 ou 0) ; lu seulement quand la condition le demande (une lecture).
  if (JSON.stringify(activation.requires ?? null).includes('"concentration.school.')) {
    const tenu = state.concentration?.spell_key ? await resolveEntryBlocksInRuleset(supabase, ctx.rulesetId, state.concentration.spell_key) : null;
    const lance = zSpellCastingBlockData.safeParse(tenu?.blocksByType.get("spell_casting")).data;
    const ecoles = lance && lance.level > 0 ? ecolesDuSort(sheet.features, state.concentration?.spell_key, lance.school) : [];
    for (const m of JSON.stringify(activation.requires).matchAll(/"concentration\.school\.([a-z]+)"/g)) actorNumbers[`concentration.school.${m[1]}`] = ecoles.includes(m[1]!) ? 1 : 0;
  }
  // V4-167 (Regain sauvage) : « si vous n'avez plus d'utilisations de Forme sauvage » — ce qui reste d'une ressource, lu seulement quand la condition le demande.
  for (const m of JSON.stringify(activation.requires ?? null).matchAll(/"resource\.([a-z0-9_-]+)\.(left|max)"/g)) {
    const r = sheet.resources.find((x) => x.key === m[1]);
    // V4-172 (Métabolisme surnaturel) : le maximum aussi, pour « des points de Credo dépensés ».
    actorNumbers[`resource.${m[1]}.${m[2]}`] = !r ? 0 : m[2] === "max" ? r.max : Math.max(0, r.max - (state.resources[r.key] ?? 0));
  }
  // V4-137 (Buveuse de vie) : la clé réservée `hit_die` dépense un dé de vie, le plus gros qui reste ; les formules lisent ses faces.
  const deDeVie = activation.cost.resources.some((r) => r.key === CLE_DE_DE_VIE) ? deDeVieADepenser({ ...ctx.hitDiceTotals, ...state.hit_dice }) : null;
  if (deDeVie) actorNumbers["hit_die.faces"] = deDeVie.faces;
  const actors: Record<string, TriggerActorState> = {
    // V4-197 : ses effets qui durent, déjà lus (`requires bears_effect` : une activation offerte tant qu'un effet dure).
    [params.entityId]: { conditions: [...state.conditions], features: clesDesAptitudes(sheet.features), numbers: params.nombresDuJet ? { ...actorNumbers, ...params.nombresDuJet } : actorNumbers, marks: ctx.activeEffects.map((e) => ({ effect: e.effectId, source: e.source })) },
  };
  const abilities = savedAbilities(effectNodes);
  // V4-193 (Frappe piégeuse) : une sauvegarde dont l'Avantage dépend de la taille ; la taille de la cible n'est lue qu'alors.
  const selonLaTaille = JSON.stringify(effectNodes).includes('"advantage_if_size_at_least"');
  const attaque = faitUneAttaque(effectNodes);
  // V4-197 (Adversité diminuée) : une option de Conduit divin à sauvegarde, et des règles du lanceur qui la changent.
  const reglesDuConduit = sheet.features.flatMap((f) => f.forcedSaveFailures ?? []).filter((r) => r.channel_divinity);
  const duConduit = abilities.length > 0 && reglesDuConduit.length > 0 && activation.cost.resources.some((r) => r.key === "channel-divinity");
  const dansLAura = duConduit
    ? await aurasDeLaLanceusePourSauvegardes(supabase, { campaignId: params.campaignId, regles: reglesDuConduit, ctx, lanceuse: lanceur, cibles: participants.filter((p) => cibles.includes(p.id)), pcEntityIds })
    : new Map<string, string[]>();
  // V4-195 (Agrandissement/rapetissement) : en combat, une cible de l'autre camp que celui qui active ne consent pas.
  const ligneDeLActeur = participants.find((x) => x.entity_id === params.entityId) ?? null;
  // V4-195 (Lueur d'espoir) : un soin donne le maximum à la cible qui porte `heal.received_max` ; les effets du combat ne
  // se lisent que pour une activation qui soigne une ligne du combat (une lecture).
  const soigneUneLigne = combatId !== null && cibles.length > 0 && JSON.stringify(effectNodes).includes('"action":"heal"');
  const soinsAuMax = soigneUneLigne
    ? new Set(
        (await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combatId!, participants, pcEntityIds, callerIsGm: params.callerIsGm }))
          .filter((e) => e.modifiers.some((m) => m.target === "heal.received_max"))
          .map((e) => e.bearer),
      )
    : new Set<string>();
  // V4-247 (Trait ensorcelé) : une activation réservée à la cible qui porte une marque (`requires` sur `target`) lit les
  // marques des cibles. Coût (QUOTAS) : une lecture des effets du combat, seulement pour une telle activation.
  const marquesDesCibles =
    combatId !== null && cibles.length > 0 && JSON.stringify(activation.requires ?? null).includes('"who":"target"')
      ? await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId, participants, pcEntityIds, callerIsGm: params.callerIsGm })
      : null;
  for (const id of cibles) {
    const p = participants.find((x) => x.id === id)!;
    const isPc = p.entity_id !== null && pcEntityIds.has(p.entity_id);
    // V4-171 (Survivance) : ses PV, pour « jamais au-delà de la moitié » ; inconnus sur la ligne, le profil les complète plus bas.
    const numbers: Record<string, number> = p.hp_current !== null && p.hp_max !== null ? { "hp.current": p.hp_current, "hp.max": p.hp_max, "hp.temp": p.temp_hp } : {};
    if (selonLaTaille) {
      const taille = (await targetProfileFor(supabase, { target: p, isPc, campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale })).size;
      if (taille) numbers["size"] = (TAILLES as readonly string[]).indexOf(taille);
    }
    // V4-132 (SRD 5.1) : un jet d'attaque se tranche contre la CA de la ligne ; inconnue, il reste sans verdict.
    if (attaque && p.ac !== null) numbers["ac"] = p.ac;
    if (soinsAuMax.has(porteurDeLaLigne(p, pcEntityIds))) numbers["heal.received_max"] = 1;
    const saveDice: Record<string, BonusDie[]> = {};
    for (const ability of abilities) {
      const found = await targetSaveBonus(supabase, { target: p, isPc, ability, campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale });
      numbers[`save.${ability}`] = found.bonus;
      // V3.1-156 (ADR 0074) : un PJ béni lance son 1d4 avec sa sauvegarde.
      if (found.dice.length > 0) saveDice[ability] = found.dice;
    }
    const etatsDeLaCible = Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : [];
    const issueDuConduit = duConduit
      ? saveRuleOutcome(reglesDuConduit, {
          spellKey: params.activationId,
          casterId: params.entityId,
          targetConditions: etatsDeLaCible.map((key) => ({ key, sourceId: null })),
          casterConditions: [...state.conditions],
          casterEffects: ctx.activeEffects.map((e) => e.effectId),
          withinAurasOf: dansLAura.get(id) ?? [],
          channelDivinity: true,
        })
      : null;
    actors[`participant:${id}`] = {
      conditions: etatsDeLaCible,
      features: [],
      numbers,
      saveDice,
      ...(issueDuConduit ? { saveOutcomes: Object.fromEntries(abilities.flatMap((a) => [[a, issueDuConduit], [a.toUpperCase(), issueDuConduit]])) } : {}),
      ...(ligneDeLActeur && p.id !== ligneDeLActeur.id && p.is_ally !== ligneDeLActeur.is_ally ? { unwilling: true } : {}),
      ...(marquesDesCibles
        ? { marks: marquesDesCibles.filter((e) => e.bearer === porteurDeLaLigne(p, pcEntityIds)).map((e) => ({ effect: e.effectId, source: e.source })) }
        : {}),
    };
  }
  const sceneCtx: TriggerContext = { actors, ...(tablesGardees ? { tableChoices: tablesGardees } : {}) };
  let epargnees: string[] | undefined;
  if (params.sparedParticipantIds) {
    const inconnue = params.sparedParticipantIds.find((id) => !participants.some((x) => x.id === id));
    if (inconnue) return { ok: false, reason: "target_not_found", detail: inconnue };
    epargnees = params.sparedParticipantIds.map((id) => porteurDeLaLigne(participants.find((x) => x.id === id)!, pcEntityIds));
  }
  // V4-107 (B3) : le filtre de l'activation (type, taille, blessée…) lit le profil de chaque cible ; seulement s'il y en a un.
  const profiles: Record<string, TargetProfile> = {};
  // V4-191 : les dégâts qui épargnent un type (Traversée des enfers) lisent aussi ce profil.
  if (activation.targets.filter || aDesDegatsEpargnes(effectNodes)) {
    for (const id of cibles) {
      const p = participants.find((x) => x.id === id)!;
      const profil = await targetProfileFor(supabase, { target: p, isPc: p.entity_id !== null && pcEntityIds.has(p.entity_id), campaignId: params.campaignId, worldId: campaign.worldId, locale: params.locale });
      profiles[`participant:${id}`] = profil;
      const n = actors[`participant:${id}`]?.numbers;
      if (n && n["hp.current"] === undefined && profil.hp) Object.assign(n, { "hp.current": profil.hp.current, "hp.max": profil.hp.max });
    }
  }

  // V4-197 (Châtiment d'exaltation, esquisse A) : le jet d'abord, le partage ensuite ; en combat seulement.
  const partageChoisi = combatId !== null && effectNodes.some((e) => (e.action === "temp_hp" || e.action === "heal") && e.split === true && e.chosen === true);
  const partageDeSoins = effectNodes.some((e) => e.action === "heal" && e.split === true);
  const clePartage = `partage:${params.ruleKey}:${params.activationId}`;
  const totalGarde = partageChoisi ? await totalGardeCeTour(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, cle: clePartage, callerIsGm: params.callerIsGm }) : null;
  let partage: { total?: number; parts?: Record<string, number> } | undefined = totalGarde !== null ? { total: totalGarde } : undefined;
  const tirageSeul = partageChoisi && !params.partage?.parts;
  if (partageChoisi && params.partage?.parts) {
    if (totalGarde === null) return { ok: false, reason: "requires_not_met", detail: "partage_sans_tirage" };
    const etrangere = Object.keys(params.partage.parts).find((id) => !cibles.includes(id));
    if (etrangere) return { ok: false, reason: "unknown_target", detail: etrangere };
    const somme = Object.values(params.partage.parts).reduce((t, n) => t + Math.max(0, Math.floor(n)), 0);
    if (somme > totalGarde) return { ok: false, reason: "amount_out_of_range", detail: `${somme}/${totalGarde}` };
    partage = { total: totalGarde, parts: Object.fromEntries(Object.entries(params.partage.parts).map(([id, n]) => [`participant:${id}`, n])) };
  }
  const plan = planActivation({
    block,
    ...(partage ? { partage } : {}),
    activationId: params.activationId,
    variantId,
    actorId: params.entityId,
    // V3.1-185 : hors combat, personne à viser ; une aptitude qui vise une créature ou un allié s'applique à soi
    // (Imposition des mains : « qui peut être vous-même »). Viser un adversaire reste refusé (`no_target`).
    targetIds:
      viseSoiFauteDeCible(activation.targets, cibles.length, combatId !== null)
        ? [params.entityId]
        : cibles.map((id) => `participant:${id}`),
    ctx: sceneCtx,
    // V4-197 (Échappatoire brumeuse) : les usages gratuits des sorts accordés se dépensent comme des ressources.
    resources: [...sheet.resources, ...ressourcesDesLancersGratuits(sheet.grantedSpells), ...(deDeVie ? [{ key: CLE_DE_DE_VIE, max: deDeVie.restants }] : [])],
    used: state.resources,
    // Le budget d'action de la table n'est pas tenu en base : le moteur ne le paie pas ici (la boucle du solo le tient).
    budget: null,
    currentTurn,
    round,
    rng: serverRng,
    locale: params.locale,
    // V4-171 (Soins suprêmes) : les dés de soins au maximum.
    ...(sheet.healing.maxDice ? { maxHealDice: true } : {}),
    ...(params.spell ? { slotLevel: params.spell.slotLevel } : emplacementAuChoix ? { slotLevel: emplacementAuChoix.niveau } : niveauDeLaSuite !== undefined ? { slotLevel: niveauDeLaSuite } : {}),
    ...(params.amount !== undefined ? { amount: params.amount } : {}),
    ...(params.retraits && params.retraits.length > 0 ? { retraits: params.retraits } : {}),
    profiles,
    // V4-108 : les épargnées, en clés de porteur (l'entité d'un PJ, `participant:<id>` sinon), comme la zone les lit.
    ...(epargnees ? { spared: epargnees } : {}),
    // V4-167 (Sanctuaire de dame Nature) : la Résistance que donne la zone suit le terrain choisi par le lanceur.
    resoudreCible: (target: string) => resolveChoiceTarget(target, choixParRegle(ctx.characterData.choices, sheet.features)),
    ...((r) => (r ? { repartition: r } : {}))(
      params.repartition ??
        (params.phrase && cibles.length > 1 ? repartitionDeLaPhrase(params.phrase, cibles.map((id) => ({ id: `participant:${id}`, nom: participants.find((x) => x.id === id)?.label ?? "" }))) : null),
    ),
  });
  if (!plan.ok) return { ok: false, reason: plan.reason, ...(plan.detail ? { detail: plan.detail } : {}) };
  // V4-197 (Chaos maîtrisé) : deux dés tirés, l'un à garder : l'attente s'écrit sur le personnage ; le dé gardé l'efface.
  const choixDeTable = choixEnAttente(plan.plan.effects);
  const phrasesDuChoix: string[] = [];
  if (choixDeTable || tablesGardees) {
    await applyRuntimeStateChange(supabase, {
      entityId: params.entityId,
      campaignId: params.campaignId,
      patch: { table_choice: choixDeTable ? { rule_key: params.ruleKey, activation_id: found.id, label: choixDeTable.label, tirages: choixDeTable.tirages } : null },
      note: choixDeTable ? `${choixDeTable.label} : deux tirages, l'un à garder` : `${Object.keys(tablesGardees ?? {})[0] ?? params.ruleKey} : tirage gardé`,
      actor: params.callerIsGm ? "gm" : "player",
      actorUserId: params.callerId,
    });
    if (choixDeTable) {
      const [a, b] = choixDeTable.tirages;
      phrasesDuChoix.push(`${choixDeTable.label} : deux tirages, ${a.valeur} (${a.entree ?? "rien"}) ou ${b.valeur} (${b.entree ?? "rien"}) ; un seul est gardé.`);
    }
  }
  // V4-197 (esquisse A) : le jet seul — le total (gardé pour ce tour : le relire ne relance pas), rien de dépensé.
  if (tirageSeul) {
    const parCible = (id: string) => plan.plan.effects.reduce((t, e) => t + ((e.action === "temp_hp" || e.action === "heal") && e.who === `participant:${id}` ? e.amount : 0), 0);
    // V4-197 (Chevauchée mécanique) : le total tiré, même si une cible n'en prend pas tout (`up_to_missing`).
    const total = totalGarde ?? plan.plan.totalPartage ?? cibles.reduce((t, id) => t + parCible(id), 0);
    if (totalGarde === null) await garderUnTotalCeTour(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, cle: clePartage, total, callerIsGm: params.callerIsGm });
    return {
      ok: true,
      changes: [`${activation.label.fr ?? params.activationId} : ${total} points de vie${partageDeSoins ? "" : " temporaires"} à répartir.`],
      applied: [],
      used: { ...state.resources },
      overBudget: false,
      targets: [],
      partage: { total, parts: Object.fromEntries(cibles.map((id) => [id, parCible(id)])) },
    };
  }
  // V4-197 (Bénédiction du dieu de la guerre) : le sort lancé par l'aptitude se passe de concentration, sa durée bornée.
  if (params.spell?.sansConcentration) {
    for (const effet of plan.plan.applied) {
      effet.concentration = false;
      // « prend fin si vous subissez l'état Neutralisé ou mourez » : la fin que pose déjà Rempart de force.
      if (!effet.endsOn.some((f) => f.event === "source_incapacitated")) effet.endsOn = [...effet.endsOn, { event: "source_incapacitated" }];
      const borne = params.spell.maxRounds;
      if (borne !== undefined) effet.remainingRounds = effet.remainingRounds === null ? borne : Math.min(effet.remainingRounds, borne);
    }
  }
  // V4-146 : l'effet posé sur soi se lie à l'arme tenue (Arme sacrée), vérifiée avant toute écriture.
  if (params.armeLiee !== undefined) {
    const objet = ctx.inventoryData?.items.find((i) => i.id === params.armeLiee) as { equipped?: boolean; ref?: { kind: string; key?: string } } | undefined;
    const arme = objet?.ref?.kind === "rule" && objet.ref.key ? ctx.weaponByKey[objet.ref.key] : undefined;
    if (!objet || objet.equipped !== true || !arme || arme.isRanged) return { ok: false, reason: "weapon_not_held", detail: params.armeLiee };
    for (const effet of plan.plan.applied) if (effet.bearer === params.entityId) effet.item = `item:${params.armeLiee}`;
  } else {
    // V4-192 (Arme magique) : un effet « avec cette arme » sans arme désignée se lie à celle que le lanceur tient en main.
    // V4-195 (Crosse des druides) : un effet qui nomme ses armes (`held_weapon`) se lie au gourdin ou au bâton tenu.
    const armes = new Set(Object.keys(ctx.weaponByKey));
    for (const effet of plan.plan.applied) {
      if (effet.bearer !== params.entityId) continue;
      const arme = armeALier(effet, ctx.inventoryData?.items ?? [], armes);
      if (arme === null) return { ok: false, reason: "weapon_not_held" };
      if (arme !== undefined) effet.item = `item:${arme}`;
    }
  }
  // V4-247 (Liane avide : « Agrippée si elle est de taille G ou moins ») : un effet borné en taille (`bearer_max_size`) ne
  // prend pas sur une créature plus grande, lue sur sa fiche (inconnue, il prend). Coût : une lecture des fiches, seulement pour lui.
  const tropGrands: string[] = [];
  const bornes = new Map(block.durable_effects.flatMap((d) => (d.bearer_max_size ? [[d.id, d.bearer_max_size] as const] : [])));
  if (bornes.size > 0 && plan.plan.applied.some((a) => bornes.has(a.effectId))) {
    const entiteDe = (bearer: string) => (bearer.startsWith("participant:") ? (participants.find((l) => `participant:${l.id}` === bearer)?.entity_id ?? null) : bearer);
    const visees = [...new Set(plan.plan.applied.filter((a) => bornes.has(a.effectId)).flatMap((a) => entiteDe(a.bearer) ?? []))];
    const tailles = new Map(
      (await listBlocksByTypeForEntities(supabase, visees, "statblock")).map((b) => {
        const fiche = zStatblockBlockData.safeParse(b.data);
        return [b.entity_id, tailleDe(fiche.success ? fiche.data.size : null)] as const;
      }),
    );
    const gardes = plan.plan.applied.filter((a) => {
      const max = bornes.get(a.effectId);
      const entite = entiteDe(a.bearer);
      if (!max || !entite || !tropGrandPourEtreDeplace(tailles.get(entite) ?? null, max)) return true;
      tropGrands.push(`${participants.find((l) => `participant:${l.id}` === a.bearer || l.entity_id === a.bearer)?.label ?? "La cible"} : trop grande taille, ${a.label} ne prend pas.`);
      return false;
    });
    plan.plan.applied.splice(0, plan.plan.applied.length, ...gardes);
  }

  // V4-113 (brique C12) : se téléporter vers le point choisi, vérifié AVANT toute dépense (un refus ne coûte rien).
  const teleport = plan.plan.effects.find((e): e is Extract<ResolvedEffect, { action: "teleport" }> => e.action === "teleport" && e.who === params.entityId);
  const arrivees: { combat: CombatRow; ligne: CombatParticipantRow; vers: { x: number; y: number } }[] = [];
  const phrasesTeleport: string[] = [];
  /** V4-147 : ce que la fenêtre de la table annonce (poussées, téléportations dont la place se pose à la main). */
  const annonces: AnnonceDeDeplacement[] = [];
  const cause = activation.label[params.locale] ?? activation.label.fr ?? activation.id;
  /** V4-147 : la portée signée d'une téléportation sans point choisi, pour « Choisir sur le plan » (jeton sur le plan seulement). */
  const poseSignee = (combat: CombatRow | null, ligne: CombatParticipantRow | undefined, porteeM: number, decrit: boolean) =>
    combat && combat.status === "running" && ligne && posDe(ligne)
      ? { pose: { jeton: signerTeleport({ combatId: combat.id, participantId: ligne.id, entityId: params.entityId, porteeM, decrit, ...(ligne.entity_id === params.entityId ? { regle: params.ruleKey } : {}) }, cleDesJetons()), participantId: ligne.id, porteeM } }
      : {};
  /** V4-113 : un lieu décrit occupé (Porte dimensionnelle) — l'échec et ses dégâts de force, ajoutés aux effets immédiats. */
  const effetsDeTeleport: ResolvedEffect[] = [];
  // V4-113 (C12) : téléporter une AUTRE créature consentante — la place se pose à la main (le point choisi est celui de qui agit).
  for (const e of plan.plan.effects) {
    if (e.action !== "teleport" || e.who === params.entityId) continue;
    const nomAutre = participants.find((x) => `participant:${x.id}` === e.who)?.label ?? "la créature consentante";
    phrasesTeleport.push(`${nomAutre} se téléporte (${e.range_m} m au plus) : le MJ pose son jeton, sans mouvement ni attaque d'opportunité.`);
    if (campaign.mode !== "solo") annonces.push({ cause, cible: nomAutre, metres: e.range_m, sens: "teleporter", ...poseSignee(combatRow, participants.find((x) => `participant:${x.id}` === e.who), e.range_m, e.to === "described") });
  }
  if (teleport) {
    let combatTp = combatRow;
    let lignesTp = participants;
    if (!combatTp) {
      const actif = await getActiveCombatForCampaign(supabase, params.campaignId);
      if (actif && actif.status === "running") {
        combatTp = actif;
        lignesTp = params.callerIsGm ? await listCombatParticipants(supabase, actif.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: actif.id });
      }
    }
    const moi = lignesTp.find((p) => p.entity_id === params.entityId);
    const depuis = posDe(moi);
    // V4-247 (Portail arcanique) : on ne voit pas l'arrivée, on la traverse ; elle se tranche comme un lieu décrit.
    const parLePortail = teleport.to === "linked_object";
    const decrit = teleport.to === "described" || parLePortail;
    let destinationTp: { x: number; y: number } | undefined = params.destination;
    if (parLePortail && combatTp && moi && depuis) {
      const portails = lignesTp.flatMap((l) => {
        const q = estObjetDeSort(l) && l.summoned_by === moi.id && l.rule_key === params.ruleKey ? posDe(l) : null;
        return q ? [{ id: l.id, pos: q }] : [];
      });
      const autres = lignesTp.flatMap((l) => {
        const q = l.id === moi.id || estObjetDeSort(l) ? null : posDe(l);
        return q ? [q] : [];
      });
      const passage = passageDuPortail({ ici: depuis, portails, autres });
      if (!passage.ok) return { ok: false, reason: passage.raison === "pas_de_place" ? "teleport_occupied" : "teleport_too_far", detail: passage.raison };
      destinationTp = passage.vers;
    }
    // V4-197 (Esquive des ombres) : en solo, une téléportation enchaînée sur un jet (une réaction, sans phrase qui la
    // place) va loin des adversaires, sur une place libre vue du plan de la pièce ; sans plan, la place se dit au récit.
    const arriveeEnchaineeSolo = async (): Promise<{ x: number; y: number } | undefined> => {
      if (campaign.mode !== "solo" || !params.enchainee || !moi || !depuis || decrit) return undefined;
      const sceneTp = await getSceneState(supabase, params.campaignId);
      const pieceTp = sceneTp ? ((await planDeLaPiece(supabase, sceneTp))?.plan ?? null) : null;
      if (!pieceTp) return undefined;
      const at = positionsDuCombat(lignesTp);
      const menaces = lignesTp.filter((l) => l.id !== moi.id && l.is_ally !== moi.is_ally && (l.hp_current ?? 1) > 0).flatMap((l) => (at[l.id] ? [at[l.id]!] : []));
      return arriveeDansLaPiece({ plan: pieceTp, at, moiId: moi.id, porteeM: teleport.range_m, vise: { loinDe: menaces } }) ?? undefined;
    };
    // V4-197 (Troc du filou) : `own_object:<règle>`, l'échange se fait avec l'objet de sort que qui agit a posé par cette règle.
    const objetVise = teleport.swap_with?.startsWith(PREFIXE_PROPRE_OBJET) ? teleport.swap_with.slice(PREFIXE_PROPRE_OBJET.length) : null;
    const autreLigne = teleport.swap_with
      ? objetVise !== null
        ? moi
          ? objetDeSortDe(lignesTp, moi.id, objetVise)
          : null
        : (lignesTp.find((p) => `participant:${p.id}` === teleport.swap_with) ?? null)
      : null;
    // V4-197 (Vagabond des brumes) : la fiche du lanceur peut ajouter des compagnons à la téléportation de ce sort.
    const compagnons = Math.max(teleport.companions ?? 0, sheet.teleportCompanions?.[params.ruleKey] ?? 0);
    if (compagnons > 0) {
      const aM = (teleport.companions_within_m ?? 1.5).toLocaleString("fr-FR", { minimumFractionDigits: teleport.companions_within_m ? 0 : 2 });
      phrasesTeleport.push(`${ctx.entityName} peut emmener ${compagnons} créature${compagnons > 1 ? "s" : ""} consentante${compagnons > 1 ? "s" : ""} à ${aM} m : le MJ pose ${compagnons > 1 ? "leurs jetons" : "son jeton"} à ${aM} m au plus de l'arrivée.`);
    }
    if (teleport.swap_with && combatTp && moi && depuis) {
      // V4-113 (C12) : l'échange de places — l'autre créature à portée et vue ; chacun prend la place de l'autre.
      const la = posDe(autreLigne ?? undefined);
      if (!autreLigne || !la) return { ok: false, reason: "teleport_unseen" };
      const voit = await voitLePoint(supabase, { combat: combatTp, rows: lignesTp, who: moi, point: la, fiche: ctx, campaignId: params.campaignId, locale: params.locale });
      const refus = verifierEchange({ depuis, autre: la, porteeM: teleport.range_m, voit });
      if (refus) return { ok: false, reason: refus === "too_far" ? "teleport_too_far" : "teleport_unseen" };
      arrivees.push({ combat: combatTp, ligne: moi, vers: la }, { combat: combatTp, ligne: autreLigne, vers: depuis });
    } else if (!combatTp || !moi || !depuis) {
      // V4-197 (Foulée des fées) : sans place sur un plan, la téléportation se note dans l'état de jeu.
      await noterLaTeleportSansPlan(supabase, { entityId: params.entityId, campaignId: params.campaignId, regle: params.ruleKey, callerId: params.callerId, callerIsGm: params.callerIsGm });
      phrasesTeleport.push(`${ctx.entityName} se téléporte (${teleport.range_m} m au plus) : hors du plan, la place se dit au récit.`);
      if (campaign.mode !== "solo") annonces.push({ cause, cible: ctx.entityName, metres: teleport.range_m, sens: "teleporter" });
    } else if (!(destinationTp ??= await arriveeEnchaineeSolo())) {
      // V4-197 (Foulée des fées) : le jeton se posera à la main ; le départ se note dès maintenant.
      await noterLeDepart(supabase, { campaignId: params.campaignId, combat: combatTp, ligneId: moi.id, depuis, regle: params.ruleKey, callerIsGm: params.callerIsGm });
      phrasesTeleport.push(`${ctx.entityName} se téléporte (${teleport.range_m} m au plus) : point non choisi, le jeton se pose à la main, sans mouvement ni attaque d'opportunité.`);
      if (campaign.mode !== "solo") annonces.push({ cause, cible: ctx.entityName, metres: teleport.range_m, sens: "teleporter", ...poseSignee(combatTp, moi, teleport.range_m, decrit) });
    } else {
      // La lumière et les sens au point ; en solo, les murs du plan de la pièce aussi (la table n'a pas de murs sur son plan).
      const scene = campaign.mode === "solo" ? await getSceneState(supabase, params.campaignId) : null;
      const piece = scene ? ((await planDeLaPiece(supabase, scene))?.plan ?? null) : null;
      // V4-113 : un lieu décrit (Porte dimensionnelle) n'a pas à être vu.
      const voit =
        decrit ||
        ((piece ? vuDansLaPiece(piece, depuis, destinationTp) : true) &&
          (await voitLePoint(supabase, { combat: combatTp, rows: lignesTp, who: moi, point: destinationTp, fiche: ctx, campaignId: params.campaignId, locale: params.locale })));
      const autres = lignesTp.flatMap((p) => {
        const q = p.id === moi.id ? null : posDe(p);
        return q ? [q] : [];
      });
      const refus = verifierTeleportation({ depuis, vers: destinationTp, porteeM: teleport.range_m, autres, voit, decrit });
      // V4-197 (Foulée d'ombre) : l'arrivée dans la lumière que la règle demande, les zones de ténèbres comprises.
      if (!refus && teleport.to_lighting) {
        const lire = await lecteurDeLumiere(supabase, { combat: combatTp, rows: lignesTp, campaignId: params.campaignId, locale: params.locale, loaded: [ctx], callerIsGm: params.callerIsGm, regne: true });
        if (!teleport.to_lighting.includes(lire(destinationTp))) return { ok: false, reason: "teleport_unlit" };
      }
      const issue = refus === "occupied" ? issueDArriveeOccupee(decrit ? "described" : "seen") : null;
      if (issue?.degats) {
        // Arrivée occupée vers un lieu décrit : l'échec, et 4d6 de force (dés lancés ici, règle 8).
        let total = 0;
        for (let i = 0; i < 4; i++) total += serverRng.nextInt(6) + 1;
        effetsDeTeleport.push({ action: "deal_damage", who: params.entityId, amount: total, damage_type: issue.type ?? "force" });
        phrasesTeleport.push(`L'arrivée de ${ctx.entityName} est occupée : la téléportation échoue, ${total} dégâts de force (4d6).`);
      } else if (refus) return { ok: false, reason: refus === "too_far" ? "teleport_too_far" : refus === "occupied" ? "teleport_occupied" : "teleport_unseen" };
      else arrivees.push({ combat: combatTp, ligne: moi, vers: destinationTp });
    }
  }

  // V4-107 (D7) : déplacer un effet posé par ce personnage (la Marque du chasseur quand la cible tombe), vérifié AVANT toute écriture.
  const transferts: Extract<TransferResult, { ok: true }>[] = [];
  const demandes = plan.plan.effects.filter((e): e is Extract<ResolvedEffect, { action: "transfer_effect" }> => e.action === "transfer_effect");
  if (demandes.length > 0) {
    if (!combatRow) return { ok: false, reason: "no_combat" };
    let effets = (await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combatRow.id, participants, pcEntityIds, callerIsGm: params.callerIsGm })).filter((e) => e.ruleKey === params.ruleKey);
    for (const d of demandes) {
      const ligne = d.who.startsWith("participant:") ? participants.find((x) => `participant:${x.id}` === d.who) : undefined;
      const vers = ligne ? porteurDeLaLigne(ligne, pcEntityIds) : d.who;
      const r = transfererEffet(effets, { effectId: d.effect, source: params.entityId, to: vers, whenBearer: d.when_bearer, bearerDown: porteurTombe(participants, pcEntityIds) });
      if (!r.ok) return { ok: false, reason: "effect_not_movable", detail: r.reason };
      transferts.push(r);
      effets = r.kept;
    }
  }

  // V4-107 (B5) : une attaque de l'activation qui touche une cible marquée par ce personnage (l'Arme spirituelle sur la proie
  // de la Marque du chasseur) reçoit les dés en plus de ses modificateurs en situation, de leur type, lancés par le serveur.
  const touches = plan.plan.effects.filter((e): e is Extract<ResolvedEffect, { action: "attack" }> => e.action === "attack" && e.hit === true && e.by === params.entityId);
  if (touches.length > 0 && combatRow && lisLesMarques(sheet.situationalModifiers)) {
    const effetsDuCombatLus = await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combatRow.id, participants, pcEntityIds, callerIsGm: params.callerIsGm });
    for (const t of touches) {
      const ligne = participants.find((x) => `participant:${x.id}` === t.who);
      if (!ligne) continue;
      const { marques, situations } = marquesSurLaCible(effetsDuCombatLus, ligne, params.entityId, pcEntityIds);
      if (marques.length === 0) continue;
      const enPlus = rollBonus({ rollModifiers: [], situationalModifiers: sheet.situationalModifiers }, { roll: "damage", kind: t.source, faits: { situations, marques } });
      const typeDuCoup = plan.plan.effects.find((e): e is Extract<ResolvedEffect, { action: "deal_damage" }> => e.action === "deal_damage" && e.who === t.who)?.damage_type;
      const des = enPlus.dice.map((d) => (d.damageType ? d : { ...d, damageType: typeDuCoup ?? "untyped" }));
      for (const part of resolveTypedBonusDice(des, t.critical, serverRng)) {
        plan.plan.effects.push({ action: "deal_damage", who: t.who, amount: part.roll.total, ...(part.damageType !== "untyped" ? { damage_type: part.damageType } : {}), critical: t.critical });
      }
    }
  }

  // V4-195 (Malédiction, à la table) : un sort sans jet d'attaque (à sauvegarde, ou qui blesse d'office) ajoute les dés de
  // `damage.spell_target` à chaque cible qu'il blesse et que ce personnage a maudite, lancés à part, cible par cible.
  if (params.spell && combatRow && (sheet.situationalModifiers ?? []).some((m) => m.target === "damage.spell_target")) {
    const touchees = new Set(touches.map((t) => t.who));
    const blessees = [...new Set(plan.plan.effects.flatMap((e) => (e.action === "deal_damage" && e.who.startsWith("participant:") && !touchees.has(e.who) && e.amount > 0 ? [e.who] : [])))];
    if (blessees.length > 0) {
      const effetsLus = await effetsDuCombat(supabase, { campaignId: params.campaignId, combatId: combatRow.id, participants, pcEntityIds, callerIsGm: params.callerIsGm });
      for (const who of blessees) {
        const ligne = participants.find((x) => `participant:${x.id}` === who);
        if (!ligne) continue;
        const faits = marquesSurLaCible(effetsLus, ligne, params.entityId, pcEntityIds);
        const des = desSurLaCibleDuSort(sheet, { situations: faits.situations, marques: faits.marques });
        for (const part of resolveTypedBonusDice(des.map((d) => (d.damageType ? d : { ...d, damageType: "untyped" })), false, serverRng)) {
          if (part.roll.total <= 0) continue;
          plan.plan.effects.push({ action: "deal_damage", who, amount: part.roll.total, ...(part.damageType !== "untyped" ? { damage_type: part.damageType } : {}) });
        }
      }
    }
  }

  // V3.1-165 : l'emplacement du sort (un sort mineur n'en dépense pas) — ordinaire d'abord, puis la réserve de pacte de ce niveau (ADR 0045).
  let slotPatch: { spell_slots_used?: Record<string, number>; pact_slots_used?: number } = {};
  const niveau = params.spell?.slotLevel ?? 0;
  // V4-133 — Mémoire magique : 1d4 du serveur pour un emplacement du 1er au 4e niveau ; égal au niveau, il n'est pas dépensé.
  const souvenir = !enPoints && params.spell && !params.spell.free && !possede && activation.cost.slot && niveau > 0 ? memoireMagique(ctx.characterData.choices, niveau, serverRng) : null;
  const pointsPris = enPoints && !params.spell?.free ? pointsSansForcer(ctx, enPoints.prix, state.resources) : null;
  if (enPoints && !params.spell?.free && !pointsPris) return { ok: false, reason: "no_slot_available" };
  if (!enPoints && params.spell && !params.spell.free && activation.cost.slot && niveau > 0 && !souvenir?.gratuit) {
    const used = state.spell_slots_used[String(niveau)] ?? 0;
    const pact = sheet.spellcasting?.pactSlots;
    if (!activation.cost.slot.pact && used < (sheet.spellcasting?.slots[niveau] ?? 0)) slotPatch = { spell_slots_used: { ...state.spell_slots_used, [String(niveau)]: used + 1 } };
    else if (pact && pact.slotLevel === niveau && state.pact_slots_used < pact.count) slotPatch = { pact_slots_used: state.pact_slots_used + 1 };
    else return { ok: false, reason: "no_slot_available" };
  }
  if (emplacementAuChoix) {
    const n = emplacementAuChoix.niveau;
    const used = state.spell_slots_used[String(n)] ?? 0;
    const pact = sheet.spellcasting?.pactSlots;
    if (used < (sheet.spellcasting?.slots[n] ?? 0)) slotPatch = { spell_slots_used: { ...state.spell_slots_used, [String(n)]: used + 1 } };
    else if (pact && pact.slotLevel === n && state.pact_slots_used < pact.count) slotPatch = { pact_slots_used: state.pact_slots_used + 1 };
    else return { ok: false, reason: "no_slot_available" };
  }

  // V3.1-183 (ADR 0078) : un consommable (une fiole) se retire de l'inventaire ; sans l'objet, rien n'est joué.
  let inventaireApres: { items: unknown[] } | null = null;
  if (plan.plan.consume) {
    const conso = plan.plan.consume;
    const items = (ctx.inventoryData?.items ?? []) as { id: string; ref?: { kind: string; key?: string }; qty?: number }[];
    const objet = items.find((i) => i.ref?.kind === "rule" && i.ref.key === conso.key && (i.qty ?? 1) >= conso.count);
    if (!objet || !ctx.inventoryBlockRow || !ctx.inventoryData) return { ok: false, reason: "item_not_held", detail: conso.key };
    const reste = (objet.qty ?? 1) - conso.count;
    inventaireApres = { ...ctx.inventoryData, items: reste > 0 ? items.map((i) => (i.id === objet.id ? { ...i, qty: reste } : i)) : items.filter((i) => i.id !== objet.id) };
  }

  // V3.1-183 : regagner des utilisations (Rage persistante) — sur le compteur de celui qui active.
  // V4-191 : Utilisation d'objets magiques (Voleur 13) — un d6 du serveur par usage qui paie des charges d'objet ; sur un 6, elles restent.
  const jetDObjet = jetDUtilisationDObjet({ featureKeys: sheet.features.map((f) => f.key), depenses: plan.plan.spend, ressources: sheet.resources, rng: serverRng });
  const usesApres: Record<string, number> = jetDObjet?.epargnee ? sansLesCharges(plan.plan.used, state.resources, sheet.resources) : { ...plan.plan.used };
  // V4-137 : le dé de vie ne se compte pas dans les ressources, mais dans `hit_dice` (le dé choisi, un de moins).
  const deDeVieDepense = deDeVie && plan.plan.spend.some((s) => s.key === CLE_DE_DE_VIE) ? deDeVie : null;
  delete usesApres[CLE_DE_DE_VIE];
  if (pointsPris) usesApres[pointsPris.key] = (usesApres[pointsPris.key] ?? state.resources[pointsPris.key] ?? 0) + pointsPris.points;
  // V4-247 (Vigueur arcanique) : autant de dés que le montant du coût, les plus gros d'abord.
  const nombreDeDesDeVie = plan.plan.spend.filter((x) => x.key === CLE_DE_DE_VIE).reduce((t, x) => t + x.amount, 0);
  const desDeVieApres = deDeVieDepense ? { hit_dice: desDeVieApresDepense({ ...ctx.hitDiceTotals, ...state.hit_dice }, nombreDeDesDeVie) } : {};
  let regain = false;
  // V4-136 : la clé réservée `pact_slots` rend des emplacements de pacte (Rouerie magique, Maître de l'occulte).
  let pactePatch: { pact_slots_used?: number } = {};
  let pacteRendus = 0;
  for (const e of plan.plan.effects) {
    if (e.action !== "restore_resource" || e.who !== params.entityId || e.key !== PACT_SLOTS_KEY) continue;
    const deja = (slotPatch.pact_slots_used ?? state.pact_slots_used);
    pacteRendus = e.all ? deja : Math.min(deja, e.amount ?? 0);
    pactePatch = { pact_slots_used: deja - pacteRendus };
  }
  // V4-167 : la clé réservée `spell_slot.<niveau>` rend un emplacement dépensé de ce niveau (Regain sauvage, Magicien de la nature).
  let emplacementsRendus: { niveau: number; rendus: number }[] = [];
  for (const e of plan.plan.effects) {
    const niveauRendu = e.action === "restore_resource" && e.who === params.entityId ? (niveauDEmplacementRendu(e.key) ?? emplacementRenduSous(e.key, niveauDeLaSuite, slotPatch.spell_slots_used ?? state.spell_slots_used)) : null;
    if (niveauRendu === null || e.action !== "restore_resource") continue;
    const base = slotPatch.spell_slots_used ?? state.spell_slots_used;
    const deja = base[String(niveauRendu)] ?? 0;
    const rendus = e.all ? deja : Math.min(deja, e.amount ?? 1);
    slotPatch = { ...slotPatch, spell_slots_used: { ...base, [String(niveauRendu)]: deja - rendus } };
    emplacementsRendus = [...emplacementsRendus, { niveau: niveauRendu, rendus }];
  }
  for (const e of plan.plan.effects) {
    if (e.action !== "restore_resource" || e.who !== params.entityId || e.key === PACT_SLOTS_KEY || niveauDEmplacementRendu(e.key) !== null || e.key.startsWith("spell_slot.below:")) continue;
    const deja = usesApres[e.key] ?? 0;
    // V4-109 : « jusqu'à en avoir N » — au plus `max - N` consommées, jamais plus qu'avant.
    const max = sheet.resources.find((r) => r.key === e.key)?.max ?? 0;
    usesApres[e.key] = e.all ? 0 : e.up_to !== undefined ? Math.min(deja, Math.max(0, max - e.up_to)) : Math.max(0, deja - (e.amount ?? 0));
    regain = true;
  }

  // V4-197 (Égide arcanique) : le réservoir du porteur, dans ses usages (`reservoir:<clé>`), rempli sans passer son maximum.
  for (const e of plan.plan.effects) {
    if (e.action !== "fill_reservoir" || e.who !== params.entityId) continue;
    const cle = `${PREFIXE_RESERVOIR}${e.key}`;
    usesApres[cle] = remplirLeReservoir(usesApres[cle] ?? 0, { mode: e.mode, montant: e.amount, max: e.max });
    regain = true;
  }

  const label = activation.label[params.locale] ?? activation.label.fr ?? activation.id;
  const note = `Activation — ${label} (${ctx.entityName})`;
  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);

  // 1. Les usages (et l'emplacement d'un sort) : l'état de jeu du personnage, le sien (droit vérifié par la route), en une écriture.
  const tableTiree = plan.plan.effects.some((e) => e.action === "roll_table" && e.drawn);
  if (plan.plan.spend.length > 0 || pointsPris || regain || tableTiree || Object.keys(slotPatch).length > 0 || pactePatch.pact_slots_used !== undefined) {
    const paye = { ...(plan.plan.spend.length > 0 || pointsPris || regain || tableTiree ? { resources: usesApres } : {}), ...slotPatch, ...pactePatch, ...desDeVieApres };
    await applyRuntimeStateChange(supabase, {
      entityId: params.entityId,
      campaignId: params.campaignId,
      // V4-118 (H13) : une table sans remise a tiré une entrée ; ce qui est tiré s'écrit dans les usages, avec eux.
      patch: paye,
      note: `${note} : ${[...plan.plan.spend.map((s) => `${s.key} −${s.amount}`), ...(pointsPris ? [`${pointsPris.points} point(s) de magie`] : []), ...(Object.keys(slotPatch).length > 0 ? [`emplacement niveau ${emplacementAuChoix?.niveau ?? niveau}`] : []), ...(pactePatch.pact_slots_used !== undefined ? [`${pacteRendus} emplacement(s) de pacte rendu(s)`] : [])].join(", ")}`,
      sessionId,
      actor: "player",
      actorUserId: params.callerId,
    });
    const avant = valeursDAvant(state, paye);
    paiement.paye(async () => {
      await applyRuntimeStateChange(supabase, { entityId: params.entityId, campaignId: params.campaignId, patch: avant, note: `${note} : échec, ce qui a été dépensé est rendu`, sessionId, actor: "player", actorUserId: params.callerId });
    });
  }

  if (pointsPris && enPoints) await pratiquerLaMagie(supabase, ctx, enPoints.prix.skills);

  // 2. Les effets immédiats, et les états que posent les effets qui durent.
  const etats: ResolvedEffect[] = plan.plan.applied.flatMap((a) => a.conditions.map((key) => ({ action: "apply_condition" as const, who: a.bearer, key })));
  // V4-152 : Châtiment divin d'un paladin de la Dévotion 15 pose la marque du Châtiment de protection,
  // qui allume son aura d'abri jusqu'au début de son tour suivant (en combat seulement).
  // Châtiment divin vise son lanceur : le combat n'a pas été lu plus haut, on le lit ici, seulement pour ce cas.
  const marquePossible = marqueApresActivation({ ruleKey: params.ruleKey, features: sheet.features.map((f) => f.key) });
  const enCombat = marquePossible !== null && (combatId !== null || (await getActiveCombatForCampaign(supabase, params.campaignId))?.status === "running");
  const marque = enCombat ? marquePossible : null;
  if (marque && !state.conditions.includes(marque)) etats.push({ action: "apply_condition", who: params.entityId, key: marque });
  // V4-118 (H4, esquisse table A) : à la table, les dégâts d'une réserve sur plusieurs cibles attendent les parts choisies.
  const retenue = retenirLaReserve({ reserve: params.repartition ? undefined : plan.plan.reserve, effects: plan.plan.effects, solo: campaign.mode === "solo", combatId, entityId: params.entityId, label, participants });
  const outcome = await applyResolvedEffects(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    actor: { entityId: params.entityId, name: ctx.entityName, hpMax: sheet.hitPoints.max, speed: sheet.speed.value },
    scene: null,
    spend: null,
    // V3.1-199 : « lancer un sort » se joue plus bas, par le service du lancer : pas ici (sinon le journal le disait « non lancé »).
    // V3.1-183 : formes, invocations et regain se jouent à part (plus bas, et sur le compteur ci-dessus).
    effects: [
      ...retenue.effects.filter(
        (e) =>
          e.action !== "apply_effect" &&
          e.action !== "cast_spell" &&
          e.action !== "transform" &&
          e.action !== "summon" &&
          e.action !== "restore_resource" &&
          e.action !== "transfer_effect" &&
          e.action !== "teleport" &&
          // V4-193 : la fin d'un effet se joue plus bas (`finDEffetsSolo`).
          e.action !== "end_effect" &&
          // V4-247 : les objets donnés s'écrivent dans le sac, plus bas.
          e.action !== "give_item" &&
          // V4-113 (C11) : le déplacement forcé se pose sur le plan, plus bas.
          !(e.action === "move" && "forced" in e)
      ),
      ...etats,
      ...effetsDeTeleport,
    ],
    note,
    fromEventId: null,
    combatId,
    participants,
    ...(params.callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set([params.entityId]) } }),
  });

  if (outcome.changes.length > 0) paiement.joue();
  // V4-193 (Protection contre le poison) : l'état que la carte fait cesser (« la cible n'est plus Empoisonnée »), par le
  // même chemin que les Restaurations à la table (V4-175) : l'effet qui le porte tombe avec lui, sinon l'état seul.
  const finsDEffets = plan.plan.effects.filter((e): e is Extract<ResolvedEffect, { action: "end_effect" }> => e.action === "end_effect");
  if (finsDEffets.length > 0) {
    const { finDEffetsSolo } = await import("@/src/server/services/revelerReleverDissiperSolo");
    for (const e of finsDEffets) {
      const visee = participants.find((x) => `participant:${x.id}` === e.who || (x.entity_id !== null && x.entity_id === e.who));
      phrasesTeleport.push(
        ...(await finDEffetsSolo(supabase, {
          campaignId: params.campaignId,
          rulesetId: ctx.rulesetId,
          callerId: params.callerId,
          casterEntityId: params.entityId,
          spellLabel: resolved?.name ?? params.ruleKey,
          targetId: e.who,
          targetLabel: visee?.label ?? ctx.entityName,
          text: "",
          ...(params.spell && !params.spell.free && !souvenir?.gratuit ? emplacementGardePour(ctx, params.ruleKey, params.spell.slotLevel) : {}),
          resolu: e,
          rng: serverRng,
          joueuse: !params.callerIsGm,
        })),
      );
    }
  }

  // V4-195 (Toile d'araignée) : un sort de feu atteint une toile sur le plan : les cases qu'il touche prennent feu.
  if (combatRow && lanceur && brulent(effectNodes)) {
    const auFeu = deZone && activation.targets.area
      ? auFeuDeLaZone(activation.targets.area, posDe(lanceur), params.area?.point, params.area?.aim)
      : auFeuDesCibles(cibles.flatMap((id) => posDe(participants.find((x) => x.id === id)) ?? []), CASE_DE_TOILE);
    if (auFeu) {
      try {
        const feu = await exposerLesToilesAuFeu(supabase, { campaignId: params.campaignId, combatId: combatRow.id, lignes: participants, pcEntityIds, callerIsGm: params.callerIsGm, exposant: lanceur.id, auFeu });
        phrasesTeleport.push(...feu.phrases.map((x) => `${x}.`));
      } catch (e) {
        // Le sort est joué ; la toile, elle, n'a pas pris feu.
        console.error("V4-195 : toile non enflammée", combatRow.id, e);
      }
    }
  }

  // V4-113 (brique C12) : la nouvelle place, écrite sans passer par le pas (ni mouvement, ni attaque d'opportunité).
  for (const arrivee of arrivees) {
    // Une joueuse n'écrit que son propre jeton (RLS) : l'autre place d'un échange revient au MJ.
    const ecrit = (params.callerIsGm || arrivee.ligne.entity_id === params.entityId) && (await teleporterSurLePlan(supabase, { campaignId: params.campaignId, ...arrivee, callerIsGm: params.callerIsGm, userId: params.callerId, locale: params.locale, ...(arrivee.ligne.entity_id === params.entityId ? { regle: params.ruleKey } : {}) }));
    phrasesTeleport.push(ecrit ? `${arrivee.ligne.label} se téléporte.` : `La place de ${arrivee.ligne.label} n'a pas pu être écrite : le MJ pose le jeton.`);
  }

  // V4-113 (brique C11) : pousser ou attirer (Technique de la Paume), sur le plan du combat, sans attaque d'opportunité.
  // V4-247 (Liane avide : « tirée vers la liane ») : `from: "spell_object"`, l'objet que le sort a posé sur le plan.
  const forces = plan.plan.effects.flatMap((e) =>
    e.action === "move" && "forced" in e
      ? [{ who: e.who, forced: e.forced.from === "spell_object" && objetDuSort ? { ...e.forced, from: `participant:${objetDuSort.id}` } : e.forced }]
      : [],
  );
  if (forces.length > 0) {
    const combatF = combatRow ?? (await getActiveCombatForCampaign(supabase, params.campaignId));
    const enCours = combatF && combatF.status === "running" ? combatF : null;
    const lignesF = !enCours ? [] : combatRow ? participants : params.callerIsGm ? await listCombatParticipants(supabase, enCours.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: enCours.id });
    const sceneF = campaign.mode === "solo" && enCours ? await getSceneState(supabase, params.campaignId) : null;
    const pieceF = sceneF ? ((await planDeLaPiece(supabase, sceneF))?.plan ?? null) : null;
    const joues = await jouerDeplacementsForces(supabase, { campaignId: params.campaignId, combat: enCours, lignes: lignesF, effets: forces, acteurEntityId: params.entityId, planDeLaPiece: pieceF, callerIsGm: params.callerIsGm, userId: params.callerId, locale: params.locale, solo: campaign.mode === "solo", cause: label, ...(params.phrase ? { phrase: params.phrase } : {}) });
    phrasesTeleport.push(...joues.phrases);
    annonces.push(...joues.annonces);
  }

  // V4-197 (Instruction, Manœuvre tactique ; esquisse A) : l'ordre à l'allié, parmi les deux cibles ; son offre de réaction.
  if (activation.ally_offer) {
    const combatO = combatRow ?? (await getActiveCombatForCampaign(supabase, params.campaignId));
    if (combatO && combatO.status === "running") {
      const lignesO = combatRow ? participants : params.callerIsGm ? await listCombatParticipants(supabase, combatO.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combatO.id });
      const deDeLOrdre = activation.ally_offer.kind === "attack" ? activation.ally_offer.damage_die : null;
      let faces = 0;
      try {
        faces = deDeLOrdre ? evaluate(deDeLOrdre, actorNumbers, serverRng, "max").value : 0;
      } catch (err) {
        console.error("V4-197 : dé de l'ordre illisible", params.ruleKey, err);
      }
      const offre = deDeLOrdre ? { kind: "attack" as const, faces: faces > 0 ? faces : 6 } : { kind: "half_move" as const };
      phrasesTeleport.push(
        ...(await donnerLOrdre(supabase, { campaignId: params.campaignId, combat: combatO, lignes: lignesO, acteurEntityId: params.entityId, cibles: params.targetParticipantIds, offre, solo: campaign.mode === "solo", pcEntityIds, callerIsGm: params.callerIsGm, callerId: params.callerId, worldId: campaign.worldId, locale: params.locale }))
      );
    } else {
      phrasesTeleport.push("L'ordre à un allié ne se donne qu'en combat.");
    }
  }

  // V4-195 (Murmures dissonants) : à la table, la cible qui rate, encore debout et libre d'agir, dépense aussitôt sa
  // Réaction pour s'éloigner du lanceur de toute sa Vitesse, au plus court : annoncée (rien ne bouge d'office, V4-147).
  // Coût (QUOTAS) : par cible ratée, sa ligne relue et sa Réaction écrite ; le bloc de stats d'un monstre.
  if (params.ruleKey === MURMURES_DISSONANTS && campaign.mode !== "solo" && combatId !== null) {
    const ratees = plan.plan.effects.flatMap((e) => (e.action === "saving_throw" && !e.passed && e.who.startsWith("participant:") ? [e.who.slice("participant:".length)] : []));
    const degats = (id: string) => plan.plan.effects.reduce((t, e) => t + (e.action === "deal_damage" && e.who === `participant:${id}` ? e.amount : 0), 0);
    for (const id of ratees) {
      const ligne = participants.find((x) => x.id === id);
      if (!ligne) continue;
      const etats = Array.isArray(ligne.conditions) ? ligne.conditions.filter((c): c is string => typeof c === "string") : [];
      if ((ligne.hp_current ?? 1) - degats(id) <= 0 || empecheDAgir(etats) !== null) continue;
      if (!(await depenserReactionPour(supabase, { campaignId: params.campaignId, participantId: ligne.id, callerIsGm: params.callerIsGm }))) {
        phrasesTeleport.push(`${ligne.label} n'a plus de Réaction : pas de fuite.`);
        continue;
      }
      const estPj = ligne.entity_id !== null && pcEntityIds.has(ligne.entity_id);
      const ficheDuPj = estPj && ligne.entity_id ? await resolveCharacterActionContext(supabase, ligne.entity_id, params.campaignId, params.locale) : null;
      const monstre = !estPj && ligne.rule_key ? await loadMonsterBlocks(supabase, { worldId: campaign.worldId, ruleKey: ligne.rule_key, locale: params.locale }) : null;
      const metres = ficheDuPj ? feetToPlanMetres(ficheDuPj.sheet.speed.value) : monstre?.statBlock ? metresDe(vitessesDe(monstre.statBlock.speed)) : 0;
      annonces.push({ cause: label, cible: ligne.label, metres, sens: "eloigner", source: ctx.entityName, note: "par sa Réaction, au plus court loin du lanceur" });
      phrasesTeleport.push(`${ligne.label} fuit ${ctx.entityName} par sa Réaction${metres > 0 ? ` (${metres} m au plus)` : ""} : le MJ pose le jeton.`);
    }
  }

  // 3. La concentration, AVANT de poser les nouveaux effets : une nouvelle
  // concentration rompt la précédente et retire ses effets chez toutes leurs
  // cibles (V3.1-24) — même quand elle porte le même nom, sinon relancer
  // « Veille sacrée » empilerait deux fois son bonus.
  if (!params.concentrationTenue && plan.plan.applied.some((a) => a.concentration)) {
    const change = await setConcentration(supabase, { entityId: params.entityId, campaignId: params.campaignId, incoming: { spell_key: null, label }, actorUserId: params.callerId });
    if (!change.broken) {
      await expireFeatureEffects(supabase, {
        campaignId: params.campaignId,
        events: [{ kind: "concentration_broken", source: params.entityId }],
        callerId: params.callerId,
        callerIsGm: params.callerIsGm,
        ownEntityId: params.entityId,
      });
    }
  }

  // V4-130 (D8) : un effet qui interdit la Concentration à celui qui l'active (la Rage) rompt celle qu'il tenait.
  if (plan.plan.applied.some((a) => a.bearer === params.entityId && a.restrictions?.includes("no_concentration")) && state.concentration) {
    await breakConcentration(supabase, { entityId: params.entityId, campaignId: params.campaignId, actorUserId: params.callerId });
  }

  // 4. Les effets qui durent : par PJ (son entité) ou par instance de combat (ADR 0073).
  // V3.1-157 : relancer un effet encore actif le RAFRAÎCHIT (même règle, même
  // effet, même porteur), jamais ne l'empile — deux Rages ne font pas +6.
  // Seulement là où l'appelant écrit directement ; le chemin signé d'un joueur
  // vers un monstre ne lit pas les effets de l'instance (ADR 0073).
  const porteursDirects = plan.plan.applied
    .map((effet) => ({ effet, porteur: bearerOf(effet, participants, pcEntityIds) }))
    .filter(({ porteur }) => params.callerIsGm || ("entityId" in porteur && porteur.entityId === params.entityId));
  // V4-118 (H6) : les lignes du sac que des effets fabriquent (à poser) ou qui tombent avec un effet retiré sous le plafond.
  const lignesFabriqueesFinies: { entityId: string; id: string }[] = [];
  const lignesFabriquees: { entityId: string; ligne: InventoryItem }[] = [];
  for (const { effet, porteur } of porteursDirects) {
    if (!effet.objetAFabriquer || !("entityId" in porteur)) continue;
    const ligne = ligneFabriquee(effet, { id: `fabrique-${crypto.randomUUID()}`, ruleKey: params.ruleKey });
    if (!ligne) continue;
    effet.fabrique = ligne.id;
    lignesFabriquees.push({ entityId: porteur.entityId, ligne });
  }
  // V4-197 (Forme stellaire) : l'effet reposé remplace le même, et ceux qu'il déclare remplacer (`replaces`).
  const remplaces = new Map(block.durable_effects.map((d) => [d.id, new Set([d.id, ...(d.replaces ?? [])])]));
  const remplaceLaLigne = (pose: string, ligne: unknown) => typeof ligne === "string" && (ligne === pose || (remplaces.get(pose)?.has(ligne) ?? false));
  // V4-197 (Constellations scintillantes) : la durée qui restait à l'effet remplacé, par porteur et effet posé.
  const dureesGardees = new Map<string, unknown>();
  const garderLaDuree = (cle: string, row: { payload: unknown; duration: unknown }, pose: string) => {
    if (activation.keeps_replaced_duration && (row.payload as { effectId?: unknown } | null)?.effectId !== pose) dureesGardees.set(cle, row.duration);
  };
  const cleDePorteur = (porteur: ReturnType<typeof bearerOf>, effectId: string) => `${"entityId" in porteur ? porteur.entityId : porteur.participantId}|${effectId}`;
  if (porteursDirects.length > 0) {
    const existants = await listFeatureEffectsForBearers(supabase, {
      campaignId: params.campaignId,
      entityIds: porteursDirects.flatMap(({ porteur }) => ("entityId" in porteur ? [porteur.entityId] : [])),
      participantIds: porteursDirects.flatMap(({ porteur }) => ("participantId" in porteur ? [porteur.participantId] : [])),
    });
    for (const { effet, porteur } of porteursDirects) {
      const memePorteur = (row: (typeof existants)[number]) => ("entityId" in porteur ? row.entity_id === porteur.entityId : row.combat_participant_id === porteur.participantId);
      // V4-118 (H6) : des exemplaires qui coexistent (`max_active`) ; le plus ancien tombe quand le plafond est atteint.
      if (effet.maxActive !== undefined) {
        const plafonnes = existants.filter((row) => memePorteur(row) && row.source_key === params.ruleKey && (row.payload as { maxActive?: unknown } | null)?.maxActive !== undefined);
        const nouveaux = porteursDirects.filter((x) => x.effet.maxActive !== undefined && x.porteur === porteur).length;
        for (const id of aRetirerSousLePlafond(plafonnes.map((r) => ({ id: r.id, createdAt: r.created_at })), nouveaux, effet.maxActive)) {
          await deleteFeatureEffect(supabase, id);
          const fabrique = (plafonnes.find((r) => r.id === id)?.payload as { fabrique?: unknown } | null)?.fabrique;
          // Dans le sac qui le tient : celui de son auteur, ou celui de la créature à qui il l'a donné.
          if (typeof fabrique === "string") for (const tenant of await listEntitiesHoldingItem(supabase, fabrique)) lignesFabriqueesFinies.push({ entityId: tenant, id: fabrique });
        }
        continue;
      }
      for (const row of existants) {
        const memeEffet = remplaceLaLigne(effet.effectId, (row.payload as { effectId?: unknown } | null)?.effectId);
        if (memePorteur(row) && memeEffet && row.source_key === params.ruleKey) {
          garderLaDuree(cleDePorteur(porteur, effet.effectId), row, effet.effectId);
          await deleteFeatureEffect(supabase, row.id);
        }
      }
    }
  }
  const signes: EngineChangeLine[] = [];
  // V4-145 (Inspiration bardique : « un seul dé à la fois ») : sur le chemin signé aussi, le même effet de la même
  // règle déjà porté est retiré avant d'être reposé. Un joueur ne vise un autre porteur qu'en combat : les effets du combat se lisent signés.
  const porteursSignes = plan.plan.applied
    .map((effet) => ({ effet, porteur: bearerOf(effet, participants, pcEntityIds) }))
    .filter(({ porteur }) => !(params.callerIsGm || ("entityId" in porteur && porteur.entityId === params.entityId)));
  if (porteursSignes.length > 0 && combatRow) {
    const duCombat = await readCombatEffectsForEngine(supabase, { campaignId: params.campaignId, combatId: combatRow.id });
    for (const { effet, porteur } of porteursSignes) {
      for (const row of duCombat) {
        const memePorteur = "entityId" in porteur ? row.entity_id === porteur.entityId : row.combat_participant_id === porteur.participantId;
        const memeEffet = remplaceLaLigne(effet.effectId, (row.payload as { effectId?: unknown } | null)?.effectId);
        if (memePorteur && memeEffet && row.source_key === params.ruleKey) {
          garderLaDuree(cleDePorteur(porteur, effet.effectId), row, effet.effectId);
          signes.push({ kind: "effect_remove", id: row.id });
        }
      }
    }
  }
  // V4-197 (Vœu d'hostilité : « jusqu'à ce que vous réutilisiez cette aptitude ») : un effet unique par source tombe
  // de tout autre porteur du combat quand il est reposé. Une lecture des effets du combat, seulement pour un tel effet.
  // V4-197 (Bénédiction du dieu de la guerre : « prend fin si vous le relancez ») : le sort lancé sans concentration aussi.
  const uniques = new Set([...block.durable_effects.filter((d) => d.unique_per_source).map((d) => d.id), ...(params.spell?.sansConcentration ? plan.plan.applied.map((e) => e.effectId) : [])]);
  const aRetirer = plan.plan.applied.filter((e) => uniques.has(e.effectId));
  // V4-247 (Liane avide) : au plus `per_source_max` porteurs de l'effet pour cette source ; les plus anciens tombent.
  const plafondsParSource = new Map(
    block.durable_effects.flatMap((d) => {
      if (!d.per_source_max) return [];
      try {
        return [[d.id, Math.max(1, evaluate(d.per_source_max, actorNumbers, serverRng, "roll").value)] as const];
      } catch (err) {
        console.error("V4-247 : plafond par source illisible", params.ruleKey, d.id, err);
        return [];
      }
    }),
  );
  const plafonnes = plan.plan.applied.filter((e) => plafondsParSource.has(e.effectId));
  if (plafonnes.length > 0 && combatRow) {
    const duCombat = await readCombatEffectsForEngine(supabase, { campaignId: params.campaignId, combatId: combatRow.id });
    for (const [effectId, plafond] of plafondsParSource) {
      const nouveaux = plafonnes.filter((e) => e.effectId === effectId);
      if (nouveaux.length === 0) continue;
      const porteursNouveaux = new Set(nouveaux.map((e) => e.bearer));
      const existants = duCombat.filter((row) => {
        const payload = row.payload as { effectId?: unknown; source?: unknown } | null;
        const porteur = row.entity_id ?? (row.combat_participant_id ? `participant:${row.combat_participant_id}` : "");
        return row.source_key === params.ruleKey && payload?.effectId === effectId && payload.source === params.entityId && !porteursNouveaux.has(porteur);
      });
      // Par le chemin des fins d'effet : les états qu'il tenait (Agrippé) tombent avec lui.
      const finis = aRetirerSousLePlafond(existants.map((r) => ({ id: r.id, createdAt: r.created_at })), nouveaux.length, plafond);
      if (finis.length > 0) {
        await expireFeatureEffects(supabase, { campaignId: params.campaignId, events: [{ kind: "ended", effectInstanceIds: finis }], callerId: params.callerId, callerIsGm: params.callerIsGm, combatId: combatRow.id, participants, ownEntityId: params.entityId });
      }
    }
  }
  if (aRetirer.length > 0 && combatRow) {
    const duCombat = await readCombatEffectsForEngine(supabase, { campaignId: params.campaignId, combatId: combatRow.id });
    const nouveaux = new Set(aRetirer.map((e) => `${e.effectId}|${e.bearer}`));
    for (const row of duCombat) {
      const payload = row.payload as { effectId?: unknown; source?: unknown } | null;
      if (row.source_key !== params.ruleKey || typeof payload?.effectId !== "string" || !uniques.has(payload.effectId) || payload.source !== params.entityId) continue;
      const porteurDeLaLigneEffet = row.entity_id ?? (row.combat_participant_id ? `participant:${row.combat_participant_id}` : "");
      if (nouveaux.has(`${payload.effectId}|${porteurDeLaLigneEffet}`)) continue;
      if (params.callerIsGm || row.entity_id === params.entityId) await deleteFeatureEffect(supabase, row.id);
      else signes.push({ kind: "effect_remove", id: row.id });
    }
  }
  // V4-197 (Partage des sorts) : à la table, un sort lancé sur soi touche aussi la bête du rôdeur, debout, à portée.
  let beteDuSort: string | null = null;
  let lignesDuPartage = participants;
  if (params.spell && sheet.compagnon && sheet.compagnon.shareSpellsM > 0 && plan.plan.applied.some((a) => a.bearer === params.entityId)) {
    // Le combat n'est lu ici que pour ce cas (un sort sur soi ne l'a pas fait lire plus haut).
    if (!combatRow) {
      const actif = await getActiveCombatForCampaign(supabase, params.campaignId);
      if (actif?.status === "running") lignesDuPartage = params.callerIsGm ? await listCombatParticipants(supabase, actif.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: actif.id });
    }
    beteDuSort = beteDuPartage(lignesDuPartage, { maitreEntityId: params.entityId, creatures: sheet.compagnon.creatures, metres: sheet.compagnon.shareSpellsM });
  }
  const surLaBete = beteDuSort ? plan.plan.applied.filter((a) => a.bearer === params.entityId).map((a) => ({ ...a, bearer: `participant:${beteDuSort}`, instanceId: `${a.instanceId}:partage` })) : [];
  const phrasesPartage: string[] = [];
  if (surLaBete.length > 0) phrasesPartage.push(`Partage des sorts : ${lignesDuPartage.find((l) => l.id === beteDuSort)?.label ?? "la bête"} en profite aussi.`);
  for (const effet of [...plan.plan.applied, ...surLaBete]) {
    const porteur = bearerOf(effet, lignesDuPartage, pcEntityIds);
    const ligneEntiere = effectToRow(effet, params.ruleKey);
    const dureeGardee = dureesGardees.get(cleDePorteur(porteur, effet.effectId));
    const ligne = dureeGardee !== undefined ? { ...ligneEntiere, duration: dureeGardee as typeof ligneEntiere.duration } : ligneEntiere;
    const ecritDirect = params.callerIsGm || ("entityId" in porteur && porteur.entityId === params.entityId);
    if (ecritDirect) {
      await insertFeatureEffect(supabase, {
        campaignId: params.campaignId,
        bearer: porteur,
        label: ligne.label,
        sourceKey: ligne.source_key,
        modifiers: ligne.modifiers as unknown as Json,
        duration: ligne.duration as unknown as Json,
        payload: ligne.payload as unknown as Json,
      });
    } else {
      signes.push({
        kind: "effect_add",
        id: "entityId" in porteur ? porteur.entityId : porteur.participantId,
        bearer: "entityId" in porteur ? "entity" : "participant",
        effect: { label: ligne.label, source_key: ligne.source_key, modifiers: ligne.modifiers, duration: ligne.duration, payload: ligne.payload },
      });
    }
  }
  if (signes.length > 0) await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: signes });
  // V4-166 : l'effet qui dure est posé, le paiement est acquis.
  if (plan.plan.applied.length > 0) paiement.joue();
  // V4-197 (Rage du prédateur : Aigle) : un effet étiqueté `disengaged` posé sur soi vaut Se désengager ce tour-ci.
  if (plan.plan.applied.some((a) => a.bearer === params.entityId && a.tags?.includes("disengaged"))) {
    await poserRepli(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, callerIsGm: params.callerIsGm });
  }
  // V4-197 (Vitalité de l'arbre) : des PV temporaires qui tombent avec un effet du donneur (la Rage) : le lien se pose
  // sur cet effet, une fois posé (plus haut, par la même activation, ou plus tôt).
  const finAvec = found.effects.flatMap((e) => (e.action === "temp_hp" && e.ends_with ? [e.ends_with] : []))[0];
  if (finAvec) {
    const dons = plan.plan.effects.flatMap((e) => (e.action === "temp_hp" ? [{ who: e.who, amount: e.amount }] : []));
    await lierLesPvTemporaires(supabase, { campaignId: params.campaignId, entityId: params.entityId, effetId: finAvec, dons, participants, pcIds: pcEntityIds });
  }
  // V4-247 (Chaudron bouillonnant de Tasha) : relancée, la règle reprend ce qu'elle avait fait apparaître dans les sacs
  // des personnages ; puis les objets qu'elle donne (`give_item`) entrent dans le sac de leur porteur, marqués d'elle.
  // Coût : une lecture et une écriture du sac par personnage, seulement pour une activation qui le demande.
  const phrasesObjets: string[] = [];
  if (activation.clears_conjured) {
    for (const entityId of pcEntityIds) {
      const repris = await modifierLeSac(supabase, { entityId, actorUserId: params.callerId, changer: (sac) => ({ ...sac, items: sac.items.filter((i) => i.conjured_by !== params.ruleKey) }) });
      if (repris && "error" in repris) console.error("V4-247 : objets de la règle non repris", { entityId, raison: repris.error });
    }
  }
  for (const e of plan.plan.effects) {
    if (e.action !== "give_item") continue;
    const entityId = e.who.startsWith("participant:") ? (participants.find((l) => `participant:${l.id}` === e.who)?.entity_id ?? null) : e.who;
    const ecrit = entityId
      ? await modifierLeSac(supabase, { entityId, actorUserId: params.callerId, changer: (sac) => ({ ...sac, items: [...sac.items, { id: `objet-${crypto.randomUUID()}`, ref: { kind: "rule" as const, key: e.item }, qty: 1, conjured_by: params.ruleKey }] }) })
      : null;
    if (!ecrit || "error" in ecrit) {
      console.error("V4-247 : objet donné non écrit", { who: e.who, item: e.item, raison: ecrit && "error" in ecrit ? ecrit.error : "sans_sac" });
      phrasesObjets.push("L'objet n'a pas pu entrer dans le sac : le MJ l'ajoute.");
    } else phrasesObjets.push(`${entityId === params.entityId ? ctx.entityName : (participants.find((l) => l.entity_id === entityId)?.label ?? "La cible")} reçoit l'objet.`);
  }
  // V4-118 (H6) : une écriture du sac par porteur, les lignes fabriquées posées et celles qui tombent retirées.
  for (const entityId of new Set([...lignesFabriquees, ...lignesFabriqueesFinies].map((x) => x.entityId))) {
    const ajout = lignesFabriquees.filter((x) => x.entityId === entityId).map((x) => x.ligne);
    const retrait = lignesFabriqueesFinies.filter((x) => x.entityId === entityId).map((x) => x.id);
    const ecrit = await modifierLeSac(supabase, { entityId, actorUserId: params.callerId, changer: (sac) => ({ ...sansLesLignesFabriquees(sac, retrait), items: [...sansLesLignesFabriquees(sac, retrait).items, ...ajout] }) });
    if (!ecrit || "error" in ecrit) console.error("Objet fabriqué : le sac n'a pas été écrit", { entityId, raison: ecrit && "error" in ecrit ? ecrit.error : "sans_sac" });
  }

  // V4-107 (D7) : les effets déplacés, leur temps restant compris.
  const phrasesTransferts: string[] = [];
  for (const t of transferts) {
    await ecrireLeTransfert(supabase, { campaignId: params.campaignId, transfert: t, ruleKey: params.ruleKey, participants, callerIsGm: params.callerIsGm, ownEntityId: params.entityId });
    const nom = (cle: string) => participants.find((x) => porteurDeLaLigne(x, pcEntityIds) === cle)?.label ?? cle;
    phrasesTransferts.push(`${t.moved.label} passe de ${nom(t.from)} à ${nom(t.moved.bearer)}.`);
  }

  // V4-197 (Radiance de l'aube) : les Ténèbres magiques autour de qui agit sont dissipées (une lecture des zones, seulement pour elle).
  const phrasesDissipees: string[] = [];
  if (activation.dispels_zones && combatRow && combatRow.status === "running") {
    const sienne = participants.find((l) => l.entity_id === params.entityId);
    const centre = sienne && sienne.pos_x !== null && sienne.pos_y !== null ? { x: Number(sienne.pos_x), y: Number(sienne.pos_y) } : null;
    if (centre) {
      const scene = await lireLesZones(supabase, { campaignId: params.campaignId, combatId: combatRow.id, lignes: participants, pcEntityIds, callerIsGm: true });
      for (const z of zonesDissipeesDansLeRayon({ centre, rayon: activation.dispels_zones.radius_m, what: activation.dispels_zones.what }, scene.zones)) {
        if (params.callerIsGm) await deleteFeatureEffect(supabase, z.instanceId);
        else await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: [{ kind: "effect_remove", id: z.instanceId }] });
        phrasesDissipees.push(`${cause} dissipe ${z.label}.`);
      }
    }
  }

  // V4-108 : une zone posée touche la ligne de son lanceur (un geste daté dans `turn_usage.once`) ;
  // la base date alors le combat, et chaque écran ouvert sur le plan relit ses zones sans attendre un pas.
  const zonePosee = plan.plan.applied.find((a) => a.zone);
  if (zonePosee) {
    const actif = combatRow ?? (await getActiveCombatForCampaign(supabase, params.campaignId));
    if (actif && actif.status === "running") {
      const lignes = participants.length > 0 ? participants : params.callerIsGm ? await listCombatParticipants(supabase, actif.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: actif.id });
      const sienne = lignes.find((l) => l.entity_id === params.entityId);
      if (sienne) {
        const lu = zTurnUsage.safeParse(sienne.turn_usage);
        const usage = lu.success ? lu.data : EMPTY_TURN_USAGE;
        // V4-166 : un geste daté court (≤ 40 signes, la limite d'un changement signé) ; l'identifiant entier et
        // l'heure ISO en faisaient 61, et la zone d'une joueuse échouait après avoir dépensé l'emplacement.
        const suite = { ...usage, once: { ...usage.once, zone_posee: marqueDeZonePosee(zonePosee.instanceId, Date.now()) } };
        if (params.callerIsGm) await updateCombatParticipant(supabase, sienne.id, { turnUsage: suite as unknown as Json });
        else await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: [{ kind: "turn_usage", id: sienne.id, turn_usage: suite }] });
      }
    }
  }

  // V3.1-183 : le consommable retiré, puis les formes et les invocations (le combat est relu s'il ne l'a pas été).
  if (inventaireApres && ctx.inventoryBlockRow) {
    const ecrit = await updateBlockWithVersionCheck(supabase, {
      id: ctx.inventoryBlockRow.id,
      expectedVersion: ctx.inventoryBlockRow.version,
      display: ctx.inventoryBlockRow.display,
      data: inventaireApres as unknown as Json,
      visibilityLevel: ctx.inventoryBlockRow.visibility_level,
      visibilityScopeId: ctx.inventoryBlockRow.visibility_scope_id,
    });
    if (!ecrit) console.error("Consommable : l'inventaire a changé entre-temps, l'objet n'a pas été retiré", { entityId: params.entityId });
  }
  let phrasesFormes: string[] = [];
  if (plan.plan.effects.some((e) => e.action === "transform" || e.action === "summon")) {
    if (!combatRow) {
      const actif = await getActiveCombatForCampaign(supabase, params.campaignId);
      if (actif && actif.status === "running") {
        combatRow = actif;
        participants = params.callerIsGm ? await listCombatParticipants(supabase, actif.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: actif.id });
      }
    }
    phrasesFormes = await playFormsAndSummons(supabase, {
      campaignId: params.campaignId, combat: combatRow, participants, effects: plan.plan.effects, casterEntityId: params.entityId,
      ruleKey: params.ruleKey, callerIsGm: params.callerIsGm, worldId: campaign.worldId, locale: params.locale,
      ...(moitieDesPvConvoques ? { moitieDesPv: true } : {}),
      ...(sheet.compagnon ? { compagnon: { creatures: sheet.compagnon.creatures, pvGardes: state.companion_hp ?? null } } : {}),
    });
  }

  const targets = cibles.map((id) => {
    const key = `participant:${id}`;
    const sauvegarde = plan.plan.effects.find((e): e is Extract<ResolvedEffect, { action: "saving_throw" }> => e.action === "saving_throw" && e.who === key);
    const attaque = plan.plan.effects.find((e): e is Extract<ResolvedEffect, { action: "attack" }> => e.action === "attack" && e.who === key);
    return {
      participantId: id,
      label: participants.find((p) => p.id === id)?.label ?? id,
      saved: sauvegarde ? sauvegarde.passed : null,
      applied: plan.plan.applied.filter((a) => a.bearer === key).map((a) => a.label),
      ...(attaque ? { hit: attaque.hit } : {}),
      ...(params.callerIsGm && sauvegarde ? { save: { roll: sauvegarde.roll, total: sauvegarde.total, dc: sauvegarde.dc } } : {}),
    };
  });

  // V3.1-165 (ADR 0076) : « lancer un sort » (Compagnon sauvage) joue l'activation du sort nommé, sur soi,
  // sans payer le budget une seconde fois ; un sort lancé ainsi n'en lance pas d'autre (pas de chaîne).
  const lances: string[] = [];
  if (!params.spell?.free) {
    for (const e of plan.plan.effects) {
      // V4-197 (Bouffée : Vol sur une créature au hasard) : un sort lancé sur une cible de la liste la vise.
      if (e.action !== "cast_spell") continue;
      const surLaLigne = e.who.startsWith("participant:") ? e.who.slice("participant:".length) : null;
      if (e.who !== params.entityId && surLaLigne === null) continue;
      const blocs = await resolveEntryBlocksInRuleset(supabase, ctx.rulesetId, e.spell);
      const sort = zActivationBlockData.safeParse(blocs?.blocksByType.get("activation"));
      const premiere = sort.success ? sort.data.activations[0] : undefined;
      if (!premiere) {
        lances.push(...(await castSpellWithoutActivation(supabase, { ...params, combatId, spellKey: e.spell, free: e.free, blocs: blocs?.blocksByType })));
        continue;
      }
      const r = await activateFeature(supabase, {
        ...params,
        ruleKey: e.spell,
        activationId: premiere.id,
        variantId: null,
        targetParticipantIds: surLaLigne !== null ? [surLaLigne] : [],
        skipBudget: true,
        spell: { slotLevel: premiere.cost.slot?.level ?? 0, free: e.free, ...(e.no_concentration ? { sansConcentration: true as const } : {}), ...(e.max_rounds !== undefined ? { maxRounds: e.max_rounds } : {}) },
      });
      lances.push(...(r.ok ? r.changes : [`Le sort « ${e.spell} » n'a pas pu être lancé (${r.reason}).`]));
    }
  }

  // V3.1-165 (ADR 0076) : le budget du tour, en combat — le coût de l'activation, et ce qu'elle accorde (Sursaut d'action).
  // Athlète accompli : du mouvement accordé (mètres), même par une réaction dont le coût se compte ailleurs.
  // V4-133 (ADR 0161) : les effets que cette activation vient de poser ne tombent pas sur l'action qu'elle paie.
  const posesIci = plan.plan.applied.map((a) => `${params.ruleKey}/${a.effectId}`);
  const accorde = plan.plan.effects.flatMap((e) =>
    e.action === "grant_budget" && e.who === params.entityId && (e.kind === "action" || e.kind === "bonus" || e.kind === "movement")
      ? [{ kind: e.kind, amount: e.amount, ...(e.not_magic ? { notMagic: true } : {}) }]
      : []
  );
  const coutDansLAttaque = params.spell !== undefined ? coutDuSortDansLAttaque(sheet, { niveau: activation.cost.slot?.level ?? 0, cost: activation.cost.action }) : { kind: activation.cost.action };
  const budget = params.skipBudget
    ? accorde.length > 0
      ? await spendTurnBudgetFor(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, kind: "none", attacksPerAction: sheet.attacksPerAction, grants: accorde, callerIsGm: params.callerIsGm, callerId: params.callerId, epargner: posesIci })
      : null
    : await spendTurnBudgetFor(supabase, {
        campaignId: params.campaignId,
        actor: { entityId: params.entityId },
        // V4-197 (Attaque supplémentaire de la Vaillance, Magie de guerre) : un sort mineur d'une action se paie comme une attaque ;
        // (Magie de guerre améliorée) un sort de bas niveau, comme deux.
        ...coutDansLAttaque,
        // V4-197 (Magie de guerre) : un sort d'une action lancé ce tour, daté.
        sortDAction: params.spell !== undefined && (activation.cost.action === "action" || activation.cost.action === "magic"),
        attacksPerAction: sheet.attacksPerAction,
        grants: accorde,
        ...(cleLimite ? { limitKey: cleLimite } : {}),
        // V4-130 : entrer en Rage la tient jusqu'à la fin du tour ; imposer une sauvegarde la prolonge.
        effets: ctx.activeEffects.map(briquesDeLEffet),
        // V4-197 (Frappes agiles) : l'Inspiration dépensée par l'action ou l'action Bonus offre une frappe à mains nues ce tour.
        once: [...(ouvreUneFrappeAgile(sheet, { cost: activation.cost.action, spend: plan.plan.spend }) ? [ONCE_FRAPPE_AGILE] : []), ...(activation.offers_attack ? [ONCE_ATTAQUE_OFFERTE] : []), ...(params.ruleKey === RAGE ? [ONCE_RAGE_ENTREE] : []), ...(abilities.length > 0 ? [ONCE_RAGE_PROLONGEE] : []), ...onceAJouer(params.ruleKey, sheet.features, activation.id)],
        callerIsGm: params.callerIsGm,
        // V4-133 (ADR 0161) : payer l'action fait tomber ce qui finit quand on entreprend une action, sauf l'effet que pose cette règle.
        callerId: params.callerId,
        epargner: posesIci,
      });

  // V4-197 (Main guérisseuse) : jouée, elle prend la place d'une frappe du Déluge.
  if (activation.uses_flurry_strike) {
    await reecrireLesUsagesDuTour(supabase, { campaignId: params.campaignId, actor: { entityId: params.entityId }, callerIsGm: params.callerIsGm }, (once, stamp) => frapperDuDeluge(once, stamp).once);
  }

  // V3.1-163 (ADR 0101) : l'activation accordée a été jouée ; son jeton perd un usage, le dernier retire l'effet.
  if (jeton) await consumeGrantedToken(supabase, effetsDuPorteur, { instanceId: jeton.instanceId, bearer: params.entityId, ...(found.token_uses ? { uses: found.token_uses } : {}) });

  // V4-111 (brique A5) : une charge payée était peut-être la dernière d'un objet (d20 du serveur, l'objet détruit sur un 1).
  const derniereCharge = plan.plan.spend.length > 0
    ? await jouerLaDerniereCharge(supabase, { ctx, campaignId: params.campaignId, avant: state.resources, apres: usesApres, actorUserId: params.callerId })
    : [];

  // V4-191 (Perception divine) : un effet `reveal` d'aptitude dit ce que perçoit le personnage, comme une détection lancée.
  const revelations: string[] = [];
  for (const e of plan.plan.effects) {
    if (e.action !== "reveal" || e.who !== params.entityId || e.what === "magic" || !estUneDetection(e.what)) continue;
    revelations.push(
      await revelationSolo(supabase, {
        campaignId: params.campaignId,
        worldId: campaign.worldId,
        locale: params.locale,
        casterEntityId: params.entityId,
        casterName: ctx.entityName,
        spellLabel: activation.label[params.locale] ?? activation.label.fr ?? activation.id,
        reveal: { what: e.what, ...(e.creature_types ? { creature_types: e.creature_types } : {}), range_m: e.range_m },
      }),
    );
  }

  // V4-197 (Observation de l'ennemi) : les défenses de chaque créature visée, lues sur son profil.
  const defensesVisees = plan.plan.effects.flatMap((e) => (e.action === "reveal" && e.what === "defenses" && e.who !== params.entityId ? [e.who] : []));
  if (defensesVisees.length > 0) {
    revelations.push(
      ...(await phrasesDesDefensesRevelees(supabase, {
        cles: [...new Set(defensesVisees)],
        participants,
        worldId: campaign.worldId,
        locale: params.locale,
        lanceur: ctx.entityName,
        regle: activation.label[params.locale] ?? activation.label.fr ?? activation.id,
      })),
    );
  }

  // V4-196 (G2) : une illusion posée par un objet (Tarot fantasmagorique) entre dans la scène du solo.
  const illusionsPosees =
    campaign.mode === "solo"
      ? await illusionsDeLObjetEnSolo(supabase, { campaignId: params.campaignId, casterId: params.entityId, casterName: ctx.entityName, label: ctx.ruleNameByKey?.[params.ruleKey] ?? activation.label[params.locale] ?? activation.label.fr ?? activation.id, ruleKey: params.ruleKey, resolus: plan.plan.effects, callerId: params.callerId })
      : [];
  const illusionsALaTable =
    campaign.mode === "solo" ? [] : plan.plan.effects.flatMap((e) => (e.action === "create_illusion" && e.appearance ? [{ apparence: e.appearance, dd: e.dc }] : []));
  // V4-195 (Glyphe de garde) : à la table, le glyphe va dans les pièges du lieu de la scène, sur l'objet que la phrase
  // nomme : écrit par le MJ, ou signé par le moteur pour une personne qui joue (le bloc « Pièges » lui est fermé).
  const glyphes: string[] = [];
  for (const e of campaign.mode === "solo" ? [] : plan.plan.effects) {
    if (e.action !== "set_trap") continue;
    const chiffres = `${e.dice}d8 ${DAMAGE_TYPE_LABELS_FR[e.damage_type] ?? e.damage_type}, DD ${e.dc}`;
    const scene = await getSceneState(supabase, params.campaignId);
    if (!scene?.locationId) {
      glyphes.push(`${ctx.entityName} trace un glyphe (${e.stores_spell ? "à sort" : chiffres}) : la scène n'a pas de lieu du wiki, le MJ le pose à la main.`);
      continue;
    }
    // V4-195 (Glyphe à sort) : le sort rangé, nommé par la phrase du lancer, dépense son emplacement.
    let range: NonNullable<NonNullable<TrapInstance["sort"]>["range"]> | undefined;
    if (e.stores_spell) {
      const { rangerLeSortDuGlyphe } = await import("@/src/server/services/glypheASort");
      const r = await rangerLeSortDuGlyphe(supabase, { campaignId: params.campaignId, casterId: params.entityId, callerId: params.callerId, text: params.phrase ?? "", emplacement: e.level ?? 3 });
      if (!r.ok) {
        glyphes.push(`${ctx.entityName} trace un glyphe à sort : ${r.phrase} ; le glyphe se dissipe.`);
        continue;
      }
      range = r.range;
    }
    // Le MJ écrit le bloc « Pièges » ; une personne qui joue, qui ne le lit pas, passe par l'écriture signée.
    const { poserLePiegeDuSort, poserLePiegeDuSortSigne } = await import("@/src/server/services/pieges");
    const aPoser = { campaignId: params.campaignId, locationId: scene.locationId, piece: pieceCourante(scene), objet: params.phrase ? objetNomme(params.phrase) : null, cle: e.trap, sort: { dd: e.dc, type: e.damage_type, des: e.dice, ...(range ? { range } : {}) }, userId: params.callerId };
    const pose = params.callerIsGm ? await poserLePiegeDuSort(supabase, aPoser) : await poserLePiegeDuSortSigne(supabase, aPoser);
    const quoi = range ? `un glyphe qui garde ${range.nom}, DD ${e.dc}` : chiffres;
    glyphes.push(pose ? `${ctx.entityName} trace un glyphe (${quoi}) : posé dans les pièges du lieu de la scène.` : `${ctx.entityName} trace un glyphe (${quoi}) : le glyphe n'a pas pu être posé (le lieu a changé entre-temps), le MJ le pose à la main.`);
  }

  // V4-195 (Animation des morts, à la table) : l'emprise de 24 heures notée sur l'état de jeu du lanceur ; le solo a la sienne.
  const phrasesDesMorts =
    campaign.mode !== "solo" && params.ruleKey === ANIMATION_DES_MORTS_TABLE
      ? await animerDesMortsALaTable(supabase, { campaignId: params.campaignId, entityId: params.entityId, entityName: ctx.entityName, callerIsGm: params.callerIsGm, callerId: params.callerId, slotLevel: params.spell?.slotLevel ?? 3, variantId })
      : [];

  // V4-197 (Foulée des fées) : une seule option par téléportation : la place de départ est consommée (ligne relue,
  // le compte du tour a pu changer pendant l'activation).
  if (departLu) {
    const lignes = params.callerIsGm ? await listCombatParticipants(supabase, departLu.combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: departLu.combat.id });
    const ligne = lignes.find((l) => l.id === departLu!.ligneId);
    if (ligne) {
      const usage = turnUsageOf(ligne.turn_usage);
      const apres = { ...usage, once: consommerDepart(usage.once) };
      if (params.callerIsGm) await updateCombatParticipant(supabase, ligne.id, { turnUsage: apres as unknown as Json });
      else await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: [{ kind: "turn_usage", id: ligne.id, turn_usage: apres }] });
    }
  }

  if (teleportSansPlan) {
    const etat = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
    await applyRuntimeStateChange(supabase, { entityId: params.entityId, campaignId: params.campaignId, patch: { resources: { ...etat.resources, [teleportSansPlan]: 0 } }, note: `${activation.label.fr ?? activation.id} : la téléportation a son option`, actor: params.callerIsGm ? "gm" : "player", actorUserId: params.callerId });
  }

  // V4-197 (Arme occulte) : le lien posé sur la ligne du sac, ou l'arme liée remise en main (reprise ailleurs s'il le faut).
  const phrasesDuLien = lienDArme?.ok ? await ecrireLeLienDArme(supabase, lienDArme, { entityId: params.entityId, entityName: ctx.entityName, callerId: params.callerId }) : [];

  return {
    ok: true,
    targets,
    ...(choixDeTable ? { tirageAuChoix: choixDeTable } : {}),
    changes: [...avertissements, ...phrasesDuChoix, ...phrasesDuLien, ...(jetDObjet ? [phraseDUtilisation(jetDObjet)] : []), ...revelations, ...illusionsPosees, ...glyphes, ...phrasesDesMorts, ...(souvenir ? [souvenir.fait] : []), ...(pactePatch.pact_slots_used !== undefined ? [`${pacteRendus} emplacement(s) de pacte rendu(s).`] : []), ...emplacementsRendus.map((r) => (r.rendus > 0 ? `Emplacement de niveau ${r.niveau} rendu.` : `Aucun emplacement de niveau ${r.niveau} dépensé : rien à rendre.`)), ...outcome.changes, ...phrasesTeleport, ...phrasesTransferts, ...phrasesDissipees, ...phrasesFormes, ...phrasesPartage, ...tropGrands, ...phrasesObjets, ...lances, ...derniereCharge, ...(budget?.interdit ? [`Interdit par son état (${budget.interdit}) : le MJ tranche.`] : budget?.over ? ["Budget du tour dépassé : le MJ tranche."] : [])],
    applied: plan.plan.applied.map((a) => ({ bearer: a.bearer, label: a.label })),
    // Après un regain (Rage persistante), les compteurs écrits, pas ceux du plan.
    used: usesApres,
    overBudget: budget?.over ?? false,
    ...(annonces.length > 0 ? { annonces } : {}),
    ...(illusionsALaTable.length > 0 ? { illusions: illusionsALaTable } : {}),
    ...(retenue.aRepartir ? { reserve: retenue.aRepartir } : {}),
  };
}

/** Le porteur EN BASE d'un effet : le personnage qui active, un PJ du combat par son entité, toute autre instance par elle-même. */
function bearerOf(
  effet: ActiveDurableEffect,
  participants: readonly CombatParticipantRow[],
  pcEntityIds: ReadonlySet<string>
): { entityId: string } | { participantId: string } {
  if (!effet.bearer.startsWith("participant:")) return { entityId: effet.bearer };
  const id = effet.bearer.slice("participant:".length);
  const p = participants.find((x) => x.id === id);
  if (p?.entity_id && pcEntityIds.has(p.entity_id)) return { entityId: p.entity_id };
  return { participantId: id };
}

/**
 * V3.1-196 (ADR 0098) — « lancer un sort » quand le sort n'a pas d'activation
 * (presque tous les sorts importés) : il passe par le chemin ordinaire d'un sort
 * à sauvegarde, le jet ciblé — DD de sorts du lanceur, demande de sauvegarde à
 * la cible, échecs imposés (Mante de majesté) compris. Une fois par cible de
 * l'aptitude. Gratuit si l'effet le dit : ni emplacement, ni sort connu exigé.
 * Ce qui ne passe pas est dit, jamais tu.
 */
async function castSpellWithoutActivation(
  supabase: TypedClient,
  p: {
    campaignId: string;
    callerId: string;
    callerIsGm: boolean;
    locale: Locale;
    entityId: string;
    targetParticipantIds: readonly string[];
    combatId: string | null;
    spellKey: string;
    free: boolean;
    blocs: ReadonlyMap<string, unknown> | undefined;
  }
): Promise<string[]> {
  const aLaMain = (pourquoi: string) => [`Le sort « ${p.spellKey} » est à jouer à la main : ${pourquoi}.`];
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  if (!ctx) return aLaMain("fiche introuvable");
  const mecanique = await readSpellMechanics(supabase, { rulesetId: ctx.rulesetId, spellKey: p.spellKey });
  if (!mecanique?.save) return aLaMain("sa fiche ne déclare ni activation ni sauvegarde");
  if (!p.combatId) return aLaMain("hors combat, aucune cible à faire sauvegarder");
  if (p.targetParticipantIds.length === 0) return aLaMain("aucune cible choisie");
  const lu = zSpellCastingBlockData.safeParse(p.blocs?.get("spell_casting"));
  const niveau = lu.success ? lu.data.level : 0;
  const lignes: string[] = [];
  for (const targetId of p.targetParticipantIds) {
    const r = await resolveTargetedRoll(supabase, {
      campaignId: p.campaignId,
      combatId: p.combatId,
      callerId: p.callerId,
      locale: p.locale,
      // V3.1-200 (ADR 0099) : une joueuse aussi ; sa demande de sauvegarde passe par un changement signé.
      callerIsGm: p.callerIsGm,
      ...(p.free ? { freeCast: true } : {}),
      input: {
        kind: "spell_save",
        actor: { kind: "character", entityId: p.entityId },
        action: { kind: "spell", spellKey: p.spellKey, slotLevel: niveau },
        targetId,
        advantage: "normal",
        critical: false,
        secret: false,
      },
    });
    // V4-195 (Motif hypnotique) : une cible qui ne peut pas voir le sort n'est pas prise ; les autres jouent.
    if (!r.ok && r.detail?.refusal === "condition_excluded") {
      lignes.push(`Le sort « ${p.spellKey} » ne prend pas une cible ${nomDEtat(r.detail.value).toLowerCase()}·e : elle ne peut pas le voir.`);
      continue;
    }
    lignes.push(...(r.ok ? [...r.facts, ...r.changes] : [`Le sort « ${p.spellKey} » n'a pas pu être lancé (${r.reason}).`]));
  }
  return lignes;
}

/** V4-166 — la marque datée d'une zone posée sur la ligne de son lanceur : le début de son identifiant et l'instant en base 36 (≤ 40 signes). */
export function marqueDeZonePosee(instanceId: string, maintenant: number): string {
  return `${instanceId.slice(0, 8)}@${maintenant.toString(36)}`;
}
