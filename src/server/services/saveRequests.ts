import "server-only";
import { concentrationApresReponse, demandesDeConcentrationDesPj } from "@/src/server/services/concentrationDesPnj";
import { z } from "zod";
import type { BonusDie, DamageDefenses } from "@/src/core/rules/sheet";
import { defensesEnSituation } from "@/src/core/rules/situation";
import { lightingOf, lumiereEnPlace } from "@/src/server/services/combatPerception";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { effectToRow } from "@/src/core/rules/durableEffects";
import { cleDeMalediction, effetDeMalediction } from "@/src/core/rules/maledictionDuLycanthrope";
import { insertFeatureEffect } from "@/src/server/repos/activeEffects";
import type { Locale } from "@/src/i18n/request";
import { resolveCheckRoll } from "@/src/core/rules/action";
import { effectsForSaveOutcome, etatsEnJeuDeLaDemande, saveTotal, sourceDeLaDemande, zSaveRequestEffect, type SaveRequestEffect } from "@/src/core/rules/saveRequest";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { daterVitaliteDuLanceur } from "@/src/server/services/vitalitePuissante";
import { combinerTous, type Avantage } from "@/src/core/rules/etats";
import { faitsDeSauvegarde, reussiteSansDegatsEnSituation, sauvegardeEnSituation } from "@/src/core/rules/situation";
import type { Ability } from "@/src/core/rules/abilities";
import { SKILL_LABELS_FR } from "@/src/i18n/fr";
import { parseFormula } from "@/src/core/formula";
import {
  answerSaveRequestRow,
  getSaveRequestById,
  listPendingSaveRequests,
  setOwnParticipantVitals,
  type SaveRequestRow,
  listSaveRequestTargetsOfOrigin,
} from "@/src/server/repos/saveRequests";
import { getCombatById, getCombatParticipantById, listCombatParticipants, listPlayerCombatViewRows, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { effetsDesZonesPour, reussiteSansDegatsParLesZones } from "@/src/server/services/zonesLecture";
import { defensesAvecLesZones } from "@/src/core/rules/zones";
import { annonceDePoussee } from "@/src/server/services/annonceDePoussee";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import { insertDiceRoll } from "@/src/server/repos/diceRolls";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { getCampaign } from "@/src/server/services/campaigns";
import { resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { applySignedEngineChange, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { journalCombatEvent } from "@/src/server/services/combats";
import { interveneOnRoll, nomsDesReactions, selfReactorPool, zReactionDAllie } from "@/src/server/services/rollWindows";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { applyResolvedEffects, targetDamageDefenses, targetSaveBonus } from "@/src/server/services/targetedRoll";
import { poserTenues } from "@/src/server/services/tenirEtatsALaTable";
import { selleApresLaSauvegarde } from "@/src/server/services/selleALaTable";
import { esquivesDesAurasPour, withReceivedAuras } from "@/src/server/services/combatAuras";
import { serverRng } from "@/src/server/services/rng";
import { defensesAvecReductions } from "@/src/core/rules/turn";
import { reductionsALaTable } from "@/src/server/services/reductionsALaTable";
import { decompterResistancesLegendaires } from "@/src/server/services/resistanceLegendaire";
import { ecrireUsages } from "@/src/server/services/ecrireUsages";
import { rngDeLaTable } from "@/src/core/dice/deLaTable";
import type { AnswerSaveRequestInput } from "@/lib/saveRequests/schemas";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-111 (ADR 0044) — la réponse à une sauvegarde demandée.
 *
 * Traitée **au nom de celui qui répond** :
 * - le joueur de la cible applique l'issue sur SON PJ — son état de jeu
 *   (qu'il peut déjà écrire), puis sa ligne de combat par
 *   `set_own_participant_vitals` (fermée aux joueurs depuis V3.1-101) ;
 * - le MJ l'applique par le cœur commun (`applyResolvedEffects`), comme
 *   n'importe quel coup.
 * Aucun dé n'est relancé pour les dégâts : ils ont été lancés à la demande et
 * figés dans `effect`. La réponse ne choisit que l'issue.
 */

/**
 * Ce que l'écran reçoit d'une demande (V3.1-112) : la forme de
 * `DemandeSauvegarde` (lib/ui/sauvegardes.ts), la même que la ligne du temps
 * réel moins l'effet figé, qui ne regarde que le serveur.
 */
export type SaveRequestView = Pick<
  SaveRequestRow,
  | "id"
  | "label"
  | "ability"
  | "dc"
  | "status"
  | "combat_id"
  | "target_id"
  | "target_entity_id"
  | "target_user_id"
  | "author_user_id"
  | "natural_roll"
  | "total"
  | "created_at"
> & {
  /** V4-182 : un test de compétence (l'effet figé le dit), pour le titre de la fenêtre. */
  skill: string | null;
  /** V4-166 : une sauvegarde de concentration, titrée par son seul libellé. */
  concentration: boolean;
};

export async function listMyPendingSaveRequests(supabase: TypedClient, campaignId: string): Promise<SaveRequestView[]> {
  const rows = await listPendingSaveRequests(supabase, campaignId);
  return rows.map((row) => ({
    id: row.id,
    label: row.label,
    ability: row.ability,
    dc: row.dc,
    status: row.status,
    combat_id: row.combat_id,
    target_id: row.target_id,
    target_entity_id: row.target_entity_id,
    target_user_id: row.target_user_id,
    author_user_id: row.author_user_id,
    natural_roll: row.natural_roll,
    total: row.total,
    created_at: row.created_at,
    skill: zSaveRequestEffect.safeParse(row.effect).data?.skill ?? null,
    concentration: zSaveRequestEffect.safeParse(row.effect).data?.concentration !== undefined,
  }));
}

export type AnswerSaveRequestResult =
  | {
      ok: true;
      passed: boolean;
      natural: number | null;
      total: number;
      changes: string[];
      hints: string[];
      ignored: string[];
      /** V3.1-163 (ADR 0075) : une fenêtre de réaction s'est ouverte sur la sauvegarde ; rien n'est encore écrit, la suite viendra à sa reprise. */
      rollWindowId: string | null;
      /** V4-147 (esquisse A) : le recul d'un échec (Vague tonnante), annoncé ; rien n'a bougé d'office. */
      annonces?: AnnonceDeDeplacement[];
    }
  | { ok: false; reason: "not_found" | "not_pending" | "invalid_effect" | "no_target" | "refused" };

export async function answerSaveRequest(
  supabase: TypedClient,
  params: {
    campaignId: string;
    requestId: string;
    callerId: string;
    locale: Locale;
    input: AnswerSaveRequestInput;
    /**
     * V3.1-163 : la reprise d'une fenêtre rejoue la réponse avec le jet modifié par les réactions, sans relancer.
     * V4-173 : `degatsMultiplies`, la reprise de la fenêtre sur les dégâts (Défense du chasseur supérieure : ×0,5) ;
     * présent, aucune fenêtre ne se rouvre.
     */
    preset?: { natural: number | null; total: number; degatsMultiplies?: number };
  }
): Promise<AnswerSaveRequestResult> {
  const request = await getSaveRequestById(supabase, params.requestId);
  if (!request || request.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (request.status !== "pending") return { ok: false, reason: "not_pending" };
  const effect = zSaveRequestEffect.safeParse(request.effect);
  if (!effect.success) return { ok: false, reason: "invalid_effect" };

  const campaign = await getCampaign(supabase, request.campaign_id);
  if (!campaign) return { ok: false, reason: "not_found" };
  const answeringAsTarget = request.target_user_id !== null && request.target_user_id === params.callerId;

  // Le bonus de sauvegarde : la fiche du PJ pour son joueur ; sinon (le MJ)
  // la cible telle que le combat la porte (fiche, bloc de stats, ou 0).
  const brute =
    answeringAsTarget && request.target_entity_id
      ? await resolveCharacterActionContext(supabase, request.target_entity_id, request.campaign_id, params.locale)
      : null;
  // V3.1-169 (ADR 0077) : les auras reçues sur le plan (Aura de protection) comptent pour la sauvegarde.
  const ctx = brute ? await withReceivedAuras(supabase, brute, { campaignId: request.campaign_id, locale: params.locale, callerIsGm: false }) : null;
  let bonus: number;
  // V3.1-156 (ADR 0074) : les dés de bonus de la cible (Bénédiction), lancés par le serveur avec le d20.
  let dice: readonly BonusDie[] = [];
  // V4-106 (E6) : la source figée de la demande (un sort, les états qu'il impose), lue avec la fiche de la cible.
  const source = sourceDeLaDemande(effect.data);
  /**
   * V4-247 (Cercle de pouvoir) — réussie contre un sort ou un effet magique, la sauvegarde pour moitié n'inflige rien :
   * la fiche de la cible (le lanceur qui porte le sort), sinon les zones où sa ligne se tient (un allié dans l'émanation).
   * Coût (QUOTAS) : rien hors de ce cas ; sinon les lignes du combat, les PJ de la campagne et les effets du combat.
   */
  const reussiteSansDegats = async (passee: boolean, fiche: CharacterActionContext | null): Promise<boolean> => {
    if (!passee || !source || !(source.sort || source.magique) || effect.data.on_success.damage <= 0) return false;
    const faits = faitsDeSauvegarde(source);
    if (fiche && reussiteSansDegatsEnSituation(fiche.sheet.situationalModifiers, faits)) return true;
    if (!request.combat_id) return false;
    const lignes = answeringAsTarget ? await readCombatParticipantsSigned(supabase, { campaignId: request.campaign_id, combatId: request.combat_id }) : await listCombatParticipants(supabase, request.combat_id);
    const cible = request.target_kind === "participant" ? lignes.find((l) => l.id === request.target_id) : lignes.find((l) => l.entity_id !== null && l.entity_id === request.target_entity_id);
    if (!cible) return false;
    const pcEntityIds = new Set((await listCampaignCharacters(supabase, request.campaign_id)).filter((c) => c.is_pc).map((c) => c.entity_id));
    return (await reussiteSansDegatsParLesZones(supabase, { campaignId: request.campaign_id, lignes, pcEntityIds, cibles: [cible], callerIsGm: !answeringAsTarget, faits })).has(cible.id);
  };
  let situation: { avantage: Avantage; bonus: number; raisons: string[] } = { avantage: "normal", bonus: 0, raisons: [] };
  const hints: string[] = [];
  // V3.1-169 : la cible telle que le combat la porte (MJ), pour ses défenses aux dégâts.
  let cibleParticipant: CombatParticipantRow | null = null;
  /** V4-115 (F3) : les Résistances légendaires qui restent au monstre visé. */
  let legendaire: number | undefined;
  if (answeringAsTarget) {
    if (!ctx) return { ok: false, reason: "no_target" };
    // V4-182 : un test de compétence (Acrobaties à l'atterrissage) prend le bonus de la compétence.
    const competence = effect.data.skill ? ctx.sheet.skills[effect.data.skill] : null;
    const save = competence ?? ctx.sheet.savingThrows[request.ability as keyof typeof ctx.sheet.savingThrows];
    bonus = save?.mod ?? 0;
    dice = save?.dice ?? [];
    if (!competence && source && request.ability in ctx.sheet.savingThrows) situation = sauvegardeEnSituation(ctx.sheet, request.ability as Ability, faitsDeSauvegarde(source));
  } else {
    const participant = request.target_kind === "participant" ? await getCombatParticipantById(supabase, request.target_id) : null;
    if (!participant) return { ok: false, reason: "no_target" };
    cibleParticipant = participant;
    const found = await targetSaveBonus(supabase, {
      target: participant,
      isPc: request.target_user_id !== null,
      ability: request.ability,
      ...(effect.data.skill ? { skill: effect.data.skill } : {}),
      campaignId: request.campaign_id,
      worldId: campaign.worldId,
      locale: params.locale,
      ...(source ? { source } : {}),
    });
    bonus = found.bonus;
    dice = found.dice;
    situation = found.situation;
    legendaire = found.legendaire;
    if (found.hint) hints.push(found.hint);
  }

  if (situation.bonus !== 0) bonus += situation.bonus;
  if (situation.raisons.length > 0) {
    const quoi = situation.avantage === "advantage" ? "avantage" : situation.avantage === "disadvantage" ? "désavantage" : "bonus";
    hints.push(`${situation.raisons.join(", ")} : ${quoi} à cette sauvegarde${params.input.mode === "roll" ? "" : " (à lancer ainsi avec le vrai dé)"}.`);
  }

  // Lancer par le serveur (règle 8), ou le vrai dé de la table.
  let natural: number | null;
  let total: number;
  let expression: string;
  let ast: unknown;
  let trace: Json;
  if (params.preset) {
    natural = params.preset.natural;
    total = params.preset.total;
    expression = `${total} (après réaction)`;
    ast = parseFormula(String(Math.max(0, total)));
    trace = [{ text: "après réaction", value: natural ?? total }] as unknown as Json;
  } else if (params.input.mode === "roll") {
    // V3.1-191 : une règle de la lanceuse impose le désavantage (Embuscade magique), figé dans la demande.
    // V4-106 (E6) : et l'avantage de ses règles contre cette source (Résistance à la magie) ; les deux s'annulent.
    const roll = resolveCheckRoll({ modifier: bonus, advantage: combinerTous(effect.data.roll_mode ?? "normal", situation.avantage), bonusDice: dice }, serverRng);
    natural = roll.trace[0]?.value ?? null;
    total = roll.total;
    expression = roll.expression;
    ast = roll.ast;
    trace = roll.trace as unknown as Json;
  } else if (!params.input.modifierIncluded && dice.length > 0) {
    // V4-162 (V4-159) : le dé de la table saisi seul ; les dés de bonus de la cible (Bénédiction) sont lancés par le serveur.
    // L'avantage se joue à la table (deux vrais dés, le bon gardé) : le d20 saisi est celui qui compte.
    const roll = resolveCheckRoll({ modifier: bonus, advantage: "normal", bonusDice: dice }, rngDeLaTable([{ faces: 20, value: params.input.natural }], serverRng));
    natural = params.input.natural;
    total = roll.total;
    expression = `${roll.expression} (d20 de la table : ${natural})`;
    ast = roll.ast;
    trace = roll.trace as unknown as Json;
  } else {
    ({ natural, total } = saveTotal(params.input, bonus));
    expression = params.input.modifierIncluded ? `${total} (annoncé, modificateur inclus)` : `${natural} (annoncé) + ${bonus}`;
    ast = parseFormula(String(Math.max(0, total)));
    trace = [{ text: "annoncé", value: params.input.natural }] as unknown as Json;
  }

  // V3.1-163 (ADR 0075) : le joueur de la cible a son d20 — peut-il réagir
  // sur sa propre sauvegarde (Inflexible, Coup de chance, Chance) ? Rien n'est
  // encore écrit : la demande reste en attente jusqu'à la reprise.
  if (!params.preset && answeringAsTarget && ctx && request.target_entity_id) {
    const { pool, combat } = await selfReactorPool(supabase, {
      campaignId: request.campaign_id,
      entityId: request.target_entity_id,
      userId: params.callerId,
      callerIsGm: false,
      loaded: ctx,
      locale: params.locale,
    });
    const alliesSiRate = z.array(zReactionDAllie).catch([]).parse(effect.data.allies ?? []);
    const r = await interveneOnRoll(supabase, {
        callerIsGm: false,
      campaignId: request.campaign_id,
      combat,
      // V4-145 : les états que l'échec impose (Contre-charme ne joue que contre Charmé ou Effrayé).
      roll: { kind: "save", roller: request.target_entity_id, target: null, natural, total, critRange: 20, ac: null, dc: request.dc, acBonus: 0, damage: null, conditions: etatsEnJeuDeLaDemande(effect.data) },
      pool,
      // V4-153 : le nom de la cible, pour l'allié qui lit le bandeau.
      label: alliesSiRate.length > 0 ? `${ctx.entityName} — ${request.label} : ${total}` : `${request.label} : ${total}`,
      resume: { requestId: request.id, input: params.input },
      origin: "save_request",
      locale: params.locale,
      // V4-153 (esquisse A) : les réactions des alliés notées par le MJ à la demande (Contre-charme), si elle est ratée.
      alliesSiRate,
    });
    if (r.kind === "window") return { ok: true, passed: false, natural, total, changes: [], hints: ["En attente des réactions."], ignored: [], rollWindowId: r.windowId };
    if (r.automatic.length > 0) {
      natural = r.roll.natural;
      total = r.roll.total;
      hints.push(`${nomsDesReactions(pool, r.automatic)} : la sauvegarde devient ${total}.`);
    }
  }

  // V4-173 : la sauvegarde tranchée, ses dégâts sur le PJ peuvent appeler une réaction aux dégâts subis (Défense du
  // chasseur supérieure, d'office dans le type des dégâts), que la joueuse réponde ou que le MJ saisisse sa réponse
  // (sa joueuse répond alors à la fenêtre). Rien n'est encore écrit : la demande reste en attente.
  // Coût : rien sans dégâts sur un PJ ; le MJ lit sa fiche (une lecture) ; sans réaction aux dégâts dessus, rien de plus ;
  // sinon le réservoir du PJ et une écriture si la fenêtre s'ouvre.
  const pjVise = request.target_entity_id !== null && request.target_user_id !== null ? { entityId: request.target_entity_id, userId: request.target_user_id } : null;
  const degatsSurLePj =
    params.preset?.degatsMultiplies === undefined && pjVise
      ? effectsForSaveOutcome(effect.data, total >= request.dc, pjVise.entityId, { ability: request.ability, evasion: ctx?.sheet.evasionAbilities ?? false, conditions: [], ...((await reussiteSansDegats(total >= request.dc, ctx)) ? { reussiteSansDegats: true } : {}) }).find(
          (e): e is Extract<ReturnType<typeof effectsForSaveOutcome>[number], { action: "deal_damage" }> => e.action === "deal_damage" && e.amount > 0,
        )
      : undefined;
  const fichePj = degatsSurLePj && pjVise ? (answeringAsTarget ? ctx : await resolveCharacterActionContext(supabase, pjVise.entityId, request.campaign_id, params.locale)) : null;
  if (pjVise && fichePj && fichePj.sheet.features.some((f) => f.activation?.activations.some((a) => a.trigger?.on === "roll" && a.trigger.roll === "damage"))) {
    const degats = degatsSurLePj;
    if (degats) {
      const { pool, combat } = await selfReactorPool(supabase, { campaignId: request.campaign_id, entityId: pjVise.entityId, userId: pjVise.userId, callerIsGm: !answeringAsTarget, loaded: fichePj, locale: params.locale });
      const r = await interveneOnRoll(supabase, {
        callerIsGm: !answeringAsTarget,
        campaignId: request.campaign_id,
        combat,
        roll: {
          kind: "damage",
          roller: `save_request:${request.id}`,
          target: pjVise.entityId,
          natural: null,
          total: degats.amount,
          critRange: 20,
          ac: null,
          dc: null,
          acBonus: 0,
          damage: { base: degats.amount, multiplier: 1 },
          ...(degats.damage_type ? { damageType: degats.damage_type } : {}),
          fromAttack: false,
        },
        pool,
        label: `${request.label} : ${degats.amount} dégâts`,
        resume: { requestId: request.id, input: params.input, apresSauvegarde: { natural, total }, ...(answeringAsTarget ? {} : { callerIsGm: true }) },
        origin: "save_request",
        locale: params.locale,
      });
      if (r.kind === "window") return { ok: true, passed: total >= request.dc, natural, total, changes: [], hints: ["En attente des réactions aux dégâts."], ignored: [], rollWindowId: r.windowId };
    }
  }

  // La réponse, d'abord : la fonction refuse un autre compte, une demande
  // déjà répondue ou annulée — rien d'autre n'est écrit avant.
  const answered = await answerSaveRequestRow(supabase, { requestId: request.id, natural, total });
  if (!answered) {
    // V4-162 : deux réponses en même temps (la joueuse et le MJ) ; la fonction n'en garde qu'une. L'autre lit
    // « déjà sa réponse », pas un refus de droit.
    const relue = await getSaveRequestById(supabase, request.id);
    return { ok: false, reason: relue && relue.status !== "pending" ? "not_pending" : "refused" };
  }
  let passed = total >= request.dc;
  // V4-115 (F3, esquisse A) : ratée, le monstre emploie sa Résistance légendaire s'il lui en reste ; d'office, annulable.
  if (!passed && cibleParticipant && (legendaire ?? 0) > 0) {
    passed = true;
    hints.push(
      ...(await decompterResistancesLegendaires(supabase, {
        resolus: [{ action: "saving_throw", who: `participant:${cibleParticipant.id}`, ability: request.ability, dc: request.dc, roll: natural ?? 0, total, passed: true, legendary_resistance: true }],
        ecrire: ecrireUsages(supabase, params.callerId),
        peutEcrire: true,
        note: request.label,
      }))
    );
  }

  const sessionId = await getOrOpenSessionForCampaign(supabase, request.campaign_id);
  await insertDiceRoll(supabase, {
    sessionId,
    campaignId: request.campaign_id,
    expression,
    ast: ast as Json,
    context: { modifier: bonus } as unknown as Json,
    result: total,
    detail: { who: request.label, what: effect.data.skill ? `Test de ${SKILL_LABELS_FR[effect.data.skill]}` : `Sauvegarde ${request.ability.toUpperCase()}`, dc: request.dc, verdict: passed ? "success" : "fail", trace } as unknown as Json,
    rolledBy: answeringAsTarget ? "player" : "gm",
    visibilityLevel: "public",
    attribution: {
      entityId: request.target_entity_id,
      kind: "save",
      ...(natural !== null ? { naturalD20: natural } : {}),
    },
  });

  const seq = await nextEventSeq(supabase, sessionId);
  const saveEvent = await insertSessionEvent(supabase, {
    sessionId,
    seq,
    kind: "roll",
    actor: answeringAsTarget ? "player" : "gm",
    actorUserId: params.callerId,
    payload: {
      __v: 1,
      save_request: { id: request.id, origin_roll_id: request.origin_roll_id, label: request.label, ability: request.ability, dc: request.dc, natural, total, passed },
      // V4-162 : la réponse d'un PJ saisie par le MJ (elle joue sans l'application, ou il répond pour elle) se dit au journal.
      facts: [`${request.label} : ${total} — ${passed ? "réussie" : "ratée"}${!answeringAsTarget && request.target_user_id !== null ? " (réponse saisie par le MJ)" : ""}.`],
    } as unknown as Json,
  });

  const note = `Sauvegarde — ${request.label}`;
  // V4-147 (esquisse A) : un échec qui repousse (Vague tonnante) s'annonce ; avec les jetons sur le plan, la place se signe.
  // Une lecture des lignes du combat de plus, seulement sur un échec qui repousse.
  const recul = !passed ? effect.data.push : undefined;
  const annonces: AnnonceDeDeplacement[] = [];
  if (recul && request.combat_id && request.target_kind === "participant") {
    const lignes = answeringAsTarget ? await readCombatParticipantsSigned(supabase, { campaignId: request.campaign_id, combatId: request.combat_id }) : await listCombatParticipants(supabase, request.combat_id);
    const a = annonceDePoussee({ combatId: request.combat_id, lignes, cibleId: request.target_id, sourceId: recul.source_id ?? null, ...(recul.source_label ? { sourceLabel: recul.source_label } : {}), metres: recul.metres, direction: recul.direction, cause: recul.cause });
    if (a) annonces.push(a);
  }
  const avecAnnonces = annonces.length > 0 ? { annonces } : {};
  // V4-144 : un échec pose l'effet qui dure figé à la demande (concentration du lanceur, sauvegarde répétée).
  const tenir = async (callerIsGm: boolean) => {
    if (passed || !effect.data.hold || request.target_kind !== "participant") return;
    await poserTenues(supabase, { campaignId: request.campaign_id, callerIsGm, tenues: [{ participantId: request.target_id, tenue: effect.data.hold }] });
  };
  // V4-224 : la Morsure d'un lycanthrope, ratée : la malédiction se pose sur la cible (son entité, sinon sa ligne).
  const maudire = async (callerIsGm: boolean): Promise<string[]> => {
    const m = effect.data.malediction;
    if (passed || !m || request.target_kind !== "participant") return [];
    const porteur = request.target_entity_id ?? `participant:${request.target_id}`;
    const row = effectToRow(effetDeMalediction({ devient: m.devient, nom: m.nom, porteur, source: m.source, round: null }), cleDeMalediction(m.devient));
    const surEntite = request.target_entity_id !== null;
    if (callerIsGm) {
      await insertFeatureEffect(supabase, { campaignId: request.campaign_id, bearer: surEntite ? { entityId: request.target_entity_id! } : { participantId: request.target_id }, label: row.label, sourceKey: row.source_key, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
    } else {
      await applySignedEngineChange(supabase, {
        campaignId: request.campaign_id,
        changes: [{ kind: "effect_add", id: surEntite ? request.target_entity_id! : request.target_id, bearer: surEntite ? "entity" : "participant", effect: { label: row.label, source_key: row.source_key, modifiers: row.modifiers, duration: row.duration, payload: row.payload } }],
      });
    }
    return [`${m.nom} : seule Délivrance des malédictions peut la lever.`];
  };
  // V4-182 (esquisse A) : un saut raté par-dessus un obstacle bas : le jeton revient devant l'obstacle (son propre pas, défait).
  const revenir = async (callerIsGm: boolean) => {
    const retour = effect.data.retour;
    if (passed || !retour || !request.combat_id || request.target_kind !== "participant") return;
    if (callerIsGm) await updateCombatParticipant(supabase, request.target_id, { position: retour });
    else await applySignedEngineChange(supabase, { campaignId: request.campaign_id, changes: [{ kind: "position", id: request.target_id, position: retour }] });
  };
  // V4-188 (esquisse 1A) : la sauvegarde de chute du cavalier : la selle se tranche (ratée, il la quitte, À terre).
  const selle = async (callerIsGm: boolean): Promise<string[]> => {
    const s = effect.data.selle;
    if (!s || !request.combat_id || request.target_kind !== "participant") return [];
    const fait = await selleApresLaSauvegarde(supabase, {
      campaignId: request.campaign_id,
      combatId: request.combat_id,
      cavalierId: request.target_id,
      cause: s.cause,
      reussie: passed,
      userId: params.callerId,
      callerIsGm,
      mine: callerIsGm ? null : request.target_entity_id,
    });
    return fait ? [fait] : [];
  };
  // V4-168 : la sauvegarde de concentration d'un PJ touché à la table ; ratée, sa concentration tombe.
  const concentrationDemandee = effect.data.concentration;
  const apresConcentration = async (): Promise<string[]> =>
    concentrationDemandee && request.target_entity_id
      ? [
          await concentrationApresReponse(supabase, {
            campaignId: request.campaign_id,
            callerId: params.callerId,
            entityId: request.target_entity_id,
            cible: ctx?.entityName ?? cibleParticipant?.label ?? request.label,
            tenu: concentrationDemandee.label,
            passed,
          }),
        ]
      : [];
  if (answeringAsTarget && ctx && request.target_entity_id) {
    // V3.1-38 : l'état de jeu recopie lui-même PV et états vers la ligne de
    // combat (déclencheur `sync_combat_participants_from_runtime_state`). Les
    // valeurs d'AVANT se lisent donc ici, avant d'écrire, dans la vue de la
    // joueuse (elle ne lit pas `combat_participants`) — sinon le journal
    // noterait des PV déjà baissés et l'annulation du MJ ne rendrait rien.
    const avant =
      request.target_kind === "participant" && request.combat_id
        ? ((await listPlayerCombatViewRows(supabase, request.combat_id)) ?? []).find((row) => row.id === request.target_id) ?? null
        : null;
    // Le joueur, sur SON PJ : l'état de jeu par le cœur commun…
    // V4-173 : les dégâts réduits par une réaction aux dégâts subis (Défense du chasseur supérieure).
    const effetsPj = multiplierLesDegats(
      effectsForSaveOutcome(effect.data, passed, request.target_entity_id, { ability: request.ability, evasion: ctx.sheet.evasionAbilities, conditions: Array.isArray(avant?.conditions) ? avant.conditions.filter((c): c is string => typeof c === "string") : [], ...((await reussiteSansDegats(passed, ctx)) ? { reussiteSansDegats: true } : {}) }),
      params.preset?.degatsMultiplies ?? 1,
    );
    const outcome = await applyResolvedEffects(supabase, {
      campaignId: request.campaign_id,
      callerId: params.callerId,
      actor: { entityId: request.target_entity_id, name: ctx.entityName, hpMax: ctx.sheet.hitPoints.max, speed: ctx.sheet.speed.value },
      scene: null,
      spend: null,
      effects: effetsPj,
      // V3.1-169 (ADR 0077) : ses défenses aux dégâts, d'office sur un dégât typé.
      // V4-133 (Forme ombreuse) : avec ses défenses en situation, lues à la lumière du combat.
      // V4-181 : et ce que donnent les zones où il se tient (le Silence : Immunité au tonnerre), seulement sur un dégât typé.
      defenses: {
        [request.target_entity_id]: await avecLesZonesDuPj(supabase, ctx, {
          campaignId: request.campaign_id,
          combatId: request.combat_id,
          // V4-195 (Résistance, le sort mineur) : le dé de réduction, lancé par le serveur pour ces dégâts.
          // Une fois par tour : sur sa ligne de combat, l'usage se lit et se note par l'écriture signée.
          base: defensesAvecReductions(
            await defensesDuPjALaLumiere(supabase, ctx, { campaignId: request.campaign_id, combatId: request.combat_id, locale: params.locale }),
            request.target_kind === "participant" && request.combat_id
              ? await reductionsALaTable(supabase, {
                  target: { id: request.target_id, combat_id: request.combat_id, turn_usage: (avant as { turn_usage?: Json } | null)?.turn_usage ?? null },
                  reductions: ctx.sheet.damageReduction,
                  typesSubis: effetsPj.flatMap((e) => (e.action === "deal_damage" && e.damage_type ? [e.damage_type] : [])),
                  joueur: { campaignId: request.campaign_id },
                })
              : ctx.sheet.damageReduction,
            serverRng,
          )!,
          typee: effetsPj.some((e) => e.action === "deal_damage" && e.damage_type),
        }),
      },
      note,
      fromEventId: saveEvent.id,
      combatId: null,
    });
    // … puis sa ligne de combat, recopiée, journalisée et annulable par le MJ.
    const after = outcome.applied.state.actors[request.target_entity_id];
    if (request.target_kind === "participant" && after && outcome.changes.length > 0) {
      const written = await setOwnParticipantVitals(supabase, {
        participantId: request.target_id,
        hpCurrent: after.hp.current,
        tempHp: after.hp.temp,
        conditions: after.conditions,
      });
      const combat = request.combat_id ? await getCombatById(supabase, request.combat_id) : null;
      if (written && combat) {
        await journalCombatEvent(supabase, combat, {
          target: "participant",
          targetId: request.target_id,
          before: avant
            ? { ...(written.before as Record<string, unknown>), hp_current: avant.hp_current, temp_hp: avant.temp_hp ?? 0, conditions: avant.conditions }
            : written.before,
          after: written.after,
          note,
          actorUserId: params.callerId,
          actor: "player",
        });
      }
    }
    await tenir(false);
    hints.push(...(await maudire(false)));
    await revenir(false);
    hints.push(...(await selle(false)));
    hints.push(...(await vitaliteApresReponse(supabase, { campaignId: request.campaign_id, effect: effect.data, effets: effetsPj, changes: outcome.changes, callerIsGm: false })));
    // V4-168 : ses dégâts touchent sa concentration ; la sauvegarde de Constitution lui est demandée par un changement signé.
    const perte = outcome.applied.changes.find((c) => c.kind === "hp" && c.who === request.target_entity_id);
    const degatsSubis = perte && perte.kind === "hp" ? perte.from.current + perte.from.temp - (perte.to.current + perte.to.temp) : 0;
    const concentrationTouchee =
      degatsSubis > 0 && perte?.kind === "hp" && request.combat_id && request.target_kind === "participant" && !concentrationDemandee
        ? await demandesDeConcentrationDesPj(supabase, {
            campaignId: request.campaign_id,
            combatId: request.combat_id,
            callerId: params.callerId,
            originRollId: saveEvent.id,
            participants: [{ id: request.target_id, entity_id: request.target_entity_id, label: ctx.entityName }],
            coups: [{ participantId: request.target_id, degats: degatsSubis, aTerre: perte.to.current <= 0 }],
            joueuses: new Map([[request.target_entity_id, request.target_user_id]]),
            locale: params.locale,
            callerIsGm: false,
          })
        : [];
    return { ok: true, passed, natural, total, changes: outcome.changes, hints: [...hints, ...outcome.hints, ...(await apresConcentration()), ...concentrationTouchee], ignored: outcome.ignored, rollWindowId: null, ...avecAnnonces };
  }

  // Le MJ : la cible telle que le combat la porte, par le cœur commun.
  // V4-125 : la Esquive totale d'un personnage visé, lue sur sa fiche quand elle est chargée.
  const etatsCible = Array.isArray(cibleParticipant?.conditions) ? cibleParticipant.conditions.filter((c): c is string => typeof c === "string") : [];
  // V4-173 : les dégâts réduits par une réaction aux dégâts subis du PJ dont le MJ a saisi la réponse.
  // V4-197 (Esquive cavalière) : une créature sans fiche (PNJ allié) reçoit l'Esquive totale des auras des PJ posés près
  // d'elle. Lu seulement pour une sauvegarde « pour moitié » en combat (les lignes et les PJ de la campagne, puis les porteurs).
  const esquiveDAura =
    !ctx && cibleParticipant && request.combat_id && effect.data.on_success.damage > 0
      ? await (async () => {
          const lignes = await listCombatParticipants(supabase, request.combat_id!);
          // « La même sauvegarde » : les autres cibles des demandes nées du même jet.
          const soeurs = request.origin_roll_id ? await listSaveRequestTargetsOfOrigin(supabase, request.origin_roll_id) : [];
          const memeEffet = new Set(lignes.filter((l) => soeurs.some((r) => (r.target_kind === "participant" ? r.target_id === l.id : r.target_entity_id !== null && r.target_entity_id === l.entity_id))).map((l) => l.id));
          if (memeEffet.size === 0) return [];
          const lu = await esquivesDesAurasPour(supabase, {
            campaignId: request.campaign_id,
            lignes,
            pcEntityIds: new Set((await listCampaignCharacters(supabase, request.campaign_id)).filter((c) => c.is_pc).map((c) => c.entity_id)),
            cibles: [cibleParticipant],
            locale: params.locale,
            memeEffet,
          });
          return lu.get(cibleParticipant.id) ?? [];
        })()
      : [];
  const effetsMj = multiplierLesDegats(
    effectsForSaveOutcome(
      effect.data,
      passed,
      `participant:${request.target_id}`,
      // V4-247 (Cercle de pouvoir) : la réussite sans dégâts s'ajoute à l'Esquive (ou vient seule).
      await (async () => {
        const sansDegats = (await reussiteSansDegats(passed, ctx)) ? { reussiteSansDegats: true } : {};
        if (ctx) return { ability: request.ability, evasion: ctx.sheet.evasionAbilities, conditions: etatsCible, ...sansDegats };
        if (esquiveDAura.length > 0 || "reussiteSansDegats" in sansDegats) return { ability: request.ability, evasion: esquiveDAura, conditions: etatsCible, ...sansDegats };
        return undefined;
      })(),
    ),
    params.preset?.degatsMultiplies ?? 1,
  );
  const defensesCible =
    cibleParticipant && effetsMj.some((e) => e.action === "deal_damage" && e.damage_type)
      ? await targetDamageDefenses(supabase, {
          target: cibleParticipant,
          isPc: request.target_user_id !== null,
          campaignId: request.campaign_id,
          worldId: campaign.worldId,
          locale: params.locale,
          // V4-195 (Résistance) : la réduction employée se note pour le tour.
          typesSubis: effetsMj.flatMap((e) => (e.action === "deal_damage" && e.damage_type ? [e.damage_type] : [])),
          // V4-181 : les zones où se tient la cible (le Silence : Immunité au tonnerre) ; rien sans objet de sort posé.
          ...(request.combat_id
            ? {
                lireLignes: async () => listCombatParticipants(supabase, request.combat_id!),
                zones: { pcEntityIds: new Set((await listCampaignCharacters(supabase, request.campaign_id)).filter((c) => c.is_pc).map((c) => c.entity_id)), callerIsGm: true },
              }
            : {}),
        })
      : undefined;
  const outcome = await applyResolvedEffects(supabase, {
    campaignId: request.campaign_id,
    callerId: params.callerId,
    actor: null,
    scene: null,
    spend: null,
    effects: effetsMj,
    ...(defensesCible ? { defenses: { [`participant:${request.target_id}`]: defensesCible } } : {}),
    note,
    fromEventId: saveEvent.id,
    combatId: request.combat_id,
    // V3.1-149 : les PV d'un monstre ne vont qu'au MJ ; le journal garde les phrases des joueurs.
    gmJournal: true,
  });
  await tenir(true);
  hints.push(...(await maudire(true)));
  await revenir(true);
  hints.push(...(await selle(true)));
  hints.push(...(await vitaliteApresReponse(supabase, { campaignId: request.campaign_id, effect: effect.data, effets: effetsMj, changes: outcome.changes, callerIsGm: true })));
  return { ok: true, passed, natural, total, changes: outcome.changes, hints: [...hints, ...outcome.hints, ...(await apresConcentration())], ignored: outcome.ignored, rollWindowId: null, ...avecAnnonces };
}

/**
 * V4-171 (Incantation puissante améliorée) : la réponse a blessé, et la demande vient d'un sort mineur de clerc ;
 * l'usage du tour du clerc se date, sa carte de PV temporaires s'ouvre. Rien sans `potent_caster` ni dégâts.
 */
async function vitaliteApresReponse(
  supabase: TypedClient,
  p: { campaignId: string; effect: SaveRequestEffect; effets: readonly ResolvedEffect[]; changes: readonly string[]; callerIsGm: boolean },
): Promise<string[]> {
  if (!p.effect.potent_caster || p.changes.length === 0) return [];
  if (!p.effets.some((e) => e.action === "deal_damage" && e.amount > 0)) return [];
  const date = await daterVitaliteDuLanceur(supabase, { campaignId: p.campaignId, casterEntityId: p.effect.potent_caster, callerIsGm: p.callerIsGm });
  return date ? ["Incantation puissante : le clerc peut donner ses PV temporaires (carte de l'aptitude)."] : [];
}

/**
 * V4-181 — les défenses d'un PJ avec ce que donnent les zones où il se tient
 * (le Silence : Immunité au tonnerre). Coût : rien sans dégât typé ni combat ;
 * sinon les lignes lues par une demande signée, et les effets du combat
 * seulement si un objet de sort est posé.
 */
async function avecLesZonesDuPj(supabase: TypedClient, ctx: CharacterActionContext, p: { campaignId: string; combatId: string | null; base: DamageDefenses; typee: boolean }): Promise<DamageDefenses> {
  if (!p.typee || !p.combatId) return p.base;
  const rows = await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: p.combatId });
  const ligne = rows.find((r) => r.entity_id === ctx.entityId);
  if (!ligne) return p.base;
  const deZones = await effetsDesZonesPour(supabase, { campaignId: p.campaignId, lignes: rows, pcEntityIds: new Set([ctx.entityId]), cible: ligne, callerIsGm: false });
  return deZones.length > 0 ? (defensesAvecLesZones(p.base, deZones.flatMap((z) => z.modifiers)) ?? p.base) : p.base;
}

/** V4-133 : les défenses d'un PJ, et celles en situation (Forme ombreuse) selon la lumière du combat ; le combat n'est lu que si la fiche en porte une. */
async function defensesDuPjALaLumiere(supabase: TypedClient, ctx: CharacterActionContext, p: { campaignId: string; combatId: string | null; locale: Locale }): Promise<DamageDefenses> {
  const sheet = ctx.sheet;
  if (!p.combatId || !sheet.situationalModifiers.some((m) => /^(resist|vulnerable|immune)\./.test(m.target))) return sheet.damageDefenses;
  const combat = await getCombatById(supabase, p.combatId);
  if (!combat) return sheet.damageDefenses;
  // La joueuse ne lit pas les lignes du combat : le moteur les lit par une demande signée (V3.1-107).
  const rows = await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id });
  const ligne = rows.find((r) => r.entity_id === ctx.entityId);
  const lumiere = ligne ? await lumiereEnPlace(supabase, { combat, rows, who: ligne, campaignId: p.campaignId, locale: p.locale, loaded: [ctx] }) : lightingOf(combat);
  return defensesEnSituation(sheet, { situations: lumiere !== "bright" ? ["in_shadow"] : [] });
}

/** V4-173 : les dégâts d'une sauvegarde, multipliés par la réaction jouée sur eux (arrondi inférieur, comme une Résistance). */
function multiplierLesDegats(effets: ReturnType<typeof effectsForSaveOutcome>, facteur: number): ReturnType<typeof effectsForSaveOutcome> {
  if (facteur === 1) return effets;
  return effets.map((e) => (e.action === "deal_damage" ? { ...e, amount: Math.max(0, Math.floor(e.amount * facteur)) } : e));
}
