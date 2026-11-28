import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, Json } from "@/src/types/database";
import { zQuestBlockData, type QuestBlockData } from "@/src/core/schemas/blocks/quest";
import {
  construireQueteProposee,
  offresEnAttente,
  recompensesSelonEnjeu,
  repondreALOffre,
  validerNouvelleQuete,
  validerOffreExistante,
  type NouvelleQueteProposee,
  type RefusDeQuete,
} from "@/src/core/rules/soloQuests";
import { presentsIci, esquissesIci } from "@/src/core/rules/scenePresence";
import type { JournalEvent } from "@/src/core/rules/turnUndo";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { getBlockById, listBlocksByTypeForEntities, listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { insertAiProposal } from "@/src/server/repos/aiProposals";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { insertSessionEvent, listSessionEvents, nextEventSeq } from "@/src/server/repos/sessions";
import { createBlock, updateBlockContent } from "@/src/server/services/blocks";
import { createEntity } from "@/src/server/services/entities";
import { discoverEntity } from "@/src/server/services/discoveries";
import { promoteSketch } from "@/src/server/services/sceneSketches";

type TypedClient = SupabaseClient<Database>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const zClassLevels = z.object({ classes: z.array(z.object({ level: z.number().int().min(0) })) });

/**
 * V3.2-94 (ADR 0125) — Les quêtes du solo, côté serveur : la narration en
 * propose une, la personne qui joue l'accepte ou la refuse. Les décisions
 * vivent dans `src/core/rules/soloQuests.ts` ; ici on lit et on écrit.
 *
 * Tout ce qui change passe par le journal du tour en cours, pour que
 * « Annuler ce tour » le défasse : la page d'une quête inventée naît d'une
 * proposition `create_entity` appliquée d'office (mise à la corbeille par
 * l'annulation), la carte est un événement du tour, et une réponse relève
 * le bloc d'avant (`quest_before`), que l'annulation remet.
 */

export type OffreDeQuete = { kind: "nouvelle"; quete: NouvelleQueteProposee } | { kind: "existante"; blockId: string };

export type OffrirQueteResultat = { ok: true; blockId: string; title: string } | { ok: false; raison: RefusDeQuete | "interdit" | "sans_scene" | "introuvable" | "donneur_non_ancre" };

const journal = (rows: Awaited<ReturnType<typeof listSessionEvents>>): JournalEvent[] =>
  rows.map((r) => ({ id: r.id, seq: r.seq, kind: r.kind, actor: r.actor, payload: (r.payload as Record<string, unknown> | null) ?? {} }));

async function estLeMjDeLaPartie(supabase: TypedClient, campaignId: string, userId: string): Promise<boolean> {
  const campaign = await getCampaignById(supabase, campaignId);
  return campaign !== null && campaign.mode === "solo" && campaign.gm_user_id === userId;
}

/** Le niveau total du personnage joué, 1 au moins (une fiche sans classe compte niveau 1). */
async function niveauDuPersonnage(supabase: TypedClient, entityId: string): Promise<number> {
  const [bloc] = await listBlocksByTypeForEntities(supabase, [entityId], "character");
  const parsed = bloc ? zClassLevels.safeParse(bloc.data) : null;
  return Math.max(1, parsed?.success ? parsed.data.classes.reduce((s, c) => s + c.level, 0) : 1);
}

async function ecrireEvenement(supabase: TypedClient, params: { sessionId: string; callerId: string; actor: "system" | "player"; payload: Record<string, unknown> }): Promise<string> {
  const event = await insertSessionEvent(supabase, {
    sessionId: params.sessionId,
    seq: await nextEventSeq(supabase, params.sessionId),
    kind: "world_update",
    actor: params.actor,
    actorUserId: params.callerId,
    payload: { __v: 1, ...params.payload } as unknown as Json,
  });
  return event.id;
}

/**
 * La narration a fait confier une tâche par un PNJ présent : le moteur la
 * valide (donneur présent, étapes, pas de doublon dans le wiki), crée la
 * page d'une quête inventée, puis pose la carte de l'offre dans le fil.
 * Une esquisse qui confie une quête s'ancre d'abord : une quête a besoin
 * d'un donneur qui existe dans le wiki.
 *
 * Coût (docs/QUOTAS.md) : seulement quand la narration propose une quête.
 * La campagne, la scène, les quêtes du monde (une requête), le niveau du
 * personnage ; pour une quête inventée, une fiche, un bloc et sa donnée,
 * une proposition et une découverte ; un événement de journal.
 */
export async function offrirQuete(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; sessionId: string; sessionEventId: string; callerId: string; playerEntityId: string; offre: OffreDeQuete }
): Promise<OffrirQueteResultat> {
  if (!(await estLeMjDeLaPartie(supabase, params.campaignId, params.callerId))) return { ok: false, raison: "interdit" };
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene) return { ok: false, raison: "sans_scene" };
  const presentIds = [...presentsIci(scene).map((p) => p.entityId), ...esquissesIci(scene).map((s) => s.id)];

  if (params.offre.kind === "existante") {
    const bloc = await getBlockById(supabase, params.offre.blockId);
    const data = bloc?.block_type === "quest" ? zQuestBlockData.safeParse(bloc.data) : null;
    if (!bloc || !data?.success) return { ok: false, raison: "introuvable" };
    const valide = validerOffreExistante(data.data, presentIds);
    if (!valide.ok) return valide;
    // Déjà sur une carte qui attend sa réponse : le modèle la repropose, on ne pose pas une seconde carte.
    if (offresEnAttente(journal(await listSessionEvents(supabase, params.sessionId))).some((o) => o.blockId === bloc.id)) return { ok: false, raison: "deja_proposee" };
    const title = (bloc.display as { label?: string } | null)?.label ?? "";
    await poserLaCarte(supabase, { ...params, blockId: bloc.id, entityId: bloc.entity_id, title, data: data.data });
    return { ok: true, blockId: bloc.id, title };
  }

  const proposee = params.offre.quete;
  const quetesDuMonde = await listBlocksOfTypeForWorld(supabase, params.worldId, "quest");
  const titresConnus = quetesDuMonde.map((q) => (q.display as { label?: string } | null)?.label ?? q.entity_name);
  const valide = validerNouvelleQuete(proposee, { presentIds, titresConnus });
  if (!valide.ok) return valide;

  let giverId = proposee.giverId;
  if (!UUID.test(giverId)) {
    const ancree = await promoteSketch(supabase, { campaignId: params.campaignId, worldId: params.worldId, sessionId: params.sessionId, sketchId: giverId, callerId: params.callerId });
    if (!ancree.ok) return { ok: false, raison: "donneur_non_ancre" };
    giverId = ancree.entity.id;
  }

  const rewards = recompensesSelonEnjeu(proposee.stakes, await niveauDuPersonnage(supabase, params.playerEntityId));
  const data = construireQueteProposee(valide, { giverId, rewards, newId: () => crypto.randomUUID() });
  const entity = await createEntity(supabase, { worldId: params.worldId, createdBy: params.callerId, name: valide.title, entityKind: "quest", aliases: [] });
  const cree = await createBlock(supabase, { entityId: entity.id, blockType: "quest", label: valide.title, visibilityLevel: "public", visibilityScopeId: null, createdBy: params.callerId });
  if (!cree.ok) return { ok: false, raison: "interdit" };
  const ecrit = await updateBlockContent(supabase, {
    id: cree.block.id,
    expectedVersion: cree.block.version,
    display: cree.block.display as unknown as Json,
    data,
    visibilityLevel: "public",
    visibilityScopeId: null,
    changedBy: params.callerId,
    changeSource: "ai",
  });
  if (!ecrit.ok) return { ok: false, raison: "interdit" };
  // Règle 9 : la page est née d'une proposition de l'IA, appliquée d'office par le moteur ; l'annulation du tour la retrouve par l'événement.
  await insertAiProposal(supabase, {
    worldId: params.worldId,
    campaignId: params.campaignId,
    sessionEventId: params.sessionEventId,
    kind: "create_entity",
    targetEntityId: entity.id,
    payload: { new_quest: { title: valide.title, objectives: valide.objectives, stakes: proposee.stakes, giver_id: giverId } } as unknown as Json,
    status: "applied",
    autoApplied: true,
    appliedAt: new Date().toISOString(),
  });
  await poserLaCarte(supabase, { ...params, blockId: cree.block.id, entityId: entity.id, title: valide.title, data });
  return { ok: true, blockId: cree.block.id, title: valide.title };
}

/** La carte de l'offre dans le fil : ce que la personne qui joue lit avant de répondre. La quête entre au Wiki, elle en a entendu parler. */
async function poserLaCarte(
  supabase: TypedClient,
  params: { campaignId: string; sessionId: string; sessionEventId: string; callerId: string; blockId: string; entityId: string; title: string; data: QuestBlockData }
): Promise<void> {
  const giverId = params.data.giver?.kind === "entity" ? params.data.giver.id : null;
  const [giver] = giverId ? await listEntitiesByIds(supabase, [giverId]) : [];
  const recompenses = params.data.rewards.map((r) => r.text).filter((t) => t.trim() !== "");
  await ecrireEvenement(supabase, {
    sessionId: params.sessionId,
    callerId: params.callerId,
    actor: "system",
    payload: {
      quest_offer: {
        block_id: params.blockId,
        entity_id: params.entityId,
        title: params.title,
        giver_name: giver?.name ?? null,
        objectives: params.data.objectives.map((o) => o.text),
        reward_text: recompenses.length > 0 ? recompenses.join(" · ") : null,
      },
    },
  });
  await discoverEntity(supabase, { campaignId: params.campaignId, userId: params.callerId, entityId: params.entityId, level: "known", sourceEventId: params.sessionEventId });
}

export type ReponseResultat = { ok: true; fait: string } | { ok: false; raison: "interdit" | "aucune_offre" | "pas_en_attente" | "conflit" };

/**
 * La personne qui joue répond à une offre : par le bouton de la carte
 * (`blockId` donné) ou par une phrase (« j'accepte » : la dernière offre
 * en attente). Appelé APRÈS que le tour a écrit son premier événement :
 * le changement entre dans ce tour, et « Annuler ce tour » le défait.
 * Rend le fait que la narration reçoit.
 *
 * Coût : la campagne, le journal de la séance, le bloc ; une écriture du
 * bloc pour une acceptation ; un événement.
 */
export async function repondreAOffreDeQuete(
  supabase: TypedClient,
  params: { campaignId: string; sessionId: string; callerId: string; decision: "accept" | "refuse"; blockId: string | null }
): Promise<ReponseResultat> {
  if (!(await estLeMjDeLaPartie(supabase, params.campaignId, params.callerId))) return { ok: false, raison: "interdit" };
  const enAttente = offresEnAttente(journal(await listSessionEvents(supabase, params.sessionId)));
  const offre = params.blockId ? enAttente.find((o) => o.blockId === params.blockId) : enAttente.at(-1);
  if (!offre) return { ok: false, raison: "aucune_offre" };

  const bloc = await getBlockById(supabase, offre.blockId);
  const avant = bloc?.block_type === "quest" ? zQuestBlockData.safeParse(bloc.data) : null;
  if (!bloc || !avant?.success) return { ok: false, raison: "aucune_offre" };
  const reponse = repondreALOffre(avant.data, params.decision);
  if (!reponse.ok) return reponse;

  if (params.decision === "accept") {
    const ecrit = await updateBlockContent(supabase, {
      id: bloc.id,
      expectedVersion: bloc.version,
      display: bloc.display,
      data: reponse.data,
      visibilityLevel: bloc.visibility_level,
      visibilityScopeId: bloc.visibility_scope_id,
      changedBy: params.callerId,
    });
    if (!ecrit.ok) return { ok: false, raison: ecrit.reason === "forbidden" ? "interdit" : "conflit" };
  }

  const title = offre.title || ((bloc.display as { label?: string } | null)?.label ?? "");
  const acceptee = params.decision === "accept";
  await ecrireEvenement(supabase, {
    sessionId: params.sessionId,
    callerId: params.callerId,
    actor: "player",
    payload: {
      note: acceptee ? `Quête acceptée : ${title}` : `Quête refusée : ${title}`,
      quest_change: { block_id: bloc.id, entity_id: bloc.entity_id, title, from: avant.data.state, to: reponse.data.state, decision: acceptee ? "accepted" : "refused" },
      ...(acceptee ? { quest_before: { block_id: bloc.id, data: avant.data } } : {}),
    },
  });
  return { ok: true, fait: acceptee ? `Le personnage accepte la quête « ${title} ».` : `Le personnage refuse la quête « ${title} ».` };
}

/** Y a-t-il une offre en attente ? Lu seulement quand la phrase ressemble à une réponse : une lecture du journal. */
export async function aUneOffreEnAttente(supabase: TypedClient, sessionId: string): Promise<boolean> {
  return offresEnAttente(journal(await listSessionEvents(supabase, sessionId))).length > 0;
}

/**
 * V3.2-94 — « Annuler ce tour » remet les quêtes que le tour a changées
 * telles qu'elles étaient (relevé `quest_before`). Rend le nombre de blocs
 * réécrits ; un relevé illisible est signalé et laissé.
 */
export async function restaurerQuetes(supabase: TypedClient, params: { avant: { block_id: string; data: unknown }[]; callerId: string }): Promise<number> {
  let n = 0;
  for (const r of params.avant) {
    const data = zQuestBlockData.safeParse(r.data);
    const bloc = await getBlockById(supabase, r.block_id);
    if (!data.success || !bloc) {
      console.error("Quête relevée illisible ou disparue, non restaurée", r.block_id);
      continue;
    }
    const ecrit = await updateBlockContent(supabase, {
      id: bloc.id,
      expectedVersion: bloc.version,
      display: bloc.display,
      data: data.data,
      visibilityLevel: bloc.visibility_level,
      visibilityScopeId: bloc.visibility_scope_id,
      changedBy: params.callerId,
    });
    if (ecrit.ok) n += 1;
    else console.error("Quête non restaurée à l'annulation", r.block_id, ecrit.reason);
  }
  return n;
}
