import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { avecHauteur, chuteALaTable, hauteurEnVol } from "@/src/core/rules/enVol";
import { rollDice } from "@/src/core/dice/roll";
import { getCombatById, getCombatParticipantById, listPlayerCombatViewRows, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getClaimedCharacterEntityId } from "@/src/server/repos/campaigns";
import { checkCombatAccess, journalCombatEvent, patchCombatParticipant } from "@/src/server/services/combats";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { applySignedEngineChange, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { spendMovementFor } from "@/src/server/services/turnBudgetWrite";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { serverRng } from "@/src/server/services/rng";
import { vitessesSpecialesEnMetres } from "@/src/server/services/combatPositions";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

const etatsDe = (c: unknown): string[] => (Array.isArray(c) ? c.filter((x): x is string => typeof x === "string") : []);
const metresFr = (n: number) => `${String(n).replace(".", ",")} m`;

export type HauteurResult =
  | { ok: true; participantId: string; metres: number; movement: { moved: number; speed: number; over: boolean } | null }
  | { ok: false; reason: "not_found" | "not_running" | "no_character" | "not_yours" | "no_fly" };

/**
 * V4-182 (esquisse A) — monter ou descendre en vol à la table (les flèches ▲▼
 * de la capsule) : la marque `en_vol:<m>` sur la ligne ; 0 m, il se pose. Un PJ
 * sans vitesse de vol est refusé ; monter ou descendre se paie sur son
 * mouvement du tour (en mètres de vol), comme un pas. Le MJ fait voler tout le
 * monde (un monstre : il sait sa vitesse), une joueuse son seul PJ (changement
 * signé, et son état de jeu suit : sinon le déclencheur qui le recopie sur la
 * ligne effacerait la marque).
 *
 * Coût (docs/QUOTAS.md) : le combat, l'accès, la ligne (ou la vue de la
 * joueuse), la fiche d'un PJ, une écriture des états, une du compte de tour,
 * une ligne de journal.
 */
export async function changerDeHauteur(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; metres: number; userId: string; locale: Locale },
): Promise<HauteurResult> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.participantId })) === "ok";

  let entityId: string | null;
  let label: string;
  let etats: string[];
  let ligne: CombatParticipantRow | null = null;
  let mine: string | null = null;
  if (callerIsGm) {
    ligne = await getCombatParticipantById(supabase, params.participantId);
    if (!ligne || ligne.combat_id !== combat.id) return { ok: false, reason: "not_found" };
    entityId = ligne.source_kind === "entity" ? ligne.entity_id : null;
    label = ligne.label;
    etats = etatsDe(ligne.conditions);
  } else {
    mine = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    if (!mine) return { ok: false, reason: "no_character" };
    const vue = (await listPlayerCombatViewRows(supabase, combat.id))?.find((r) => r.id === params.participantId);
    if (!vue) return { ok: false, reason: "not_found" };
    if (vue.side !== "ally" || vue.entity_id !== mine) return { ok: false, reason: "not_yours" };
    entityId = vue.entity_id;
    label = vue.label;
    etats = etatsDe(vue.conditions);
  }

  const avant = hauteurEnVol(etats) ?? 0;
  const ctx = entityId ? await resolveCharacterActionContext(supabase, entityId, params.campaignId, params.locale) : null;
  const vol = ctx ? (vitessesSpecialesEnMetres(ctx.sheet).fly ?? 0) : null;
  if (params.metres > 0 && vol !== null && vol <= 0) return { ok: false, reason: "no_fly" };

  const avec = avecHauteur(etats, params.metres);
  const apres = hauteurEnVol(avec) ?? 0;
  const note = apres > 0 ? `${label} ${apres > avant ? "s'élève" : "descend"} à ${metresFr(apres)}` : `${label} se pose`;
  if (callerIsGm) {
    await patchCombatParticipant(supabase, { participantId: params.participantId, patch: { conditions: avec }, actorUserId: params.userId, note });
  } else {
    await applySignedEngineChange(supabase, {
      campaignId: params.campaignId,
      changes: [{ kind: "participant", id: params.participantId, conditions: avec }, ...(mine ? [{ kind: "runtime" as const, id: mine, conditions: avec }] : [])],
    });
    const vue = { id: params.participantId, label, conditions: etats };
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: params.participantId, before: vue, after: { ...vue, conditions: avec }, note, actorUserId: params.userId, actor: "player" });
  }

  // Monter ou descendre se paie en mètres de vol (un PJ ; le mouvement d'un monstre n'est pas compté à la table).
  let movement: { moved: number; speed: number; over: boolean } | null = null;
  const ecart = Math.abs(apres - avant);
  if (ctx && vol && ecart > 0) {
    const spent = await spendMovementFor(supabase, { campaignId: params.campaignId, actor: { participantId: params.participantId }, metres: ecart, speedMetres: vol, callerIsGm });
    if (spent) movement = { moved: spent.moved, speed: spent.interdit ? 0 : vol, over: spent.over };
  }
  return { ok: true, participantId: params.participantId, metres: apres, movement };
}

export type ChuteResult =
  | { ok: true; participantId: string; metres: number; des: number; total: number }
  | { ok: false; reason: "not_found" | "not_running" | "forbidden" | "not_falling" | "bad_total" };

/**
 * V4-182 (esquisse A) — la chute d'une créature en l'air devenue À terre ou
 * neutralisée : lancée (dés de l'app, lancés par le serveur), le total de vrais
 * dés saisi, ou posée sans dommage (vol stationnaire, décision du MJ seul).
 * 1d6 contondants par 3 m ; la marque tombe, et elle est À terre si les dégâts
 * sont là. Le MJ pour tout le monde ; une joueuse pour son PJ (la même fenêtre
 * des deux côtés : la première réponse ôte la marque, l'autre lit « déjà
 * résolue »). Ses écritures passent par changement signé (ADR 0041).
 */
export async function resoudreLaChute(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; resolution: "rouler" | "saisir" | "poser"; total?: number; userId: string },
): Promise<ChuteResult> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.participantId })) === "ok";
  let ligne: { id: string; label: string; conditions: unknown };
  let mine: string | null = null;
  if (callerIsGm) {
    const row = await getCombatParticipantById(supabase, params.participantId);
    if (!row || row.combat_id !== combat.id) return { ok: false, reason: "not_found" };
    ligne = row;
  } else {
    // « Se pose sans dommage » reste au MJ (le vol stationnaire, c'est lui qui le sait).
    if (params.resolution === "poser") return { ok: false, reason: "forbidden" };
    mine = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    if (!mine) return { ok: false, reason: "forbidden" };
    const vue = (await listPlayerCombatViewRows(supabase, combat.id))?.find((r) => r.id === params.participantId);
    if (!vue) return { ok: false, reason: "not_found" };
    if (vue.side !== "ally" || vue.entity_id !== mine) return { ok: false, reason: "forbidden" };
    ligne = vue;
  }
  const etats = etatsDe(ligne.conditions);
  const chute = chuteALaTable(etats);
  if (!chute) return { ok: false, reason: "not_falling" };

  const sansDegats = params.resolution === "poser" || chute.des === 0;
  let total = 0;
  if (!sansDegats) {
    if (params.resolution === "saisir") {
      if (params.total === undefined || params.total < chute.des || params.total > chute.des * 6) return { ok: false, reason: "bad_total" };
      total = params.total;
    } else {
      total = rollDice(chute.des, 6, serverRng).total;
    }
  }
  const aTerre = !sansDegats && !etats.includes("prone") ? ["prone"] : [];
  const avec = [...avecHauteur(etats, null), ...aTerre];
  const quoi = params.resolution === "poser" ? "se pose sans dommage" : chute.des === 0 ? "tombe, sans dégâts" : `tombe : ${total} contondants (${chute.des}d6${params.resolution === "saisir" ? ", dés de la table" : ""})`;
  const note = `${ligne.label} ${quoi} (chute de ${metresFr(chute.metres)})`;
  if (callerIsGm) {
    await patchCombatParticipant(supabase, { participantId: ligne.id, patch: { conditions: avec }, actorUserId: params.userId, note });
  } else {
    await applySignedEngineChange(supabase, {
      campaignId: params.campaignId,
      changes: [{ kind: "participant", id: ligne.id, conditions: avec }, ...(mine ? [{ kind: "runtime" as const, id: mine, conditions: avec }] : [])],
    });
    const vue = { id: ligne.id, label: ligne.label, conditions: etats };
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: ligne.id, before: vue, after: { ...vue, conditions: avec }, note, actorUserId: params.userId, actor: "player" });
  }
  if (total > 0) {
    await applyResolvedEffects(supabase, {
      campaignId: params.campaignId,
      callerId: params.userId,
      actor: null,
      scene: null,
      spend: null,
      effects: [{ action: "deal_damage", who: `participant:${ligne.id}`, amount: total, damage_type: "bludgeoning" }],
      note: `Chute de ${metresFr(chute.metres)}`,
      fromEventId: null,
      combatId: combat.id,
      // Une joueuse ne lit pas `combat_participants` : les lignes viennent de la lecture signée.
      ...(callerIsGm
        ? { gmJournal: true }
        : { signedWrites: { ownEntityIds: new Set(mine ? [mine] : []) }, participants: await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id }) }),
    });
  }
  return { ok: true, participantId: ligne.id, metres: chute.metres, des: chute.des, total };
}
