import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { partsPermises, type ReserveDeDegats } from "@/src/core/rules/effectList";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import type { TurnActor } from "@/src/core/rules/turn";
import { getActiveCombatForCampaign, listCombatParticipants, type CombatParticipantRow } from "@/src/server/repos/combats";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCampaign } from "@/src/server/services/campaigns";
import { engineSigningKeyFromEnv, readCombatParticipantsSigned, type EngineSigningKey } from "@/src/server/services/engineSigning";
import { lire, signer } from "@/src/server/services/jetonsDeDeplacement";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { applyResolvedEffects, targetDamageDefenses } from "@/src/server/services/targetedRoll";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-118 (H4, esquisse table A) — répartir une réserve de dégâts après le jet.
 *
 * Au jet, le serveur lance la réserve et joue tout le reste de l'activation
 * (dépense, états, effets qui durent), mais retient les dégâts de la réserve.
 * Il rend un jeton signé (total, plafond, cibles) et les parts par défaut ;
 * la rangée montre des pas « − / + », puis « Infliger » renvoie le jeton et
 * les parts. Seul ce qui a été signé s'inflige, une seule fois : l'heure du
 * dernier jeton servi s'inscrit dans l'état de jeu du lanceur, comme celle
 * de la téléportation (`TELEPORT_JETON`). Les parts sont vérifiées par le
 * noyau (`partsPermises`), et la Résistance de chaque cible joue sur sa part.
 */

/** La ressource de l'état de jeu du lanceur où s'inscrit l'heure (ms) du dernier jeton de réserve servi. */
export const RESERVE_JETON = "reserve:jeton";

const zJetonReserve = z
  .object({
    k: z.literal("reserve"),
    combat: z.string().uuid(),
    entity: z.string().uuid(),
    label: z.string().min(1).max(200),
    total: z.number().int().min(0).max(10000),
    plafond: z.number().int().min(0).max(10000).nullable(),
    cibles: z.array(z.string().uuid()).min(2).max(20),
    damage_type: z.string().min(1).max(40).optional(),
    iat: z.string().datetime(),
  })
  .strict();
export type JetonReserve = z.infer<typeof zJetonReserve>;

export function signerReserve(p: Omit<JetonReserve, "k" | "iat"> & { now?: Date }, key: EngineSigningKey): string {
  const { now, ...corps } = p;
  return signer(zJetonReserve.parse({ k: "reserve", ...corps, iat: (now ?? new Date()).toISOString() }), key);
}

export function lireReserve(token: string, key: EngineSigningKey, now: Date = new Date()): JetonReserve | null {
  return lire(token, zJetonReserve, key, now);
}

/** Ce que la rangée reçoit pour faire choisir les parts. */
export interface ReserveARepartir {
  jeton: string;
  total: number;
  plafond: number | null;
  cibles: { participantId: string; label: string; part: number }[];
}

/**
 * Au jet : les dégâts de la réserve sont-ils à faire répartir ? À la table
 * seulement (le solo lit la phrase), en combat, sur deux cibles au moins.
 * Rend alors les effets sans ces dégâts, et la réserve à répartir.
 */
export function retenirLaReserve(p: {
  reserve: ReserveDeDegats | undefined;
  effects: readonly ResolvedEffect[];
  solo: boolean;
  combatId: string | null;
  entityId: string;
  label: string;
  participants: readonly CombatParticipantRow[];
}): { effects: ResolvedEffect[]; aRepartir: ReserveARepartir | null } {
  const lignes = Object.keys(p.reserve?.parts ?? {}).flatMap((cle) => {
    const ligne = cle.startsWith("participant:") ? p.participants.find((x) => `participant:${x.id}` === cle) : undefined;
    return ligne ? [ligne] : [];
  });
  if (!p.reserve || p.solo || !p.combatId || lignes.length < 2 || lignes.length !== Object.keys(p.reserve.parts).length) return { effects: [...p.effects], aRepartir: null };
  const reserve = p.reserve;
  const jeton = signerReserve(
    { combat: p.combatId, entity: p.entityId, label: p.label.slice(0, 200), total: reserve.total, plafond: reserve.plafond, cibles: lignes.map((l) => l.id), ...(reserve.damage_type ? { damage_type: reserve.damage_type } : {}) },
    engineSigningKeyFromEnv(),
  );
  return {
    effects: p.effects.filter((e) => !(e.action === "deal_damage" && e.pool)),
    aRepartir: { jeton, total: reserve.total, plafond: reserve.plafond, cibles: lignes.map((l) => ({ participantId: l.id, label: l.label, part: reserve.parts[`participant:${l.id}`] ?? 0 })) },
  };
}

export type InfligerRefus = "token_invalid" | "token_used" | "parts_invalid" | "no_combat";

/** « Infliger » : le jeton signé et les parts choisies, par identifiant de ligne. */
export async function infligerLaReserve(
  supabase: TypedClient,
  p: { entityId: string; campaignId: string; jeton: string; parts: Readonly<Record<string, number>>; callerId: string; callerIsGm: boolean; locale: Locale; now?: Date },
): Promise<{ ok: true; changes: string[] } | { ok: false; reason: InfligerRefus }> {
  const now = p.now ?? new Date();
  const jeton = lireReserve(p.jeton, engineSigningKeyFromEnv(), now);
  if (!jeton || jeton.entity !== p.entityId) return { ok: false, reason: "token_invalid" };
  if (!partsPermises(jeton, jeton.cibles, p.parts)) return { ok: false, reason: "parts_invalid" };
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  if (!combat || combat.status !== "running" || combat.id !== jeton.combat) return { ok: false, reason: "no_combat" };
  const etat = await getEntityRuntimeState(supabase, p.entityId, p.campaignId);
  const emis = Date.parse(jeton.iat);
  if ((etat.resources[RESERVE_JETON] ?? 0) >= emis) return { ok: false, reason: "token_used" };
  // Le jeton est servi AVANT les dégâts : un second envoi est refusé même si l'écriture des dégâts échoue.
  await applyRuntimeStateChange(supabase, {
    entityId: p.entityId,
    campaignId: p.campaignId,
    patch: { resources: { ...etat.resources, [RESERVE_JETON]: emis } },
    note: `Réserve répartie — ${jeton.label}`,
    sessionId: null,
    actor: "player",
    actorUserId: p.callerId,
  });

  const participants = p.callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id });
  const campagne = await getCampaign(supabase, p.campaignId);
  const pcEntityIds = new Set((await listCampaignCharacters(supabase, p.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const effects: ResolvedEffect[] = [];
  const defenses: Record<string, TurnActor["defenses"]> = {};
  const morceaux: string[] = [];
  for (const id of jeton.cibles) {
    const part = p.parts[id] ?? 0;
    const ligne = participants.find((x) => x.id === id);
    if (!ligne || part <= 0) continue;
    const cle = `participant:${id}`;
    effects.push({ action: "deal_damage", who: cle, amount: part, ...(jeton.damage_type ? { damage_type: jeton.damage_type } : {}) });
    morceaux.push(`${ligne.label} ${part}`);
    if (jeton.damage_type && campagne) {
      defenses[cle] = await targetDamageDefenses(supabase, { target: ligne, isPc: ligne.entity_id !== null && pcEntityIds.has(ligne.entity_id), campaignId: p.campaignId, worldId: campagne.worldId, locale: p.locale, typesSubis: [jeton.damage_type] });
    }
  }
  const note = `${jeton.label} (${jeton.total}) : ${morceaux.length > 0 ? morceaux.join(", ") : "aucune part"}`;
  if (effects.length === 0) return { ok: true, changes: [note] };
  const outcome = await applyResolvedEffects(supabase, {
    campaignId: p.campaignId,
    callerId: p.callerId,
    actor: null,
    scene: null,
    spend: null,
    effects,
    note,
    fromEventId: null,
    combatId: combat.id,
    participants,
    defenses,
    ...(p.callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set([p.entityId]) } }),
  });
  return { ok: true, changes: [note, ...outcome.changes] };
}
