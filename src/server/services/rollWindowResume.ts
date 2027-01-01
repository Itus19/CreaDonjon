import "server-only";
import { moineALaTable } from "@/src/server/services/moineSolo";
import { optionsAuJetALaTable } from "@/src/server/services/optionsAuJet";
import { DEVIATION, PARADE_ENERGETIQUE, renvoiPossible } from "@/src/core/rules/moine";
import { abriDeLaCible } from "@/src/server/services/scenePlan";
import { reprendreDegagementALaTable } from "@/src/server/services/degagementALaTable";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { applyRollOperations, attaquesEnRetour, outcomeOf, partsDesDegats, recordUse, stillFailed, turnStamp, turnUsageOf } from "@/src/core/rules/rollWindow";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { jouerTourDesPnj } from "@/src/server/services/soloNpcTurns";
import { reprendreOpportunites } from "@/src/server/services/opportunite";
import { detournementPossible, echangerPourLeDetournement } from "@/src/server/services/detournerLAttaque";
import { isCampaignGm } from "@/src/server/repos/campaigns";
import { reprendreOpportuniteTable } from "@/src/server/services/opportunitesTable";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { targetedRollSchema } from "@/lib/combats/schemas";
import { answerRollWindowRow, closeRollWindowRow, getRollWindow, type RollWindowRow } from "@/src/server/repos/rollWindows";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { applySignedEngineChange, readCombatParticipantsSigned, resumeRollWindowState } from "@/src/server/services/engineSigning";
import { activateFeature } from "@/src/server/services/featureActivation";
import { resolveTargetedRoll, type TargetedRollResult } from "@/src/server/services/targetedRoll";
import { jouerLesAttaquesEnRetour } from "@/src/server/services/attaquesEnRetour";
import { answerSaveRequest, type AnswerSaveRequestResult } from "@/src/server/services/saveRequests";
import { rollAbilityCheck, rollCompetenceCheck, rollSavingThrow, rollSkillCheck, type CheckRollResult } from "@/src/server/services/checkRolls";
import { playResumedSoloTurn, type EncashedTurn } from "@/src/server/services/turnLoop";
import { answerSaveRequestSchema } from "@/lib/saveRequests/schemas";
import { ABILITIES } from "@/src/core/rules/abilities";
import { SKILLS } from "@/src/core/rules/sheet";
import { DETOURNER_L_ATTAQUE, zChoixPublic, zRollWindowState } from "@/src/server/services/rollWindows";
import { serverRng } from "@/src/server/services/rng";
import { coutDesFrappes, sournoiseSansLesDes, type FrappeMalicieuse } from "@/src/core/rules/roublard";
import { jouerFrappesTable, lireFrappesChoisies, poserFrappesChoisies } from "@/src/server/services/frappeMalicieuseTable";
import { finirApresUneAction } from "@/src/server/services/effectExpiry";
import { lireAutreCible, lireOptionApres, offreUneAutreCible, poserAutreCible, poserOptionApres } from "@/src/server/services/autreCibleTable";
import { reprendreApresDegatsALaTable, zResumeDegatsSubis } from "@/src/server/services/reactionApresDegatsTable";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-160 (ADR 0075) — répondre à une fenêtre de réaction, et la reprendre.
 *
 * Chacun n'écrit que sa réponse. Quand la fenêtre se ferme (tout le monde a
 * répondu, ou « Continuer » du MJ), l'AUTEUR du jet la reprend avec ses
 * droits d'aujourd'hui : chaque réaction utilisée est jouée comme une
 * activation (coûts, ressources, effets, journal), ses opérations modifient
 * le jet, la réaction et la limite sont comptées, puis la résolution
 * d'origine est rejouée avec le jet modifié, sans relancer aucun dé.
 */

/** Le jet repris, selon son origine : le résultat du service d'origine, rejoué avec le jet modifié. */
export type ResumedRoll =
  | { origin: "targeted"; result: TargetedRollResult }
  | { origin: "save_request"; result: AnswerSaveRequestResult }
  | { origin: "sheet_check"; result: CheckRollResult }
  /** V3.1-216 : le tour solo, repris avec le jet modifié — le tour entier est joué (effets, budget, scène, journal). */
  | { origin: "solo_turn"; entityId: string; result: EncashedTurn }
  /** V3.2-221 : la suite du tour des PNJ, après la réaction du personnage à un coup (Bouclier). */
  | { origin: "solo_npc_turn"; result: { faits: string[] } }
  /** V4-65 : une attaque d'opportunité portée pendant le tour du personnage, tranchée après sa réaction, puis celles qui restaient. */
  | { origin: "solo_opportunity"; result: { faits: string[] } }
  /** V4-65 : une attaque d'opportunité de la table, tranchée après la réaction du personnage visé (Bouclier). */
  | { origin: "table_opportunity"; result: { faits: string[] } }
  /** V4-156 : un monstre qui se dégage d'une empoignade à la table, tranché après la réaction d'un PJ (Mots cinglants). */
  | { origin: "table_monster_check"; result: { faits: string[] } }
  /** V4-173 : des dégâts de zone déjà écrits sur un PJ ; sa réaction aux dégâts subis rend la part retirée. */
  | { origin: "table_damage_taken"; result: { faits: string[] } };

export type RollWindowAnswerResult =
  | { ok: true; closed: boolean; resumed: ResumedRoll | null }
  | { ok: false; reason: "refused" | "not_found" | "invalid_strikes" | "invalid_target" };

const zAnswers = z.record(z.string(), z.object({ use: z.boolean() }).passthrough());

const zResumeTargeted = z.object({
  input: targetedRollSchema.and(z.object({ damageToken: z.string().optional() })),
  callerIsGm: z.boolean(),
  preset: z.object({ label: z.string(), expression: z.string(), critRange: z.number().int() }).optional(),
  damageType: z.string().nullable().optional(),
  /** V4-107 : les dégâts en plus d'un autre type, lancés avant la fenêtre. */
  extras: z.array(z.object({ damageType: z.string().min(1).max(30), total: z.number().int().min(0) })).max(8).optional(),
});
const zResumeSave = z.object({
  requestId: z.string().uuid(),
  input: answerSaveRequestSchema,
  /** V4-173 : la fenêtre portait sur les dégâts de la sauvegarde déjà tranchée (Défense du chasseur supérieure). */
  apresSauvegarde: z.object({ natural: z.number().int().nullable(), total: z.number().int() }).optional(),
  /** V4-173 : la réponse saisie par le MJ pour un PJ ; la reprise joue la réaction avec ses droits. */
  callerIsGm: z.boolean().optional(),
});
const zResumeSoloPnj = z.object({ pcEntityId: z.string().uuid(), campaignId: z.string().uuid(), pnjParticipantId: z.string().uuid() });
const zResumeOpportunite = zResumeSoloPnj.extend({
  opportunite: z.object({ degats: z.number().int().min(0), types: z.string().max(120), critique: z.boolean(), phrase: z.string().max(400), restants: z.array(z.string().uuid()).max(20) }),
});
const zResumeDegagementTable = z.object({
  campaignId: z.string().uuid(),
  combatId: z.string().uuid(),
  participantId: z.string().uuid(),
  effetId: z.string().uuid().optional(),
  zoneConditions: z.array(z.string().min(1).max(40)).max(10).optional(),
  phrase: z.string().max(400),
});
const zResumeOpportuniteTable = z.object({
  campaignId: z.string().uuid(),
  combatId: z.string().uuid(),
  attaquantId: z.string().uuid(),
  partantId: z.string().uuid(),
  degats: z.number().int().min(0),
  types: z.string().max(120),
  critique: z.boolean(),
  phrase: z.string().max(400),
});
// V4-197 (Poussée télékinétique) : la phrase du tour, pour une suite dont la direction est libre.
const zResumeSolo = z.object({ entityId: z.string().uuid(), campaignId: z.string().uuid(), origin: z.enum(["volet", "a_la_main", "fiche"]), phrase: z.string().max(400).optional() });
const zResumeCheck = z.object({
  replay: z.discriminatedUnion("fn", [
    z.object({ fn: z.literal("ability"), ability: z.enum(ABILITIES) }),
    z.object({ fn: z.literal("skill"), skill: z.enum(SKILLS) }),
    z.object({ fn: z.literal("save"), ability: z.enum(ABILITIES) }),
    z.object({ fn: z.literal("competence"), competence: z.string().min(1).max(240) }),
  ]),
  params: z.object({
    entityId: z.string().uuid(),
    campaignId: z.string().uuid().nullable(),
    callerId: z.string().uuid(),
    advantage: z.enum(["normal", "advantage", "disadvantage"]),
    dc: z.number().int().nullable(),
    hidden: z.boolean(),
    dcPrivate: z.boolean().optional(),
    reroll: z.boolean().optional(),
    locale: z.enum(["fr", "en"]),
  }),
});

async function resumeIfAuthor(supabase: TypedClient, closed: RollWindowRow | null, params: { callerId: string; locale: Locale }): Promise<ResumedRoll | null> {
  if (!closed || closed.author_user_id !== params.callerId) return null;
  return resumeRollWindow(supabase, { windowId: closed.id, campaignId: closed.campaign_id, callerId: params.callerId, locale: params.locale });
}

/** Répondre « utiliser » ou « passer » ; ferme la fenêtre si c'était la dernière réponse, et la reprend si l'appelant en est l'auteur. */
export async function answerRollWindow(
  supabase: TypedClient,
  params: { windowId: string; index: number; use: boolean; callerId: string; locale: Locale; strikes?: readonly string[]; /** V4-197 (Omniprésence) : la seconde cible du Croc-en-jambe. */ secondTarget?: string; /** V4-197 (Échappatoire brumeuse) : l'option après la téléportation. */ after?: string },
): Promise<RollWindowAnswerResult> {
  // V4-197 (Échappatoire brumeuse) : l'option qui suivra la téléportation, revérifiée et écrite AVANT la réponse.
  if (params.use && params.after) {
    const row = await getRollWindow(supabase, params.windowId);
    if (!row) return { ok: false, reason: "not_found" };
    if (!(await poserOptionApres(supabase, { row, index: params.index, option: params.after }))) return { ok: false, reason: "invalid_target" };
  }
  // V4-125 (esquisse A) : les Frappes malicieuses cochées, revérifiées et écrites AVANT la réponse (la reprise les relit).
  if (params.use && params.strikes && params.strikes.length > 0) {
    const row = await getRollWindow(supabase, params.windowId);
    if (!row) return { ok: false, reason: "not_found" };
    if (!(await poserFrappesChoisies(supabase, { row, index: params.index, frappes: params.strikes, campaignId: row.campaign_id, ...(params.secondTarget ? { secondeCible: params.secondTarget } : {}) }))) return { ok: false, reason: "invalid_strikes" };
  }
  // V4-197 (Balayage, esquisse A) : l'autre créature que vise la suite, revérifiée et écrite AVANT la réponse.
  if (params.use && params.secondTarget && !(params.strikes && params.strikes.length > 0)) {
    const row = await getRollWindow(supabase, params.windowId);
    if (!row) return { ok: false, reason: "not_found" };
    if (offreUneAutreCible(row, params.index) && !(await poserAutreCible(supabase, { row, index: params.index, cible: params.secondTarget }))) return { ok: false, reason: "invalid_target" };
  }
  // V4-153 (esquisse A) : la réaction d'un allié sur la sauvegarde d'un autre PJ ; il la joue ici, avec SES droits
  // (coût, réaction du round, ressources), l'auteur ne lisant pas sa fiche. Refusée (réaction déjà prise) : « passer ».
  let use = params.use;
  if (use) {
    const row = await getRollWindow(supabase, params.windowId);
    const lue = row && Array.isArray(row.choices) ? zChoixPublic.safeParse(row.choices[params.index]) : null;
    const ligne = lue?.success ? lue.data : null;
    if (row && ligne?.actor_id && ligne.user_id === params.callerId && row.author_user_id !== params.callerId) {
      const joue = await activateFeature(supabase, {
        entityId: ligne.actor_id,
        campaignId: row.campaign_id,
        ruleKey: ligne.rule_key,
        activationId: ligne.activation_id,
        variantId: null,
        targetParticipantIds: [],
        callerId: params.callerId,
        callerIsGm: false,
        locale: params.locale,
      });
      if (!joue.ok) use = false;
      else if (row.combat_id) await compterLaReactionDeLAllie(supabase, { campaignId: row.campaign_id, combatId: row.combat_id, entityId: ligne.actor_id });
    }
    // V4-184 (esquisse A) : Détourner l'attaque, jouée par le MJ en répondant (sa réaction, les deux places échangées),
    // revérifiée à cet instant ; la reprise vise ensuite l'allié. Une seule fois : la réaction dépensée, une autre ligne passe.
    if (row && lue?.success && ligne?.rule_key === DETOURNER_L_ATTAQUE) {
      const [, pnjId, allieId] = ligne.activation_id.split(":");
      const gm = await isCampaignGm(supabase, { campaignId: row.campaign_id, userId: params.callerId });
      const possible = gm && pnjId ? await detournementPossible(supabase, { campaignId: row.campaign_id, targetId: `participant:${pnjId}` }) : null;
      const allie = possible?.allies.find((a) => a.id === allieId);
      if (!possible || !allie) use = false;
      else await echangerPourLeDetournement(supabase, { gobelin: possible.gobelin, cible: allie, combat: possible.combat, callerId: params.callerId });
    }
  }
  const answered = await answerRollWindowRow(supabase, { windowId: params.windowId, index: params.index, use });
  if (!answered) return { ok: false, reason: "refused" };
  const closed = await closeRollWindowRow(supabase, params.windowId);
  return { ok: true, closed: closed !== null, resumed: await resumeIfAuthor(supabase, closed, params) };
}

/**
 * V4-153 — la réaction du round de l'allié qui vient de jouer sa ligne : datée sur sa ligne de combat
 * (lue et écrite par la voie signée, ADR 0069 et 0041), comme la reprise le fait pour les autres lignes.
 */
async function compterLaReactionDeLAllie(supabase: TypedClient, params: { campaignId: string; combatId: string; entityId: string }): Promise<void> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat) return;
  const ligne = (await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: params.combatId })).find((p) => p.entity_id === params.entityId);
  if (!ligne) return;
  const usage = recordUse(turnUsageOf(ligne.turn_usage), { key: null, reaction: true, stamp: turnStamp(combat.round, combat.turn_index) });
  await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: [{ kind: "turn_usage", id: ligne.id, turn_usage: usage }] });
}

/** « Continuer » (le MJ) : les réponses manquantes valent « passer ». */
export async function continueRollWindow(supabase: TypedClient, params: { windowId: string; callerId: string; locale: Locale }): Promise<RollWindowAnswerResult> {
  const before = await getRollWindow(supabase, params.windowId);
  if (!before) return { ok: false, reason: "not_found" };
  const closed = await closeRollWindowRow(supabase, params.windowId);
  if (!closed) return { ok: false, reason: "refused" };
  return { ok: true, closed: true, resumed: await resumeIfAuthor(supabase, closed, params) };
}

/** La reprise : réservée à l'auteur (la base le vérifie), une seule fois. */
export async function resumeRollWindow(supabase: TypedClient, params: { windowId: string; campaignId: string; callerId: string; locale: Locale }): Promise<ResumedRoll> {
  const row = await getRollWindow(supabase, params.windowId);
  if (!row) throw new Error("Fenêtre de réaction introuvable.");
  const state = zRollWindowState.parse(await resumeRollWindowState(supabase, { campaignId: params.campaignId, windowId: params.windowId }));
  const answers = zAnswers.parse(row.answers);
  // Qui joue les réactions : l'auteur, avec ses droits (MJ : écriture directe ; joueuse : signée sur ce qui n'est pas à elle).
  const authorIsGm =
    state.origin === "targeted"
      ? zResumeTargeted.parse(state.resume).callerIsGm
      : state.origin === "sheet_check"
        ? row.choices !== null && zChoicesGm(row.choices)
        : // V4-173 : le MJ qui a saisi la sauvegarde d'un PJ, ou fait basculer le tour (zones), reprend avec ses droits.
          state.origin === "save_request"
          ? zResumeSave.parse(state.resume).callerIsGm === true
          : state.origin === "table_damage_taken"
            ? zResumeDegatsSubis.parse(state.resume).callerIsGm
            : false;

  // Les réactions utilisées, dans l'ordre de la fenêtre (auteur, cible, autres).
  const used = [];
  /** V4-125 : les Frappes malicieuses à jouer après les dégâts. */
  const frappes: { actorId: string; choisies: FrappeMalicieuse[]; secondeCible?: string }[] = [];
  // Sens tactique : les usages d'avant la réaction, pour les rendre si le jet rate encore.
  const avantRemboursable = new Map<string, Record<string, number>>();
  // V4-146 : une seule réaction par action Bonus et par personnage dans une fenêtre (Châtiment divin gratuit OU par emplacement).
  const bonusPaye = new Set<string>();
  /** V4-137 : ce que les activations enchaînées ont fait (À terre), ajouté au résultat de la table. */
  const suites: string[] = [];
  /** V4-184 : l'allié qui a pris la place du PNJ visé (Détourner l'attaque). */
  let detour: { pnj: string; allie: string } | undefined;
  const resumeSolo = state.origin === "solo_turn" ? zResumeSolo.safeParse(state.resume) : null;
  const phraseDuTour = resumeSolo?.success ? resumeSolo.data.phrase : undefined;
  for (const [i, c] of state.choices.entries()) {
    if (answers[String(i)]?.use !== true) continue;
    // V4-184 : Détourner l'attaque, déjà jouée par le MJ en répondant ; la reprise vise l'allié (la première seulement).
    if (c.detour) {
      detour ??= c.detour;
      continue;
    }
    // V4-153 : jouée par le joueur de l'allié en répondant ; il ne reste que ses opérations sur le jet.
    if (c.parSonJoueur) {
      used.push(c);
      continue;
    }
    if (c.bonus === true) {
      if (bonusPaye.has(c.actorId)) continue;
      bonusPaye.add(c.actorId);
    }
    if (c.refundIfFailed && !avantRemboursable.has(c.actorId)) avantRemboursable.set(c.actorId, { ...(await getEntityRuntimeState(supabase, c.actorId, params.campaignId)).resources });
    // Jouée comme une activation : coûts, ressources, effets, journal. Un refus (ressource épuisée entre-temps) l'écarte.
    const played = await activateFeature(supabase, {
      entityId: c.actorId,
      campaignId: params.campaignId,
      ruleKey: c.ruleKey,
      activationId: c.activationId,
      variantId: null,
      // V4-173 : une réaction aux dégâts subis joue la variante de leur type (Défense du chasseur supérieure).
      ...(state.roll.damageType ? { typeDesDegats: state.roll.damageType } : {}),
      targetParticipantIds: [],
      callerId: params.callerId,
      callerIsGm: authorIsGm,
      locale: params.locale,
      // La réaction se compte à part (ADR 0075) ; un sort de réaction dépense son emplacement (ADR 0076).
      // V4-146 : ce qui coûte l'action Bonus (Châtiment divin) la dépense du budget du tour.
      skipBudget: c.bonus !== true,
      ...(c.spellSlot ? { spell: { slotLevel: c.spellSlot } } : {}),
    });
    if (!played.ok) continue;
    // V4-195 (Lenteur) : le sort de réaction échoue sur le d100 : la réaction est comptée, ses opérations ne jouent pas.
    if (played.sortEchoue) {
      suites.push(...played.changes);
      if (c.participantId && state.stamp && c.reaction) {
        const usage = recordUse(c.usage, { key: c.limitKey, reaction: c.reaction, stamp: state.stamp });
        if (authorIsGm) await updateCombatParticipant(supabase, c.participantId, { turnUsage: usage as unknown as Json });
        else await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: [{ kind: "turn_usage", id: c.participantId, turn_usage: usage }] });
      }
      continue;
    }
    // V4-137 : l'activation enchaînée, sur la cible du jet (une créature du combat) ; un refus de son filtre ne défait rien.
    // V4-197 (Balayage) : une suite sur une autre créature vise celle choisie dans la fenêtre, sinon la plus blessée.
    const cibleDuJet = c.autresCibles
      ? await lireAutreCible(supabase, { campaignId: params.campaignId, combatId: state.combatId, participantId: c.participantId, windowId: params.windowId, index: i, liste: c.autresCibles, callerIsGm: authorIsGm })
      : state.roll.target?.startsWith("participant:")
        ? state.roll.target.slice("participant:".length)
        : null;
    // V4-197 (Frappe soudaine) : la suite est une nouvelle attaque de l'arme tenue, contre l'autre créature choisie.
    if (c.attaqueEnSuite && c.autresCibles && cibleDuJet) {
      suites.push(...(await jouerLesAttaquesEnRetour(supabase, { campaignId: params.campaignId, combatId: state.combatId, callerId: params.callerId, callerIsGm: authorIsGm, locale: params.locale, retours: [{ actorId: c.actorId, cible: `participant:${cibleDuJet}`, melee: c.attaqueEnSuite.melee, cause: c.attaqueEnSuite.cause }] })));
    }
    // V4-197 (Esquive des ombres) : la suite d'une réaction à une attaque qui vise celui qui réagit (se téléporter ensuite).
    const surSoi = cibleDuJet === null && state.roll.target === c.actorId;
    if (c.suite && !c.surLAuteur && (cibleDuJet || surSoi)) {
      const suite = await activateFeature(supabase, {
        entityId: c.actorId,
        campaignId: params.campaignId,
        ruleKey: c.ruleKey,
        activationId: c.suite,
        variantId: null,
        // V4-197 (Manœuvre tactique) : l'allié choisi, puis la cible du jet (l'ennemi de l'ordre).
        // V4-197 (Terreur collective) : la cible du jet, puis chaque créature autour d'elle.
        targetParticipantIds: !cibleDuJet ? [] : c.avecLaCible && state.roll.target?.startsWith("participant:") ? [cibleDuJet, state.roll.target.slice("participant:".length)] : [cibleDuJet, ...(c.autour ?? [])],
        callerId: params.callerId,
        callerIsGm: authorIsGm,
        locale: params.locale,
        skipBudget: true,
        enchainee: true,
        // V4-197 (Poussée télékinétique) : en solo, la phrase du tour dit où va une créature déplacée dans la direction choisie.
        ...(phraseDuTour ? { phrase: phraseDuTour } : {}),
        // V4-197 (Balayage) : la suite inflige le type des dégâts du coup (sa variante de ce type).
        ...(c.autresCibles && state.roll.damageType ? { typeDesDegats: state.roll.damageType } : {}),
        // V4-192 (Châtiment de fournaise) : la suite d'un sort lit le niveau de l'emplacement déjà payé (`slot.level`), sans en dépenser.
        ...(c.spellSlot ? { spell: { slotLevel: c.spellSlot, free: true } } : {}),
      });
      if (suite.ok) suites.push(...suite.changes);
      else if (suite.reason !== "target_filtered") console.error("Suite de la réaction non jouée", c.ruleKey, c.suite, suite.reason);
      // V4-197 (Échappatoire brumeuse) : l'option choisie dans la fenêtre suit la téléportation (sa place de départ notée).
      const option = suite.ok && c.apres ? await lireOptionApres(supabase, { campaignId: params.campaignId, combatId: state.combatId, participantId: c.participantId, windowId: params.windowId, index: i, liste: c.apres, callerIsGm: authorIsGm }) : null;
      if (option) {
        const [regle, activation] = option.split("#");
        const joue = await activateFeature(supabase, { entityId: c.actorId, campaignId: params.campaignId, ruleKey: regle!, activationId: activation!, variantId: null, targetParticipantIds: [], callerId: params.callerId, callerIsGm: authorIsGm, locale: params.locale, skipBudget: true, enchainee: true });
        if (joue.ok) suites.push(...joue.changes);
        else console.error("Option après la téléportation non jouée", option, joue.reason);
      }
    }
    // V4-125 : les Frappes malicieuses cochées avec l'Attaque sournoise : leurs dés sortent avant le jet, leurs effets après.
    const choisies = c.cunning
      ? await lireFrappesChoisies(supabase, { campaignId: params.campaignId, combatId: state.combatId, participantId: c.participantId, windowId: params.windowId, vue: c.cunning, callerIsGm: authorIsGm })
      : { frappes: [] };
    if (choisies.frappes.length > 0) {
      const cout = coutDesFrappes(choisies.frappes);
      frappes.push({ actorId: c.actorId, choisies: choisies.frappes, ...(choisies.secondeCible ? { secondeCible: choisies.secondeCible } : {}) });
      used.push({ ...c, operations: c.operations.map((o) => (o.op === "add_damage" ? { ...o, formula: sournoiseSansLesDes(o.formula, cout) } : o)) });
    } else {
      used.push(c);
    }
    // Le compte : réaction datée, usage « une fois par tour ».
    if (c.participantId && state.stamp && (c.reaction || c.limitKey)) {
      const usage = recordUse(c.usage, { key: c.limitKey, reaction: c.reaction, stamp: state.stamp });
      if (authorIsGm) await updateCombatParticipant(supabase, c.participantId, { turnUsage: usage as unknown as Json });
      else await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: [{ kind: "turn_usage", id: c.participantId, turn_usage: usage }] });
      // V4-133 (ADR 0161) : jouer sa Réaction fait tomber ce qui finit quand on entreprend une action (sauf l'effet de cette règle).
      if (c.reaction && state.combatId) {
        const ligne = { id: c.participantId, entity_id: c.actorId.startsWith("participant:") ? null : c.actorId, combat_id: state.combatId };
        await finirApresUneAction(supabase, { campaignId: params.campaignId, callerId: params.callerId, callerIsGm: authorIsGm, ligne, epargner: [c.ruleKey] });
      }
    }
  }

  const { roll } = applyRollOperations(state.roll, used.map((c) => ({ actorId: c.actorId, operations: c.operations, numbers: c.numbers })), serverRng);
  const preset = { natural: roll.natural, total: roll.total };
  // V4-197 (Charmantes défenses) : la suite sur l'auteur du jet, après le jet modifié ; elle lit les dégâts qui restent.
  for (const c of used) {
    if (!c.suite || !c.surLAuteur || !roll.roller.startsWith("participant:")) continue;
    const suite = await activateFeature(supabase, {
      entityId: c.actorId,
      campaignId: params.campaignId,
      ruleKey: c.ruleKey,
      activationId: c.suite,
      variantId: null,
      targetParticipantIds: [roll.roller.slice("participant:".length)],
      callerId: params.callerId,
      callerIsGm: authorIsGm,
      locale: params.locale,
      skipBudget: true,
      enchainee: true,
      nombresDuJet: { "roll.total": Math.max(0, roll.total) },
    });
    if (suite.ok) suites.push(...suite.changes);
    else if (suite.reason !== "target_filtered") console.error("Suite sur l'assaillant non jouée", c.ruleKey, c.suite, suite.reason);
  }
  // V4-197 (Défense glorieuse, Esprit de la vengeance) : les attaques en retour de la même réaction, après le jet.
  suites.push(...(await jouerLesAttaquesEnRetour(supabase, { campaignId: params.campaignId, combatId: state.combatId, callerId: params.callerId, callerIsGm: authorIsGm, locale: params.locale, retours: attaquesEnRetour(roll, used) })));

  // V4-172 (Déviation d'assaut) : les dégâts ramenés à 0, un point de Credo renvoie l'impact sur l'assaillant (JS de Dextérité, même type).
  const devie = roll.kind === "damage" && roll.total <= 0 && roll.roller.startsWith("participant:") ? used.find((c) => c.ruleKey === DEVIATION || c.ruleKey === PARADE_ENERGETIQUE) : undefined;
  // Le renvoi vise l'assaillant : à 1,50 m, ou à 18 m sans Abri total (une attaque à distance) ; sans plan, il joue.
  const renvoi = devie && state.combatId ? await renvoiALaPortee(supabase, { campaignId: params.campaignId, combatId: state.combatId, moine: devie.actorId, assaillant: roll.roller.slice("participant:".length), gm: authorIsGm }) : true;
  if (devie && renvoi) {
    await activateFeature(supabase, {
      entityId: devie.actorId,
      campaignId: params.campaignId,
      ruleKey: DEVIATION,
      activationId: "deflect-redirect",
      variantId: roll.damageType ? roll.damageType.toLowerCase() : null,
      targetParticipantIds: [roll.roller.slice("participant:".length)],
      callerId: params.callerId,
      callerIsGm: authorIsGm,
      locale: params.locale,
      skipBudget: true,
    });
  }

  // Sens tactique : « si le test rate malgré tout, cette utilisation n'est pas dépensée ».
  if (stillFailed(roll)) {
    for (const c of used) {
      const avant = c.refundIfFailed ? avantRemboursable.get(c.actorId) : undefined;
      if (!avant) continue;
      await applyRuntimeStateChange(supabase, {
        entityId: c.actorId,
        campaignId: params.campaignId,
        patch: { resources: avant },
        note: `Réaction sans effet (${c.ruleKey}) : le jet rate encore, l'utilisation est rendue`,
        sessionId: await getOrOpenSessionForCampaign(supabase, params.campaignId),
        actor: "player",
        actorUserId: params.callerId,
      });
      avantRemboursable.delete(c.actorId);
    }
  }

  if (state.origin === "save_request") {
    const r = zResumeSave.parse(state.resume);
    // V4-173 : sur les dégâts, la sauvegarde reste celle d'avant ; seuls les dégâts changent (le multiplicateur du jet).
    const reprise = r.apresSauvegarde ? { ...r.apresSauvegarde, degatsMultiplies: roll.damage?.multiplier ?? 1 } : preset;
    return { origin: "save_request", result: await answerSaveRequest(supabase, { campaignId: params.campaignId, requestId: r.requestId, callerId: params.callerId, locale: params.locale, input: r.input, preset: reprise }) };
  }
  if (state.origin === "solo_npc_turn") {
    const r = zResumeSoloPnj.parse(state.resume);
    // Le coup tranché par le jet modifié (Bouclier : +5 à la CA), puis le reste du tour des PNJ.
    const scene = await getSceneState(supabase, params.campaignId);
    if (scene?.npcEnPause?.pnjParticipantId !== r.pnjParticipantId) return { origin: "solo_npc_turn", result: { faits: ["Le tour des adversaires a déjà repris."] } };
    const faits = await jouerTourDesPnj(supabase, {
      campaignId: params.campaignId,
      callerId: params.callerId,
      pcEntityId: r.pcEntityId,
      locale: params.locale,
      // Projectile magique : Bouclier ne fait pas rater, il immunise ; un coup d'arme, lui, rate ou touche selon la CA relevée.
      // V4-150 : une fenêtre sur les dégâts rend les dégâts modifiés (Mots cinglants, Esquive instinctive).
      reprise: {
        pnjParticipantId: r.pnjParticipantId,
        touche: scene.npcEnPause.parBouclier ? roll.acBonus === 0 : outcomeOf(roll) !== "miss",
        bonusCaPj: roll.acBonus,
        ...(roll.kind === "damage" ? { degats: Math.max(0, roll.total) } : {}),
        // V4-197 (Égide projetée) : la garde du personnage prend les dégâts de l'allié.
        ...(roll.damage?.prisPar ? { prisPar: roll.damage.prisPar } : {}),
        // V4-153 : une sauvegarde du personnage (Contre-charme, Indomptable) rend aussi son issue.
        ...(roll.kind === "check" || roll.kind === "save" ? { reussi: outcomeOf(roll) === "success" } : {}),
      },
    });
    // V4-197 : les attaques en retour (Défense glorieuse) se disent avant la reprise du tour.
    return { origin: "solo_npc_turn", result: { faits: [...suites, ...faits] } };
  }
  if (state.origin === "solo_opportunity") {
    const r = zResumeOpportunite.parse(state.resume);
    const faits = await reprendreOpportunites(supabase, {
      campaignId: params.campaignId,
      callerId: params.callerId,
      locale: params.locale,
      pcEntityId: r.pcEntityId,
      touche: outcomeOf(roll) !== "miss",
      opportunite: r.opportunite,
    });
    return { origin: "solo_opportunity", result: { faits } };
  }
  if (state.origin === "table_damage_taken") {
    const reprise = zResumeDegatsSubis.parse(state.resume);
    return { origin: "table_damage_taken", result: { faits: await reprendreApresDegatsALaTable(supabase, { callerId: params.callerId, totalApres: roll.total, reprise }) } };
  }
  if (state.origin === "table_opportunity") {
    const reprise = zResumeOpportuniteTable.parse(state.resume);
    return { origin: "table_opportunity", result: { faits: await reprendreOpportuniteTable(supabase, { callerId: params.callerId, touche: outcomeOf(roll) !== "miss", reprise }) } };
  }
  if (state.origin === "table_monster_check") {
    const reprise = zResumeDegagementTable.parse(state.resume);
    return { origin: "table_monster_check", result: { faits: await reprendreDegagementALaTable(supabase, { callerId: params.callerId, reussi: outcomeOf(roll) === "success", reprise }) } };
  }
  if (state.origin === "solo_turn") {
    const r = zResumeSolo.parse(state.resume);
    return {
      origin: "solo_turn",
      entityId: r.entityId,
      result: await playResumedSoloTurn(supabase, {
        entityId: r.entityId,
        campaignId: params.campaignId,
        callerId: params.callerId,
        locale: params.locale,
        origin: r.origin,
        // V4-146 : les dégâts ajoutés dans leur type (Châtiment divin) restent à part.
        preset: { natural: roll.natural, total: partsDesDegats(roll).base, extras: partsDesDegats(roll).extras },
        // Le budget de la scène compte la réaction (V3-A3) : il n'y a pas toujours de ligne de combat en solo.
        reactors: used.filter((c) => c.reaction).map((c) => c.actorId),
        // V4-137 : À terre de la Frappe occulte, dit dans les faits du tour.
        faits: suites,
      }),
    };
  }
  if (state.origin === "sheet_check") {
    const r = zResumeCheck.parse(state.resume);
    const base = { ...r.params, callerId: params.callerId, preset };
    const result =
      r.replay.fn === "ability"
        ? await rollAbilityCheck(supabase, { ...base, ability: r.replay.ability })
        : r.replay.fn === "skill"
          ? await rollSkillCheck(supabase, { ...base, skill: r.replay.skill })
          : r.replay.fn === "competence"
            ? await rollCompetenceCheck(supabase, { ...base, competence: r.replay.competence })
            : await rollSavingThrow(supabase, { ...base, ability: r.replay.ability });
    return { origin: "sheet_check", result };
  }

  const repris = zResumeTargeted.parse(state.resume);
  if (!state.combatId) throw new Error("Une fenêtre de jet ciblé appartient à un combat.");
  // V4-184 : détournée, l'attaque vise l'allié qui a pris la place ; le jet se relit contre sa CA.
  const resume = detour ? { ...repris, input: { ...repris.input, targetId: detour.allie } } : repris;
  if (detour) {
    const lignes = await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: state.combatId });
    const pnj = lignes.find((l) => l.id === detour!.pnj);
    const allie = lignes.find((l) => l.id === detour!.allie);
    if (pnj && allie) suites.unshift(`${pnj.label} réagit (Détourner l'attaque) : ${allie.label} prend sa place et devient la cible de l'attaque.`);
  }
  const result = await resolveTargetedRoll(supabase, {
    campaignId: params.campaignId,
    combatId: state.combatId,
    callerId: params.callerId,
    locale: params.locale,
    input: resume.input,
    callerIsGm: resume.callerIsGm,
    // V4-172 : les techniques du moine cochées aux dégâts se jouent aussi après la fenêtre de réaction.
    moine: moineALaTable(supabase, { campaignId: params.campaignId, callerId: params.callerId, callerIsGm: resume.callerIsGm, locale: params.locale }),
    // V4-211 : les options au jet cochées aux dégâts aussi.
    jouerLesOptions: optionsAuJetALaTable(supabase, { campaignId: params.campaignId, callerId: params.callerId, callerIsGm: resume.callerIsGm, locale: params.locale }),
    preset:
      roll.kind === "damage"
        ? (() => {
            // V4-146 : les dégâts ajoutés dans leur type (Châtiment divin) s'appliquent à part, comme les extras du jet.
            const parts = partsDesDegats(roll);
            const extras = [...(resume.extras ?? []), ...parts.extras];
            return { damage: { total: parts.base, ...(resume.damageType ? { type: resume.damageType } : {}), ...(extras.length > 0 ? { extras } : {}), ...(roll.damage?.prisPar ? { prisPar: roll.damage.prisPar } : {}) } };
          })()
        : {
            attack: {
              total: roll.total,
              natural: roll.natural ?? 0,
              critRange: roll.critRange,
              acBonus: roll.acBonus,
              label: resume.preset?.label ?? "",
              expression: resume.preset?.expression ?? "1d20",
              ...(roll.forcedMiss ? { forcedMiss: true } : {}),
              ...(roll.forcedHit ? { forcedHit: true } : {}),
              ...(roll.masteryOverride ? { masteryOverride: roll.masteryOverride } : {}),
            },
          },
  });
  if (result.ok) result.changes.push(...suites);
  // V4-125 : les Frappes malicieuses, une fois les dégâts écrits.
  if (result.ok) {
    for (const f of frappes) {
      const faits = await jouerFrappesTable(supabase, {
        actorEntityId: f.actorId,
        targetKey: state.roll.target,
        frappes: f.choisies,
        ...(f.secondeCible ? { secondeCible: f.secondeCible } : {}),
        campaignId: params.campaignId,
        callerId: params.callerId,
        callerIsGm: resume.callerIsGm,
        locale: params.locale,
      });
      result.changes.push(...faits);
    }
  }
  return { origin: "targeted", result };
}

/** Un jet de la fiche lancé par le MJ : ses lignes de fenêtre lui reviennent (user_id null). */
function zChoicesGm(choices: Json): boolean {
  return Array.isArray(choices) && choices.every((c) => c !== null && typeof c === "object" && !Array.isArray(c) && (c as { user_id?: unknown }).user_id === null);
}

/**
 * V4-172 (Déviation d'assaut) — l'assaillant est-il à portée du renvoi ? Les
 * lignes du combat (lecture signée pour une joueuse) ; plus loin qu'au contact,
 * l'abri du plan du solo (`abriDeLaCible`, rien sans plan). Une position
 * inconnue : la table tranche, le renvoi joue.
 */
async function renvoiALaPortee(supabase: TypedClient, p: { campaignId: string; combatId: string; moine: string; assaillant: string; gm: boolean }): Promise<boolean> {
  const lignes = p.gm ? await listCombatParticipants(supabase, p.combatId) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: p.combatId });
  const pos = (l: CombatParticipantRow | undefined) => (l && l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);
  const moine = pos(lignes.find((l) => l.entity_id === p.moine || `participant:${l.id}` === p.moine));
  const assaillant = pos(lignes.find((l) => l.id === p.assaillant));
  if (renvoiPossible({ moine, assaillant, abriTotal: false })) {
    if (!moine || !assaillant || Math.max(Math.abs(moine.x - assaillant.x), Math.abs(moine.y - assaillant.y)) <= 1.5 + 1e-9) return true;
    const abri = await abriDeLaCible(supabase, { campaignId: p.campaignId, actorEntityId: p.moine, targetId: `participant:${p.assaillant}` });
    return renvoiPossible({ moine, assaillant, abriTotal: abri?.level === "total" });
  }
  return false;
}
