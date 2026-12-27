import "server-only";
import { elanDeLaLigne } from "@/src/core/rules/dernierPas";
import { turnStamp } from "@/src/core/rules/rollWindow";
import { approachVerbAt } from "@/src/core/rules/scenePositions";
import { APPROACH_VERBS_FR } from "@/src/i18n/fr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { PendingRequest } from "@/src/core/schemas/runtimeState";
import { exigencesDuJet, outcomeOf, partsDesDegats, type PendingRoll, type PendingRollKind, type ReactionCandidate } from "@/src/core/rules/rollWindow";
import { coutDesFrappes, FICHES_DE_FRAPPE, sournoiseSansLesDes, SNEAK_ATTACK } from "@/src/core/rules/roublard";
import { weaponDiceForRoll } from "@/src/core/rules/action";
import { rollBonus, usesProficiency, type SkillResult } from "@/src/core/rules/sheet";
import { weaponRollProperties } from "@/src/core/rules/srdMapping";
import type { TriggerZone } from "@/src/core/rules/triggers";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { armeDuPersonnage, type CharacterActionContext } from "@/src/server/services/characterActions";
import { interveneOnRoll, nomsDesReactions, selfReactorPool } from "@/src/server/services/rollWindows";
import { reactionSelonLeType, targetProfileFor } from "@/src/server/services/targetedRoll";
import { targetSaveBonus } from "@/src/server/services/participantSave";
import { listCombatParticipants } from "@/src/server/repos/combats";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-216 — le point de décision DANS la boucle du solo.
 *
 * Jusqu'ici, seuls la table (jet ciblé) et la fiche (test, sauvegarde)
 * s'arrêtaient pour laisser une réaction intervenir : le tour solo, lui,
 * encaissait son dé d'un trait. Esquive instinctive, Coup de chance ou
 * Attaque sournoise ne se proposaient jamais en jouant seul.
 *
 * Le jet du tour passe donc par le même point de décision que partout
 * ailleurs (`interveneOnRoll`, ADR 0075), avec deux différences propres au
 * solo :
 *  - **la portée se lit dans les zones** de la scène (V3-A4) et non sur un
 *    plan, qu'il n'y a pas (`zonePoint`) ;
 *  - **le réservoir est le seul personnage joué** (`selfReactorPool`) : en
 *    solo, personne d'autre ne porte de réaction.
 *
 * Le moteur seul tranche (règle absolue 8) : la narration vient après, et ne
 * dit que ce qui a été joué.
 *
 * Coût (docs/QUOTAS.md, Q1) : **aucune lecture** quand la fiche ne porte
 * aucune activation à déclencheur de jet — le cas de presque tous les
 * personnages et de presque tous les tours. Sinon : la scène, le combat en
 * cours et les effets du personnage, sa fiche étant déjà chargée ; une
 * écriture seulement si une fenêtre s'ouvre.
 */

export type SoloRollWindowResult =
  /** Une fenêtre est ouverte : le tour n'est pas joué, la demande reste posée, l'écran attend la réponse. */
  | { kind: "window"; windowId: string }
  /** Personne n'a de choix à faire : le jet continue, éventuellement modifié par les réactions automatiques (Chance). */
  | {
      kind: "continue";
      natural: number | null;
      total: number;
      names: string | null;
      /** V4-125 : les règles jouées d'office (Attaque sournoise), pour la suite du tour. */
      rules?: string[];
      /** V4-146 : les dégâts ajoutés dans leur type (Frappes radieuses), hors de `total`, appliqués à part. */
      extras?: { damageType: string; total: number }[];
    };

const ROLL_KIND: Record<PendingRequest["kind"], PendingRollKind> = {
  weapon_attack: "attack",
  weapon_damage: "damage",
  skill_check: "check",
  ability_check: "check",
  saving_throw: "save",
  // V3.2-68 : l'initiative est un test de Dextérité (règles 2024) ; ce qui modifie un test la modifie.
  initiative: "check",
};

/** `entity:<uuid>` désigne une entité, `participant:<uuid>` une ligne de combat — les deux clés que le réservoir emploie. */
function reactorKey(targetId: string | null): string | null {
  if (targetId === null) return null;
  return targetId.startsWith("entity:") ? targetId.slice("entity:".length) : targetId;
}

/**
 * Sauvagerie martiale : les dés de l'arme d'une demande de dégâts. En solo, le
 * naturel des dégâts est la somme des seuls dés de l'arme (les dés de bonus se
 * lancent à part, `finishResolution`) ; le critique se lit sur la borne haute.
 */
function weaponDiceOf(ctx: CharacterActionContext, pending: PendingRequest, natural: number): { weaponDice?: { count: number; faces: number; sum: number; min?: number } } {
  if (pending.kind !== "weapon_damage") return {};
  // V4-167 : un objet du sac, ou une attaque de la bête sous Forme sauvage.
  const tenue = armeDuPersonnage(ctx, pending.action_id);
  const weapon = "error" in tenue ? null : tenue.weapon;
  if (!weapon) return {};
  const des = weaponDiceForRoll(weapon.damageDice, pending.die_max, natural);
  return des ? { weaponDice: { ...des, ...(pending.die_min ? { min: pending.die_min } : {}) } } : {};
}

function proprietesDeLArme(ctx: CharacterActionContext, pending: PendingRequest): { weaponProperties?: string[]; damageType?: string } {
  if (pending.kind !== "weapon_attack" && pending.kind !== "weapon_damage") return {};
  const tenue = armeDuPersonnage(ctx, pending.action_id);
  if ("error" in tenue || !tenue.weapon) return {};
  // V4-197 (Balayage) : sur l'attaque, le type des dégâts de l'arme, que la suite sur une autre créature reprend.
  return { weaponProperties: weaponRollProperties(tenue.weapon), ...(pending.kind === "weapon_attack" && tenue.weapon.damageType ? { damageType: tenue.weapon.damageType } : {}) };
}

/**
 * La plage de critique d'une attaque d'arme du tour solo : celle des règles du
 * personnage (Critique amélioré : 19), lue comme la fiche la lit (`rollBonus`).
 * Hors attaque d'arme : 20.
 */
export function soloCritRange(ctx: CharacterActionContext, pending: PendingRequest): number {
  if (pending.kind !== "weapon_attack") return 20;
  // V4-167 : un objet du sac, ou une attaque de la bête sous Forme sauvage.
  const tenue = armeDuPersonnage(ctx, pending.action_id);
  const weapon = "error" in tenue ? null : tenue.weapon;
  return rollBonus(ctx.sheet, { roll: "attack", kind: "weapon", ...(weapon ? { properties: weaponRollProperties(weapon) } : {}), ...(weapon ? { item: `item:${pending.action_id}` } : {}) }).critRange;
}

/**
 * V4-65 — l'attaque d'arme du tour solo se fait-elle au corps à corps ? Une
 * arme de corps à corps ou les mains nues : oui ; une arme à distance : non.
 * Une arme lancée (Dague) compte comme au corps à corps (approximation : le
 * solo ne sait pas encore qu'elle est lancée).
 */
export function attaqueAuCorpsACorps(ctx: CharacterActionContext | null | undefined, pending: PendingRequest): boolean {
  if (pending.kind !== "weapon_attack" || !ctx) return true;
  // V4-167 : un objet du sac, ou une attaque de la bête sous Forme sauvage.
  const tenue = armeDuPersonnage(ctx, pending.action_id);
  const weapon = "error" in tenue ? null : tenue.weapon;
  return !weapon?.isRanged;
}

/** V3.2-269 : un test de compétence que le personnage maîtrise (Savoir-faire). Un test de caractéristique ou l'initiative n'emploie aucune maîtrise. */
function soloUsesProficiency(ctx: CharacterActionContext, pending: PendingRequest): boolean {
  if (pending.kind !== "skill_check") return false;
  const skill = (ctx.sheet.skills as Record<string, SkillResult | undefined>)[pending.action_id];
  return skill !== undefined && usesProficiency(skill);
}

/**
 * V4-125 — Frappe malicieuse : les dés retirés de l'Attaque sournoise AVANT
 * son jet, d'après les frappes choisies par la phrase et vérifiées à la pose
 * (`cunning_strikes`). La fenêtre propose donc l'Attaque sournoise déjà
 * réduite, et son libellé dit pourquoi ; les effets se jouent à la résolution.
 */
function avecFrappesMalicieuses(c: ReactionCandidate, pending: PendingRequest): ReactionCandidate {
  const frappes = pending.kind === "weapon_damage" ? (pending.cunning_strikes ?? []) : [];
  if (c.ruleKey !== SNEAK_ATTACK || frappes.length === 0) return c;
  const cout = coutDesFrappes(frappes);
  const noms = frappes.map((f) => FICHES_DE_FRAPPE[f].nom).join(", ");
  return {
    ...c,
    activation: {
      ...c.activation,
      label: { ...c.activation.label, fr: `${c.activation.label.fr ?? "Attaque sournoise"} (${noms}, ${cout}d6 de moins)` },
      roll_operations: (c.activation.roll_operations ?? []).map((o) => (o.op === "add_damage" ? { ...o, formula: sournoiseSansLesDes(o.formula, cout) } : o)),
    },
  };
}

export async function soloRollWindow(
  supabase: TypedClient,
  params: {
    ctx: CharacterActionContext;
    campaignId: string;
    callerId: string;
    locale: Locale;
    pending: PendingRequest;
    natural: number;
    total: number;
    /** D'où vient le naturel ; la reprise rejouera ce même chemin. */
    origin: "volet" | "a_la_main" | "fiche";
    /** V4-173 : les dégâts d'un autre type déjà lancés (la force de la Marque), gardés à part dans le jet. */
    ajouts?: readonly { damageType: string; total: number }[];
  },
): Promise<SoloRollWindowResult> {
  const sansReaction = { kind: "continue" as const, natural: params.natural, total: params.total, names: null };
  // Q1 : la garde la moins chère possible — sans activation à déclencheur de jet, rien n'est lu.
  // V4-70 : Botte tactique se choisit par la phrase en solo, jamais par une fenêtre : ses réactions ne comptent pas ici.
  const reagitEnSolo = (a: { trigger?: { on: string }; roll_operations?: readonly { op: string }[] }) => a.trigger?.on === "roll" && !(a.roll_operations ?? []).some((o) => o.op === "replace_mastery");
  if (!params.ctx.sheet.features.some((f) => f.activation?.activations.some(reagitEnSolo))) return sansReaction;

  const scene = await getSceneState(supabase, params.campaignId);
  const zones: Record<string, TriggerZone> = Object.fromEntries((scene?.present ?? []).map((p) => [p.entityId, p.zone]));
  const callerIsGm = await isWorldAdmin(supabase, { worldId: params.ctx.worldId, userId: params.callerId });
  // En solo, l'auteur du jet est aussi celui qui répond : la ligne de la fenêtre est à LUI, qu'il administre le monde ou non.
  const lu = await selfReactorPool(supabase, {
    campaignId: params.campaignId,
    entityId: params.ctx.entityId,
    userId: params.callerId,
    callerIsGm,
    loaded: params.ctx,
    zones,
    locale: params.locale,
  });
  const combat = lu.combat;
  const pool = { ...lu.pool, candidates: lu.pool.candidates.filter((c) => reagitEnSolo(c.activation)).map((c) => avecFrappesMalicieuses(c, params.pending)) };

  const kind = ROLL_KIND[params.pending.kind];
  let roll: PendingRoll = {
    kind,
    roller: params.ctx.entityId,
    target: reactorKey(params.pending.target_id),
    natural: kind === "damage" ? null : params.natural,
    total: params.total,
    // La même plage que `finishResolution` : celle des règles du personnage (Critique amélioré).
    critRange: soloCritRange(params.ctx, params.pending),
    ac: kind === "attack" ? params.pending.dc : null,
    dc: kind === "attack" ? null : params.pending.dc,
    acBonus: 0,
    damage:
      kind === "damage"
        ? {
            base: params.total,
            multiplier: 1,
            ...weaponDiceOf(params.ctx, params.pending, params.natural),
            ...((params.ajouts ?? []).length > 0 ? { ajouts: (params.ajouts ?? []).map((x) => ({ damageType: x.damageType, amount: x.total })) } : {}),
          }
        : null,
    // V4-197 (Équilibre restauré) : le d20 lancé avec l'Avantage ou le Désavantage, pour une réaction qui l'annule.
    ...(kind !== "damage" && params.pending.advantage !== "normal" ? { advantage: params.pending.advantage } : {}),
    ...(soloUsesProficiency(params.ctx, params.pending) ? { proficient: true } : {}),
    // V4-197 : la compétence du test, pour une réaction qui la filtre (Présence imposante).
    ...(params.pending.kind === "skill_check" ? { skill: params.pending.action_id } : {}),
    // V4-167 : les propriétés de l'arme du jet, pour `when.wielding` (Attaques primitives, Attaque sournoise), comme à la table.
    ...proprietesDeLArme(params.ctx, params.pending),
    ...(kind === "damage" && params.pending.sneak_edge !== undefined ? { edge: params.pending.sneak_edge } : {}),
    ...(kind === "damage" && params.pending.critical ? { critical: true } : {}),
  };
  // V4-146 : le type de la cible, lu seulement si une réaction en dépend (Châtiment divin contre un Fiélon ou un Mort-vivant).
  // V4-173 : sa blessure, seulement si une réaction en dépend (Pourfendeur de colosses).
  const selonLaBlessure = pool.candidates.some((c) => c.activation.trigger?.on === "roll" && c.activation.trigger.target_wounded === true);
  if (kind === "damage" && combat && roll.target?.startsWith("participant:") && (reactionSelonLeType(pool.candidates) || selonLaBlessure)) {
    const cible = (await listCombatParticipants(supabase, combat.id)).find((p) => `participant:${p.id}` === roll.target);
    if (cible && selonLaBlessure && cible.hp_current !== null && cible.hp_max !== null) roll = { ...roll, targetWounded: cible.hp_current < cible.hp_max };
    if (cible && reactionSelonLeType(pool.candidates)) roll = { ...roll, targetCreatureType: (await targetProfileFor(supabase, { target: cible, isPc: false, campaignId: params.campaignId, worldId: params.ctx.worldId, locale: params.locale })).creatureType };
  }
  // V4-197 (Assassin) : le premier round et les sauvegardes de la cible, lus seulement si une réaction en dépend.
  const exigences = kind === "damage" ? exigencesDuJet(pool.candidates) : null;
  if (exigences && combat && exigences.premierRound) roll = { ...roll, firstRound: combat.round === 1 };
  // V4-197 (Fente, esquisse A) : le pas qui l'a rapproché de sa cible ; sans plan, la phrase le dit (un verbe de déplacement).
  if (exigences && combat && exigences.elanMin !== null) {
    const lignes = await listCombatParticipants(supabase, combat.id);
    const auteur = lignes.find((l) => l.entity_id === params.ctx.entityId) ?? null;
    const cible = lignes.find((l) => `participant:${l.id}` === roll.target) ?? null;
    roll = { ...roll, elan: elanDeLaLigne(auteur, cible, turnStamp(combat.round, combat.turn_index), exigences.elanMin, approachVerbAt(params.pending.player_action_text ?? "", APPROACH_VERBS_FR) !== -1) };
  }
  if (exigences && combat && exigences.sauvegardesDeLaCible.length > 0 && roll.target?.startsWith("participant:")) {
    const cible = (await listCombatParticipants(supabase, combat.id)).find((p) => `participant:${p.id}` === roll.target);
    if (cible) {
      const targetSaves: NonNullable<PendingRoll["targetSaves"]> = {};
      for (const carac of exigences.sauvegardesDeLaCible)
        targetSaves[carac] = (await targetSaveBonus(supabase, { target: cible, isPc: false, ability: carac, campaignId: params.campaignId, worldId: params.ctx.worldId, locale: params.locale })).bonus;
      roll = { ...roll, targetSaves };
    }
  }

  const result = await interveneOnRoll(supabase, {
        callerIsGm,
    campaignId: params.campaignId,
    combat,
    roll,
    pool,
    label: `${params.pending.actor_name} — ${params.pending.what} : ${params.total}`,
    callerId: params.callerId,
    resume: { entityId: params.ctx.entityId, campaignId: params.campaignId, origin: params.origin, ...(params.pending.player_action_text ? { phrase: params.pending.player_action_text.slice(0, 400) } : {}) },
    origin: "solo_turn",
    locale: params.locale,
  });
  if (result.kind === "window") return { kind: "window", windowId: result.windowId };
  if (result.automatic.length === 0) return sansReaction;
  const parts = partsDesDegats(result.roll);
  return {
    kind: "continue",
    natural: result.roll.natural,
    total: parts.base,
    names: nomsDesReactions(pool, result.automatic),
    rules: result.automatic.map((e) => e.ruleKey),
    ...(parts.extras.length > 0 ? { extras: parts.extras } : {}),
  };
}

/**
 * V3.2-221 — un PNJ touche le personnage pendant le tour des PNJ : le tour
 * s'arrête si une réaction peut changer le coup (Bouclier : +5 à la CA,
 * décision de l'auteur, 7 décembre : on demande, on ne lance pas d'office).
 * La fenêtre est celle des jets du personnage (ADR 0075) ; sa reprise
 * rejoue la suite du tour des PNJ (`rollWindowResume.ts`, origine
 * `solo_npc_turn`).
 *
 * Coût : seulement quand un PNJ touche le personnage ; alors le réservoir du
 * personnage (combat, effets, fiche, sorts de réaction) ; une écriture si une
 * fenêtre s'ouvre.
 */
export async function fenetreSurAttaqueDePnj(
  supabase: TypedClient,
  params: {
    campaignId: string;
    callerId: string;
    locale: Locale;
    pcEntityId: string;
    pnjParticipantId: string;
    label: string;
    /** `null` : un sort qui touche d'office (Projectile magique), sans dé à montrer. */
    natural: number | null;
    total: number;
    ac: number;
    critRange: number;
    /** V4-197 : le d20 du PNJ lancé avec Avantage ou Désavantage. */
    advantage?: "advantage" | "disadvantage";
    /**
     * V4-65 : le coup est une attaque d'opportunité portée pendant le tour du personnage ; la reprise
     * (origine `solo_opportunity`) tranche ce coup puis joue celles qui restent, sans tour des PNJ.
     */
    opportunite?: { degats: number; types: string; critique: boolean; phrase: string; restants: string[] };
  },
): Promise<{ kind: "window"; windowId: string } | { kind: "continue"; touche: boolean }> {
  const [scene, campagne] = await Promise.all([getSceneState(supabase, params.campaignId), getCampaignById(supabase, params.campaignId)]);
  if (!campagne) return { kind: "continue", touche: true };
  const zones: Record<string, TriggerZone> = Object.fromEntries((scene?.present ?? []).map((p) => [p.entityId, p.zone]));
  const callerIsGm = await isWorldAdmin(supabase, { worldId: campagne.world_id, userId: params.callerId });
  const { pool, combat } = await selfReactorPool(supabase, { campaignId: params.campaignId, entityId: params.pcEntityId, userId: params.callerId, callerIsGm, zones, locale: params.locale });
  if (pool.candidates.length === 0) return { kind: "continue", touche: true };
  const roll: PendingRoll = {
    kind: "attack",
    roller: `participant:${params.pnjParticipantId}`,
    target: params.pcEntityId,
    natural: params.natural,
    total: params.total,
    critRange: params.critRange,
    ac: params.ac,
    dc: null,
    acBonus: 0,
    damage: null,
    ...(params.advantage ? { advantage: params.advantage } : {}),
  };
  const result = await interveneOnRoll(supabase, {
    callerIsGm,
    campaignId: params.campaignId,
    combat,
    roll,
    pool,
    label: params.label,
    resume: { pcEntityId: params.pcEntityId, campaignId: params.campaignId, pnjParticipantId: params.pnjParticipantId, ...(params.opportunite ? { opportunite: params.opportunite } : {}) },
    origin: params.opportunite ? "solo_opportunity" : "solo_npc_turn",
    locale: params.locale,
  });
  if (result.kind === "window") return { kind: "window", windowId: result.windowId };
  return { kind: "continue", touche: outcomeOf(result.roll) !== "miss" };
}

/**
 * V4-150 — les dégâts d'un PNJ qui vient de toucher le personnage : le tour s'arrête si une réaction peut les
 * changer (Mots cinglants : le dé du barde retiré ; Esquive instinctive : la moitié). Comme la fenêtre de
 * l'attaque, la reprise rejoue la suite du tour des PNJ (origine `solo_npc_turn`) avec les dégâts modifiés.
 *
 * Coût : seulement quand un PNJ inflige des dégâts au personnage, et seulement si sa fiche porte une réaction
 * sur un jet de dégâts (garde sans lecture) ; alors le réservoir du personnage ; une écriture si une fenêtre s'ouvre.
 */
export async function fenetreSurDegatsDePnj(
  supabase: TypedClient,
  params: {
    campaignId: string;
    callerId: string;
    locale: Locale;
    pc: CharacterActionContext;
    pnjParticipantId: string;
    label: string;
    degats: number;
    /** V4-173 : le type principal des dégâts (Défense du chasseur supérieure choisit sa résistance d'après lui). */
    type?: string;
    /** V4-173 : des dégâts sans attaque (sort à sauvegarde, souffle) ; Esquive instinctive ne s'y offre pas. */
    horsAttaque?: boolean;
    /** V4-172 (Déviation des attaques) : le type des dégâts du coup, pour les réactions filtrées par type ; absent : non filtré. */
    typeDeDegats?: string | null;
    /** V4-138 : les dégâts frappent le familier du personnage (son entité) : seules les réactions sur son familier s'offrent (Engagement du maître des chaînes). */
    familier?: string;
    /** V4-197 (Champ protecteur) : les dégâts frappent un compagnon (`participant:<id>`) ; seules les réactions aux dégâts d'un allié s'offrent. */
    allie?: string;
  },
): Promise<{ kind: "window"; windowId: string } | { kind: "continue"; degats: number; names: string | null }> {
  const sansReaction = { kind: "continue" as const, degats: params.degats, names: null };
  // Q1 : sans réaction sur des dégâts sur sa fiche, rien n'est lu.
  if (!params.pc.sheet.features.some((f) => f.activation?.activations.some((a) => a.trigger?.on === "roll" && a.trigger.roll === "damage"))) return sansReaction;
  const [scene, campagne] = await Promise.all([getSceneState(supabase, params.campaignId), getCampaignById(supabase, params.campaignId)]);
  if (!campagne) return sansReaction;
  const zones: Record<string, TriggerZone> = Object.fromEntries((scene?.present ?? []).map((p) => [p.entityId, p.zone]));
  const callerIsGm = await isWorldAdmin(supabase, { worldId: campagne.world_id, userId: params.callerId });
  const { pool, combat } = await selfReactorPool(supabase, { campaignId: params.campaignId, entityId: params.pc.entityId, userId: params.callerId, callerIsGm, loaded: params.pc, zones, locale: params.locale });
  const roll: PendingRoll = {
    kind: "damage",
    roller: `participant:${params.pnjParticipantId}`,
    target: params.familier ?? params.allie ?? params.pc.entityId,
    natural: null,
    total: params.degats,
    critRange: 20,
    ac: null,
    dc: null,
    acBonus: 0,
    damage: { base: params.degats, multiplier: 1 },
    ...(params.familier ? { targetFamiliarOf: params.pc.entityId } : {}),
    ...(params.type ?? params.typeDeDegats ? { damageType: (params.type ?? params.typeDeDegats)! } : {}),
    ...(params.horsAttaque ? { fromAttack: false as const } : {}),
  };
  const result = await interveneOnRoll(supabase, {
    callerIsGm,
    campaignId: params.campaignId,
    combat,
    roll,
    pool,
    label: params.label,
    resume: { pcEntityId: params.pc.entityId, campaignId: params.campaignId, pnjParticipantId: params.pnjParticipantId },
    origin: "solo_npc_turn",
    locale: params.locale,
  });
  if (result.kind === "window") return { kind: "window", windowId: result.windowId };
  if (result.automatic.length === 0) return sansReaction;
  return { kind: "continue", degats: Math.max(0, result.roll.total), names: nomsDesReactions(pool, result.automatic) };
}

/**
 * V4-150 — le test d'un PNJ qui réussit contre le personnage (se dégager de sa prise) : le tour s'arrête si une
 * réaction peut le faire rater (Mots cinglants). La reprise rejoue la suite du tour des PNJ (origine `solo_npc_turn`)
 * avec l'issue du test refaite. Même garde que les dégâts : sans réaction sur un test à la fiche, rien n'est lu.
 */
export async function fenetreSurTestDePnj(
  supabase: TypedClient,
  params: {
    campaignId: string;
    callerId: string;
    locale: Locale;
    pc: CharacterActionContext;
    pnjParticipantId: string;
    label: string;
    natural: number | null;
    total: number;
    dc: number;
  },
): Promise<{ kind: "window"; windowId: string } | { kind: "continue"; reussi: boolean; names: string | null }> {
  const sansReaction = { kind: "continue" as const, reussi: params.total >= params.dc, names: null };
  if (!params.pc.sheet.features.some((f) => f.activation?.activations.some((a) => a.trigger?.on === "roll" && (a.trigger.roll === "check" || a.trigger.roll === "d20") && a.trigger.subject !== "self"))) return sansReaction;
  const [scene, campagne] = await Promise.all([getSceneState(supabase, params.campaignId), getCampaignById(supabase, params.campaignId)]);
  if (!campagne) return sansReaction;
  const zones: Record<string, TriggerZone> = Object.fromEntries((scene?.present ?? []).map((p) => [p.entityId, p.zone]));
  const callerIsGm = await isWorldAdmin(supabase, { worldId: campagne.world_id, userId: params.callerId });
  const { pool, combat } = await selfReactorPool(supabase, { campaignId: params.campaignId, entityId: params.pc.entityId, userId: params.callerId, callerIsGm, loaded: params.pc, zones, locale: params.locale });
  const roll: PendingRoll = {
    kind: "check",
    roller: `participant:${params.pnjParticipantId}`,
    target: null,
    natural: params.natural,
    total: params.total,
    critRange: 20,
    ac: null,
    dc: params.dc,
    acBonus: 0,
    damage: null,
  };
  const result = await interveneOnRoll(supabase, {
    callerIsGm,
    campaignId: params.campaignId,
    combat,
    roll,
    pool,
    label: params.label,
    resume: { pcEntityId: params.pc.entityId, campaignId: params.campaignId, pnjParticipantId: params.pnjParticipantId },
    origin: "solo_npc_turn",
    locale: params.locale,
  });
  if (result.kind === "window") return { kind: "window", windowId: result.windowId };
  return { kind: "continue", reussi: outcomeOf(result.roll) === "success", names: result.automatic.length > 0 ? nomsDesReactions(pool, result.automatic) : null };
}

/**
 * V4-153 — le personnage rate la sauvegarde qu'une capacité d'un PNJ lui
 * impose pendant le tour des PNJ (un regard qui effraie, une toile) : le tour
 * s'arrête si une réaction de sa fiche peut la changer (Contre-charme contre
 * Charmé ou Effrayé, Indomptable, Inspiration héroïque). `conditions` : les
 * états qu'impose l'échec (`PendingRoll.conditions`), que lit le déclencheur
 * `against_conditions`. La reprise refait l'issue sans relancer de dé.
 *
 * Coût : seulement sur une sauvegarde ratée du personnage, et seulement si sa
 * fiche porte une réaction sur un jet de sauvegarde (aucune lecture sinon).
 */
export async function fenetreSurSauvegardeDuPj(
  supabase: TypedClient,
  params: {
    campaignId: string;
    callerId: string;
    locale: Locale;
    pc: CharacterActionContext;
    pnjParticipantId: string;
    label: string;
    natural: number;
    total: number;
    dc: number;
    conditions: readonly string[];
  },
): Promise<{ kind: "window"; windowId: string } | { kind: "continue"; reussi: boolean; names: string | null }> {
  const sansReaction = { kind: "continue" as const, reussi: params.total >= params.dc, names: null };
  if (!params.pc.sheet.features.some((f) => f.activation?.activations.some((a) => a.trigger?.on === "roll" && (a.trigger.roll === "save" || a.trigger.roll === "d20")))) return sansReaction;
  const [scene, campagne] = await Promise.all([getSceneState(supabase, params.campaignId), getCampaignById(supabase, params.campaignId)]);
  if (!campagne) return sansReaction;
  const zones: Record<string, TriggerZone> = Object.fromEntries((scene?.present ?? []).map((p) => [p.entityId, p.zone]));
  const callerIsGm = await isWorldAdmin(supabase, { worldId: campagne.world_id, userId: params.callerId });
  const { pool, combat } = await selfReactorPool(supabase, { campaignId: params.campaignId, entityId: params.pc.entityId, userId: params.callerId, callerIsGm, loaded: params.pc, zones, locale: params.locale });
  const roll: PendingRoll = {
    kind: "save",
    roller: params.pc.entityId,
    target: null,
    natural: params.natural,
    total: params.total,
    critRange: 20,
    ac: null,
    dc: params.dc,
    acBonus: 0,
    damage: null,
    conditions: [...params.conditions],
  };
  const result = await interveneOnRoll(supabase, {
    callerIsGm,
    campaignId: params.campaignId,
    combat,
    roll,
    pool,
    label: params.label,
    resume: { pcEntityId: params.pc.entityId, campaignId: params.campaignId, pnjParticipantId: params.pnjParticipantId },
    origin: "solo_npc_turn",
    locale: params.locale,
  });
  if (result.kind === "window") return { kind: "window", windowId: result.windowId };
  return { kind: "continue", reussi: outcomeOf(result.roll) === "success", names: result.automatic.length > 0 ? nomsDesReactions(pool, result.automatic) : null };
}
