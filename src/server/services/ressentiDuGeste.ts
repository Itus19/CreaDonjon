import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { RELATIONSHIP_AXIS_BAND_LABELS_FR } from "@/src/core/psyche/bands";
import { RELATIONSHIP_AXIS_KEYS, type RelationshipAxisKey } from "@/src/core/psyche/keys";
import { axesDepuisJson } from "@/src/core/psyche/perception";
import { compensationDuRessenti, jugerRessentis, SOUVENIR_ANNULE_PREFIXE, type RessentiPropose } from "@/src/core/psyche/ressentiDuGeste";
import type { EtatAttitude } from "@/src/core/psyche/attitudeFacade";
import { insertAiProposal, type AiProposalRow } from "@/src/server/repos/aiProposals";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getAttitude, listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { addAttitudeEvent } from "@/src/server/services/psyche";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-157 (règles 8 et 9, specs/psyche-pnj.md §5) — Ce que le personnage
 * fait sous les yeux d'un présent change ce que ce présent ressent.
 *
 * Le geste est lu par le moteur (V4-23, `gestesDuTour.ts`), puis jugé ici
 * (`jugerRessentis`) : un PNJ réel de la pièce, une cause, une paire et un axe
 * par tour, trois au plus. Il pose le chiffre de l'ampleur et écrit le souvenir
 * (`addAttitudeEvent`, origine `player`, lié au tour) : c'est ce que le volet
 * montre dans « Ce qui a changé son attitude ». Chaque décision est
 * consignée dans `ai_proposals` (`set_attitude`, charge utile `ressenti`),
 * appliquée ou refusée avec sa raison. Un changement perçu de deux crans ou
 * plus est signalé dans le fil.
 *
 * Coût : une lecture des attitudes des présents, une des noms quand un
 * changement est signalé ; puis, par ressenti accepté, une proposition, une
 * lecture et deux écritures (cache et souvenir). Une écriture par refus.
 */
export async function appliquerRessentis(
  supabase: TypedClient,
  params: {
    worldId: string;
    campaignId: string;
    sessionId: string;
    sessionEventId: string;
    callerId: string;
    pcEntityId: string;
    propositions: readonly RessentiPropose[];
    /** Les présents RÉELS de la pièce (pas les esquisses : elles n'ont pas d'attitude enregistrée). */
    presentIds: readonly string[];
  }
): Promise<{ appliques: number; refuses: number } | { ok: false; raison: "forbidden" }> {
  if (params.propositions.length === 0) return { appliques: 0, refuses: 0 };
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return { ok: false, raison: "forbidden" };

  const lignes = await listAttitudesTowardTarget(supabase, { campaignId: params.campaignId, sourceEntityIds: [...new Set(params.propositions.map((p) => p.npcId))].filter((id) => params.presentIds.includes(id)), targetEntityId: params.pcEntityId });
  const etats = new Map<string, EtatAttitude>(lignes.map((l) => [l.source_entity_id, { axes: axesDepuisJson(l.axes) ?? {}, shown: axesDepuisJson(l.shown_axes) }]));
  const verdicts = jugerRessentis(params.propositions, { presentIds: params.presentIds, etats });

  const commun = { worldId: params.worldId, campaignId: params.campaignId, sessionEventId: params.sessionEventId, kind: "set_attitude" as const };
  let appliques = 0;
  let refuses = 0;
  const signales: { npcId: string; texte: string }[] = [];
  for (const [i, v] of verdicts.entries()) {
    const p = params.propositions[i]!;
    const ressenti = { axis: p.axis, toward: p.toward, weight: p.weight, cause: p.cause };
    if (!v.ok) {
      console.warn(`Ressenti refusé par le moteur (${v.raison}) : ${p.npcId} ${p.axis}`);
      await insertAiProposal(supabase, { ...commun, targetEntityId: p.npcId, payload: { ressenti } as unknown as Json, status: "rejected", validationErrors: { raison: v.raison } as Json });
      refuses += 1;
      continue;
    }
    const proposal = await insertAiProposal(supabase, {
      ...commun,
      targetEntityId: v.npcId,
      payload: { ressenti, pc: params.pcEntityId, avant: v.avant, apres: v.apres, delta: v.delta, signale: v.signale } as unknown as Json,
      status: "applied",
      autoApplied: true,
      appliedAt: new Date().toISOString(),
    });
    const ecrit = await addAttitudeEvent(supabase, {
      sourceEntityId: v.npcId,
      targetEntityId: params.pcEntityId,
      summary: v.cause,
      deltas: { [v.axis]: v.delta },
      occurredAtIngame: null,
      // Le personnage en est la cause : c'est ce que montre « Ce qui a changé son attitude » (`souvenirsVusParLui`).
      origin: "player",
      sessionEventId: params.sessionEventId,
    });
    if (!ecrit.ok) {
      console.error("Ressenti accepté mais non écrit", proposal.id, ecrit.reason);
      continue;
    }
    appliques += 1;
    if (v.signale) signales.push({ npcId: v.npcId, texte: RELATIONSHIP_AXIS_BAND_LABELS_FR[v.axis][v.bandeVue] });
  }

  if (signales.length > 0) {
    const noms = new Map((await listEntitiesByIds(supabase, signales.map((s) => s.npcId))).map((e) => [e.id, e.name]));
    for (const s of signales) {
      await insertSessionEvent(supabase, {
        sessionId: params.sessionId,
        seq: await nextEventSeq(supabase, params.sessionId),
        kind: "world_update",
        actor: "system",
        actorUserId: params.callerId,
        payload: { __v: 1, note: `${noms.get(s.npcId) ?? "Quelqu'un"} te regarde autrement : désormais ${s.texte}.`, source: "attitude_shift" } as unknown as Json,
      });
    }
  }
  return { appliques, refuses };
}

/** Une charge utile `set_attitude` née d'un ressenti (V3.2-157), et pas d'une façade (V3.2-15). */
export function estUnRessenti(proposal: AiProposalRow): boolean {
  const payload = proposal.payload as { ressenti?: unknown } | null;
  return typeof payload?.ressenti === "object" && payload.ressenti !== null;
}

/**
 * « Annuler ce tour » : un souvenir compensatoire (le journal est en ajout
 * seul), d'origine `system`, lié au même tour, qui retire l'écart du tour.
 * Son résumé commence par `SOUVENIR_ANNULE_PREFIXE` : le volet ne montre
 * plus le geste annulé (`souvenirsVusParLui`).
 */
export async function defaireRessenti(supabase: TypedClient, proposal: AiProposalRow): Promise<boolean> {
  const payload = proposal.payload as { ressenti?: { axis?: unknown; cause?: unknown }; pc?: unknown; avant?: unknown; apres?: unknown } | null;
  const axe = payload?.ressenti?.axis;
  if (!proposal.targetEntityId || !proposal.campaignId || typeof payload?.pc !== "string" || typeof payload.avant !== "number" || typeof payload.apres !== "number") return false;
  if (typeof axe !== "string" || !RELATIONSHIP_AXIS_KEYS.includes(axe as RelationshipAxisKey)) return false;
  const ligne = await getAttitude(supabase, { campaignId: proposal.campaignId, sourceEntityId: proposal.targetEntityId, targetEntityId: payload.pc });
  const courant = (axesDepuisJson(ligne?.axes) ?? {})[axe as RelationshipAxisKey] ?? 0;
  const delta = compensationDuRessenti({ courant, avant: payload.avant, apres: payload.apres });
  const cause = typeof payload.ressenti?.cause === "string" ? payload.ressenti.cause : "un geste";
  const r = await addAttitudeEvent(supabase, {
    sourceEntityId: proposal.targetEntityId,
    targetEntityId: payload.pc,
    summary: `${SOUVENIR_ANNULE_PREFIXE}${cause}`,
    deltas: delta === 0 ? {} : { [axe]: delta },
    occurredAtIngame: null,
    origin: "system",
    sessionEventId: proposal.sessionEventId,
  });
  return r.ok;
}
