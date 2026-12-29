import { actionDeFiche } from "@/src/core/rules/actionDeCreature";
import { deleteFeatureEffect, listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import "server-only";
import { chiffrerLeConvoque } from "@/src/server/services/convoqueALaTable";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import {
  abilityModifier,
  canPauseCombat,
  resumedCombatStatus,
  rollInitiative,
  startCombat as computeStartCombat,
} from "@/src/core/rules/combat";
import type { Rng } from "@/src/core/dice/rng";
import { mergeRuntimeState, type RuntimeStatePatch } from "@/src/core/rules/runtimeState";
import { zRuntimeState, type Concentration } from "@/src/core/schemas/runtimeState";
import type { ActionsBlockData, LegendaryActionsBlockData, StatBlockBlockData, TraitsBlockData } from "@/src/core/schemas/rule-blocks";
import {
  deleteCombat,
  deleteCombatParticipant,
  getActiveCombatForCampaign,
  getCombatById,
  getCombatParticipantById,
  insertCombat,
  insertCombatParticipant,
  listCombatParticipants,
  listCombatsForCampaign,
  listPlayerCombatViewRows,
  updateCombat,
  updateCombatParticipant,
  type CombatParticipantRow,
  type CombatRow,
} from "@/src/server/repos/combats";
import { getRulesetEntryByKey, listBlocksForRulesetEntry, listTranslationsForEntries } from "@/src/server/repos/rules";
import { entryNameFrom, getRuleEntryForWorld, listChainEntries } from "@/src/server/services/rules";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { fireTriggersForCombatTurn } from "@/src/server/services/combatTriggers";
import { getEntityById } from "@/src/server/repos/entities";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { rayonDeLAuraDuPaladin } from "@/src/core/rules/auras";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { putRuntimeState } from "@/src/server/repos/runtimeState";
import { EvenementRefuse, nextEventSeq, insertSessionEvent } from "@/src/server/repos/sessions";
import { getCampaign } from "@/src/server/services/campaigns";
import { getCampaignById, getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { expiredMasteryMarkers } from "@/src/core/rules/weaponMastery";
import { sansSoinsBloques } from "@/src/core/rules/soinsBloques";
import { DODGE_MARKER, parseAideMarker } from "@/src/core/rules/actionsCommunes";
import { lireSelle, MARQUE_SELLE_SECOUEE, montureControlee, porteurDeLEsquive } from "@/src/core/rules/combatsParticuliers";
import { avecHauteur } from "@/src/core/rules/enVol";
import { rechargeAbilitiesFrom, rollRechargesAtTurnStart } from "@/src/core/rules/creatureRecharge";
import { MARQUE_REGENERE_A_ZERO } from "@/src/core/rules/legendaires";
import { serverRng } from "@/src/server/services/rng";
import { advanceTurnSkipping, estObjetDeSort, isOutOfFight, retreatTurnSkipping } from "@/src/core/rules/targeting";
import { offreVigilant } from "@/src/core/rules/vigilant";
import { CLE_DECALAGE_SECOND_TOUR, ouvrirLeSecondTour, prochainTourAvecReflexes, type SecondTourDansLOrdre } from "@/src/core/rules/roublard";
import { turnUsageOf } from "@/src/core/rules/rollWindow";
import { ownTurnStamp } from "@/src/core/rules/turnBudget";
import { noterLesSecondsTours, secondsToursDuRound } from "@/src/server/services/reflexesDeVoleur";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { decideCombatAccess, type CombatAccess } from "@/src/core/permissions/combatAccess";
import { cancelPendingSaveRequestsForCombat } from "@/src/server/repos/saveRequests";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { listRuntimeStatesForCampaign } from "@/src/server/repos/runtimeState";
import { minutesDepuisLaMort, zDateDeMort, type DateDeMort } from "@/src/core/rules/relever";
import { getOrInitializeRuntimeState, resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { DEFAULT_LOCALE, type Locale } from "@/src/i18n/request";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { advanceSceneTime } from "@/src/core/rules/scene";
import { minutesDeCombat } from "@/src/core/rules/elapsed";
import { cleDEtat, combinerTous, profilDEtats, testSelonEtats } from "@/src/core/rules/etats";
import { litLeSoleil, modificateursDesTraits, testAuSoleil } from "@/src/core/rules/situation";
import { ligneEnPleinSoleil } from "@/src/server/services/pleinSoleil";

type TypedClient = SupabaseClient<Database>;

export { orderParticipants } from "@/src/server/services/combatOrder";
import { orderParticipants } from "@/src/server/services/combatOrder";

/** CA/PV max d'un monstre du ruleset, lus depuis son bloc `stat_block` deja extrait — `null` si l'entree ou son bloc sont introuvables (ruleset custom sans ce monstre). */
async function getMonsterCombatStats(
  supabase: TypedClient,
  rulesetId: string,
  entryKey: string
): Promise<{ ac: number; hpMax: number; dexMod: number; /** V4-190 : ses traits (Sensibilité au soleil). */ traits: readonly { name: string }[] } | null> {
  const entry = await getRulesetEntryByKey(supabase, rulesetId, entryKey);
  if (!entry) return null;
  const blocks = await listBlocksForRulesetEntry(supabase, entry.id);
  const statBlock = blocks.find((b) => b.block_type === "stat_block");
  if (!statBlock) return null;
  const data = statBlock.data as unknown as StatBlockBlockData;
  const traits = (blocks.find((b) => b.block_type === "traits")?.data as unknown as TraitsBlockData | undefined)?.traits ?? [];
  return { ac: data.armor_class, hpMax: data.hit_points, dexMod: abilityModifier(data.abilities.dex), traits };
}

export async function initiativeForParticipant(
  supabase: TypedClient,
  participant: CombatParticipantRow,
  campaignId: string,
  locale: Locale,
  /**
   * V4-190 — la créature est-elle en plein soleil ? Lu seulement si ses traits le demandent (Sensibilité au soleil :
   * l'initiative est un test de Dextérité). Solo : la météo et l'heure ; table : la pastille « Plein soleil » ou le Nimbe sacré. Absent : rien.
   */
  auSoleil?: () => Promise<boolean>,
): Promise<{ mod: number; advantage: "normal" | "advantage" | "disadvantage" }> {
  const lu = await initiativeDeLaFiche(supabase, participant, campaignId, locale);
  const traits = modificateursDesTraits(lu.traits);
  const soleil = auSoleil && litLeSoleil(traits, ["check"]) ? testAuSoleil(traits, await auSoleil()).avantage : "normal";
  // V4-105 (suite) — les états de sa ligne, pour un PJ comme pour un PNJ (CAP §2 ter) : Neutralisé, Empoisonné (désavantage), Invisible (avantage).
  const cles = Array.isArray(participant.conditions) ? participant.conditions.filter((c): c is string => typeof c === "string") : [];
  if (cles.length === 0) return { mod: lu.mod, advantage: combinerTous(lu.advantage, soleil) };
  const etats = testSelonEtats(profilDEtats({ conditions: cles.map((key) => ({ key, sourceId: null })), definitions: await definitionsDEtatsDeLaCampagne(supabase, campaignId) }), { ability: "dex", initiative: true });
  return { mod: lu.mod, advantage: combinerTous(lu.advantage, etats.avantage, soleil) };
}

/**
 * V4-190 — à la table : la ligne est-elle en plein soleil ? La pastille « Plein soleil » du combat, sinon l'aura d'un
 * Nimbe sacré (sur le plan ou dite à la main, `ligneEnPleinSoleil`). Le combat, ses lignes et les PJ sont lus une
 * fois, à la demande : rien pour un combat sans créature sensible au soleil.
 */
function soleilALaTable(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; lignes?: readonly CombatParticipantRow[] },
): (ligne: CombatParticipantRow) => () => Promise<boolean> {
  let contexte: Promise<{ lighting: string | null; lignes: readonly CombatParticipantRow[]; pcs: Set<string> }> | null = null;
  const lire = () =>
    (contexte ??= Promise.all([getCombatById(supabase, p.combatId), p.lignes ?? listCombatParticipants(supabase, p.combatId), listCampaignCharacters(supabase, p.campaignId)]).then(([c, lignes, persos]) => ({
      lighting: c?.lighting ?? null,
      lignes,
      pcs: new Set(persos.filter((x) => x.is_pc).map((x) => x.entity_id)),
    })));
  return (ligne) => async () => {
    const c = await lire();
    return ligneEnPleinSoleil(supabase, { campaignId: p.campaignId, lighting: c.lighting, lignes: c.lignes, pcEntityIds: c.pcs, ligne, callerIsGm: true });
  };
}

async function initiativeDeLaFiche(
  supabase: TypedClient,
  participant: CombatParticipantRow,
  campaignId: string,
  locale: Locale
): Promise<{ mod: number; advantage: "normal" | "advantage" | "disadvantage"; traits?: readonly { name: string }[] }> {
  if (participant.source_kind === "entity" && participant.entity_id) {
    const ctx = await resolveCharacterActionContext(supabase, participant.entity_id, campaignId, locale);
    // L'initiative de la fiche : la Dextérité, plus ce que ses règles posent sur `initiative` (Athlète accompli : l'avantage).
    if (ctx) return { mod: ctx.sheet.initiative.mod, advantage: ctx.sheet.initiative.rollState };
    // ADR 0121 : un PNJ à fiche allégée (bloc `statblock`, sans fiche de personnage) lance avec sa Dextérité, plus avec 0.
    const statblock = (await listBlocksByTypeForEntities(supabase, [participant.entity_id], "statblock"))
      .map((b) => zStatblockBlockData.safeParse(b.data))
      .find((r) => r.success);
    return { mod: statblock?.success ? abilityModifier(statblock.data.abilities.dex) : 0, advantage: "normal", ...(statblock?.success ? { traits: statblock.data.traits ?? [] } : {}) };
  }
  if (participant.source_kind === "statblock" && participant.rule_key) {
    const campaign = await getCampaign(supabase, campaignId);
    if (!campaign) return { mod: 0, advantage: "normal" };
    const stats = await getMonsterCombatStats(supabase, campaign.rulesetId, participant.rule_key);
    return { mod: stats?.dexMod ?? 0, advantage: "normal", traits: stats?.traits ?? [] };
  }
  return { mod: 0, advantage: "normal" }; // saisie libre (piege...) : le MJ fixe l'initiative a la main.
}

export type ParticipantCharacteristics =
  | { kind: "monster"; statBlock: StatBlockBlockData; traits?: TraitsBlockData; actions?: ActionsBlockData; legendaryActions?: LegendaryActionsBlockData }
  | { kind: "character"; entityId: string }
  | { kind: "none" };

const NO_CHARACTERISTICS: ParticipantCharacteristics = { kind: "none" };

/**
 * Caracteristiques completes d'un participant, pour le derouleur
 * "Caracteristiques" de l'ecran Initiative (V1-E4 suite, retour
 * utilisateur : "nous venons de construire un bloc de monstre complet...
 * on va maintenant l'utiliser tel quel pour notre outil d'initiative").
 * Remplace l'ancien resume d'actions (V1-E4) : plus de recalcul separe ici,
 * juste assez pour identifier QUOI afficher — `MonsterCard`
 * (`components/rules/blockContentRenderer.tsx`) et `ParticipantCharacterSheet`
 * (`components/shell/ParticipantCharacterSheet.tsx`, cote client) recuperent
 * eux-memes le detail complet, exactement comme `/regles/[cle]` et la fiche
 * du wiki.
 */
export async function getParticipantCharacteristics(
  supabase: TypedClient,
  params: { participant: CombatParticipantRow; campaignId: string; locale: Locale }
): Promise<ParticipantCharacteristics> {
  const { participant, campaignId, locale } = params;

  if (participant.source_kind === "statblock" && participant.rule_key) {
    const campaign = await getCampaign(supabase, campaignId);
    if (!campaign) return NO_CHARACTERISTICS;
    const entry = await getRuleEntryForWorld(supabase, campaign.worldId, participant.rule_key, locale);
    const statBlock = entry?.blocks.find((b) => b.blockType === "stat_block")?.data as StatBlockBlockData | undefined;
    if (!statBlock) return NO_CHARACTERISTICS;
    const actionsLues = entry!.blocks.find((b) => b.blockType === "actions")?.data as ActionsBlockData | undefined;
    // V4-197 : une créature convoquée au profil en formules montre ses actions chiffrées avec les nombres de son maître.
    // V4-197 (Lien primal) : et la fiche de la bête du rôdeur, ses sauvegardes et ses tests avec le bonus de maîtrise.
    const chiffre = await chiffrerLeConvoque(supabase, { ligne: participant, campaignId, locale }, { statBlock, actions: actionsLues?.actions ?? [] });
    const chiffrees = actionsLues ? chiffre.actions : undefined;
    return {
      kind: "monster",
      statBlock: chiffre.statBlock ?? statBlock,
      traits: entry!.blocks.find((b) => b.blockType === "traits")?.data as TraitsBlockData | undefined,
      actions: chiffrees ? { ...actionsLues!, actions: chiffrees } : actionsLues,
      legendaryActions: entry!.blocks.find((b) => b.blockType === "legendary_actions")?.data as LegendaryActionsBlockData | undefined,
    };
  }

  if (participant.source_kind === "entity" && participant.entity_id) {
    return { kind: "character", entityId: participant.entity_id };
  }

  return NO_CHARACTERISTICS;
}

interface CombatEventPayload {
  combatId: string;
  target: "combat" | "participant";
  targetId: string;
  /** `null` : une phrase sans état à défaire (une lumière, un mur, le geste d'une joueuse sur une autre ligne). */
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  note: string;
  is_undo?: boolean;
  undoes?: string;
  /** V3-A2 — ce que la bascule a reveille. Absent quand rien n'est parti, c'est-a-dire presque toujours. */
  triggers?: unknown;
  /** V4-65 : « ↶ Annuler » rend aussi le compte de tour d'avant (une réaction dépensée, une offre retirée). */
  restore_turn_usage?: true;
  /** V4-160 : une correction à la main du MJ (aucune règle jouée) ; le journal la marque. */
  by_hand?: true;
}

/**
 * Journalise une modification de combat (specs/outils-mj.md §5.3) — rien a journaliser sans session ouverte (jamais le cas en pratique, une session s'ouvre au premier jet de la campagne).
 * `actor` : `gm` par defaut ; `player` pour l'initiative qu'une joueuse ecrit elle-meme (V3.1-103).
 */
export async function journalCombatEvent(
  supabase: TypedClient,
  combat: CombatRow,
  params: {
    target: "combat" | "participant";
    targetId: string;
    before: unknown;
    after: unknown;
    note: string;
    actorUserId: string;
    triggers?: unknown;
    actor?: "gm" | "player";
    /** V4-65 : l'annulation rend le compte de tour de `before` (seulement pour ce qui le change exprès). */
    restoreTurnUsage?: boolean;
    /** V4-160 : une correction à la main. */
    byHand?: boolean;
  }
): Promise<void> {
  if (!combat.session_id) return;
  const seq = await nextEventSeq(supabase, combat.session_id);
  const payload: CombatEventPayload = {
    combatId: combat.id,
    target: params.target,
    targetId: params.targetId,
    before: params.before as Record<string, unknown>,
    after: params.after as Record<string, unknown>,
    note: params.note,
    ...(params.triggers ? { triggers: params.triggers } : {}),
    ...(params.restoreTurnUsage ? { restore_turn_usage: true as const } : {}),
    ...(params.byHand ? { by_hand: true as const } : {}),
  };
  const ecrire = (p: CombatEventPayload) =>
    insertSessionEvent(supabase, { sessionId: combat.session_id!, seq, kind: "combat", actor: params.actor ?? "gm", actorUserId: params.actorUserId, payload: p as unknown as Json });
  try {
    await ecrire(payload);
  } catch (e) {
    // V4-166 : le geste d'une joueuse touche parfois la ligne d'une autre créature (Aider, l'échange de Vigilant, monter
    // en selle). Il est déjà écrit par le moteur, mais la base ne la laisse journaliser que sa propre ligne : la phrase
    // y va, sans avant ni après (« ↶ Annuler » ne défait donc pas ce geste, le MJ le corrige à la main).
    if (!(e instanceof EvenementRefuse) || params.target !== "participant") throw e;
    const sienne = await saLigneAuCombat(supabase, combat, params.actorUserId);
    if (!sienne || sienne === params.targetId) throw e;
    await ecrire({ ...payload, targetId: sienne, before: null, after: null, restore_turn_usage: undefined });
  }
}

/** La ligne du personnage que cette personne joue dans ce combat, ou `null`. */
async function saLigneAuCombat(supabase: TypedClient, combat: CombatRow, userId: string): Promise<string | null> {
  const entite = await getClaimedCharacterEntityId(supabase, { campaignId: combat.campaign_id, userId });
  if (!entite) return null;
  return (await listPlayerCombatViewRows(supabase, combat.id))?.find((r) => r.entity_id === entite)?.id ?? null;
}

export interface StartCombatMonsterInput {
  entryKey: string;
  label: string;
  count: number;
}

async function nextDisplayOrder(supabase: TypedClient, combatId: string): Promise<number> {
  const participants = await listCombatParticipants(supabase, combatId);
  return participants.length > 0 ? Math.max(...participants.map((p) => p.display_order)) + 1 : 1;
}

/**
 * Cree un combat (statut `draft`) depuis une composition de monstres — le
 * point d'entree du bouton "Lancer le combat" de l'outil Rencontres
 * (V1-E3). Chaque generation cree un nouveau combat separe, meme si un
 * autre est deja en cours pour la campagne — retour explicite de
 * l'utilisateur. Les PJ ne sont PAS ajoutes automatiquement — le MJ les
 * ajoute depuis l'ecran d'initiative (`addEntityParticipant`).
 */
/** V3.1-144 : une clé de créature que le ruleset ne connaît pas — rien n'est écrit, ni combat ni participant. */
export type CreateCombatOutcome = CombatRow | { error: "unknown_monster"; key: string };

export async function createCombatFromMonsters(
  supabase: TypedClient,
  params: { campaignId: string; rulesetId: string; name: string | null; monsters: readonly StartCombatMonsterInput[] }
): Promise<CreateCombatOutcome> {
  // V3.1-144 — les clés sont résolues AVANT la moindre écriture. Avant, une
  // clé inconnue du ruleset (« goblin » dans un monde 2024) passait : le
  // combat se créait et ses participants arrivaient sans CA, sans PV ni
  // actions, inutilisables. Une par clé, et non une par figurine : autant de
  // lectures en moins quand on lance huit gobelins (QUOTAS Q1).
  const statsParCle = new Map<string, Awaited<ReturnType<typeof getMonsterCombatStats>>>();
  for (const monster of params.monsters) {
    if (statsParCle.has(monster.entryKey)) continue;
    const lues = await getMonsterCombatStats(supabase, params.rulesetId, monster.entryKey);
    if (!lues) return { error: "unknown_monster", key: monster.entryKey };
    statsParCle.set(monster.entryKey, lues);
  }

  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
  const combat = await insertCombat(supabase, { campaignId: params.campaignId, sessionId, name: params.name });
  let order = 0;
  for (const monster of params.monsters) {
    const stats = statsParCle.get(monster.entryKey) ?? null;
    for (let i = 1; i <= monster.count; i++) {
      order += 1;
      await insertCombatParticipant(supabase, {
        combatId: combat.id,
        sourceKind: "statblock",
        entityId: null,
        ruleKey: monster.entryKey,
        label: monster.count > 1 ? `${monster.label} ${i}` : monster.label,
        ac: stats?.ac ?? null,
        hpMax: stats?.hpMax ?? null,
        hpCurrent: stats?.hpMax ?? null,
        isAlly: false,
        displayOrder: order,
      });
    }
  }
  return combat;
}

/** Ajoute un PJ/PNJ nomme (entite du monde) au combat — CA/PV lus depuis sa fiche derivee, PV courants depuis `entity_runtime_state` (jamais une copie figee : c'est la meme source que la fiche jouable). */
export async function addEntityParticipant(
  supabase: TypedClient,
  params: { combatId: string; entityId: string; campaignId: string; locale: Locale; isAlly: boolean }
): Promise<CombatParticipantRow | null> {
  const [entity, ctx] = await Promise.all([
    getEntityById(supabase, params.entityId),
    resolveCharacterActionContext(supabase, params.entityId, params.campaignId, params.locale),
  ]);
  if (!entity) return null;

  // V3.1-79 : une fiche de créature (bloc `statblock`, sans fiche de
  // personnage) entre aussi dans l'initiative ; ses CA et PV viennent du
  // modèle, et l'instance porte ensuite ses PV courants (le bloc n'en
  // stocke jamais).
  if (!ctx) {
    const statblock = (await listBlocksByTypeForEntities(supabase, [entity.id], "statblock"))
      .map((b) => zStatblockBlockData.safeParse(b.data))
      .find((r) => r.success);
    if (!statblock?.success) return null;
    return insertCombatParticipant(supabase, {
      combatId: params.combatId,
      sourceKind: "entity",
      entityId: params.entityId,
      ruleKey: null,
      label: entity.name,
      ac: statblock.data.ac.value,
      hpMax: statblock.data.hp.value,
      hpCurrent: statblock.data.hp.value,
      isAlly: params.isAlly,
      displayOrder: await nextDisplayOrder(supabase, params.combatId),
    });
  }

  const ligne = await insertCombatParticipant(supabase, {
    combatId: params.combatId,
    sourceKind: "entity",
    entityId: params.entityId,
    ruleKey: null,
    label: entity.name,
    ac: ctx.sheet.ac.value,
    hpMax: ctx.sheet.hitPoints.max,
    // V3.1-199 : une fiche jamais ouverte dans cette campagne n'a pas encore d'état de jeu ; le lire brut
    // donnait 0 PV (« Hors de combat » à l'entrée). Il s'initialise ici comme à la première ouverture.
    hpCurrent: (await getOrInitializeRuntimeState(supabase, ctx, { persist: true })).state.hp.current,
    isAlly: params.isAlly,
    displayOrder: await nextDisplayOrder(supabase, params.combatId),
  });
  // V4-126 : un Voleur ajouté en cours de combat a sa seconde ligne du round 1 aussitôt : son décalage se note
  // avec la fiche déjà lue (une écriture, seulement s'il a la règle). Sans elle, rien : le « Tour suivant » note 0.
  // V4-191 : Vigilant reçoit l'offre d'échanger son Initiative, dans la même écriture.
  // V4-118 (H3) : l'échange d'Initiative est un drapeau de la fiche (`initiative.swap`), posé par Vigilant ou une règle maison.
  const vigilant = ctx.sheet.initiativeSwap;
  if (ctx.sheet.secondTurnOffset > 0 || vigilant) {
    const usage = turnUsageOf(ligne.turn_usage);
    let once = usage.once;
    if (ctx.sheet.secondTurnOffset > 0) once = { ...once, [CLE_DECALAGE_SECOND_TOUR]: String(ctx.sheet.secondTurnOffset) };
    if (vigilant) once = offreVigilant(once);
    const turnUsage = { ...usage, once };
    await updateCombatParticipant(supabase, ligne.id, { turnUsage: turnUsage as unknown as Json });
    return { ...ligne, turn_usage: turnUsage as unknown as Json };
  }
  return ligne;
}

/** Ajoute un monstre du ruleset (hors composition initiale — un renfort en cours de combat). */
export async function addStatblockParticipant(
  supabase: TypedClient,
  params: { combatId: string; campaignId: string; entryKey: string; label: string; isAlly: boolean }
): Promise<CombatParticipantRow | null> {
  const campaign = await getCampaign(supabase, params.campaignId);
  if (!campaign) return null;
  const stats = await getMonsterCombatStats(supabase, campaign.rulesetId, params.entryKey);
  return insertCombatParticipant(supabase, {
    combatId: params.combatId,
    sourceKind: "statblock",
    entityId: null,
    ruleKey: params.entryKey,
    label: params.label,
    ac: stats?.ac ?? null,
    hpMax: stats?.hpMax ?? null,
    hpCurrent: stats?.hpMax ?? null,
    isAlly: params.isAlly,
    displayOrder: await nextDisplayOrder(supabase, params.combatId),
  });
}

/** Saisie libre (le piege qui agit a l'initiative 20, un PNJ sans fiche) — aucune CA/PV connus, le MJ les saisit a la main ensuite. */
export async function addCustomParticipant(
  supabase: TypedClient,
  params: { combatId: string; label: string; isAlly: boolean; ac?: number; hpMax?: number }
): Promise<CombatParticipantRow> {
  return insertCombatParticipant(supabase, {
    combatId: params.combatId,
    sourceKind: "custom",
    entityId: null,
    ruleKey: null,
    label: params.label,
    ac: params.ac ?? null,
    hpMax: params.hpMax ?? null,
    hpCurrent: params.hpMax ?? null,
    isAlly: params.isAlly,
    displayOrder: await nextDisplayOrder(supabase, params.combatId),
  });
}

/** Retrait d'un participant — jamais suivi par l'annulation (Ctrl/Z) : reinserer casserait la reference d'id des evenements suivants. Portee volontairement reduite. */
export async function removeParticipant(supabase: TypedClient, participantId: string): Promise<void> {
  await deleteCombatParticipant(supabase, participantId);
}

/** Suppression definitive d'un combat depuis "Mes combats" (V1-E4) — jamais suivie par l'annulation, comme le retrait d'un participant. */
export async function deleteCombatById(supabase: TypedClient, combatId: string): Promise<void> {
  // V3.1-144 : AVANT la suppression — après, la ligne a perdu son `combat_id` et on ne la retrouve plus.
  await cancelPendingSaveRequestsForCombat(supabase, combatId);
  await deleteCombat(supabase, combatId);
}

/** Un seul jet, pour un participant precis (bouton "relancer l'initiative" au survol). */
export async function rollParticipantInitiative(
  supabase: TypedClient,
  params: { participantId: string; campaignId: string; locale: Locale; rng: Rng }
): Promise<CombatParticipantRow | null> {
  const participant = await getCombatParticipantById(supabase, params.participantId);
  if (!participant) return null;
  const init = await initiativeForParticipant(supabase, participant, params.campaignId, params.locale, soleilALaTable(supabase, { campaignId: params.campaignId, combatId: participant.combat_id })(participant));
  return updateCombatParticipant(supabase, participant.id, { initiative: rollInitiative(init.mod, params.rng, init.advantage) });
}

/**
 * "Lancer toutes les initiatives" — un seul appel serveur, un jet
 * independant par participant (specs/outils-mj.md §5.4).
 *
 * Trois vagues, jamais 2N (audit P-04). L'ancienne boucle enchainait deux
 * requetes PAR participant, en serie : vingt allers-retours en file pour
 * dix combattants, au moment precis ou le rythme de la table compte le
 * plus.
 *
 * L'ordre des trois etapes n'est pas interchangeable, et c'est le point
 * delicat : les modificateurs de Dexterite sont des LECTURES pures, donc
 * parallelisables ; les jets consomment `params.rng` et restent donc
 * SEQUENTIELS, dans l'ordre des participants — paralleliser cette
 * etape-la changerait l'ordre de consommation du generateur, et donc les
 * resultats a graine fixee, ce dont dependent les tests. C'est du calcul
 * pur, sans reseau : instantane. Les ecritures repartent en parallele.
 */
export async function rollAllInitiatives(
  supabase: TypedClient,
  params: { combatId: string; campaignId: string; locale: Locale; rng: Rng }
): Promise<CombatParticipantRow[]> {
  const participants = await listCombatParticipants(supabase, params.combatId);

  const auSoleil = soleilALaTable(supabase, { campaignId: params.campaignId, combatId: params.combatId, lignes: participants });
  const inits = await Promise.all(
    participants.map((p) => initiativeForParticipant(supabase, p, params.campaignId, params.locale, auSoleil(p)))
  );
  const initiatives = participants.map((_, i) => rollInitiative(inits[i]!.mod, params.rng, inits[i]!.advantage));

  return Promise.all(
    participants.map((p, i) => updateCombatParticipant(supabase, p.id, { initiative: initiatives[i] }))
  );
}

const COMBAT_STATUS_LABELS_FR: Record<string, string> = {
  draft: "Pas engagé",
  rolling: "Jets d'initiative",
  running: "Commencé",
  paused: "Suspendu",
  ended: "Terminé",
};

/**
 * Change le statut d'un combat — trois valeurs (`draft`/`running`/`ended`),
 * toutes librement choisies par le MJ (V1-E4, retour utilisateur : "ces
 * trois statuts sont editables par le MJ en cliquant dessus"), pas
 * seulement les transitions "Go"/"Stop" qui l'appellent aussi. Entrer dans
 * `running` (re)calcule le round/tour de depart — round 1, premier
 * participant de l'ordre trie — jamais un round fige a l'ancienne valeur,
 * y compris en rouvrant un combat deja `ended`.
 */
export async function setCombatStatus(
  supabase: TypedClient,
  params: { combatId: string; status: "draft" | "rolling" | "running" | "ended"; actorUserId: string }
): Promise<CombatRow> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat) throw new Error("Combat introuvable.");
  if (combat.status === params.status) return combat;

  let round: number | undefined;
  let turnIndex: number | undefined;
  if (params.status === "running") {
    const participants = await listCombatParticipants(supabase, params.combatId);
    if (participants.length > 0) {
      const turn = computeStartCombat(participants.length);
      round = turn.round;
      turnIndex = turn.turnIndex;
      // V4-126 : le décalage des Réflexes de voleur noté dès le début, pour que l'ordre du round 1 montre le second tour.
      // Une panne n'empêche pas le combat de commencer : le premier « Tour suivant » le notera.
      try {
        const persos = new Set((await listCampaignCharacters(supabase, combat.campaign_id)).filter((c) => c.is_pc).map((c) => c.entity_id));
        await noterLesSecondsTours(supabase, { campaignId: combat.campaign_id, round: turn.round, participants, pcEntityIds: persos });
      } catch (err) {
        console.error("V4-126 : décalage des Réflexes de voleur non noté au début du combat", combat.id, err);
      }
    }
  }

  const updated = await updateCombat(supabase, params.combatId, { round, turnIndex, status: params.status });
  await journalCombatEvent(supabase, combat, {
    target: "combat",
    targetId: combat.id,
    before: { round: combat.round, turn_index: combat.turn_index, status: combat.status },
    after: { round: updated.round, turn_index: updated.turn_index, status: updated.status },
    note: `Statut : ${COMBAT_STATUS_LABELS_FR[params.status] ?? params.status}`,
    actorUserId: params.actorUserId,
  });
  return updated;
}

export const beginCombat = (supabase: TypedClient, params: { combatId: string; actorUserId: string }) =>
  setCombatStatus(supabase, { ...params, status: "running" });

/**
 * V3.1-144 : un combat qui se termine annule ses sauvegardes encore en attente — elles n'ont plus de cible.
 * V3.2-27 : et l'horloge de la scène avance du temps qu'il a pris (6 s par round, règles 2024).
 */
/** V4-68 : les états qui ne durent que le temps du combat : Empoigné, À terre. */
const ETATS_DU_COMBAT_SEUL = new Set(["grappled", "prone"]);

/**
 * V4-197 (Belluaire, choix de l'auteur : la bête garde ses blessures) — à la fin d'un combat de la table, les PV de
 * chaque compagnon primitif encore debout sont gardés sur l'état de jeu de son maître (`companion_hp`, `null` au
 * maximum), relus quand il revient au combat suivant (`pvGardesDuCompagnon`). Le Repos long les efface. Une bête tombée
 * à 0 n'est plus là : rien n'est gardé, sa prochaine venue la rend entière.
 *
 * Coût : rien sans créature convoquée ; sinon la fiche de chaque maître, une écriture d'état par compagnon.
 */
async function garderLesPvDesCompagnons(supabase: TypedClient, p: { combatId: string; campaignId: string; actorUserId: string }): Promise<number> {
  const lignes = await listCombatParticipants(supabase, p.combatId);
  let gardes = 0;
  for (const ligne of lignes) {
    if (!ligne.summoned_by || !ligne.rule_key || ligne.hp_current === null || ligne.hp_current <= 0) continue;
    const maitre = lignes.find((l) => l.id === ligne.summoned_by);
    const ctx = maitre?.entity_id ? await resolveCharacterActionContext(supabase, maitre.entity_id, p.campaignId, DEFAULT_LOCALE) : null;
    if (!ctx?.sheet.compagnon?.creatures.includes(ligne.rule_key)) continue;
    const pv = ligne.hp_max !== null && ligne.hp_current >= ligne.hp_max ? null : ligne.hp_current;
    await applyRuntimeStateChange(supabase, { entityId: ctx.entityId, campaignId: p.campaignId, patch: { companion_hp: pv }, note: `PV gardés de ${ligne.label}`, actor: "gm", actorUserId: p.actorUserId });
    gardes += 1;
  }
  return gardes;
}

export async function endCombat(supabase: TypedClient, params: { combatId: string; actorUserId: string }): Promise<CombatRow> {
  // V4-66 : une esquive ou une aide (à la table) encore en cours n'a plus d'objet. Retirée par la ligne, l'état de jeu d'un personnage suit
  // (sinon la marque y resterait et reviendrait au combat suivant). Coût : les lignes, une écriture par esquive.
  try {
    for (const p of await listCombatParticipants(supabase, params.combatId)) {
      const etats = Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : [];
      // V4-68 : une empoignade ne survit pas au combat (sa source n'y est plus), et chacun se relève.
      // V4-182 : et qui était en l'air se pose (la marque de hauteur ne sert qu'au plan du combat).
      // V4-248 : des soins bloqués « jusqu'au prochain tour » de quelqu'un reprennent : ce tour ne viendra plus.
      // V4-188 : le lien cavalier-monture nomme des lignes du combat : il tombe avec lui (le récit garde le personnage en selle).
      const restent = sansSoinsBloques(avecHauteur(etats, null)).filter((c) => c !== DODGE_MARKER && parseAideMarker(c) === null && !ETATS_DU_COMBAT_SEUL.has(cleDEtat(c)) && !lireSelle([c]) && c !== MARQUE_SELLE_SECOUEE);
      if (restent.length === etats.length) continue;
      await patchCombatParticipant(supabase, { participantId: p.id, patch: { conditions: restent }, actorUserId: params.actorUserId, note: "Le combat est terminé : ce qui ne tenait que par lui tombe" });
    }
  } catch (erreur) {
    console.error("Esquives non retirées à la fin du combat", params.combatId, erreur);
  }
  const combat = await setCombatStatus(supabase, { ...params, status: "ended" });
  await cancelPendingSaveRequestsForCombat(supabase, params.combatId);
  // V4-95 : la fureur du berserker retombe quand personne ne reste à combattre (fin du combat). Une lecture des effets
  // des personnages du combat ; une écriture par fureur.
  try {
    const entites = (await listCombatParticipants(supabase, params.combatId)).flatMap((l) => (l.entity_id ? [l.entity_id] : []));
    if (entites.length > 0) {
      const effets = await listFeatureEffectsForBearers(supabase, { campaignId: combat.campaign_id, entityIds: [...new Set(entites)], participantIds: [] });
      for (const r of effets) if ((r.payload as { conduct?: { order?: string } } | null)?.conduct?.order === "berserk") await deleteFeatureEffect(supabase, r.id);
    }
  } catch (erreur) {
    console.error("Fureur du berserker non retirée à la fin du combat", params.combatId, erreur);
  }
  // V4-197 (Belluaire) : la bête garde ses blessures jusqu'au combat suivant.
  try {
    await garderLesPvDesCompagnons(supabase, { combatId: combat.id, campaignId: combat.campaign_id, actorUserId: params.actorUserId });
  } catch (erreur) {
    console.error("PV du compagnon non gardés à la fin du combat", params.combatId, erreur);
  }
  try {
    await advanceSceneAfterCombat(supabase, { campaignId: combat.campaign_id, combatId: combat.id, rounds: combat.round, callerId: params.actorUserId });
  } catch (erreur) {
    // Le combat est déjà terminé : une horloge qui n'avance pas ne doit pas l'empêcher.
    console.error("Horloge de la scène non avancée après le combat", params.combatId, erreur);
  }
  return combat;
}

/**
 * V3.2-27 (ADR 0114) — pendant le combat, un tour du solo ne fait pas passer
 * de minute (`minutesForTurn`, `turnLoop.ts`) : le combat compte en rounds.
 * À la fin, la scène avance de `minutesDeCombat(rounds)` et oublie ce combat
 * (`activeCombatId`, relu d'un combat qui ne tourne plus). Rien si la scène
 * suit un autre combat. Coût (QUOTAS) : une lecture et une écriture de scène.
 */
async function advanceSceneAfterCombat(supabase: TypedClient, params: { campaignId: string; combatId: string; rounds: number; callerId: string }): Promise<void> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene || (scene.activeCombatId !== null && scene.activeCombatId !== params.combatId)) return;
  const minutes = minutesDeCombat(params.rounds);
  if (minutes === 0 && scene.activeCombatId === null) return;
  await putSceneState(supabase, { campaignId: params.campaignId, state: { ...advanceSceneTime(scene, minutes), activeCombatId: null }, updatedBy: params.callerId });
}

/**
 * V3.1-38 — les trois gestes de « Quitter le combat ». `null` : le combat
 * n'est pas dans le statut qui permet ce geste (le MJ voit un écran périmé).
 * Chacun écrit une ligne au journal de la séance, annulable comme les autres.
 */
async function changeCombatKeepingTurn(
  supabase: TypedClient,
  combat: CombatRow,
  patch: { status: string; round?: number; turnIndex?: number },
  actorUserId: string,
  note: string
): Promise<CombatRow> {
  const updated = await updateCombat(supabase, combat.id, patch);
  await journalCombatEvent(supabase, combat, {
    target: "combat",
    targetId: combat.id,
    before: { round: combat.round, turn_index: combat.turn_index, status: combat.status },
    after: { round: updated.round, turn_index: updated.turn_index, status: updated.status },
    note,
    actorUserId,
  });
  return updated;
}

/** « Quitter le combat » : suspendu, rien n'est perdu (ordre, round, tour, PV, états). */
export async function pauseCombat(supabase: TypedClient, params: { combatId: string; actorUserId: string }): Promise<CombatRow | null> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || !canPauseCombat(combat.status)) return null;
  return changeCombatKeepingTurn(supabase, combat, { status: "paused" }, params.actorUserId, "Combat suspendu");
}

/** « Reprendre tel quel » : même ordre, même round, même tour — jamais recalculés (contrairement à `setCombatStatus`). */
export async function resumeCombat(supabase: TypedClient, params: { combatId: string; actorUserId: string }): Promise<CombatRow | null> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.status !== "paused") return null;
  return changeCombatKeepingTurn(supabase, combat, { status: resumedCombatStatus(combat) }, params.actorUserId, "Combat repris tel quel");
}

/**
 * « Recommencer (relancer l'initiative) » : toutes les initiatives sont
 * effacées et le combat revient aux jets (round 0) — l'invitation repart vers
 * les joueuses dont le PJ combat. PV et états restent : on relance l'ordre,
 * pas la bataille.
 */
export async function restartCombat(supabase: TypedClient, params: { combatId: string; actorUserId: string }): Promise<CombatRow | null> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.status !== "paused") return null;
  const participants = await listCombatParticipants(supabase, combat.id);
  await Promise.all(participants.map((p) => updateCombatParticipant(supabase, p.id, { initiative: null })));
  return changeCombatKeepingTurn(supabase, combat, { status: "rolling", round: 0, turnIndex: 0 }, params.actorUserId, "Combat recommencé : initiative relancée");
}

/** Renomme un combat ("Rencontre", "Embuscade au pont"...) — retour explicite de l'utilisateur, le nom par defaut ne suffit pas pour retrouver une bataille dans "Mes combats". */
export async function renameCombat(supabase: TypedClient, params: { combatId: string; name: string | null }): Promise<CombatRow> {
  return updateCombat(supabase, params.combatId, { name: params.name });
}

async function moveTurn(
  supabase: TypedClient,
  params: { combatId: string; actorUserId: string; direction: "next" | "previous" }
): Promise<CombatRow> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat) throw new Error("Combat introuvable.");
  const [participants, campaignCharacters] = await Promise.all([
    listCombatParticipants(supabase, params.combatId),
    listCampaignCharacters(supabase, combat.campaign_id),
  ]);
  const current = { round: combat.round, turnIndex: combat.turn_index };
  // V3.1-105 (ADR 0042) : une créature à 0 PV est hors de l'initiative — le
  // tour la saute. Rien n'est stocké : la soigner la remet dans l'ordre.
  const pcEntityIds = new Set(campaignCharacters.filter((c) => c.is_pc).map((c) => c.entity_id));
  // V4-107 : un objet de sort (l'Arme spirituelle) n'a pas de tour ; sa frappe est une action Bonus du lanceur.
  const out = orderParticipants(participants).map((p) =>
    estObjetDeSort(p) ||
    // V4-188 : une monture contrôlée n'a plus de tour à elle ; elle agit à celui de son cavalier.
    montureControlee(Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []) ||
    // V4-115 : le troll tombé à 0 PV garde son tour, où il régénère, ou meurt (sa marque, posée à sa chute).
    (isOutOfFight({ isPc: p.entity_id !== null && pcEntityIds.has(p.entity_id), hpCurrent: p.hp_current, hpMax: p.hp_max }) && !(Array.isArray(p.conditions) && p.conditions.includes(MARQUE_REGENERE_A_ZERO)))
  );
  // V4-126 (esquisse A) : au round 1, le second tour d'un Voleur prend sa place dans l'ordre, à son rang moins 10.
  const ordreTrie = orderParticipants(params.direction === "next" && combat.round === 1 ? await noterLesSecondsTours(supabase, { campaignId: combat.campaign_id, round: combat.round, participants, pcEntityIds }) : participants);
  const secondsTours = params.direction === "next" ? secondsToursDuRound(ordreTrie, combat.round) : [];
  const avecReflexes = prochainTourAvecReflexes({ ...current, initiatives: ordreTrie.map((p) => p.initiative), out, secondsTours });
  const next = avecReflexes ?? (params.direction === "next" ? advanceTurnSkipping(current, out) : retreatTurnSkipping(current, out));
  if (avecReflexes && avecReflexes.ouvrir !== null) {
    // Son second tour s'ouvre : un tour neuf (budget, réaction, limites par tour), à la même date que le premier.
    const voleur = ordreTrie[avecReflexes.ouvrir]!;
    const rang = secondsTours.find((s) => s.index === avecReflexes.ouvrir)!.rang;
    const turnUsage = ouvrirLeSecondTour(turnUsageOf(voleur.turn_usage), { stamp: ownTurnStamp({ round: 1, turnIndex: avecReflexes.ouvrir }, avecReflexes.ouvrir), round: 1, rang });
    await updateCombatParticipant(supabase, voleur.id, { turnUsage: turnUsage as unknown as Json });
    // Journalisé avant la bascule : « Annuler » défait la bascule, puis rend ce compte.
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: voleur.id, before: voleur, after: { turn_usage: turnUsage }, note: "Second tour (Réflexes de voleur)", actorUserId: params.actorUserId, restoreTurnUsage: true });
  }
  const updated = await updateCombat(supabase, params.combatId, { round: next.round, turnIndex: next.turnIndex });

  // V3-A2 — les declencheurs de la bascule, UNIQUEMENT en avant : revenir en
  // arriere est une correction, pas un tour joue, et refaire partir un poison
  // a chaque retour serait un defaut difficile a voir.
  //
  // Une panne du moteur n'emporte JAMAIS la bascule : le tour a change, c'est
  // acquis, et le perdre pour une regle maison cassee serait le pire des
  // echanges — meme arbitrage que pour un jet de des (V3-A2).
  let fired: unknown;
  if (params.direction === "next") {
    try {
      const campaign = await getCampaign(supabase, combat.campaign_id);
      const rulesetId = campaign ? await getWorldDefaultRulesetId(supabase, campaign.worldId) : null;
      if (rulesetId) {
        fired =
          (await fireTriggersForCombatTurn(supabase, {
            rulesetId,
            participants,
            endingIndex: combat.turn_index,
            startingIndex: next.turnIndex,
            round: next.round,
            newRound: next.round !== combat.round,
          })) ?? undefined;
      }
    } catch (err) {
      fired = { failures: [{ reason: err instanceof Error ? err.message : String(err) }] };
    }
  }

  // V3.1-148 : les marques des bottes s'éteignent avec le tour. Sape tombe
  // au début du tour suivant de l'attaquant ; Vexation à la fin de son tour,
  // si le tour de pose est passé. Seulement en avant, comme les déclencheurs.
  if (params.direction === "next") {
    const ordre = orderParticipants(participants);
    const bornes = { startingSource: ordre[next.turnIndex]?.id ?? null, endingSource: ordre[combat.turn_index]?.id ?? null, round: combat.round };
    for (const p of participants) {
      const etats = Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : [];
      // V4-66 : l'esquive tombe au début du tour de la ligne qui la porte.
      // V4-188 : celle d'une monture contrôlée, au début du tour de son cavalier.
      const eteintes = expiredMasteryMarkers(etats, { ...bornes, bearer: porteurDeLEsquive(p.id, etats) });
      if (eteintes.length === 0) continue;
      await patchCombatParticipant(supabase, {
        participantId: p.id,
        patch: { conditions: etats.filter((c) => !eteintes.includes(c)) },
        actorUserId: params.actorUserId,
        note: "Fin d'une botte",
      });
    }
  }

  // V3.1-195 (ADR 0098) : à la fin de son tour, le sortant refait ses JS
  // répétés ; une réussite retire l'effet. Import différé : le service des
  // jets ciblés importe celui-ci. Une panne n'emporte pas la bascule.
  let participantsApresJets = participants;
  if (params.direction === "next") {
    const sortant = orderParticipants(participants)[combat.turn_index];
    if (sortant) {
      try {
        const { rollRepeatSavesAtTurnEnd } = await import("@/src/server/services/repeatSaves");
        const jets = await rollRepeatSavesAtTurnEnd(supabase, {
          campaignId: combat.campaign_id,
          combatId: combat.id,
          ending: sortant,
          actorUserId: params.actorUserId,
          // V4-115 : la Résistance légendaire employée s'écrit au journal, annulable comme le reste.
          ecrireUsages: (participantId, resourcesUsed, note) => patchCombatParticipant(supabase, { participantId, patch: { resourcesUsed }, actorUserId: params.actorUserId, note }),
        });
        // Un état retiré : les lignes relues, pour que l'expiration qui suit ne le remette pas.
        if (jets.some((j) => j.passed)) participantsApresJets = await listCombatParticipants(supabase, combat.id);
      } catch (err) {
        console.error("JS répété à la fin du tour impossible", sortant.id, err);
      }
    }
  }

  // V4-130 : la Rage du sortant, que rien n'a prolongée pendant son tour, retombe (import différé, comme les JS répétés).
  if (params.direction === "next") {
    const sortant = orderParticipants(participants)[combat.turn_index];
    if (sortant?.entity_id) {
      try {
        const { rageEnFinDeTour } = await import("@/src/server/services/rageDuBarbare");
        await rageEnFinDeTour(supabase, { campaignId: combat.campaign_id, ligne: sortant, stampDeSonTour: `${combat.round}:${combat.turn_index}`, callerId: params.actorUserId, callerIsGm: true, locale: "fr" });
      } catch (err) {
        console.error("Fin de Rage au tour impossible", sortant.id, err);
      }
    }
    // V4-167 (ADR 0164) : une Forme sauvage tombe sous un état qui neutralise, à 0 PV, ou à la mort.
    const druides = participants.filter((p) => p.entity_id && !p.summoned_by);
    if (druides.length > 0) {
      try {
        const { formesSauvagesInterrompues } = await import("@/src/server/services/formeSauvageAuTour");
        await formesSauvagesInterrompues(supabase, { campaignId: combat.campaign_id, entityIds: [...new Set(druides.map((p) => p.entity_id!))], callerId: params.actorUserId, callerIsGm: true, noms: new Map(druides.map((p) => [p.entity_id!, p.label])) });
      } catch (err) {
        console.error("Fin de Forme sauvage au tour impossible", err);
      }
    }
    // V4-171 : le Renvoi des morts-vivants tombe quand le clerc est Neutralisé, à 0 PV ou mort.
    try {
      const { renvoisInterrompus } = await import("@/src/server/services/renvoiAuTour");
      await renvoisInterrompus(supabase, { campaignId: combat.campaign_id, lignes: participants, callerId: params.actorUserId, callerIsGm: true });
    } catch (err) {
      console.error("Fin du Renvoi au tour impossible", err);
    }
  }

  // V3.1-130 (ADR 0060 §3) : les effets qui durent suivent la bascule — fin du
  // tour qui s'achève, fin de round, début du tour qui commence. En avant
  // seulement ; une panne n'emporte pas la bascule, mais se voit.
  if (params.direction === "next") {
    const ordre = orderParticipants(participants);
    const sortant = ordre[combat.turn_index];
    const entrant = ordre[next.turnIndex];
    const events = [
      ...(sortant ? [{ kind: "turn_end" as const, actor: `participant:${sortant.id}` }] : []),
      ...(next.round !== combat.round ? [{ kind: "round_end" as const }] : []),
      // V4-126 : le second tour du Voleur ne décompte pas une seconde fois ses durées : un round, un décompte.
      ...(entrant && !(avecReflexes && avecReflexes.ouvrir !== null) ? [{ kind: "turn_start" as const, actor: `participant:${entrant.id}` }] : []),
    ];
    try {
      await expireFeatureEffects(supabase, { campaignId: combat.campaign_id, events, callerId: params.actorUserId, callerIsGm: true, combatId: combat.id, participants: participantsApresJets });
    } catch (err) {
      console.error("Expiration des effets à la bascule impossible", combat.id, err);
    }
  }

  // V4-181 : au début de son tour, les JS répétés des effets que l'entrant a posés sur d'autres (la couche violette
  // du Mur prismatique). Rien n'est lu s'il n'a pas d'objet de sort sur le plan. Une panne n'emporte pas la bascule.
  if (params.direction === "next") {
    const entrant = orderParticipants(participants)[next.turnIndex];
    if (entrant) {
      try {
        const { rollRepeatSavesAtSourceTurnStart } = await import("@/src/server/services/repeatSaves");
        await rollRepeatSavesAtSourceTurnStart(supabase, { campaignId: combat.campaign_id, combatId: combat.id, starting: entrant, participants, actorUserId: params.actorUserId });
      } catch (err) {
        console.error("JS répétés au début du tour de la source impossibles", entrant.id, err);
      }
    }
  }

  // V3.1-129 : au début de son tour, une créature relance ses capacités
  // dépensées (un d6 chacune, par le serveur). Seulement en avant, comme les
  // bottes ; une panne n'emporte pas la bascule, mais se voit dans la console.
  if (params.direction === "next") {
    const entrant = orderParticipants(participants)[next.turnIndex];
    if (entrant && Object.keys(usagesDe(entrant)).length > 0) {
      try {
        await rollParticipantRecharges(supabase, { participant: entrant, campaignId: combat.campaign_id, actorUserId: params.actorUserId });
      } catch (err) {
        console.error("Recharge au début du tour impossible", entrant.id, err);
      }
    }
  }

  await journalCombatEvent(supabase, combat, {
    target: "combat",
    targetId: combat.id,
    before: { round: combat.round, turn_index: combat.turn_index, status: combat.status },
    after: { round: updated.round, turn_index: updated.turn_index, status: updated.status },
    note: params.direction === "next" ? "Tour suivant" : "Tour precedent",
    actorUserId: params.actorUserId,
    triggers: fired,
  });
  return updated;
}

/**
 * V3.1-129 (reçu de V3.1-79) — les capacités à recharge d'une instance, lues
 * dans le MODÈLE de la créature : le bloc `statblock` d'une fiche du wiki, ou
 * les actions d'une fiche de monstre du ruleset. Une instance sans modèle
 * lisible (personnage, adversaire saisi à la main) n'en a aucune.
 */
async function rechargeAbilitiesOfParticipant(supabase: TypedClient, participant: CombatParticipantRow, campaignId: string) {
  if (participant.source_kind === "entity" && participant.entity_id) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [participant.entity_id], "statblock");
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (!lu?.success) return [];
    return rechargeAbilitiesFrom([...lu.data.actions, ...lu.data.reactions, ...lu.data.legendary_actions]);
  }
  if (participant.source_kind === "statblock" && participant.rule_key) {
    const car = await getParticipantCharacteristics(supabase, { participant, campaignId, locale: "fr" });
    if (car.kind !== "monster") return [];
    return rechargeAbilitiesFrom([...(car.actions?.actions ?? []).map(actionDeFiche), ...(car.legendaryActions?.actions ?? []).map(actionDeFiche)]);
  }
  return [];
}

function usagesDe(participant: CombatParticipantRow): Record<string, number> {
  const brut = participant.resources_used;
  if (typeof brut !== "object" || brut === null || Array.isArray(brut)) return {};
  return Object.fromEntries(Object.entries(brut).filter((e): e is [string, number] => typeof e[1] === "number"));
}

/**
 * V3.1-129 — lance, côté serveur (règle 8), le d6 de chaque capacité DÉPENSÉE
 * de l'instance (toutes, ou seulement `keys`), et écrit le résultat par
 * `patchCombatParticipant` : journalisé comme toute écriture de combat, donc
 * annulable. Rien à lancer : rien d'écrit. Rend les jets pour l'écran.
 */
export async function rollParticipantRecharges(
  supabase: TypedClient,
  params: { participant: CombatParticipantRow; campaignId: string; actorUserId: string; keys?: readonly string[]; rng?: Rng },
): Promise<{ key: string; name: string; roll: number; recharged: boolean }[]> {
  const toutes = await rechargeAbilitiesOfParticipant(supabase, params.participant, params.campaignId);
  const visees = params.keys ? toutes.filter((a) => params.keys!.includes(a.key)) : toutes;
  const r = rollRechargesAtTurnStart(visees, usagesDe(params.participant), params.rng ?? serverRng);
  if (r.rolls.length === 0) return [];
  const jets = r.rolls.map((j) => ({ ...j, name: toutes.find((a) => a.key === j.key)?.name ?? j.key }));
  const note = `Recharge (${params.participant.label}) : ${jets.map((j) => `${j.name} d6 = ${j.roll}, ${j.recharged ? "prête" : "toujours dépensée"}`).join(" ; ")}`;
  await patchCombatParticipant(supabase, { participantId: params.participant.id, patch: { resourcesUsed: r.used }, actorUserId: params.actorUserId, note });
  return jets;
}

/** Le tour suivant. V4-70 : le début du tour d'un personnage (ses déclencheurs) suit, par `advanceCombatTurnWithPcStart` (debutDeTour.ts). */
export const advanceCombatTurn = (supabase: TypedClient, params: { combatId: string; actorUserId: string }) =>
  moveTurn(supabase, { ...params, direction: "next" });
export const retreatCombatTurn = (supabase: TypedClient, params: { combatId: string; actorUserId: string }) =>
  moveTurn(supabase, { ...params, direction: "previous" });

/**
 * V3.1-24 — la concentration d'un participant (`{ label }`) vue comme celle
 * d'une fiche (`{ spell_key, label }`). Le sort de la fiche est conserve quand
 * le libelle est le meme ; sinon la cle est inconnue (`null`).
 */
function concentrationFromParticipant(raw: unknown, current: Concentration | null): Concentration | null {
  if (typeof raw !== "object" || raw === null) return null;
  const label = (raw as { label?: unknown }).label;
  if (typeof label !== "string") return null;
  return { spell_key: current && current.label === label ? current.spell_key : null, label };
}

export interface ParticipantPatchInput {
  label?: string;
  initiative?: number;
  ac?: number;
  hpCurrent?: number;
  tempHp?: number;
  conditions?: string[];
  concentration?: { label: string } | null;
  /** V3.1-105 : jets contre la mort d'un PJ (état de jeu seulement : la ligne de combat n'en porte pas). */
  deathSaves?: { success: number; fail: number };
  /** V3.1-129 : usages consommés de l'instance (capacité à recharge dépensée = 1), remplacés en entier. */
  resourcesUsed?: Record<string, number>;
  /** V4-146 (esquisse A) : « Dans l'aura de… », les lignes porteuses d'aura dites par le MJ (remplacées en entier). */
  inAuraOf?: string[];
}

/** V4-146 (esquisse A) : les porteurs d'aura dits par le MJ, gardés s'ils sont des lignes alliées (PJ ou alliée) du même combat. */
async function porteursValides(supabase: TypedClient, ligne: CombatParticipantRow, ids: readonly string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const lignes = await listCombatParticipants(supabase, ligne.combat_id);
  const allies = new Set(lignes.filter((l) => l.id !== ligne.id && (l.is_ally || l.source_kind === "entity")).map((l) => l.id));
  return [...new Set(ids)].filter((id) => allies.has(id));
}

/**
 * Modifie PV/PV-temp/conditions/concentration d'un participant. Pour un
 * participant `entity` (PJ) : ecrit AUSSI `entity_runtime_state` (jamais
 * `applyRuntimeStateChange`, qui journaliserait un second `session_event` —
 * un seul evenement `combat` couvre les deux ecritures pour une annulation
 * coherente en un clic). La fiche jouable lit la meme ligne : elle reflete
 * le changement immediatement, retour explicite de l'utilisateur.
 */
export async function patchCombatParticipant(
  supabase: TypedClient,
  params: { participantId: string; patch: ParticipantPatchInput; actorUserId: string; note: string; /** V4-160 */ byHand?: boolean }
): Promise<CombatParticipantRow | null> {
  const participant = await getCombatParticipantById(supabase, params.participantId);
  if (!participant) return null;
  const combat = await getCombatById(supabase, participant.combat_id);
  if (!combat) return null;

  // V3.1-105 : les jets contre la mort vivent dans l'état de jeu ; on les
  // garde dans `before`/`after` pour que « Annuler » les rende aussi.
  const deathBefore =
    params.patch.deathSaves !== undefined && participant.source_kind === "entity" && participant.entity_id
      ? (await getEntityRuntimeState(supabase, participant.entity_id, combat.campaign_id)).death_saves
      : undefined;
  const before = deathBefore ? { ...participant, death_saves: deathBefore } : { ...participant };

  const rowPatch = {
    label: params.patch.label,
    initiative: params.patch.initiative,
    ac: params.patch.ac,
    hpCurrent: params.patch.hpCurrent,
    tempHp: params.patch.tempHp,
    conditions: params.patch.conditions as unknown as Json | undefined,
    concentration: params.patch.concentration === undefined ? undefined : ((params.patch.concentration ?? null) as unknown as Json),
    resourcesUsed: params.patch.resourcesUsed as unknown as Json | undefined,
    // V4-146 : seules des lignes PJ ou alliées de ce combat, jamais elle-même (le reste est ignoré).
    inAuraOf: params.patch.inAuraOf === undefined ? undefined : await porteursValides(supabase, participant, params.patch.inAuraOf),
  };
  // V3.1-105 : un coup sur un PJ déjà à 0 PV ne change que ses jets contre la
  // mort (état de jeu) — la ligne de combat n'a alors rien à écrire, et une
  // mise à jour vide serait refusée par la base.
  const touchesRow = Object.values(rowPatch).some((v) => v !== undefined);
  const updated = touchesRow ? await updateCombatParticipant(supabase, participant.id, rowPatch) : participant;

  // V3.1-79 : seul un personnage (bloc `character`) partage son état de jeu
  // avec sa ligne de combat. Une créature (bloc `statblock`) peut avoir
  // plusieurs instances — « Gobelin ×4 » — et le déclencheur de V3.1-38
  // recopierait l'état de la fiche sur toutes : chacune garde ses PV.
  const estPersonnage =
    participant.source_kind === "entity" &&
    participant.entity_id !== null &&
    (await listBlocksByTypeForEntities(supabase, [participant.entity_id], "character")).length > 0;
  if (estPersonnage && participant.entity_id) {
    const state = await getEntityRuntimeState(supabase, participant.entity_id, combat.campaign_id);
    const rtPatch: RuntimeStatePatch = {};
    if (params.patch.hpCurrent !== undefined || params.patch.tempHp !== undefined) {
      rtPatch.hp = { current: params.patch.hpCurrent ?? state.hp.current, temp: params.patch.tempHp ?? state.hp.temp };
    }
    if (params.patch.conditions !== undefined) rtPatch.conditions = params.patch.conditions;
    if (params.patch.deathSaves !== undefined) rtPatch.death_saves = params.patch.deathSaves;
    // V3.1-24 : la concentration suit, comme les etats. Le participant ne porte
    // que le libelle ; on garde le sort de la fiche s'il s'agit du meme.
    if (params.patch.concentration !== undefined) {
      rtPatch.concentration = concentrationFromParticipant(params.patch.concentration, state.concentration);
    }
    if (Object.keys(rtPatch).length > 0) {
      const next = mergeRuntimeState(state, rtPatch);
      zRuntimeState.parse(next);
      await putRuntimeState(supabase, { entityId: participant.entity_id, campaignId: combat.campaign_id, state: next as unknown as Json });
    }
  }

  // V4-127 : la concentration d'une créature rompue ou remplacée emporte les effets qui en dépendaient (l'état
  // que tient son sort chez ses cibles), comme celle d'un personnage (`setConcentration`).
  if (!estPersonnage && params.patch.concentration !== undefined && participant.concentration !== null && JSON.stringify(participant.concentration) !== JSON.stringify(params.patch.concentration ?? null)) {
    try {
      await expireFeatureEffects(supabase, { campaignId: combat.campaign_id, events: [{ kind: "concentration_broken", source: `participant:${participant.id}` }], callerId: params.actorUserId, callerIsGm: true, combatId: combat.id });
    } catch (err) {
      console.error("Effets de concentration de la créature non retirés", participant.id, err);
    }
  }

  await journalCombatEvent(supabase, combat, {
    target: "participant",
    targetId: participant.id,
    before,
    after: deathBefore && params.patch.deathSaves ? { ...updated, death_saves: params.patch.deathSaves } : updated,
    note: params.note,
    actorUserId: params.actorUserId,
    ...(params.byHand ? { byHand: true } : {}),
  });

  return updated;
}

/**
 * Annule la derniere modification de combat non deja annulee
 * (specs/outils-mj.md §5.3) — jamais une suppression du journal, une
 * nouvelle entree `is_undo` qui reapplique l'etat `before`. Un evenement
 * deja cible par un `undoes` est ecarte de la recherche : un deuxieme clic
 * remonte plus loin, jamais un aller-retour sur la meme action.
 */
export async function undoLastCombatAction(supabase: TypedClient, combatId: string, actorUserId: string): Promise<boolean> {
  const combat = await getCombatById(supabase, combatId);
  if (!combat?.session_id) return false;

  const { data, error } = await supabase
    .from("session_events")
    .select("id, seq, payload")
    .eq("session_id", combat.session_id)
    .eq("kind", "combat")
    .order("seq", { ascending: true });
  if (error) throw new Error(error.message);

  const events = (data ?? [])
    .map((e) => ({ id: e.id as string, payload: e.payload as unknown as CombatEventPayload }))
    .filter((e) => e.payload.combatId === combatId);

  const undoneIds = new Set(events.filter((e) => e.payload.undoes).map((e) => e.payload.undoes as string));
  // V4-166 : une ligne sans état d'avant (une lumière, un mur, une phrase) ne se défait pas ; elle faisait échouer « ↶ Annuler ».
  const undoable = events.filter((e) => !e.payload.is_undo && !undoneIds.has(e.id) && e.payload.before !== null);
  const last = undoable[undoable.length - 1];
  if (!last) return false;

  if (last.payload.target === "combat") {
    const before = last.payload.before as { round: number; turn_index: number; status: string };
    await updateCombat(supabase, combatId, { round: before.round, turnIndex: before.turn_index, status: before.status });
  } else {
    const before = last.payload.before as unknown as CombatParticipantRow;
    const beforeDeath = (last.payload.before as { death_saves?: { success: number; fail: number } }).death_saves;
    // V4-166 : la fiche d'abord, la ligne ensuite ; l'écran relit la fiche quand la ligne change.
    const participant = await getCombatParticipantById(supabase, last.payload.targetId);
    if (participant?.source_kind === "entity" && participant.entity_id) {
      const state = await getEntityRuntimeState(supabase, participant.entity_id, combat.campaign_id);
      const next = mergeRuntimeState(state, {
        hp: { current: before.hp_current ?? state.hp.current, temp: before.temp_hp ?? state.hp.temp },
        conditions: (before.conditions as unknown as string[] | undefined) ?? state.conditions,
        concentration: concentrationFromParticipant(before.concentration, state.concentration),
        // V3.1-105 : un coup qui a changé les jets contre la mort les rend aussi.
        ...(beforeDeath ? { death_saves: beforeDeath } : {}),
      });
      zRuntimeState.parse(next);
      await putRuntimeState(supabase, { entityId: participant.entity_id, campaignId: combat.campaign_id, state: next as unknown as Json });
    }
    await updateCombatParticipant(supabase, last.payload.targetId, {
      label: before.label,
      initiative: before.initiative,
      hpCurrent: before.hp_current,
      tempHp: before.temp_hp,
      conditions: before.conditions,
      concentration: before.concentration,
      // V3.1-129 : un journal d'avant la colonne n'a pas `resources_used` : on n'y touche alors pas.
      ...(before.resources_used !== undefined ? { resourcesUsed: before.resources_used } : {}),
      // V3.1-169 : un déplacement sur le plan se défait aussi ; un journal d'avant les positions n'y touche pas.
      ...(before.pos_x !== undefined ? { position: before.pos_x !== null && before.pos_y !== null ? { x: Number(before.pos_x), y: Number(before.pos_y) } : null } : {}),
      // V4-160 : une CA corrigée à la main se défait aussi ; un journal d'avant n'y touche pas.
      ...(before.ac !== undefined ? { ac: before.ac } : {}),
      // V4-65 : une réaction rendue (attaque d'opportunité annulée).
      ...(last.payload.restore_turn_usage && before.turn_usage !== undefined ? { turnUsage: before.turn_usage } : {}),
    });
  }

  const seq = await nextEventSeq(supabase, combat.session_id);
  const undoPayload: CombatEventPayload = {
    combatId,
    target: last.payload.target,
    targetId: last.payload.targetId,
    before: last.payload.after,
    after: last.payload.before,
    note: `Annulé : ${last.payload.note}`,
    is_undo: true,
    undoes: last.id,
  };
  await insertSessionEvent(supabase, {
    sessionId: combat.session_id,
    seq,
    kind: "combat",
    actor: "gm",
    actorUserId,
    payload: undoPayload as unknown as Json,
  });

  return true;
}

/** Catalogue des conditions du ruleset (entry_type "condition"), traduites — le menu deroulant "+ Condition" de l'ecran d'initiative, jamais une liste figee en dur (les deux SRD n'ont pas exactement les memes noms). */
export async function listConditionNames(supabase: TypedClient, rulesetId: string, locale: Locale): Promise<string[]> {
  // Toute la chaîne : une variante hérite des états de sa base.
  const conditions = await listChainEntries(supabase, rulesetId, ["condition"]);
  const translationByEntryId = new Map<string, string>();
  if (locale !== "en") {
    const translations = await listTranslationsForEntries(supabase, conditions.map((e) => e.id), locale);
    for (const t of translations) translationByEntryId.set(t.entry_id, t.name);
  }
  return conditions.map((e) => translationByEntryId.get(e.id) ?? entryNameFrom(e)).sort((a, b) => a.localeCompare(b, "fr"));
}

/** V4-166 : une aura à dessiner sur le plan, autour de son porteur (une ligne du combat). */
export interface AuraDuPlan {
  porteurId: string;
  rayonM: number;
}

export interface CombatDetail {
  combat: CombatRow;
  participants: CombatParticipantRow[];
  /** V4-146 (esquisse A) : les lignes de PJ qui portent une aura, pour la pastille « Dans l'aura de… » des alliés sans jeton. */
  porteursDAura: string[];
  /**
   * V4-149 : parmi eux, ceux dont l'aura frappe les ennemis en ce moment (le Nimbe sacré allumé) : la pastille
   * « Dans l'aura de… » se montre alors aussi sur les lignes d'ennemis.
   */
  porteursDAuraContreLesEnnemis: string[];
  /** V4-166 (maquette validée) : le rayon de l'aura de chaque porteur, pour la dessiner sur le plan (lu sur les mêmes blocs). */
  aurasDuPlan: AuraDuPlan[];
  /** V4-126 : au round 1, le second tour de chaque Voleur (index dans `participants`, rang, ouvert) ; vide ensuite. */
  secondsTours: SecondTourDansLOrdre[];
}

/**
 * Combat + ses participants tries par initiative — forme consommee directement par la page/route de detail.
 * V4-146 : plus les porteurs d'aura, lus sur les blocs de personnage des lignes de PJ (une requête de plus, seulement s'il y a des PJ).
 */
export async function getCombatDetail(supabase: TypedClient, combatId: string): Promise<CombatDetail | null> {
  const combat = await getCombatById(supabase, combatId);
  if (!combat) return null;
  const participants = orderParticipants(await listCombatParticipants(supabase, combatId));
  const entites = [...new Set(participants.filter((p) => p.source_kind === "entity" && p.entity_id !== null).map((p) => p.entity_id!))];
  const rayons = new Map((await listBlocksByTypeForEntities(supabase, entites, "character")).flatMap((b) => {
    const rayon = rayonDeLAuraDuPaladin(b.data);
    return rayon === null ? [] : [[b.entity_id, rayon] as const];
  }));
  const porteursDAura = participants.filter((p) => p.entity_id !== null && rayons.has(p.entity_id)).map((p) => p.id);
  const aurasDuPlan = participants.flatMap((p) => (p.entity_id !== null && rayons.has(p.entity_id) ? [{ porteurId: p.id, rayonM: rayons.get(p.entity_id)! }] : []));
  // V4-149 : leurs effets, lus seulement s'il y a un porteur d'aura (une requête de plus) : une zone d'aura contre les ennemis.
  const lignesPorteuses = participants.filter((p) => porteursDAura.includes(p.id));
  const effetsDesPorteurs = lignesPorteuses.length > 0 ? await listFeatureEffectsForBearers(supabase, { campaignId: combat.campaign_id, entityIds: lignesPorteuses.map((p) => p.entity_id!), participantIds: [] }) : [];
  const porteursDAuraContreLesEnnemis = lignesPorteuses
    .filter((p) =>
      effetsDesPorteurs.some((r) => {
        const zone = r.entity_id === p.entity_id ? effectFromRow(r, p.entity_id!)?.zone : undefined;
        return zone?.aura === true && zone.affects !== "allies";
      }),
    )
    .map((p) => p.id);
  // V4-126 (esquisse A) : au round 1, les seconds tours des Voleurs, lus sur les comptes de tour (aucune lecture de plus).
  return { combat, participants: await avecLesMorts(supabase, combat, participants), porteursDAura, porteursDAuraContreLesEnnemis, aurasDuPlan, secondsTours: secondsToursDuRound(participants, combat.round) };
}

/**
 * V4-175 (esquisse A) — « dans le délai » : chaque ligne morte reçoit depuis combien de minutes de jeu elle l'est
 * (`minutesDepuisLaMort`). Une fiche est morte à trois échecs (son état de jeu, lu seulement pour les fiches à 0 PV),
 * une créature sans fiche à 0 PV (`zero_hp_at`). Coût : rien sans ligne à 0 PV ; sinon une lecture des états de jeu
 * (s'il y a des fiches à 0 PV) et l'heure de la scène.
 */
async function avecLesMorts(supabase: TypedClient, combat: CombatRow, participants: CombatParticipantRow[]): Promise<CombatParticipantRow[]> {
  const aZero = participants.filter((p) => p.hp_current === 0);
  if (aZero.length === 0) return participants;
  const fiches = aZero.flatMap((p) => (p.entity_id ? [p.entity_id] : []));
  const [etats, scene] = await Promise.all([listRuntimeStatesForCampaign(supabase, { campaignId: combat.campaign_id, entityIds: fiches }), getSceneState(supabase, combat.campaign_id)]);
  const maintenant = { combat: combat.status === "running" ? { id: combat.id, round: combat.round } : null, time: scene?.time ?? null };
  const dateDe = (p: CombatParticipantRow): DateDeMort | null => {
    if (p.entity_id) {
      // Lu champ par champ : un état de jeu ancien ou partiel ne doit pas cacher une mort.
      const etat = etats.find((e) => e.entity_id === p.entity_id)?.state as { death_saves?: { fail?: unknown }; died_at?: unknown } | undefined;
      const echecs = typeof etat?.death_saves?.fail === "number" ? etat.death_saves.fail : 0;
      if (echecs < 3) return null;
      const date = zDateDeMort.safeParse(etat?.died_at ?? {});
      return date.success ? date.data : {};
    }
    const lu = zDateDeMort.safeParse(p.zero_hp_at ?? {});
    return lu.success ? lu.data : {};
  };
  return participants.map((p) => {
    if (p.hp_current !== 0) return p;
    const date = dateDe(p);
    return date ? { ...p, mort: { minutes: minutesDepuisLaMort(date, maintenant) } } : p;
  });
}

export { getActiveCombatForCampaign, getCombatById, listCombatParticipants, listCombatsForCampaign };

/**
 * V3.1-101 (ADR 0040) — rassemble ce que `decideCombatAccess` doit savoir
 * pour une route de combat : la campagne de l'adresse, le droit MJ de
 * l'appelant sur son monde, et l'appartenance du combat / du participant.
 * Defense en profondeur : la RLS refuse deja les joueurs, la route refuse
 * avant toute lecture ou ecriture.
 */
export async function checkCombatAccess(
  supabase: TypedClient,
  params: { userId: string; campaignId: string; combatId?: string; participantId?: string }
): Promise<CombatAccess> {
  const campaign = await getCampaignById(supabase, params.campaignId);
  const callerIsWorldAdmin = campaign ? await isWorldAdmin(supabase, { worldId: campaign.world_id, userId: params.userId }) : false;
  if (!campaign || !callerIsWorldAdmin) {
    return decideCombatAccess({ campaignId: params.campaignId, campaignFound: Boolean(campaign), callerIsWorldAdmin });
  }
  const combatRow = params.combatId ? await getCombatById(supabase, params.combatId) : undefined;
  const participantRow = params.participantId ? await getCombatParticipantById(supabase, params.participantId) : undefined;
  return decideCombatAccess({
    campaignId: params.campaignId,
    campaignFound: true,
    callerIsWorldAdmin,
    combat: combatRow === undefined ? undefined : combatRow && { id: combatRow.id, campaignId: combatRow.campaign_id },
    participant: participantRow === undefined ? undefined : participantRow && { combatId: participantRow.combat_id },
  });
}
