import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { recordUse, turnStamp } from "@/src/core/rules/rollWindow";
import { choixExaltants, deplacementExaltantDOffice, voitLEnnemi } from "@/src/core/rules/deplacementExaltant";
import { distance, feetToPlanMetres, type Point } from "@/src/core/rules/geometry";
import { declencheurRepond } from "@/src/core/rules/reactionsAuxEvenements";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { placesParZones } from "@/src/core/rules/vengeurImplacable";
import type { SpacePlan } from "@/src/core/worldgen/spacePlan";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { depenserReaction, usageDe } from "@/src/server/services/reactionDuParticipant";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { jetAuPassageDuPj } from "@/src/server/services/jetDuPjEnReaction";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;
type Zone = "engaged" | "near" | "far";

/**
 * V4-197 (Déplacement exaltant, esquisse B : joué d'office en solo) — un ennemi vient de finir son tour au contact
 * du personnage : s'il a la réaction `half_move`, libre, et l'Inspiration qu'elle coûte, il s'écarte des ennemis de
 * la moitié de sa Vitesse, et le premier compagnon à portée qui peut réagir s'écarte aussi ; sans attaque
 * d'Opportunité. Sans place pour s'écarter, rien n'est dépensé. Rend ce qui change ; le tour des PNJ l'écrit.
 * V4-197 (Frappes agiles, esquisse A) : un personnage qui frappe à mains nues en dépensant l'Inspiration frappe
 * d'office l'ennemi au contact avant de s'écarter ; ses dégâts (`frappe`) sont portés par le tour des PNJ.
 *
 * Coût (QUOTAS) : rien sans contact ni réaction ; sinon l'état de jeu du personnage, puis une écriture de son état,
 * de sa ligne et de celle du compagnon qui suit.
 */
export async function dansePnjFinissant(
  supabase: TypedClient,
  p: {
    campaignId: string;
    combat: CombatRow;
    callerId: string;
    ctx: CharacterActionContext;
    pj: CombatParticipantRow;
    finissant: CombatParticipantRow;
    lignes: readonly CombatParticipantRow[];
    debout: (l: CombatParticipantRow) => boolean;
    at: Readonly<Record<string, Point>>;
    plan: SpacePlan | null;
    present: readonly { entityId: string; zone: Zone; disposition?: string }[];
    demiVitesseDe: (l: CombatParticipantRow) => number;
    /** Les états du moment (le tour des PNJ les tient en mémoire). */
    etatsDe: (l: CombatParticipantRow) => readonly string[];
    locale: Locale;
  },
): Promise<{ faits: string[]; positions: Record<string, Point>; present: { entityId: string; zone: Zone }[] | null; frappe?: { degats: number } } | null> {
  const surLePlan = p.plan !== null && p.at[p.pj.id] !== undefined && p.at[p.finissant.id] !== undefined;
  const distanceM = surLePlan ? distance(p.at[p.pj.id]!, p.at[p.finissant.id]!) : p.present.find((x) => x.entityId === p.finissant.entity_id)?.zone === "engaged" ? 1.5 : null;
  if (distanceM === null) return null;
  if (!voitLEnnemi(p.etatsDe(p.pj), p.etatsDe(p.finissant), Object.fromEntries(Object.entries(p.ctx.sheet.senses ?? {}).flatMap(([k, v]) => (v && v.value > 0 ? [[k, v.value]] : []))))) return null;
  const f = p.ctx.sheet.features.find((x) => x.activation?.activations.some((a) => a.trigger?.on === "event" && a.cost.action === "reaction" && (a.event_operations ?? []).some((o) => o.op === "half_move") && declencheurRepond(a.trigger, { event: "turn_ended", relation: "enemy", distanceM })));
  const activation = f?.activation?.activations.find((a) => a.trigger?.on === "event" && (a.event_operations ?? []).some((o) => o.op === "half_move"));
  const op = activation?.event_operations?.find((o) => o.op === "half_move");
  if (!f || !activation || !op || op.op !== "half_move") return null;
  if (!p.debout(p.pj) || !reactionLibreCeRound(usageDe(p.pj), p.combat.round)) return null;
  const etat = await getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId);
  const couts = activation.cost.resources.map((c) => ({ key: c.key, n: c.amount.op === "num" ? c.amount.value : 1 }));
  const max = (key: string) => p.ctx.sheet.resources.find((r) => r.key === key)?.max ?? 0;
  if (couts.some((c) => (etat.resources[c.key] ?? 0) + c.n > max(c.key))) return null;

  const nom = activation.label.fr ?? f.key;
  const metres = Math.floor((feetToPlanMetres(p.ctx.sheet.speed.value) / 2) * 10) / 10;
  const allies = p.lignes.filter((l) => l.id !== p.pj.id && l.is_ally === p.pj.is_ally && p.debout(l) && reactionLibreCeRound(usageDe(l), p.combat.round));
  const positions: Record<string, Point> = {};
  let present: { entityId: string; zone: Zone }[] | null = null;
  let suit: CombatParticipantRow | null = null;
  let phrase: string;
  if (surLePlan) {
    const c = choixExaltants({
      at: p.at,
      bardeId: p.pj.id,
      metresBarde: metres,
      sourceId: p.finissant.id,
      ennemis: p.lignes.filter((l) => l.is_ally !== p.pj.is_ally && p.debout(l)).map((l) => ({ id: l.id, label: l.label })),
      allies: allies.map((l) => ({ id: l.id, label: l.label, metres: p.demiVitesseDe(l) })).filter((a) => a.metres > 0),
      porteeAllieM: op.allies_within_m,
      plan: p.plan!,
    });
    const d = deplacementExaltantDOffice(c);
    if (!d.barde) return null;
    positions[p.pj.id] = d.barde.point;
    const m = (n: number) => String(n).replace(".", ",");
    phrase = `${nom} : ${p.pj.label} s'écarte de ${m(d.barde.metres)} m`;
    if (d.allie) {
      positions[d.allie.id] = d.allie.place.point;
      suit = p.lignes.find((l) => l.id === d.allie!.id) ?? null;
      phrase += `, ${d.allie.label} suit (${m(d.allie.place.metres)} m)`;
    }
  } else {
    const ecarter = placesParZones({ present: p.present, arrete: p.finissant.entity_id ?? p.finissant.id, ennemis: [], allies: [] }).find((x) => x.cle === "ecarter");
    if (!ecarter) return null;
    const zones = new Map(ecarter.zones.map((z) => [z.entityId, z.zone] as const));
    present = p.present.map((x) => (zones.has(x.entityId) ? { ...x, zone: zones.get(x.entityId)! } : x));
    // Sans plan, un compagnon proche suit : sa zone autour du personnage ne change pas.
    suit = allies.find((l) => l.entity_id !== null && p.present.find((x) => x.entityId === l.entity_id)?.zone !== "far") ?? null;
    phrase = `${nom} : ${p.pj.label} s'écarte des ennemis${suit ? `, ${suit.label} suit` : ""}`;
  }
  const coup = p.ctx.sheet.agileStrikes === true ? await jetAuPassageDuPj(supabase, { callerId: p.callerId, campaignId: p.campaignId, locale: p.locale, entityId: p.ctx.entityId, label: p.pj.label, cible: { label: p.finissant.label, ac: p.finissant.ac }, frappeAgile: true }) : null;
  await applyRuntimeStateChange(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    patch: { resources: { ...etat.resources, ...Object.fromEntries(couts.map((c) => [c.key, (etat.resources[c.key] ?? 0) + c.n])) } },
    note: nom,
    sessionId: await getOrOpenSessionForCampaign(supabase, p.campaignId),
    actor: "system",
    actorUserId: p.callerId,
  });
  // La réaction datée, écrite et gardée sur la ligne en mémoire : le reste du tour des PNJ la lit déjà prise.
  for (const l of suit ? [p.pj, suit] : [p.pj]) {
    await depenserReaction(supabase, l, p.combat, p.callerId);
    l.turn_usage = recordUse(usageDe(l), { key: null, reaction: true, stamp: turnStamp(p.combat.round, p.combat.turn_index) }) as unknown as Json;
  }
  return { faits: [...(coup ? [coup.phrase] : []), `${phrase}, sans attaque d'Opportunité (1 Inspiration, réaction).`], positions, present, ...(coup && coup.degats > 0 ? { frappe: { degats: coup.degats } } : {}) };
}
