import "server-only";
import { nombresDesValeurs } from "@/src/core/rules/valeursAuRepos";
import { jouerUneSuiteAutomatique } from "@/src/server/services/suitesAutomatiques";
import { clesDesAptitudes } from "@/src/core/rules/sheet";
import { CLE_DE_DE_VIE, deDeVieADepenser } from "@/src/core/rules/pacteDeLaLame";
import { FREE_CAST_PREFIX, ressourcesDesLancersGratuits } from "@/src/core/rules/magicien";
import { lancableParEmplacement } from "@/src/core/rules/castableSpells";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { zActivationBlockData, zRollOperation, type Activation } from "@/src/core/schemas/rule-blocks/playable";
import { loadSpellActivations } from "@/src/server/services/spellActivations";
import {
  applyRollOperations,
  eligibleReactions,
  outcomeOf,
  recordUse,
  turnStamp,
  zTurnUsage,
  EMPTY_TURN_USAGE,
  type EligibleReaction,
  type PendingRoll,
  type ReactionCandidate,
  cleDesNombres,
  memeCandidat,
  zonePoint,
  voitLAuteur,
  type RollOutcome,
} from "@/src/core/rules/rollWindow";
import type { TriggerActorState, TriggerContext, TriggerZone } from "@/src/core/rules/triggers";
import { getActiveCombatForCampaign, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { lireEnPoints, pointsSansForcer } from "@/src/server/services/magieDuMonde";
import { resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { orderParticipants } from "@/src/server/services/combats";
import { applySignedEngineChange, openRollWindow, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import { serverRng } from "@/src/server/services/rng";
import { activationUnlocked, effectFromRow, grantedActivations, localized, withTokenValues, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { SNEAK_ATTACK, type VueDeFrappe } from "@/src/core/rules/roublard";
import { CUNNING_STRIKES } from "@/src/core/schemas/cunningStrikes";
import { autourDeLaCible, autresCiblesDuCoup, autresEnVueDeQuiReagit, autresPresDeLaCible } from "@/src/core/rules/autreCibleDuCoup";
import { alliesDuCoup } from "@/src/core/rules/ordreALAllie";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-160 (ADR 0075) — le jet suspendu, côté ouverture.
 *
 * Au point de décision d'un jet, `interveneOnRoll` rassemble ceux qui
 * pourraient réagir (les PJ du combat et leurs règles à déclencheur),
 * applique d'office les réactions automatiques (Chance), puis :
 *  - personne ne peut choisir : il rend le jet (modifié par l'automatique),
 *    et la résolution continue d'un tenant, comme avant ;
 *  - quelqu'un peut : il ouvre une fenêtre (partie lisible + état figé,
 *    signés ensemble) et rend son identifiant. La reprise
 *    (`rollWindowResume.ts`) se fait par l'auteur du jet, avec ses droits.
 *
 * Ce module n'importe ni `targetedRoll` ni `featureActivation` (pas de cycle) :
 * la reprise, qui les appelle, vit à part.
 */

const zPendingRoll = z.object({
  kind: z.enum(["attack", "save", "check", "damage"]),
  roller: z.string(),
  target: z.string().nullable(),
  natural: z.number().int().nullable(),
  total: z.number(),
  critRange: z.number().int(),
  ac: z.number().int().nullable(),
  dc: z.number().int().nullable(),
  acBonus: z.number(),
  damage: z
    .object({
      base: z.number(),
      multiplier: z.number(),
      weaponDice: z.object({ count: z.number().int().min(1), faces: z.number().int().min(1), sum: z.number().int().min(0), min: z.number().int().min(1).max(100).optional() }).optional(),
      ajouts: z.array(z.object({ damageType: z.string().min(1).max(30), amount: z.number() })).max(8).optional(),
      converti: z.string().min(1).max(30).optional(),
    })
    .nullable(),
  // V3.1-207 : sauvegardes de l'assaillant (Majesté souveraine) et l'attaque ratée qui en résulte.
  rollerSaves: z.partialRecord(z.enum(["str", "dex", "con", "int", "wis", "cha"]), z.number()).optional(),
  forcedMiss: z.boolean().optional(),
  /** V4-197 (Éclat protecteur) : le d20 lancé avec Avantage ou Désavantage. */
  advantage: z.enum(["advantage", "disadvantage"]).optional(),
  /** V4-197 : sauvegardes de la cible (Coup meurtrier) et le premier round du combat (Assassin). */
  targetSaves: z.partialRecord(z.enum(["str", "dex", "con", "int", "wis", "cha"]), z.number()).optional(),
  firstRound: z.boolean().optional(),
  /** V4-197 (Fente) : le dernier pas de l'auteur lui a donné l'élan. */
  elan: z.boolean().optional(),
  /** V4-133 : la Visée infaillible a forcé la touche. */
  forcedHit: z.boolean().optional(),
  /** V3.1-171 : l'arme du jet (Attaque sournoise). */
  weaponProperties: z.array(z.string().max(140)).max(20).optional(),
  /** V3.2-269 : le test emploie une maîtrise (Savoir-faire). */
  proficient: z.boolean().optional(),
  /** V4-197 : la compétence du test (Présence imposante). */
  skill: z.string().max(40).optional(),
  /** V4-70 : la Botte tactique choisie. */
  masteryOverride: z.enum(["push", "sap", "slow"]).optional(),
  /** V4-125 : l'avantage ou un allié au contact de la cible (Attaque sournoise). */
  edge: z.boolean().optional(),
  /** V4-145 : les états que l'échec de la sauvegarde impose (Contre-charme). */
  conditions: z.array(z.string().max(40)).max(15).optional(),
  /** V4-146 : des dégâts d'un coup critique (les dés ajoutés sont doublés). */
  critical: z.boolean().optional(),
  /** V4-146 : le type de la créature visée (Châtiment divin contre un Fiélon ou un Mort-vivant). */
  targetCreatureType: z.string().max(40).nullable().optional(),
  targetWounded: z.boolean().optional(),
  fromAttack: z.literal(false).optional(),
  targetFamiliarOf: z.string().max(80).optional(),
  damageType: z.string().max(40).nullable().optional(),
});

const zVueDeFrappe = z.object({
  max: z.number().int().min(1).max(2),
  des: z.number().int().min(0).max(20),
  options: z.array(z.object({ id: z.enum(CUNNING_STRIKES), nom: z.string(), cout: z.number().int().min(1), refus: z.string().nullable() })).max(10),
});

const zWindowChoice = z.object({
  actorId: z.string(),
  participantId: z.string().nullable(),
  userId: z.string().nullable(),
  ruleKey: z.string(),
  activationId: z.string(),
  reaction: z.boolean(),
  /** V4-146 : se paie sur l'action Bonus du tour (Châtiment divin) : jouée avec le budget du tour. */
  bonus: z.boolean().optional(),
  limitKey: z.string().nullable(),
  numbers: z.record(z.string(), z.number()),
  operations: z.array(zRollOperation),
  usage: zTurnUsage,
  /** V3.1-165 (ADR 0076) : une réaction qui est un sort (Bouclier) : l'emplacement qu'elle dépensera. */
  spellSlot: z.number().int().min(1).max(9).optional(),
  /** Sens tactique : si le jet rate malgré la réaction, ses ressources sont rendues. */
  refundIfFailed: z.boolean().optional(),
  /** V4-125 (esquisse A) : les options de Frappe malicieuse offertes avec cette Attaque sournoise ; le choix est revérifié contre elles. */
  cunning: zVueDeFrappe.optional(),
  /** V4-137 : l'activation enchaînée sur la cible du jet (`follow_up`, Frappe occulte : À terre). */
  suite: z.string().min(1).max(100).optional(),
  /** V4-197 (Charmantes défenses, `follow_up_roller`) : la suite vise l'auteur du jet, après le jet modifié. */
  surLAuteur: z.literal(true).optional(),
  /** V4-197 (Échappatoire brumeuse) : les options qui peuvent suivre la téléportation de la suite (`<règle>#<activation>`), une au choix. */
  apres: z.array(z.object({ id: z.string().min(1).max(200), nom: z.string() })).min(1).max(8).optional(),
  /**
   * V4-197 (Balayage, esquisse A) : la suite vise une autre créature (`follow_up_other`), l'une de ces lignes du
   * combat, les plus blessées d'abord ; la réponse en choisit une (revérifiée contre cette liste), sinon la première.
   */
  autresCibles: z.array(z.object({ id: z.string().uuid(), nom: z.string() })).min(1).max(12).optional(),
  /** V4-197 (Manœuvre tactique) : la suite vise aussi la cible du jet, en seconde cible (l'ennemi de l'ordre). */
  avecLaCible: z.literal(true).optional(),
  /** V4-197 (Frappe soudaine, `follow_up_other.attack_within_m`) : une nouvelle attaque de l'arme tenue contre l'autre créature choisie. */
  attaqueEnSuite: z.object({ melee: z.boolean(), cause: z.string().min(1).max(200) }).optional(),
  /** V4-197 (Terreur collective, `follow_up_other.around_m`) : la suite vise la cible du jet et ces lignes autour d'elle, sans choix. */
  autour: z.array(z.string().uuid()).max(24).optional(),
  /**
   * V4-153 (esquisse A) : la réaction d'un allié sur la sauvegarde d'un autre PJ. Son joueur la joue lui-même,
   * avec ses droits, en répondant « Utiliser » (`answerRollWindow`) : la reprise n'applique que ses opérations.
   */
  parSonJoueur: z.literal(true).optional(),
  /**
   * V4-184 (esquisse A) : Détourner l'attaque d'un PNJ (chef gobelin) touché par l'attaque d'un PJ : le MJ choisit
   * l'allié qui prend sa place. Joué par le MJ en répondant (places et réaction) ; la reprise vise l'allié.
   */
  detour: z.object({ pnj: z.string().uuid(), allie: z.string().uuid() }).optional(),
});
export type WindowChoice = z.infer<typeof zWindowChoice>;

/** Ce qu'il faut pour reprendre : l'entrée d'origine, telle quelle (revalidée par son service à la reprise). */
export const zRollWindowState = z.object({
  __v: z.literal(1),
  /** D'où vient le jet : la reprise rejoue ce chemin (jet ciblé, sauvegarde demandée, test ou sauvegarde de la fiche). */
  origin: z.enum(["targeted", "save_request", "sheet_check", "solo_turn", "solo_npc_turn", "solo_opportunity", "table_opportunity", "table_monster_check", "table_damage_taken"]),
  campaignId: z.string().uuid(),
  combatId: z.string().uuid().nullable(),
  stamp: z.string().nullable(),
  roll: zPendingRoll,
  choices: z.array(zWindowChoice).min(1),
  resume: z.record(z.string(), z.unknown()),
});
export type RollWindowState = z.infer<typeof zRollWindowState>;

export interface ReactorPool {
  candidates: ReactionCandidate[];
  /** Pour chaque acteur : son joueur (null : le MJ), sa ligne de combat, son nom, ses nombres par règle. */
  meta: Record<string, { userId: string | null; participantId: string | null; name: string; numbers: Record<string, Record<string, number>> }>;
  ctx: TriggerContext;
  teams: Record<string, string>;
  /** V3.1-169 (ADR 0077) : la position sur le plan de chaque acteur posé, pour la portée des réactions. */
  positions: Record<string, { x: number; y: number }>;
  /**
   * V4-197 (Échappatoire brumeuse) : par acteur, les options qui suivent une téléportation (`after_teleport`), leurs
   * règles de téléportation, pour les offrir dans la fenêtre d'une réaction qui téléporte ensuite.
   */
  apresTeleport?: Record<string, { id: string; nom: string; regles: readonly string[] }[]>;
}

/**
 * Ceux qui pourraient réagir : les PJ du combat dont une règle porte un
 * déclencheur. `only` restreint aux fiches nommées (le chemin d'une joueuse :
 * seulement les siennes). Les contextes déjà chargés sont réutilisés.
 */
export async function gatherReactors(
  supabase: TypedClient,
  params: {
    campaignId: string;
    participants: readonly CombatParticipantRow[];
    pcs: readonly { entity_id: string; user_id: string | null }[];
    only?: ReadonlySet<string>;
    loaded?: readonly CharacterActionContext[];
    /** V3.1-163 : un PJ hors combat (pas de ligne de participant) : ses réactions sur son propre jet, sans compte. */
    standalone?: { entity_id: string; user_id: string | null };
    /** V3.1-216 : les zones de la scène, par entité — la portée du solo, faute de plan. Une position du plan prime. */
    zones?: Readonly<Record<string, TriggerZone>>;
    locale: Locale;
  },
): Promise<ReactorPool> {
  const pool: ReactorPool = { candidates: [], meta: {}, ctx: { actors: {} }, teams: {}, positions: {} };
  const ordre = orderParticipants(params.participants);
  for (const p of params.participants) {
    const key = p.entity_id && params.pcs.some((c) => c.entity_id === p.entity_id) ? p.entity_id : `participant:${p.id}`;
    pool.teams[key] = p.is_ally || key === p.entity_id ? "pj" : "adversaires";
    if (p.pos_x !== null && p.pos_y !== null) pool.positions[key] = { x: Number(p.pos_x), y: Number(p.pos_y) };
  }
  const rows: { pc: { entity_id: string; user_id: string | null }; p: CombatParticipantRow | null }[] = params.participants.flatMap((p) => {
    const pc = p.entity_id ? params.pcs.find((c) => c.entity_id === p.entity_id) : undefined;
    return pc ? [{ pc, p }] : [];
  });
  if (params.standalone && !rows.some((r) => r.pc.entity_id === params.standalone!.entity_id)) {
    rows.push({ pc: params.standalone, p: null });
    pool.teams[params.standalone.entity_id] = "pj";
  }
  // V3.1-216 : faute de plan (le solo), la zone de la scène tient lieu de position. Un acteur posé sur un plan garde la sienne.
  for (const [entityId, zone] of Object.entries(params.zones ?? {})) {
    if (!pool.positions[entityId]) pool.positions[entityId] = zonePoint(zone);
  }
  // V3.1-163 (ADR 0101) : les effets de tous les PJ du réservoir, en UNE lecture : les jetons qu'ils portent accordent
  // des réactions, y compris d'une règle absente de leur fiche (le dé d'Inspiration bardique reçu).
  const retenus = rows.filter(({ pc }) => !params.only || params.only.has(pc.entity_id));
  const lignesEffets =
    retenus.length > 0 ? await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: retenus.map((r) => r.pc.entity_id), participantIds: [] }) : [];
  const effetsDe = (entityId: string) =>
    lignesEffets.flatMap((row) => {
      if (row.entity_id !== entityId) return [];
      const e = effectFromRow(row, entityId);
      return e ? [e] : [];
    });
  for (const { pc, p } of retenus) {
    const ctx = params.loaded?.find((c) => c.entityId === pc.entity_id) ?? (await resolveCharacterActionContext(supabase, pc.entity_id, params.campaignId, params.locale));
    if (!ctx) continue;
    const features = ctx.sheet.features.filter((f) => f.activation?.activations.some((a) => a.trigger?.on === "roll"));
    const apres = ctx.sheet.features.flatMap((f) => (f.activation?.activations ?? []).flatMap((a) => (a.after_teleport ? [{ id: `${f.key}#${a.id}`, nom: a.label.fr ?? a.label.en ?? a.id, regles: a.after_teleport.rules }] : [])));
    if (apres.length > 0) pool.apresTeleport = { ...pool.apresTeleport, [pc.entity_id]: apres };
    const sorts = await reactionSpells(supabase, ctx);
    const effetsActifs = effetsDe(pc.entity_id);
    const etrangeres = await foreignGrantedReactions(supabase, ctx, effetsActifs);
    if (features.length === 0 && sorts.length === 0 && etrangeres.length === 0) continue;
    const state = await getEntityRuntimeState(supabase, pc.entity_id, params.campaignId);
    const usage = zTurnUsage.safeParse(p?.turn_usage);
    const numbersByRule: Record<string, Record<string, number>> = {};
    for (const f of features) {
      numbersByRule[f.key] = actorNumbersFor(ctx, f.key);
      for (const a of f.activation!.activations) {
        if (a.trigger?.on !== "roll") continue;
        if (!activationUnlocked(f.activation!, a.id, effetsActifs, f.key)) continue;
        // V4-137 (Frappe occulte) : une aptitude qui dépense un emplacement est proposée à chaque niveau libre
        // (de pacte seulement avec `slot.pact`), comme un sort ; ses formules lisent `slot.level`.
        const niveaux = a.cost.slot ? (a.cost.slot.pact ? freePactSlot(ctx, state, a.cost.slot.level) : freeSlotLevels(ctx, state, a.cost.slot.level)) : [0];
        for (const libre of niveaux) {
          if (libre > 0) numbersByRule[cleDesNombres(f.key, libre)] = { ...numbersByRule[f.key], "slot.level": libre };
          pool.candidates.push({
            actorId: pc.entity_id,
            ruleKey: f.key,
            activation: a,
            resources: ressourcesDe(ctx, state, a),
            used: state.resources,
            usage: usage.success ? usage.data : EMPTY_TURN_USAGE,
            ownTurnIndex: p ? Math.max(0, ordre.findIndex((o) => o.id === p.id)) : null,
            ...(libre > 0 ? { slotLevel: libre } : {}),
          });
        }
      }
    }
    // V3.1-163 (ADR 0101) : une réaction qu'un jeton accorde, d'une règle absente de la fiche ; ses formules lisent `token.*`.
    for (const g of etrangeres) {
      numbersByRule[g.ruleKey] = withTokenValues(actorNumbersFor(ctx, g.ruleKey), g.values);
      pool.candidates.push({
        actorId: pc.entity_id,
        ruleKey: g.ruleKey,
        activation: g.activation,
        resources: ctx.sheet.resources,
        used: state.resources,
        usage: usage.success ? usage.data : EMPTY_TURN_USAGE,
        ownTurnIndex: p ? Math.max(0, ordre.findIndex((o) => o.id === p.id)) : null,
      });
    }
    // V3.1-165 (ADR 0076) : un sort de réaction préparé (Bouclier), tant qu'un emplacement de son niveau ou plus reste.
    // V4-146 : un sort dont les formules lisent `slot.level` (Châtiment divin) est proposé à chaque niveau libre ; les
    // autres (Bouclier) au plus petit, le seul qui ait un sens.
    for (const sort of sorts) {
      const base = sort.activation.cost.slot?.level ?? 0;
      // V5-50 : payé en points, il part à son niveau, et seulement s'il part sans forcer.
      const enPoints = await lireEnPoints(supabase, ctx, { campaignId: params.campaignId, cle: sort.key });
      if (enPoints && !pointsSansForcer(enPoints.ctx, enPoints.prix, state.resources)) continue;
      const niveaux = base === 0 || enPoints ? [base] : JSON.stringify(sort.activation).includes("slot.level") ? freeSlotLevels(ctx, state, base) : [lowestFreeSlot(ctx, state, base)].filter((n): n is number => n !== null);
      for (const libre of niveaux) {
        numbersByRule[cleDesNombres(sort.key, libre)] = { ...actorNumbersFor(enPoints?.ctx ?? ctx, sort.key), "slot.level": libre };
        pool.candidates.push({
          actorId: pc.entity_id,
          ruleKey: sort.key,
          activation: sort.activation,
          resources: ctx.sheet.resources,
          used: state.resources,
          usage: usage.success ? usage.data : EMPTY_TURN_USAGE,
          ownTurnIndex: p ? Math.max(0, ordre.findIndex((o) => o.id === p.id)) : null,
          ...(libre > 0 ? { slotLevel: libre } : {}),
        });
      }
    }
    // V4-197 (Présage) : les dés notés au Repos long, lus par toutes ses réactions (et leurs conditions).
    const notes = nombresDesValeurs(ctx.sheet.resources, state.resources);
    if (Object.keys(notes).length > 0) for (const k of Object.keys(numbersByRule)) numbersByRule[k] = { ...numbersByRule[k], ...notes };
    pool.meta[pc.entity_id] = { userId: pc.user_id, participantId: p?.id ?? null, name: ctx.entityName, numbers: numbersByRule };
    const premiere = features[0]?.key ?? sorts[0]?.key ?? "";
    // V4-197 : ses effets qui durent, avec leur source (Légende vivante : `requires bears_effect`), déjà lus ci-dessus.
    const marques = effetsDe(pc.entity_id).map((e) => ({ effect: e.effectId, source: e.source }));
    const actor: TriggerActorState = { conditions: [...state.conditions], features: clesDesAptitudes(ctx.sheet.features), numbers: numbersByRule[premiere] ?? {}, ...(marques.length > 0 ? { marks: marques } : {}) };
    pool.ctx = { actors: { ...pool.ctx.actors, [pc.entity_id]: actor } };
  }
  // V4-125 : les états des autres participants (un monstre Invisible ou Caché), pour qu'une réaction qui exige de voir
  // l'auteur du jet (Esquive instinctive) le sache. Aucune lecture de plus : ils sont sur les lignes du combat.
  for (const p of params.participants) {
    const key = p.entity_id && params.pcs.some((c) => c.entity_id === p.entity_id) ? p.entity_id : `participant:${p.id}`;
    if (pool.ctx.actors[key]) continue;
    const conditions = Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : [];
    pool.ctx = { actors: { ...pool.ctx.actors, [key]: { conditions, features: [], numbers: {} } } };
  }
  // V4-197 (Esprit de la vengeance) : les effets que portent les autres participants (le Vœu d'hostilité), lus
  // seulement quand une réaction du lot en dépend : une lecture de plus, pas à chaque jet.
  // V4-197 (Attaque feinte) : de même pour un effet que doit porter la cible du jet.
  if (pool.candidates.some((c) => c.activation.trigger?.on === "roll" && (c.activation.trigger.roller_bears_effect || c.activation.trigger.target_bears_effect))) {
    const autres = params.participants.filter((p) => !pool.meta[p.entity_id ?? ""]);
    const lignes = autres.length > 0 ? await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: [], participantIds: autres.map((p) => p.id) }) : [];
    for (const p of autres) {
      const key = `participant:${p.id}`;
      const marques = lignes.flatMap((row) => (row.combat_participant_id === p.id ? [effectFromRow(row, key)] : [])).flatMap((e) => (e ? [{ effect: e.effectId, source: e.source }] : []));
      const actuel = pool.ctx.actors[key];
      if (actuel && marques.length > 0) pool.ctx = { actors: { ...pool.ctx.actors, [key]: { ...actuel, marks: marques } } };
    }
  }
  return pool;
}

/**
 * V3.1-163 (ADR 0101) — les réactions que des jetons accordent à un PJ depuis
 * une règle absente de sa fiche : la règle vient de l'effet (`source_key`), son
 * bloc d'activation est lu en une requête groupée, seulement s'il y en a.
 */
async function foreignGrantedReactions(
  supabase: TypedClient,
  ctx: CharacterActionContext,
  effects: readonly ActiveDurableEffect[],
): Promise<{ ruleKey: string; activation: Activation; values: Record<string, number> }[]> {
  const possedees = new Set(ctx.sheet.features.map((f) => f.key));
  const accordees = grantedActivations(effects, ctx.entityId).filter((g) => !possedees.has(g.ruleKey));
  if (accordees.length === 0) return [];
  const blocs = await resolveEntryBlocksInRulesetBatch(supabase, ctx.rulesetId, [...new Set(accordees.map((g) => g.ruleKey))]);
  const out: { ruleKey: string; activation: Activation; values: Record<string, number> }[] = [];
  for (const g of accordees) {
    const lu = zActivationBlockData.safeParse(blocs.get(g.ruleKey)?.blocksByType.get("activation"));
    const activation = lu.success ? lu.data.activations.find((a) => a.id === g.activationId) : undefined;
    // Un jeton par activation suffit : deux dés reçus du même barde ne proposent pas deux fois la même réaction.
    // V4-197 (Bastion de loi) : une réponse qui dépense plusieurs usages n'est offerte que s'il en reste assez.
    if (activation?.trigger?.on === "roll" && g.usesLeft >= (activation.token_uses ?? 1) && !out.some((o) => o.ruleKey === g.ruleKey && o.activation.id === activation.id)) out.push({ ruleKey: g.ruleKey, activation, values: g.values });
  }
  return out;
}

/**
 * V3.1-199 — les réactions jouées d'office, nommées pour le journal : le libellé
 * de l'activation et qui la joue (« Majesté : l'attaque rate (Lyra) »), jamais
 * la clé technique de la règle.
 */
export function nomsDesReactions(pool: ReactorPool, reactions: readonly Pick<EligibleReaction, "actorId" | "ruleKey" | "activationId">[]): string {
  return reactions
    .map((e) => {
      const c = pool.candidates.find((x) => x.actorId === e.actorId && x.ruleKey === e.ruleKey && x.activation.id === e.activationId);
      const quoi = c ? localized(c.activation.label) : e.ruleKey;
      const qui = pool.meta[e.actorId]?.name;
      return qui ? `${quoi} (${qui})` : quoi;
    })
    .join(", ");
}

/** La ligne publique d'une fenêtre (`roll_windows.choices`) : ce que lit chaque répondant, ni CA ni DD. */
export const zChoixPublic = z.object({
  user_id: z.string().nullable(),
  actor_label: z.string(),
  rule_key: z.string(),
  activation_id: z.string(),
  label: z.string(),
  changes_outcome: z.boolean().nullable(),
  /** V4-153 : l'entité de l'allié qui joue cette ligne lui-même (`parSonJoueur`). */
  actor_id: z.string().optional(),
  /** V4-197 (Balayage) : les créatures que la suite peut viser, et la ligne de l'acteur (où le choix s'écrit). */
  autres_cibles: z.array(z.object({ id: z.string(), nom: z.string() })).optional(),
  /** V4-197 (Manœuvre tactique) : ces autres cibles sont des alliés qui reçoivent un ordre. */
  autres_allies: z.literal(true).optional(),
  /** V4-197 (Échappatoire brumeuse) : les options qui peuvent suivre la téléportation de la suite ; la réponse en choisit une, ou aucune. */
  options_apres: z.array(z.object({ id: z.string(), nom: z.string() })).optional(),
  participant_id: z.string().nullable().optional(),
});

/**
 * V4-153 (esquisse A) — une réaction d'un allié notée quand le MJ envoie une demande de sauvegarde à un PJ
 * (le MJ lit toutes les fiches ; la joueuse qui répond, non) : la ligne figée de la fenêtre et sa vue publique.
 * Offerte seulement si la sauvegarde est ratée. Rien de la fiche de l'allié hors de cette réaction.
 */
export const zReactionDAllie = z.object({ choice: zWindowChoice, view: zChoixPublic });
export type ReactionDAllie = z.infer<typeof zReactionDAllie>;

/** V4-184 : la clé de Détourner l'attaque dans une fenêtre de réaction. */
export const DETOURNER_L_ATTAQUE = "redirect-attack";

/**
 * V4-184 (esquisse A) — les lignes de Détourner l'attaque offertes au MJ : une par allié qui peut prendre la place
 * du PNJ visé (« g1 prend sa place »), sans CA ni PV (ce que tout répondant lit, ADR 0040).
 */
export function lignesDeDetour(p: { pnj: { id: string; label: string }; nom: string; allies: readonly { id: string; label: string }[] }): ReactionDAllie[] {
  return p.allies.map((a) => ({
    choice: {
      actorId: `participant:${p.pnj.id}`,
      participantId: p.pnj.id,
      userId: null,
      ruleKey: DETOURNER_L_ATTAQUE,
      activationId: `detour:${p.pnj.id}:${a.id}`,
      reaction: true,
      limitKey: null,
      numbers: {},
      operations: [],
      usage: EMPTY_TURN_USAGE,
      detour: { pnj: p.pnj.id, allie: a.id },
    },
    view: { user_id: null, actor_label: p.pnj.label, rule_key: DETOURNER_L_ATTAQUE, activation_id: `detour:${p.pnj.id}:${a.id}`, label: `${p.nom} : ${a.label} prend sa place`, changes_outcome: null },
  }));
}

export type InterveneResult =
  | { kind: "continue"; roll: PendingRoll; automatic: EligibleReaction[] }
  | { kind: "window"; windowId: string };

/** L'ordre de l'ADR 0075 : l'auteur du jet, puis la cible, puis les autres. */
function rank(e: EligibleReaction, roll: PendingRoll): number {
  if (e.actorId === roll.roller) return 0;
  if (e.actorId === roll.target) return 1;
  return 2;
}

const OUTCOME_FR: Record<RollOutcome, string> = { hit: "touché", miss: "raté", success: "réussi", failure: "raté" };

/**
 * Le point de décision. `label` est la phrase des joueurs (« Gobelin attaque
 * Lia : 17 »), sans CA ni DD. `resume` est l'entrée à rejouer à la reprise.
 */
export async function interveneOnRoll(
  supabase: TypedClient,
  params: {
    campaignId: string;
    combat: CombatRow | null;
    roll: PendingRoll;
    pool: ReactorPool;
    label: string;
    resume: Record<string, unknown>;
    /** V3.1-163 : par défaut un jet ciblé. */
    origin?: RollWindowState["origin"];
    locale: Locale;
    /** Qui écrit le compte d'une réaction automatique limitée (Sauvagerie martiale) : le MJ directement, une joueuse par changement signé. */
    callerIsGm: boolean;
    /** V4-125 (esquisse A) : les options de Frappe malicieuse de ce roublard, montrées avec son Attaque sournoise. */
    frappes?: { actorId: string; vue: VueDeFrappe };
    /** V4-153 (esquisse A) : les réactions des alliés notées à la demande, ajoutées si le jet est raté. */
    alliesSiRate?: readonly ReactionDAllie[];
    /** V4-184 (esquisse A) : les lignes de Détourner l'attaque du PNJ visé, ajoutées si le jet touche. */
    pnjSiTouche?: readonly ReactionDAllie[];
    /** V4-197 (Fragilisation occulte) : qui joue ; avec lui, la suite (`follow_up`) d'une réaction automatique se joue sur la cible du jet. */
    callerId?: string;
  },
): Promise<InterveneResult> {
  const stamp = params.combat ? turnStamp(params.combat.round, params.combat.turn_index) : null;
  const { automatic, choices } = eligibleReactions({ roll: params.roll, candidates: params.pool.candidates, ctx: params.pool.ctx, teams: params.pool.teams, stamp, rng: serverRng, positions: params.pool.positions });

  // Les réactions automatiques (Chance) s'appliquent d'office, avant la fenêtre.
  const activationOf = (e: EligibleReaction) => params.pool.candidates.find((c) => memeCandidat(c, e))?.activation;
  const opsOf = (e: EligibleReaction) => activationOf(e)?.roll_operations ?? [];
  const numbersOf = (e: EligibleReaction) => params.pool.meta[e.actorId]?.numbers[cleDesNombres(e.ruleKey, e.slotLevel)] ?? {};
  const roll = automatic.length === 0 ? params.roll : applyRollOperations(params.roll, automatic.map((e) => ({ actorId: e.actorId, operations: opsOf(e), numbers: numbersOf(e) })), serverRng).roll;
  await recordAutomaticLimits(supabase, { campaignId: params.campaignId, pool: params.pool, automatic, stamp, callerIsGm: params.callerIsGm });
  if (params.callerId) await jouerLesSuitesAutomatiques(supabase, { campaignId: params.campaignId, roll, automatic, activationOf, callerId: params.callerId, callerIsGm: params.callerIsGm, locale: params.locale });
  // V4-153 : les réactions des alliés (Contre-charme), sur un jet qui reste raté après l'automatique.
  const allies = [...(outcomeOf(roll) === "failure" ? (params.alliesSiRate ?? []) : []), ...(outcomeOf(roll) === "hit" ? (params.pnjSiTouche ?? []) : [])];
  if (choices.length === 0 && allies.length === 0) return { kind: "continue", roll, automatic };

  // Après l'automatique, l'éligibilité peut avoir changé (Chance a relancé un 1) : on la refait.
  const again = automatic.length === 0 ? choices : eligibleReactions({ roll, candidates: params.pool.candidates, ctx: params.pool.ctx, teams: params.pool.teams, stamp, rng: serverRng, positions: params.pool.positions }).choices;
  if (again.length === 0 && allies.length === 0) return { kind: "continue", roll, automatic };
  // V4-197 (Fureur divine) : offerte à la première touche du tour, elle s'y compte, prise ou non.
  const premieres = again.filter((e) => e.premiereTouche);
  if (premieres.length > 0) await recordAutomaticLimits(supabase, { campaignId: params.campaignId, pool: params.pool, automatic: premieres, stamp, callerIsGm: params.callerIsGm });
  const ordered = [...again].sort((a, b) => rank(a, roll) - rank(b, roll));

  const frappesDe = (e: EligibleReaction): VueDeFrappe | null =>
    params.frappes && e.ruleKey === SNEAK_ATTACK && e.actorId === params.frappes.actorId && params.frappes.vue.options.length > 0 ? params.frappes.vue : null;
  const usageOf = (e: EligibleReaction) => params.pool.candidates.find((c) => c.actorId === e.actorId)?.usage ?? EMPTY_TURN_USAGE;
  // V4-197 (Balayage, esquisse A) : les autres créatures qu'une suite peut viser ; lues seulement si une réaction en a besoin.
  // Sans créature possible, la réaction n'est pas offerte (elle ne ferait rien).
  const autres = new Map<EligibleReaction, { id: string; nom: string }[]>();
  const autour = new Map<EligibleReaction, string[]>();
  if (ordered.some((e) => activationOf(e)?.follow_up_other) && params.combat) {
    const lignes = params.callerIsGm ? await listCombatParticipants(supabase, params.combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: params.combat.id });
    const cleDe = (l: CombatParticipantRow) => (l.entity_id && params.pool.teams[l.entity_id] !== undefined ? l.entity_id : `participant:${l.id}`);
    const ligneDe = (cle: string | null) => lignes.find((l) => cleDe(l) === cle) ?? null;
    const cible = ligneDe(roll.target);
    const auteur = ligneDe(roll.roller);
    const aDistance = (roll.weaponProperties ?? []).includes("ranged");
    for (const e of ordered) {
      const suite = activationOf(e)?.follow_up_other;
      if (!suite) continue;
      const vues = lignes.map((l) => ({ id: l.id, nom: l.label, ca: l.ac, pv: l.hp_current, pvMax: l.hp_max, pos: l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null, allie: params.pool.teams[cleDe(l)] === "pj" }));
      // V4-197 (Frappe soudaine) : une nouvelle attaque contre une autre créature près de la cible, choisie dans la fenêtre.
      if ("attack_within_m" in suite) {
        autres.set(e, cible ? autresPresDeLaCible(vues, { cible: cible.id, auteur: auteur?.id ?? null, rayonM: suite.attack_within_m }).slice(0, 12) : []);
        continue;
      }
      // V4-197 (Fascination détournée) : une autre créature à portée de qui réagit, ni lui ni l'auteur du jet, choisie dans la fenêtre.
      if ("seen_within_m" in suite) {
        const qui = ligneDe(e.actorId);
        const vue = (id: string) => {
          const l = lignes.find((x) => x.id === id);
          return l ? voitLAuteur(params.pool.ctx, e.actorId, cleDe(l)) : false;
        };
        autres.set(e, qui ? autresEnVueDeQuiReagit(vues, { qui: qui.id, exclus: auteur ? [auteur.id] : [], rayonM: suite.seen_within_m }).filter((c) => vue(c.id)).slice(0, 12) : []);
        continue;
      }
      // V4-197 (Terreur collective) : la cible et chaque créature autour d'elle, sans choix.
      if ("around_m" in suite) {
        if (cible) autour.set(e, autourDeLaCible(vues, { cible: cible.id, auteur: auteur?.id ?? null, rayonM: suite.around_m }).slice(0, 24));
        continue;
      }
      // V4-197 (Manœuvre tactique) : un allié de l'auteur, qui reçoit l'ordre ; la cible du jet suit en seconde cible.
      const liste =
        "allies" in suite
          ? cible && auteur
            ? alliesDuCoup(vues, { auteur: auteur.id, camp: params.pool.teams[cleDe(auteur)] === "pj" }).slice(0, 12)
            : []
          : cible && !aDistance
            ? autresCiblesDuCoup(vues, { cible: cible.id, auteur: auteur?.id ?? null, rayonM: suite.within_m, allongeM: (roll.weaponProperties ?? []).includes("reach") ? 3 : 1.5, total: roll.total }).slice(0, 12)
            : [];
      autres.set(e, liste);
    }
  }
  // V4-197 (Échappatoire brumeuse) : une réaction dont la suite téléporte, et les options qui suivent cette règle.
  const apresDe = (e: EligibleReaction): { id: string; nom: string }[] =>
    activationOf(e)?.follow_up ? (params.pool.apresTeleport?.[e.actorId] ?? []).filter((o) => o.regles.includes(e.ruleKey)).map((o) => ({ id: o.id, nom: o.nom })).slice(0, 8) : [];
  const autourDeLaCibleSeul = (e: EligibleReaction) => { const f = activationOf(e)?.follow_up_other; return f !== undefined && "around_m" in f; };
  const offertes = ordered.filter((e) => !activationOf(e)?.follow_up_other || autourDeLaCibleSeul(e) || (autres.get(e) ?? []).length > 0);
  if (offertes.length === 0 && allies.length === 0) return { kind: "continue", roll, automatic };
  const stateChoices: WindowChoice[] = offertes.map((e) => ({
    actorId: e.actorId,
    participantId: params.pool.meta[e.actorId]?.participantId ?? null,
    userId: params.pool.meta[e.actorId]?.userId ?? null,
    ruleKey: e.ruleKey,
    activationId: e.activationId,
    reaction: e.reaction,
    ...(e.bonus ? { bonus: true } : {}),
    limitKey: e.limitKey,
    numbers: numbersOf(e),
    operations: [...opsOf(e)],
    usage: usageOf(e),
    ...(e.slotLevel ? { spellSlot: e.slotLevel } : {}),
    ...(activationOf(e)?.refund_if_failed ? { refundIfFailed: true } : {}),
    ...(frappesDe(e) ? { cunning: frappesDe(e)! } : {}),
    ...(activationOf(e)?.follow_up ? { suite: activationOf(e)!.follow_up! } : {}),
    ...(activationOf(e)?.follow_up_roller ? { surLAuteur: true as const } : {}),
    ...(apresDe(e).length > 0 ? { apres: apresDe(e) } : {}),
    ...((autres.get(e) ?? []).length > 0 ? { autresCibles: autres.get(e)! } : {}),
    ...(activationOf(e)?.follow_up_other && "allies" in activationOf(e)!.follow_up_other! ? { avecLaCible: true as const } : {}),
    ...((autour.get(e) ?? []).length > 0 ? { autour: autour.get(e)! } : {}),
    ...(activationOf(e)?.follow_up_other && "attack_within_m" in activationOf(e)!.follow_up_other! ? { attaqueEnSuite: { melee: !(roll.weaponProperties ?? []).includes("ranged"), cause: activationOf(e)!.label[params.locale] ?? activationOf(e)!.label.fr ?? e.activationId } } : {}),
  }));
  stateChoices.push(...allies.map((a) => a.choice));
  const activationLabel = (e: EligibleReaction) => {
    const a = activationOf(e);
    const nom = a ? (a.label[params.locale] ?? a.label.fr ?? a.id) : e.activationId;
    // V4-146 : le même sort offert à plusieurs niveaux dit lequel chaque bouton dépense.
    const plusieurs = ordered.filter((o) => o.actorId === e.actorId && o.ruleKey === e.ruleKey && o.activationId === e.activationId).length > 1;
    return plusieurs && e.slotLevel ? `${nom} (${params.locale === "en" ? "level" : "niveau"} ${e.slotLevel})` : nom;
  };
  const outcome = outcomeOf(roll);
  const state: RollWindowState = {
    __v: 1,
    origin: params.origin ?? "targeted",
    campaignId: params.campaignId,
    combatId: params.combat?.id ?? null,
    stamp,
    roll,
    choices: stateChoices,
    resume: params.resume,
  };
  const windowId = await openRollWindow(supabase, {
    campaignId: params.campaignId,
    window: {
      combat_id: params.combat?.id ?? null,
      kind: roll.kind,
      label: params.label,
      // Ce que tout répondant lit : le total et l'issue, jamais la CA ni le DD (ADR 0040).
      view: { total: roll.total, natural: roll.natural, outcome: outcome ? OUTCOME_FR[outcome] : null },
      choices: offertes.map((e) => ({
        user_id: params.pool.meta[e.actorId]?.userId ?? null,
        actor_label: params.pool.meta[e.actorId]?.name ?? "?",
        rule_key: e.ruleKey,
        activation_id: e.activationId,
        label: activationLabel(e),
        changes_outcome: e.changesOutcome,
        // V4-125 : la ligne du roublard (où son choix s'écrit) et ses options de Frappe malicieuse ; ni CA ni DD.
        ...(frappesDe(e) ? { cunning: frappesDe(e), participant_id: params.pool.meta[e.actorId]?.participantId ?? null } : {}),
        ...((autres.get(e) ?? []).length > 0 ? { autres_cibles: autres.get(e), participant_id: params.pool.meta[e.actorId]?.participantId ?? null } : {}),
        ...(activationOf(e)?.follow_up_other && "allies" in activationOf(e)!.follow_up_other! ? { autres_allies: true } : {}),
        ...(apresDe(e).length > 0 ? { options_apres: apresDe(e), participant_id: params.pool.meta[e.actorId]?.participantId ?? null } : {}),
      })).concat(allies.map((a) => a.view)),
      state: zRollWindowState.parse(state) as unknown as Record<string, unknown>,
    },
  });
  return { kind: "window", windowId };
}

/**
 * V4-153 (esquisse A) — les réactions que les AUTRES PJ du combat pourraient
 * jouer si ce PJ rate cette sauvegarde (Contre-charme d'un barde à 9 m contre
 * Charmé ou Effrayé), jugées sur un échec : notées par le MJ quand il envoie
 * la demande, car la joueuse qui répondra ne lit pas la fiche des autres.
 * Seulement les lignes d'une joueuse (le MJ a « Continuer »), jouées par elle
 * (`parSonJoueur`). Coût : la fiche de chaque autre PJ du combat ; l'appelant
 * ne le demande que pour une sauvegarde qui impose un état.
 */
export async function reactionsDesAllies(
  supabase: TypedClient,
  params: {
    campaignId: string;
    combat: CombatRow;
    participants: readonly CombatParticipantRow[];
    pcs: readonly { entity_id: string; user_id: string | null }[];
    targetEntityId: string;
    dc: number;
    conditions: readonly string[];
    locale: Locale;
  },
): Promise<ReactionDAllie[]> {
  const autres = new Set(params.pcs.filter((c) => c.entity_id !== params.targetEntityId && c.user_id && params.participants.some((p) => p.entity_id === c.entity_id)).map((c) => c.entity_id));
  if (autres.size === 0) return [];
  const pool = await gatherReactors(supabase, { campaignId: params.campaignId, participants: params.participants, pcs: params.pcs, only: autres, locale: params.locale });
  if (pool.candidates.length === 0) return [];
  const stamp = turnStamp(params.combat.round, params.combat.turn_index);
  // Un échec d'un point : seule l'issue compte pour le déclencheur (« sauvegarde ratée »), pas le dé.
  const roll: PendingRoll = { kind: "save", roller: params.targetEntityId, target: null, natural: null, total: params.dc - 1, critRange: 20, ac: null, dc: params.dc, acBonus: 0, damage: null, conditions: [...params.conditions] };
  const { choices } = eligibleReactions({ roll, candidates: pool.candidates, ctx: pool.ctx, teams: pool.teams, stamp, rng: serverRng, positions: pool.positions });
  return choices.flatMap((e) => {
    const meta = pool.meta[e.actorId];
    const candidat = pool.candidates.find((c) => c.actorId === e.actorId && c.ruleKey === e.ruleKey && c.activation.id === e.activationId);
    if (e.actorId === params.targetEntityId || !meta?.userId || !candidat) return [];
    const numbers = meta.numbers[e.ruleKey] ?? {};
    return [
      {
        choice: {
          actorId: e.actorId,
          participantId: meta.participantId,
          userId: meta.userId,
          ruleKey: e.ruleKey,
          activationId: e.activationId,
          reaction: e.reaction,
          limitKey: e.limitKey,
          numbers,
          operations: [...(candidat.activation.roll_operations ?? [])],
          usage: candidat.usage,
          parSonJoueur: true as const,
        },
        view: {
          user_id: meta.userId,
          actor_label: meta.name,
          rule_key: e.ruleKey,
          activation_id: e.activationId,
          label: candidat.activation.label[params.locale] ?? candidat.activation.label.fr ?? candidat.activation.id,
          changes_outcome: e.changesOutcome,
          actor_id: e.actorId,
        },
      },
    ];
  });
}

/**
 * V3.1-163 — le réservoir d'un seul personnage, pour un jet qui ne regarde
 * que lui (sa sauvegarde, son test) : en combat, avec sa ligne (réaction et
 * limite comptées) ; hors combat, sans compte. Une joueuse lit le combat par
 * une demande signée (ADR 0069).
 */
export async function selfReactorPool(
  supabase: TypedClient,
  params: {
    campaignId: string;
    entityId: string;
    userId: string | null;
    callerIsGm: boolean;
    loaded?: CharacterActionContext;
    /** V3.1-216 : les zones de la scène (le solo n'a pas de plan). */
    zones?: Readonly<Record<string, TriggerZone>>;
    locale: Locale;
  },
): Promise<{ pool: ReactorPool; combat: CombatRow | null }> {
  const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
  const running = combat && combat.status === "running" ? combat : null;
  const participants = running
    ? params.callerIsGm
      ? await listCombatParticipants(supabase, running.id)
      : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: running.id })
    : [];
  const pc = { entity_id: params.entityId, user_id: params.userId };
  const pool = await gatherReactors(supabase, {
    campaignId: params.campaignId,
    participants,
    pcs: [pc],
    only: new Set([params.entityId]),
    loaded: params.loaded ? [params.loaded] : [],
    standalone: pc,
    ...(params.zones ? { zones: params.zones } : {}),
    locale: params.locale,
  });
  return { pool, combat: running };
}

/** V3.1-165 : les sorts connus du personnage qui portent une activation à déclencheur (une lecture groupée). */
async function reactionSpells(supabase: TypedClient, ctx: CharacterActionContext): Promise<{ key: string; activation: Activation }[]> {
  const blocs = await loadSpellActivations(supabase, ctx);
  // V3.2-219 : un sort du grimoire non préparé ne se lance pas en réaction.
  return Object.entries(blocs)
    .filter(([key]) => ctx.competences?.magie || lancableParEmplacement(ctx.spellcastingData, key))
    .flatMap(([key, b]) => b.activations.filter((a) => a.trigger?.on === "roll").map((activation) => ({ key, activation })));
}

/** V4-146 : chaque niveau d'emplacement libre d'au moins `base` (ordinaires, puis celui de la réserve de pacte), du plus petit au plus grand. */
function freeSlotLevels(ctx: CharacterActionContext, state: { spell_slots_used: Record<string, number>; pact_slots_used: number }, base: number): number[] {
  const niveaux = new Set<number>();
  for (let n = base; n <= 9; n++) if ((state.spell_slots_used[String(n)] ?? 0) < (ctx.sheet.spellcasting?.slots[n] ?? 0)) niveaux.add(n);
  const pact = ctx.sheet.spellcasting?.pactSlots;
  if (pact && pact.slotLevel >= base && state.pact_slots_used < pact.count) niveaux.add(pact.slotLevel);
  return [...niveaux].sort((a, b) => a - b);
}

/** Le plus petit emplacement libre d'au moins `base` (ordinaire, puis la réserve de pacte) ; `null` s'il n'y en a plus. */
/** V4-137 (Buveuse de vie) : un coût en dé de vie se paie tant qu'il en reste un (clé réservée, hors des ressources de la fiche). */
function ressourcesDe(ctx: CharacterActionContext, state: { hit_dice: Record<string, number> }, a: Activation): { key: string; max: number }[] {
  // V4-197 (Échappatoire brumeuse) : un usage gratuit d'un sort accordé se dépense comme une ressource.
  const fiche = a.cost.resources.some((r) => r.key.startsWith(FREE_CAST_PREFIX)) ? [...ctx.sheet.resources, ...ressourcesDesLancersGratuits(ctx.sheet.grantedSpells)] : ctx.sheet.resources;
  if (!a.cost.resources.some((r) => r.key === CLE_DE_DE_VIE)) return fiche;
  const de = deDeVieADepenser({ ...ctx.hitDiceTotals, ...state.hit_dice });
  return [...fiche, { key: CLE_DE_DE_VIE, max: de?.restants ?? 0 }];
}

/** V4-137 : le niveau des emplacements de pacte s'il en reste un (et qu'il atteint `base`), sinon rien. */
function freePactSlot(ctx: CharacterActionContext, state: { pact_slots_used: number }, base: number): number[] {
  const pact = ctx.sheet.spellcasting?.pactSlots;
  return pact && pact.slotLevel >= Math.max(1, base) && state.pact_slots_used < pact.count ? [pact.slotLevel] : [];
}

function lowestFreeSlot(ctx: CharacterActionContext, state: { spell_slots_used: Record<string, number>; pact_slots_used: number }, base: number): number | null {
  for (let n = base; n <= 9; n++) {
    if ((state.spell_slots_used[String(n)] ?? 0) < (ctx.sheet.spellcasting?.slots[n] ?? 0)) return n;
  }
  const pact = ctx.sheet.spellcasting?.pactSlots;
  if (pact && pact.slotLevel >= base && state.pact_slots_used < pact.count) return pact.slotLevel;
  return null;
}

/**
 * V3.1-163 — une attaque lancée depuis la fiche, sans cible : sans CA, le jet
 * n'a pas d'issue, donc aucune fenêtre. Seules les réactions automatiques du
 * personnage sur son propre jet s'appliquent (Chance relance un 1 naturel).
 * Rend le jet modifié et les noms des réactions jouées, pour le journal.
 *
 * Coût (QUOTAS) : le réservoir d'un seul personnage (le combat en cours, ses
 * effets, sa fiche déjà chargée) ; rien n'est écrit.
 */
export async function automaticSelfReactions(
  supabase: TypedClient,
  params: { campaignId: string; ctx: CharacterActionContext; callerId: string; roll: PendingRoll; locale: Locale },
): Promise<{ roll: PendingRoll; names: string | null }> {
  // Aucune lecture quand la fiche ne porte aucune réaction automatique (le cas courant) : QUOTAS Q1.
  const automatique = params.ctx.sheet.features.some((f) => f.activation?.activations.some((a) => a.trigger?.on === "roll" && a.trigger.automatic === true));
  if (!automatique) return { roll: params.roll, names: null };
  const callerIsGm = await isWorldAdmin(supabase, { worldId: params.ctx.worldId, userId: params.callerId });
  const { pool, combat } = await selfReactorPool(supabase, {
    campaignId: params.campaignId,
    entityId: params.ctx.entityId,
    userId: callerIsGm ? null : params.callerId,
    callerIsGm,
    loaded: params.ctx,
    locale: params.locale,
  });
  const stamp = combat ? turnStamp(combat.round, combat.turn_index) : null;
  const { automatic } = eligibleReactions({ roll: params.roll, candidates: pool.candidates, ctx: pool.ctx, teams: pool.teams, stamp, rng: serverRng, positions: pool.positions });
  if (automatic.length === 0) return { roll: params.roll, names: null };
  const opsOf = (e: EligibleReaction) => pool.candidates.find((c) => memeCandidat(c, e))?.activation.roll_operations ?? [];
  const roll = applyRollOperations(params.roll, automatic.map((e) => ({ actorId: e.actorId, operations: opsOf(e), numbers: pool.meta[e.actorId]?.numbers[cleDesNombres(e.ruleKey, e.slotLevel)] ?? {} })), serverRng).roll;
  await recordAutomaticLimits(supabase, { campaignId: params.campaignId, pool, automatic, stamp, callerIsGm });
  return { roll, names: nomsDesReactions(pool, automatic) };
}

/**
 * V4-197 (Fragilisation occulte) — la suite (`follow_up`) d'une réaction automatique, jouée d'office sur la créature
 * du jet (une ligne du combat), comme la fenêtre joue celle d'une réaction choisie (`rollWindowResume`).
 *
 * Coût (QUOTAS) : seulement pour une réaction automatique qui a une suite (rare) ; l'activation de la suite.
 */
async function jouerLesSuitesAutomatiques(
  supabase: TypedClient,
  p: { campaignId: string; roll: PendingRoll; automatic: readonly EligibleReaction[]; activationOf: (e: EligibleReaction) => { follow_up?: string; follow_up_roller?: boolean } | undefined; callerId: string; callerIsGm: boolean; locale: Locale },
): Promise<void> {
  const cible = p.roll.target?.startsWith("participant:") ? p.roll.target.slice("participant:".length) : null;
  // V4-197 (Bouclier mental) : une suite sur l'auteur du jet (`follow_up_roller`), qui lit le total du jet (`roll.total`).
  const auteur = p.roll.roller.startsWith("participant:") ? p.roll.roller.slice("participant:".length) : null;
  for (const e of p.automatic) {
    const a = p.activationOf(e);
    const suite = a?.follow_up;
    if (!suite) continue;
    const vise = a.follow_up_roller ? auteur : cible;
    if (!vise) continue;
    await jouerUneSuiteAutomatique(supabase, {
      entityId: e.actorId,
      campaignId: p.campaignId,
      ruleKey: e.ruleKey,
      activationId: suite,
      cibleParticipantId: vise,
      callerId: p.callerId,
      callerIsGm: p.callerIsGm,
      locale: p.locale,
      ...(a.follow_up_roller ? { nombresDuJet: { "roll.total": Math.max(0, p.roll.total) } } : {}),
    });
  }
}

/**
 * Une réaction automatique limitée (Sauvagerie martiale : une fois par tour)
 * se compte comme une réaction choisie (`rollWindowResume`) : son usage est
 * daté du tour en cours sur la ligne de combat de celui qui réagit. Hors
 * combat, ou sans limite (Chance), rien n'est écrit.
 */
async function recordAutomaticLimits(
  supabase: TypedClient,
  params: { campaignId: string; pool: ReactorPool; automatic: readonly EligibleReaction[]; stamp: string | null; callerIsGm: boolean },
): Promise<void> {
  if (params.stamp === null) return;
  for (const e of params.automatic) {
    if (!e.limitKey) continue;
    const participantId = params.pool.meta[e.actorId]?.participantId;
    if (!participantId) continue;
    const c = params.pool.candidates.find((x) => x.actorId === e.actorId && x.ruleKey === e.ruleKey && x.activation.id === e.activationId);
    const usage = recordUse(c?.usage ?? EMPTY_TURN_USAGE, { key: e.limitKey, reaction: e.reaction, stamp: params.stamp });
    if (params.callerIsGm) await updateCombatParticipant(supabase, participantId, { turnUsage: usage as unknown as Json });
    else await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: [{ kind: "turn_usage", id: participantId, turn_usage: usage }] });
  }
}
