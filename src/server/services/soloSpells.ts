import "server-only";
import { ref } from "@/src/core/plume/fait";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { facteurDeValeur } from "@/src/core/butin/objetAssemble";
import { dire } from "@/src/server/services/recueilDesFaits";
import { emplacementGardePour } from "@/src/core/rules/briseurDeSorts";
import { attitudeDnd, consentAuSort } from "@/src/core/rules/influence";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { ANIMATION_DES_MORTS } from "@/src/server/services/soloMortsAnimes";
import { feuDuPjSurLesToiles } from "@/src/server/services/toileEnFeu";
import { estUnRemede, soignerParLeSort } from "@/src/server/services/remedesDesSorts";
import { repartitionDeLaPhrase } from "@/src/core/rules/repartitionDite";
import { armeALier } from "@/src/core/rules/armeImpregnee";
import { dirigerLeVentEnSolo } from "@/src/server/services/dirigerLeVent";
import { epuisementDesEtats, malusDEpuisement } from "@/src/core/rules/epuisement";
import { marquesDeLaCibleSolo } from "@/src/server/services/rodeurEnCombat";
import { trancherLesRelevers } from "@/src/server/services/releverParReaction";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import { lumiereDuLanceurEnPlace } from "@/src/server/services/combatPerception";
import { estCapaciteDeMonde, PHRASE_DE_CAPACITE } from "@/src/core/rules/capacitesDeMonde";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { ABILITY_LABELS, type Ability } from "@/src/core/rules/abilities";
import { contresortDesPnj } from "@/src/server/services/contresortPnj";
import { detournerLAttaque, sanctuaireContreLePj } from "@/src/server/services/opportunite";
import { canCastSpell, castingMinutes, ritualRequested, slotCastMode, type SlotCastRefusal } from "@/src/core/rules/castableSpells";
import { ciblesQuiSeSouviennent, issueSiCombattue } from "@/src/core/rules/spellCast";
import { conversionDansLaPhrase, sansComposanteVerbale, sansComposantesVS, typesDeConversion } from "@/src/core/rules/sortsPsychiques";
import { DUREE_SANS_CONCENTRATION, METAMAGIC, illusionAuLieuDEmplacement, optionQuiRemplaceLEmplacement, sorcellerieAuLieuDEmplacement, SORTS_JUMELABLES, type MetamagieId, avecDesavantage, sansConcentrationDemandee, sansConcentrationPermise, metamagie, metamagiesConnues, metamagiesDansLaPhrase, protegesPrudent, typeTransmuteDansLaPhrase } from "@/src/core/rules/ensorceleur";
import { proposalsAfterSpell, suiteNommeeDansLaPhrase } from "@/src/core/rules/afterSpell";
import { INTERVENTION_DIVINE, INTERVENTION_DIVINE_SUPREME, RESSOURCE_INTERVENTION, SOUHAIT, interventionDemandee, interventionPermise, nommeDansLaPhrase, IMPACTS_BENIS_AMELIORES, VITALITE_PUISSANTE, type RefusIntervention } from "@/src/core/rules/clerc";
import { sortsDIntervention } from "@/src/server/services/sortsDIntervention";
import { daterSortMineurBlessant } from "@/src/server/services/vitalitePuissante";
import { activateFeature } from "@/src/server/services/featureActivation";
import { degatsSortMineurAppuye, emplacementDemande, epargnesDansLaPhrase, freeCastKey, sortAppuye, protegesFaconneur, SCULPT_SPELLS, surchargeDemandee } from "@/src/core/rules/magicien";
import { castingCost, checkSpellCast, ciblesAuNiveau, slotLevelsAvailable, spellDurationRounds, spellGenre, spellNeedsTarget, spellSummary, type SpellCastRefusal, type SpellSummary } from "@/src/core/rules/spellCast";
import type { SpellMaterial } from "@/src/core/schemas/rule-blocks/spellBlocks";
import { attackVerdict, reglesDOrigine } from "@/src/core/rules/targeting";
import { modificateurJetPnj } from "@/src/core/rules/npcRolls";
import { nomDEtat, profilDEtats, sauvegardeSelonEtats } from "@/src/core/rules/etats";
import { faitsDeSauvegarde, issueAvecSituation, jetEnSituation, modificateursDesTraits, type SourceDeSauvegarde } from "@/src/core/rules/situation";
import type { AdvantageState } from "@/src/core/rules/action";
import type { ResolvedEffect, TriggerActorState } from "@/src/core/rules/triggers";
import type { RuntimeState } from "@/src/core/schemas/runtimeState";
import { eclatsDuSort, sauvegardesALaTouche } from "@/src/core/rules/chargeDuSort";
import { runEffectList } from "@/src/core/rules/effectList";
import { zEffectsBlockData, zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { spellExplicitTermsFr } from "@/src/i18n/fr";
import type { IntentAction } from "@/src/core/rules/intent";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { insertFeatureEffect, listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { conditionsWithSource, etatsDeLaLanceuse, saveRuleOutcome, effetsAvecSource, typesDeDegatsDuSort } from "@/src/core/rules/forcedSaveFailure";
import { etatsDeLaLanceuseCeTour } from "@/src/server/services/etatsAuLancer";
import { aurasDeLaLanceusePourSauvegardes } from "@/src/server/services/combatAuras";
import { optionEnBonusDuSolo } from "@/src/core/rules/sortsRapides";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import { ciblesDuMot, PORTEE_DE_LA_SECONDE_CIBLE_M, secondeCibleAPortee } from "@/src/core/rules/motsDePouvoir";
import { effectFromRow, effectToRow, instantiateDurableEffect, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import type { DurableEffect, TargetFilter } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import { exclueParSesEtats } from "@/src/core/rules/targetRestriction";
import { etatsTenusParLeSort } from "@/src/core/rules/desarmement";
import { poserLaZoneEnSolo } from "@/src/server/services/zonesDeSortEnSolo";
import { poseLObjetDuSort } from "@/src/core/rules/objetCouvert";
import { listCombatParticipants, listCombatsForCampaign, type CombatParticipantRow } from "@/src/server/repos/combats";
import { ORDRE_FR, ordreDansLaPhrase } from "@/src/core/rules/conduite";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getRuntimeState } from "@/src/server/repos/runtimeState";
import { applyRuntimeStateChange } from "@/src/server/services/runtimeState";
import { avecLesNombresDuSort, castSpell, itemLabel, readSpellMechanics, rollSpellAttack, type ActionErrorReason, type CastSpellOutcome, type CharacterActionContext } from "@/src/server/services/characterActions";
import { composanteCouteuse, estFocalisation, mainsOccupees, refusComposantes, tenuEnMain, trouverComposante, type ObjetTenu } from "@/src/core/rules/composantes";
import { readTableSettings } from "@/src/server/services/tableSettings";
import { payerLancerDObjet, preparerLancerDObjet, refusDObjet, sortsDesObjets, type ItemCastRefusal, type LancerDObjetPrepare } from "@/src/server/services/objetsQuiLancent";
import { niveauDuLancer, quantiteBornee, SORT_INSCRIT } from "@/src/core/rules/objetQuiLance";
import { updateBlockWithVersionCheck } from "@/src/server/repos/blocks";
import { aidesDuRituel, surPlace } from "@/src/server/services/lieuxDeMagie";
import { ressourceQuiCanalise } from "@/src/core/rules/magie";
import { rituelDemande } from "@/src/core/rules/lieuxDeMagie";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { payerEnPoints, prixPour, refusDePayer, type RefusDePayer, type Rituel } from "@/src/server/services/magieDuMonde";
import { lireLeSort, type PrixDUnSort, type SortDuRuleset } from "@/src/core/rules/recettes";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { targetSaveBonus } from "@/src/server/services/participantSave";
import { decompterResistancesLegendaires } from "@/src/server/services/resistanceLegendaire";
import { ecrireUsages } from "@/src/server/services/ecrireUsages";
import { depenserLesElans, elansPourLesCibles } from "@/src/server/services/elanDIngeniosite";
import { dansSonAntre, resistancesDeLaLigne } from "@/src/core/rules/legendaires";
import { ouvrirCombatSolo } from "@/src/server/services/soloCombatOpening";
import { convoquerEnSolo } from "@/src/server/services/soloConvocations";
import { APPEL_DE_FAMILIER } from "@/src/core/rules/familier";
import { abriDeLaCible, ciblesDeZoneDuPj, murQuiArreteLeSortSolo } from "@/src/server/services/scenePlan";
import { abriApresLesRegles } from "@/src/core/rules/abri";
import { sortSurUnMurEnSolo } from "@/src/server/services/pansDeMur";
import { origineDuSortSolo } from "@/src/server/services/familierALaTable";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { pousserUnPresent } from "@/src/server/services/deplacementForceSolo";
import { butDeTeleportation } from "@/src/core/rules/teleportation";
import { choisirArriveeSolo, teleportationParSortSolo } from "@/src/server/services/teleportationSolo";
import { sensDe, type ZoneDeCombat } from "@/src/core/rules/deplacementForce";
import { resolveEntryBlocksInRuleset } from "@/src/server/services/rules";
import { aurasMagiquesAPortee } from "@/src/server/services/spellDetection";
import { finDEffetsSolo, releverSolo, revelationSolo } from "@/src/server/services/revelerReleverDissiperSolo";
import { anneesSubies, avantLesPoignees, transmuterLeSac, type RefusDesPoignees } from "@/src/server/services/poigneesEnSolo";
import { espritsTouches } from "@/src/server/services/sortsSurLEsprit";
import { leMondeRepondEnSolo } from "@/src/server/services/mondeRepondAuxSortsSolo";
import { serverRng } from "@/src/server/services/rng";
import { evaluate } from "@/src/core/formula/evaluate";
import { chooseDamageType, magicAurasFact, matchingDice, nextLeapTarget, type KnownDefenses, type LeapCandidate } from "@/src/core/rules/spellCastChoices";
import { varianteDansLaPhrase } from "@/src/core/rules/varianteDansLaPhrase";
import { desSurLaCibleDuSort } from "@/src/core/rules/sheet";
import { lancerUnDeDeBonus } from "@/src/core/dice/roll";
import { defensesFromStatBlock } from "@/src/core/rules/turn";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import type { IntentTargetDetail, SpellOption } from "@/lib/solo/types";
import { expirerApresGeste, expirerLesEffetsDeLaSource } from "@/src/server/services/effectExpiry";
import { repousseParDecharge } from "@/src/core/rules/occultiste";
import { pousser } from "@/src/server/services/soloBottes";
import { SORT_D_IDENTIFICATION } from "@/src/core/rules/identification";
import { depenserReactionPour, lireTourDuPj } from "@/src/server/services/turnBudgetWrite";
import { empecheDAgir } from "@/src/core/rules/npcRolls";
import { speedInMetres } from "@/src/core/rules/npcPlanMoves";

/** V4-195 : Murmures dissonants, dont la cible qui rate fuit aussitôt par sa Réaction. */
const MURMURES_DISSONANTS = "dissonant-whispers";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-96 — Lancer un sort en solo.
 *
 * Deux temps, comme les armes. LIRE : `loadSpellBook` dit à la barre
 * d'intention quels sorts ce personnage peut lancer, sous leur nom français,
 * avec les niveaux d'emplacement encore libres. JOUER : `castSoloSpell`
 * contrôle tout ce qui peut refuser le sort AVANT le moindre dé (un refus ne
 * coûte ni emplacement ni tour), puis fait les jets avec le code de la fiche
 * jouable (`rollSpellAttack`, `castSpell`) — jamais une seconde mécanique.
 *
 * Contrairement aux armes, rien n'est « posé » pour un dé annoncé à la main :
 * le serveur lance tout, comme les boutons de sort de la fiche. Les dés
 * physiques pour un sort sont un suivi possible, pas un manque de règle.
 *
 * Coût (docs/QUOTAS.md) : à l'affichage de la barre, seulement pour un
 * personnage qui a des sorts, une résolution groupée des fiches (chaîne,
 * entrées, surcharges, blocs) et une des noms. Au lancer : la fiche du sort,
 * l'état de jeu, la fiche allégée de la cible pour une sauvegarde.
 */

/** Les sorts que ce personnage peut lancer : connus (bloc `spellcasting`) ou accordés par une aptitude (`grantedSpells`). */
function castableKeys(ctx: CharacterActionContext): string[] {
  const known = (ctx.spellcastingData?.known ?? []).flatMap((k) => (k.ref.kind === "rule" ? [k.ref.key] : []));
  return [...new Set([...known, ...ctx.sheet.grantedSpells.map((g) => g.key)])];
}

export async function loadSpellBook(
  supabase: TypedClient,
  params: { ctx: CharacterActionContext; locale: Locale; state: (Pick<RuntimeState, "spell_slots_used" | "pact_slots_used"> & Partial<Pick<RuntimeState, "resources">>) | null }
): Promise<SpellOption[]> {
  const keys = castableKeys(params.ctx);
  // V4-59 (ADR 0157) : les sorts que lancent les objets du sac, lus dans le même lot.
  const objets = sortsDesObjets(params.ctx).filter((o) => o.spellKey !== SORT_INSCRIT);
  const toutes = [...new Set([...keys, ...objets.map((o) => o.spellKey)])];
  if (toutes.length === 0) return [];
  const [resolved, names] = await Promise.all([
    resolveEntryBlocksInRulesetBatch(supabase, params.ctx.rulesetId, toutes),
    resolveRuleNames(supabase, params.ctx.rulesetId, params.locale, toutes),
  ]);
  const spellcasting = params.ctx.sheet.spellcasting;
  const out: SpellOption[] = [];
  // V4-171 : le clerc de niveau 10 qui a encore son Intervention divine.
  const intervention = params.ctx.sheet.features.some((f) => f.key === INTERVENTION_DIVINE) && (params.state?.resources?.[RESSOURCE_INTERVENTION] ?? 0) < 1
    ? { aptitude: true, supreme: params.ctx.sheet.features.some((f) => f.key === INTERVENTION_DIVINE_SUPREME), disponible: true }
    : null;
  for (const o of objets) {
    const blocks = resolved.get(o.spellKey);
    const casting = zSpellCastingBlockData.safeParse(blocks?.blocksByType.get("spell_casting"));
    if (!casting.success) continue;
    const effects = zEffectsBlockData.safeParse(blocks?.blocksByType.get("effects"));
    const level = casting.data.level;
    // Une charge de plus par niveau : chaque quantité possible devient un « niveau » à choisir, sans emplacement.
    const max = o.lancer.amountMax ? quantiteBornee(o.lancer, 99) : 1;
    const niveaux = o.lancer.amountMax ? [...new Set(Array.from({ length: max }, (_, i) => niveauDuLancer(o.lancer, level, i + 1)))] : [];
    const label = `${names.get(o.spellKey) ?? blocks?.name ?? o.spellKey} (${o.itemLabel})`;
    out.push({
      key: o.id,
      label,
      level: niveaux[0] ?? niveauDuLancer(o.lancer, level),
      genre: spellGenre(effects.success ? effects.data : undefined),
      concentration: casting.data.concentration,
      slots: niveaux.map((n) => ({ level: n, remaining: 1, pool: "slots" as const })),
      cost: castingCost(casting.data.casting_time),
      area: casting.data.area ?? null,
      durationRounds: spellDurationRounds(casting.data.duration),
      castingTime: casting.data.casting_time,
      objet: { spellKey: o.spellKey, itemLabel: o.itemLabel, cout: o.cout },
    });
  }
  for (const key of keys) {
    const blocks = resolved.get(key);
    const casting = zSpellCastingBlockData.safeParse(blocks?.blocksByType.get("spell_casting"));
    // Sans bloc d'incantation, ce n'est pas un sort jouable : il ne se propose pas (la fiche le signale déjà).
    if (!casting.success) continue;
    const effects = zEffectsBlockData.safeParse(blocks?.blocksByType.get("effects"));
    const level = casting.data.level;
    out.push({
      key,
      label: names.get(key) ?? blocks?.name ?? key,
      level,
      genre: spellGenre(effects.success ? effects.data : undefined),
      concentration: casting.data.concentration,
      slots: slotLevelsAvailable({
        spellLevel: level,
        slots: spellcasting?.slots ?? {},
        used: params.state?.spell_slots_used ?? {},
        pact: spellcasting?.pactSlots ?? null,
        pactUsed: params.state?.pact_slots_used ?? 0,
      }),
      cost: castingCost(casting.data.casting_time),
      area: casting.data.area ?? null,
      durationRounds: spellDurationRounds(casting.data.duration),
      ritual: casting.data.ritual,
      castingTime: casting.data.casting_time,
      components: casting.data.components,
      ...(casting.data.material ? { material: casting.data.material } : {}),
      school: casting.data.school,
      listes: casting.data.classes,
      ...freeCastOf(params.ctx, key, level, params.state?.resources ?? {}),
      ...pointsDuSort(params.ctx, { cle: key, casting: casting.data, ...(effects.success ? { effects: effects.data } : {}) }, params.state?.resources ?? {}),
      ...(intervention && interventionPermise({ ...intervention, cle: key, niveauDuSort: level, listes: casting.data.classes, reaction: casting.data.casting_time.unit === "reaction" }).ok && level > 0 ? { intervention: { prepare: true } } : {}),
    });
  }
  // V4-171 : l'Intervention divine lance aussi un sort de clerc que la fiche n'a pas préparé (la liste, lue en mémoire du serveur).
  if (intervention) {
    for (const s of await sortsDIntervention(supabase, params.ctx.rulesetId, params.locale)) {
      if (keys.includes(s.key) || (s.key === SOUHAIT && !intervention.supreme)) continue;
      out.push({
        key: s.key,
        label: s.label,
        level: s.casting.level,
        genre: spellGenre(s.effects),
        concentration: s.casting.concentration,
        slots: [],
        cost: castingCost(s.casting.casting_time),
        area: s.casting.area ?? null,
        durationRounds: spellDurationRounds(s.casting.duration),
        ritual: s.casting.ritual,
        castingTime: s.casting.casting_time,
        components: s.casting.components,
        ...(s.casting.material ? { material: s.casting.material } : {}),
        school: s.casting.school,
        intervention: { prepare: false },
      });
    }
  }
  // Les sorts mineurs d'abord, puis par niveau et par nom : l'ordre où le menu les montre.
  return out.sort((a, b) => a.level - b.level || a.label.localeCompare(b.label, params.locale));
}

/** V5-32 — ce qu'un sort connu demande de points à cette personne ; un sort accordé par une aptitude n'en demande pas. */
function pointsDuSort(ctx: CharacterActionContext, sort: SortDuRuleset, resources: Readonly<Record<string, number>>): Pick<SpellOption, "points"> {
  const prix = ctx.sheet.grantedSpells.some((g) => g.key === sort.cle) ? null : prixPour(ctx, sort);
  if (!prix) return {};
  if (prix.pret) return { points: { cout: prix.points, reste: (prix.pret === "foi" ? ctx.competences?.foi?.foi?.points : ctx.competences?.pacte?.pacte?.points) ?? 0, pret: prix.pret } };
  const r = ressourceQuiCanalise(ctx.competences?.catalogue ?? [], ctx.sheet.resources);
  const { effort } = prix;
  return { points: { cout: prix.points, reste: r ? Math.max(0, r.max - (resources[r.key] ?? 0)) : 0, ...(effort.geste === "forcer" ? { force: effort.dd } : effort.geste === "refus" ? { hors: effort.de } : {}) } };
}

/** V4-129 — le lancer gratuit d'un sort accordé (Maîtrise des sorts, Sorts de prédilection), s'il en reste un. */
function freeCastOf(ctx: CharacterActionContext, key: string, level: number, resources: Readonly<Record<string, number>>): Pick<SpellOption, "freeCast"> {
  const fc = ctx.sheet.grantedSpells.find((g) => g.key === key && g.freeCast)?.freeCast;
  if (!fc || level < 1) return {};
  if (fc.uses === "at_will") return { freeCast: "at_will" };
  const reste = (fc.uses === "proficiency" ? (ctx.sheet.reperes?.proficiency ?? ctx.sheet.proficiencyBonus) : fc.uses) - (resources[freeCastKey(key, fc)] ?? 0);
  return reste > 0 ? { freeCast: reste } : {};
}

/** Ce que la barre d'intention reçoit : un sort se lit par son nom, ou par une forme explicite (« avec Soins »). */
export function spellIntentActions(spells: readonly SpellOption[]): IntentAction[] {
  // V4-59 : un sort d'objet se lit aussi par le nom de l'objet (« je lis le parchemin de sort (Boule de feu) »).
  // V4-171 : un sort non préparé (Intervention divine seulement) ne se lit que sous une forme explicite (« le sort de Soins de groupe »).
  return spells.map((s) => ({ id: s.key, kind: "cast_spell", label: s.label, terms: s.intervention?.prepare === false ? [] : s.objet ? [s.label, s.objet.itemLabel] : [s.label], explicitTerms: spellExplicitTermsFr(s.label) }));
}

/** Les refus propres à un sort : ils ne sortent que du chemin `cast_spell`, jamais d'un encaissement. */
/** V3.2-127 : `total_cover`, la cible d'un sort d'attaque est entièrement à l'abri du mobilier. */
/** V3.2-222 : `hands_not_free`, `mouth_not_free` (toujours vérifiés) ; `costly_component_missing` (réglage « Composantes coûteuses »). */
export type SpellRefusal =
  | SpellCastRefusal
  | SlotCastRefusal
  | "spell_needs_target"
  /** V5-41 : aucun round à reprendre, pas assez de matière dans le sac, une cible que les ans ne touchent pas. */
  | RefusDesPoignees
  | "no_save_data"
  | "spell_too_long_for_combat"
  | "total_cover"
  | "hands_not_free"
  | "mouth_not_free"
  | "costly_component_missing"
  /** V4-167 (ADR 0164) : sous Forme sauvage, aucun sort (sauf Sorts de bête, sans composante coûteuse). */
  | "wild_shape_no_spell"
  | "wild_shape_costly_material"
  /** V4-93 : une armure portée sans formation : pas de sorts. */
  | "armor_untrained"
  | "item_not_mastered"
  /** V4-171 : l'Intervention divine refusée. */
  | RefusIntervention
  /** V4-134 : une option de Métamagie nommée par la phrase et refusée (inconnue, inapplicable, une de trop, faute de points). */
  | "metamagic_refused"
  /** V4-192 (Arme magique) : un effet « avec cette arme » et aucune arme en main. */
  | "weapon_not_held"
  /** V5-32 : la réserve ne suffit pas ; le sort dépasse de trop loin ce que la personne maîtrise. */
  | RefusDePayer
  | ItemCastRefusal;


export type SpellErrorReason = SpellRefusal | "not_a_spellcaster" | "not_found";

export interface CastSoloSpellResult {
  facts: string[];
  detail: Record<string, unknown>;
  effects: ResolvedEffect[];
  /** L'état de jeu AVANT l'emplacement dépensé : « Annuler ce tour » le rend (V3-F2). */
  runtimeBefore: Json | null;
  /** V3.2-222 : le sac AVANT qu'une composante consumée en sorte ; absent, le sort n'y a pas touché. « Annuler ce tour » le rend. */
  inventoryBefore?: InventoryBlockData | null;
  /** V4-136 (Décharge répulsive) : la cible repoussée change de zone sur la scène. */
  zoneForcee?: { entityId: string; zone: "engaged" | "near" | "far" };
  /** V4-113 : sans plan, les zones vis-à-vis du personnage après une poussée ou une téléportation ; la boucle de tour les écrit dans la scène. */
  zonesForcees?: Record<string, ZoneDeCombat>;
}

/**
 * V4-195 (Motif hypnotique) — les cibles qu'un filtre de sort écarte par leurs états (`exclude_conditions`) :
 * le lanceur d'après ses états, une ligne de combat d'après les siens. Un présent hors combat n'a pas d'états suivis :
 * il reste pris. Une lecture des lignes, seulement si le filtre exclut un état.
 */
async function ciblesHorsDuFiltre(
  supabase: TypedClient,
  p: { filtre: TargetFilter | null; cibles: readonly IntentTargetDetail[]; casterEntityId: string; etatsDuLanceur: readonly string[]; combatId: string | null }
): Promise<Set<string>> {
  const hors = new Set<string>();
  if (!p.filtre?.exclude_conditions) return hors;
  const lignes = p.combatId && p.cibles.some((c) => c.id.startsWith("participant:")) ? await listCombatParticipants(supabase, p.combatId) : [];
  for (const c of p.cibles) {
    const ligne = lignes.find((l) => `participant:${l.id}` === c.id);
    const etats = c.id === p.casterEntityId ? p.etatsDuLanceur : ligne && Array.isArray(ligne.conditions) ? ligne.conditions.filter((x): x is string => typeof x === "string") : [];
    if (exclueParSesEtats(p.filtre, etats)) hors.add(c.id);
  }
  return hors;
}

/** Le bonus de sauvegarde de la cible : sa fiche allégée (PNJ), sinon la fiche ou le bloc de stats du participant. Le chiffre ne quitte jamais le serveur. */
async function saveBonusOf(
  supabase: TypedClient,
  params: { target: IntentTargetDetail; ability: Ability; campaignId: string | null; worldId: string; locale: Locale; /** V4-106 (E6) : la source de la sauvegarde (le sort, les états qu'il impose). */ source: SourceDeSauvegarde }
): Promise<{ bonus: number; hint: string | null; selonEtats: "fail" | "advantage" | "disadvantage" | null; /** V4-115 (F3) : ses Résistances légendaires restantes, en combat seulement. */ legendaire?: number }> {
  let entityId: string | null = params.target.id.startsWith("entity:") ? params.target.id.slice("entity:".length) : null;
  let participant = null;
  if (params.target.id.startsWith("participant:") && params.campaignId) {
    const running = (await listCombatsForCampaign(supabase, params.campaignId)).find((c) => c.status === "running");
    participant = running ? ((await listCombatParticipants(supabase, running.id)).find((p) => `participant:${p.id}` === params.target.id) ?? null) : null;
    entityId = participant?.entity_id ?? null;
  }
  // V4-105 (D9) : les états de sa ligne de combat (Paralysé : Force et Dextérité ratées d'office ; Entravé : désavantage en Dextérité).
  const etats = participant && Array.isArray(participant.conditions) ? participant.conditions.filter((c): c is string => typeof c === "string") : [];
  const selonEtats =
    etats.length > 0
      ? sauvegardeSelonEtats(profilDEtats({ conditions: etats.map((key) => ({ key, sourceId: null })), definitions: await definitionsDEtatsDeLaCampagne(supabase, params.campaignId) }), params.ability)
      : null;
  // V4-106 (E6) : ses règles contre cette source — les traits de sa fiche (Résistance à la magie), ou la fiche du PJ.
  const faits = faitsDeSauvegarde(params.source, etats, await definitionsDEtatsDeLaCampagne(supabase, params.campaignId));
  if (entityId) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [entityId], "statblock");
    const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (fiche?.success) {
      const situation = jetEnSituation(modificateursDesTraits(fiche.data.traits), ["save", `save.${params.ability}`], faits);
      const legendaire = participant ? resistancesDeLaLigne(participant.resources_used, fiche.data.traits, dansSonAntre(participant.conditions)) : undefined;
      return {
        bonus: modificateurJetPnj(fiche.data, { kind: "save", key: params.ability, label: ABILITY_LABELS[params.ability] }) + situation.bonus + malusDEpuisement(epuisementDesEtats(etats)),
        hint: null,
        selonEtats: issueAvecSituation(selonEtats, situation.avantage),
        ...(legendaire !== undefined ? { legendaire } : {}),
      };
    }
  }
  if (participant && params.campaignId) {
    const pcs = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
    const lu = await targetSaveBonus(supabase, { target: participant, isPc: participant.entity_id !== null && pcs.has(participant.entity_id), ability: params.ability, campaignId: params.campaignId, worldId: params.worldId, locale: params.locale, source: params.source });
    return { bonus: lu.bonus + lu.situation.bonus, hint: lu.hint, selonEtats: issueAvecSituation(selonEtats, lu.situation.avantage), ...(lu.legendaire !== undefined ? { legendaire: lu.legendaire } : {}) };
  }
  return { bonus: 0, hint: `${params.target.label} n'a pas de fiche : sa sauvegarde compte un bonus de 0.`, selonEtats };
}

/** « A », « A et B », « A, B et C ». */
function listeFr(noms: readonly string[]): string {
  return noms.length <= 1 ? (noms[0] ?? "") : `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
}

/**
 * V3.2-97 — un sort de concentration qui impose un état (Immobilisation de
 * personne) pose, chez chaque cible qui a raté, un effet durable qui tient cet
 * état : rompre la concentration (`setConcentration`) expire l'effet, et
 * l'expiration retire l'état (`expireFeatureEffects`). Seulement pour une
 * ligne de combat, où l'état vit ; hors combat, l'état reste au récit.
 * Le personnage solo administre son monde (`ouvrirCombatSolo` l'exige) :
 * l'écriture est directe, comme pour le MJ.
 */
async function holdByConcentration(
  supabase: TypedClient,
  params: {
    campaignId: string;
    casterEntityId: string;
    spell: SpellOption;
    conditions: readonly string[];
    bearers: readonly string[];
    round: number | null;
    /** V3.2-118 : la sauvegarde que la cible refait à la fin de chacun de ses tours ; une réussite la libère. */
    repeatSave: { ability: Ability; dc: number } | null;
    /** V4-134 : `false` pour un effet tenu par sa seule durée (Compagnon draconique sans Concentration). */
    concentration?: boolean;
    /** V5-41 : ce que l'effet change chez chaque porteur, en plus de ses états. */
    modifiers?: ReadonlyMap<string, ActiveDurableEffect["modifiers"]>;
  }
): Promise<void> {
  // V4-195 (Terreur) : l'arme lâchée reste au sol quand le sort finit ; seuls les vrais états sont tenus.
  const tenus = etatsTenusParLeSort(params.conditions);
  if (tenus.length === 0 && ![...(params.modifiers?.values() ?? [])].some((m) => m.length > 0)) return;
  const running = (await listCombatsForCampaign(supabase, params.campaignId)).find((c) => c.status === "running");
  if (!running) return;
  const lignes = await listCombatParticipants(supabase, running.id);
  for (const bearer of params.bearers) {
    const ligne = bearer.startsWith("participant:")
      ? lignes.find((p) => `participant:${p.id}` === bearer)
      : lignes.find((p) => bearer.startsWith("entity:") && p.entity_id === bearer.slice("entity:".length));
    if (!ligne) continue;
    const effet: ActiveDurableEffect = {
      instanceId: `cast:${params.spell.key}:participant:${ligne.id}`,
      effectId: params.spell.key,
      activationId: `cast:${params.spell.key}`,
      label: params.spell.label,
      bearer: `participant:${ligne.id}`,
      source: params.casterEntityId,
      conditions: tenus,
      modifiers: params.modifiers?.get(bearer) ?? [],
      concentration: params.concentration ?? true,
      endsOn: [],
      // V3.2-118 : la durée du sort, décomptée au début de chaque tour du lanceur (`expireEffects`, `turn_start`).
      remainingRounds: params.spell.durationRounds,
      untilTurnEnd: null,
      untilRest: false,
      tokenGrants: null,
      tokenUsesLeft: 0,
      startedRound: params.round,
      ...(params.repeatSave ? { repeatSave: params.repeatSave } : {}),
    };
    const row = effectToRow(effet, params.spell.key);
    await insertFeatureEffect(supabase, {
      campaignId: params.campaignId,
      bearer: { participantId: ligne.id },
      label: row.label,
      sourceKey: row.source_key,
      modifiers: row.modifiers as unknown as Json,
      duration: row.duration as unknown as Json,
      payload: row.payload as unknown as Json,
    });
  }
}

/** Les refus de la fiche jouable, dits dans les mots d'un sort. */
function spellError(e: ActionErrorReason | "no_slot_available" | "no_free_cast" | "item_not_mastered" | "metamagic_refused" | "wild_shape_no_spell" | "wild_shape_costly_material" | "mouth_not_free" | "armor_untrained" | RefusIntervention): SpellErrorReason {
  // V4-129 : le solo ne demande jamais `only` ; s'il le faisait, faute de lancer gratuit, c'est faute d'emplacement.
  if (e === "no_free_cast") return "no_slot_available";
  return e === "item_not_found" || e === "not_a_weapon" ? "spell_not_known" : e;
}

function abilityKey(raw: string): Ability | null {
  const key = raw.toLowerCase();
  return key in ABILITY_LABELS ? (key as Ability) : null;
}

function advantageLabel(advantage: AdvantageState): string {
  return advantage === "advantage" ? " (avantage)" : advantage === "disadvantage" ? " (désavantage)" : "";
}

/**
 * V3.1-191/207, V4-197 — ce que les règles du lanceur imposent aux sauvegardes
 * contre son sort, en solo comme à la table : désavantage (Embuscade magique,
 * lanceur Invisible ou Caché au lancer), échec d'office (Mante de majesté).
 * Les états sont lus avant que le sort ne fasse tomber l'Invisibilité, ce qui
 * tient la règle « pendant ce tour ». Une lecture des effets, seulement en
 * combat et seulement si une aptitude du lanceur en impose.
 */
async function issuesImposeesEnSolo(
  supabase: TypedClient,
  params: { ctx: CharacterActionContext; campaignId: string | null; combatId: string | null; spellKey: string; cibles: readonly string[] }
): Promise<Map<string, "fail" | "disadvantage">> {
  const issues = new Map<string, "fail" | "disadvantage">();
  const regles = params.ctx.sheet.features.flatMap((f) => f.forcedSaveFailures ?? []);
  // V4-197 (Embuscade magique) : même sans cible au lancer, ses états au lancer se gardent pour le tour.
  if (regles.length === 0 || !params.campaignId || !params.combatId || (params.cibles.length === 0 && !regles.some((r) => r.for_the_turn))) return issues;
  const lignes = await listCombatParticipants(supabase, params.combatId);
  const etats = (row: CombatParticipantRow | undefined) => (Array.isArray(row?.conditions) ? row.conditions.filter((c): c is string => typeof c === "string") : []);
  const lanceur = lignes.find((l) => l.entity_id === params.ctx.entityId);
  const visees = params.cibles.flatMap((id) => {
    const l = lignes.find((x) => `participant:${x.id}` === id);
    return l ? [{ id, ligne: l }] : [];
  });
  const effets = await listFeatureEffectsForBearers(supabase, {
    campaignId: params.campaignId,
    entityIds: [params.ctx.entityId, ...visees.flatMap((v) => (v.ligne.entity_id ? [v.ligne.entity_id] : []))],
    participantIds: [...(lanceur ? [lanceur.id] : []), ...visees.map((v) => v.ligne.id)],
  });
  const surLanceur = effets.filter((e) => e.entity_id === params.ctx.entityId || (lanceur !== undefined && e.combat_participant_id === lanceur.id));
  // V4-197 (Embuscade magique) : et ceux qu'il portait en lançant ce sort plus tôt dans son tour.
  const casterConditions = await etatsDeLaLanceuseCeTour(supabase, {
    campaignId: params.campaignId,
    entityId: params.ctx.entityId,
    callerIsGm: true,
    regles,
    spellKey: params.spellKey,
    casterConditions: etatsDeLaLanceuse(conditionsWithSource(etats(lanceur), surLanceur).map((c) => c.key)),
    tour: "solo",
  });
  // V4-197 (Adversité diminuée) : ses effets qui durent, et les cibles dans son aura.
  const casterEffects = params.ctx.activeEffects.map((e) => e.effectId);
  const dansLAura = await aurasDeLaLanceusePourSauvegardes(supabase, { campaignId: params.campaignId, regles, ctx: params.ctx, lanceuse: lanceur, cibles: visees.map((v) => v.ligne) });
  // V4-197 (Auréole) : les types de dégâts du sort, lus seulement pour une règle qui en dépend.
  const spellDamageTypes = regles.some((r) => r.spell_damage_types) ? typesDeDegatsDuSort((await resolveEntryBlocksInRuleset(supabase, params.ctx.rulesetId, params.spellKey))?.blocksByType.get("effects")) : [];
  for (const v of visees) {
    const surCible = effets.filter((e) => (e.entity_id !== null && e.entity_id === v.ligne.entity_id) || e.combat_participant_id === v.ligne.id);
    const issue = saveRuleOutcome(regles, {
      spellKey: params.spellKey,
      casterId: params.ctx.entityId,
      targetConditions: conditionsWithSource(etats(v.ligne), surCible),
      // V4-197 (Fragilisation occulte) : les effets qu'elle porte, avec leur source.
      targetEffects: effetsAvecSource(surCible),
      casterConditions,
      casterEffects,
      withinAurasOf: dansLAura.get(v.ligne.id) ?? [],
      spellDamageTypes,
    });
    if (issue) issues.set(v.id, issue);
  }
  return issues;
}

/**
 * Lance le sort choisi. Rien n'est écrit avant que tous les refus possibles
 * soient écartés : sort inconnu, emplacement trop bas ou épuisé, cible
 * manquante, sort à sauvegarde sans DD. Ensuite, dans l'ordre : l'état de
 * jeu est relevé (pour l'annulation), le combat s'ouvre si un sort de dégâts
 * vise un présent (ADR 0121), puis les jets, l'emplacement et la
 * concentration (`castSpell`). Les effets sur la cible (dégâts, soins, états)
 * partent dans la boucle du tour, comme ceux d'une arme.
 */
/** Ce que demande un sort lancé en solo. */
interface LancerEnSolo {
    ctx: CharacterActionContext;
    spells: readonly SpellOption[];
    campaignId: string | null;
    callerId: string;
    worldId: string;
    locale: Locale;
    choice: { actionId: string; slotLevel: number; advantage: AdvantageState };
    target: IntentTargetDetail | null;
    /** V3.2-97 : tous les présents visés, `target` en tête ; seule une zone en touche plus d'un. */
    targets?: readonly IntentTargetDetail[];
    /** V3.2-213 : la phrase du joueur, où il nomme un choix du sort (« orbe chromatique de feu »). */
    text?: string;
    /** V4-120 : tous les présents que le serveur connaît ; sur le plan, la zone prend ceux qu'elle couvre, nommés ou non. */
    presents?: readonly IntentTargetDetail[];
    /**
     * V4-67 : le sort préparé (Se tenir prêt) que la réaction libère : son emplacement a été dépensé à la
     * préparation, au niveau `choice.slotLevel` ; aucun n'est repris ici.
     */
    dejaPaye?: boolean;
  }

/** V5-32 — le prix de ce sort pour cette personne, là où elle est (V5-36), et sa fiche aux nombres du sort ; `null` : il ne se paie pas en points. */
async function lirePrix(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string; texte: string }, cle: string): Promise<{ ctx: CharacterActionContext; prix: PrixDUnSort; rituel: Rituel | null } | null> {
  const ctx = await surPlace(supabase, p.ctx, { campaignId: p.campaignId });
  // V5-36 : « en rituel » — des heures, et les points de qui prête la main.
  const demande = rituelDemande(p.texte);
  const rituel = demande ? { ...demande, aides: await aidesDuRituel(supabase, ctx, p) } : null;
  const sort = lireLeSort(cle, (await resolveEntryBlocksInRuleset(supabase, ctx.rulesetId, cle))?.blocksByType);
  const prix = sort ? prixPour(ctx, sort, rituel) : null;
  return sort && prix ? { ctx: avecLesNombresDuSort(ctx, sort), prix, rituel } : null;
}

export async function castSoloSpell(supabase: TypedClient, params: LancerEnSolo): Promise<CastSoloSpellResult | { error: SpellErrorReason }> {
  const suivi: { rate?: CastSoloSpellResult } = {};
  const r = await jouerLeSort(supabase, params, suivi);
  return "error" in r && r.error === "item_not_mastered" && suivi.rate ? suivi.rate : r;
}

/** Le lancer lui-même. `suivi.rate` : ce que vaut le tour si l'objet qui accorde le sort ne répond pas (V5-51), l'action comptée. */
async function jouerLeSort(supabase: TypedClient, params: LancerEnSolo, suivi: { rate?: CastSoloSpellResult }): Promise<CastSoloSpellResult | { error: SpellErrorReason }> {
  const { choice } = params;
  const option = params.spells.find((s) => s.key === choice.actionId);
  // V5-32 : quand la magie vient du monde, un sort connu se paie en points et porte ses propres nombres.
  const enPoints = option?.points && params.campaignId ? await lirePrix(supabase, { ctx: params.ctx, campaignId: params.campaignId, texte: params.dejaPaye ? "" : (params.text ?? "") }, option.key) : null;
  const ctx = enPoints?.ctx ?? params.ctx;
  const who = ctx.entityName;
  // V4-59 (ADR 0157) : un sort lancé depuis un objet se joue sous la clé de sa fiche ; l'objet paie à la place de l'emplacement.
  const spell = option?.objet ? { ...option, key: option.objet.spellKey } : option;
  let objet: LancerDObjetPrepare | null = null;
  if (option?.objet) {
    const pret = await preparerLancerDObjet(supabase, { ctx, id: option.key, niveauVoulu: choice.slotLevel });
    if (!pret.ok) return { error: refusDObjet(pret.reason) };
    objet = pret.prepare;
  }
  // V4-171 : un sort de clerc non préparé part par Intervention divine, que `castSpell` revérifie.
  const parIntervention = option?.intervention !== undefined && interventionDemandee(params.text ?? "");
  const castable = spell !== undefined && (objet !== null || parIntervention || canCastSpell(ctx.spellcastingData?.known, ctx.sheet.grantedSpells, choice.actionId));
  if (!spell || !castable) return { error: "spell_not_known" };
  // V3.2-219 : préparé pour un emplacement, ou lancé en rituel (demandé par la phrase) — sans emplacement, dix minutes de plus.
  // V4-171 : « intervention divine » dans la phrase — le sort part à son niveau sans emplacement ; `castSpell` vérifie le droit.
  const intervention = interventionDemandee(params.text ?? "") && ctx.sheet.features.some((f) => f.key === INTERVENTION_DIVINE) && objet === null && params.dejaPaye !== true;
  const granted0 = enPoints !== null || ctx.sheet.grantedSpells.some((g) => g.key === spell.key) || params.dejaPaye === true || objet !== null || intervention;
  // V4-197 (Orateur animal) : un sort accordé seulement en rituel part toujours en rituel, sans emplacement.
  const enRituelSeulement = ctx.sheet.grantedSpells.some((g) => g.key === spell.key && g.ritualOnly) && objet === null && params.dejaPaye !== true;
  const mode = enRituelSeulement
    ? ({ ok: true, ritual: true } as const)
    : granted0
    ? ({ ok: true, ritual: false } as const)
    : slotCastMode({
        spellcasting: ctx.spellcastingData,
        key: spell.key,
        spellLevel: spell.level,
        ritualTag: spell.ritual === true,
        ritualAdept: ctx.sheet.features.some((f) => f.key === RITUAL_ADEPT),
        wantsRitual: ritualRequested(params.text ?? ""),
      });
  if (!mode.ok) return { error: mode.reason };
  const rituel = mode.ritual;
  // V4-197 (Sorcellerie psionique) : « par la sorcellerie » — un sort que l'option permet, payé par autant de points que
  // son niveau, à son niveau, sans emplacement ; faute de points, l'emplacement comme d'habitude (le fait le dit).
  // V4-197 (Créatures fantasmagoriques) : « en illusion », la version Illusion sans emplacement (une fois par Repos long).
  const offrePsi =
    spell.level > 0 && !rituel && !intervention && objet === null && params.campaignId && (sorcellerieAuLieuDEmplacement(params.text ?? "") || illusionAuLieuDEmplacement(params.text ?? ""))
      ? optionQuiRemplaceLEmplacement(ctx.sheet.features, spell.key)
      : null;
  // Le prix de l'option, en formule (« slot.level » : le niveau du sort) ; sans formule, autant que le niveau.
  const prixPsi = offrePsi?.montant ? Math.max(0, Math.floor(evaluate(offrePsi.montant, { "slot.level": spell.level }, serverRng, "roll").value)) : spell.level;
  const utilisesPsi = offrePsi && params.campaignId ? (zRuntimeState.safeParse((await getRuntimeState(supabase, ctx.entityId, params.campaignId))?.state).data?.resources[offrePsi.ressource] ?? 0) : 0;
  const maxPsi = offrePsi ? (ctx.sheet.resources.find((r) => r.key === offrePsi.ressource)?.max ?? 0) : 0;
  const psionique = offrePsi && maxPsi - utilisesPsi >= prixPsi ? offrePsi : null;
  const slotLevel = objet ? objet.niveau : spell.level === 0 ? 0 : rituel || intervention || psionique || enPoints ? spell.level : choice.slotLevel;
  // V4-129 : un lancer gratuit à son niveau (Maîtrise des sorts, Sorts de prédilection) ne demande aucun emplacement ;
  // `castSpell` tranche (usage restant, « avec un emplacement » dans la phrase).
  const veutEmplacement = emplacementDemande(params.text ?? "");
  const gratuitPossible = spell.freeCast !== undefined && slotLevel === spell.level && (spell.freeCast === "at_will" || !veutEmplacement);
  if (enPoints && params.dejaPaye !== true) {
    const refus = ctx.sheet.armureSansFormation ? "armor_untrained" : await refusDePayer(supabase, ctx, enPoints.prix, enPoints.rituel);
    if (refus) return { error: refus };
  }
  if (!rituel && !intervention && !psionique && enPoints === null && params.dejaPaye !== true && objet === null && !gratuitPossible) {
    const check = checkSpellCast({ castable, spellLevel: spell.level, slotLevel, available: spell.slots });
    if (!check.ok) return { error: check.reason };
  }
  // V5-41 : le temps, la matière, la ville qu'un sort démesuré frappe ; ce qui ne se peut pas ne se paie pas.
  const poignees = enPoints && params.campaignId && params.dejaPaye !== true
    ? await avantLesPoignees(supabase, { ctx, campaignId: params.campaignId, spellKey: spell.key, cible: params.target ?? null, text: params.text ?? "" }) : {};
  if ("refus" in poignees) return { error: poignees.refus };
  const desastre = poignees.desastre;
  // Sur la ville où l'on se tient, sans personne nommé : tous les présents sont dedans.
  const pris = desastre?.ici && !params.target ? (params.presents ?? []).filter((c) => c.id !== `entity:${ctx.entityId}` && c.id !== ctx.entityId) : [];
  if (pris.length > 0) params = { ...params, target: pris[0], targets: pris };
  if (spellNeedsTarget(spell.genre) && !params.target && !desastre) return { error: "spell_needs_target" };

  const mechanics = spell.genre === "save" ? await readSpellMechanics(supabase, { rulesetId: ctx.rulesetId, spellKey: spell.key }) : null;
  // V3.2-213 : les briques propres à un sort (énergie au choix, rebond, texte décrit), lues seulement quand le genre en a.
  const premierEffet =
    spell.genre === "attack" || spell.genre === "described" || spell.genre === "teleport" || spell.genre === "buff" || spell.genre === "detect" || spell.genre === "raise" || spell.genre === "end_effect" || spell.genre === "save"
      ? await summaryOf(supabase, ctx.rulesetId, spell.key) : null;
  // Un sort accordé par une aptitude peut porter son propre DD (V3.1-116) ; sinon celui de la classe.
  const granted = ctx.sheet.grantedSpells.find((g) => g.key === spell.key);
  // V4-59 : le DD fixe de l'objet (Parchemin : selon le niveau), sinon celui du personnage.
  const saveDc = objet?.dc ?? granted?.saveDc ?? ctx.sheet.spellcasting?.saveDc;
  const saveAbility = mechanics?.save ? abilityKey(mechanics.save.ability) : null;
  if (spell.genre === "save" && (!saveAbility || saveDc === undefined)) return { error: "no_save_data" };
  if (spell.genre === "attack" && !ctx.sheet.spellcasting && objet?.attackBonus === undefined) return { error: "not_a_spellcaster" };
  // V3.2-97 : une minute d'incantation ne tient pas dans un round de six secondes.
  const running = params.campaignId ? ((await listCombatsForCampaign(supabase, params.campaignId)).find((c) => c.status === "running") ?? null) : null;
  if ((spell.cost === "long" || rituel || enPoints?.rituel) && running) return { error: "spell_too_long_for_combat" };

  const runtimeBefore = params.campaignId ? ((await getRuntimeState(supabase, ctx.entityId, params.campaignId))?.state ?? null) : null;

  // V3.2-222 : les composantes, avant tout dé. Mains et bouche libres toujours ; l'objet coûteux seulement si la partie l'exige.
  // V4-59 : un sort lancé depuis un objet n'en demande aucune (règles 2024).
  // V4-134 (Compagnon draconique) : Convocation de dragon sans composante matérielle.
  const compagnon = spell.key === "summon-dragon" && ctx.sheet.features.some((f) => f.key === "draconic-sorcery-dragon-companion");
  // V4-171 : l'Intervention divine se passe de composante matérielle.
  // V4-197 (Sorts psychiques) : un Enchantement ou une Illusion de la liste, sans composante verbale ni somatique.
  const sansVS = (psionique?.sansComposantes ?? false) || sansComposantesVS(ctx.sheet.features, { classLists: spell.listes ?? [], school: spell.school ?? null });
  // V4-197 (Illusions améliorées) : la seule composante verbale peut tomber aussi.
  const sansV = sansVS || sansComposanteVerbale(ctx.sheet.features, { classLists: spell.listes ?? [], school: spell.school ?? null, cle: spell.key });
  const composantes = objet ? [] : (spell.components ?? []).filter((c) => !((compagnon || intervention) && c === "M") && !(sansVS && c === "S") && !(sansV && c === "V"));
  // V4-134 (Métamagie) : les options que la phrase nomme et que l'ensorceleur a choisies ; les autres mots sont du récit.
  const connuesMM = ctx.sheet.features.some((f) => f.key === METAMAGIC) ? metamagiesConnues(ctx.characterData.choices) : [];
  const nommeesMM = metamagiesDansLaPhrase(params.text ?? "").filter((id) => connuesMM.includes(id));
  // Sort subtil : ni composante verbale ni somatique (la matérielle reste) ; personne ne voit le sort se lancer.
  const subtil = nommeesMM.includes("subtle") && (composantes.includes("V") || composantes.includes("S"));
  const refus = refusComposantes({
    composantes: subtil ? composantes.filter((c) => c === "M") : composantes,
    mainsOccupees: mainsOccupees(objetsTenus(ctx), composantes.includes("M")),
    etats: [...etatsDe(runtimeBefore), ...ctx.activeEffects.flatMap((e) => e.conditions)],
    mageDeGuerre: ctx.sheet.features.some((f) => f.key === WAR_CASTER),
  });
  if (refus) return { error: refus === "mains" ? "hands_not_free" : "mouth_not_free" };
  const aConsumer = await composanteExigee(supabase, ctx, params.campaignId, composantes.includes("M") ? spell.material : undefined);
  if (aConsumer === "manquante") return { error: "costly_component_missing" };

  const facts: string[] = [];
  const effects: ResolvedEffect[] = [];
  const target = params.target;
  // V3.2-97 : une zone touche tous les présents nommés ; un sort à une cible ne garde que le premier.
  // V4-134 (Sort jumelé) : un sort qui gagne une cible par niveau en prend une de plus, la deuxième nommée.
  const jumele = nommeesMM.includes("twinned") && SORTS_JUMELABLES.includes(spell.key) && !spell.area;
  // V4-151 (Verbe de la création) : Mot de pouvoir guérisseur ou mortel prend une seconde créature nommée, à 3 m de la première.
  const verbe = ciblesDuMot({ features: ctx.sheet.features.map((f) => f.key), spellKey: spell.key }) > 1;
  const nommees = target
    ? spell.area
      ? [target, ...(params.targets ?? []).filter((t) => t.id !== target.id)]
      : jumele || verbe
        ? [target, ...(params.targets ?? []).filter((t) => t.id !== target.id).slice(0, 1)]
        : [target]
    : [];
  // V4-120 (demande de l'auteur du 10 décembre) : sur le plan, la zone prend tous ceux qu'elle couvre, alliés compris,
  // et le lanceur s'il s'y tient ; sans plan ni positions, les présents que la phrase nomme.
  const surLePlan =
    target && spell.area && params.campaignId && params.presents
      ? await ciblesDeZoneDuPj(supabase, {
          campaignId: params.campaignId,
          casterEntityId: ctx.entityId,
          aimId: target.id,
          zone: spell.area,
          presents: params.presents,
          // V4-197 (Incantation) : un effet de sa règle qui permet de lancer depuis son objet de sort.
          ...(reglesDOrigine(ctx.activeEffects).length > 0 ? { origine: { phrase: params.text ?? "", regles: reglesDOrigine(ctx.activeEffects) } } : {}),
        }).catch((e: unknown) => {
          // Le sort passe d'abord : sans plan lisible, la zone se lit comme sans plan.
          console.error("Zone du sort non lue sur le plan", e);
          return null;
        })
      : null;
  const soiMeme: IntentTargetDetail = { id: ctx.entityId, label: who, ac: null, hpCurrent: null, source: "combat" };
  const cibles = surLePlan
    ? surLePlan.flatMap((id) => (id === ctx.entityId ? [soiMeme] : (params.presents ?? []).filter((t) => t.id === id)))
    : nommees;
  if (surLePlan && cibles.length > 0) facts.push(`${spell.label} : la zone prend ${listeFr(cibles.map((c) => (c.id === ctx.entityId ? `${who} (le lanceur)` : c.label)))}, d'après le plan.`);
  const sur = cibles.length > 0 ? ` sur ${listeFr(cibles.map((c) => c.label))}` : "";
  // V4-118 (H4, esquisse solo B) : « tout sur le chef », « à parts égales » — la consigne d'une réserve de dégâts, sans nombre.
  const repartitionDite = cibles.length > 1 ? repartitionDeLaPhrase(params.text ?? "", cibles.map((c) => ({ id: c.id, nom: c.label }))) : null;

  // ADR 0121 : un sort de dégâts sur un présent de la scène ouvre le combat, comme une arme ; la CA vient alors de sa fiche.
  // V3.2-97 : un état imposé (Immobilisation de personne) est aussi une agression, même sans dégâts.
  const hostile =
    spell.genre === "attack" || spell.genre === "damage" || spell.genre === "threshold" || (spell.genre === "save" && (mechanics?.hasFormula === true || (mechanics?.target?.immune_conditions_block?.length ?? 0) > 0));
  const visePresent = cibles.find((c) => c.source === "scene" && c.id.startsWith("entity:"));

  // V3.2-127 (ADR 0132) : le mobilier entre le lanceur et chaque cible l'abrite, mesuré avant d'ouvrir le combat.
  // Un sort d'attaque : +2 ou +5 à la CA, refusé derrière un abri total. Une sauvegarde de Dextérité : +2 ou +5 au jet.
  const abris = new Map<string, number>();
  // V4-181 (esquisse A) : un sort qui défait la couche du dessus d'un mur, ouvre un pan ou fait tomber le mur, lancé sur lui.
  const murVise = params.campaignId && running && target ? await sortSurUnMurEnSolo(supabase, { campaignId: params.campaignId, combatId: running.id, actorEntityId: ctx.entityId, targetId: target.id, spellKey: spell.key }) : null;
  // V4-181 : un mur que les sorts ne traversent pas (Mur prismatique, Mur de force) entre le lanceur et une cible : le sort ne part pas.
  if (params.campaignId && running && !murVise) {
    for (const c of cibles) {
      if (await murQuiArreteLeSortSolo(supabase, { campaignId: params.campaignId, actorEntityId: ctx.entityId, targetId: c.id })) return { error: "total_cover" };
    }
  }
  // V4-138 (Perception transférée) : « … depuis Grisaille » : le sort part de l'espace de la créature liée, l'abri se lit depuis elle.
  const depuis = params.campaignId ? await origineDuSortSolo(supabase, { entityId: ctx.entityId, nom: who, campaignId: params.campaignId, text: params.text ?? "" }) : null;
  if (depuis) facts.push(depuis.fait);
  if (params.campaignId && (spell.genre === "attack" || saveAbility === "dex")) {
    for (const c of cibles) {
      try {
        const abri = await abriDeLaCible(supabase, { campaignId: params.campaignId, actorEntityId: depuis?.origine ?? ctx.entityId, targetId: c.id });
        if (abri?.bonus === null && spell.genre === "attack") return { error: "total_cover" };
        // V4-118 (H10) : une attaque de sort qui ignore l'abri partiel ou important ; une sauvegarde le garde.
        const bonusLu = abri?.bonus && spell.genre === "attack" ? abriApresLesRegles(abri.bonus, ctx.sheet.ignoredCover, "spell_attack") : (abri?.bonus ?? 0);
        if (bonusLu) abris.set(c.id, bonusLu);
      } catch (e) {
        // Le sort passe d'abord : sans plan lisible, il se joue comme sans plan.
        console.error("Abri de la cible du sort non mesuré", e);
      }
    }
  }
  const ouverture =
    hostile && params.campaignId && !running && visePresent
      ? await ouvrirCombatSolo(supabase, {
          campaignId: params.campaignId,
          worldId: params.worldId,
          actorEntityId: ctx.entityId,
          targetEntityId: visePresent.id.slice("entity:".length),
          callerId: params.callerId,
          locale: params.locale,
        })
      : null;
  if (ouverture) facts.push(ouverture.fait);

  // V4-59 (ADR 0157) : l'objet paie (charges, ou il est consommé) ; un sort au-delà du niveau du personnage passe un test.
  if (objet) {
    const paye = await payerLancerDObjet(supabase, { ctx, prepare: objet, actorUserId: params.callerId, locale: params.locale });
    facts.push(...paye.faits);
    if (!paye.part) {
      return {
        facts,
        detail: { spell: { key: spell.key, label: spell.label, level: spell.level, slot_level: slotLevel, genre: spell.genre, cost: spell.cost }, item: objet.sort.itemLabel, fizzled: true, ...(ouverture ? { combat_opened_id: ouverture.combatId } : {}) },
        effects: [],
        runtimeBefore,
        ...(objet.sort.lancer.consomme ? { inventoryBefore: ctx.inventoryData ?? null } : {}),
      };
    }
  }

  // V4-109 (A8) : en combat, un ennemi qui a Contresort peut le contrer (règle des PNJ) ; dissipé, le sort n'a
  // aucun effet, l'action est perdue et l'emplacement n'est pas dépensé (règles 2024).
  const combatDuSort = ouverture?.combatId ?? running?.id ?? null;
  if (params.campaignId && combatDuSort && !rituel && params.dejaPaye !== true && !subtil) {
    const contre = await contresortDesPnj(supabase, {
      campaignId: params.campaignId,
      combatId: combatDuSort,
      casterEntityId: ctx.entityId,
      casterName: who,
      spellLabel: spell.label,
      niveauDuSort: spell.level,
      composantes,
      bonusCon: () => ctx.sheet.savingThrows.con.mod,
      callerId: params.callerId,
    });
    facts.push(...contre.faits);
    if (contre.annule) {
      return {
        facts,
        detail: { spell: { key: spell.key, label: spell.label, level: spell.level, slot_level: slotLevel, genre: spell.genre, cost: spell.cost }, countered: true, ...(ouverture ? { combat_opened_id: ouverture.combatId } : {}) },
        effects: [],
        runtimeBefore,
      };
    }
  }
  // V4-195 (Lenteur) : un sort à composante somatique peut échouer, les gestes trop lents (le dé du serveur, en pourcentage).
  // Comme un sort dissipé : l'action est perdue, l'emplacement n'est pas dépensé.
  const echecGestuel = ctx.sheet.spellFailureSomatic ?? 0;
  if (echecGestuel > 0 && composantes.includes("S") && !subtil && serverRng.nextInt(100) < echecGestuel) {
    facts.push(`${who} lance ${spell.label}, mais ses gestes trop lents le font échouer (${echecGestuel} % de chances) : l'action est perdue, pas l'emplacement.`);
    return {
      facts,
      detail: { spell: { key: spell.key, label: spell.label, level: spell.level, slot_level: slotLevel, genre: spell.genre, cost: spell.cost }, fizzled: true, ...(ouverture ? { combat_opened_id: ouverture.combatId } : {}) },
      effects: [],
      runtimeBefore,
    };
  }
  // V4-184 : Sanctuaire posé par un PNJ sur sa cible : un sort de dégâts qui la vise (pas une zone) demande d'abord
  // une sauvegarde de Sagesse au personnage ; ratée, le sort est perdu (l'emplacement dépensé, comme l'attaque perdue).
  const degatsVises = hostile && !spell.area && !murVise && (spell.genre !== "save" || mechanics?.hasFormula === true);
  const sanctuaire = degatsVises && target && cibles.length === 1 && params.campaignId ? await sanctuaireContreLePj(supabase, { campaignId: params.campaignId, targetId: target.id, actorName: who, saveBonus: () => ctx.sheet.savingThrows.wis.mod, perte: `le sort (${spell.label}) est perdu, et son emplacement avec` }) : null;
  if (sanctuaire) facts.push(sanctuaire.fait);
  const acBase = ouverture ? ouverture.cibleAc : (target?.ac ?? null);
  const bonusAbri = target ? (abris.get(target.id) ?? 0) : 0;
  const ac = acBase === null ? null : acBase + bonusAbri;
  const abriLu = bonusAbri > 0 ? ` (abri : +${bonusAbri})` : "";

  // V5-32 : les points partent quand le sort part vraiment ; un sort forcé peut encore se briser et se retourner.
  if (enPoints && params.campaignId && params.dejaPaye !== true) {
    const paye = await payerEnPoints(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, nom: spell.label, prix: enPoints.prix, rituel: enPoints.rituel, moteur: MOTEUR_DES_AFFLICTIONS });
    if ("refus" in paye) return { error: paye.refus };
    facts.push(...paye.faits);
    if (!paye.part) {
      return {
        facts,
        detail: { spell: { key: spell.key, label: spell.label, level: spell.level, slot_level: slotLevel, genre: spell.genre, cost: spell.cost }, fizzled: true, ...(ouverture ? { combat_opened_id: ouverture.combatId } : {}) },
        effects: [],
        runtimeBefore,
      };
    }
  }

  // V5-51 : si l'objet qui accorde le sort ne répond pas, l'action du tour est perdue, comme l'usage.
  const objetMuet = ctx.sheet.grantedSpells.find((g) => g.key === spell.key && g.epreuve);
  if (objetMuet) {
    suivi.rate = {
      facts: [...facts, `${objetMuet.label} ne répond pas à ${who} : jet d'activation raté, l'action est perdue.`],
      detail: { spell: { key: spell.key, label: spell.label, level: spell.level, slot_level: slotLevel, genre: spell.genre, cost: spell.cost }, item: objetMuet.label, fizzled: true, ...(ouverture ? { combat_opened_id: ouverture.combatId } : {}) },
      effects: [],
      runtimeBefore,
    };
  }

  // V3.2-219 : un rituel ne dépense aucun emplacement (`free`), et part au niveau du sort.
  // V4-129 : la Surcharge et le lancer gratuit se demandent par la phrase (« je surcharge », « avec un emplacement »).
  const sansConcentration = spell.concentration === true && sansConcentrationDemandee(params.text ?? "") && sansConcentrationPermise({ spellKey: spell.key, aptitudes: ctx.sheet.features.map((f) => f.key), modifiers: ctx.sheet.features.flatMap((f) => f.modifiers ?? []) });
  const castBase: Omit<Parameters<typeof castSpell>[1], "critical"> = {
    entityId: ctx.entityId,
    campaignId: params.campaignId,
    spellKey: spell.key,
    slotLevel,
    actorUserId: params.callerId,
    locale: params.locale,
    ...(rituel || params.dejaPaye || objet || psionique || enPoints ? { free: true } : {}),
    ...(veutEmplacement ? { freeCastMode: "never" as const } : {}),
    ...(surchargeDemandee(params.text ?? "") ? { overchannel: true } : {}),
    // V4-197 (Sorts psychiques) : « en dégâts psychiques » dans la phrase, si une aptitude le permet pour ce sort (castSpell revérifie).
    ...(() => {
      const vers = conversionDansLaPhrase(params.text ?? "", typesDeConversion(ctx.sheet.features, { classLists: spell.listes ?? [], inflige: true }));
      return vers ? { convertirEn: vers } : {};
    })(),
    // V4-134 : Sort ciblé se décide après un raté (plus bas) ; les autres options partent avec le lancer.
    // V4-134 (Compagnon draconique) : « sans concentration » — le dragon reste 1 minute.
    ...(sansConcentration ? { sansConcentration: true } : {}),
    ...(intervention ? { interventionDivine: true } : {}),
    // V4-110 (Maître des ombres) : la lumière à sa place, toutes les sources lues (seulement si le lancer gratuit en dépend).
    lireLumiere: (fiche) => lumiereDuLanceurEnPlace(supabase, { campaignId: params.campaignId, ctx: fiche, locale: params.locale }),
    ...(nommeesMM.some((id) => id !== "seeking") ? { metamagie: { ids: nommeesMM.filter((id): id is MetamagieId => id !== "seeking"), transmuteEn: typeTransmuteDansLaPhrase(params.text ?? "") ?? undefined, souple: true } } : {}),
  };
  if (offrePsi && !psionique) facts.push(offrePsi.moitieDesPv ? `${who} a déjà lancé ${spell.label} en version Illusion depuis son dernier Repos long : il faut un emplacement.` : `${who} n'a plus assez de points de sorcellerie pour ${spell.label} : il faut un emplacement.`);
  if (psionique && params.campaignId && psionique.moitieDesPv) {
    await applyRuntimeStateChange(supabase, { entityId: ctx.entityId, campaignId: params.campaignId, patch: { resources: { [psionique.ressource]: utilisesPsi + prixPsi } }, note: `Version Illusion : ${spell.label}, sans emplacement`, actor: "player", actorUserId: params.callerId });
    facts.push(`${who} lance ${spell.label} en version Illusion, sans emplacement : la créature, spectrale, n'a que la moitié de ses points de vie.`);
  } else if (psionique && params.campaignId) {
    await applyRuntimeStateChange(supabase, { entityId: ctx.entityId, campaignId: params.campaignId, patch: { resources: { [psionique.ressource]: utilisesPsi + prixPsi } }, note: `Sorcellerie psionique : ${spell.label} (${prixPsi} point${prixPsi > 1 ? "s" : ""} de sorcellerie)`, actor: "player", actorUserId: params.callerId });
    facts.push(`${who} lance ${spell.label} par ${prixPsi} point${prixPsi > 1 ? "s" : ""} de sorcellerie, sans emplacement${psionique.sansComposantes ? " ni composante verbale ou somatique" : ""}.`);
  }
  const appuye = sortAppuye(ctx.sheet.halfDamageOnSpellMiss, spell.level);
  const minutes = castingMinutes(spell.castingTime ?? { unit: "action", amount: 1 }, rituel) + (enPoints?.rituel ? enPoints.rituel.heures * 60 : 0);
  if (rituel) facts.push(`${who} lance ${spell.label} en rituel : aucun emplacement, ${minutes} minutes d'incantation.`);
  const detail: Record<string, unknown> = {
    spell: {
      key: spell.key,
      label: spell.label,
      level: spell.level,
      slot_level: slotLevel,
      genre: spell.genre,
      cost: spell.cost,
      ...(spell.area ? { area: spell.area } : {}),
      // V3.2-219 : le temps d'incantation fait avancer l'horloge (une minute pour Réparation, une heure pour Appel de familier).
      ...(minutes > 0 ? { minutes } : {}),
      ...(rituel ? { ritual: true } : {}),
    },
    ...(ouverture ? { combat_opened_id: ouverture.combatId } : {}),
    ...(objet ? { item: objet.sort.itemLabel } : {}),
    // V5-41 : joués une fois le tour écrit au journal (`reprendreLeRound`, `poigneesDuTour`).
    ...(poignees.retour ? { rewind: poignees.retour } : {}),
    ...(desastre ? { disaster: desastre } : {}),
  };
  let sacChange = false;

  let cast: Awaited<ReturnType<typeof castSpell>>;
  let zoneForcee: CastSoloSpellResult["zoneForcee"];
  // V4-113 : les zones changées sans plan (poussée, téléportation), que la boucle de tour reporte dans la scène.
  const zonesForcees: Record<string, ZoneDeCombat> = {};
  if (murVise) {
    // V4-181 : ni jet ni dégâts, le sort agit sur le mur (Bourrasque sur la couche orange, Dissipation de la magie sur la violette).
    cast = await castSpell(supabase, { ...castBase, critical: false, rollDamage: false });
    if ("error" in cast) return { error: spellError(cast.error) };
    facts.push(`${who} lance ${spell.label} sur ${murVise.label}.`, await murVise.jouer());
    detail.wall = { target: target?.id ?? null };
  } else if (desastre && !target) {
    // V5-41 : le sort tombe sur la ville, sans personne nommé ni présent : ni jet ni dégâts, la ville le subit.
    cast = await castSpell(supabase, { ...castBase, critical: false, rollDamage: false });
    if ("error" in cast) return { error: spellError(cast.error) };
    facts.push(`${who} lance ${spell.label} sur ${desastre.ville}.`);
  } else if (sanctuaire?.perdue) {
    // V4-195 (Sanctuaire) : ni jet ni dégâts ; le sort est lancé (et payé) sans atteindre sa cible.
    cast = await castSpell(supabase, { ...castBase, critical: false, rollDamage: false });
    if ("error" in cast) return { error: spellError(cast.error) };
    detail.sanctuary = { target: target?.id ?? null, lost: true };
  } else if (spell.genre === "attack") {
    // V3.2-213 : l'énergie se choisit au lancer (Orbe chromatique) — nommée par le joueur, sinon choisie au mieux par le moteur.
    const choix = premierEffet?.summary.damageTypeChoices;
    const energie = choix && target ? chooseDamageType(choix, params.text ?? "", await knownDefensesOf(supabase, target)) : null;
    const typeDegats = energie?.type ?? premierEffet?.summary.damageType;
    if (energie) facts.push(`${spell.label} : énergie ${DAMAGE_TYPE_FR[energie.type] ?? energie.type}${energie.by === "engine" ? " (choisie par le moteur, faute d'énergie nommée)" : ""}.`);
    // V4-173 : Chasseur précis, l'Avantage contre la proie marquée vaut aussi pour une attaque de sort.
    const faitsDeLaCible = await marquesDeLaCibleSolo(supabase, { ctx, targetId: target?.id ?? null });
    const lancerLAttaque = () => rollSpellAttack(supabase, { entityId: ctx.entityId, campaignId: params.campaignId, spellKey: spell.key, advantage: choice.advantage, locale: params.locale, ...(faitsDeLaCible ? { faits: faitsDeLaCible } : {}), ...(objet ? { depuisObjet: { ...(objet.attackBonus !== undefined ? { attackBonus: objet.attackBonus } : {}) } } : {}) });
    const rolled = await lancerLAttaque();
    if ("error" in rolled) return { error: spellError(rolled.error) };
    let attack = rolled.attack;
    let verdict = attackVerdict(attack, ac);
    // V4-134 (Sort ciblé) : nommé par la phrase, il ne se paie qu'après un raté ; le nouveau jet s'impose.
    if (verdict === "miss" && nommeesMM.includes("seeking")) {
      facts.push(`${who} rate (${attack.total}) et relance l'attaque par Sort ciblé.`);
      const relance = await lancerLAttaque();
      if ("error" in relance) return { error: spellError(relance.error) };
      attack = relance.attack;
      verdict = attackVerdict(attack, ac);
      castBase.metamagie = { ids: [...(castBase.metamagie?.ids ?? []), "seeking"], transmuteEn: castBase.metamagie?.transmuteEn, souple: true };
    }
    // V4-184 : Détourner l'attaque (chef gobelin) : touché, il fait passer un allié à sa place ; le jet est relu contre sa CA.
    let visee = target;
    let acVise = ac;
    if (verdict === "hit" && target && params.campaignId && combatDuSort && !spell.area) {
      const detour = await detournerLAttaque(supabase, { campaignId: params.campaignId, callerId: params.callerId, targetId: target.id });
      if (detour) {
        facts.push(detour.fait);
        visee = { id: `participant:${detour.cible.id}`, label: detour.cible.label, ac: detour.cible.ac, hpCurrent: detour.cible.hp_current, source: "combat" };
        acVise = detour.cible.ac;
        verdict = attackVerdict(attack, acVise);
        detail.redirected_target = { id: visee.id, label: visee.label };
      }
    }
    // V4-129 (Sort mineur appuyé) : un sort mineur raté inflige la moitié de ses dégâts ; ils se lancent donc aussi.
    // V4-120 : sur une touche, la cible passe par l'exécuteur — ce que la fiche impose à la touche (un état, un effet qui dure,
    // une sauvegarde) s'applique avec les dégâts. Sa CA, et ses sauvegardes si la touche en demande.
    let cibleTouchee: { id: string; etat: TriggerActorState } | null = null;
    let elansTouche: Awaited<ReturnType<typeof elansPourLesCibles>> = null;
    if (verdict === "hit" && visee) {
      const numbers: Record<string, number> = acVise !== null ? { ac: acVise } : {};
      const saveOutcomes: Partial<Record<string, "fail" | "advantage" | "disadvantage">> = {};
      let legendaire: number | undefined;
      for (const a of premierEffet?.savesOnHit ?? []) {
        const lu = await saveBonusOf(supabase, { target: visee, ability: a, campaignId: params.campaignId, worldId: params.worldId, locale: params.locale, source: { sort: true, etats: premierEffet?.summary.conditions ?? [] } });
        numbers[`save.${a}`] = lu.bonus;
        if (lu.selonEtats) saveOutcomes[a] = lu.selonEtats;
        legendaire ??= lu.legendaire;
      }
      // V4-184 : l'Élan d'ingéniosité d'un sphinx proche de son camp, seulement si la touche demande une sauvegarde.
      elansTouche = (premierEffet?.savesOnHit ?? []).length > 0 ? await elansPourLesCibles(supabase, { campaignId: params.campaignId, cibles: [visee.id] }) : null;
      const elan = elansTouche?.parCible.get(visee.id);
      cibleTouchee = { id: visee.id, etat: { conditions: [], features: [], numbers, ...(Object.keys(saveOutcomes).length > 0 ? { saveOutcomes } : {}), ...(legendaire !== undefined ? { legendaryResistance: legendaire } : {}), ...(elan ? { ingenuity: elan } : {}) } };
    }
    cast = await castSpell(supabase, {
      ...castBase,
      critical: attack.isCritical,
      rollDamage: verdict === "hit" || (appuye && verdict === "miss"),
      ...(energie ? { damageType: energie.type } : {}),
      ...(premierEffet?.eclats ? { sansEclats: true } : {}),
      ...(cibleTouchee ? { jeu: { casterId: ctx.entityId, ...(saveDc !== undefined ? { saveDc } : {}), cibles: [cibleTouchee] } } : {}),
    });
    if ("error" in cast) return { error: spellError(cast.error) };
    if (cibleTouchee && visee) {
      // Les dégâts partent par `detail.damage`, comme une arme ; le reste de la touche part ici.
      const resolus = cast.jeu?.effects ?? [];
      const etats = [...resolus.flatMap((e) => (e.action === "apply_condition" && e.who === visee.id ? [e.key] : [])), ...(cast.jeu?.applied ?? []).filter((a) => a.bearer === visee.id).flatMap((a) => a.conditions)];
      for (const jet of resolus) if (jet.action === "saving_throw" && !jet.legendary_resistance) facts.push(`${visee.label} : sauvegarde de ${ABILITY_LABELS[abilityKey(jet.ability) ?? "con"]} ${jet.automatic ? "ratée d'office (ses états)" : jet.passed ? "réussie" : "ratée"}.`);
      // V4-115 (F3) : la Résistance légendaire employée, décomptée sur sa ligne (le personnage solo administre son monde).
      facts.push(...(await decompterResistancesLegendaires(supabase, { resolus, ecrire: ecrireUsages(supabase, params.callerId), peutEcrire: true, note: spell.label })));
      facts.push(...(await depenserLesElans(supabase, { elans: elansTouche, resolus, ecrire: ecrireUsages(supabase, params.callerId), callerId: params.callerId, labels: new Map([[visee.id, visee.label]]) })));
      for (const key of new Set(etats)) effects.push({ action: "apply_condition", who: visee.id, key });
      if (etats.length > 0) {
        const definitions = await definitionsDEtatsDeLaCampagne(supabase, params.campaignId);
        facts.push(`${visee.label} : ${[...new Set(etats)].map((k) => nomDEtat(k, definitions)).join(", ")} (${spell.label}).`);
      }
      const repete = (cast.jeu?.applied ?? []).find((a) => a.repeatSave)?.repeatSave;
      if (spell.concentration && etats.length > 0 && params.campaignId) {
        await holdByConcentration(supabase, { campaignId: params.campaignId, casterEntityId: ctx.entityId, spell, conditions: [...new Set(etats)], bearers: [visee.id], round: running?.round ?? null, repeatSave: repete ? { ability: abilityKey(repete.ability) ?? "con", dc: repete.dc } : null });
      }
    }
    const crit = attack.isCritical ? " — critique" : attack.isCriticalFail ? " — échec critique" : "";
    const ligneDuSort =
      `${who} lance ${spell.label}${sur} : ${attack.total} (dé : ${attack.trace[0]?.value ?? attack.total})${advantageLabel(choice.advantage)}` +
      (acVise === null ? "" : ` contre CA ${acVise}${abriLu} — ${verdict === "hit" ? "touché" : "raté"}`) +
      `${crit}.`;
    facts.push(
      verdict === null || acVise === null || !target
        ? ligneDuSort
        : dire({ sorte: "coup", texte: ligneDuSort, acteur: ref(ctx.entityId, who, { estLePersonnage: true }), cible: ref(target.id, target.label), moyen: { cle: typeDegats?.toLowerCase() ?? "", nom: spell.label }, issue: verdict !== "hit" ? (attack.isCriticalFail ? "fumble" : "echec") : attack.isCritical ? "critique" : "reussite", mesures: { total: attack.total, dd: acVise }, circonstances: ["sort"] })
    );
    detail.attack = { expression: attack.expression, total: attack.total, critical: attack.isCritical, critical_fail: attack.isCriticalFail, trace: attack.trace };
    detail.ac = acVise;
    detail.verdict = verdict;
    // V4-195 (Couteau de glace) : touché ou raté, l'éclat explose ; la cible et ses voisines lues sur le plan sauvegardent.
    if (premierEffet?.eclats && visee && saveDc !== undefined) {
      const eclats = await eclatsDuSortSolo(supabase, { ctx, who, spellKey: spell.key, spellLabel: spell.label, eclats: premierEffet.eclats, target: visee, campaignId: params.campaignId, worldId: params.worldId, locale: params.locale, presents: params.presents ?? [], saveDc, slotLevel });
      facts.push(...eclats.facts);
      effects.push(...eclats.effects);
      detail.splash = eclats.detail;
    }
    const moitie = verdict === "miss" && cast.damage ? degatsSortMineurAppuye({ actif: appuye, niveauDuSort: spell.level, degats: cast.damage.total }) : null;
    if (moitie !== null && cast.damage) {
      facts.push(`Sort mineur appuyé : ${visee?.label ?? "la cible"} subit quand même ${moitie} dégâts (la moitié), sans autre effet.`);
      detail.damage = { expression: cast.damage.expression, total: moitie, trace: cast.damage.trace, ...(typeDegats ? { damage_type: typeDegats } : {}) };
    }
    if (verdict === "hit" && cast.damage) {
      facts.push(`Dégâts sur ${visee?.label ?? "la cible"} : ${cast.damage.total}.`);
      // V3.2-213 : le type part avec les dégâts — résistances et immunités de la cible s'appliquent (`adjustDamage`).
      detail.damage = { expression: cast.damage.expression, total: cast.damage.total, trace: cast.damage.trace, ...(typeDegats ? { damage_type: typeDegats } : {}) };
      // V4-136 (Décharge répulsive) : le sort désigné repousse de 3 m une cible de taille G ou moins (taille vérifiée par `pousser`).
      if (visee?.source === "combat" && params.campaignId && repousseParDecharge(ctx.characterData?.choices ?? {}, spell.key, undefined) > 0) {
        const tour = await lireTourDuPj(supabase, { campaignId: params.campaignId, entityId: ctx.entityId });
        if (tour) {
          const poussee = await pousser(supabase, { campaignId: params.campaignId, attaquantId: tour.ligne.id, cibleId: visee.id, metres: 3 });
          facts.push(...poussee.facts.map((f) => f.replace(/^Poussée/, "Décharge répulsive")));
          if (poussee.zone) zoneForcee = poussee.zone;
        }
      }
      if (premierEffet?.leap && visee) {
        const rebonds = await leapSpell(supabase, {
          ctx,
          spell,
          slotLevel,
          campaignId: params.campaignId,
          castBase,
          advantage: choice.advantage,
          firstDamageTrace: cast.damage.trace,
          firstTarget: visee,
          named: cibles.slice(1),
          extraNamed: (params.targets ?? []).filter((t) => t.id !== visee.id),
          damageType: typeDegats,
          rangeM: premierEffet.leap.range_m,
        });
        facts.push(...rebonds.facts);
        effects.push(...rebonds.effects);
        if (rebonds.detail.length > 0) detail.leaps = rebonds.detail;
      }
    }
  } else if (spell.genre === "save" && target && saveAbility && saveDc !== undefined) {
    const zone = cibles.length > 1;
    // V4-129 (Façonneur de sorts) : les présents que la phrase épargne réussissent d'office, sans dégâts.
    const epargnes = new Set(
      protegesFaconneur({
        actif: ctx.sheet.features.some((f) => f.key === SCULPT_SPELLS),
        ecole: spell.school,
        niveauDuSort: slotLevel,
        choisies: epargnesDansLaPhrase(params.text ?? "", cibles.map((c) => c.label)).flatMap((nom) => cibles.filter((c) => c.label === nom).map((c) => c.id)),
      })
    );
    // V4-134 (Sort prudent) : les créatures nommées que l'option protégerait, si `castSpell` la paie.
    const prudentsVoulus = !(castBase.metamagie?.ids ?? []).includes("careful") ? [] : protegesPrudent(epargnesDansLaPhrase(params.text ?? "", cibles.map((c) => c.label)).flatMap((nom) => cibles.filter((c) => c.label === nom).map((c) => c.id)).filter((id) => !epargnes.has(id)), ctx.sheet.abilities.cha.mod);
    const conditionsDuSort = mechanics?.target?.immune_conditions_block ?? [];
    // V4-195 (Motif hypnotique, « si elle voit le motif ») : qui porte un état que le sort exclut (Aveuglé) n'est pas pris.
    const horsDuSort = await ciblesHorsDuFiltre(supabase, { filtre: mechanics?.target ?? null, cibles, casterEntityId: ctx.entityId, etatsDuLanceur: [...etatsDe(runtimeBefore), ...ctx.activeEffects.flatMap((e) => e.conditions)], combatId: running?.id ?? null });
    if (horsDuSort.size > 0) facts.push(`${spell.label} ne prend pas ${listeFr(cibles.filter((c) => horsDuSort.has(c.id)).map((c) => c.label))} : ${horsDuSort.size > 1 ? "ces créatures ne peuvent" : "elle ne peut"} pas le voir.`);
    // V4-120 : chaque cible avec ses nombres (sa sauvegarde, l'abri) et ce que ses états font à son jet ; l'exécuteur lance le reste.
    const indices = new Map<string, string | null>();
    const lues: { id: string; bonus: number; selonEtats: "fail" | "advantage" | "disadvantage" | null; legendaire?: number }[] = [];
    for (const cible of cibles) {
      if (epargnes.has(cible.id) || horsDuSort.has(cible.id)) continue;
      const lu =
        cible.id === ctx.entityId
          ? { bonus: ctx.sheet.savingThrows[saveAbility].mod, hint: null, selonEtats: null }
          : await saveBonusOf(supabase, { target: cible, ability: saveAbility, campaignId: params.campaignId, worldId: params.worldId, locale: params.locale, source: { sort: true, etats: conditionsDuSort } });
      indices.set(cible.id, lu.hint);
      lues.push({ id: cible.id, bonus: lu.bonus + (abris.get(cible.id) ?? 0), selonEtats: lu.selonEtats, ...("legendaire" in lu && lu.legendaire !== undefined ? { legendaire: lu.legendaire } : {}) });
    }
    // V4-197 : Embuscade magique (désavantage) et Mante de majesté (échec d'office), lus au lancer.
    const imposees = await issuesImposeesEnSolo(supabase, { ctx, campaignId: params.campaignId, combatId: running?.id ?? null, spellKey: spell.key, cibles: lues.map((l) => l.id) });
    // V4-184 : l'Élan d'ingéniosité d'un sphinx proche, pour les cibles de son camp.
    const elans = await elansPourLesCibles(supabase, { campaignId: params.campaignId, cibles: lues.map((l) => l.id) });
    // V4-180 : les cibles combattues par le camp du lanceur : en combat, celles qui ont une ligne de combat (hors le lanceur).
    // V4-195 (Discours captivant) : celles-là réussissent d'office.
    const siCombattue = mechanics?.save?.successIfFighting ? ("success" as const) : ("advantage" as const);
    const combattues = new Set((mechanics?.save?.advantageIfFighting || mechanics?.save?.successIfFighting) && combatDuSort ? cibles.filter((c) => c.id !== ctx.entityId && c.source === "combat").map((c) => c.id) : []);
    // V4-247 (Amis) : la cible qui porte encore le souvenir du sort, posé par ce lanceur, réussit d'office.
    // Coût (QUOTAS) : une lecture des effets des cibles, seulement pour un sort qui le demande.
    const souvenu = mechanics?.save?.successIfBears;
    const seSouviennent = souvenu && params.campaignId
      ? ciblesQuiSeSouviennent(
          (await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: lues.map((l) => l.id), participantIds: lues.map((l) => l.id) })).flatMap((r) => {
            const porteur = r.entity_id ?? r.combat_participant_id;
            const e = porteur ? effectFromRow(r, porteur) : null;
            return e ? [{ bearer: e.bearer, effectId: e.effectId, source: e.source }] : [];
          }),
          { effectId: souvenu, lanceur: ctx.entityId, cibles: lues.map((l) => l.id) },
        )
      : new Set<string>();
    // V4-134 (Sort intensifié) : la première cible jouée fait son jet avec le désavantage ; Sort prudent : les protégées ne jouent pas.
    let intensifiee: string | null = null;
    const ciblesDuJeu = (payee: readonly MetamagieId[]) => {
      const jouees = lues.filter((l) => !(payee.includes("careful") && prudentsVoulus.includes(l.id)));
      intensifiee = payee.includes("heightened") ? (jouees[0]?.id ?? null) : null;
      return jouees.map((l) => {
        const imposee = imposees.get(l.id);
        const selon = imposee === "fail" ? "fail" : imposee === "disadvantage" ? avecDesavantage(l.selonEtats) : l.selonEtats;
        const issueLue = l.id === intensifiee ? avecDesavantage(selon) : selon;
        // V4-180 (Domination) : en combat, la cible que le camp du lanceur combat fait son jet avec l'Avantage.
        const issue = seSouviennent.has(l.id) ? "success" : combattues.has(l.id) ? issueSiCombattue(issueLue === "normal" ? null : issueLue, siCombattue) : issueLue;
        const etat: TriggerActorState = {
          conditions: [],
          features: [],
          numbers: { [`save.${saveAbility}`]: l.bonus },
          ...(issue && issue !== "normal" ? { saveOutcomes: { [saveAbility]: issue } } : {}),
          ...(l.legendaire !== undefined ? { legendaryResistance: l.legendaire } : {}),
          ...(elans?.parCible.get(l.id) ? { ingenuity: elans.parCible.get(l.id)! } : {}),
        };
        return { id: l.id, etat };
      });
    };
    // V4-114 (C18) : l'ordre nommé dans la phrase choisit la variante (Injonction : « Fuis ! ») ; aucun nommé, l'ordre de base.
    const ordres = mechanics?.orders ?? [];
    const ordreNomme = ordres.length > 0 ? ordreDansLaPhrase(params.text ?? "", ordres.map((o) => o.order)) : null;
    const ordreChoisi = ordres.find((o) => o.order === ordreNomme) ?? ordres.find((o) => o.variant === null) ?? null;
    // V4-195 : sans ordre, la variante que la phrase nomme (Cécité ou Surdité, la caractéristique de Malédiction) ; aucune, l'effet de base.
    const varianteLue = ordres.length === 0 ? (premierEffet?.varianteNommee(params.text ?? "") ?? null) : null;
    const varianteDuJet = ordreChoisi?.variant ?? varianteLue?.id ?? null;
    cast = await castSpell(supabase, { ...castBase, critical: false, ...(varianteDuJet ? { variant: varianteDuJet } : {}), jeu: { casterId: ctx.entityId, saveDc, cibles: ciblesDuJeu, ...(repartitionDite ? { repartition: repartitionDite } : {}) } });
    if ("error" in cast) return { error: spellError(cast.error) };
    const resolus = cast.jeu?.effects ?? [];
    const poses = cast.jeu?.applied ?? [];
    if (varianteLue) facts.push(`${spell.label} : ${varianteLue.label}, comme la phrase le demande.`);
    if (ordreChoisi && ordres.length > 1) facts.push(`${spell.label} : ordre « ${ORDRE_FR[ordreChoisi.order]} »${ordreNomme ? "" : " (la phrase n'en nomme aucun : celui de base)"}.`);
    // V4-115 (F3) : les Résistances légendaires employées, décomptées sur leur ligne.
    facts.push(...(await decompterResistancesLegendaires(supabase, { resolus, ecrire: ecrireUsages(supabase, params.callerId), peutEcrire: true, note: spell.label })));
    facts.push(...(await depenserLesElans(supabase, { elans, resolus, ecrire: ecrireUsages(supabase, params.callerId), callerId: params.callerId, labels: new Map(cibles.map((c) => [c.id, c.label])) })));
    // Les dégâts se lancent une fois ; chaque cible fait sa propre sauvegarde (règles 2024).
    facts.push(`${who} lance ${spell.label}${sur} : sauvegarde de ${ABILITY_LABELS[saveAbility]} DD ${saveDc}.`);
    if (epargnes.size > 0) facts.push(`Façonneur de sorts : ${listeFr(cibles.filter((c) => epargnes.has(c.id)).map((c) => c.label))} ${epargnes.size > 1 ? "sont épargnés" : "est épargné"} (sauvegarde réussie d'office, aucun dégât).`);
    const prudents = cast.metamagie?.ids.includes("careful") ? prudentsVoulus : [];
    for (const id of prudents) epargnes.add(id);
    if (prudents.length > 0) facts.push(`Sort prudent : ${listeFr(cibles.filter((c) => prudents.includes(c.id)).map((c) => c.label))} réussi${prudents.length > 1 ? "ssent" : "t"} d'office sa sauvegarde.`);
    const issues: { id: string; label: string; passed: boolean; damage: number }[] = [];
    const tenus: { id: string; conditions: string[]; modifiers: ActiveDurableEffect["modifiers"] }[] = [];
    for (const cible of cibles) {
      if (epargnes.has(cible.id)) {
        issues.push({ id: cible.id, label: cible.label, passed: true, damage: 0 });
        continue;
      }
      const jet = resolus.find((e): e is Extract<ResolvedEffect, { action: "saving_throw" }> => e.action === "saving_throw" && e.who === cible.id);
      if (!jet) {
        // L'exécuteur n'a pas pu jouer cette cible (fiche du sort illisible) : on le dit, on n'invente rien.
        facts.push(`${cible.label} : sauvegarde non jouée par le moteur.`);
        issues.push({ id: cible.id, label: cible.label, passed: true, damage: 0 });
        continue;
      }
      if (cible.id === intensifiee) facts.push(`Sort intensifié : ${cible.label} fait sa sauvegarde avec le désavantage.`);
      const imposee = imposees.get(cible.id);
      if (imposee) facts.push(imposee === "fail" ? `${cible.label} rate d'office sa sauvegarde contre ${spell.label} (aptitude de ${who}).` : `${cible.label} fait sa sauvegarde avec le désavantage : ${who} n'est pas vu·e au lancer.`);
      const plein = resolus.reduce((n, e) => n + (e.action === "deal_damage" && e.who === cible.id ? Math.max(0, e.amount) : 0), 0);
      // V4-129 (Sort mineur appuyé) : une sauvegarde réussie contre un sort mineur coûte quand même la moitié.
      const appuyee = jet.passed && cast.damage && plein === 0 ? degatsSortMineurAppuye({ actif: appuye, niveauDuSort: spell.level, degats: cast.damage.total }) : null;
      const amount = appuyee ?? plein;
      if (appuyee !== null) facts.push(`Sort mineur appuyé : ${cible.label} subit quand même la moitié des dégâts.`);
      const abriDex = abris.get(cible.id) ?? 0;
      // ADR 0118 §5 : ni le dé ni le total de la cible — ils trahiraient sa fiche. Le DD et l'issue suffisent au récit.
      const ligneDeLaCible =
        `${cible.label} : sauvegarde ${jet.automatic ? (!jet.passed ? "ratée d'office (ses états)" : jet.legendary_resistance ? "réussie (Résistance légendaire)" : "réussie d'office (cible combattue)") : jet.passed ? "réussie" : "ratée"}${abriDex > 0 && !jet.automatic ? ` (abri : +${abriDex})` : ""}` +
        (cast.damage ? (amount > 0 ? `, ${amount} dégâts.` : `, aucun dégât.`) : ".");
      facts.push(dire({ sorte: "sauvegarde_au_sort", texte: ligneDeLaCible, acteur: ref(ctx.entityId, who, { estLePersonnage: true }), cible: ref(cible.id, cible.label), moyen: { cle: "", nom: spell.label }, issue: jet.passed ? "reussite" : "echec", ...(amount > 0 ? { mesures: { degats: amount } } : {}) }));
      const hint = indices.get(cible.id);
      if (hint) facts.push(hint);
      issues.push({ id: cible.id, label: cible.label, passed: jet.passed, damage: amount });
      // V4-195 (Malédiction) : les dés en plus sur cette cible-ci (1d8 nécrotiques sur la victime du lanceur), lancés à part.
      if (amount > 0) {
        const enPlus = await desEnPlusSurLaCible(supabase, ctx, cible);
        effects.push(...enPlus.effects);
        facts.push(...enPlus.facts);
      }
      // Une seule cible : ses dégâts passent par `detail.damage`, comme une arme ; une zone en pose un par cible.
      if (zone && amount > 0) effects.push({ action: "deal_damage", who: cible.id, amount });
      // Les états que la branche ratée impose : posés directement, ou portés par un effet qui dure du sort.
      const etats = [
        ...resolus.flatMap((e) => (e.action === "apply_condition" && e.who === cible.id ? [e.key] : [])),
        ...poses.filter((a) => a.bearer === cible.id).flatMap((a) => a.conditions),
      ];
      for (const key of new Set(etats)) effects.push({ action: "apply_condition", who: cible.id, key });
      // V5-41 : un sort composé pose aussi ce que l'effet change (ralentir, affaiblir, figer), pas seulement ses états.
      const changes = enPoints ? poses.filter((a) => a.bearer === cible.id).flatMap((a) => a.modifiers) : [];
      if (etats.length > 0 || changes.length > 0) tenus.push({ id: cible.id, conditions: [...new Set(etats)], modifiers: changes });
      // V4-113 (C11) : repoussée ou attirée sur un échec (Vague tonnante), depuis le lanceur, sans attaque d'opportunité.
      if (!jet.passed && mechanics?.push && params.campaignId) {
        const scene = await getSceneState(supabase, params.campaignId);
        const force = await pousserUnPresent(supabase, { scene, sourceEntityId: ctx.entityId, cibleId: cible.id, cibleNom: cible.label, sourceNom: who, metres: mechanics.push.metres, sens: sensDe(mechanics.push.direction) });
        if (force.fait) facts.push(force.fait);
        if (force.zone) zonesForcees[force.zone.entityId] = force.zone.zone;
      }
      // V4-195 (Murmures dissonants) : ratée, la cible encore debout joue aussitôt sa Réaction, si elle l'a, pour
      // s'éloigner du lanceur de toute sa Vitesse (le moteur la tire en ligne droite, comme une poussée).
      if (!jet.passed && spell.key === MURMURES_DISSONANTS && params.campaignId && running && cible.id.startsWith("participant:")) {
        const ligne = (await listCombatParticipants(supabase, running.id)).find((l) => `participant:${l.id}` === cible.id);
        const debout = ligne && (ligne.hp_current ?? 0) - amount > 0 && empecheDAgir(Array.isArray(ligne.conditions) ? ligne.conditions.filter((c): c is string => typeof c === "string") : []) === null;
        if (ligne && debout && (await depenserReactionPour(supabase, { campaignId: params.campaignId, participantId: ligne.id, callerIsGm: true }))) {
          const [bloc] = ligne.entity_id ? await listBlocksByTypeForEntities(supabase, [ligne.entity_id], "statblock") : [];
          const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
          const metres = speedInMetres(fiche?.success ? fiche.data.speed : "");
          const scene = await getSceneState(supabase, params.campaignId);
          const fuite = await pousserUnPresent(supabase, { scene, sourceEntityId: ctx.entityId, cibleId: cible.id, cibleNom: cible.label, sourceNom: who, metres, sens: "eloigner", fuite: `de ${who}, par sa Réaction (${spell.label})` });
          if (fuite.fait) facts.push(fuite.fait);
          if (fuite.zone) zonesForcees[fuite.zone.entityId] = fuite.zone.zone;
        } else if (ligne && debout) facts.push(`${cible.label} n'a plus de Réaction : pas de fuite.`);
      }
    }
    // V5-40 : les pensées lues et le souvenir effacé, chez qui a raté sa sauvegarde ; joués une fois le tour écrit (`espritDuTour`).
    const esprits = espritsTouches(resolus, (id) => cibles.find((c) => c.id === id)?.label ?? id);
    if (esprits.length > 0) detail.esprit = esprits;
    // V5-41 : les années de qui a raté la sienne (`poigneesDuTour`).
    const vieillis = anneesSubies(resolus, (id) => cibles.find((c) => c.id === id)?.label ?? id);
    if (vieillis.length > 0) detail.age = vieillis;
    // V4-114 (C18) : l'ordre imposé (Injonction, Suggestion, Confusion) est un effet posé sur la ligne de combat du porteur,
    // que le tour des PNJ lit avant son but de combat. Hors combat, il n'y a pas de tour à prendre : le récit le raconte.
    const conduites = poses.filter((a) => a.conduct);
    if (conduites.length > 0 && params.campaignId) {
      const lignesDuCombat = running ? await listCombatParticipants(supabase, running.id) : [];
      for (const a of conduites) {
        const ligne = lignesDuCombat.find((l) => `participant:${l.id}` === a.bearer || (l.entity_id !== null && (a.bearer === `entity:${l.entity_id}` || a.bearer === l.entity_id)));
        const nom = cibles.find((c) => c.id === a.bearer)?.label ?? a.bearer;
        if (!ligne) {
          facts.push(`${nom} est sous ${spell.label} : hors combat, le récit dit ce qu'il fait de l'ordre.`);
          continue;
        }
        const row = effectToRow({ ...a, bearer: `participant:${ligne.id}`, label: spell.label, untilTurnEnd: a.untilTurnEnd ? { ...a.untilTurnEnd, actor: `participant:${ligne.id}` } : null }, spell.key);
        await insertFeatureEffect(supabase, { campaignId: params.campaignId, bearer: { participantId: ligne.id }, label: spell.label, sourceKey: row.source_key, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
        facts.push(a.conduct?.table ? `${nom} est sous ${spell.label} : son comportement se tire au d${a.conduct.table.die} au début de chacun de ses tours.` : a.untilTurnEnd ? `${nom} suivra l'ordre à son prochain tour.` : `${nom} suit l'ordre tant que dure le sort.`);
      }
    }
    const [seule] = issues;
    if (!zone && seule) {
      detail.save = { ability: saveAbility, dc: saveDc, passed: seule.passed };
      if (cast.damage && seule.damage > 0) detail.damage = { expression: cast.damage.expression, total: seule.damage, trace: cast.damage.trace };
    } else {
      detail.save = { ability: saveAbility, dc: saveDc };
      detail.targets = issues;
      if (cast.damage) detail.damage_rolled = { expression: cast.damage.expression, total: cast.damage.total, trace: cast.damage.trace };
    }
    // V3.2-97 : un état tenu par la concentration part avec elle (ADR 0060 §3) ; `castSpell` vient de poser la nouvelle.
    // V3.2-118 : la sauvegarde répétée, figée à la pose par l'exécuteur (DD du lanceur).
    const repete = poses.find((a) => a.repeatSave)?.repeatSave;
    if ((spell.concentration || enPoints) && tenus.length > 0 && params.campaignId) {
      const conditions = [...new Set(tenus.flatMap((t) => t.conditions))];
      await holdByConcentration(supabase, { campaignId: params.campaignId, casterEntityId: ctx.entityId, spell, conditions, bearers: tenus.map((t) => t.id), modifiers: new Map(tenus.map((t) => [t.id, t.modifiers])), concentration: spell.concentration === true, round: running?.round ?? null, repeatSave: repete ? { ability: abilityKey(repete.ability) ?? saveAbility, dc: repete.dc } : null });
    }
  } else if (spell.genre === "threshold" || (spell.genre === "heal" && (await summaryOf(supabase, ctx.rulesetId, spell.key))?.summary.healFull === true)) {
    // V4-151 : les mots de pouvoir — ni attaque ni sauvegarde ; l'exécuteur lit les PV de chaque cible et suit sa branche
    // (mort, 12d12, Étourdi, Vitesse 0, tous les PV rendus). Les PV viennent des lignes de combat, jamais d'une estimation.
    const combatId = ouverture?.combatId ?? running?.id ?? null;
    const lignes = combatId ? await listCombatParticipants(supabase, combatId) : [];
    const ligneDe = (id: string) =>
      lignes.find((l) => `participant:${l.id}` === id || (l.entity_id !== null && (id === `entity:${l.entity_id}` || id === l.entity_id)));
    const visees = cibles.length > 0 ? [...cibles] : [soiMeme];
    // La seconde cible du Verbe : à 3 m au plus de la première, mesurés sur le plan quand les deux y sont posées.
    if (verbe && visees.length > 1) {
      const [a, b] = [ligneDe(visees[0]!.id), ligneDe(visees[1]!.id)];
      const d = a && b && a.pos_x !== null && a.pos_y !== null && b.pos_x !== null && b.pos_y !== null ? Math.hypot(Number(a.pos_x) - Number(b.pos_x), Number(a.pos_y) - Number(b.pos_y)) : null;
      if (!secondeCibleAPortee(d)) {
        facts.push(`Verbe de la création : ${visees[1]!.label} est à plus de ${PORTEE_DE_LA_SECONDE_CIBLE_M} m de ${visees[0]!.label}, le mot ne l'atteint pas.`);
        visees.splice(1);
      } else {
        facts.push(`Verbe de la création : ${spell.label} vise aussi ${visees[1]!.label}.`);
      }
    }
    const pvDe = (c: IntentTargetDetail): Record<string, number> => {
      const l = ligneDe(c.id);
      if (l && l.hp_current !== null && l.hp_max !== null) return { "hp.current": l.hp_current, "hp.max": l.hp_max, "hp.temp": l.temp_hp };
      const soi = c.id === ctx.entityId && runtimeBefore ? zRuntimeState.safeParse(runtimeBefore) : null;
      if (soi?.success) return { "hp.current": soi.data.hp.current, "hp.max": ctx.sheet.hitPoints.max, "hp.temp": soi.data.hp.temp };
      return {};
    };
    cast = await castSpell(supabase, {
      ...castBase,
      critical: false,
      jeu: { casterId: ctx.entityId, ...(saveDc !== undefined ? { saveDc } : {}), cibles: visees.map((c) => ({ id: c.id, etat: { conditions: [], features: [], numbers: pvDe(c) } })) },
    });
    if ("error" in cast) return { error: spellError(cast.error) };
    const resolus = cast.jeu?.effects ?? [];
    facts.push(`${who} prononce ${spell.label} sur ${listeFr(visees.map((c) => c.label))}.`);
    for (const c of visees) {
      const seuil = resolus.find((e): e is Extract<ResolvedEffect, { action: "hp_threshold" }> => e.action === "hp_threshold" && e.who === c.id);
      if (seuil && seuil.under === null) facts.push(`${c.label} : points de vie inconnus du moteur, le mot n'est pas tranché.`);
      // V4-195 : une branche vide (Stabilisation sur une cible qui a encore des PV) : le sort est sans effet, et le moteur le dit.
      else if (seuil && !resolus.some((e) => e !== seuil && "who" in e && e.who === c.id) && !(cast.jeu?.applied ?? []).some((a) => a.bearer === c.id)) facts.push(`${c.label} : sans effet (${seuil.hp} PV).`);
      for (const e of resolus) {
        if (!("who" in e) || e.who !== c.id) continue;
        if (e.action === "deal_damage" && e.lethal) facts.push(`${c.label} meurt.`);
        else if (e.action === "deal_damage") facts.push(`${c.label} subit ${e.amount} dégâts ${e.damage_type ? (DAMAGE_TYPE_FR[e.damage_type] ?? e.damage_type) : ""}.`.replace(" .", "."));
        else if (e.action === "heal") facts.push(`${c.label} regagne ${e.amount} points de vie (tous).`);
        // V4-195 (Stabilisation) : la cible à 0 PV devient Stable ; ses jets contre la mort s'écrivent à l'application.
        else if (e.action === "stabilize") facts.push(`${c.label} devient stable.`);
        if (e.action === "deal_damage" || e.action === "heal" || e.action === "stabilize") effects.push(e);
      }
    }
    // V4-151 : les états levés ; À terre ne l'est qu'en dépensant la Réaction de la cible, si elle l'a encore.
    const releves = await trancherLesRelevers(supabase, {
      campaignId: params.campaignId ?? "",
      combat: running && running.id === combatId ? running : null,
      lignes,
      effets: resolus.filter((e) => e.action === "remove_condition" && visees.some((c) => c.id === e.who)),
      ligneDe,
      callerIsGm: true,
    });
    effects.push(...releves.effets);
    facts.push(...releves.faits);
    // Les effets qui durent (Étourdi et sa sauvegarde de Constitution, Vitesse 0 jusqu'au prochain tour du lanceur) :
    // leurs états sur la ligne, et l'effet posé pour que la sauvegarde répétée ou la durée les lève.
    for (const a of cast.jeu?.applied ?? []) {
      const c = visees.find((v) => v.id === a.bearer);
      for (const key of a.conditions) effects.push({ action: "apply_condition", who: a.bearer, key });
      if (a.conditions.includes("stunned")) facts.push(`${c?.label ?? a.bearer} est étourdi·e (sauvegarde de Constitution DD ${a.repeatSave?.dc ?? "?"} à la fin de chacun de ses tours).`);
      else if (a.modifiers.some((m) => m.target === "speed")) facts.push(`${c?.label ?? a.bearer} : Vitesse 0 jusqu'au début du prochain tour de ${who}.`);
      const ligne = ligneDe(a.bearer);
      if (!ligne || !params.campaignId) continue;
      const row = effectToRow({ ...a, bearer: `participant:${ligne.id}`, label: spell.label }, spell.key);
      await insertFeatureEffect(supabase, { campaignId: params.campaignId, bearer: { participantId: ligne.id }, label: spell.label, sourceKey: row.source_key, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
    }
    detail.power_word = { targets: visees.map((c) => c.id) };
  } else if (spell.genre === "heal") {
    // V4-195 (Lueur d'espoir) : le personnage qui se soigne lui-même sous son effet reçoit le maximum.
    const surSoi = !target || target.id === ctx.entityId || target.id === `entity:${ctx.entityId}`;
    // V4-195 : une autre cible (un compagnon, un PNJ) sous Lueur d'espoir aussi : ses effets lus, une lecture, seulement pour ce soin.
    const auMax = surSoi ? ctx.sheet.healing.receivedMax === true : await soigneeAuMax(supabase, { campaignId: params.campaignId, cible: target, combatId: running?.id ?? null });
    cast = await castSpell(supabase, { ...castBase, critical: false, ...(auMax ? { cibleSoigneeAuMax: true } : {}) });
    if ("error" in cast) return { error: spellError(cast.error) };
    const amount = cast.damage?.total ?? 0;
    facts.push(`${who} lance ${spell.label} sur ${target ? target.label : "soi-même"} : ${amount} PV rendus.`);
    if (amount > 0) effects.push({ action: "heal", who: target ? target.id : ctx.entityId, amount });
    detail.heal = { total: amount, target_id: target?.id ?? null };
  } else if (spell.genre === "damage" && cibles.length > 1 && (await summaryOf(supabase, ctx.rulesetId, spell.key))?.summary.pool === true) {
    // V4-118 (H4) : des dégâts sur plusieurs cibles passent par l'exécuteur ; une réserve suit la consigne de la phrase.
    cast = await castSpell(supabase, { ...castBase, critical: false, jeu: { casterId: ctx.entityId, cibles: cibles.map((c) => ({ id: c.id, etat: { conditions: [], features: [], numbers: {} } })), ...(repartitionDite ? { repartition: repartitionDite } : {}) } });
    if ("error" in cast) return { error: spellError(cast.error) };
    const coups = (cast.jeu?.effects ?? []).filter((e): e is Extract<ResolvedEffect, { action: "deal_damage" }> => e.action === "deal_damage");
    const parCible = cibles.map((c) => `${c.label} ${coups.filter((e) => e.who === c.id).reduce((n, e) => n + Math.max(0, e.amount), 0)}`);
    facts.push(`${who} lance ${spell.label}${sur} : ${parCible.join(", ")} dégâts, sans jet d'attaque ni sauvegarde.`);
    effects.push(...coups.filter((e) => e.amount > 0));
    if (cast.damage) detail.damage_rolled = { expression: cast.damage.expression, total: cast.damage.total, trace: cast.damage.trace };
  } else if (spell.genre === "damage") {
    cast = await castSpell(supabase, { ...castBase, critical: false });
    if ("error" in cast) return { error: spellError(cast.error) };
    const amount = cast.damage?.total ?? 0;
    facts.push(`${who} lance ${spell.label}${sur} : ${amount} dégâts, sans jet d'attaque ni sauvegarde.`);
    if (cast.damage) detail.damage = { expression: cast.damage.expression, total: amount, trace: cast.damage.trace };
    if (amount > 0 && target) {
      const enPlus = await desEnPlusSurLaCible(supabase, ctx, target);
      effects.push(...enPlus.effects);
      facts.push(...enPlus.facts);
    }
  } else if (spell.genre === "temp_hp") {
    // V3.2-213 : Simulacre de vie — des PV temporaires pour le lanceur, qui ne s'additionnent pas (on garde le plus grand).
    cast = await castSpell(supabase, { ...castBase, critical: false });
    if ("error" in cast) return { error: spellError(cast.error) };
    const amount = cast.damage?.total ?? 0;
    facts.push(`${who} lance ${spell.label} : ${amount} points de vie temporaires.`);
    if (amount > 0) effects.push({ action: "temp_hp", who: ctx.entityId, amount });
    detail.temp_hp = { total: amount };
  } else if (spell.genre === "detect") {
    // V3.2-213 : Détection de la magie — le moteur dit ce qui rayonne, le récit le raconte.
    cast = await castSpell(supabase, { ...castBase, critical: false, rollDamage: false });
    if ("error" in cast) return { error: spellError(cast.error) };
    facts.push(`${who} lance ${spell.label}.`);
    // V4-112 (C16) : des créatures par type, les poisons et maladies, par le noyau (`reveler`) ; la magie garde sa lecture (V3.2-213).
    const reveal = premierEffet?.summary.reveal ?? null;
    if (reveal && reveal.what !== "magic") {
      if (params.campaignId) facts.push(await revelationSolo(supabase, { campaignId: params.campaignId, worldId: params.worldId, locale: params.locale, casterEntityId: ctx.entityId, casterName: who, spellLabel: spell.label, reveal }));
      detail.detect = { rounds: spell.durationRounds, reveal };
    } else {
      const auras = params.campaignId ? await aurasMagiquesAPortee(supabase, { campaignId: params.campaignId, rulesetId: ctx.rulesetId, casterEntityId: ctx.entityId, casterName: who }) : [];
      facts.push(magicAurasFact(who, auras));
      // La durée part avec le tour : la boucle tient le sort ouvert dans la scène et redit les auras tant qu'il dure.
      detail.detect = { auras: auras.length, rounds: spell.durationRounds };
    }
  } else if ((spell.genre === "raise" || spell.genre === "end_effect" || spell.genre === "probe") && params.campaignId) {
    // V4-112 (C17, C20) : l'exécuteur résout l'effet avec les nombres du lanceur (PV rendus, niveau d'emplacement,
    // bonus d'incantation) ; le service lit la cible et le noyau tranche (`verdictDeRelevee`, `dissiper`).
    const visee = cibles[0] ?? null;
    if (spell.genre !== "end_effect" && !visee) return { error: "spell_needs_target" };
    const cibleId = visee?.id ?? ctx.entityId;
    cast = await castSpell(supabase, { ...castBase, critical: false, rollDamage: false, jeu: { casterId: ctx.entityId, cibles: [{ id: cibleId, etat: { conditions: [], features: [], numbers: {} } }] } });
    if ("error" in cast) return { error: spellError(cast.error) };
    facts.push(`${who} lance ${spell.label}${visee ? ` sur ${visee.label}` : ""}.`);
    const label = visee?.label ?? who;
    // V5-40 : ce que le sort lit ou efface se joue une fois le tour écrit (`espritDuTour`).
    if (spell.genre === "probe") {
      detail.esprit = espritsTouches(cast.jeu?.effects ?? [], () => label);
      const vieillis = anneesSubies(cast.jeu?.effects ?? [], () => label);
      if (vieillis.length > 0) detail.age = vieillis;
    }
    for (const e of cast.jeu?.effects ?? []) {
      if (e.action === "raise_dead") {
        const releve = await releverSolo(supabase, { campaignId: params.campaignId, spellKey: spell.key, casterId: ctx.entityId, spellLabel: spell.label, targetId: cibleId, targetLabel: label, resolu: e });
        facts.push(...releve.facts);
        // V4-390 : la scène n'a plus son corps à décrire ; la boucle l'écrit avec le reste du tour.
        if (releve.ok) detail.releve = cibleId.replace(/^(?:entity|participant):/, "");
      }
      if (e.action === "end_effect") {
        facts.push(
          ...(await finDEffetsSolo(supabase, { campaignId: params.campaignId, rulesetId: ctx.rulesetId, callerId: params.callerId, casterEntityId: ctx.entityId, spellLabel: spell.label, targetId: visee ? cibleId : null, targetLabel: label, text: params.text ?? "", resolu: e, rng: serverRng, ...(cast.spellRecall?.gratuit ? {} : emplacementGardePour(ctx, spell.key, slotLevel)) })),
        );
      }
    }
    detail[spell.genre] = { target_id: visee?.id ?? null };
  } else if (spell.genre === "world" && params.campaignId) {
    // V4-116 (G1, G2, G3) : l'exécuteur résout l'effet avec les nombres du lanceur (le DD des sorts d'une illusion) ;
    // le service le joue contre la scène (la porte nommée, l'illusion posée là, la ville de la carte) ; la boucle de tour reporte.
    cast = await castSpell(supabase, { ...castBase, critical: false, rollDamage: false, jeu: { casterId: ctx.entityId, cibles: [{ id: ctx.entityId, etat: { conditions: [], features: [], numbers: {} } }] } });
    if ("error" in cast) return { error: spellError(cast.error) };
    facts.push(`${who} lance ${spell.label}.`);
    // V5-41 : la matière du sac change au lancer ; le round repris, lui, attend que le tour soit écrit.
    for (const e of cast.jeu?.effects ?? []) {
      if (e.action !== "transmute") continue;
      const t = await transmuterLeSac(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, effet: e, sort: spell.label });
      facts.push(t.fait);
      sacChange ||= t.change;
    }
    const monde = await leMondeRepondEnSolo(supabase, {
      campaignId: params.campaignId,
      worldId: params.worldId,
      callerId: params.callerId,
      casterId: ctx.entityId,
      casterName: who,
      text: params.text ?? "",
      spell: { key: spell.key, label: spell.label, durationRounds: spell.durationRounds, concentration: spell.concentration },
      resolus: cast.jeu?.effects ?? [],
    });
    facts.push(...monde.facts);
    effects.push(...monde.effects);
    detail.world = monde.monde;
    // Une déviation sans ville voisine : la marche jusqu'à la destination fait avancer l'horloge.
    if (monde.minutesDeMarche > 0) {
      const sort = detail.spell as { minutes?: number };
      sort.minutes = (sort.minutes ?? 0) + monde.minutesDeMarche;
    }
  } else if (spell.genre === "teleport") {
    // V4-113 (C12) : Foulée brumeuse, Porte dimensionnelle — le moteur choisit la place (près de qui la phrase nomme, sinon loin des menaces).
    cast = await castSpell(supabase, { ...castBase, critical: false, rollDamage: false });
    if ("error" in cast) return { error: spellError(cast.error) };
    facts.push(`${who} lance ${spell.label}.`);
    const tp = premierEffet?.summary.teleport;
    if (tp && params.campaignId) {
      const scene = await getSceneState(supabase, params.campaignId);
      const r = await teleportationParSortSolo(supabase, { ctx, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, text: params.text ?? "", scene, porteeM: tp.range_m, decrit: tp.to === "described", compagnonsMax: Math.max(tp.companions ?? 0, ctx.sheet.teleportCompanions?.[spell.key] ?? 0), regle: spell.key });
      facts.push(...r.facts);
      Object.assign(zonesForcees, r.zones);
      detail.teleport = { range_m: tp.range_m, to: tp.to };
    }
  } else if (spell.genre === "buff" && poseLObjetDuSort(spell.key, params.text ?? "")) {
    // V4-195 (Lumière, Flamme éternelle) : l'objet posé, que personne ne tient, est l'objet du sort sur le plan
    // (son activation « objet posé ») ; hors du plan d'un combat, la lumière reste au récit, là où l'objet est posé.
    cast = await castSpell(supabase, { ...castBase, critical: false, rollDamage: false });
    if ("error" in cast) return { error: spellError(cast.error) };
    facts.push(`${who} lance ${spell.label} sur un objet posé.`);
    const zonePosee = await poserLaZoneEnSolo(supabase, { ctx, spellKey: spell.key, spellLabel: spell.label, slotLevel, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, texte: params.text ?? "", cibleIds: [] });
    if (zonePosee) facts.push(...zonePosee.facts);
    else facts.push(`L'objet éclaire là où il est posé (6 m de Lumière vive, 6 m de faible au-delà) : hors du plan d'un combat, le récit garde cette lumière.`);
    detail.narrative_effect = zonePosee === null;
  } else if (spell.genre === "buff") {
    // V4-110 : un effet qui dure posé sur chaque cible nommée, jusqu'au nombre du sort, soi par défaut
    // (Respiration aquatique, Feuille morte, Marche sur l'onde).
    const resume = premierEffet?.summary ?? null;
    // V4-192 (Protection contre l'énergie) : le type nommé dans la phrase choisit la variante ; aucun nommé, l'effet de base.
    const variantes = premierEffet?.variantesDuBuff ?? [];
    const choix = variantes.length > 0 ? chooseDamageType(variantes.map((v) => v.id), params.text ?? "", null) : null;
    // V4-195 : sinon la variante que la phrase nomme par son nom (Assistance : la compétence ; Modification d'apparence : l'option).
    const nommee = choix?.by === "player" ? choix.type : (premierEffet?.varianteNommee(params.text ?? "")?.id ?? null);
    const variante = nommee ? variantes.find((v) => v.id === nommee) : undefined;
    const def = variante?.def ?? resume?.buff ?? null;
    // V4-192 (Arme magique) : un effet « avec cette arme » se lie à l'arme que le lanceur tient en main ; sans arme, rien n'est dépensé.
    // V4-195 (Crosse des druides) : un effet qui nomme ses armes (`held_weapon`) se lie au gourdin ou au bâton tenu.
    const armeLiee = def ? armeALier(def, ctx.inventoryData?.items ?? [], new Set(Object.keys(ctx.weaponByKey))) : undefined;
    if (armeLiee === null) return { error: "weapon_not_held" };
    const nommees = target ? [target, ...(params.targets ?? []).filter((t) => t.id !== target.id)].slice(0, resume ? ciblesAuNiveau(resume, slotLevel) : 1) : [];
    // V4-192 : ce que le sort fait en plus de l'effet qui dure (Aide : les points de vie actuels montent aussi), résolu
    // par l'exécuteur avec les nombres du lanceur, pour chaque porteur.
    const porteursDuJeu = nommees.length > 0 ? nommees.map((c) => c.id) : [ctx.entityId];
    // V4-195 (Agrandissement/rapetissement) : en combat, une cible de l'autre camp ne consent pas ; elle sauvegarde d'abord.
    // Hors combat, une créature qui n'est pas Amicale envers le personnage (axe amitié, `consentAuSort`) refuse aussi.
    const contre = premierEffet?.nonConsentante(variante?.id ?? null) ?? null;
    const etatsDesPorteurs = new Map<string, TriggerActorState>();
    if (contre && !running) {
      // Coût (QUOTAS) : une lecture des attitudes des cibles envers le personnage, seulement pour un tel sort.
      const entiteDe = (id: string): string | null => (id.startsWith("participant:") ? null : id.startsWith("entity:") ? id.slice("entity:".length) : id);
      const autres = nommees.flatMap((c): { c: (typeof nommees)[number]; e: string }[] => {
        const e = entiteDe(c.id);
        return e && e !== ctx.entityId ? [{ c, e }] : [];
      });
      const attitudes = autres.length > 0 && ctx.entityId && params.campaignId ? await listAttitudesTowardTarget(supabase, { campaignId: params.campaignId, sourceEntityIds: autres.map((a) => a.e), targetEntityId: ctx.entityId }) : [];
      for (const { c, e } of autres) {
        const axe = (attitudes.find((a) => a.source_entity_id === e)?.axes as Record<string, unknown> | undefined)?.friendship_hostility;
        if (consentAuSort(attitudeDnd({ amitie: typeof axe === "number" ? axe : null }))) continue;
        const lu = await saveBonusOf(supabase, { target: c, ability: contre, campaignId: params.campaignId, worldId: params.worldId, locale: params.locale, source: { sort: true, etats: [] } });
        etatsDesPorteurs.set(c.id, { conditions: [], features: [], numbers: { [`save.${contre}`]: lu.bonus }, unwilling: true, ...(lu.selonEtats ? { saveOutcomes: { [contre]: lu.selonEtats } } : {}) });
      }
    }
    if (contre && running) {
      const lignes = await listCombatParticipants(supabase, running.id);
      const moi = lignes.find((l) => l.entity_id === ctx.entityId);
      for (const c of nommees) {
        const ligne = lignes.find((l) => `participant:${l.id}` === c.id || (l.entity_id !== null && c.id === `entity:${l.entity_id}`));
        if (!moi || !ligne || ligne.id === moi.id || ligne.is_ally === moi.is_ally) continue;
        const lu = await saveBonusOf(supabase, { target: c, ability: contre, campaignId: params.campaignId, worldId: params.worldId, locale: params.locale, source: { sort: true, etats: [] } });
        etatsDesPorteurs.set(c.id, { conditions: [], features: [], numbers: { [`save.${contre}`]: lu.bonus }, unwilling: true, ...(lu.selonEtats ? { saveOutcomes: { [contre]: lu.selonEtats } } : {}) });
      }
    }
    cast = await castSpell(supabase, { ...castBase, critical: false, rollDamage: false, ...(variante ? { variant: variante.id } : {}), jeu: { casterId: ctx.entityId, ...(contre && saveDc !== undefined ? { saveDc } : {}), cibles: porteursDuJeu.map((id) => ({ id, etat: etatsDesPorteurs.get(id) ?? { conditions: [], features: [], numbers: {} } })) } });
    if ("error" in cast) return { error: spellError(cast.error) };
    const resistantes = new Set<string>();
    for (const e of cast.jeu?.effects ?? []) {
      if (e.action !== "saving_throw" || !etatsDesPorteurs.has(e.who)) continue;
      const nom = nommees.find((c) => c.id === e.who)?.label ?? e.who;
      if (e.passed) resistantes.add(e.who);
      // ADR 0118 §5 : ni le dé ni le total de la cible ; le DD et l'issue suffisent au récit.
      facts.push(`${nom} ne consent pas : sauvegarde de ${ABILITY_LABELS[contre!]} DD ${e.dc} ${e.passed ? "réussie : le sort est sans effet" : "ratée"}.`);
    }
    for (const e of cast.jeu?.effects ?? []) {
      if ((e.action === "heal" || e.action === "temp_hp") && e.amount > 0) {
        effects.push(e);
        facts.push(`${spell.label} : ${nommees.find((c) => c.id === e.who)?.label ?? who} ${e.action === "heal" ? `regagne ${e.amount} PV` : `reçoit ${e.amount} PV temporaires`}.`);
      }
      // V4-195 (Repli expéditif) : la Pointe au lancer, du mouvement en plus ce tour-ci ; la boucle du tour l'ajoute au compte du tour.
      if (e.action === "grant_budget" && e.kind === "movement" && e.who === ctx.entityId && e.amount > 0) {
        effects.push(e);
        facts.push(`${who} prend l'action Foncer avec le sort : +${String(e.amount).replace(".", ",")} m de déplacement ce tour-ci.`);
      }
      // V4-192 (Protection contre le poison) : l'état que le sort fait cesser, par le même chemin que les Restaurations.
      if (e.action === "end_effect" && params.campaignId) {
        const visee = nommees.find((c) => c.id === e.who) ?? null;
        facts.push(
          ...(await finDEffetsSolo(supabase, { campaignId: params.campaignId, rulesetId: ctx.rulesetId, callerId: params.callerId, casterEntityId: ctx.entityId, spellLabel: spell.label, targetId: visee ? visee.id : null, targetLabel: visee?.label ?? who, text: params.text ?? "", resolu: e, rng: serverRng, ...(cast.spellRecall?.gratuit ? {} : emplacementGardePour(ctx, spell.key, slotLevel)) })),
        );
      }
    }
    facts.push(def?.zone?.aimed ? `${who} lance ${spell.label}.` : `${who} lance ${spell.label} sur ${nommees.length > 0 ? listeFr(nommees.map((c) => c.label)) : "soi-même"}.`);
    if (def?.zone?.aimed && params.campaignId) {
      // V4-187 (esquisse A) : une ligne de vent (Bourrasque) part du lanceur ; le moteur la dirige vers la cible nommée,
      // sinon vers l'adversaire le plus proche.
      const effet = instantiateDurableEffect(def, { bearer: ctx.entityId, source: ctx.entityId, activationId: `cast:${spell.key}`, round: running?.round ?? null, currentTurn: null, slotLevel });
      const row = effectToRow({ ...effet, label: spell.label }, spell.key);
      const pose = await insertFeatureEffect(supabase, { campaignId: params.campaignId, bearer: { entityId: ctx.entityId }, label: spell.label, sourceKey: row.source_key, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
      facts.push(...(await dirigerLeVentEnSolo(supabase, { campaignId: params.campaignId, callerId: params.callerId, pjEntityId: ctx.entityId, zoneId: pose.id, cibleId: target?.id ?? null, label: spell.label })));
      detail.buff = { effect: def.id, bearers: [`entity:${ctx.entityId}`] };
    } else if (def && params.campaignId) {
      const porteurs = (nommees.length > 0 ? nommees.map((c) => ({ id: c.id, label: c.label })) : [{ id: `entity:${ctx.entityId}`, label: who }]).filter((c) => !resistantes.has(c.id));
      // V4-197 (Partage des sorts) : un sort qu'il lance sur lui-même touche aussi son compagnon, à portée de l'aptitude.
      const partage = ctx.sheet.compagnon?.shareSpellsM ?? 0;
      const surLui = porteurs.some((c) => c.id === `entity:${ctx.entityId}` || c.id === ctx.entityId);
      if (partage > 0 && surLui) {
        const { compagnonAPorteeDuSort } = await import("@/src/server/services/soloCompagnon");
        const bete = await compagnonAPorteeDuSort(supabase, { campaignId: params.campaignId, pcId: ctx.entityId, metres: partage, combatId: running?.id ?? null });
        if (bete && !porteurs.some((c) => c.id === bete.id)) {
          porteurs.push(bete);
          facts.push(`Partage des sorts : ${spell.label} touche aussi ${bete.label}.`);
        }
      }
      const poses: string[] = [];
      for (const c of porteurs) {
        const porteur: { entityId: string } | { participantId: string } = c.id.startsWith("participant:")
          ? { participantId: c.id.slice("participant:".length) }
          : { entityId: c.id.startsWith("entity:") ? c.id.slice("entity:".length) : ctx.entityId };
        const cle = "entityId" in porteur ? porteur.entityId : c.id;
        // V4-192 : l'effet tel que l'exécuteur l'a posé, figé avec les nombres du lanceur (l'effet de chaque tour,
        // le DD de la sauvegarde refaite) ; sinon instancié ici.
        const fige = cast.jeu?.applied.find((a) => a.effectId === def.id && (a.bearer === c.id || (c.id === `entity:${ctx.entityId}` && a.bearer === ctx.entityId)));
        const effet = fige
          ? { ...fige, bearer: cle, activationId: `cast:${spell.key}`, instanceId: `cast:${spell.key}:${def.id}:${cle}` }
          : instantiateDurableEffect(def, { bearer: cle, source: ctx.entityId, activationId: `cast:${spell.key}`, round: running?.round ?? null, currentTurn: null, slotLevel });
        if (armeLiee && cle === ctx.entityId) effet.item = `item:${armeLiee}`;
        const row = effectToRow({ ...effet, label: spell.label }, spell.key);
        await insertFeatureEffect(supabase, { campaignId: params.campaignId, bearer: porteur, label: spell.label, sourceKey: row.source_key, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
        poses.push(c.label);
      }
      const capacites = def.modifiers.map((m) => m.target).filter(estCapaciteDeMonde);
      if (capacites.length > 0 && poses.length > 0) facts.push(`${listeFr(poses)} : ${capacites.map((cap) => PHRASE_DE_CAPACITE[cap]).join(", ")}, tant que dure le sort.`);
      detail.buff = { effect: def.id, bearers: porteurs.map((c) => c.id) };
    } else {
      facts.push(`Effet de ${spell.label} laissé au récit : le moteur ne le joue pas encore.`);
      detail.narrative_effect = true;
    }
  } else if (spell.genre === "described") {
    // V3.2-213 : aucune conséquence mécanique ; le récit reçoit ce que le sort permet, mot pour mot, et ne va pas au-delà.
    cast = await castSpell(supabase, { ...castBase, critical: false, rollDamage: false });
    if ("error" in cast) return { error: spellError(cast.error) };
    facts.push(`${who} lance ${spell.label}${sur}.`);
    // V4-95 : Identification apprend les propriétés de l'objet touché (le nommé, sinon le premier inconnu du sac), sans sa malédiction.
    if (spell.key === SORT_D_IDENTIFICATION) {
      const { identificationParLeSortSolo } = await import("@/src/server/services/identifierUnObjet");
      facts.push(await identificationParLeSortSolo(supabase, { worldId: params.worldId, campaignId: params.campaignId ?? null, entityId: ctx.entityId, callerId: params.callerId, texte: params.text ?? "", ruleNameByKey: ctx.ruleNameByKey }));
    } else if (premierEffet?.summary.described) facts.push(`Ce que ${spell.label} permet (aucun effet de règle, à raconter selon la phrase du joueur, sans rien y ajouter) : ${premierEffet.summary.described}`);
    detail.described_effect = true;
  } else {
    cast = await castSpell(supabase, { ...castBase, critical: false, rollDamage: false });
    if ("error" in cast) return { error: spellError(cast.error) };
    facts.push(`${who} lance ${spell.label}${sur}.`);
    // V4-179 (esquisse C) : un sort qui se pose en objet portant une zone (Mur de feu, Silence) est posé par le moteur sur le plan.
    const zonePosee = await poserLaZoneEnSolo(supabase, { ctx, spellKey: spell.key, spellLabel: spell.label, slotLevel, campaignId: params.campaignId, callerId: params.callerId, locale: params.locale, texte: params.text ?? "", cibleIds: [...(target ? [target.id] : []), ...(params.targets ?? []).map((t) => t.id).filter((id) => id !== target?.id)] });
    if (zonePosee) facts.push(...zonePosee.facts);
    // V4-123 : un sort qui convoque (son activation porte `summon`) fait entrer la créature au combat.
    // V4-122 : sauf Appel de familier, que la boucle du tour joue à sa façon (V3.2-220 : page du wiki, aide, éclaireur, jamais d'attaque).
    // V4-195 : sauf Animation des morts, dont les morts-vivants ont leur page et suivent le personnage 24 heures (soloMortsAnimes).
    const convocation = spell.key === APPEL_DE_FAMILIER || spell.key === ANIMATION_DES_MORTS || zonePosee ? null : await convoquerEnSolo(supabase, { ctx, spellKey: spell.key, spellLabel: spell.label, slotLevel, campaignId: params.campaignId, worldId: params.worldId, locale: params.locale, callerId: params.callerId, text: params.text ?? "", ...(psionique?.moitieDesPv ? { moitieDesPv: true } : {}) });
    if (convocation) {
      facts.push(...convocation.facts);
      detail.summon = { placed: convocation.poses };
      // La concentration tient la créature : un effet sur le lanceur, que la rupture expire (et `endFormsAndSummons` la renvoie).
      if (convocation.poses && spell.concentration && params.campaignId) {
        await holdByConcentration(supabase, {
          campaignId: params.campaignId,
          casterEntityId: ctx.entityId,
          spell: sansConcentration ? { ...spell, durationRounds: DUREE_SANS_CONCENTRATION } : spell,
          conditions: [],
          bearers: [`entity:${ctx.entityId}`],
          round: running?.round ?? null,
          repeatSave: null,
          ...(sansConcentration ? { concentration: false } : {}),
        });
        if (sansConcentration) facts.push(`${who} n'a pas à se concentrer : la créature reste 1 minute.`);
      }
    } else if (spell.key !== APPEL_DE_FAMILIER && !zonePosee) {
      // ADR 0059 §3 : le moteur ne sait pas jouer cet effet ; il le dit, au récit comme à l'écran.
      facts.push(`Effet de ${spell.label} laissé au récit : le moteur ne le joue pas encore.`);
      detail.narrative_effect = true;
    }
  }

  // V4-171 (Guérisseur béni) : soigner autrui par un emplacement soigne aussi le clerc.
  if (cast.guerisseurBeni && effects.some((e) => e.action === "heal" && e.who !== ctx.entityId && e.amount > 0)) {
    effects.push({ action: "heal", who: ctx.entityId, amount: cast.guerisseurBeni });
    facts.push(`Guérisseur béni : ${who} regagne ${cast.guerisseurBeni} PV.`);
  }
  if (cast.interventionDivine) facts.push(`${who} invoque une intervention divine : ${spell.label} part sans emplacement ni composante matérielle.${cast.interventionDivine.souhait ? " Après un Souhait, il faudra 2d4 repos longs avant la prochaine." : ""}`);
  facts.push(...faitsDeMetamagie(cast.metamagie, spell.label, subtil));
  // V4-134 (Sort accéléré) : le sort ne prend plus que l'action Bonus du tour.
  if (cast.metamagie?.ids.includes("quickened")) (detail.spell as Record<string, unknown>).cost = "bonus";
  // V4-197 (Sorts rapides) : un sort d'une action lancé en action Bonus, quand une règle le permet et que la phrase le demande.
  else {
    const rapide = optionEnBonusDuSolo({ features: ctx.sheet.features, effetsPortes: ctx.activeEffects.map((e) => e.effectId), coutDuSort: spell.cost, phrase: params.text ?? "" });
    if (rapide) {
      (detail.spell as Record<string, unknown>).cost = "bonus";
      facts.push(`${rapide} : ${spell.label} ne prend que l'action Bonus de ${who}.`);
    }
  }
  if (cast.interventionDivine) {
    // Rien de plus à dire : l'emplacement n'a pas été dépensé.
  } else if (cast.freeCast) facts.push(`${who} lance ${spell.label} sans dépenser d'emplacement (aptitude).`);
  else if (cast.spellRecall?.gratuit) facts.push(cast.spellRecall.fait);
  else if (slotLevel > 0 && !rituel && !spell.points) facts.push(...(cast.spellRecall ? [cast.spellRecall.fait] : []), `Emplacement de niveau ${slotLevel} dépensé (il en reste ${cast.remainingSlots}).`);
  // V4-129 — Surcharge : les dégâts au maximum, puis le contrecoup nécrotique (Résistance et Immunité ignorées).
  if (cast.overchannel) {
    facts.push(`Surcharge magique : les dégâts de ${spell.label} sont au maximum.`);
    const contrecoup = cast.overchannel.backlash;
    if (contrecoup) {
      facts.push(`Contrecoup de la Surcharge : ${who} subit ${contrecoup.total} dégâts nécrotiques (ni Résistance ni Immunité).`);
      effects.push({ action: "deal_damage", who: ctx.entityId, amount: contrecoup.total });
      detail.overchannel = { backlash: contrecoup.total, trace: contrecoup.trace };
    } else {
      facts.push(`C'est la première Surcharge depuis le dernier repos long : aucun contrecoup.`);
      detail.overchannel = { backlash: 0 };
    }
  }
  if (cast.concentration) {
    if (cast.concentration.broken) facts.push(`La concentration de ${who} sur ${cast.concentration.broken.label} est rompue.`);
    facts.push(`${who} se concentre sur ${spell.label}.`);
  }
  if (aConsumer) facts.push(await consumerComposante(supabase, ctx, aConsumer.itemId, spell.label));
  // V4-133 (Fusion avec l'ombre) : lancer un sort (ou attaquer par un sort) fait tomber les effets du personnage qui finissent ainsi.
  if (params.campaignId) {
    const verdictDuSort = detail.verdict === "hit" ? ("attack_hit" as const) : detail.verdict === "miss" ? ("attack_miss" as const) : null;
    const tombes = await expirerApresGeste(supabase, { campaignId: params.campaignId, callerId: params.callerId, callerIsGm: true, entityId: ctx.entityId, effetsActifs: ctx.activeEffects ?? [], gestes: ["spell_cast", ...(verdictDuSort ? [verdictDuSort] : []), ...(spell.genre === "save" ? (["forced_save"] as const) : [])] });
    for (const t of tombes) facts.push(`${t.label} : l'effet prend fin.`);
    // V4-247 (Duel forcé) : viser d'un sort un autre ennemi fait tomber ce que le personnage a posé sur un autre.
    const visees = [...new Set(effects.flatMap((e) => ("who" in e && typeof e.who === "string" && e.who.startsWith("participant:") ? [e.who] : [])))];
    // Sa concentration : ce sort-ci, ou celle qu'il tenait avant (l'état de jeu déjà lu pour le sort).
    const concentre = cast.concentration?.current !== undefined || Boolean(zRuntimeState.safeParse(runtimeBefore).data?.concentration);
    const liens = await expirerLesEffetsDeLaSource(supabase, { campaignId: params.campaignId, callerId: params.callerId, callerIsGm: true, entityId: ctx.entityId, gestes: ["spell_cast"], cibles: visees, concentre });
    for (const t of liens) facts.push(`${t.label} : l'effet prend fin.`);
  }
  // V4-171 (Incantation puissante améliorée) : un sort mineur de clerc qui a blessé donne ses PV temporaires à l'allié nommé, sinon au clerc.
  if (params.campaignId && cast.lists?.includes("cleric") && slotLevel === 0) {
    const degats = effects.reduce((n, e) => n + (e.action === "deal_damage" && e.who !== ctx.entityId ? e.amount : 0), 0);
    // L'allié nommé : les lignes du combat ne se lisent que pour un clerc qui a l'aptitude et dont le sort a blessé.
    let beneficiaire: string | null = null;
    if (degats > 0 && running && ctx.sheet.features.some((f) => f.key === IMPACTS_BENIS_AMELIORES)) {
      const lignes = await listCombatParticipants(supabase, running.id);
      const moi = lignes.find((l) => l.entity_id === ctx.entityId);
      const allies = lignes.filter((l) => moi && l.id !== moi.id && l.is_ally === moi.is_ally && (l.hp_current ?? 1) > 0);
      const i = nommeDansLaPhrase(params.text ?? "", allies.map((l) => l.label));
      beneficiaire = i !== null ? allies[i]!.id : (moi?.id ?? null);
    }
    if (await daterSortMineurBlessant(supabase, { ctx, campaignId: params.campaignId, callerIsGm: true, sort: { level: 0, lists: cast.lists }, degats })) {
      const r = await activateFeature(supabase, {
        entityId: ctx.entityId,
        campaignId: params.campaignId,
        ruleKey: IMPACTS_BENIS_AMELIORES,
        activationId: VITALITE_PUISSANTE,
        variantId: null,
        targetParticipantIds: beneficiaire ? [beneficiaire] : [],
        callerId: params.callerId,
        callerIsGm: true,
        locale: params.locale,
        skipBudget: true,
      });
      facts.push(r.ok ? `Incantation puissante : ${r.changes.join(" ")}`.trim() : `Incantation puissante : les PV temporaires n'ont pas pu être donnés (${r.reason}).`);
    }
  }
  // V4-197 (Coupe de vie, esquisse A) : après un sort de soin par un emplacement, ce qui suit un soin se joue d'office ;
  // sa cible : la créature que la phrase nomme, sinon celle du sort, sinon le personnage. L'activation vérifie le reste (porter le Calice, la portée).
  if (params.campaignId && slotLevel > 0 && spell.genre === "heal") {
    const suites = proposalsAfterSpell(ctx.sheet.features, { school: spell.school ?? null, slotLevel, heals: true }).filter((x) => x.apresUnSoin);
    if (suites.length > 0) {
      const lignes = running ? await listCombatParticipants(supabase, running.id) : [];
      const moi = lignes.find((l) => l.entity_id === ctx.entityId) ?? null;
      const autres = lignes.filter((l) => l.id !== moi?.id);
      const nommee = nommeDansLaPhrase(params.text ?? "", autres.map((l) => l.label));
      const duSort = target ? (lignes.find((l) => `participant:${l.id}` === target.id || l.entity_id === target.id) ?? null) : null;
      const cible = nommee !== null ? autres[nommee]! : duSort;
      for (const suite of suites) {
        const r = await activateFeature(supabase, {
          entityId: ctx.entityId,
          campaignId: params.campaignId,
          ruleKey: suite.ruleKey,
          activationId: suite.activationId,
          variantId: null,
          targetParticipantIds: cible && cible.id !== moi?.id ? [cible.id] : [],
          callerId: params.callerId,
          callerIsGm: true,
          locale: params.locale,
          skipBudget: true,
        });
        // Une aptitude qui ne s'applique pas (pas de constellation du Calice) ne se dit pas.
        if (r.ok) facts.push(`${suite.label} : ${r.changes.join(" ")}`.trim());
      }
    }
  }
  // V4-197 (Âme radiante) : les créatures que le sort a blessées, et les types de ces dégâts, lus dans ses effets.
  const blessees = effects.flatMap((e) => (e.action === "deal_damage" && e.who !== ctx.entityId && e.amount > 0 && e.damage_type ? [{ who: e.who, type: e.damage_type.toLowerCase() }] : []));
  const typesInfliges = [...new Set(blessees.map((b) => b.type))];
  // V4-197 (Bouffée de Sorcellerie sauvage, Marée du chaos, Âme radiante) : ce qui suit tout sort d'office (`automatic`)
  // se joue (la Bouffée ne suit qu'un sort par un emplacement : `with_slot`) ; sur le personnage, ou, pour une suite qui
  // vise une créature, sur la première que le sort a blessée d'un type que la suite attend. L'activation tranche le reste.
  if (params.campaignId) {
    for (const suite of proposalsAfterSpell(ctx.sheet.features, { school: spell.school ?? null, slotLevel, heals: spell.genre === "heal", classLists: spell.listes ?? [], damageTypes: typesInfliges }).filter((x) => x.dOffice)) {
      const declencheur = ctx.sheet.features.find((f) => f.key === suite.ruleKey)?.activation?.activations.find((a) => a.id === suite.activationId)?.trigger;
      const attendus = declencheur?.on === "spell_cast" ? declencheur.damage_types : undefined;
      const visee = suite.cible ? blessees.find((b) => attendus === undefined || attendus.includes(b.type)) : undefined;
      // Hors combat, une créature n'est pas une ligne : la suite ne se joue pas (elle viserait le personnage).
      if (suite.cible && !visee?.who.startsWith("participant:")) continue;
      const r = await activateFeature(supabase, {
        entityId: ctx.entityId,
        campaignId: params.campaignId,
        ruleKey: suite.ruleKey,
        activationId: suite.activationId,
        variantId: null,
        targetParticipantIds: visee?.who.startsWith("participant:") ? [visee.who.slice("participant:".length)] : [],
        callerId: params.callerId,
        callerIsGm: true,
        locale: params.locale,
        skipBudget: true,
        // V4-197 (Égide arcanique) : la suite lit le niveau de l'emplacement du sort.
        apresUnSort: { niveau: slotLevel },
      });
      if (r.ok && r.changes.length > 0) facts.push(`${suite.label} : ${r.changes.join(" ")}`.trim());
    }
  }
  // V4-197 (Foulée des fées, Magie envoûtante) : une suite que la phrase nomme (« foulée brumeuse, provocatrice »), parmi
  // celles que ce sort propose (hors celles jouées d'office) ; sa cible, la créature nommée, sinon le personnage.
  if (params.campaignId) {
    const infoDuSort = { school: spell.school ?? null, slotLevel, heals: spell.genre === "heal", classLists: spell.listes ?? [], spellKey: spell.key, castByAction: (spell.castingTime?.unit ?? "action") === "action", damageTypes: typesInfliges };
    const nommee = suiteNommeeDansLaPhrase(params.text ?? "", proposalsAfterSpell(ctx.sheet.features, infoDuSort).filter((x) => !x.dOffice && !x.apresUnSoin));
    if (nommee) {
      const lignes = nommee.cible && running ? await listCombatParticipants(supabase, running.id) : [];
      const autres = lignes.filter((l) => l.entity_id !== ctx.entityId);
      const i = nommeDansLaPhrase(params.text ?? "", autres.map((l) => l.label));
      // V4-197 (Magie envoûtante) : une suite qui téléporte le personnage ; la place se choisit d'après la phrase, comme un sort.
      const tp = ctx.sheet.features.find((f) => f.key === nommee.ruleKey)?.activation?.activations.find((a) => a.id === nommee.activationId)?.effects.find((e) => e.action === "teleport" && e.who === "self");
      let destination: { x: number; y: number } | undefined;
      if (tp && tp.action === "teleport" && running) {
        const [lu, scene] = await Promise.all([lireTourDuPj(supabase, { campaignId: params.campaignId, entityId: ctx.entityId }), getSceneState(supabase, params.campaignId)]);
        if (lu && scene) {
          const presents = lu.lignes.filter((l) => l.id !== lu.ligne.id && (l.hp_current ?? 1) > 0).map((l) => ({ id: l.id, nom: l.label }));
          const choix = await choisirArriveeSolo(supabase, { lu, scene, but: butDeTeleportation(params.text ?? "", presents), text: params.text ?? "", porteeM: tp.range_m, compagnonsMax: 0 });
          if (!("refus" in choix)) {
            destination = choix.destination;
            Object.assign(zonesForcees, choix.zones);
          }
        }
      }
      const r = await activateFeature(supabase, {
        entityId: ctx.entityId,
        campaignId: params.campaignId,
        ruleKey: nommee.ruleKey,
        activationId: nommee.activationId,
        variantId: null,
        targetParticipantIds: i !== null ? [autres[i]!.id] : [],
        callerId: params.callerId,
        callerIsGm: true,
        locale: params.locale,
        skipBudget: true,
        ...(destination ? { destination } : {}),
        apresUnSort: { niveau: slotLevel },
      });
      facts.push(r.ok ? `${nommee.label} : ${r.changes.join(" ")}`.trim() : `${nommee.label} : sans effet (${r.reason === "no_teleport" ? "aucune téléportation à prolonger" : r.reason}).`);
      // V4-197 (Magie envoûtante) : la suite téléporte (la foulée offerte) ; l'option qui suit cette téléportation, si la phrase la nomme.
      const apres = ctx.sheet.features.flatMap((f) => (f.activation?.activations ?? []).filter((a) => a.after_teleport?.rules.includes(nommee.ruleKey)).map((a) => ({ ruleKey: f.key, activationId: a.id, label: a.label.fr ?? a.id })));
      const option = r.ok ? suiteNommeeDansLaPhrase(params.text ?? "", apres) : null;
      if (option) {
        const o = await activateFeature(supabase, { entityId: ctx.entityId, campaignId: params.campaignId, ruleKey: option.ruleKey, activationId: option.activationId, variantId: null, targetParticipantIds: [], callerId: params.callerId, callerIsGm: true, locale: params.locale, skipBudget: true });
        if (o.ok) facts.push(`${option.label} : ${o.changes.join(" ")}`.trim());
      }
    }
  }
  // V4-218 : un sort qui soigne agit aussi sur ce que les afflictions tiennent (sevrage, poison, peur).
  if (params.campaignId && estUnRemede(spell.key)) {
    const cible = !target || target.id === `entity:${ctx.entityId}` ? ctx.entityId : target.id;
    try {
      facts.push(...(await soignerParLeSort(supabase, { campaignId: params.campaignId, worldId: params.worldId, callerId: params.callerId, cible, sort: spell.key })));
    } catch (e) {
      // Le sort est joué et payé ; l'affliction, elle, n'a pas bougé.
      console.error("V4-218 : affliction non soignée par un sort", spell.key, e);
    }
  }
  // V4-195 (Toile d'araignée) : un sort de feu qui atteint une toile sur le plan y met le feu, case par case.
  const typeDuSort = (detail.damage as { damage_type?: string } | undefined)?.damage_type ?? premierEffet?.summary.damageType;
  if (combatDuSort && target && params.campaignId && typeDuSort === "fire") {
    try {
      facts.push(...(await feuDuPjSurLesToiles(supabase, { campaignId: params.campaignId, combatId: combatDuSort, pcEntityId: ctx.entityId, cibleId: target.id, zone: spell.area ?? null })));
    } catch (e) {
      // Le sort est joué ; la toile, elle, n'a pas pris feu.
      console.error("V4-195 : toile non enflammée en solo", combatDuSort, e);
    }
  }
  return { facts, detail, effects, runtimeBefore, ...(zoneForcee ? { zoneForcee } : {}), ...(aConsumer || sacChange || objet?.sort.lancer.consomme ? { inventoryBefore: ctx.inventoryData ?? null } : {}), ...(Object.keys(zonesForcees).length > 0 ? { zonesForcees } : {}) };
}

/** V4-134 — ce que la Métamagie a fait, en phrases pour le récit et l'écran. */
function faitsDeMetamagie(m: CastSpellOutcome["metamagie"], sort: string, subtil: boolean): string[] {
  if (!m) return [];
  const out: string[] = [];
  if (m.ids.length > 0) {
    const noms = m.ids.map((id) => metamagie(id).nom);
    out.push(`Métamagie sur ${sort} : ${listeFr(noms)}${m.points > 0 ? ` (${m.points} point${m.points > 1 ? "s" : ""} de sorcellerie)` : ""}${m.gratuite ? ` ; Apothéose arcanique : ${metamagie(m.gratuite).nom} ne coûte rien` : ""}.`);
  }
  if (m.relances !== undefined) out.push(m.relances > 0 ? `Sort renforcé : ${m.relances} dé${m.relances > 1 ? "s" : ""} de dégâts relancé${m.relances > 1 ? "s" : ""}.` : "Sort renforcé : aucun dé assez faible pour être relancé.");
  if (m.damageType) out.push(`Sort transmuté : les dégâts deviennent ${DAMAGE_TYPE_FR[m.damageType] ?? m.damageType}.`);
  if (m.ids.includes("distant")) out.push(`Sort distant : la portée de ${sort} est doublée (contact : 9 m).`);
  if (m.ids.includes("extended")) out.push(`Sort étendu : la durée de ${sort} est doublée (24 heures au plus).`);
  if (subtil && m.ids.includes("subtle")) out.push(`Sort subtil : ni parole ni geste ; personne ne voit ${sort} se lancer.`);
  for (const id of m.ignorees ?? []) out.push(`${metamagie(id).nom} ne s'applique pas à ${sort} : écarté, aucun point dépensé.`);
  return out;
}

/** V3.2-222 — le don Mage de guerre : les gestes d'un sort se font armes ou bouclier en main. */
const WAR_CASTER = "war-caster";

/** V3.2-222 — ce que le lanceur tient en main : armes (deux mains selon la propriété ou l'emplacement), bouclier, focalisation, le reste. */
export function objetsTenus(ctx: CharacterActionContext): ObjetTenu[] {
  return (ctx.inventoryData?.items ?? []).filter(tenuEnMain).map((item) => {
    const cle = "ref" in item && item.ref.kind === "rule" ? item.ref.key : null;
    const arme = cle ? ctx.weaponByKey[cle] : null;
    if (cle === "shield") return { bouclier: true };
    if (arme) return { arme: { deuxMains: arme.properties.includes("two-handed") || item.slot === "two_hands" } };
    return estFocalisation(`${cle ?? ""} ${itemLabel(item, ctx.ruleNameByKey)}`) ? { focalisation: true } : {};
  });
}

/** Les états du personnage dans son état de jeu (Bâillonné, sous Silence…). */
function etatsDe(state: Json | null): string[] {
  const conditions = state !== null && typeof state === "object" && !Array.isArray(state) ? state.conditions : undefined;
  return Array.isArray(conditions) ? conditions.filter((c): c is string => typeof c === "string") : [];
}

/** V4-401 : la matière et la facture d'un objet assemblé changent ce qu'il vaut. */
const valeurEnPo = (prix: number | null, item: InventoryItem): number | null => (prix === null ? null : prix * facteurDeValeur(item));

/** Le prix unitaire d'un objet de règle en pièces d'or, s'il est connu (sinon on ne juge pas sa valeur). */
function prixEnPo(ctx: CharacterActionContext, cle: string | null): number | null {
  const cout = cle ? ctx.costByKey[cle] : null;
  if (!cout) return null;
  const taux: Record<string, number> = { cp: 0.01, sp: 0.1, ep: 0.5, gp: 1, pp: 10 };
  const t = taux[cout.unit.toLowerCase()];
  return t === undefined ? null : cout.quantity * t;
}

/**
 * V3.2-222 — la composante coûteuse, si le réglage de la partie l'exige :
 * `null` (rien à vérifier, ou présente et gardée), `{ itemId }` (présente, et
 * le sort la consume), `"manquante"` (refus). Le réglage n'est lu que pour un
 * sort qui a une telle composante.
 */
async function composanteExigee(
  supabase: TypedClient,
  ctx: CharacterActionContext,
  campaignId: string | null,
  material: SpellMaterial | undefined
): Promise<{ itemId: string } | "manquante" | null> {
  const couteuse = composanteCouteuse(material);
  if (!couteuse || !campaignId) return null;
  const reglages = await readTableSettings(supabase, campaignId);
  if (reglages === "not_found" || !reglages.solo_costly_components) return null;
  const objets = (ctx.inventoryData?.items ?? []).map((item) => {
    const cle = "ref" in item && item.ref.kind === "rule" ? item.ref.key : null;
    return { id: item.id, nom: `${cle ?? ""} ${itemLabel(item, ctx.ruleNameByKey)}`, qty: item.qty, valeurPo: valeurEnPo(prixEnPo(ctx, cle), item) };
  });
  const trouve = trouverComposante(couteuse, objets);
  if (!trouve) return "manquante";
  return couteuse.consumee ? { itemId: trouve.id } : null;
}

/** V3.2-222 — le sort a consumé sa composante : un exemplaire de moins dans le sac (contrôle de version, comme un consommable). */
async function consumerComposante(supabase: TypedClient, ctx: CharacterActionContext, itemId: string, sort: string): Promise<string> {
  const row = ctx.inventoryBlockRow;
  const data = ctx.inventoryData;
  const objet = data?.items.find((i) => i.id === itemId);
  if (!row || !data || !objet) throw new Error(`V3.2-222 : composante ${itemId} introuvable au moment de la retirer`);
  const reste = objet.qty - 1;
  const items = reste > 0 ? data.items.map((i) => (i.id === itemId ? { ...i, qty: reste } : i)) : data.items.filter((i) => i.id !== itemId);
  const ecrit = await updateBlockWithVersionCheck(supabase, {
    id: row.id,
    expectedVersion: row.version,
    display: row.display,
    data: { ...data, items } as unknown as Json,
    visibilityLevel: row.visibility_level,
    visibilityScopeId: row.visibility_scope_id,
  });
  if (!ecrit) {
    console.error("V3.2-222 : l'inventaire a changé entre-temps, la composante consumée n'est pas retirée", ctx.entityId, itemId);
    return `${sort} consume ${itemLabel(objet, ctx.ruleNameByKey)}, mais le sac a changé entre-temps : retire-le à la main.`;
  }
  return `${sort} consume ${itemLabel(objet, ctx.ruleNameByKey)} : retiré du sac.`;
}

/** V3.2-219 : l'aptitude Savoir rituel du magicien — un rituel du grimoire part sans être préparé. */
const RITUAL_ADEPT = "wizard-ritual-adept";

const DAMAGE_TYPE_FR: Record<string, string> = {
  acid: "acide",
  cold: "froid",
  fire: "feu",
  lightning: "foudre",
  poison: "poison",
  thunder: "tonnerre",
  force: "force",
  necrotic: "nécrotique",
  radiant: "radiant",
  psychic: "psychique",
};

/** V3.2-213, V4-55 — ce que dit la charge d'effets du sort résolu (surcharges de la variante comprises), et son rebond (H14). */
async function summaryOf(
  supabase: TypedClient,
  rulesetId: string,
  spellKey: string,
): Promise<{ summary: SpellSummary; leap: { range_m: number } | null; savesOnHit: Ability[]; variantesDuBuff: { id: string; def: DurableEffect }[]; eclats: ReturnType<typeof eclatsDuSort>; varianteNommee: (texte: string) => { id: string; label: string } | null; nonConsentante: (variante: string | null) => Ability | null } | null> {
  const resolved = await resolveEntryBlocksInRuleset(supabase, rulesetId, spellKey);
  const effets = zEffectsBlockData.safeParse(resolved?.blocksByType.get("effects"));
  if (!effets.success) return null;
  // V4-192 (Protection contre l'énergie) : les variantes d'un sort qui pose un effet qui dure, chacune son effet.
  const variantesDuBuff = (effets.data.variants ?? []).flatMap((v) => {
    const premier = v.effects?.[0];
    const def = premier?.action === "apply_effect" ? effets.data.durable_effects.find((d) => d.id === premier.effect) : undefined;
    return def ? [{ id: v.id, def }] : [];
  });
  // V4-120 : les sauvegardes que la touche d'une attaque de sort impose (Rayon empoisonné) : la cible y répond avec sa fiche.
  // V4-195 (Couteau de glace) : la sauvegarde qui s'étend autour de la cible, jouée à part, touché ou raté.
  return { summary: spellSummary(effets.data), leap: effets.data.leap ?? null, savesOnHit: sauvegardesALaTouche(effets.data), variantesDuBuff, eclats: eclatsDuSort(effets.data), varianteNommee: (texte) => {
      const id = varianteDansLaPhrase(effets.data, texte);
      const v = id ? (effets.data.variants ?? []).find((x) => x.id === id) : undefined;
      return v ? { id: v.id, label: v.label.fr ?? v.label.en ?? v.id } : null;
    },
    // V4-195 (Agrandissement/rapetissement) : la sauvegarde d'une cible non consentante, si la liste jouée en demande une.
    nonConsentante: (variante) => {
      const liste = (variante ? effets.data.variants?.find((v) => v.id === variante)?.effects : undefined) ?? effets.data.effects;
      const noeud = liste.find((e) => e.action === "apply_effect" && e.unwilling_save);
      return noeud?.action === "apply_effect" && noeud.unwilling_save ? abilityKey(noeud.unwilling_save.ability) : null;
    } };
}

/**
 * V4-195 (Malédiction) — les dés de dégâts qu'un sort du personnage ajoute à une cible qu'il blesse, d'après ce
 * qu'il lui a posé (`desSurLaCibleDuSort`) : lancés par le serveur, à part du jet commun du sort. Une lecture des
 * marques de la cible, seulement si la fiche a un tel modificateur.
 */
async function desEnPlusSurLaCible(supabase: TypedClient, ctx: CharacterActionContext, cible: { id: string; label: string }): Promise<{ effects: ResolvedEffect[]; facts: string[] }> {
  const out: { effects: ResolvedEffect[]; facts: string[] } = { effects: [], facts: [] };
  if (!(ctx.sheet.situationalModifiers ?? []).some((m) => m.target === "damage.spell_target")) return out;
  const faits = await marquesDeLaCibleSolo(supabase, { ctx, targetId: cible.id });
  for (const d of faits ? desSurLaCibleDuSort(ctx.sheet, faits) : []) {
    const jet = lancerUnDeDeBonus(d, serverRng).total;
    if (jet <= 0) continue;
    out.effects.push({ action: "deal_damage", who: cible.id, amount: jet, ...(d.damageType ? { damage_type: d.damageType } : {}) });
    out.facts.push(`${d.label} : ${cible.label} subit ${jet} dégâts${d.damageType ? ` ${DAMAGE_TYPE_FR[d.damageType] ?? d.damageType}s` : ""} de plus.`);
  }
  return out;
}

/**
 * V4-195 (Lueur d'espoir) — la cible d'un soin reçoit-elle le maximum ? Un effet qui dure qu'elle porte
 * (sa fiche, ou sa ligne de combat) a le modificateur `heal.received_max`.
 */
async function soigneeAuMax(supabase: TypedClient, p: { campaignId: string | null | undefined; cible: IntentTargetDetail | undefined; combatId: string | null }): Promise<boolean> {
  if (!p.campaignId || !p.cible) return false;
  const entityIds: string[] = [];
  const participantIds: string[] = [];
  if (p.cible.id.startsWith("entity:")) entityIds.push(p.cible.id.slice("entity:".length));
  else if (p.cible.id.startsWith("participant:")) {
    const id = p.cible.id.slice("participant:".length);
    participantIds.push(id);
    const ligne = p.combatId ? (await listCombatParticipants(supabase, p.combatId)).find((l) => l.id === id) : undefined;
    if (ligne?.entity_id) entityIds.push(ligne.entity_id);
  } else return false;
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds, participantIds });
  return rows.some((r) => Array.isArray(r.modifiers) && r.modifiers.some((m) => typeof m === "object" && m !== null && !Array.isArray(m) && m.target === "heal.received_max"));
}

/** V3.2-213 — les défenses connues d'une cible (fiche allégée d'un PNJ), pour choisir l'énergie à sa place. Sans fiche : rien de connu. */
async function knownDefensesOf(supabase: TypedClient, target: IntentTargetDetail): Promise<KnownDefenses | null> {
  if (!target.id.startsWith("entity:")) return null;
  const [bloc] = await listBlocksByTypeForEntities(supabase, [target.id.slice("entity:".length)], "statblock");
  const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  return fiche?.success && fiche.data.defenses ? defensesFromStatBlock(fiche.data.defenses) : null;
}

/**
 * V3.2-213 — le rebond de l'Orbe chromatique : « si vous obtenez le même nombre
 * sur au moins deux des d8, l'orbe rebondit vers une autre cible de votre choix
 * dans un rayon de 9 m de la cible ». Nouveau jet d'attaque, nouveaux dégâts,
 * aucun emplacement de plus ; au plus autant de rebonds que le niveau de
 * l'emplacement, jamais deux fois la même créature. Les cibles nommées par le
 * joueur d'abord, sinon les adversaires du combat en cours ; hors combat,
 * seulement les nommées. Les dégâts d'un rebond partent comme ceux d'une zone :
 * un effet par cible, avec leur type.
 */
/**
 * V4-195 (Couteau de glace) — la sauvegarde qui s'étend autour de la cible : la cible et chaque créature à
 * `rayonM` mètres d'elle, lues sur le plan (le lanceur compris s'il s'y tient), sans plan la cible seule.
 * Un seul jet de dégâts (`sharedDice`), une sauvegarde par créature, par l'exécuteur unique. Coût : la lecture
 * du plan de `ciblesDeZoneDuPj`, et une lecture de sauvegarde par voisine.
 */
async function eclatsDuSortSolo(
  supabase: TypedClient,
  p: {
    ctx: CharacterActionContext;
    who: string;
    spellKey: string;
    spellLabel: string;
    eclats: NonNullable<ReturnType<typeof eclatsDuSort>>;
    target: IntentTargetDetail;
    campaignId: string | null;
    worldId: string;
    locale: Locale;
    presents: readonly IntentTargetDetail[];
    saveDc: number;
    slotLevel: number;
  }
): Promise<{ facts: string[]; effects: ResolvedEffect[]; detail: { id: string; passed: boolean; damage: number }[] }> {
  const ability = abilityKey(p.eclats.effet.ability) ?? "dex";
  const soiMeme: IntentTargetDetail = { id: p.ctx.entityId, label: p.who, ac: null, hpCurrent: null, source: "combat" };
  const surLePlan = p.campaignId
    ? await ciblesDeZoneDuPj(supabase, { campaignId: p.campaignId, casterEntityId: p.ctx.entityId, aimId: p.target.id, zone: { shape: "sphere", size: p.eclats.rayonM, origin: "point" }, presents: p.presents }).catch((e: unknown) => {
        // L'éclat explose quand même : sans plan lisible, sur la cible seule.
        console.error("Éclats du sort non lus sur le plan", e);
        return null;
      })
    : null;
  const ids = surLePlan ? [p.target.id, ...surLePlan.filter((id) => id !== p.target.id)] : [p.target.id];
  const cibles = ids.flatMap((id) => (id === p.ctx.entityId ? [soiMeme] : id === p.target.id ? [p.target] : p.presents.filter((t) => t.id === id)));
  const actors: Record<string, TriggerActorState> = {};
  for (const c of cibles) {
    const lu =
      c.id === p.ctx.entityId
        ? { bonus: p.ctx.sheet.savingThrows[ability].mod, selonEtats: null }
        : await saveBonusOf(supabase, { target: c, ability, campaignId: p.campaignId, worldId: p.worldId, locale: p.locale, source: { sort: true, etats: [] } });
    actors[c.id] = { conditions: [], features: [], numbers: { [`save.${ability}`]: lu.bonus }, ...(lu.selonEtats ? { saveOutcomes: { [ability]: lu.selonEtats } } : {}) };
  }
  const nombresDuLanceur = { "slot.level": p.slotLevel, spell_save_dc: p.saveDc };
  const lanceur = actors[p.ctx.entityId];
  actors[p.ctx.entityId] = lanceur ? { ...lanceur, numbers: { ...lanceur.numbers, ...nombresDuLanceur } } : { conditions: [], features: [], numbers: nombresDuLanceur };
  const joue = runEffectList({
    parUnSort: true,
    effects: [{ ...p.eclats.effet, who: "target" }],
    durableEffects: [],
    actorId: p.ctx.entityId,
    targetIds: cibles.map((c) => c.id),
    ctx: { actors },
    originId: `spell:${p.spellKey}`,
    currentTurn: null,
    round: null,
    rng: serverRng,
    locale: p.locale,
    sharedDice: true,
  });
  if (!joue.ok) {
    console.error("Éclats du sort injouables par l'exécuteur", p.spellKey, joue.reason, joue.detail);
    return { facts: [`${p.spellLabel} : l'explosion n'est pas jouée par le moteur.`], effects: [], detail: [] };
  }
  const facts = [`${p.spellLabel} explose : ${listeFr(cibles.map((c) => (c.id === p.ctx.entityId ? `${p.who} (le lanceur)` : c.label)))} — sauvegarde de ${ABILITY_LABELS[ability]} DD ${p.saveDc}.`];
  const effects: ResolvedEffect[] = [];
  const detail: { id: string; passed: boolean; damage: number }[] = [];
  for (const c of cibles) {
    const jet = joue.effects.find((e): e is Extract<ResolvedEffect, { action: "saving_throw" }> => e.action === "saving_throw" && e.who === c.id);
    const coups = joue.effects.filter((e): e is Extract<ResolvedEffect, { action: "deal_damage" }> => e.action === "deal_damage" && e.who === c.id);
    const total = coups.reduce((n, e) => n + Math.max(0, e.amount), 0);
    effects.push(...coups);
    detail.push({ id: c.id, passed: jet?.passed ?? true, damage: total });
    // ADR 0118 §5 : ni le dé ni le total de la cible, seulement l'issue.
    facts.push(`${c.label} : sauvegarde ${jet?.automatic ? "ratée d'office (ses états)" : jet?.passed ? "réussie" : "ratée"}${total > 0 ? `, ${total} dégâts${coups[0]?.damage_type ? ` (${DAMAGE_TYPE_FR[coups[0].damage_type] ?? coups[0].damage_type})` : ""}` : ", aucun dégât"}.`);
  }
  return { facts, effects, detail };
}

async function leapSpell(
  supabase: TypedClient,
  p: {
    ctx: CharacterActionContext;
    spell: SpellOption;
    slotLevel: number;
    campaignId: string | null;
    castBase: { entityId: string; campaignId: string | null; spellKey: string; slotLevel: number; actorUserId: string; locale: Locale };
    advantage: AdvantageState;
    firstDamageTrace: readonly { text: string; value: number }[];
    firstTarget: IntentTargetDetail;
    named: readonly IntentTargetDetail[];
    extraNamed: readonly IntentTargetDetail[];
    damageType: string | undefined;
    rangeM: number;
  }
): Promise<{ facts: string[]; effects: ResolvedEffect[]; detail: Record<string, unknown>[] }> {
  const facts: string[] = [];
  const effects: ResolvedEffect[] = [];
  const detail: Record<string, unknown>[] = [];
  if (!matchingDice(p.firstDamageTrace, 8)) return { facts, effects, detail };

  const running = p.campaignId ? ((await listCombatsForCampaign(supabase, p.campaignId)).find((c) => c.status === "running") ?? null) : null;
  const lignes = running ? await listCombatParticipants(supabase, running.id) : [];
  const pj = lignes.find((l) => l.entity_id === p.ctx.entityId) ?? null;
  const cleDe = (l: (typeof lignes)[number]) => `participant:${l.id}`;
  const ligneDe = (id: string) => lignes.find((l) => cleDe(l) === id || (l.entity_id !== null && id === `entity:${l.entity_id}`)) ?? null;
  const posDe = (id: string) => {
    const l = ligneDe(id);
    return l && typeof l.pos_x === "number" && typeof l.pos_y === "number" ? { x: l.pos_x, y: l.pos_y } : null;
  };
  const enCandidat = (t: { id: string; label: string }): LeapCandidate => ({ id: ligneDe(t.id) ? cleDe(ligneDe(t.id)!) : t.id, label: t.label, pos: posDe(t.id) });
  const adversaires = lignes
    .filter((l) => l.id !== pj?.id && (pj === null || l.is_ally !== pj.is_ally) && (l.hp_current ?? 1) > 0 && !l.hidden_from_players)
    .map((l) => ({ id: cleDe(l), label: l.label, pos: typeof l.pos_x === "number" && typeof l.pos_y === "number" ? { x: l.pos_x, y: l.pos_y } : null }));
  const nommes = [...p.named, ...p.extraNamed].map(enCandidat);

  let depuis = enCandidat(p.firstTarget);
  const deja = new Set<string>([depuis.id, p.firstTarget.id]);
  let rebondsRestants = Math.max(1, p.slotLevel);
  let trace = p.firstDamageTrace;
  while (rebondsRestants > 0 && matchingDice(trace, 8)) {
    const suivante = nextLeapTarget({ from: depuis, named: nommes, candidates: adversaires, already: deja, rangeM: p.rangeM });
    if (!suivante) {
      facts.push(`Deux dés identiques : ${p.spell.label} pourrait rebondir, mais aucune autre cible n'est à ${p.rangeM} m.`);
      break;
    }
    rebondsRestants -= 1;
    deja.add(suivante.id);
    const ligne = ligneDe(suivante.id);
    const ac = ligne?.ac ?? null;
    const jet = await rollSpellAttack(supabase, { entityId: p.ctx.entityId, campaignId: p.campaignId, spellKey: p.spell.key, advantage: p.advantage, locale: p.castBase.locale });
    if ("error" in jet) break;
    const verdict = attackVerdict(jet.attack, ac);
    facts.push(
      `Deux dés identiques : ${p.spell.label} rebondit vers ${suivante.label} : ${jet.attack.total} (dé : ${jet.attack.trace[0]?.value ?? jet.attack.total})` +
        (ac === null ? "" : ` contre CA ${ac} — ${verdict === "hit" ? "touché" : "raté"}`) +
        "."
    );
    if (verdict !== "hit") {
      detail.push({ target_id: suivante.id, verdict });
      break;
    }
    // Les dégâts du rebond : aucun emplacement (`free`), la montée en puissance de l'emplacement dépensé.
    const degats = await castSpell(supabase, { ...p.castBase, free: true, critical: jet.attack.isCritical, ...(p.damageType ? { damageType: p.damageType } : {}) });
    if ("error" in degats || !degats.damage) break;
    facts.push(`Dégâts sur ${suivante.label} : ${degats.damage.total}.`);
    effects.push({ action: "deal_damage", who: suivante.id, amount: degats.damage.total, ...(p.damageType ? { damage_type: p.damageType } : {}) });
    detail.push({ target_id: suivante.id, verdict, damage: degats.damage.total });
    depuis = suivante;
    trace = degats.damage.trace;
  }
  return { facts, effects, detail };
}
