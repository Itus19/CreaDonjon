import { fauvesDeLAttaque } from "@/src/server/services/fauvesDuCoup";
import { noterLesManifestations } from "@/src/server/services/savoirDesObjets";
import { casserLArme } from "@/src/server/services/casseDArme";
import { nomAssemble } from "@/src/i18n/butinFr";
import { armeDuSac } from "@/src/core/butin/objetAssemble";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { etatsVusPar } from "@/src/core/rules/reveleALaSource";
import { typeDeCreatureSrd } from "@/src/core/rules/targetRestriction";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { avantageDeSauvegardeDeLaFiche, avantageDeTestDeLaFiche, totalDeLaFiche } from "@/src/core/rules/jetsDeLaFiche";
import { attaqueIrresistible } from "@/src/core/rules/faveursEpiques";
import { feetToPlanMetres } from "@/src/core/rules/geometry";
import { allieAuContact, jetEnSituation, lisLeTypeDeLaCible, lisLesMarques, litLaSituation, testEnSituation, type FaitsDuJet, type ModificateurEnSituation } from "@/src/core/rules/situation";
import { cibleNAPasJoue as cibleNAPasJoueDansLOrdre } from "@/src/server/services/combatOrder";
import { effetsDuCombat, marquesSurLaCible } from "@/src/server/services/marquesEtTransferts";
import { MARQUE_DU_CHASSEUR, PROIE_SUPERIEURE } from "@/src/core/rules/rodeur";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { expirerApresGeste, expirerLesEffetsDeLaSource } from "@/src/server/services/effectExpiry";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import type { DiceRollKind } from "@/src/core/dice/rollAttribution";
import { combineAdvantage } from "@/src/core/rules/action";
import { bottesALaPose, bottesALaResolution } from "@/src/server/services/soloBottes";
import { consultOracle, oracleFact, type OracleLikelihood } from "@/src/core/rules/oracle";
import { presentsIci } from "@/src/core/rules/scenePresence";
import "server-only";
import { echangeDit } from "@/src/server/services/echangeDit";
import { faitsRecueillis, recueillir } from "@/src/server/services/recueilDesFaits";
import { fait, genreDeLaFiche, rangerLesFaits, ref, type FaitNarrable, type Ref } from "@/src/core/plume/fait";
import { definitionsDEtatsDuRuleset } from "@/src/server/services/definitionsDEtats";
import { applyTrade, readInventorySnapshot } from "@/src/server/services/inventoryActions";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { weaponRollProperties } from "@/src/core/rules/srdMapping";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { attackVerdict, estObjetDeSort } from "@/src/core/rules/targeting";
import { posOf } from "@/src/server/services/zonesLecture";
import { lirePanVise } from "@/src/server/services/pansDeMur";
import { cleDansLesDefinitions, combinerTous, critiqueSelonEtats, estAuContact, profilDEtats, situationDAttaque, type SituationDAttaque } from "@/src/core/rules/etats";
import { conditionsWithSource } from "@/src/core/rules/forcedSaveFailure";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import type { Locale } from "@/src/i18n/request";
import {
  ABILITY_LABELS,
  SKILL_ABILITIES,
  usesProficiency,
  lightExtraAddsAbility,
  rollBonus,
  type Ability,
  type BonusDie,
  type Skill,
  type Source,
} from "@/src/core/rules/sheet";
import { SKILL_LABELS_FR, INTENT_VERBS_FR, INTENT_HYPOTHETICAL_MARKERS_FR, SPELL_CAST_VERBS_FR, TRADE_VERBS_FR, TRADE_TAB_TERMS_FR, formatCpFr } from "@/src/i18n/fr";
import { addToTab, clearTabAt, tabAt, tabTotalCp } from "@/src/core/rules/tab";
import { putSceneState } from "@/src/server/repos/sceneStates";
import { type IntentAction, type IntentTarget } from "@/src/core/rules/intent";
import { testActionsFr } from "@/src/i18n/testsDeLaFiche";
import { autoSuccess, dcForTier, type CheckTier } from "@/src/core/rules/checkDifficulty";
import { dcDetailFr, type DcDetail } from "@/src/core/rules/fineDc";
import { ddFinDuTest } from "@/src/server/services/fineDc";
import type { ResolvedEffect, FiredEvent } from "@/src/core/rules/triggers";
import { flooredRng, lightExtraDamageMod, resolveCheckRoll, resolveDamageRoll, separerDesTypes, modsDeLaFiche, weaponAttackAbility, type AdvantageState } from "@/src/core/rules/action";
import { deDeBonusSigne, lancerUnDeDeBonus, rollDice } from "@/src/core/dice/roll";
import { armeDeLIncantation, choisitLeRadiant, desRadiantsDuCoupAuBut } from "@/src/core/rules/coupAuBut";
import { choisitLaForce, frappeSousLaCrosse } from "@/src/core/rules/crosseDesDruides";
import { offrirRelance, trancherRelance } from "@/src/core/rules/inspirationHeroique";
import { apprendreDuTour } from "@/src/server/services/pratique";
import { nombresDeLArme, plancherDuD20DuTest } from "@/src/core/rules/competences";
import { UNARMED_ACTION_ID, UNARMED_TERMS_FR } from "@/src/core/rules/unarmedStrike";
import { armesDAptitude, estArmeDAptitude } from "@/src/core/rules/armesDAptitude";
import { termesDAttaqueDeBete } from "@/src/core/rules/druide";
import { eventsForCheck, eventsForSave } from "@/src/core/rules/gameEvents";
import { parseFormula } from "@/src/core/formula/parser";
import type { TraceStep } from "@/src/core/formula/evaluate";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { PendingRequest, PendingRequestKind } from "@/src/core/schemas/runtimeState";
import {
  mainsNuesDe,
  armeDuPersonnage,
  mainsNuesEnArme,
  changeInspiration,
  resolveCharacterActionContext,
  rollWeaponAttack,
  rollWeaponDamage,
  type ActionErrorReason,
  type CharacterActionContext,
} from "@/src/server/services/characterActions";
import {
  fireForRoll,
  rollAbilityCheck,
  rollSavingThrow,
  rollSkillCheck,
  faitsDuTestVise,
  type CheckRollErrorReason,
  type RollOutcome,
} from "@/src/server/services/checkRolls";
import { resolveBlockReferences } from "@/src/server/services/referenceChips";
import { fraisJusquA } from "@/src/core/nature/traque";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { CleDeSujet, EchangeDuTour } from "@/src/core/rules/conversation";
import { comprisIci } from "@/src/core/rules/langues";
import { comprisDe, porteeDeLaParole } from "@/src/core/rules/languesDUnePersonne";
import { charmeeParLaSource, COMPETENCES_SOCIALES, DEMANDES, noterInfluenceRatee, type Demande } from "@/src/core/rules/influence";
import { cibleDuTestSolo } from "@/src/server/services/rodeurSolo";
import { marquesDeLaCibleSolo, secondeProie } from "@/src/server/services/rodeurEnCombat";
import { marcheNoirApresTour } from "@/src/server/services/marcheNoir";
import { milieuCherche } from "@/src/server/services/milieux";
import { paroleAuDe } from "@/src/server/services/bruits";
import { apresUnAchatALEtal, etalDIci, gemmesReprises } from "@/src/server/services/etalDesObjets";
import { apresUnAchatRare, apresUneVenteRare, objetsRaresDIci, retenirLEstimation } from "@/src/server/services/connaisseurs";
import { engagerIci, servicesDuLieu } from "@/src/server/services/servicesDuLieu";
import { compterUnLancer, usagesRestants } from "@/src/core/rules/sortsPayants";
import { cleDUsage } from "@/src/core/rules/npcSpells";
import { lancerUnSortPaye } from "@/src/server/services/npcSpellCasting";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { sceneAGarder, villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import { zPriceListBlockData } from "@/src/core/schemas/blocks/priceList";
import type { CarteAuMarche } from "@/src/core/economie/prix";
import { commerceDIci, marchander, type CommerceDIci } from "@/src/server/services/comptoir";
import { noterDesVentes } from "@/src/core/economie/negoce";
import { carteDeLaScene, offresAuCatalogue } from "@/src/server/services/marche";
import { totalValueCp } from "@/src/core/rules/currency";
import { lotsFr } from "@/src/i18n/denreesFr";
import { prixDeRevente, splitCp, tradeForGift, tradeForOffer, tradeForSale, tradeForTab, type TradeCatalog, type TradeDirection } from "@/src/core/rules/tradeIntent";
import type { Trade, TradeMissing } from "@/src/core/rules/trade";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { getCombatById, getCombatParticipantById, listCombatsForCampaign, listCombatParticipants, updateCombatParticipant } from "@/src/server/repos/combats";
import { zonePoint } from "@/src/core/rules/rollWindow";
import { conditionSournoise, SNEAK_ATTACK } from "@/src/core/rules/roublard";
import { frappesALaPose } from "@/src/server/services/frappeMalicieuseSolo";
import { barbareALaPose, barbareALaTouche } from "@/src/server/services/barbareSolo";
import { poisonALaTouche } from "@/src/server/services/afflictionsSolo";
import { moineALaPose } from "@/src/server/services/moineSolo";
import { armeSacreeALaPose } from "@/src/server/services/armeSacree";
import { refusDeSeCacherSolo, seCacherEnCombatSolo } from "@/src/server/services/seCacherSolo";
import { etudeALaPose, influenceALaPose } from "@/src/server/services/influenceSolo";
import { testAvecOutil } from "@/src/core/rules/outils";
import { outilSrd } from "@/src/core/rules/actionsSrd";
import { DD_SE_CACHER } from "@/src/core/rules/cache";
import { estSourd, perceptionConditions, testDemandeLOuie } from "@/src/core/rules/perception";
import { sortAReconnaitreChez } from "@/src/server/services/npcSpellCasting";
import { carteDInitiative } from "@/src/core/rules/combatSoloVue";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { insertDiceRoll } from "@/src/server/repos/diceRolls";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { serverRng } from "@/src/server/services/rng";
import { ddOpposeDuPnj } from "@/src/server/services/npcChecks";
import { attaqueAuCorpsACorps, soloCritRange, soloRollWindow } from "@/src/server/services/soloRollWindow";
import { detournerLAttaque, devierLeProjectile, paradeDuPnj, sanctuaireContreLePj } from "@/src/server/services/opportunite";
import { antennesReflexes, protectionDuGardien } from "@/src/server/services/protectionEtAntennes";
import { tirALaPose, tirerUneMunition } from "@/src/server/services/tirDuPj";
import { choseABriserNommee } from "@/src/core/rules/chosesABriser";
import { avecCoupAuContact, choseVisee, frapperLaChoseVisee, lancerLArmeAuSol } from "@/src/server/services/armesEnJeuSolo";
import { assommeDemande, IMPROVISED_ACTION_ID, maitriseDeLArme, TERMES_IMPROVISES_FR } from "@/src/core/rules/armesEtArmures";
import { ouvrirCombatSolo, retirerCombatNonEngage } from "@/src/server/services/soloCombatOpening";
import { abriDeLaCible, murQuiArreteLeTirSolo } from "@/src/server/services/scenePlan";
import { abriApresLesRegles } from "@/src/core/rules/abri";
import { estUnProjectile } from "@/src/core/rules/zones";
import { armeMagique } from "@/src/core/rules/sheet";
import { COVER_LABEL_FR } from "@/src/i18n/fr";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { isDying } from "@/src/core/rules/deathSaves";
import { getRuntimeState } from "@/src/server/repos/runtimeState";
import { jouerALInitiative } from "@/src/server/services/aLInitiative";
import { castSoloSpell, loadSpellBook, spellIntentActions, type SpellErrorReason, type SpellRefusal } from "@/src/server/services/soloSpells";
import { surPlace } from "@/src/server/services/lieuxDeMagie";
import type { TargetId, IntentTargetDetail, IntentBarData, TurnRecord } from "@/lib/solo/types";

type TypedClient = SupabaseClient<Database>;

/**
 * V3-B1 — La barre d'intention, cote serveur.
 *
 * Le ticket repond au trou le plus grave de l'ADR 0009 : « rien dans
 * l'ecran ne force son usage : la garantie "le modele ne calcule rien" ne
 * tient que si l'humain pense a toujours fournir le fait ». Ce module est
 * la reponse, et elle est structurelle plutot que disciplinaire — la
 * mecanique n'est pas une case a cocher qu'on oublie, c'est le chemin.
 *
 * Deux temps, et l'ordre n'est pas negociable :
 *
 *   LIRE la phrase — `interpretIntent`, noyau pur, execute par l'ecran.
 *     Aucun de, aucune ecriture, aucun aller-retour.
 *   EXECUTER le choix retenu — `executeIntent`, ici. Le seul a lancer,
 *     et il ne recoit jamais une phrase a deviner.
 *
 * Ce que ce module ne fait pas, volontairement :
 *
 * - **Il n'appelle aucun modele.** Ni pour lire l'intention (la
 *   correspondance est deterministe, le repli est l'action libre), ni pour
 *   raconter. La narration est V3-B2 ; elle partira des `facts` journalises
 *   ici, donc apres la resolution, jamais avant.
 * - **Il n'applique rien a la cible.** Les PV du gobelin ne bougent pas :
 *   appliquer est V3-B2. B1 etablit des faits et les consigne.
 */

export type { TargetId, IntentTargetDetail, IntentBarData, TurnRecord };

/**
 * V3-B2 : le meme enregistrement, plus ce que la resolution a REVEILLE.
 * Les effets ne traversent pas jusqu'au client — seule la boucle de tour
 * les applique, et c'est elle qui dit ensuite ce qui a change.
 */
export interface ResolvedTurnRecord extends TurnRecord {
  effects: ResolvedEffect[];
  /** V4-119 : sans plan, la cible repoussée (botte Poussée) change de zone ; la boucle de tour l'écrit dans la scène. */
  zoneForcee?: { entityId: string; zone: "engaged" | "near" | "far" };
  /** V4-113 : sans plan, les zones vis-à-vis du personnage après un sort qui pousse ou téléporte ; la boucle de tour les écrit. */
  zonesForcees?: Record<string, "engaged" | "near" | "far">;
}

/** V4-197 — le plancher du d20 d'un test de cette caractéristique, lu sur la fiche (Forme stellaire : Dragon), porté par la demande. */
function plancherDuTest(sheet: { planchersDuD20?: Readonly<Record<string, number>> }, ability: string, skill?: string): { d20_floor?: { value: number; label: string } } {
  const v = plancherDuD20DuTest(sheet, ability, skill);
  return v ? { d20_floor: { value: v, label: "Plancher du d20" } } : {};
}

/** V4-195 (Crosse des druides) : un gourdin ou un bâton sous le sort, et la phrase demande la force (à chaque coup). */
function frappeEnForce(ctx: CharacterActionContext, itemId: string, phrase: string): boolean {
  if (!choisitLaForce(phrase)) return false;
  const item = ctx.inventoryData?.items.find((i) => i.id === itemId);
  const ref = item ? itemRef(item) : null;
  return ref?.kind === "rule" && frappeSousLaCrosse(ref.key, ctx.sheet.armeDeSort);
}

function itemRef(item: InventoryItem): BlockReference | null {
  return (item as { ref?: BlockReference }).ref ?? null;
}

/** Meme motif que `itemRef` — recopie plutot qu'importee (`characterActions.ts` ne l'exporte pas), meme profil que `itemRef`/`itemLabel` deja dupliques ailleurs (inventoryItem.ts, cote client). */
function itemLabel(item: InventoryItem, ruleNameByKey?: Record<string, string>): string {
  if (item.artefact) return item.artefact.name;
  const label = (item as { label?: string }).label;
  if (label) return label;
  const ref = itemRef(item);
  // Le nom français de la fiche de règle quand il est connu ; la clé SRD seulement en dernier repli.
  if (ref) return ref.kind === "rule" ? nomAssemble(ruleNameByKey?.[ref.key] ?? ref.key, item) : ref.id;
  return "";
}

/**
 * Les mots qui designent une cible : son nom, et son nom sans le numero
 * de rang.
 *
 * Constate en jouant (22 septembre) : le moteur ne reconnaissait pas « le
 * gobelin » pour une ligne de combat nommee « Gobelin 2 », alors que c'est
 * exactement ainsi qu'on parle a une table. La correspondance reste
 * EXACTE — on ajoute un terme, on n'assouplit pas la regle : « Gobelin 2 »
 * l'emporte toujours sur « Gobelin » quand les deux sont ecrits, puisque
 * `detectEntityReferences` prefere la plus longue.
 *
 * Quand deux gobelins repondent au meme « gobelin », c'est le premier de
 * l'ordre d'initiative qui est propose, et l'ecran laisse corriger d'un
 * clic — jamais un tirage au sort.
 */
function targetTerms(label: string): string[] {
  // V4-179 : un pan de mur (« Mur de pierre, pan 3 ») se dit par le nom du mur, ou « le mur ».
  const pan = /^(.+), pan \d+$/.exec(label);
  if (pan) return [...new Set([label, pan[1]!, "mur"])];
  // V4-181 : la couche du dessus d'un mur en couches (« Mur prismatique, couche rouge ») se dit aussi « la couche rouge ».
  const couche = /^(.+), (couche [^,]+)$/.exec(label);
  if (couche) return [...new Set([label, couche[1]!, couche[2]!, "mur"])];
  const withoutRank = label.replace(/\s+\d+$/, "").trim();
  // V3.2-97 : « les gobelins » désigne toute la bande — un sort de zone les touche tous.
  return withoutRank !== "" && withoutRank !== label ? [...new Set([label, withoutRank, pluralFr(withoutRank)])] : [label];
}

/** Le pluriel régulier d'un nom (« gobelin » → « gobelins », « bandeau » → « bandeaux ») ; un nom en -s, -x ou -z ne change pas. */
function pluralFr(word: string): string {
  return /[sxz]$/i.test(word) ? word : /(au|eu)$/i.test(word) ? `${word}x` : `${word}s`;
}

/**
 * Les cibles possibles d'un tour : les participants du combat en cours
 * d'abord, les presents de la scene ensuite.
 *
 * Pourquoi les deux. La scene (V3-A4) est la source de verite de « qui est
 * la », mais **rien ne la fait encore avancer** — c'est le lot B, et B1 en
 * est le premier ticket. Le combat, lui, porte des adversaires reels
 * aujourd'hui, avec leur CA : sans eux, une barre d'intention n'aurait
 * personne a viser et ne se jouerait pas. On lit donc les deux, le combat
 * en premier parce qu'il est le seul a donner une CA.
 */
/**
 * V4-105 (D9, D10) — ce que les états font à une attaque du personnage solo
 * contre une ligne du combat : lus sur les deux lignes (le personnage et sa
 * cible), et la source d'un Charmé, d'un Effrayé ou d'un Empoigné dans ses
 * effets, seulement s'il en porte un. `null` hors combat ou sans cible du
 * combat. Coût : deux lectures, une troisième pour un lien à la source.
 */
async function etatsPourLAttaque(
  supabase: TypedClient,
  params: { entityId: string; target: IntentTargetDetail | null; ctx: CharacterActionContext; itemId: string },
): Promise<SituationDAttaque | null> {
  if (!params.target?.id.startsWith("participant:")) return null;
  const ligneCible = await getCombatParticipantById(supabase, params.target.id.slice("participant:".length));
  if (!ligneCible) return null;
  const lignes = await listCombatParticipants(supabase, ligneCible.combat_id);
  const lignePj = lignes.find((p) => p.entity_id === params.entityId);
  const cles = (row: { conditions: unknown } | undefined) => (Array.isArray(row?.conditions) ? row.conditions.filter((c): c is string => typeof c === "string") : []);
  // V4-124 : les états du ruleset (leur fiche) ; un état lié à sa source est celui dont la fiche porte un lien (D10).
  const definitions = await definitionsDEtatsDuRuleset(supabase, params.ctx.rulesetId);
  const liees = cles(lignePj).some((c) => definitions[cleDansLesDefinitions(c, definitions)]?.source_link !== undefined);
  const effets =
    liees && lignePj && params.ctx.campaignId
      ? await listFeatureEffectsForBearers(supabase, { campaignId: params.ctx.campaignId, entityIds: [params.entityId], participantIds: [lignePj.id] })
      : [];
  // V4-193 (Protection contre le mal et le bien) : un état posé par une source des types retenus n'a aucun effet ;
  // le type de chaque source est lu sur sa fiche allégée, seulement quand le personnage porte une telle protection.
  const protections = effets.flatMap((r) => {
    const e = effectFromRow(r, params.entityId);
    return e?.immuniteContre ? [{ sourceId: e.source, immuniteContre: e.immuniteContre }] : [];
  });
  const typesDesSources = new Map<string, string>();
  if (protections.length > 0) {
    const sources = conditionsWithSource(cles(lignePj), effets).flatMap((c) => (c.sourceId ? [c.sourceId] : []));
    const lignesSources = sources.flatMap((id) => {
      const nu = id.startsWith("participant:") ? id.slice("participant:".length) : id;
      const l = lignes.find((x) => x.id === nu || x.entity_id === nu);
      return l?.entity_id && l.entity_id !== params.entityId ? [{ id, entityId: l.entity_id }] : [];
    });
    const fiches = lignesSources.length > 0 ? await listBlocksByTypeForEntities(supabase, lignesSources.map((l) => l.entityId), "statblock") : [];
    for (const l of lignesSources) {
      const fiche = zStatblockBlockData.safeParse(fiches.find((b) => b.entity_id === l.entityId)?.data);
      const type = fiche.success && fiche.data.creature_type ? typeDeCreatureSrd(fiche.data.creature_type) : null;
      if (type) typesDesSources.set(l.id, type);
    }
  }
  // V4-195 (Épine mentale) : une cible Invisible ou Cachée que le personnage a révélée (sa source) ne l'est pas pour lui ;
  // ses effets ne se lisent que dans ce cas (une lecture de plus).
  const porteurCible = `participant:${ligneCible.id}`;
  const etatsDeLaCible = cles(ligneCible).some((c) => ["invisible", "hidden"].includes(c.toLowerCase().split(":")[0]!)) && params.ctx.campaignId
    ? etatsVusPar(
        cles(ligneCible),
        (await listFeatureEffectsForBearers(supabase, { campaignId: params.ctx.campaignId, entityIds: [], participantIds: [ligneCible.id] })).flatMap((r) => {
          const e = effectFromRow(r, porteurCible);
          return e ? [e] : [];
        }),
        porteurCible,
        [params.entityId],
      )
    : cles(ligneCible);
  const tenue = armeDuPersonnage(params.ctx, params.itemId);
  const arme = "error" in tenue ? null : tenue.weapon;
  const parSesEtats = situationDAttaque({
    // V4-125 : Caché (Se cacher, règles 2024) donne l'état Invisible : l'avantage à l'attaque.
    // V4-146 : un état dont sa fiche l'immunise (sa propre Aura de dévotion) ne compte pas.
    assaillant: profilDEtats({
      conditions: conditionsWithSource(cles(lignePj).map((c) => (perceptionConditions([c])[0] === "hidden" ? "invisible" : c)), effets),
      immunites: params.ctx.sheet.conditionImmunities,
      definitions,
      ...(protections.length > 0 ? { effets: protections, typeDeLaSource: (id: string) => typesDesSources.get(id) ?? null } : {}),
    }),
    cible: profilDEtats({ conditions: etatsDeLaCible.map((key) => ({ key, sourceId: null })), definitions }),
    cibleIds: [`participant:${ligneCible.id}`, ligneCible.id, ...(ligneCible.entity_id ? [ligneCible.entity_id] : [])],
    auContact: estAuContact({ corpsACorps: !arme?.isRanged }),
    // La fiche du personnage ne porte pas encore les modificateurs de ses états : ils sont lus ici.
    jetsPropres: true,
  });
  // V4-197 (Invocation de réplique) : sa réplique sur le plan distrait la cible ; ses propres effets, déjà lus, sans lecture de plus.
  const distraite = lignePj ? fauvesDeLAttaque({ effets: params.ctx.activeEffects, lignes, pcEntityIds: new Set([params.entityId]), attaquant: lignePj, cible: ligneCible }) : null;
  const avecLaReplique = distraite ? { ...parSesEtats, avantage: combinerTous(parSesEtats.avantage, distraite.avantage), raisons: [...parSesEtats.raisons, ...distraite.raisons] } : parSesEtats;
  // V4-106 (E7) : les modificateurs en situation de sa fiche (cible À terre, allié au contact de la cible sur le plan).
  if (params.ctx.sheet.situationalModifiers.length === 0 || !lignePj) return avecLaReplique;
  const posDe = (row: CombatParticipantRow) => (row.pos_x !== null && row.pos_y !== null ? { x: Number(row.pos_x), y: Number(row.pos_y) } : null);
  const allies = lignes.filter((p) => p.id !== lignePj.id && p.id !== ligneCible.id && p.is_ally === lignePj.is_ally && (p.hp_current ?? 1) > 0);
  // V4-173 : Chasseur précis, les marques qu'il a posées sur sa cible (Marque du chasseur), lues seulement si sa fiche en demande une.
  const pcIds = new Set([params.entityId]);
  const marquesLues =
    lisLesMarques(params.ctx.sheet.situationalModifiers) && params.ctx.campaignId
      ? marquesSurLaCible(
          await effetsDuCombat(supabase, { campaignId: params.ctx.campaignId, combatId: ligneCible.combat_id, participants: lignes, pcEntityIds: pcIds, callerIsGm: true }),
          ligneCible,
          params.entityId,
          pcIds,
        )
      : null;
  const enSituation = jetEnSituation(params.ctx.sheet.situationalModifiers, ["attack", "attack.weapon"], {
    ...(marquesLues ? { marques: marquesLues.marques } : {}),
    situations: [
      ...(allieAuContact(posDe(ligneCible), allies.map((p) => ({ pos: posDe(p), conditions: cles(p) })), definitions) ? (["ally_adjacent_to_target"] as const) : []),
      ...(marquesLues?.situations ?? []),
      ...((await cibleNAPasJoue(supabase, { mods: params.ctx.sheet.situationalModifiers, lignes, attaquant: lignePj, cible: ligneCible })) ? (["target_not_acted"] as const) : []),
      // V4-197 (Foulée d'ombre) : une arme qui n'est pas un tir.
      ...(arme && !arme.isRanged ? (["melee_attack"] as const) : []),
    ],
    porteur: cles(lignePj),
    cible: cles(ligneCible),
    definitions,
    // V4-95 : le type de la cible, lu seulement si une règle de sa fiche le vise (l'Armure démoniaque contre un démon).
    ...(lisLeTypeDeLaCible(params.ctx.sheet.situationalModifiers)
      ? { typesDeCible: await (await import("@/src/server/services/targetedRoll")).etiquettesDeLaCible(supabase, { target: ligneCible, isPc: false, worldId: params.ctx.worldId, locale: "fr" }) }
      : {}),
  });
  if (enSituation.avantage === "normal") return avecLaReplique;
  return { ...avecLaReplique, avantage: combinerTous(avecLaReplique.avantage, enSituation.avantage), raisons: [...avecLaReplique.raisons, ...enSituation.raisons] };
}

/** V4-197 (Assassinat) : la cible n'a pas encore joué au premier round ; le combat n'est lu que si la fiche le demande. */
async function cibleNAPasJoue(
  supabase: TypedClient,
  p: { mods: readonly ModificateurEnSituation[]; lignes: readonly CombatParticipantRow[]; attaquant: CombatParticipantRow | undefined; cible: CombatParticipantRow }
): Promise<boolean> {
  if (!litLaSituation(p.mods, "target_not_acted")) return false;
  const combat = await getCombatById(supabase, p.cible.combat_id);
  return combat ? cibleNAPasJoueDansLOrdre(combat, p.lignes, p.attaquant, p.cible) : false;
}

/**
 * V4-125 — la condition de l'Attaque sournoise d'une attaque solo qui touche :
 * l'avantage du jet, ou un allié du personnage (ligne alliée du combat, pas
 * Neutralisée) dans la même zone que la cible. Rien n'est lu sans aptitude
 * qui en dépende, ni quand l'avantage tranche ; sinon les lignes du combat et
 * la scène. `undefined` : on ne sait pas (pas de zone), la fenêtre propose.
 */
async function sournoiseEnSolo(supabase: TypedClient, params: { ctx: CharacterActionContext; pending: PendingRequest; campaignId: string }): Promise<boolean | undefined> {
  const enDepend = params.ctx.sheet.features.some((f) => f.activation?.activations.some((a) => a.trigger?.on === "roll" && a.trigger.edge === true));
  if (!enDepend) return undefined;
  const avantage = params.pending.advantage ?? "normal";
  if (avantage !== "normal" || !params.pending.target_id?.startsWith("participant:")) return conditionSournoise({ avantage, allies: [] });
  const ligneCible = await getCombatParticipantById(supabase, params.pending.target_id.slice("participant:".length));
  if (!ligneCible) return false;
  const [lignes, scene] = await Promise.all([listCombatParticipants(supabase, ligneCible.combat_id), getSceneState(supabase, params.campaignId)]);
  const zoneDe = (entityId: string | null) => (entityId ? scene?.present.find((p) => p.entityId === entityId)?.zone : undefined);
  const zoneCible = zoneDe(ligneCible.entity_id);
  const etatsDe = (row: { conditions: unknown }) => (Array.isArray(row.conditions) ? row.conditions.filter((c): c is string => typeof c === "string") : []);
  return conditionSournoise({
    avantage,
    allies: lignes
      .filter((l) => l.is_ally && l.id !== ligneCible.id && l.entity_id !== params.ctx.entityId)
      .map((l) => {
        const zone = zoneDe(l.entity_id);
        return {
          conditions: [...etatsDe(l), ...(l.hp_current === 0 ? ["unconscious"] : [])],
          distanceM: zone && zoneCible ? Math.hypot(zonePoint(zone).x - zonePoint(zoneCible).x, zonePoint(zone).y - zonePoint(zoneCible).y) : null,
        };
      }),
  });
}

async function loadTargets(
  supabase: TypedClient,
  params: { campaignId: string | null; actorEntityId: string; scene: SceneState | null }
): Promise<IntentTargetDetail[]> {
  if (!params.campaignId) return [];

  const details: IntentTargetDetail[] = [];
  const seenEntityIds = new Set<string>([params.actorEntityId]);

  const combats = await listCombatsForCampaign(supabase, params.campaignId);
  const running = combats.find((c) => c.status === "running");
  if (running) {
    const lignes = await listCombatParticipants(supabase, running.id);
    // V4-179 (esquisse A) : un mur qu'on brise se vise par son pan debout le plus proche du personnage (« je frappe le mur »).
    // Coût : les effets du combat, seulement quand un objet de sort est sur le plan.
    const moi = lignes.find((l) => l.entity_id === params.actorEntityId);
    const depuis = moi ? posOf(moi) : null;
    const pcs = new Set([params.actorEntityId]);
    for (const participant of lignes) {
      if (participant.entity_id && seenEntityIds.has(participant.entity_id)) continue;
      if (participant.entity_id) seenEntityIds.add(participant.entity_id);
      if (estObjetDeSort(participant) && depuis) {
        const pan = await lirePanVise(supabase, { campaignId: params.campaignId, combatId: running.id, lignes, pcEntityIds: pcs, callerIsGm: true, objet: participant, rang: { depuis } }).catch(() => null);
        if (pan && pan.ac !== null) {
          details.push({ id: `participant:${participant.id}`, label: pan.label, ac: pan.ac, hpCurrent: pan.restants, source: "combat" });
          continue;
        }
      }
      details.push({
        id: `participant:${participant.id}`,
        label: participant.label,
        ac: participant.ac,
        hpCurrent: participant.hp_current,
        source: "combat",
      });
    }
  }

  const scenePresent = (params.scene ? presentsIci(params.scene) : []).map((p) => p.entityId).filter((id) => !seenEntityIds.has(id));
  if (scenePresent.length > 0) {
    for (const entity of await listEntitiesByIds(supabase, scenePresent)) {
      details.push({ id: `entity:${entity.id}`, label: entity.name, ac: null, hpCurrent: null, source: "scene" });
    }
  }

  return details;
}

/**
 * V3.2-10 — la carte du lieu de la scène (bloc `price_list`, V3.2-9), lue sous
 * la RLS de la personne qui joue : une carte qu'elle ne peut pas voir n'existe
 * pas pour elle. Une lecture ciblée par affichage de l'écran (docs/QUOTAS.md).
 * Une carte illisible est signalée et traitée comme absente, jamais devinée.
 * V4-85 : les prix rendus sont ceux de la ville (`carteDeLaScene`, une lecture
 * légère de plus quand une offre suit une denrée).
 */
async function readPriceList(supabase: TypedClient, worldId: string, campaignId: string | null, scene: SceneState): Promise<CarteAuMarche | null> {
  const { locationId } = scene;
  const row = (await listBlocksByTypeForEntities(supabase, [locationId], "price_list"))[0];
  if (!row) return null;
  const parsed = zPriceListBlockData.safeParse(row.data);
  if (!parsed.success) {
    console.error("Carte du lieu illisible", locationId, parsed.error.issues);
    return null;
  }
  return carteDeLaScene(supabase, { worldId, campaignId, carte: parsed.data, scene });
}

/**
 * V3.2-10 — ce qui s'achète ici (la carte, et V4-86 les denrées en gros du
 * comptoir), ce qui se vend ou se donne (le sac), et la bourse. Le prix de
 * revente vient du bloc `cost` de la fiche de règle, déjà lu avec
 * l'équipement, au cours d'ici (`commerceDIci`) ; un objet libre ou un
 * artéfact n'en a pas.
 * La bourse est comptée au système par défaut, pour l'affichage seulement :
 * le règlement relit le vrai système monétaire (`executeTrade`).
 */
function buildTradeCatalog(
  ctx: CharacterActionContext,
  commerce: CommerceDIci,
  priceList: CarteAuMarche | null,
  scene: SceneState | null
): TradeCatalog {
  return {
    verbs: TRADE_VERBS_FR,
    offers: [...offresAuCatalogue(priceList), ...commerce.offers],
    items: commerce.items,
    ...(commerce.comptoir ? { comptoir: commerce.comptoir } : {}),
    purseCp: ctx.inventoryData ? totalValueCp(ctx.inventoryData.currency) : 0,
    // Hors scène, il n'y a pas de lieu où tirer une carte : on ne le propose pas.
    // Devant un marchand non plus ; mais un marché a ses étals, qui se tirent comme une carte (V4-80).
    hasPriceList: priceList !== null || scene === null || (commerce.comptoir !== null && scene.life?.placeType !== "market"),
    // V3.2-11 : l'ardoise de CE lieu, relue par le serveur au règlement.
    tabCp: scene ? tabTotalCp(tabAt(scene, scene.locationId)) : 0,
    tabTerms: TRADE_TAB_TERMS_FR,
  };
}

/**
 * Le catalogue de CE personnage : ce qu'il peut faire, et qui il peut
 * viser. C'est le seul endroit ou la langue entre — les identifiants
 * restent techniques, les `terms` sont ce qu'un joueur ecrit.
 *
 * Les competences et caracteristiques y sont TOUTES, pas seulement celles
 * ou le personnage est maitrise : n'importe qui peut tenter n'importe quel
 * test, et un catalogue qui filtrerait rendrait « je fouille » incomprehensible
 * a un personnage sans Investigation — exactement l'inverse de ce qu'on veut.
 */
export async function buildIntentBarData(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string | null;
    world: { id: string; slug: string };
    locale: Locale;
    /** V4-97 : qui joue, pour savoir quels lanceurs présents il sait lanceurs (`servicesDuLieu`). */
    callerId: string;
    /** V3.2-274 : la fiche déjà calculée par l'appelant, jamais recalculée ici. */
    ctx?: CharacterActionContext;
  }
): Promise<IntentBarData | null> {
  const ctx = params.ctx ?? (await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale));
  if (!ctx) return null;

  // Armes equipees dont la fiche de regle resout vraiment — memes criteres
  // que l'onglet Actions de la fiche jouable (`useCharacterSheetContext`),
  // jamais une seconde definition de « ce qu'on peut degainer ».
  const items = ctx.inventoryData?.items ?? [];
  const equippedWeapons = items.filter((item) => {
    return item.equipped === true && armeDuSac(ctx.weaponByKey, item) !== null;
  });

  // Le nom FRANCAIS d'un objet, pas sa cle SRD : le joueur ecrit « épée
  // longue », jamais « longsword ». V3.2-10 : tout le sac, pas seulement les
  // armes (on vend aussi une corde) — toujours une seule résolution groupée.
  // La scène et la carte du lieu partent dans la même vague (docs/CABLAGE.md, C3).
  const refItems = items.filter((item) => itemRef(item) !== null);
  const [chips, scene, etat] = await Promise.all([
    resolveBlockReferences(supabase, params.world, ctx.rulesetId, params.locale, refItems.map((item) => itemRef(item)!)),
    params.campaignId ? getSceneState(supabase, params.campaignId) : Promise.resolve(null),
    // À terre, la barre propose le jet contre la mort (`soloDowned.ts`).
    params.campaignId ? getEntityRuntimeState(supabase, params.entityId, params.campaignId) : Promise.resolve(null),
  ]);
  const nameByItemId = new Map<string, string>(refItems.map((item, index) => [item.id, chips[index]?.found && !item.artefact ? nomAssemble(chips[index].name, item) : itemLabel(item)]));
  const nameOf = (item: InventoryItem) => nameByItemId.get(item.id) ?? itemLabel(item);

  const actions: IntentAction[] = [];
  // V4-167 (ADR 0164) : sous Forme sauvage, les attaques de la bête remplacent les armes du sac (« je mords le garde »).
  for (const arme of ctx.formeSauvage?.armes ?? []) {
    actions.push({ id: arme.id, kind: "weapon_attack", label: `${arme.label} (${ctx.formeSauvage!.name})`, terms: [arme.label, ...termesDAttaqueDeBete(arme.label)] });
  }
  (ctx.formeSauvage ? [] : equippedWeapons).forEach((item) => {
    const name = nameByItemId.get(item.id) ?? "";
    // V4-51 : « je frappe avec l'épée de Marn » ou « avec l'épée longue » : un artefact répond aux deux.
    const puce = item.artefact || item.made ? chips[refItems.indexOf(item)] : undefined;
    actions.push({
      id: item.id,
      kind: "weapon_attack",
      label: name || "Arme",
      terms: name ? [name, ...(puce?.found ? [puce.name] : [])] : [],
    });
  });
  // Propriété Légère : avec deux armes Légères en main, l'attaque en plus (action Bonus) avec chacune.
  const legeres = (ctx.formeSauvage ? [] : equippedWeapons).filter((item) => armeDuSac(ctx.weaponByKey, item)?.properties.includes("light") === true);
  if (legeres.length >= 2) {
    for (const item of legeres) {
      actions.push({ id: item.id, kind: "weapon_attack", label: `${nameByItemId.get(item.id) || "Arme"} — attaque en plus (action Bonus)`, terms: [], lightExtra: true });
    }
  }
  // V4-197 : les armes que donnent les règles (Lames psychiques) ; leur attaque en plus se paie en action Bonus, comme une arme Légère.
  if (!ctx.formeSauvage) {
    for (const a of armesDAptitude(ctx.sheet.features)) {
      actions.push({ id: a.id, kind: "weapon_attack", label: a.bonus ? `${a.label} (action Bonus)` : a.label, terms: [a.label], ...(a.bonus ? { lightExtra: true as const } : {}) });
    }
  }
  // V3.2-70 : la Frappe à mains nues, toujours possible, après les armes (une
  // attaque sans arme nommée prend la première du catalogue : l'arme en main
  // d'abord, le poing faute d'arme). Seulement en partie : c'est le chemin à
  // demande posée (`proposeIntentRequest`) qui sait la jouer.
  if (params.campaignId) {
    actions.push({ id: UNARMED_ACTION_ID, kind: "weapon_attack", label: "Frappe à mains nues", terms: UNARMED_TERMS_FR });
    // V4-189 : l'arme improvisée (« je lui fracasse une chaise ») : 1d4, sans maîtrise ; pas sous Forme sauvage.
    if (!ctx.formeSauvage) actions.push({ id: IMPROVISED_ACTION_ID, kind: "weapon_attack", label: "Arme improvisée", terms: [...TERMES_IMPROVISES_FR] });
  }
  // V3.2-96 : les sorts, après les attaques. Lus seulement pour qui en a (`loadSpellBook` ne lit rien sinon).
  // V5-36 : quand la magie se paie en points, le lieu change ce que chaque sort demande.
  const spells = await loadSpellBook(supabase, { ctx: await surPlace(supabase, ctx, { campaignId: params.campaignId, scene }), locale: params.locale, state: etat });
  actions.push(...spellIntentActions(spells));
  actions.push(...testActionsFr());

  // V4-97 : ce qui s'engage et les sorts qui se paient ici, dans la même vague.
  const [targetDetails, priceList, services] = await Promise.all([
    loadTargets(supabase, { campaignId: params.campaignId, actorEntityId: params.entityId, scene }),
    scene ? readPriceList(supabase, params.world.id, params.campaignId, scene) : Promise.resolve(null),
    servicesDuLieu(supabase, { scene, campaignId: params.campaignId, pcEntityId: params.entityId, userId: params.callerId, locale: params.locale }).catch((e: unknown) => {
      // La barre passe d'abord : sans services lus, on ne peut ni engager ni payer un sort ce tour.
      console.error("Services du lieu non lus", e);
      return null;
    }),
  ]);
  const targets: IntentTarget[] = targetDetails.map((t) => ({ id: t.id, label: t.label, terms: targetTerms(t.label) }));
  // V4-86 : après la vague, parce que le comptoir s'ouvre d'après le métier des présents.
  const enGros = await commerceDIci(supabase, {
    worldId: params.world.id,
    scene,
    archetypes: services?.archetypes ?? new Map(),
    items,
    costByKey: ctx.costByKey,
    nameOf,
    sheet: ctx.sheet,
  });
  // V4-102 : un objet magique suit son propre marché.
  const rares = await objetsRaresDIci(supabase, { scene, pcEntityId: params.entityId, rulesetId: ctx.rulesetId, items, raresParCle: ctx.raresParCle ?? {}, costByKey: ctx.costByKey, entrees: enGros.items });
  // V4-409 : l'étal d'un marché ou d'un atelier, quand les objets s'assemblent dans ce monde.
  const etal = await etalDIci(supabase, { worldId: params.world.id, rulesetId: ctx.rulesetId, scene });
  // V4-430 : les gemmes du sac se vendent à un joaillier, ou au cours à un connaisseur.
  const entrees = await gemmesReprises(supabase, { worldId: params.world.id, scene, items, entrees: rares.items });
  const commerce: CommerceDIci = { ...enGros, items: entrees, offers: [...enGros.offers, ...rares.offers, ...etal.offers] };

  return {
    // V4-64 : la vitesse en mètres, pour le bandeau du tour en combat (les mètres qui restent).
    actor: { entityId: ctx.entityId, name: ctx.entityName, vitesseMetres: feetToPlanMetres(ctx.sheet.speed.value) },
    catalog: { actions, targets, verbs: INTENT_VERBS_FR, hypotheticalMarkers: INTENT_HYPOTHETICAL_MARKERS_FR, spellVerbs: SPELL_CAST_VERBS_FR, ...(ctx.competences ? { entrainement: true as const } : {}) },
    trade: { ...buildTradeCatalog(ctx, commerce, priceList, scene), ...(rares.vue ? { objetsRares: rares.vue } : {}), ...(etal.vue ? { etal: etal.vue } : {}), ...(services ? { hires: services.hires, engages: services.engages, spellServices: services.spellServices } : {}) },
    targetDetails,
    // V3.2-96 : les sorts aussi, pour que l'avertissement « règle non jouable » les nomme avant qu'ils entrent en jeu.
    ruleKeys: [...ctx.sheet.features.map((f) => f.key).filter((k) => !k.startsWith("choice:")), ...spells.map((s) => s.key)],
    spells,
    aTerre: etat !== null && isDying({ hp: etat.hp, deathSaves: etat.death_saves }),
    mort: etat !== null && etat.death_saves.fail >= 3,
    ...(scene?.aideRecue?.includes(ctx.entityId) ? { aideRecue: true } : {}),
  };
}

/**
 * V3.2-23 — ce que le classement d'un tour reçoit en plus de la phrase : le
 * nom du personnage et les présents, tels que le joueur les voit (mêmes
 * cibles que la barre). Trois lectures légères, sans la fiche entière.
 */
export async function readClassifyContext(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string }
): Promise<{ actorName: string; presents: string[] }> {
  const [scene, entities] = await Promise.all([getSceneState(supabase, params.campaignId), listEntitiesByIds(supabase, [params.entityId])]);
  const targets = await loadTargets(supabase, { campaignId: params.campaignId, actorEntityId: params.entityId, scene });
  return { actorName: entities[0]?.name ?? "le personnage", presents: targets.map((t) => t.label) };
}


/**
 * V3.2-24 (ADR 0113) — pourquoi une action se joue sans dé : le modèle l'a
 * jugée évidente pour ce personnage, le pire jet atteignait le DD fixé par
 * le moteur, ou le joueur a choisi « Sans jet » sur la pastille. Le fait
 * correspondant part au narrateur, qui raconte en conséquence.
 */
export type SansJet =
  | { raison: "evidente" }
  | { raison: "automatique"; what: string; dc: number }
  | { raison: "joueur" }
  /** V4-110 : le test rate d'office (Assourdi : un test qui demande l'ouïe). */
  | { raison: "echec_automatique"; what: string; pourquoi: string }
  /** V4-90 : aucun test n'est dû (Influence accordée ou refusée sans test, se cacher à découvert) ; le fait du moteur, en mots. */
  | { raison: "sans_test"; fait: string }
  /** V4-183 : le geste n'a pas lieu (se cacher à découvert) : dit, et rien n'est payé sur le tour. */
  | { raison: "refus"; fait: string };

/**
 * V3.2-24 : `tier`, le palier rendu par le classement du modèle — posé par la
 * route, jamais reçu du navigateur. Le DD en est tiré ici, par le moteur
 * (`dcForTier`), et l'emporte sur `dc`.
 */
export type IntentChoice =
  | { kind: "weapon_attack"; actionId: string; targetId: TargetId | null; advantage: AdvantageState; /** Combat à deux armes : l'attaque en plus d'une arme Légère. */ extra?: "light" }
  | { kind: "skill_check"; actionId: Skill; targetId: TargetId | null; advantage: AdvantageState; dc: number | null; tier?: CheckTier; marchandage?: true; /** V4-88 : ce jet cherche le marché noir de la ville. */ marcheNoir?: true; /** V4-339 : ce jet cherche un milieu de l'ombre (la clé de l'interdit). */ milieu?: string; /** V4-348 : ce jet lance, dément ou étouffe un bruit. */ bruit?: true; /** V4-102 : l'objet du sac dont on cherche la valeur. */ estimation?: { objet: string } }
  | { kind: "ability_check"; actionId: Ability; targetId: TargetId | null; advantage: AdvantageState; dc: number | null; tier?: CheckTier }
  | { kind: "saving_throw"; actionId: Ability; targetId: TargetId | null; advantage: AdvantageState; dc: number | null; tier?: CheckTier }
  /** V3.2-96 : un sort, au niveau d'emplacement choisi (0 pour un sort mineur). Le serveur lance tout, comme les boutons de la fiche. */
  | { kind: "cast_spell"; actionId: string; targetId: TargetId | null; advantage: AdvantageState; slotLevel: number; targetIds?: TargetId[] }
  /** V3.2-10 : un achat (offre de la carte), une vente ou un don (objet du sac). Le prix n'en fait pas partie : le serveur le relit. */
  | {
      kind: "trade";
      direction: TradeDirection;
      entryId: string;
      targetId: TargetId | null;
      /** V3.2-11 : un achat consommé sur place, mis sur l'ardoise du lieu plutôt que payé. */
      onTab?: boolean;
      /** V4-86 : combien ; un seul par défaut. */
      qty?: number;
    }
  /** V3.2-101 (ADR 0125) : `oracle`, posé par la route d'après le classement, jamais reçu du navigateur ; le d20 se lance ici. */
  | { kind: "free"; sansJet?: SansJet; oracle?: OracleLikelihood; /** V4-228 : le tour est un échange avec un présent, reconnu par la route (`preparerLaConversation`). */ echange?: EchangeDuTour };

/**
 * V3.2-10 — les refus propres à un échange : l'offre a quitté la carte, l'objet
 * n'a pas de prix de revente, l'inventaire a changé entre-temps (`conflict`),
 * ou le système monétaire ne connaît pas la pièce du prix (`trade_refused`).
 * Un manque d'argent n'en est PAS un : c'est un fait que le PNJ joue.
 */
/** Un choix qui se résout par un jet (posé, puis encaissé en campagne) : ni l'action libre, ni l'échange. */
export type RollChoice = Exclude<IntentChoice, { kind: "free" } | { kind: "trade" } | { kind: "cast_spell" }>;

export type TradeErrorReason = "offer_not_found" | "no_resale_price" | "no_buyer_here" | "conflict" | "trade_refused" | "no_tab_here" | "tab_full" | "tab_services_only";

/** Les raisons des deux resolveurs reutilises, sans en inventer une : `characterActions` pour les armes, `checkRolls` pour les tests. */
/** V3.2-127 : `total_cover`, la cible est entièrement à l'abri du mobilier. V4-105 (D10) : `charmed_by_target`, le personnage est charmé par sa cible. */
/**
 * V4-93 : `beyond_range` (au-delà de la longue portée de l'arme), `no_ammunition` (plus de munition pour cette arme).
 * V4-116 : `magic_lock`, la chose visée est sous Verrou magique : aucune ouverture sans magie, donc aucun jet.
 */
export type IntentErrorReason = ActionErrorReason | CheckRollErrorReason | TradeErrorReason | SpellErrorReason | "total_cover" | "charmed_by_target" | "beyond_range" | "beyond_reach" | "no_ammunition" | "magic_lock";

/** V4-195 (Coup au but) : l'arme de l'incantation, parmi les armes équipées (celle que la phrase nomme d'abord). */
function armeDuCoupAuBut(ctx: CharacterActionContext, phrase: string): string | null {
  const armes = (ctx.inventoryData?.items ?? []).flatMap((i) => {
    if (!i.equipped) return [];
    const tenue = armeDuPersonnage(ctx, i.id);
    return "error" in tenue ? [] : [{ id: i.id, label: tenue.label, distance: tenue.weapon.isRanged }];
  });
  return armeDeLIncantation(armes, phrase);
}

/** V4-93 : l'arme de l'attaque frappe-t-elle au corps à corps (mains nues comprises) ? */
/** V4-189 : le type des dégâts de l'arme (contondant, tranchant…), pour les immunités d'une chose qu'on brise. */
function attaqueTypee(ctx: CharacterActionContext, itemId: string): string | null {
  const tenue = armeDuPersonnage(ctx, itemId);
  return "error" in tenue ? null : tenue.weapon.damageType;
}

function auCorpsACorps(ctx: CharacterActionContext, itemId: string): boolean {
  const tenue = armeDuPersonnage(ctx, itemId);
  return !("error" in tenue) && !tenue.weapon.isRanged;
}

/** La CA augmentée de l'abri ; sans CA connue, rien à augmenter. */
function avecAbri(ac: number | null, bonus: number): number | null {
  return ac === null ? null : ac + bonus;
}


/** V4-313 — le coup du personnage et sa ligne de chiffres : elle revient telle quelle, le fait se range pour la plume. Sur une chose ou sans CA connue, rien à ranger. */
function direLeCoupDuPj(
  types: FaitNarrable[],
  ligne: string,
  c: { acteur: Ref; cible: { id: string; label: string } | null; ctx: CharacterActionContext | null; itemId: string | null; arme: string; total: number; ca: number | null; touche: boolean | null; critique: boolean; echecCritique: boolean; tir: boolean; pare?: boolean }
): string {
  if (!c.cible?.id.startsWith("participant:") || c.touche === null) return ligne;
  const tenue = c.ctx && c.itemId ? armeDuPersonnage(c.ctx, c.itemId) : null;
  return fait(types, {
    sorte: "coup", texte: ligne, acteur: c.acteur, cible: ref(c.cible.id, c.cible.label),
    moyen: { cle: tenue && !("error" in tenue) ? (tenue.weapon.damageType ?? "").toLowerCase() : "", nom: c.arme },
    issue: !c.touche ? (c.echecCritique ? "fumble" : "echec") : c.critique ? "critique" : "reussite",
    mesures: { total: c.total, ...(c.ca !== null ? { dd: c.ca } : {}) },
    ...(c.tir || c.pare ? { circonstances: [...(c.tir ? (["tir"] as const) : []), ...(c.pare ? (["pare"] as const) : [])] } : {}),
  });
}

function advantageLabel(advantage: AdvantageState): string {
  if (advantage === "advantage") return " (avantage)";
  if (advantage === "disadvantage") return " (désavantage)";
  return "";
}

/**
 * Le detail d'un jet, en francais lisible : « d20 : 14, Intelligence +1 ».
 *
 * Jamais `expression` — verifie en direct le 22 septembre, il rend
 * `1d20 + {mod}`, gabarit a trou que `formatFormulaNode` compose pour la
 * persistance. Correct dans `dice_rolls`, illisible pour un joueur, et
 * franchement dangereux dans un `fact` : c'est ce texte que le modele
 * recevra en V3-B2, et un modele a qui l'on tend `{mod}` finira par
 * l'ecrire dans sa prose ou, pire, par en deviner la valeur.
 *
 * Le de vient de la trace, les modificateurs des `chips` — les memes que le
 * volet de des affiche, jamais recomposes. Le premier pas de trace EST le
 * d20 : `resolveCheckRoll` compose toujours `d20 + {mod}`, dans cet ordre,
 * et `action.ts` s'appuie deja sur cette meme garantie pour lire le
 * naturel obtenu.
 */
function rollDetail(chips: RollOutcome["chips"]): string | undefined {
  const parts = chips.filter((c) => c.value !== 0).map((c) => `${c.label} ${c.value >= 0 ? "+" : "−"}${Math.abs(c.value)}`);
  return parts.length === 0 ? undefined : parts.join(", ");
}

/** V4-303 : le personnage du tour, tel que la plume le nomme. */
function lePersonnage(entityId: string, nom: string, ctx: CharacterActionContext | null | undefined): Ref {
  return ref(entityId, nom, { genre: genreDeLaFiche(ctx?.characterData?.gender), estLePersonnage: true });
}

/**
 * Journalise le tour dans `session_events` — **avant toute narration**,
 * c'est le critere du ticket. L'ordre porte une promesse : ce qui est ecrit
 * la est acquis, et le restera meme si le modele n'est jamais appele, ou
 * echoue. Journal en ajout seul (SCHEMA.md §12) : on n'y revient pas.
 */
async function journalTurn(
  supabase: TypedClient,
  params: {
    campaignId: string | null;
    callerId: string;
    /** V3-F2 : le personnage du tour, dont l'état est relevé pour pouvoir annuler le tour. */
    entityId: string;
    kind: "roll" | "player_action";
    payload: Record<string, unknown>;
    /** V3.2-10 : l'inventaire déjà relevé AVANT un échange appliqué juste avant le journal ; absent, il est lu ici. */
    inventoryBefore?: InventoryBlockData | null;
    /** V3.2-11 : la scène déjà relevée AVANT qu'un échange y écrive l'ardoise ; absente, elle est lue ici. */
    sceneBefore?: SceneState | null;
    /** V3.2-96 : l'état de jeu relevé AVANT qu'un sort dépense son emplacement ; absent, il est lu ici. */
    runtimeBefore?: Json | null;
  }
): Promise<string | null> {
  if (!params.campaignId) return null;
  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
  // V3-F2 (PDD §29) : l'état du personnage et la scène AVANT ce que le tour va appliquer (les effets des jets
  // partent ensuite, dans la boucle du tour) ; « annuler ce tour » les restaure. Deux lectures de plus par tour.
  // L'état tel qu'il est EN BASE : `null` quand le personnage n'a pas encore de ligne (sa fiche montre alors ses PV pleins).
  // V3.2-8 : l'inventaire aussi (un échange le modifie) — une troisième lecture, ciblée sur le bloc `inventory`.
  const [ligneEtat, scene, inventory] = await Promise.all([
    params.runtimeBefore !== undefined ? Promise.resolve(params.runtimeBefore === null ? null : { state: params.runtimeBefore }) : getRuntimeState(supabase, params.entityId, params.campaignId),
    params.sceneBefore !== undefined ? Promise.resolve(params.sceneBefore) : getSceneState(supabase, params.campaignId),
    params.inventoryBefore !== undefined ? Promise.resolve(params.inventoryBefore) : readInventorySnapshot(supabase, params.entityId),
  ]);
  const runtime = ligneEtat?.state ?? null;
  // V4-64 (ADR 0151) : en combat, le compte du tour du personnage est relevé (« annuler ce tour » le rend), et un
  // geste qui continue son tour est marqué : il ne commence pas un tour à annuler. Deux lectures, en combat seulement.
  const tourPj = scene?.activeCombatId ? await lireTourDuPj(supabase, { campaignId: params.campaignId, entityId: params.entityId }) : null;
  const suite = tourPj !== null && suiteDuTour(tourPj.budget, tourPj.stamp);
  const releveDuTour = tourPj && !suite ? { turn_usage: { participant_id: tourPj.ligne.id, combat_id: tourPj.combatId, turn_usage: tourPj.ligne.turn_usage, round: tourPj.round }, places: Object.fromEntries(tourPj.lignes.map((l) => [l.id, l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null])) } : {};
  const seq = await nextEventSeq(supabase, sessionId);
  const event = await insertSessionEvent(supabase, {
    sessionId,
    seq,
    kind: params.kind,
    actor: "player",
    actorUserId: params.callerId,
    payload: { __v: 1, ...params.payload, ...(suite ? { suite_du_tour: true } : {}), undo_before: { entity_id: params.entityId, runtime, scene: scene && sceneAGarder(scene), inventory, ...releveDuTour } } as unknown as Json,
  });
  return event.id;
}

/** « Une nuit à l'auberge » entre guillemets, un objet du sac tel quel : la phrase se lit comme à la table. */
function quoted(label: string): string {
  return `« ${label} »`;
}

/**
 * V3.2-10 (ADR 0110) — règle un achat, une vente ou un don choisi dans la
 * barre d'intention. Le PRIX est relu ici, dans la carte du lieu et le bloc
 * `cost` (le même catalogue que l'écran a affiché, reconstruit côté serveur) :
 * le client n'envoie que l'identifiant de l'offre ou de l'objet.
 *
 * L'ordre tient la promesse d'annulation : l'inventaire et la scène sont
 * relevés, l'échange appliqué (une révision du bloc, `applyTrade` ; l'ardoise
 * dans la scène), puis le tour est journalisé avec les relevés d'AVANT —
 * « annuler ce tour » rend pièces, objets et ardoise. Si l'écriture échoue,
 * rien n'est journalisé.
 *
 * **Un manque ne bloque pas.** L'échange court n'écrit rien, mais le tour
 * part avec un fait (« Edran tend 3 pa ; il manque 2 pa… ») : la narration le
 * reçoit comme tout autre fait, et c'est le PNJ qui réagit.
 *
 * V3.2-11 : un achat consommé sur place peut aller sur l'ardoise du lieu
 * (rien n'est payé, une ligne est due) ; régler l'ardoise paie tout ce qui
 * est dû ici, au total relu dans la scène.
 */
async function executeTrade(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string | null;
    callerId: string;
    choice: Extract<IntentChoice, { kind: "trade" }>;
    data: IntentBarData;
    target: IntentTargetDetail | null;
    intent: Record<string, unknown>;
    locale: Locale;
  }
): Promise<ResolvedTurnRecord | { error: IntentErrorReason }> {
  const { choice, data } = params;
  // V4-97 : engager, congédier, payer un sort — leur propre chemin.
  if (choice.direction === "hire" || choice.direction === "dismiss" || choice.direction === "spell_service") return executeService(supabase, { ...params, choice });
  const who = data.actor.name;
  const to = params.target ? ` à ${params.target.label}` : "";
  const creditor = params.target?.label ?? null;

  const [system, before, sceneBefore] = await Promise.all([
    readCurrencySystemForEntity(supabase, { entityId: params.entityId, campaignId: params.campaignId }),
    readInventorySnapshot(supabase, params.entityId),
    params.campaignId ? getSceneState(supabase, params.campaignId) : Promise.resolve(null),
  ]);

  let trade: Trade | null = null;
  let label: string;
  let priceCp: number | null = null;
  // V4-102, V4-409 : la pièce d'un connaisseur ou d'un étal est unique, quoi que dise la phrase.
  const unique = choice.direction === "buy" && data.trade.offers.some((o) => o.id === choice.entryId && (o.connaisseur || o.piece || o.gemme));
  const qty = choice.direction === "settle" || unique ? 1 : (choice.qty ?? 1);
  /** V3.2-106 : la rubrique de l'offre achetée, que la faim et la soif lisent dans le journal du tour. */
  let group: string | null = null;
  /** V4-85 : pourquoi ce prix s'écarte nettement de l'ordinaire (« C'est cher ici : … »). */
  let raisonDuPrix: string | null = null;
  /** V4-88 : l'échange se fait dans le dos de la loi ; la boucle du tour lance le risque d'être vu. */
  let noir = false;
  /** La scène à écrire si l'échange tient : l'ardoise allongée (crédit) ou soldée (règlement). */
  let sceneAfter: SceneState | null = null;
  if (choice.direction === "settle") {
    const dueCp = sceneBefore ? tabTotalCp(tabAt(sceneBefore, sceneBefore.locationId)) : 0;
    if (!sceneBefore || dueCp === 0) return { error: "no_tab_here" };
    trade = tradeForTab(dueCp);
    label = "l'ardoise";
    priceCp = dueCp;
    sceneAfter = clearTabAt(sceneBefore, sceneBefore.locationId);
  } else if (choice.direction === "buy") {
    const offer = data.trade.offers.find((o) => o.id === choice.entryId);
    if (!offer) return { error: "offer_not_found" };
    label = lotsFr(quoted(offer.label), qty);
    priceCp = offer.priceCp * qty;
    group = offer.group ?? null;
    raisonDuPrix = offer.raisonDuPrix ?? null;
    noir = offer.noir === true;
    if (choice.onTab) {
      // Consommé sur place seulement : un objet emporté à crédit devrait aussi entrer dans le sac.
      if (offer.ruleKey || offer.gemme || offer.lot || offer.wild) return { error: "tab_services_only" };
      if (!sceneBefore) return { error: "no_tab_here" };
      sceneAfter = addToTab(sceneBefore, { label: lotsFr(offer.label, qty), priceCp, creditor });
      if (!sceneAfter) return { error: "tab_full" };
    } else {
      trade = tradeForOffer(offer, qty, offer.wild && sceneBefore ? fraisJusquA(offer.wild.family, sceneBefore.time.day) : undefined);
      if (offer.connaisseur && sceneBefore) sceneAfter = apresUnAchatRare(sceneBefore, offer.connaisseur, offer.id, priceCp);
      const dEtal = offer.piece ?? offer.gemme;
      if (dEtal && sceneBefore) sceneAfter = apresUnAchatALEtal(sceneBefore, dEtal.rang);
    }
  } else {
    const item = data.trade.items.find((i) => i.id === choice.entryId);
    if (!item) return { error: "item_not_found" };
    label = lotsFr(item.label, qty);
    if (choice.direction === "sell") {
      priceCp = prixDeRevente(item, qty);
      if (priceCp === null) return { error: item.lot ? "no_buyer_here" : "no_resale_price" };
      trade = tradeForSale(item.id, priceCp, qty);
      raisonDuPrix = item.raisonDuPrix ?? null;
      noir = item.noir === true;
      if (item.connaisseur && sceneBefore) sceneAfter = apresUneVenteRare(sceneBefore, item.connaisseur.cle, priceCp);
      // V4-86 : le marché d'ici s'en souvient quelques jours, et la prochaine se vendra moins cher.
      if (item.vente && sceneBefore) sceneAfter = { ...sceneBefore, ventes: noterDesVentes(sceneBefore.ventes ?? [], { ...item.vente, jour: sceneBefore.time.day, qty }) };
    } else {
      trade = tradeForGift(item.id, qty);
    }
  }

  let missing: TradeMissing[] = [];
  if (trade) {
    // V4-196 (G3) : ce qu'on achète ici en garde la provenance (l'objet lié d'une Téléportation).
    const provenance = sceneBefore ? { locationId: sceneBefore.locationId, siteId: villeDeLaScene(sceneBefore), jour: sceneBefore.time.day } : undefined;
    const applied = await applyTrade(supabase, { entityId: params.entityId, trade, actorUserId: params.callerId, system, ...(provenance ? { provenance } : {}) });
    if ("error" in applied) {
      if (applied.error === "not_found" || applied.error === "forbidden" || applied.error === "item_not_found" || applied.error === "conflict") return { error: applied.error };
      return { error: "trade_refused" };
    }
    if ("status" in applied) missing = applied.missing;
  }
  const status: "settled" | "short" | "tab" = missing.length > 0 ? "short" : trade ? "settled" : "tab";
  if (status !== "short" && sceneAfter && params.campaignId) {
    await putSceneState(supabase, { campaignId: params.campaignId, state: sceneAfter, updatedBy: params.callerId });
  }

  const { facts, types } = echangeDit({ acteur: ref(params.entityId, who, { estLePersonnage: true }), aQui: to, direction: choice.direction, label, qty, priceCp, status, missing, bourseCp: before ? totalValueCp(before.currency, system) : 0, raisonDuPrix });

  const resolution = { settled: "échange réglé", short: "échange court", tab: "mis sur l'ardoise" }[status];
  const payload = {
    intent: params.intent,
    facts,
    types: rangerLesFaits(types, facts),
    resolution,
    trade: {
      direction: choice.direction,
      entry_id: choice.entryId,
      label,
      price_cp: priceCp,
      ...(qty > 1 ? { qty } : {}),
      target_label: creditor,
      status,
      ...(group ? { group } : {}),
      ...(noir ? { noir: true } : {}),
      ...(missing.length > 0 ? { missing } : {}),
    },
  };
  const eventId = await journalTurn(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    entityId: params.entityId,
    kind: "player_action",
    payload,
    inventoryBefore: before,
    sceneBefore,
  });
  return { kind: "player_action", facts, eventId, detail: payload, effects: [] };
}

/**
 * V4-97 — Engager une personne à gages, la congédier, ou payer un sort à un
 * PNJ lanceur. Tout est relu ici (`servicesDuLieu`) : le client n'envoie que
 * l'identifiant. Comme un échange, la scène et le sac sont relevés AVANT, et
 * « Annuler ce tour » les rend.
 *
 * - Engager : le métier et l'attitude décident (`gages.ts`) ; rien n'est payé
 *   d'avance, chaque journée finie se paie à minuit (`trainDeVie.ts` côté serveur).
 * - Congédier : elle part, ce qui est dû est déjà payé.
 * - Sort payant : le prix de la table plus les composantes, payé d'abord ; le
 *   sort se lance alors sur le personnage par l'exécuteur unique, et ses
 *   effets partent avec le tour. Une bourse courte n'est pas un refus : c'est
 *   un fait que le PNJ joue, comme un achat court.
 */
async function executeService(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string | null;
    callerId: string;
    locale: Locale;
    choice: Extract<IntentChoice, { kind: "trade" }>;
    data: IntentBarData;
    intent: Record<string, unknown>;
  }
): Promise<ResolvedTurnRecord | { error: IntentErrorReason }> {
  const { choice, data } = params;
  const who = data.actor.name;
  if (!params.campaignId) return { error: "offer_not_found" };
  const sceneBefore = await getSceneState(supabase, params.campaignId);
  if (!sceneBefore) return { error: "offer_not_found" };
  const services = await servicesDuLieu(supabase, { scene: sceneBefore, campaignId: params.campaignId, pcEntityId: params.entityId, userId: params.callerId, locale: params.locale });
  const lignes: string[] = [];
  let raisonDuPrix: string | null = null;
  let effects: ResolvedEffect[] = [];
  let sceneAfter: SceneState | null = null;
  let inventoryBefore: InventoryBlockData | null | undefined;
  const engages = sceneBefore.gages?.[params.entityId] ?? [];
  let detail: Record<string, unknown>;

  if (choice.direction === "hire") {
    const entree = services.hires.find((h) => h.id === choice.entryId);
    if (!entree) return { error: "offer_not_found" };
    const attitude = (await listAttitudesTowardTarget(supabase, { campaignId: params.campaignId, sourceEntityIds: [entree.id], targetEntityId: params.entityId }))[0];
    const axe = (attitude?.axes as Record<string, unknown> | undefined)?.friendship_hostility;
    const issue = engagerIci({ services, entityId: entree.id, nom: entree.label, amitie: typeof axe === "number" ? axe : null, jour: sceneBefore.time.day, engages });
    if (issue.ok) {
      sceneAfter = { ...sceneBefore, gages: { ...(sceneBefore.gages ?? {}), [params.entityId]: [...engages, issue.engagement] } };
      lignes.push(`${who} engage ${entree.label} pour ${entree.tache}, à ${formatCpFr(issue.engagement.parJourCp)} par jour, payés chaque soir. C'est entendu.`);
    } else {
      const pourquoi = { metier: "ce n'est pas son métier", hostile: `${entree.label} ne veut pas servir ${who}`, deja: "c'est déjà fait", trop: "la troupe est déjà au complet" }[issue.raison];
      lignes.push(`${who} propose à ${entree.label} de l'engager : refusé, ${pourquoi}.`);
    }
    detail = { service: { kind: "hire", entity_id: entree.id, label: entree.label, price_cp: entree.parJourCp, status: issue.ok ? "hired" : "refused" } };
  } else if (choice.direction === "dismiss") {
    const engage = engages.find((e) => e.entityId === choice.entryId);
    if (!engage) return { error: "offer_not_found" };
    sceneAfter = { ...sceneBefore, gages: { ...(sceneBefore.gages ?? {}), [params.entityId]: engages.filter((e) => e.entityId !== engage.entityId) } };
    lignes.push(`${who} congédie ${engage.nom}. Ses gages sont payés jusqu'à ce soir ; plus rien n'est dû.`);
    detail = { service: { kind: "dismiss", entity_id: engage.entityId, label: engage.nom, status: "dismissed" } };
  } else {
    const entree = services.spellServices.find((s) => s.id === choice.entryId);
    if (!entree) return { error: "offer_not_found" };
    const [lanceurId, cle] = entree.id.split("|") as [string, string];
    const lanceur = entree.casterLabel;
    // V4-97 : ses usages par jour (« 2/Day »), comptés hors combat dans la scène.
    const sortDuLanceur = services.incantations.get(lanceurId)?.sorts.find((x) => x.key === cle);
    const cleUsage = sortDuLanceur ? cleDUsage(sortDuLanceur) : `spell:${cle}`;
    const restants = usagesRestants({ usages: sortDuLanceur?.usages ?? null, cle: cleUsage, etat: sceneBefore.sortsVendus?.[lanceurId], jour: sceneBefore.time.day });
    if (restants === 0) {
      lignes.push(`${who} demande à ${lanceur} de lancer ${entree.label} contre paiement : ${lanceur} ne peut plus le lancer aujourd'hui. Rien n'est payé.`);
      detail = { service: { kind: "spell", key: cle, label: entree.label, caster_id: lanceurId, status: "spent" } };
    } else if (entree.refus) {
      lignes.push(`${who} demande à ${lanceur} de lancer ${entree.label} contre paiement : refusé, ${entree.refus}. Rien n'est payé.`);
      detail = { service: { kind: "spell", key: cle, label: entree.label, caster_id: lanceurId, status: "refused" } };
    } else if (entree.priceCp === null) {
      lignes.push(`${who} demande à ${lanceur} de lancer ${entree.label} contre paiement : impossible ici, il faut ${entree.ailleurs ?? "un plus grand lieu"} pour un sort de niveau ${entree.niveau}. Rien n'est payé.`);
      detail = { service: { kind: "spell", key: cle, label: entree.label, caster_id: lanceurId, status: "unavailable" } };
    } else {
      const system = await readCurrencySystemForEntity(supabase, { entityId: params.entityId, campaignId: params.campaignId });
      inventoryBefore = await readInventorySnapshot(supabase, params.entityId);
      const paye = await applyTrade(supabase, { entityId: params.entityId, trade: { give: splitCp(entree.priceCp).map((p) => ({ kind: "coins" as const, coin: p.coin, amount: p.amount })), receive: [{ kind: "service", label: entree.label }] }, actorUserId: params.callerId, system });
      if ("error" in paye) {
        if (paye.error === "not_found" || paye.error === "forbidden" || paye.error === "conflict") return { error: paye.error };
        return { error: "trade_refused" };
      }
      if ("status" in paye) {
        const bourse = inventoryBefore ? totalValueCp(inventoryBefore.currency, system) : 0;
        const manque = paye.missing.find((m) => m.kind === "coins");
        lignes.push(
          bourse > 0
            ? `${who} tend ${formatCpFr(bourse)} à ${lanceur} pour ${entree.label} (${formatCpFr(entree.priceCp)}) ; il manque ${formatCpFr(manque?.kind === "coins" ? manque.missingCp : entree.priceCp)}. Rien n'est payé, le sort n'est pas lancé.`
            : `${who} n'a aucune pièce pour payer ${entree.label} à ${lanceur} (${formatCpFr(entree.priceCp)}). Le sort n'est pas lancé.`
        );
        detail = { service: { kind: "spell", key: cle, label: entree.label, caster_id: lanceurId, price_cp: entree.priceCp, status: "short" } };
      } else {
        const m = services.mecaniques.get(cle);
        const inc = services.incantations.get(lanceurId);
        lignes.push(`${who} paie ${formatCpFr(entree.priceCp)} à ${lanceur}, qui lui lance ${entree.label}${entree.niveau > 0 ? ` (niveau ${entree.niveau})` : ""}.`);
        raisonDuPrix = entree.raisonDuPrix ?? null;
        effects = m && inc ? lancerUnSortPaye({ m, niveau: entree.niveau, modIncantation: services.modsIncantation.get(lanceurId) ?? 0, incantation: inc, pjId: params.entityId }) : [];
        sceneAfter = { ...sceneBefore, sortsVendus: { ...(sceneBefore.sortsVendus ?? {}), [lanceurId]: compterUnLancer({ cle: cleUsage, etat: sceneBefore.sortsVendus?.[lanceurId], jour: sceneBefore.time.day }) } };
        detail = { service: { kind: "spell", key: cle, label: entree.label, caster_id: lanceurId, price_cp: entree.priceCp, level: entree.niveau, status: "cast" } };
      }
    }
  }

  if (sceneAfter) await putSceneState(supabase, { campaignId: params.campaignId, state: sceneAfter, updatedBy: params.callerId });
  const types: FaitNarrable[] = [];
  const facts = [
    ...lignes.map((texte) => fait(types, { sorte: "service", acteur: ref(params.entityId, who, { estLePersonnage: true }), moyen: { cle: choice.direction, nom: "" }, texte })),
    ...(raisonDuPrix ? [fait(types, { sorte: "prix_explique", texte: raisonDuPrix })] : []),
  ];
  const payload = { intent: params.intent, facts, types: rangerLesFaits(types, facts), resolution: "service", ...detail };
  const eventId = await journalTurn(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    entityId: params.entityId,
    kind: "player_action",
    payload,
    sceneBefore,
    ...(inventoryBefore !== undefined ? { inventoryBefore } : {}),
  });
  return { kind: "player_action", facts, eventId, detail: payload, effects };
}

/**
 * Resout l'intention CHOISIE — celle que l'ecran a montree, corrigee ou
 * non. L'ecran n'envoie jamais un texte libre a resoudre : il envoie un
 * choix explicite, ce qui rend impossible qu'un jet parte sans avoir ete vu.
 *
 * Aucune resolution n'est recrite ici : ce sont les memes fonctions que les
 * boutons de la fiche jouable (`rollWeaponAttack`, V1-B5) et que le volet
 * de des (`rollSkillCheck`, V2-M11) — donc les memes jets, les memes
 * `dice_rolls`, et les declencheurs qu'elles font deja partir.
 */
export async function executeIntent(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string | null;
    callerId: string;
    world: { id: string; slug: string };
    locale: Locale;
    /** La phrase d'origine, gardee telle quelle dans le journal. */
    text: string;
    /** Vrai si le joueur a change la proposition du moteur — la mesure qui dira quoi ajouter au lexique. */
    corrected: boolean;
    choice: IntentChoice;
    /** V3.2-274 : la fiche déjà calculée par `playTurn`, qui la repasse ensuite à l'application du tour. */
    ctx?: CharacterActionContext;
    /**
     * V4-114 (esquisse solo A) : le geste qu'un ordre impose à ce tour (« À terre », Confusion), déjà joué par
     * `gesteImposeDuPj` ; une action libre le porte, ses phrases avant celle de la joueuse (qui colore le récit).
     */
    imposee?: { facts: string[]; effects: ResolvedEffect[]; zonesForcees?: Record<string, "engaged" | "near" | "far"> };
    /** V4-303 : les faits typés que `text` porte déjà (un jet contre la mort), pour une action libre. */
    typesDuTexte?: readonly FaitNarrable[];
  }
): Promise<ResolvedTurnRecord | { error: IntentErrorReason }> {
  // V3.2-274 : la fiche, calculée une seule fois pour la barre et pour le sort.
  const ctx = params.ctx ?? (await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale));
  if (!ctx) return { error: "not_found" };
  const data = await buildIntentBarData(supabase, { ...params, ctx });
  if (!data) return { error: "not_found" };

  // Sorti de `params` : le retrecissement d'une union discriminee ne
  // survit pas a une lecture par propriete dans une closure.
  // V3.2-220 : l'action Aider du familier donne l'avantage à la prochaine attaque (arme ou sort).
  const aide = data.aideRecue === true && (params.choice.kind === "weapon_attack" || params.choice.kind === "cast_spell");
  const choixAide: IntentChoice =
    aide && (params.choice.kind === "weapon_attack" || params.choice.kind === "cast_spell")
      ? { ...params.choice, advantage: combineAdvantage(params.choice.advantage, "advantage") }
      : params.choice;
  // V4-195 (Coup au but) : le sort EST une attaque avec l'arme tenue, par la caractéristique d'incantation. Il se joue par
  // le chemin de l'attaque d'arme ci-dessous ; il se paie comme le sort (le tour le compte en `cast_spell`).
  const sortDArme = choixAide.kind === "cast_spell" ? (data.spells ?? []).find((s) => s.key === choixAide.actionId && s.genre === "weapon_attack") : undefined;
  const coupDuSort = sortDArme && choixAide.kind === "cast_spell" ? armeDuCoupAuBut(ctx, params.text) : undefined;
  if (sortDArme && !coupDuSort) return { error: "weapon_not_held" };
  if (sortDArme && !ctx.sheet.spellcasting) return { error: "not_a_spellcaster" };
  const choixDuSort: IntentChoice =
    coupDuSort && choixAide.kind === "cast_spell" ? { kind: "weapon_attack", actionId: coupDuSort, targetId: choixAide.targetId, advantage: choixAide.advantage } : choixAide;
  // V4-189 : une arme à distance qui frappe au contact devient une arme improvisée.
  const choice: IntentChoice = avecCoupAuContact(ctx, choixDuSort, params.text);
  const caracDuSort = sortDArme ? ctx.sheet.spellcasting?.ability : undefined;
  const target =
    choice.kind === "free" || choice.targetId === null
      ? null
      : (data.targetDetails.find((t) => t.id === choice.targetId) ?? null);

  const intent = {
    text: params.text,
    kind: choice.kind,
    action_id: choice.kind === "free" ? null : choice.kind === "trade" ? choice.entryId : choice.actionId,
    target_id: target?.id ?? null,
    target_label: target?.label ?? null,
    corrected: params.corrected,
    ...(choice.kind === "free" && choice.echange ? { echange: choice.echange } : {}),
  };

  // Action libre : aucune resolution, et c'est un CHOIX consigne comme tel.
  // Le ticket l'exige explicitement — « un choix explicite, jamais un
  // contournement silencieux ». L'evenement le dit donc en toutes lettres.
  if (choice.kind === "free") {
    const types: FaitNarrable[] = [...(params.typesDuTexte ?? [])];
    const acteur = lePersonnage(params.entityId, data.actor.name, ctx);
    const facts = [...(params.imposee?.facts ?? []), fait(types, { sorte: "action_libre", acteur, texte: params.text })];
    // V3.2-24 : une action jouée sans dé dit pourquoi au narrateur — il raconte l'issue, il ne la juge pas.
    const sansJet = choice.sansJet;
    if (sansJet?.raison === "evidente") facts.push(fait(types, { sorte: "reussite_evidente", acteur, issue: "reussite" }));
    if (sansJet?.raison === "automatique") facts.push(fait(types, { sorte: "reussite_automatique", acteur, moyen: { cle: "", nom: sansJet.what }, mesures: { dd: sansJet.dc }, issue: "reussite" }));
    if (sansJet?.raison === "joueur") facts.push(fait(types, { sorte: "sans_jet", acteur }));
    if (sansJet?.raison === "echec_automatique") facts.push(fait(types, { sorte: "echec_automatique", acteur, moyen: { cle: "", nom: sansJet.what }, texte: sansJet.pourquoi, issue: "echec" }));
    if (sansJet?.raison === "sans_test" || sansJet?.raison === "refus") facts.push(sansJet.fait);
    // V3.2-101 (ADR 0125) : le serveur lance l'oracle ; le d20 et la réponse sont journalisés avec le tour.
    const oracle = !sansJet && choice.oracle ? consultOracle(choice.oracle, serverRng) : null;
    if (oracle) facts.push(oracleFact(oracle));
    const payload = { intent, facts, types: rangerLesFaits(types, facts), resolution: sansJet ? `sans_jet_${sansJet.raison}` : oracle ? "oracle" : "aucune", ...(oracle ? { oracle } : {}) };
    const eventId = await journalTurn(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    entityId: params.entityId,
    kind: "player_action",
    payload,
  });
    return { kind: "player_action", facts, eventId, detail: payload, effects: [...(params.imposee?.effects ?? [])], ...(params.imposee?.zonesForcees ? { zonesForcees: params.imposee.zonesForcees } : {}) };
  }

  if (choice.kind === "trade") {
    return executeTrade(supabase, { ...params, choice, data, target, intent });
  }

  if (choice.kind === "cast_spell") {
    const { cast, types: typesDuSort } = await recueillir(async () => ({ cast: await castSoloSpell(supabase, {
      ctx,
      spells: data.spells ?? [],
      campaignId: params.campaignId,
      callerId: params.callerId,
      worldId: params.world.id,
      locale: params.locale,
      choice,
      target,
      // V3.2-97 : seuls les présents que le serveur connaît ; une liste inventée ne vise personne.
      targets: (choice.targetIds ?? []).flatMap((id) => data.targetDetails.filter((t) => t.id === id)),
      // V4-120 : sur le plan, la zone prend tous les présents qu'elle couvre, nommés ou non.
      presents: data.targetDetails,
      text: params.text,
    }), types: faitsRecueillis() }));
    if ("error" in cast) return cast;
    // V4-184 (Détourner l'attaque) : l'allié qui a pris la place devient la cible des dégâts.
    const detourne = cast.detail.redirected_target as { id: string; label: string } | undefined;
    const payload = { intent: detourne ? { ...intent, target_id: detourne.id, target_label: detourne.label } : intent, facts: cast.facts, types: rangerLesFaits(typesDuSort, cast.facts), ...cast.detail };
    const eventId = await journalTurn(supabase, {
      campaignId: params.campaignId,
      callerId: params.callerId,
      entityId: params.entityId,
      kind: "roll",
      payload,
      runtimeBefore: cast.runtimeBefore,
      // V3.2-222 : une composante consumée a déjà quitté le sac ; le relevé d'avant le sort permet de l'annuler.
      ...(cast.inventoryBefore !== undefined ? { inventoryBefore: cast.inventoryBefore } : {}),
    });
    return { kind: "roll", facts: cast.facts, eventId, detail: payload, effects: cast.effects, ...(cast.zoneForcee ? { zoneForcee: cast.zoneForcee } : {}), ...(cast.zonesForcees ? { zonesForcees: cast.zonesForcees } : {}) };
  }

  if (choice.kind === "weapon_attack") {
    // V4-105 (D9, D10) : les états du personnage et d'une cible du combat changent l'attaque (À terre, Paralysé, Empoisonné…).
    const etats = await etatsPourLAttaque(supabase, { entityId: params.entityId, target, ctx, itemId: choice.actionId });
    // Charmé par sa cible : il ne peut pas l'attaquer ; le moteur refuse, aucun dé ne roule (comme à la pose).
    if (etats?.interdite) return { error: "charmed_by_target" };
    // V4-93 : un tir : sa portée et sa munition, vérifiées avant le dé (comme à la pose).
    const tir = params.campaignId ? await tirALaPose(supabase, { ctx, campaignId: params.campaignId, entityId: params.entityId, itemId: choice.actionId, targetId: target?.id ?? null, text: params.text }) : null;
    if (tir && "refus" in tir) return { error: tir.refus };
    // V4-189 : sans créature visée, la chose que la phrase nomme (« je frappe la porte ») : sa CA, ses PV dans la scène.
    const chose = !target && params.campaignId ? await choseVisee(supabase, { campaignId: params.campaignId, text: params.text }) : null;
    const avantageDuTir = tir ? tir.avantage : "normal";
    const attackRoll = await rollWeaponAttack(supabase, {
      entityId: params.entityId,
      campaignId: params.campaignId,
      itemId: choice.actionId,
      ...(caracDuSort ? { caracImposee: caracDuSort } : {}),
      advantage: combineAdvantage(etats ? combineAdvantage(choice.advantage, etats.avantage) : choice.advantage, avantageDuTir),
      locale: params.locale,
    });
    if ("error" in attackRoll) return { error: attackRoll.error };
    const rolledAttack = attackRoll.attack;
    if (!rolledAttack) return { error: "not_a_weapon" };
    const touchePresumee = attackVerdict(rolledAttack, target?.ac ?? null) === "hit";
    const attack = etats ? { ...rolledAttack, isCritical: critiqueSelonEtats(touchePresumee, rolledAttack.isCritical, etats) } : rolledAttack;

    // Sans CA connue, il n'y a pas de verdict — et on ne l'invente pas. Le
    // jet reste un fait complet ; c'est la table qui tranche, comme sur un
    // vrai plateau.
    const ac = target?.ac ?? chose?.profil.ac ?? null;
    // Regles 2024, meme verdict que la table (`attackVerdict`, ADR 0042) : un
    // 20 naturel touche, un 1 naturel rate, quelle que soit la CA.
    // Le verdict sur le dé lancé : un 20 naturel touche même quand un état lui retire le critique.
    const verdictAttack = attackVerdict(rolledAttack, ac);
    // V4-93 : sous l'eau, au-delà de la portée normale, le tir rate d'office.
    const hit = tir?.rateDOffice ? false : verdictAttack === null ? null : verdictAttack === "hit";

    const facts: string[] = [];
    if (sortDArme) facts.push(`${data.actor.name} lance ${sortDArme.label} : son attaque se fonde sur sa caractéristique d'incantation.`);
    if (etats && etats.avantage !== "normal") facts.push(`États : ${etats.avantage === "advantage" ? "avantage" : "désavantage"} à ce jet.`);
    if (etats && attack.isCritical && !rolledAttack.isCritical) facts.push(`${target?.label ?? "La cible"} est sans défense au contact : le coup est un critique.`);
    const crit = attack.isCritical ? " — critique" : attack.isCriticalFail ? " — échec critique" : "";
    const types: FaitNarrable[] = [];
    facts.push(
      direLeCoupDuPj(types, `${data.actor.name} attaque ${target ? target.label : chose ? chose.chose.libelle : "sans cible désignée"} avec ${attackRoll.weaponLabel}` +
        ` : ${attack.total} (dé : ${attack.trace[0]?.value ?? attack.total})${advantageLabel(choice.advantage)}` +
        (ac === null ? "" : ` contre CA ${ac} — ${hit ? "touché" : "raté"}`) +
        `${crit}.`, {
        acteur: lePersonnage(params.entityId, data.actor.name, ctx), cible: target, ctx, itemId: choice.actionId, arme: attackRoll.weaponLabel, total: attack.total, ca: ac, touche: hit,
        critique: attack.isCritical, echecCritique: attack.isCriticalFail, tir: tir !== null && !("refus" in tir) && tir.estUnTir,
      })
    );

    if (tir && tir.notes.length > 0) facts.push(`Tir : ${tir.notes.join(" ; ")}.`);
    // V4-93 : le tir est parti, une munition quitte le sac (le sac et la scène d'avant vont au journal).
    const tire = tir?.munition && params.campaignId ? await tirerUneMunition(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, munition: tir.munition }) : null;
    if (tire?.fait) facts.push(tire.fait);
    // V4-189 : l'arme lancée reste au sol, près de sa cible ; elle n'est plus en main.
    // V4-401 : une arme fragile ou grossière cède sur un 1 naturel ; brisée, elle ne reste pas au sol.
    const casse = await casserLArme(supabase, { ctx, callerId: params.callerId, itemId: choice.actionId, naturel: attack.trace[0]?.value ?? 0 });
    if (casse) facts.push(casse.fait);
    // V4-407 : la magie qui joue à chaque touche finit par se montrer.
    const montre = hit === true ? await noterLesManifestations(supabase, { ctx, campaignId: params.campaignId ?? null, userId: params.callerId, occasion: "touche", itemId: choice.actionId }) : null;
    if (montre) facts.push(...montre.faits);
    const lancer = !casse && tir && !("refus" in tir) && tir.lancee && params.campaignId ? await lancerLArmeAuSol(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, itemId: choice.actionId, targetId: target?.id ?? null }) : null;
    if (lancer?.fait) facts.push(lancer.fait);
    // V4-93 : « je l'assomme », au corps à corps.
    const assomme = !(tir && ("refus" in tir || tir.estUnTir)) && assommeDemande(params.text) && auCorpsACorps(ctx, choice.actionId);

    let damage = null;
    const effetsDuSort: ResolvedEffect[] = [];
    const effetsDeDeviation: ResolvedEffect[] = [];
    if (hit === true) {
      const damageRoll = await rollWeaponDamage(supabase, {
        entityId: params.entityId,
        campaignId: params.campaignId,
        itemId: choice.actionId,
        critical: attack.isCritical,
        versatile: false,
        lightExtra: choice.extra === "light",
        locale: params.locale,
        ...(caracDuSort ? { caracImposee: caracDuSort } : {}),
      });
      if ("error" in damageRoll) return { error: damageRoll.error };
      damage = damageRoll.damage ?? null;
      // V4-195 (Coup au but) : les dés radiants en plus, selon le niveau (doublés sur un critique), à part de ceux de l'arme.
      const desRadiants = sortDArme ? desRadiantsDuCoupAuBut(ctx.characterData.classes.reduce((s, c) => s + c.level, 0)) * (attack.isCritical ? 2 : 1) : 0;
      if (desRadiants > 0 && target) {
        const radiants = rollDice(desRadiants, 6, serverRng);
        effetsDuSort.push({ action: "deal_damage", who: target.id, amount: radiants.total, damage_type: "radiant" });
        facts.push(`${sortDArme!.label} : ${radiants.total} dégâts radiants en plus (${desRadiants}d6 : ${radiants.rolls.join(", ")}).`);
      }
      // V4-184 : un géant de pierre touché par un tir dévie le projectile (réaction) : les dégâts baissent avant d'être appliqués.
      const tenue = damage && target && params.campaignId && tir && !("refus" in tir) && tir.estUnTir ? armeDuPersonnage(ctx, choice.actionId) : null;
      const deviation =
        damage && target && params.campaignId && tenue && !("error" in tenue)
          ? await devierLeProjectile(supabase, {
              campaignId: params.campaignId,
              callerId: params.callerId,
              targetId: target.id,
              degats: damage.total,
              aDistance: true,
              type: tenue.weapon.damageType,
              tireur: { cle: params.entityId, nom: ctx.entityName, sauvegardeDex: ctx.sheet.savingThrows.dex.mod },
            })
          : null;
      if (deviation && damage) {
        facts.push(...deviation.faits);
        damage = { ...damage, total: deviation.degats };
        effetsDeDeviation.push(...deviation.effets);
      }
      if (damage) {
        // Les PV de la cible ne bougent pas : appliquer un effet est V3-B2.
        // Le fait est etabli et journalise, ce qui est tout ce dont la
        // narration a besoin — et ce qui permettra de l'appliquer plus tard
        // sans rejouer le de.
        facts.push(`Dégâts sur ${target?.label ?? chose?.chose.libelle ?? "la cible"} : ${damage.total}.`);
      }
    }
    // V4-189 : le coup porté sur la chose visée lui retire ses PV (sous son seuil, rien).
    const typeDuCoup = chose ? attaqueTypee(ctx, choice.actionId) : null;
    const surLaChose =
      chose && damage && params.campaignId
        ? await frapperLaChoseVisee(supabase, { campaignId: params.campaignId, callerId: params.callerId, chose: chose.chose, coup: [{ montant: damage.total, ...(typeDuCoup ? { type: typeDuCoup } : {}) }] })
        : null;
    if (surLaChose) facts.push(surLaChose.fait);

    const payload = {
      intent,
      facts,
      types: rangerLesFaits(types, facts),
      attack: { expression: attack.expression, total: attack.total, critical: attack.isCritical, critical_fail: attack.isCriticalFail, trace: attack.trace },
      ac,
      verdict: hit === null ? null : hit ? "hit" : "miss",
      damage: damage ? { expression: damage.expression, total: damage.total, trace: damage.trace, ...(assomme ? { knock_out: true } : {}), ...(sortDArme && choisitLeRadiant(params.text) ? { damage_type: "radiant" } : frappeEnForce(ctx, choice.actionId, params.text) ? { damage_type: "force" } : {}) } : null,
      weapon: attackRoll.weaponLabel,
      // V4-195 (Coup au but) : le sort lancé, pour le journal (le coût se lit au tour, comme un sort : l'action Magie).
      ...(sortDArme ? { spell: { key: sortDArme.key, label: sortDArme.label, cost: sortDArme.cost } } : {}),
    };
    const eventId = await journalTurn(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    entityId: params.entityId,
    kind: "roll",
    payload,
    // Le sac et la scène d'avant le premier changement du tour (la munition, puis le lancer, puis la chose frappée).
    ...(tire || casse || lancer || montre?.inventaireAvant ? { inventoryBefore: (tire ?? casse ?? lancer ?? montre)!.inventaireAvant ?? null } : {}),
    ...(tire || lancer || surLaChose ? { sceneBefore: (tire ?? lancer ?? surLaChose)!.sceneAvant } : {}),
  });
    return { kind: "roll", facts, eventId, detail: payload, effects: [...effetsDuSort, ...effetsDeDeviation] };
  }

  const rollParams = {
    entityId: params.entityId,
    campaignId: params.campaignId,
    callerId: params.callerId,
    advantage: choice.advantage,
    dc: choice.dc,
    // Un jet cache n'a aucun sens en solo : le joueur EST la table.
    hidden: false,
    locale: params.locale,
    sansPratique: true as const,
  };
  const outcome =
    choice.kind === "skill_check"
      ? await rollSkillCheck(supabase, {
          ...rollParams,
          skill: choice.actionId,
          // V4-173 (ex-V4-141) : la créature cherchée ou pistée.
          cible: params.campaignId === null ? null : await cibleDuTestSolo(supabase, { ctx, campaignId: params.campaignId, skill: choice.actionId, text: params.text, targetId: target?.id ?? null }),
        })
      : choice.kind === "ability_check"
        ? await rollAbilityCheck(supabase, { ...rollParams, ability: choice.actionId })
        : await rollSavingThrow(supabase, { ...rollParams, ability: choice.actionId });

  if (!outcome.ok) return { error: outcome.reason };

  const types: FaitNarrable[] = [];
  const naturel = outcome.roll.trace[0]?.value;
  const detail = rollDetail(outcome.roll.chips);
  const facts = [
    fait(types, {
      sorte: "jet",
      acteur: lePersonnage(params.entityId, data.actor.name, ctx),
      ...(target ? { cible: ref(target.id, target.label) } : {}),
      moyen: { cle: choice.actionId, nom: outcome.roll.what },
      mesures: { total: outcome.roll.total, ...(naturel === undefined ? {} : { de: naturel }), ...(outcome.roll.dc === null ? {} : { dd: outcome.roll.dc }) },
      ...(detail ? { chiffres: detail } : {}),
      ...(outcome.roll.verdict === null ? {} : { issue: outcome.roll.verdict === "success" ? ("reussite" as const) : ("echec" as const) }),
    }),
  ];
  const payload = {
    intent,
    facts,
    types: rangerLesFaits(types, facts),
    check: {
      what: outcome.roll.what,
      expression: outcome.roll.expression,
      total: outcome.roll.total,
      dc: outcome.roll.dc,
      verdict: outcome.roll.verdict,
      trace: outcome.roll.trace,
    },
  };
  const eventId = await journalTurn(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    entityId: params.entityId,
    kind: "roll",
    payload,
  });
  return { kind: "roll", facts, eventId, detail: payload, effects: outcome.roll.triggers?.effects ?? [] };
}

/**
 * V3-B5 — « Le moteur demande un jet, il ne le lance pas. »
 *
 * `executeIntent` (ci-dessus) reste tel quel pour l'action LIBRE — rien à
 * demander, rien à changer, c'est déjà un choix consigné en un temps. Pour
 * une intention MÉCANIQUE, ce qui suit remplace l'ancien réflexe « on lit,
 * on lance, on journalise en un seul appel » par deux temps distincts :
 *
 *   POSER   — `proposeIntentRequest`. Calcule tout ce qu'un jet demanderait
 *             (modificateur, DD, cible) et le FIGE dans
 *             `entity_runtime_state.pending_request`. Aucun dé, aucun
 *             `session_event` : une demande posée n'est pas encore un fait.
 *   ENCAISSER — `resolveIntentRequest`. Reçoit un nombre NU (1 à 20) —
 *             annoncé à la main ou lu sur le volet de dés — et lui ajoute le
 *             modificateur FIGÉ à la pose, jamais recalculé depuis la fiche
 *             au moment d'encaisser (elle a pu changer entre les deux).
 *
 * **Pourquoi le modificateur se fige à la pose.** Un buff appliqué entre la
 * demande et la réponse ne doit ni gonfler ni dégonfler un jet déjà promis
 * au joueur — ce qui a été annoncé (« Attaque, épée longue, +5 ») est ce à
 * quoi le joueur répond, pas une fiche qui aurait bougé sous ses pieds.
 *
 * **Une attaque qui touche CHAÎNE une demande de dégâts** plutôt que de
 * clore la première : c'est la lecture retenue de « un tour peut porter
 * plusieurs jets... ils partent ensemble » — deux annonces consécutives du
 * même tour, jamais un formulaire à deux nombres imposé au joueur.
 *
 * **Ce que ce ticket NE branche PAS encore, et pourquoi ce n'est pas un
 * manque.** Les boutons de la fiche jouable et le volet de dés continuent
 * d'appeler leurs chemins habituels (`rollWeaponAttack`, `rollSkillCheck`...),
 * inchangés — les rendre conscients d'une demande en cours est un chantier
 * séparé, sur des composants PARTAGÉS avec des contextes hors solo (écran
 * Initiative, fiche large, campagne à MJ humain), où une demande n'existe
 * pas et ne doit rien changer. Ce fichier livre le mécanisme central et le
 * chemin « annoncé à la main »/« volet », en accord explicite avec l'auteur
 * (24 septembre) : « le cœur maintenant, la fiche jouable et le volet de
 * dés en suivi ».
 */

/** V3.2-24 : `auto` — le pire jet atteint le DD tiré du palier ; rien n'est posé, la route joue le tour sans dé. */
export type ProposeIntentOutcome =
  | { kind: "pending"; request: PendingRequest }
  | { kind: "auto"; what: string; dc: number }
  /** V4-110 : raté d'office, sans dé (Assourdi qui écoute). */
  | { kind: "auto_fail"; what: string; pourquoi: string }
  /** V4-90 : aucun test n'est dû, le fait le dit (accord ou refus d'Influence, se cacher à découvert). */
  | { kind: "sans_test"; fait: string }
  /** V4-183 : refusé avant tout geste (se cacher à découvert) : gratuit. */
  | { kind: "refus"; fait: string }
  | { error: IntentErrorReason };

interface PendingBasis {
  kind: PendingRequestKind;
  action_id: string;
  dc: number | null;
  /** Borne haute du nombre nu attendu — voir `zPendingRequest.die_max`. */
  die_max: number;
  modifier: number;
  chips: Source[];
  what: string;
  /** V3.1-156 : dés de bonus de la fiche, lancés par le serveur à la résolution. */
  bonus_dice: { count: number; faces: number; label: string; damage_type?: string }[];
  /** ADR 0119 : le plancher de chaque dé de dégâts (Armes à deux mains). */
  die_min?: number;
  /** Combat à deux armes : l'attaque en plus d'une arme Légère, transmise aux dégâts chaînés. */
  light_extra?: boolean;
  /** V3.2-277 : le détail du DD fin (base, conditions, total), pour le fait du jet. */
  dc_detail?: DcDetail;
  /** V3.2-277 : l'avantage ou le désavantage que la scène donne, combiné à celui de la barre. */
  advantage?: AdvantageState;
}

// V4-195 : un dé `soustrait` (Imprécation) garde son signe jusqu'au jet.
const desDeBonus = (dice: readonly BonusDie[]) => dice.map((d) => ({ count: d.count, faces: d.faces, label: d.label, ...(d.soustrait ? { soustrait: true as const } : {}) }));
/** V4-173 : les dés d'un autre type que l'arme gardent leur type ; la résolution les lance et les applique à part. */
const desDeBonusTypes = (dice: readonly BonusDie[], typeDuJet: string | undefined) => {
  const { avecLeJet, aPart } = separerDesTypes(dice, typeDuJet);
  return [...desDeBonus(avecLeJet), ...aPart.map((d) => ({ count: d.count, faces: d.faces, label: d.label, damage_type: d.damageType!, ...(d.soustrait ? { soustrait: true as const } : {}) }))];
};

/**
 * "1d6" -> 6, "2d6" -> 12 — jamais un modificateur, deja separe dans
 * `abilityMod`. Les degats d'arme (SRD comme homebrew, `weaponProposal.ts`)
 * sont toujours une formule NdM simple ; une autre forme est un bogue en
 * amont, pas un cas a couvrir en silence.
 */
function diceFormulaMax(formula: string): number {
  const match = /^(\d*)d(\d+)$/i.exec(formula.trim());
  if (!match) throw new Error(`Formule de dégâts d'arme inattendue : ${formula}`);
  const count = match[1] === "" ? 1 : Number(match[1]);
  const faces = Number(match[2]);
  return count * faces;
}

/** Ce qu'une intention mécanique demanderait — sans rien lancer. Même trio de resolveurs que `executeIntent` (armes : `characterActions.ts` ; tests/sauvegardes : la fiche dérivée directement, comme `checkRolls.ts` le fait déjà), jamais une quatrième lecture de la fiche. */
function buildPendingBasis(
  ctx: CharacterActionContext,
  choice: RollChoice
): PendingBasis | { error: IntentErrorReason } {
  // V4-172 : un moine sous Arts martiaux frappe à mains nues comme avec une arme (son dé, sa Dextérité) : le chemin des armes.
  if (choice.kind === "weapon_attack" && choice.actionId === UNARMED_ACTION_ID && !mainsNuesEnArme(ctx)) {
    const frappe = mainsNuesDe(ctx);
    const what = "Attaque — Frappe à mains nues";
    return {
      kind: "weapon_attack",
      action_id: UNARMED_ACTION_ID,
      dc: null,
      die_max: 20,
      modifier: frappe.attackModifier,
      chips: [{ label: what, value: frappe.attackModifier }],
      what,
      bonus_dice: [],
    };
  }

  if (choice.kind === "weapon_attack") {
    // V4-167 : un objet du sac, ou une attaque de la bête sous Forme sauvage.
    const tenue = armeDuPersonnage(ctx, choice.actionId);
    if ("error" in tenue) return tenue;
    const weapon = tenue.weapon;
    const ability = weaponAttackAbility(weapon.properties, weapon.isRanged, ctx.sheet.abilities.str.mod, ctx.sheet.abilities.dex.mod, ctx.sheet.abilities.cha.mod, modsDeLaFiche(ctx.sheet.abilities));
    // V3.1-156 (ADR 0074) : les bonus des règles du personnage, comme `rollWeaponAttack`.
    const extra = rollBonus(ctx.sheet, { roll: "attack", kind: "weapon", properties: weaponRollProperties(weapon), ability, item: `item:${choice.actionId}` });
    // V4-189 : une arme improvisée se manie sans maîtrise.
    const nombres = nombresDeLArme(ctx.sheet, ability, weapon.properties);
    const modifier = nombres.abilityMod + (maitriseDeLArme(weapon) ? nombres.proficiencyBonus : 0) + extra.value;
    const what = `Attaque — ${tenue.label}${choice.extra === "light" ? " (attaque en plus)" : ""}`;
    return {
      kind: "weapon_attack",
      action_id: choice.actionId,
      dc: null,
      die_max: 20,
      modifier,
      chips: [{ label: what, value: modifier }],
      what,
      bonus_dice: desDeBonus(extra.dice),
      ...(choice.extra === "light" ? { light_extra: true } : {}),
      // V4-130 : l'avantage des règles du personnage (Témérité : attaques de Force), comme `rollWeaponAttack`.
      ...(extra.rollState !== "normal" ? { advantage: combineAdvantage(choice.advantage, extra.rollState) } : {}),
    };
  }

  if (choice.kind === "skill_check") {
    const result = ctx.sheet.skills[choice.actionId];
    return {
      kind: "skill_check",
      action_id: choice.actionId,
      dc: choice.dc,
      die_max: 20,
      modifier: result.mod,
      chips: result.sources,
      what: `${SKILL_LABELS_FR[choice.actionId]} — test de ${ABILITY_LABELS[SKILL_ABILITIES[choice.actionId]]}`,
      bonus_dice: desDeBonus(result.dice),
      // V4-130 : l'avantage de la fiche (la Rage aux tests de Force, Savoir primal) compte.
      advantage: combineAdvantage(choice.advantage, avantageDeTestDeLaFiche(ctx.sheet, { kind: "skill", key: choice.actionId })),
      ...plancherDuTest(ctx.sheet, SKILL_ABILITIES[choice.actionId], choice.actionId),
      ...(choice.marchandage ? { marchandage: true as const } : {}),
      ...(choice.estimation ? { estimation: choice.estimation } : {}),
      ...(choice.marcheNoir ? { marche_noir: true as const } : {}),
      ...(choice.milieu ? { milieu: choice.milieu } : {}),
      ...(choice.bruit ? { bruit: true as const } : {}),
    };
  }

  if (choice.kind === "ability_check") {
    // V3.1-46 : le jet de caractéristique de la fiche (Touche-à-tout compris).
    const result = ctx.sheet.abilityChecks[choice.actionId];
    return {
      kind: "ability_check",
      action_id: choice.actionId,
      dc: choice.dc,
      die_max: 20,
      modifier: result.mod,
      chips: result.sources,
      what: `Test de ${ABILITY_LABELS[choice.actionId]}`,
      bonus_dice: desDeBonus(result.dice),
      advantage: combineAdvantage(choice.advantage, avantageDeTestDeLaFiche(ctx.sheet, { kind: "ability", key: choice.actionId })),
      ...plancherDuTest(ctx.sheet, choice.actionId),
    };
  }

  const save = ctx.sheet.savingThrows[choice.actionId];
  return {
    kind: "saving_throw",
    action_id: choice.actionId,
    dc: choice.dc,
    die_max: 20,
    modifier: save.mod,
    chips: save.sources,
    what: `Sauvegarde de ${ABILITY_LABELS[choice.actionId]}`,
    bonus_dice: desDeBonus(save.dice),
    advantage: combineAdvantage(choice.advantage, avantageDeSauvegardeDeLaFiche(ctx.sheet, choice.actionId, [])),
  };
}

/**
 * Même calcul que `buildPendingBasis` pour l'arme d'une demande de dégâts
 * CHAÎNÉE après une attaque qui a touché — jamais de DD (les dégâts ne se
 * comparent à rien), jamais de cible pour le modificateur (la cible est
 * déjà fixée par l'attaque). `critical` double `die_max`, jamais le
 * modificateur (même règle que `doubleDiceCounts`, action.ts).
 */
function buildDamageBasis(ctx: CharacterActionContext, itemId: string, critical: boolean, lightExtra = false, faits?: FaitsDuJet): PendingBasis | { error: IntentErrorReason } {
  const tenue = armeDuPersonnage(ctx, itemId);
  if ("error" in tenue) return tenue;
  const weapon = tenue.weapon;
  const ability = weaponAttackAbility(weapon.properties, weapon.isRanged, ctx.sheet.abilities.str.mod, ctx.sheet.abilities.dex.mod, ctx.sheet.abilities.cha.mod, modsDeLaFiche(ctx.sheet.abilities));
  // V3.1-156 (ADR 0074) : la Rage et les bonus de dégâts d'arme, comme `rollWeaponDamage`.
  // V4-173 : avec les marques posées sur la cible (le d6 ou le d10 de la Marque du chasseur, en force).
  const extra = rollBonus(ctx.sheet, { roll: "damage", kind: "weapon", ability, properties: weaponRollProperties(weapon), item: `item:${itemId}`, ...(weapon.damageType ? { damageType: weapon.damageType } : {}), ...(faits ? { faits } : {}) });
  // Combat à deux armes : l'attaque en plus d'une arme Légère n'ajoute le modificateur que s'il est négatif, ou avec le don.
  const modCarac = nombresDeLArme(ctx.sheet, ability, weapon.properties).abilityMod;
  // V4-197 : la seconde lame (arme d'aptitude) ajoute son modificateur, à la différence d'une arme Légère.
  const modifier = (lightExtra ? lightExtraDamageMod(modCarac, lightExtraAddsAbility(ctx.sheet) || estArmeDAptitude(itemId)) : modCarac) + extra.value;
  // ADR 0119 : avec de vrais dés, la personne qui joue applique le plancher elle-même ; le libellé le lui dit.
  const plancher = extra.dieMin !== null && extra.dieMin > 1 ? extra.dieMin : null;
  const libelle = `Dégâts — ${tenue.label}${lightExtra ? " (attaque en plus)" : ""}`;
  const what = plancher ? `${libelle} (chaque dé sous ${plancher} compte ${plancher})` : libelle;
  const dieMax = diceFormulaMax(weapon.damageDice) * (critical ? 2 : 1);
  // Les dés de bonus doublent au critique, comme les dés de l'arme.
  const bonus = desDeBonusTypes(extra.dice, weapon.damageType ?? undefined).map((d) => ({ ...d, count: d.count * (critical ? 2 : 1) }));
  return { kind: "weapon_damage", action_id: itemId, dc: null, die_max: dieMax, modifier, chips: [{ label: libelle, value: modifier }], what, bonus_dice: bonus, ...(plancher ? { die_min: plancher } : {}), ...(lightExtra ? { light_extra: true } : {}) };
}

/** V3.2-147 — Le sort vu à reconnaître chez la cible (un présent, ou un participant du combat de cette partie). */
async function sortVuDeLaCible(supabase: TypedClient, p: { campaignId: string; targetId: string; callerId: string; locale: Locale }) {
  let npcEntityId: string | null = null;
  if (p.targetId.startsWith("entity:")) npcEntityId = p.targetId.slice("entity:".length);
  else if (p.targetId.startsWith("participant:")) {
    const participant = await getCombatParticipantById(supabase, p.targetId.slice("participant:".length));
    const combat = participant?.entity_id ? await getCombatById(supabase, participant.combat_id) : null;
    npcEntityId = combat?.campaign_id === p.campaignId ? (participant?.entity_id ?? null) : null;
  }
  return npcEntityId ? sortAReconnaitreChez(supabase, { campaignId: p.campaignId, npcEntityId, callerId: p.callerId, locale: p.locale }) : null;
}

/**
 * Reservee aux choix MECANIQUES d'une fiche EN campagne. L'action libre et
 * la fiche vue hors campagne n'ont rien a poser — aucun etat de jeu a
 * modifier, aucun jet a differer — et continuent de passer par `playTurn`/
 * `executeIntent`, exactement comme avant ce ticket ; c'est `route.ts` qui
 * fait ce tri, pas cette fonction.
 */
export async function proposeIntentRequest(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string;
    callerId: string;
    world: { id: string; slug: string };
    locale: Locale;
    text: string;
    corrected: boolean;
    choice: RollChoice;
    /** V4-228 : le sujet sur lequel la cible hésite ; le test est alors l'action Influence, quoi que dise la phrase. */
    sujet?: CleDeSujet;
    /** V4-229 : ce qu'elle dit en hésitant, montré avec la demande. */
    hesitation?: string;
  }
): Promise<ProposeIntentOutcome> {
  // V3.2-274 : la fiche, calculée une seule fois pour la barre et pour la demande.
  let ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
  if (!ctx) return { error: "not_found" };
  const data = await buildIntentBarData(supabase, { ...params, ctx });
  if (!data) return { error: "not_found" };
  // V4-189 : une arme à distance qui frappe au contact devient une arme improvisée.
  let choice = avecCoupAuContact(ctx, params.choice, params.text);
  const target = choice.targetId === null ? null : (data.targetDetails.find((t) => t.id === choice.targetId) ?? null);

  // V4-146 (esquisse A) : la phrase prend l'Arme sacrée avec l'attaque ; posée, la fiche est relue pour que son bonus compte dès ce jet.
  const armeSacree =
    choice.kind === "weapon_attack" && target
      ? await armeSacreeALaPose(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text, itemId: choice.actionId })
      : null;
  if (armeSacree?.relire) {
    const relu = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
    if (relu) ctx = relu;
  }

  // V4-90 (Étude) : étudier une créature se teste avec la compétence de savoir de son type ; le moteur la choisit.
  const etude = choice.kind === "skill_check" && choice.dc === null && target ? await etudeALaPose(supabase, { targetId: target.id, skill: choice.actionId }) : null;
  if (etude?.changee && choice.kind === "skill_check") choice = { ...choice, actionId: etude.competence };

  const basis = buildPendingBasis(ctx, choice);
  if ("error" in basis) return basis;
  if (etude && choice.kind === "skill_check") basis.what = `${basis.what}, pour étudier ${target?.label ?? "la créature"}${etude.changee ? ` (le savoir sur ce genre de créature relève de ${SKILL_LABELS_FR[choice.actionId]})` : ""}`;
  if (armeSacree) basis.what = `${basis.what} (${armeSacree.note})`;

  // V3.2-24 (ADR 0113) : le palier du classement devient un DD, ici, par le
  // moteur ; et si le pire jet l'atteint, aucun dé ne se pose.
  const tier = choice.kind === "weapon_attack" ? undefined : choice.tier;

  // V4-110 (`hearing.none`) : qui n'entend rien rate d'office un test de Perception qui demande l'ouïe, sans dé.
  if (choice.kind === "skill_check" && testDemandeLOuie({ competence: choice.actionId, texte: params.text })) {
    const etats = (await getEntityRuntimeState(supabase, params.entityId, params.campaignId)).conditions;
    if (estSourd({ capacites: ctx.sheet.worldCapabilities, etats: [...etats, ...ctx.activeEffects.flatMap((e) => e.conditions)] })) {
      return { kind: "auto_fail", what: basis.what, pourquoi: `${ctx.entityName} n'entend rien` };
    }
  }

  // V4-125 : en combat, la Discrétion est l'action Se cacher : DD 15 (règles 2024), jamais de réussite automatique.
  const cacheEnCombat = choice.kind === "skill_check" && choice.actionId === "stealth" && choice.dc === null && (await getSceneState(supabase, params.campaignId))?.activeCombatId != null;
  if (cacheEnCombat) basis.what = `${basis.what}, pour se cacher (DD ${DD_SE_CACHER})`;
  // V4-90 : sur le plan, sans abri important ni visibilité nulle face à un ennemi, se cacher est refusé, sans dé.
  if (cacheEnCombat) {
    const refus = await refusDeSeCacherSolo(supabase, { campaignId: params.campaignId, entityId: params.entityId, worldId: params.world.id, locale: params.locale, fiche: ctx });
    if (refus) return { kind: "refus", fait: refus };
  }

  // V4-90 (Influence, option A de l'auteur) : un test de Charisme ou de Dressage sur un présent : accord ou refus sans
  // test, sinon le DD de la règle (15 ou son Intelligence) et l'avantage de son attitude. Un DD saisi à la main l'emporte.
  const influence =
    !cacheEnCombat && choice.kind === "skill_check" && (choice.dc === null || params.sujet) && target?.source === "scene" && target.id.startsWith("entity:")
      ? await influenceALaPose(supabase, { worldId: params.world.id, campaignId: params.campaignId, pcEntityId: params.entityId, npcId: target.id.slice("entity:".length), skill: choice.actionId, text: params.text, qui: ctx.entityName, cible: target.label, ...(ctx.languages ? { langues: ctx.languages } : {}), ...(params.sujet ? { surUnSujet: true } : {}) })
      : null;
  if (influence?.kind === "sans_test") return { kind: "sans_test", fait: influence.fait };
  if (influence?.kind === "refus") return { kind: "refus", fait: influence.fait };
  if (influence?.kind === "test") {
    basis.what = `${basis.what}, ${influence.note}`;
    if (influence.avantage !== "normal") basis.advantage = combinerTous(basis.advantage ?? choice.advantage, influence.avantage);
  }
  // V4-195 (Charmé) : la créature que le personnage a charmée lui accorde l'Avantage aux tests sociaux contre elle.
  if (choice.kind === "skill_check" && (COMPETENCES_SOCIALES as readonly string[]).includes(choice.actionId) && target && (await charmeeParLePj(supabase, { campaignId: params.campaignId, pjEntityId: params.entityId, targetId: target.id }))) {
    basis.advantage = combinerTous(basis.advantage ?? choice.advantage, "advantage");
    basis.what = `${basis.what} (${target.label} est sous son charme : avantage)`;
  }
  // V4-375 : convaincre des gens dont on ne parle pas la langue se fait avec un désavantage.
  if (choice.kind === "skill_check" && (COMPETENCES_SOCIALES as readonly string[]).includes(choice.actionId)) {
    const scene = await getSceneState(supabase, params.campaignId);
    // V4-377 : face à une personne nommée, c'est elle qui comprend, ou non ; face à la foule, la ville.
    const visee = target?.source === "scene" && target.id.startsWith("entity:") ? target.id.slice("entity:".length) : null;
    const compris = visee ? comprisDe(scene, params.entityId, { id: visee, langues: influence?.kind === "test" ? influence.langues : null }) : comprisIci(scene, params.entityId);
    // V5-48 : sans classes, la parole ne porte pas plus haut que le niveau de la langue employée ; ce plafond tient lieu de désavantage tant qu'il reste quelques mots.
    const { plafond, retire } = porteeDeLaParole(scene, params.entityId, visee ? { id: visee, langues: influence?.kind === "test" ? influence.langues : null } : null, ctx.competences?.lecteur.test(choice.actionId).level ?? 0);
    if (retire > 0 && !scene?.activeCombatId) {
      basis.modifier -= retire;
      basis.what = `${basis.what} (la langue manque : sa parole ne vaut ici que ${plafond})`;
    }
    if (scene && !scene.activeCombatId && compris === "none" && !(plafond !== null && plafond > 0)) {
      basis.advantage = combinerTous(basis.advantage ?? choice.advantage, "disadvantage");
      basis.what = `${basis.what} (${visee ? `aucune langue commune avec ${target!.label}` : `on parle ici une langue que ${ctx.entityName} ne comprend pas`} : désavantage)`;
    }
  }
  // La Tromperie garde son DD opposé (V3.2-82) ; les autres influences prennent celui de la règle.
  const ddInfluence = influence?.kind === "test" && (params.sujet || !(choice.kind === "skill_check" && choice.actionId === "deception")) ? influence.dd : null;

  // V4-173 (ex-V4-141) : chercher ou pister une créature (la cible, ou « ma proie ») : les modificateurs en situation
  // de la fiche contre elle (l'Avantage de la Marque du chasseur), posés avec le jet.
  if (choice.kind === "skill_check") {
    const cibleVisee = await cibleDuTestSolo(supabase, { ctx, campaignId: params.campaignId, skill: choice.actionId, text: params.text, targetId: target?.id ?? null });
    const vise = cibleVisee ? await faitsDuTestVise(supabase, { ctx, campaignId: params.campaignId, cible: cibleVisee, callerIsGm: true }) : null;
    const enSituation = vise ? testEnSituation(ctx.sheet, choice.actionId, SKILL_ABILITIES[choice.actionId], vise.faits) : null;
    if (enSituation && enSituation.avantage !== "normal") {
      basis.advantage = combinerTous(basis.advantage ?? choice.advantage, enSituation.avantage);
      basis.what = `${basis.what}${vise?.label ? ` contre ${vise.label}` : ""} (${enSituation.raisons.join(", ") || "situation"} : ${enSituation.avantage === "advantage" ? "avantage" : "désavantage"})`;
    }
  }

  // V3.2-82 : mentir à un présent, se cacher de lui, lui faire les poches — son jet devient le DD, à la place
  // du palier. Un DD saisi à la main l'emporte. Réussite automatique seulement si le pire jet atteint son total.
  const oppose =
    !cacheEnCombat && ddInfluence === null && choice.kind === "skill_check" && choice.dc === null && target?.source === "scene" && target.id.startsWith("entity:")
      ? await ddOpposeDuPnj(supabase, { npcId: target.id.slice("entity:".length), skill: choice.actionId, campaignId: params.campaignId })
      : null;
  if (oppose) {
    const what = `${basis.what}, contre la ${oppose.label} de ${target?.label ?? "la cible"}${oppose.auSoleil ? " (en plein soleil, avec désavantage)" : ""}`;
    if (1 + basis.modifier >= oppose.dc) return { kind: "auto", what, dc: oppose.dc };
    basis.what = what;
  }

  // V3.2-147 : un jet d'Arcanes sur un PNJ qu'on a vu lancer un sort cherche à le reconnaître ; le moteur fixe le DD
  // d'après le niveau du sort (15 + niveau). Un DD saisi à la main l'emporte.
  const aReconnaitre =
    !oppose && ddInfluence === null && choice.kind === "skill_check" && choice.actionId === "arcana" && choice.dc === null && target
      ? await sortVuDeLaCible(supabase, { campaignId: params.campaignId, targetId: target.id, callerId: params.callerId, locale: params.locale })
      : null;
  if (aReconnaitre) basis.what = `${basis.what}, pour reconnaître le sort de ${target?.label ?? "la cible"}`;

  // V3.2-277 (ADR 0147) : sans DD saisi, opposé ni sort à reconnaître, le moteur fixe un DD fin : la chose visée
  // (chose cachée d'une fouille, serrure, mur, porte), sinon le palier, puis les conditions de la scène.
  const fin =
    !cacheEnCombat && ddInfluence === null && !oppose && !aReconnaitre && (choice.kind === "skill_check" || choice.kind === "ability_check") && choice.dc === null
      ? await ddFinDuTest(supabase, {
          ctx,
          worldId: params.world.id,
          campaignId: params.campaignId,
          check: { kind: choice.kind, actionId: choice.actionId },
          targetId: target?.id ?? null,
          text: params.text,
          tier,
        })
      : null;
  if (fin?.impossible) return { error: fin.impossible };
  if (fin) {
    basis.dc_detail = fin.detail;
    if (fin.advantage) basis.advantage = combineAdvantage(basis.advantage ?? choice.advantage, fin.advantage);
  }
  // V4-90 : un test qui se sert d'un outil du sac (outils de voleur pour une serrure) suit la règle des outils :
  // maîtrisé, la maîtrise s'ajoute (une fois) ; la compétence maîtrisée aussi, l'avantage.
  if (fin?.outil && choice.kind === "skill_check") {
    const competence = ctx.sheet.skills[choice.actionId];
    const outil = testAvecOutil({
      bonusDeBase: ctx.sheet.abilities[SKILL_ABILITIES[choice.actionId]].mod,
      bonusDeMaitrise: ctx.sheet.proficiencyBonus,
      outilMaitrise: ctx.sheet.toolProficiencies.includes(fin.outil),
      competenceMaitrisee: usesProficiency(competence),
    });
    const nom = outilSrd(fin.outil)?.nom ?? fin.outil;
    if (outil.bonus > basis.modifier) {
      basis.chips = [...basis.chips, { label: `Maîtrise : ${nom}`, value: outil.bonus - basis.modifier }];
      basis.modifier = outil.bonus;
    }
    if (outil.avantage) basis.advantage = combineAdvantage(basis.advantage ?? choice.advantage, "advantage");
    basis.what = `${basis.what}, avec ${nom.toLowerCase()}${ctx.sheet.toolProficiencies.includes(fin.outil) ? ` maîtrisés${outil.avantage ? " (avantage : compétence maîtrisée aussi)" : ""}` : ""}`;
  }

  if (ddInfluence !== null && basis.advantage !== "disadvantage" && 1 + basis.modifier >= ddInfluence) return { kind: "auto", what: basis.what, dc: ddInfluence };
  const tierDc = cacheEnCombat ? DD_SE_CACHER : ddInfluence !== null ? ddInfluence : oppose ? oppose.dc : aReconnaitre ? aReconnaitre.dd : fin ? fin.dc : tier ? dcForTier(tier) : null;
  // La réussite automatique (ADR 0113 §3) : le pire jet atteint le DD fixé ; jamais sous un désavantage de la scène.
  if (fin && basis.advantage !== "disadvantage" && 1 + basis.modifier >= fin.dc) return { kind: "auto", what: basis.what, dc: fin.dc };
  if (!cacheEnCombat && ddInfluence === null && !fin && !oppose && !aReconnaitre && tier && tierDc !== null && autoSuccess({ tier, modifier: basis.modifier })) return { kind: "auto", what: basis.what, dc: tierDc };

  // V3.2-127 (ADR 0132) : le mobilier entre l'attaquant et la cible l'abrite ; un abri total interdit de la viser.
  let abri: Awaited<ReturnType<typeof abriDeLaCible>> = null;
  if (basis.kind === "weapon_attack" && target) {
    try {
      abri = await abriDeLaCible(supabase, { campaignId: params.campaignId, actorEntityId: params.entityId, targetId: target.id });
    } catch (e) {
      // L'attaque passe d'abord : sans plan lisible, elle se joue comme sans plan.
      console.error("Abri de la cible non mesuré", e);
    }
    if (abri && abri.bonus === null) return { error: "total_cover" };
    // V4-181 : un Mur de vent (flèche ordinaire) ou un Mur prismatique (sa couche rouge ou orange) arrête le tir : on ne vise pas au travers.
    const tenue = choice.kind === "weapon_attack" ? armeDuPersonnage(ctx, choice.actionId) : null;
    if (tenue && !("error" in tenue) && tenue.weapon.isRanged) {
      const tir = { projectile: estUnProjectile({ proprietes: tenue.weapon.properties }), magique: armeMagique(ctx.sheet, choice.actionId) };
      if (await murQuiArreteLeTirSolo(supabase, { campaignId: params.campaignId, actorEntityId: params.entityId, targetId: target.id, tir })) return { error: "total_cover" };
    }
    // V4-118 (H10) : une règle fait ignorer l'abri partiel ou important (une attaque d'arme à distance, ou toute attaque).
    const genre = tenue && !("error" in tenue) && tenue.weapon.isRanged ? "ranged_weapon" : "melee_weapon";
    if (abri && abri.bonus && abriApresLesRegles(abri.bonus, ctx.sheet.ignoredCover, genre) === 0) {
      basis.what = `${basis.what}, l'abri de ${target.label} ne compte pas (${COVER_LABEL_FR[abri.level]})`;
      abri = { ...abri, bonus: 0 };
    }
    if (abri && abri.bonus) basis.what = `${basis.what}, ${target.label} à l'abri (${COVER_LABEL_FR[abri.level]}${abri.source ? `, ${abri.source}` : ""}, +${abri.bonus} à la CA)`;
  }
  const bonusAbri = abri?.bonus ?? 0;

  // V4-93 : un tir (arme à distance, arme lancée) : sa portée et sa munition, vérifiées avant tout dé.
  const tir = basis.kind === "weapon_attack" && choice.kind === "weapon_attack" ? await tirALaPose(supabase, { ctx, campaignId: params.campaignId, entityId: params.entityId, itemId: choice.actionId, targetId: target?.id ?? null, text: params.text }) : null;
  if (tir && "refus" in tir) return { error: tir.refus };
  if (tir && tir.notes.length > 0) basis.what = `${basis.what} (${tir.notes.join(" ; ")})`;
  // V4-189 : sans créature visée, la chose que la phrase nomme (« je frappe la porte ») : sa CA est le DD du jet.
  const chose = basis.kind === "weapon_attack" && !target ? await choseVisee(supabase, { campaignId: params.campaignId, text: params.text }) : null;
  if (chose) basis.what = `${basis.what}, contre ${chose.chose.libelle} (${chose.restants} PV sur ${chose.profil.hp})`;
  // V4-93 : « je l'assomme », au corps à corps seulement : le coup qui mettrait à 0 PV laissera la cible Inconsciente à 1 PV.
  const assomme = basis.kind === "weapon_attack" && choice.kind === "weapon_attack" && !(tir && ("refus" in tir || tir.estUnTir)) && assommeDemande(params.text) && auCorpsACorps(ctx, choice.actionId);
  if (assomme) basis.what = `${basis.what} (pour assommer)`;

  // Reste de V3.2-66 : la demande qu'on remplace avait ouvert un combat sans qu'aucun dé ne roule (l'initiative
  // ou l'ancienne attaque d'ouverture) : ce combat n'a pas eu lieu. Retiré AVANT d'en ouvrir un autre, qu'il bloquerait.
  const previous = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const combatRetire = await retirerCombatNonEngage(supabase, { campaignId: params.campaignId, callerId: params.callerId, combatId: previous.pending_request?.combat_opened_id });

  // ADR 0121 : attaquer un présent de la scène ouvre le combat d'office ; la CA vient alors de sa fiche.
  const ouverture =
    basis.kind === "weapon_attack" && target?.source === "scene" && target.id.startsWith("entity:")
      ? await ouvrirCombatSolo(supabase, {
          campaignId: params.campaignId,
          worldId: params.world.id,
          actorEntityId: params.entityId,
          targetEntityId: target.id.slice("entity:".length),
          callerId: params.callerId,
          locale: params.locale,
          initiativeDuPj: "pastille",
        })
      : null;

  // V4-70 : en combat, les marques des bottes (Vexé, Sapé, Étudié) changent l'avantage du d20 à lancer ; la phrase choisit la Botte tactique.
  const bottes =
    basis.kind === "weapon_attack" && target && !ouverture
      ? await bottesALaPose(supabase, { ctx, campaignId: params.campaignId, entityId: params.entityId, targetId: target.id, text: params.text })
      : null;
  if (bottes && bottes.notes.length > 0) basis.what = `${basis.what} (${bottes.notes.join(" ")})`;
  // V4-125 : la phrase choisit les Frappes malicieuses, vérifiées dès la pose ; elles suivent jusqu'aux dégâts.
  const frappes = basis.kind === "weapon_attack" && target ? await frappesALaPose(supabase, { ctx, text: params.text, targetId: target.id }) : null;
  if (frappes && frappes.notes.length > 0) basis.what = `${basis.what} (${frappes.notes.join(" ; ")})`;
  // V4-130 : la phrase choisit la Témérité et le Coup brutal, vérifiés dès la pose (le Coup brutal renonce à l'avantage).
  const barbare =
    basis.kind === "weapon_attack" && target && !ouverture
      ? await barbareALaPose(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text, itemId: choice.actionId, avantageActuel: combinerTous(basis.advantage ?? choice.advantage, bottes?.advantage ?? "normal") })
      : null;
  if (barbare && barbare.notes.length > 0) basis.what = `${basis.what} (${barbare.notes.join(" ; ")})`;
  // V4-172 : la phrase choisit la frappe du moine (action Bonus, Déluge de coups) et ses techniques à la touche.
  const moine = basis.kind === "weapon_attack" && !ouverture ? moineALaPose({ ctx, text: params.text, itemId: choice.actionId }) : null;
  if (moine && moine.notes.length > 0) basis.what = `${basis.what} (${moine.notes.join(" ; ")})`;

  // V4-105 (D9, D10) : à la pose aussi, les états du personnage et de la cible du combat changent l'attaque (même lecture que le clic de fiche).
  const etats = basis.kind === "weapon_attack" && target && !ouverture ? await etatsPourLAttaque(supabase, { entityId: params.entityId, target, ctx, itemId: choice.actionId }) : null;
  if (etats?.interdite) return { error: "charmed_by_target" };
  if (etats && etats.avantage !== "normal") basis.what = `${basis.what} (états : ${etats.avantage === "advantage" ? "avantage" : "désavantage"})`;
  const etatsCritique = etats?.critiqueJamais ? "jamais" : etats?.critiqueAuContact ? "contact" : null;

  const attaque: PendingRequest = {
    ...basis,
    ...(bottes ? bottes.pending : {}),
    dc: basis.kind === "weapon_attack" ? avecAbri(ouverture ? ouverture.cibleAc : (target?.ac ?? chose?.profil.ac ?? null), bonusAbri) : (tierDc ?? basis.dc),
    ...(ouverture ? { combat_opened: ouverture.fait, combat_opened_id: ouverture.combatId } : {}),
    target_id: target?.id ?? null,
    target_label: target?.label ?? chose?.chose.libelle ?? null,
    ...(chose ? { object_hit: true } : {}),
    ...(tir && !("refus" in tir) && tir.lancee ? { thrown: true } : {}),
    advantage: barbare?.forcerNormal ? "normal" : combinerTous(basis.advantage ?? choice.advantage, bottes?.advantage ?? "normal", etats?.avantage ?? "normal", barbare?.avantage ?? "normal", tir && !("refus" in tir) ? tir.avantage : "normal"),
    ...(tir && !("refus" in tir) && tir.munition ? { ammunition: tir.munition } : {}),
    ...(tir && !("refus" in tir) && tir.rateDOffice ? { auto_miss: true } : {}),
    ...(assomme ? { knock_out: true } : {}),
    ...(tir && !("refus" in tir) && tir.estUnTir ? { ranged_shot: true } : {}),
    ...(barbare && barbare.coups.length > 0 ? { brutal_strikes: barbare.coups } : {}),
    ...(etatsCritique ? { etats_critique: etatsCritique } : {}),
    ...(frappes && frappes.frappes.length > 0 ? { cunning_strikes: frappes.frappes } : {}),
    ...(moine ? moine.pending : {}),
    ...(influence?.kind === "test" && target ? { influence: { npc_id: target.id.slice("entity:".length), demande: influence.demande, ...(params.sujet ? { sujet: params.sujet, ...(params.hesitation ? { replique: params.hesitation } : {}) } : {}) } } : {}),
    actor_name: data.actor.name,
    player_action_text: params.text,
    critical: false,
  };
  // V3.2-68 (ADR 0121, point 4) : le combat s'ouvre sur le jet d'initiative du personnage, lancé depuis le fil ;
  // l'attaque suit, une fois l'ordre connu et les PNJ plus rapides passés. Le fait d'ouverture part avec l'initiative.
  const request: PendingRequest =
    ouverture?.initiativePj
      ? {
          kind: "initiative",
          action_id: "initiative",
          target_id: null,
          target_label: null,
          advantage: ouverture.initiativePj.advantage,
          dc: null,
          die_max: 20,
          modifier: ouverture.initiativePj.mod,
          chips: [{ label: "Initiative", value: ouverture.initiativePj.mod }],
          what: "Initiative",
          actor_name: data.actor.name,
          player_action_text: params.text,
          critical: false,
          combat_opened: ouverture.fait,
          combat_opened_id: ouverture.combatId,
          then: { ...attaque, combat_opened: undefined, combat_opened_id: undefined, after_initiative: true },
        }
      : attaque;

  // « Une nouvelle intention remplace la precedente plutot que de
  // s'empiler — et l'abandon est journalise, jamais silencieux. » Le
  // remplacement lui-meme est deja garanti par `mergeRuntimeState`
  // (jamais un empilement — voir runtimeState.test.ts) ; ce qui manquait
  // ici est la TRACE : sans elle, une demande qui disparait sans reponse
  // ne laisse rien dans le journal pour expliquer pourquoi.
  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
  const note = previous.pending_request
    ? `Demande abandonnée : « ${previous.pending_request.what} » — remplacée par : ${request.what}${combatRetire ? " (le combat qu'elle ouvrait n'a pas eu lieu)" : ""}`
    : `Jet demandé : ${request.what}`;

  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: { pending_request: request },
    note,
    sessionId,
    actor: "system",
  });

  return { kind: "pending", request };
}

export type ResolveIntentErrorReason = "no_pending_request" | "out_of_range" | Exclude<IntentErrorReason, SpellRefusal>;
/** V3.1-216 : `window` — une réaction peut intervenir, rien n'est joué encore ; la demande reste posée et l'écran attend la réponse. */
/**
 * `ctx` (V3.2-274) : la fiche lue par la résolution, que `turnLoop.ts` repasse à l'application du tour
 * (rien ne l'a changée entre-temps) ; jamais envoyée au client.
 */
export type ResolveIntentOutcome =
  | {
      record: ResolvedTurnRecord;
      chained: PendingRequest | null;
      ctx?: CharacterActionContext;
      /** V4-125 : les Frappes malicieuses à jouer une fois les dégâts écrits (l'Attaque sournoise a été jouée). */
      frappes?: PendingRequest;
      /** V4-172 : les techniques du moine à jouer une fois les dégâts écrits (le coup a porté). */
      moine?: PendingRequest;
    }
  | { window: string }
  | { error: ResolveIntentErrorReason };

/** V4-119 (esquisse B) : le d20 est tombé, l'Inspiration héroïque peut le relancer ; rien n'est joué, la demande reste posée. */
export type InspirationOffer = { inspiration: { natural: number; total: number } };

async function clearPendingRequest(supabase: TypedClient, entityId: string, campaignId: string, sessionId: string): Promise<void> {
  await applyRuntimeStateChange(supabase, { entityId, campaignId, patch: { pending_request: null }, note: "Demande honorée", sessionId, actor: "system" });
}

export type RollOrigin = "volet" | "a_la_main" | "fiche";

/**
 * Encaisse un résultat NU (1 à 20, jamais écrêté — un résultat hors bornes
 * est REFUSÉ, avec un message, plutôt que silencieusement ramené à la
 * borne). `origin` distingue « volet de dés » de « annoncé à la main » :
 * les deux arrivent nus ici, la différence ne compte que pour le journal
 * (V3-D6). La borne haute elle-même n'est PAS 20 dans tous les cas — un
 * dégât d'épée courte plafonne à 6 (12 en critique), jamais 20 : elle vient
 * de `pending.die_max`, fixé à la pose (`buildPendingBasis`/
 * `buildDamageBasis`), d'où le controle en deux temps ci-dessous.
 */
export async function resolveIntentRequest(
  supabase: TypedClient,
  params: {
    entityId: string;
    campaignId: string;
    callerId: string;
    locale: Locale;
    natural: number;
    origin: "volet" | "a_la_main";
  }
): Promise<ResolveIntentOutcome> {
  if (!Number.isInteger(params.natural) || params.natural < 1) {
    return { error: "out_of_range" };
  }

  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const pending = state.pending_request;
  if (!pending) return { error: "no_pending_request" };
  if (params.natural > pending.die_max) return { error: "out_of_range" };

  return finishResolution(supabase, params, pending, params.natural, params.origin);
}

/**
 * V3-B5 Phase 2 — le troisième chemin de réponse : « un bouton de sa fiche,
 * le modificateur est connu, il s'ajoute au clic ». Le naturel n'arrive pas
 * du client ici — un clic de fiche ne demande RIEN au joueur — il est tiré
 * par le SERVEUR, à l'instant, avec les mêmes fonctions que les anciens
 * boutons d'action (`resolveCheckRoll`/`resolveDamageRoll`, `action.ts`) :
 * un modificateur nul isole exactement le jet nu, sans dupliquer la
 * mécanique d'avantage ou de doublement des dés au critique.
 */
export async function resolveIntentRequestFromRoll(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; callerId: string; locale: Locale }
): Promise<ResolveIntentOutcome> {
  return fromRoll(supabase, params, false) as Promise<ResolveIntentOutcome>;
}

/** V4-119 (esquisse B) : le même jet, depuis la pastille, qui sait proposer la relance par l'Inspiration héroïque. */
export async function resolveIntentRequestFromRollOrOffer(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; callerId: string; locale: Locale }
): Promise<ResolveIntentOutcome | InspirationOffer> {
  return fromRoll(supabase, params, true);
}

async function fromRoll(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; callerId: string; locale: Locale },
  offrirInspiration: boolean
): Promise<ResolveIntentOutcome | InspirationOffer> {
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const pending = state.pending_request;
  if (!pending) return { error: "no_pending_request" };
  // V4-119 : un dé déjà tombé attend sa décision (page rechargée, autre bouton) : il ne se relance pas gratuitement.
  if (pending.inspiration_offer) {
    if (offrirInspiration) return { inspiration: pending.inspiration_offer };
    const { natural: n, total: t } = pending.inspiration_offer;
    const sansOffre: PendingRequest = { ...pending };
    delete sansOffre.inspiration_offer;
    return finishResolution(supabase, params, sansOffre, n, "fiche", undefined, undefined, { natural: n, total: t });
  }

  let natural: number;
  // V3.2-274 : la fiche lue pour le dé de dégâts sert aussi à la résolution.
  let ctxLu: CharacterActionContext | undefined;
  if (pending.kind === "weapon_damage") {
    const ctx = await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale);
    if (!ctx) return { error: "not_found" };
    ctxLu = ctx;
    const tenue = armeDuPersonnage(ctx, pending.action_id);
    if ("error" in tenue) return tenue;
    const weapon = tenue.weapon;
    natural = resolveDamageRoll({ formula: weapon.damageDice, critical: pending.critical, dieMin: pending.die_min ?? null }, serverRng).total;
  } else {
    natural = resolveCheckRoll({ modifier: 0, advantage: pending.advantage }, serverRng).total;
  }

  // V4-119 (esquisse B) : un d20 de test, d'attaque ou de sauvegarde, et l'Inspiration à dépenser : le tour s'arrête sur le dé.
  if (offrirInspiration && offrirRelance({ kind: pending.kind, naturel: natural, inspiration: state.inspiration })) {
    const bonus = (pending.bonus_dice ?? []).reduce((s, d) => s + lancerUnDeDeBonus(d, flooredRng(serverRng, pending.die_min)).total, 0);
    const offre = { natural, total: natural + pending.modifier + bonus };
    const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
    await applyRuntimeStateChange(supabase, {
      entityId: params.entityId,
      campaignId: params.campaignId,
      patch: { pending_request: { ...pending, inspiration_offer: offre } },
      note: "Inspiration héroïque : relancer ou garder",
      sessionId,
      actor: "system",
    });
    return { inspiration: offre };
  }

  return finishResolution(supabase, params, pending, natural, "fiche", undefined, ctxLu);
}

/**
 * V4-119 (esquisse B) — la réponse à l'offre d'Inspiration héroïque : « Garder »
 * joue le jet tel qu'il est tombé ; « Relancer » dépense l'inspiration (le
 * serveur la retire, refuse s'il n'y en a plus), relance le d20 et garde le
 * nouveau (règle 2024, « vous devez utiliser le nouveau résultat »). Les dés de
 * bonus, déjà lancés, restent. Les réactions peuvent encore intervenir ensuite.
 */
export async function decideHeroicInspiration(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; callerId: string; locale: Locale; relancer: boolean }
): Promise<ResolveIntentOutcome | { error: "no_inspiration" }> {
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const pending = state.pending_request;
  const offre = pending?.inspiration_offer;
  if (!pending || !offre) return { error: "no_pending_request" };
  // L'état d'avant la dépense, offre comprise : « Annuler ce tour » rend l'Inspiration et remontre le même dé.
  const runtimeAvant = (await getRuntimeState(supabase, params.entityId, params.campaignId))?.state ?? null;
  const tranche = trancherRelance({ offre, inspiration: state.inspiration, relancer: params.relancer, nouveauD20: serverRng.nextInt(20) + 1 });
  if ("refus" in tranche) return { error: tranche.refus };
  const sansOffre: PendingRequest = { ...pending };
  delete sansOffre.inspiration_offer;
  // L'offre tombe AVANT de jouer : une seconde réponse ne trouve plus rien à relancer.
  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
  await applyRuntimeStateChange(supabase, { entityId: params.entityId, campaignId: params.campaignId, patch: { pending_request: sansOffre }, note: params.relancer ? "Inspiration héroïque : relance" : "Inspiration héroïque gardée", sessionId, actor: "system" });
  if (tranche.depense) await changeInspiration(supabase, { entityId: params.entityId, campaignId: params.campaignId, delta: -1, actorUserId: params.callerId });
  return finishResolution(supabase, params, sansOffre, tranche.natural, "fiche", undefined, undefined, { ...tranche, runtimeAvant });
}

/**
 * V3.1-216 — la reprise d'une fenêtre de réaction ouverte dans le tour solo :
 * la demande est toujours posée (rien n'avait été écrit), et le jet arrive
 * déjà arrêté et modifié par les réactions jouées. Aucun dé n'est relancé.
 */
export async function resumeIntentRequest(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; callerId: string; locale: Locale; origin: RollOrigin; preset: { natural: number | null; total: number; rules?: readonly string[]; extras?: { damageType: string; total: number }[] } }
): Promise<ResolveIntentOutcome> {
  const state = await getEntityRuntimeState(supabase, params.entityId, params.campaignId);
  const pending = state.pending_request;
  if (!pending) return { error: "no_pending_request" };
  return finishResolution(supabase, params, pending, params.preset.natural ?? 0, params.origin, params.preset);
}

/** Le naturel une fois connu — annoncé, lu sur le volet, ou tiré au clic d'un bouton de fiche — le reste du chemin ne varie plus par origine, seulement dans ce que le journal en dit. */
async function finishResolution(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; callerId: string; locale: Locale },
  pending: PendingRequest,
  naturalLance: number,
  origin: RollOrigin,
  /** V3.1-216 : le jet DÉJÀ arrêté et modifié par les réactions, à la reprise d'une fenêtre — aucun dé n'est relancé ici. */
  preset?: {
    natural: number | null;
    total: number;
    /** V4-125 : les règles jouées par la fenêtre (Attaque sournoise). */
    rules?: readonly string[];
    /** V4-146 : les dégâts ajoutés dans leur type par une réaction (Châtiment divin), appliqués à part. */
    extras?: { damageType: string; total: number }[];
  },
  /** V3.2-274 : la fiche déjà lue par l'appelant (dé de dégâts tiré au clic). */
  ctxLu?: CharacterActionContext,
  /**
   * V4-119 : le jet déjà tranché par l'offre d'Inspiration (dés de bonus déjà
   * lancés dans `total`) ; au contraire de `preset`, les réactions peuvent
   * encore intervenir. `avant` : le d20 relancé.
   */
  tranche?: { natural: number; total: number; avant?: number; /** L'état de jeu d'avant la dépense de l'Inspiration, pour « Annuler ce tour ». */ runtimeAvant?: Json | null }
): Promise<ResolveIntentOutcome> {
  const originLabel = origin === "a_la_main" ? "annoncé" : origin === "volet" ? "volet de dés" : "depuis la fiche";
  let natural = preset?.natural ?? naturalLance;
  const trace: TraceStep[] = tranche?.avant !== undefined ? [{ text: originLabel, value: tranche.avant }, { text: "relance (Inspiration héroïque)", value: natural }] : [{ text: originLabel, value: natural }];
  // V3.1-156 (ADR 0074) : les dés de bonus sont lancés ICI par le serveur, quelle que soit l'origine du naturel (règle 8).
  // À la reprise, ils l'ont déjà été avant la fenêtre : leur somme est dans `preset.total`.
  let bonusDice = 0;
  const desAPart: { damageType: string; total: number }[] = [];
  if (!preset && !tranche) {
    for (const d of pending.bonus_dice ?? []) {
      // ADR 0119 : le plancher des dés de dégâts vaut aussi pour les dés de bonus de l'attaque.
      const r = lancerUnDeDeBonus(d, flooredRng(serverRng, pending.die_min));
      // V4-173 : un dé d'un autre type (la force de la Marque) s'applique à part, selon son type.
      if (d.damage_type) {
        const deja = desAPart.find((x) => x.damageType === d.damage_type);
        if (deja) deja.total += r.total;
        else desAPart.push({ damageType: d.damage_type, total: r.total });
        trace.push({ text: `${deDeBonusSigne(d)} ${d.label} (${r.rolls.join(", ")}), à part`, value: r.total });
        continue;
      }
      bonusDice += r.total;
      trace.push({ text: `${deDeBonusSigne(d)} ${d.label} (${r.rolls.join(", ")})`, value: r.total });
    }
  }
  // V4-197 : le plancher du d20 d'un test (une forme qui assure l'Intelligence et la Sagesse), appliqué au naturel tel qu'il est tombé.
  let relevement = 0;
  if (!preset && pending.d20_floor && natural > 0 && natural < pending.d20_floor.value) {
    relevement = pending.d20_floor.value - natural;
    trace.push({ text: `${pending.d20_floor.label} : le d20 compte ${pending.d20_floor.value}`, value: pending.d20_floor.value });
    natural = pending.d20_floor.value;
  }
  let total = preset ? preset.total : tranche ? tranche.total + relevement : natural + pending.modifier + bonusDice;
  // V4-119 : la relance se dit dans le fait du jet, pour le fil et le récit.
  let relance: string | null = tranche?.avant !== undefined ? `${pending.actor_name} dépense son Inspiration héroïque : le ${tranche.avant} est relancé.` : null;

  // La fiche : lue une seule fois pour tout le reste de la résolution (le
  // point de décision, les dégâts chaînés, les déclencheurs du test).
  const ctx = ctxLu ?? (await resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale));

  // V3.1-216 — le point de décision du tour solo : tant qu'une réaction peut
  // intervenir, RIEN n'est écrit (la demande reste posée, le dé n'est pas
  // relancé) ; la reprise repassera ici avec `preset`.
  let reglesJouees: readonly string[] = preset?.rules ?? [];
  let degatsTypes: { damageType: string; total: number }[] = [...(preset?.extras ?? [])];
  if (!preset && ctx) {
    const fenetre = await soloRollWindow(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, pending, natural, total, origin, ajouts: desAPart });
    if (fenetre.kind === "window") return { window: fenetre.windowId };
    reglesJouees = fenetre.rules ?? [];
    // La fenêtre rend les dégâts à part qu'on lui a confiés (multipliés avec le reste) ; sans réaction, ils restent tels quels.
    degatsTypes = fenetre.names !== null ? [...(fenetre.extras ?? [])] : [...desAPart];
    if (fenetre.names !== null) {
      natural = fenetre.natural ?? natural;
      total = fenetre.total;
      trace.push({ text: `réaction — ${fenetre.names}`, value: total });
    }
  } else if (preset) {
    trace.push({ text: "après réaction", value: total });
  }

  const ast = parseFormula(String(Math.max(0, total)));
  const expression = `${natural} (${originLabel}) + ${pending.modifier}${(pending.bonus_dice ?? []).map((d) => ` ${d.soustrait ? "-" : "+"} ${d.count}d${d.faces}`).join("")}`;
  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);

  // V3.1-89 : nature du jet et d20 gardé. Un naturel annoncé à la main (vrai dé
  // à table) compte, mais seulement s'il est un d20 plausible (1 à 20).
  const attributionKind: DiceRollKind =
    pending.kind === "weapon_attack" ? "attack" : pending.kind === "weapon_damage" ? "damage" : pending.kind === "saving_throw" ? "save" : "check";
  const naturalD20 = attributionKind !== "damage" && Number.isInteger(natural) && natural >= 1 && natural <= 20 ? natural : undefined;

  async function recordDiceRoll(what: string, dc: number | null, verdict: "success" | "fail" | null, extra: Json) {
    await insertDiceRoll(supabase, {
      sessionId,
      campaignId: params.campaignId,
      expression,
      ast: ast as unknown as Json,
      context: { modifier: pending.modifier, origin } as unknown as Json,
      result: total,
      detail: { who: pending.actor_name, what, chips: pending.chips, dc, verdict, trace, origin, ...(typeof extra === "object" && extra ? extra : {}) } as unknown as Json,
      rolledBy: "player",
      visibilityLevel: "public",
      attribution: { entityId: params.entityId, kind: attributionKind, ...(naturalD20 !== undefined ? { naturalD20 } : {}) },
    });
  }

  if (pending.kind === "initiative") return resoudreInitiative(supabase, params, { pending, natural, total, expression, trace, origin, sessionId, recordDiceRoll, ctx });

  if (pending.kind === "weapon_attack") {
    // Critique amélioré (Champion) : le critique suit la plage des règles du personnage, plus seulement le 20.
    const critiqueDuDe = natural >= (ctx ? soloCritRange(ctx, pending) : 20);
    const isCriticalFail = natural === 1;
    // Regles 2024 (`attackVerdict`) : le naturel decide avant le total.
    const verdictAttack = attackVerdict({ total, isCritical: critiqueDuDe, isCriticalFail }, pending.dc);
    let hit = verdictAttack === null ? null : verdictAttack === "hit";
    // V4-176 : la cible sous Sanctuaire (posé par un PNJ) : une sauvegarde de Sagesse d'abord ; ratée, l'attaque est perdue.
    const sanctuaire = hit !== null && pending.target_id && ctx ? await sanctuaireContreLePj(supabase, { campaignId: params.campaignId, targetId: pending.target_id, actorName: pending.actor_name, saveBonus: ctx.sheet.savingThrows.wis.mod }) : null;
    if (sanctuaire?.perdue) hit = false;
    // V4-176 : la cible détourne l'attaque sur un allié (chef gobelin) ; le jet est relu contre la CA de l'allié.
    const detour =
      hit === true && pending.dc !== null && pending.target_id ? await detournerLAttaque(supabase, { campaignId: params.campaignId, callerId: params.callerId, targetId: pending.target_id }) : null;
    if (detour) {
      const { etats_critique: _etatsDeLAncienneCible, ...sansEtats } = pending;
      void _etatsDeLAncienneCible;
      pending = { ...sansEtats, target_id: `participant:${detour.cible.id}`, target_label: detour.cible.label, dc: detour.cible.ac };
      const relu = attackVerdict({ total, isCritical: critiqueDuDe, isCriticalFail }, pending.dc);
      hit = relu === null ? null : relu === "hit";
    }
    // V4-65 : la cible peut parer (réaction de son bloc de stats, Parade) ; le serveur la joue si elle fait rater le coup.
    const parade =
      hit === true && pending.dc !== null && pending.target_id
        ? await paradeDuPnj(supabase, {
            campaignId: params.campaignId,
            callerId: params.callerId,
            targetId: pending.target_id,
            total,
            naturel: natural,
            critRange: ctx ? soloCritRange(ctx, pending) : 20,
            ca: pending.dc,
            corpsACorps: attaqueAuCorpsACorps(ctx, pending),
          })
        : null;
    if (parade) hit = false;
    // V4-184 : le porteur de l'amulette d'un gardien protecteur (Protection : +5 à la CA, si elle fait rater le coup).
    const protection =
      hit === true && pending.dc !== null && pending.target_id
        ? await protectionDuGardien(supabase, { campaignId: params.campaignId, callerId: params.callerId, targetId: pending.target_id, total, naturel: natural, critRange: ctx ? soloCritRange(ctx, pending) : 20, ca: pending.dc })
        : null;
    if (protection) hit = false;
    // V4-93 : sous l'eau, au-delà de la portée normale, le tir rate d'office.
    if (pending.auto_miss) hit = false;
    // V4-184 : l'oxydeur touché ronge l'arme qui l'a frappé (Antennes réflexes) ; le coup porte quand même.
    const reflexe =
      hit === true && pending.target_id && ctx
        ? await antennesReflexes(supabase, {
            campaignId: params.campaignId,
            callerId: params.callerId,
            locale: params.locale,
            targetId: pending.target_id,
            pcEntityId: params.entityId,
            rulesetId: ctx.rulesetId,
            itemId: pending.action_id ?? null,
            saveMod: ctx.sheet.savingThrows.dex.mod,
            corpsACorps: attaqueAuCorpsACorps(ctx, pending),
          })
        : null;
    // V4-105 (D9) : le critique selon les états de la cible, lus à la pose ; le verdict reste celui du dé.
    const isCritical = critiqueSelonEtats(hit === true, critiqueDuDe, { critiqueAuContact: pending.etats_critique === "contact", critiqueJamais: pending.etats_critique === "jamais" });
    await recordDiceRoll(pending.what, pending.dc, hit === null ? null : hit ? "success" : "fail", { isCritical, isCriticalFail });

    const crit = isCritical ? " — critique" : isCriticalFail ? " — échec critique" : "";
    const types: FaitNarrable[] = [];
    const facts = [
      ...(pending.combat_opened ? [pending.combat_opened] : []),
      ...(relance ? [relance] : []),
      ...(sanctuaire ? [sanctuaire.fait] : []),
      ...(detour ? [detour.fait] : []),
      direLeCoupDuPj(types, `${pending.actor_name} attaque ${pending.target_label ?? "sans cible désignée"} avec ${pending.what.replace("Attaque — ", "")}` +
        ` : ${total} (dé : ${natural})` +
        (pending.dc === null ? "" : ` contre CA ${pending.dc} — ${parade || protection ? "touché" : hit ? "touché" : "raté"}`) +
        `${crit}.`, {
        acteur: lePersonnage(params.entityId, pending.actor_name, ctx), cible: pending.target_id ? { id: pending.target_id, label: pending.target_label ?? "" } : null, ctx, itemId: pending.action_id, arme: pending.what.replace("Attaque — ", ""), total, ca: pending.dc, touche: hit,
        critique: isCritical, echecCritique: isCriticalFail, tir: pending.ranged_shot === true, pare: Boolean(parade || protection),
      }),
      ...(parade ? [parade.fait] : []),
      ...(protection ? [protection.fait] : []),
      ...(reflexe ? [reflexe] : []),
    ];
    // V3.2-70 : la frappe à mains nues a des dégâts fixes (1 + Force) : aucun dé à demander, ils s'écrivent avec l'attaque.
    let damage: { expression: string; total: number; trace: TraceStep[] } | null = null;
    const mainsNuesSansDe = pending.action_id === UNARMED_ACTION_ID && (!ctx || !mainsNuesEnArme(ctx));
    if (hit === true && mainsNuesSansDe && ctx) {
      const degats = mainsNuesDe(ctx).damage;
      facts.push(`Dégâts sur ${pending.target_label ?? "la cible"} : ${degats} (contondants).`);
      damage = { expression: "1 + Force", total: degats, trace: [{ text: "1 + modificateur de Force", value: degats }] };
    }
    const intent = {
      text: pending.player_action_text,
      kind: pending.kind,
      action_id: pending.action_id,
      target_id: pending.target_id,
      target_label: pending.target_label,
      corrected: false,
      // V3.2-68 : la phrase est déjà au-dessus du jet d'initiative ; le fil ne la répète pas.
      ...(pending.after_initiative ? { after_initiative: true } : {}),
      // V4-64 : l'attaque en plus d'une arme Légère se paie en action bonus (`turnLoop.ts`).
      ...(pending.light_extra ? { light_extra: true } : {}),
      // V4-172 : la frappe du moine se paie à la résolution (`turnLoop.ts`, `payerLaFrappeDuMoine`).
      ...(pending.monk_strike ? { monk_strike: pending.monk_strike } : {}),
    };
    const payload = {
      intent,
      facts,
      types: rangerLesFaits(types, facts),
      attack: { expression, total, critical: isCritical, critical_fail: isCriticalFail, trace },
      ac: pending.dc,
      verdict: hit === null ? null : hit ? "hit" : "miss",
      damage,
      weapon: pending.what,
      origin,
      // ADR 0121 : « Annuler ce tour » retire le combat que l'attaque a ouvert (`turnUndo.ts`).
      ...(pending.combat_opened_id ? { combat_opened_id: pending.combat_opened_id } : {}),
    };
    // V4-70 : les bottes de l'arme et Attaques avisées, joués par le moteur ; leurs effets partent avec le tour.
    const bottes = ctx ? await bottesALaResolution(supabase, { ctx, campaignId: params.campaignId, pending, verdict: hit === null ? null : hit ? "hit" : "miss" }) : { effects: [], facts: [] };
    facts.push(...bottes.facts);
    // V4-130 : le Coup brutal et la Frénésie à la touche ; leurs dés partent avec les dégâts chaînés.
    const barbare = ctx && hit === true ? await barbareALaTouche(supabase, { ctx, campaignId: params.campaignId, pending }) : null;
    if (barbare) {
      facts.push(...barbare.facts);
      bottes.effects.push(...barbare.effects);
      if (barbare.zone && !bottes.zone) bottes.zone = barbare.zone;
    }
    // V4-94 : une arme enduite empoisonne à la touche ; la dose tombe, touche ou non, selon la règle.
    if (ctx && hit === true) facts.push(...(await poisonALaTouche(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, pending })));
    // V4-125 : attaquer révèle un Caché ; l'Attaque furtive (Voleur 9) le garde caché si le coup porte (et l'Attaque sournoise avec).
    const furtive = hit === true && (pending.cunning_strikes ?? []).includes("stealth-attack");
    if (pending.combat_ref && !furtive) {
      const ligne = await getCombatParticipantById(supabase, pending.combat_ref.attacker);
      const caches = (Array.isArray(ligne?.conditions) ? ligne.conditions : []).filter((c): c is string => typeof c === "string" && perceptionConditions([c])[0] === "hidden");
      for (const key of caches) bottes.effects.push({ action: "remove_condition", who: `participant:${pending.combat_ref.attacker}`, key });
      if (caches.length > 0) facts.push(`${pending.actor_name} attaque et se révèle.`);
    }
    // V4-133 (Fusion avec l'ombre) : attaquer fait tomber les effets du personnage qui finissent ainsi (son Invisible).
    if (ctx && hit !== null) {
      // V4-197 (Foulée d'ombre) : une fin réservée au corps à corps tombe seulement si ce n'était pas un tir.
      const tenue = pending.action_id ? armeDuPersonnage(ctx, pending.action_id) : null;
      const auContact = !pending.ranged_shot && !pending.ammunition && tenue !== null && !("error" in tenue) && !tenue.weapon.isRanged;
      const tombes = await expirerApresGeste(supabase, { campaignId: params.campaignId, callerId: params.callerId, callerIsGm: true, entityId: ctx.entityId, effetsActifs: ctx.activeEffects ?? [], gestes: [hit ? "attack_hit" : "attack_miss"], melee: auContact });
      for (const t of tombes) facts.push(`${t.label} : l'effet prend fin.`);
      // V4-247 (Duel forcé) : attaquer un autre ennemi fait tomber ce que le personnage a posé sur un autre.
      const liens = pending.target_id ? await expirerLesEffetsDeLaSource(supabase, { campaignId: params.campaignId, callerId: params.callerId, callerIsGm: true, entityId: ctx.entityId, gestes: [hit ? "attack_hit" : "attack_miss"], cibles: [pending.target_id] }) : [];
      for (const t of liens) facts.push(`${t.label} : l'effet prend fin.`);
    }
    // V4-93 : le tir est parti, une munition quitte le sac ; le sac et la scène d'avant vont au journal (« Annuler ce tour »).
    const tire = pending.ammunition && ctx ? await tirerUneMunition(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, munition: pending.ammunition }) : null;
    if (tire?.fait) facts.push(tire.fait);
    // V4-189 : l'arme lancée reste au sol, près de sa cible ; elle n'est plus en main.
    // V4-401 : une arme fragile ou grossière cède sur un 1 naturel ; brisée, elle ne reste pas au sol.
    const casse = ctx ? await casserLArme(supabase, { ctx, callerId: params.callerId, itemId: pending.action_id, naturel: natural }) : null;
    if (casse) facts.push(casse.fait);
    const montre = ctx && hit === true ? await noterLesManifestations(supabase, { ctx, campaignId: params.campaignId, userId: params.callerId, occasion: "touche", itemId: pending.action_id }) : null;
    if (montre) facts.push(...montre.faits);
    const lancer = !casse && pending.thrown && ctx ? await lancerLArmeAuSol(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, itemId: pending.action_id, targetId: pending.target_id ?? null }) : null;
    if (lancer?.fait) facts.push(lancer.fait);
    const avantLeTir = tire ?? lancer;
    const eventId = await journalTurn(supabase, {
      campaignId: params.campaignId,
      callerId: params.callerId,
      entityId: params.entityId,
      kind: "roll",
      payload,
      ...(tranche?.runtimeAvant !== undefined ? { runtimeBefore: tranche.runtimeAvant } : {}),
      ...(avantLeTir ? { inventoryBefore: avantLeTir.inventaireAvant ?? null, sceneBefore: avantLeTir.sceneAvant } : casse || montre?.inventaireAvant ? { inventoryBefore: (casse ?? montre)!.inventaireAvant ?? null } : {}),
    });

    let chained: PendingRequest | null = null;
    if (hit === true && !mainsNuesSansDe) {
      const faitsDesDegats = ctx ? await marquesDeLaCibleSolo(supabase, { ctx, targetId: pending.target_id ?? null }) : undefined;
      const basis = ctx ? buildDamageBasis(ctx, pending.action_id, isCritical, pending.light_extra === true, faitsDesDegats) : { error: "not_found" as const };
      if (!("error" in basis)) {
        const edge = ctx ? await sournoiseEnSolo(supabase, { ctx, pending, campaignId: params.campaignId }) : undefined;
        // V4-130 : les d10 du Coup brutal et les d6 de la Frénésie (doublés au critique, comme les dés de l'arme).
        const desDuBarbare = (barbare?.des ?? []).map((d) => ({ ...d, count: d.count * (isCritical ? 2 : 1) }));
        // V4-133 : la Frappe écrasante de la Faveur d'attaque irrésistible, sur un 20 au dé (valeur de la caractéristique augmentée).
        const ecrasante = ctx ? attaqueIrresistible({ choix: ctx.characterData.choices, valeurs: { str: ctx.sheet.abilities.str.score, dex: ctx.sheet.abilities.dex.score }, vingt: natural === 20 })?.bonus ?? 0 : 0;
        chained = {
          ...basis,
          ...(ecrasante > 0 ? { modifier: basis.modifier + ecrasante, chips: [...basis.chips, { label: "Frappe écrasante", value: ecrasante }] } : {}),
          ...(desDuBarbare.length > 0 ? { bonus_dice: [...(basis.bonus_dice ?? []), ...desDuBarbare] } : {}),
          target_id: pending.target_id,
          target_label: pending.target_label,
          advantage: "normal",
          actor_name: pending.actor_name,
          player_action_text: pending.player_action_text,
          critical: isCritical,
          ...(edge !== undefined ? { sneak_edge: edge } : {}),
          ...(pending.cunning_strikes ? { cunning_strikes: pending.cunning_strikes } : {}),
          ...(pending.monk_techniques ? { monk_techniques: pending.monk_techniques } : {}),
          ...(pending.combat_ref ? { combat_ref: pending.combat_ref } : {}),
          ...(pending.knock_out ? { knock_out: true } : {}),
          ...(pending.ranged_shot ? { ranged_shot: true } : {}),
          ...(pending.object_hit ? { object_hit: true } : {}),
        };
      }
    }
    if (chained) {
      await applyRuntimeStateChange(supabase, {
        entityId: params.entityId,
        campaignId: params.campaignId,
        patch: { pending_request: chained },
        note: `Jet demandé : ${chained.what}`,
        sessionId,
        actor: "system",
      });
    } else {
      await clearPendingRequest(supabase, params.entityId, params.campaignId, sessionId);
    }

    return { record: { kind: "roll", facts, eventId, detail: payload, effects: bottes.effects, ...(bottes.zone ? { zoneForcee: bottes.zone } : {}) }, chained, ...(ctx ? { ctx } : {}) };
  }

  if (pending.kind === "weapon_damage") {
    await recordDiceRoll(pending.what, null, null, { critical: pending.critical });
    // V4-184 : un géant de pierre touché par un tir dévie le projectile (réaction) : les dégâts baissent avant d'être appliqués.
    const armeTenue = ctx && pending.target_id ? armeDuPersonnage(ctx, pending.action_id) : null;
    const deviation =
      ctx && pending.target_id && armeTenue && !("error" in armeTenue) && (pending.ranged_shot === true || armeTenue.weapon.isRanged)
        ? await devierLeProjectile(supabase, {
            campaignId: params.campaignId,
            callerId: params.callerId,
            targetId: pending.target_id,
            degats: total,
            aDistance: true,
            type: armeTenue.weapon.damageType,
            tireur: { cle: ctx.entityId, nom: pending.actor_name, sauvegardeDex: ctx.sheet.savingThrows.dex.mod },
          })
        : null;
    if (deviation) total = deviation.degats;
    const facts = [...(deviation?.faits ?? []), `Dégâts sur ${pending.target_label ?? "la cible"} : ${total}.`];
    // V4-189 : le coup porté sur la chose visée lui retire ses PV (sous son seuil, rien).
    const choseFrappee = pending.object_hit ? choseABriserNommee(pending.player_action_text) : null;
    const typeDuCoup = choseFrappee && ctx ? attaqueTypee(ctx, pending.action_id) : null;
    const surLaChose = choseFrappee
      ? await frapperLaChoseVisee(supabase, { campaignId: params.campaignId, callerId: params.callerId, chose: choseFrappee, coup: [{ montant: total, ...(typeDuCoup ? { type: typeDuCoup } : {}) }] })
      : null;
    if (surLaChose) facts.push(surLaChose.fait);
    // V4-146 : les dégâts ajoutés dans leur type (le radiant du Châtiment divin), appliqués à part pour que la cible y
    // oppose ses défenses selon ce type.
    const ajoutsTypes: ResolvedEffect[] = [];
    for (const x of degatsTypes) {
      if (x.total <= 0 || !pending.target_id) continue;
      facts.push(`Dégâts en plus sur ${pending.target_label ?? "la cible"} : ${x.total} (${x.damageType}).`);
      ajoutsTypes.push({ action: "deal_damage", who: pending.target_id, amount: x.total, damage_type: x.damageType, ...(pending.critical ? { critical: true } : {}) });
    }
    // V4-173 (Proie supérieure) : la force de la Marque touche aussi une autre créature vue à 9 m de la proie, une fois par tour.
    const forceDeLaMarque = degatsTypes.find((x) => x.damageType === "force")?.total ?? 0;
    if (ctx && forceDeLaMarque > 0 && pending.target_id?.startsWith("participant:") && ctx.sheet.features.some((f) => f.key === PROIE_SUPERIEURE)) {
      const faitsMarque = await marquesDeLaCibleSolo(supabase, { ctx, targetId: pending.target_id });
      const proie = faitsMarque?.marques?.includes(MARQUE_DU_CHASSEUR) ? await getCombatParticipantById(supabase, pending.target_id.slice("participant:".length)) : null;
      if (proie) {
        const ligne = await secondeProie(supabase, {
          campaignId: params.campaignId,
          entityId: ctx.entityId,
          proie,
          lignes: await listCombatParticipants(supabase, proie.combat_id),
          pcEntityIds: new Set([ctx.entityId]),
          callerIsGm: true,
          nommee: null,
        });
        if (ligne) {
          facts.push(`Proie supérieure : ${ligne.label} subit aussi ${forceDeLaMarque} dégâts de force.`);
          ajoutsTypes.push({ action: "deal_damage", who: `participant:${ligne.id}`, amount: forceDeLaMarque, damage_type: "force" });
        }
      }
    }
    const intent = {
      text: pending.player_action_text,
      kind: pending.kind,
      action_id: pending.action_id,
      target_id: pending.target_id,
      target_label: pending.target_label,
      corrected: false,
    };
    const payload = {
      intent,
      facts,
      attack: null,
      ac: null,
      verdict: null,
      // V4-93 : le coup voulait assommer ; l'application du tour le lit (`knock_out`).
      damage: { expression, total, trace, ...(pending.knock_out ? { knock_out: true } : {}) },
      weapon: pending.what,
      origin,
    };
    const eventId = await journalTurn(supabase, {
      campaignId: params.campaignId,
      callerId: params.callerId,
      entityId: params.entityId,
      kind: "roll",
      payload,
      ...(tranche?.runtimeAvant !== undefined ? { runtimeBefore: tranche.runtimeAvant } : {}),
      ...(surLaChose ? { sceneBefore: surLaChose.sceneAvant } : {}),
    });
    await clearPendingRequest(supabase, params.entityId, params.campaignId, sessionId);
    // V4-125 : les Frappes malicieuses ne se jouent qu'avec l'Attaque sournoise (leurs dés en sont sortis).
    const sournoise = reglesJouees.includes(SNEAK_ATTACK);
    const frappes = (pending.cunning_strikes ?? []).length > 0 && sournoise ? { frappes: pending } : {};
    // Sans Attaque sournoise, pas d'Attaque furtive : l'attaque a révélé le Caché.
    const effets: ResolvedEffect[] = [...ajoutsTypes, ...(deviation?.effets ?? [])];
    if (!sournoise && (pending.cunning_strikes ?? []).includes("stealth-attack") && pending.combat_ref) {
      const ligne = await getCombatParticipantById(supabase, pending.combat_ref.attacker);
      for (const key of (Array.isArray(ligne?.conditions) ? ligne.conditions : []).filter((c): c is string => typeof c === "string" && perceptionConditions([c])[0] === "hidden")) {
        effets.push({ action: "remove_condition", who: `participant:${pending.combat_ref.attacker}`, key });
      }
      if (effets.length > 0) facts.push(`${pending.actor_name} se révèle : sans Attaque sournoise, pas d'Attaque furtive.`);
    }
    const moine = (pending.monk_techniques ?? []).length > 0 ? { moine: pending } : {};
    return { record: { kind: "roll", facts, eventId, detail: payload, effects: effets }, chained: null, ...(ctx ? { ctx } : {}), ...frappes, ...moine };
  }

  // skill_check / ability_check / saving_throw : meme forme de fait et de
  // payload que `executeIntent`, meme declencheurs que le chemin fiche
  // (`fireForRoll`, exportee de checkRolls.ts pour ne pas la reecrire).
  // V4-130 (Puissance indomptable) : un total de Force sous la valeur de Force devient cette valeur.
  if (ctx && (pending.kind === "skill_check" || pending.kind === "ability_check" || pending.kind === "saving_throw")) {
    const test =
      pending.kind === "skill_check"
        ? { kind: "skill" as const, key: pending.action_id as Skill, ability: SKILL_ABILITIES[pending.action_id as Skill] }
        : { kind: pending.kind === "ability_check" ? ("ability" as const) : ("save" as const), key: pending.action_id as Ability };
    const plancher = totalDeLaFiche(ctx.sheet, test, total);
    if (plancher > total) {
      relance = `${relance ? `${relance} ` : ""}Puissance indomptable : ${total} devient ${plancher}, sa valeur de Force.`;
      total = plancher;
    }
  }
  const verdict: "success" | "fail" | null = pending.dc === null ? null : total >= pending.dc ? "success" : "fail";
  await recordDiceRoll(pending.what, pending.dc, verdict, {});

  let firedTriggers: ResolvedEffect[] = [];
  if (ctx) {
    const events: ((passed: boolean, total: number, dc: number) => FiredEvent[]) | null =
      pending.kind === "skill_check"
        ? (passed, t, dc) => eventsForCheck({ who: ctx.entityId, kind: "skill", key: pending.action_id as Skill, ability: SKILL_ABILITIES[pending.action_id as Skill], passed, total: t, dc })
        : pending.kind === "ability_check"
          ? (passed, t, dc) => eventsForCheck({ who: ctx.entityId, kind: "ability", key: pending.action_id as Ability, ability: pending.action_id as Ability, passed, total: t, dc })
          : pending.kind === "saving_throw"
            ? (passed, t, dc) => eventsForSave({ who: ctx.entityId, passed, total: t, dc })
            : null;
    if (events) {
      const fired = await fireForRoll(supabase, { ctx, sheet: ctx.sheet, events }, verdict, total, pending.dc);
      firedTriggers = fired?.effects ?? [];
    }
  }

  // V4-183 : une Influence ratée : la même demande, de la même manière, attendra 24 heures (heure de jeu de la scène).
  if (pending.influence && verdict === "fail" && pending.kind === "skill_check") {
    const scene = await getSceneState(supabase, params.campaignId);
    if (scene) {
      const demande = (DEMANDES as readonly string[]).includes(pending.influence.demande ?? "") ? (pending.influence.demande as Demande) : null;
      const influencesRatees = noterInfluenceRatee(scene.influencesRatees ?? [], { cible: pending.influence.npc_id, demande, skill: pending.action_id as Skill }, scene.time);
      await putSceneState(supabase, { campaignId: params.campaignId, state: { ...scene, influencesRatees }, updatedBy: params.callerId });
    }
  }

  // V4-86 : un marchandage : la marge fixe les prix du jour ici. La scène d'avant part au journal, pour « Annuler ce tour ».
  const sceneAvantMarchandage = pending.marchandage || pending.estimation || pending.marche_noir || pending.milieu || pending.bruit ? await getSceneState(supabase, params.campaignId) : null;
  const marchandage = pending.marchandage && pending.dc !== null ? await marchander(supabase, { campaignId: params.campaignId, callerId: params.callerId, phrase: pending.player_action_text ?? "", marge: total - pending.dc }) : null;

  // V4-102 : ce que vaut un objet : su ou non, une fois pour toutes.
  const estimation = pending.estimation && verdict !== null ? await retenirLEstimation(supabase, { campaignId: params.campaignId, callerId: params.callerId, entityId: params.entityId, objet: pending.estimation.objet, sait: verdict === "success", ctx, locale: params.locale }) : null;

  // V4-88 : la recherche du marché noir : la personne qui le tient entre dans la scène, ou l'essai du jour est passé.
  // Best-effort : le dé est tombé, une page qui ne naît pas ne perd pas le tour.
  let marcheNoir: string[] = [];
  if (pending.marche_noir && verdict !== null && ctx) {
    try {
      marcheNoir = (await marcheNoirApresTour(supabase, { worldId: ctx.worldId, campaignId: params.campaignId, callerId: params.callerId, entityId: params.entityId, locale: params.locale, text: pending.player_action_text ?? "", recherche: verdict === "success" ? "reussie" : "ratee" })).facts;
    } catch (erreur) {
      console.error("Marché noir impossible à chercher", erreur);
    }
  }

  // V4-339 : la recherche d'un milieu de l'ombre. Best-effort, comme le marché noir.
  let milieu: string[] = [];
  if (pending.milieu && verdict !== null && ctx) {
    try {
      milieu = await milieuCherche(supabase, { worldId: ctx.worldId, campaignId: params.campaignId, callerId: params.callerId, entityId: params.entityId, ban: pending.milieu, issue: verdict === "success" ? "reussie" : "ratee" });
    } catch (erreur) {
      console.error("Milieu de l'ombre impossible à chercher", erreur);
    }
  }

  // V4-348 : un bruit lancé, démenti ou étouffé. Best-effort, de même.
  let bruit: string[] = [];
  if (pending.bruit && verdict !== null && ctx) {
    try {
      bruit = await paroleAuDe(supabase, { worldId: ctx.worldId, campaignId: params.campaignId, callerId: params.callerId, pcEntityId: params.entityId, sessionEventId: null, texte: pending.player_action_text ?? "", reussi: verdict === "success" });
    } catch (erreur) {
      console.error("Bruit impossible à jouer", erreur);
    }
  }

  // V4-125 : en combat, la Discrétion est l'action Se cacher (Caché, cherché par les PNJ à leur tour).
  const cache = pending.kind === "skill_check" && pending.action_id === "stealth" ? await seCacherEnCombatSolo(supabase, { campaignId: params.campaignId, entityId: params.entityId, callerId: params.callerId, total, capacites: ctx?.sheet.worldCapabilities, taille: ctx?.sheet.size.value }) : null;
  const types: FaitNarrable[] = [];
  const facts = [
    ...(relance ? [relance] : []),
    fait(types, {
      sorte: "jet",
      acteur: lePersonnage(params.entityId, pending.actor_name, ctx),
      ...(pending.target_label ? { cible: ref(pending.target_id ?? "", pending.target_label) } : {}),
      moyen: { cle: pending.action_id ?? pending.kind, nom: pending.what },
      mesures: { total, de: natural, ...(pending.dc === null ? {} : { dd: pending.dc }) },
      // V3.2-277 : le détail du DD fin, pour le récit ; l'écran le retire avec le DD (`factSansIssue`).
      ...(pending.dc !== null && pending.dc_detail ? { seuil: dcDetailFr(pending.dc_detail) } : {}),
      ...(verdict === null ? {} : { issue: verdict === "success" ? ("reussite" as const) : ("echec" as const) }),
    }),
    ...(cache ? [cache] : []),
    ...(marchandage ? [fait(types, marchandage)] : []),
    ...(estimation ? [estimation] : []),
    ...marcheNoir,
    ...milieu,
    ...bruit,
  ];
  const intent = {
    text: pending.player_action_text,
    kind: pending.kind,
    action_id: pending.action_id,
    target_id: pending.target_id,
    target_label: pending.target_label,
    corrected: false,
    ...(pending.influence?.sujet && verdict ? { echange: { npcId: pending.influence.npc_id, cle: pending.influence.sujet as CleDeSujet, minutes: 1, influence: verdict === "success" ? "reussie" : "ratee" } satisfies EchangeDuTour } : {}),
  };
  const payload = {
    intent,
    facts,
    types: rangerLesFaits(types, facts),
    check: { what: pending.what, expression, total, dc: pending.dc, verdict, trace, ...(pending.dc_detail ? { dc_detail: pending.dc_detail } : {}) },
    // V4-88 : une personne est entrée dans la scène : l'écran la relit (`apresTour.ts`).
    ...(marcheNoir.length > 0 ? { marche_noir: true } : {}),
    ...(milieu.length > 0 ? { milieu: true } : {}),
    ...(bruit.length > 0 ? { bruit: true } : {}),
    origin,
  };
  const eventId = await journalTurn(supabase, { campaignId: params.campaignId, callerId: params.callerId, entityId: params.entityId, kind: "roll", payload, ...(tranche?.runtimeAvant !== undefined ? { runtimeBefore: tranche.runtimeAvant } : {}), ...(sceneAvantMarchandage ? { sceneBefore: sceneAvantMarchandage } : {}) });
  await clearPendingRequest(supabase, params.entityId, params.campaignId, sessionId);
  return { record: { kind: "roll", facts, eventId, detail: payload, effects: firedTriggers }, chained: null, ...(ctx ? { ctx } : {}) };
}

/**
 * V3.2-68 (ADR 0121, point 4) — le jet d'initiative du personnage, lancé
 * depuis la pastille du fil. Le total devient son rang dans le combat que son
 * geste a ouvert ; le fil reçoit la carte « Ordre d'initiative » (les rangs
 * des PNJ, cachés jusque-là, sauf les créatures cachées) ; puis la demande
 * qui suivait (l'attaque) est posée. Les PNJ plus rapides jouent entre les
 * deux (`finishEncashedTurn`, turnLoop.ts).
 *
 * Un combat qui n'existe plus (le tour qui l'a ouvert a été annulé) : la
 * demande tombe, et le fait le dit.
 *
 * Coût : le combat et ses lignes (deux lectures), une écriture de ligne.
 */
async function resoudreInitiative(
  supabase: TypedClient,
  params: { entityId: string; campaignId: string; callerId: string },
  j: {
    pending: PendingRequest;
    natural: number;
    total: number;
    expression: string;
    trace: TraceStep[];
    origin: RollOrigin;
    sessionId: string;
    recordDiceRoll: (what: string, dc: number | null, verdict: "success" | "fail" | null, extra: Json) => Promise<void>;
    ctx: CharacterActionContext | null;
  }
): Promise<ResolveIntentOutcome> {
  const { pending } = j;
  await j.recordDiceRoll(pending.what, null, null, {});
  const combatId = pending.combat_opened_id ?? null;
  const [combat, lignes] = combatId ? await Promise.all([getCombatById(supabase, combatId), listCombatParticipants(supabase, combatId)]) : [null, []];
  const ligne = lignes.find((l) => l.entity_id === params.entityId);
  const enCours = combat !== null && combat.status === "running" && ligne !== undefined;
  if (enCours) await updateCombatParticipant(supabase, ligne.id, { initiative: j.total });
  // V4-109 (A13) : ce qui revient au jet d'Initiative (Rage persistante), d'office. V4-197 : avant l'ordre, qu'un
  // bonus d'Initiative partagé (Pirouettes coordonnées) change ; les lignes sont alors relues.
  // V4-197 (Embuscade) : la phrase qui a ouvert le combat choisit les options d'Initiative par leur nom.
  const auJet = enCours ? await jouerALInitiative(supabase, { entityId: params.entityId, campaignId: params.campaignId, callerId: params.callerId, callerIsGm: true, locale: "fr", ...(pending.player_action_text ? { phrase: pending.player_action_text } : {}) }) : [];
  const lignesDeLOrdre = enCours && auJet.length > 0 && combatId ? await listCombatParticipants(supabase, combatId) : lignes;

  const rangs = enCours
    ? carteDInitiative(
        lignesDeLOrdre.map((l) => ({
          id: l.id,
          label: l.label,
          entityId: l.entity_id,
          initiative: l.id === ligne.id && lignesDeLOrdre === lignes ? j.total : l.initiative,
          displayOrder: l.display_order,
          hpCurrent: l.hp_current,
          hpMax: l.hp_max,
          conditions: [],
          isAlly: l.is_ally,
          hidden: l.hidden_from_players,
          pos: null,
        })),
        params.entityId
      )
    : [];
  const types: FaitNarrable[] = [];
  const facts = [
    ...(enCours && pending.combat_opened ? [pending.combat_opened] : []),
    fait(types, { sorte: "jet", acteur: ref(params.entityId, pending.actor_name, { estLePersonnage: true }), moyen: { cle: "initiative", nom: "Initiative" }, mesures: { total: j.total, de: j.natural } }),
    ...auJet,
    ...(enCours ? [`Ordre d'initiative : ${rangs.map((r) => `${r.label} (${r.initiative ?? "?"})`).join(", ")}.`] : ["Le combat n'a plus lieu."]),
  ];
  const payload = {
    intent: { text: pending.player_action_text, kind: pending.kind, action_id: pending.action_id, target_id: null, target_label: null, corrected: false },
    facts,
    types: rangerLesFaits(types, facts),
    check: { what: pending.what, expression: j.expression, total: j.total, dc: null, verdict: null, trace: j.trace },
    origin: j.origin,
    // ADR 0121 : « Annuler ce tour » retire le combat ouvert avec ce jet, le premier du combat.
    ...(enCours && combatId ? { combat_opened_id: combatId, initiative_order: { round: 1, rangs } } : {}),
  };
  const eventId = await journalTurn(supabase, { campaignId: params.campaignId, callerId: params.callerId, entityId: params.entityId, kind: "roll", payload });

  const chained: PendingRequest | null = enCours && pending.then ? pending.then : null;
  await applyRuntimeStateChange(supabase, {
    entityId: params.entityId,
    campaignId: params.campaignId,
    patch: { pending_request: chained },
    note: chained ? `Jet demandé : ${chained.what}` : "Demande honorée",
    sessionId: j.sessionId,
    actor: "system",
  });
  // V5-20 : l'initiative est un usage de Réflexes ; ici, l'état d'avant est déjà au journal.
  if (j.ctx) await apprendreDuTour(supabase, j.ctx, payload);
  return { record: { kind: "roll", facts, eventId, detail: payload, effects: [] }, chained };
}

/**
 * V4-195 (Charmé) — la cible (présent `entity:` ou ligne `participant:`) porte-t-elle un charme du personnage ?
 * Coût (QUOTAS) : une lecture des effets de la cible, seulement pour un test social qui la vise.
 */
async function charmeeParLePj(supabase: TypedClient, p: { campaignId: string; pjEntityId: string; targetId: string }): Promise<boolean> {
  const entite = p.targetId.startsWith("entity:") ? p.targetId.slice("entity:".length) : null;
  const ligne = p.targetId.startsWith("participant:") ? p.targetId.slice("participant:".length) : null;
  if (!entite && !ligne) return false;
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: entite ? [entite] : [], participantIds: ligne ? [ligne] : [] });
  const effets = rows.flatMap((r) => effectFromRow(r, entite ?? `participant:${ligne}`) ?? []);
  return charmeeParLaSource(effets, p.pjEntityId);
}
