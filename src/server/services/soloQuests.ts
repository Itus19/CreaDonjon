import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, Json } from "@/src/types/database";
import { zQuestBlockData, type QuestBlockData } from "@/src/core/schemas/blocks/quest";
import {
  abandonnerQuete,
  cocherEtape,
  echecDeLaQuete,
  objetsPresentsDansLeSac,
  queteVisee,
  recompensesARemettre,
  remiseDesRecompenses,
  verifierEtape,
  construireQueteProposee,
  offresEnAttente,
  recompensesSelonEnjeu,
  repondreALOffre,
  validerNouvelleQuete,
  validerOffreExistante,
  validerAnnonce,
  type AnnonceProposee,
  type NouvelleQueteProposee,
  type QuestStakes,
  type ContexteDEtape,
  type RefusDEtape,
  type RefusDeQuete,
} from "@/src/core/rules/soloQuests";
import { presentsIci, esquissesIci } from "@/src/core/rules/scenePresence";
import { villeDeLaScene } from "@/src/core/rules/scene";
import {
  budgetDuDonneur,
  cadeauDeReconnaissance,
  ddDeNegociation,
  dejaNegociee,
  issueDeNegociation,
  lireBudget,
  recompenseConvenue,
  sommeConvenue,
  texteDesRecompenses,
} from "@/src/core/rules/questReward";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { normalizeForMatching } from "@/src/core/linker/normalize";
import { bandTierFor, type BandTier } from "@/src/core/psyche/bands";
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
import { applyTrade, readInventorySnapshot } from "@/src/server/services/inventoryActions";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { DEFAULT_NPC_WEALTH } from "@/src/server/services/npcSheet";
import { getCurrentAttitude } from "@/src/server/services/psyche";

type TypedClient = SupabaseClient<Database>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const zClassLevels = z.object({ classes: z.array(z.object({ level: z.number().int().min(0) })) });

/**
 * V3.2-94 (ADR 0128) — Les quêtes du solo, côté serveur : la narration en
 * propose une, la personne qui joue l'accepte ou la refuse. Les décisions
 * vivent dans `src/core/rules/soloQuests.ts` ; ici on lit et on écrit.
 *
 * Tout ce qui change passe par le journal du tour en cours, pour que
 * « Annuler ce tour » le défasse : la page d'une quête inventée naît d'une
 * proposition `create_entity` appliquée d'office (mise à la corbeille par
 * l'annulation), la carte est un événement du tour, et une réponse relève
 * le bloc d'avant (`quest_before`), que l'annulation remet.
 */

export type OffreDeQuete = { kind: "nouvelle"; quete: NouvelleQueteProposee } | { kind: "annonce"; quete: AnnonceProposee } | { kind: "existante"; blockId: string };

/** V3.2-116 — la graine d'une quête dans une partie : son titre (unique dans le monde, `deja_connue`). Même quête, même budget. */
const graineDeQuete = (campaignId: string, title: string) => deriveSeed(0, campaignId, normalizeForMatching(title.trim()));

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
    // Une quête du wiki ne dit pas son enjeu : sérieux par défaut. Sa somme écrite au bloc reste la promesse de départ.
    const budget = budgetDuDonneur({ seed: graineDeQuete(params.campaignId, title), stakes: "serieux", wealth: scene.life?.settlement.wealth ?? DEFAULT_NPC_WEALTH });
    await poserLaCarte(supabase, { ...params, blockId: bloc.id, entityId: bloc.entity_id, title, data: data.data, budget, stakes: "serieux" });
    return { ok: true, blockId: bloc.id, title };
  }

  const proposee = params.offre.quete;
  const quetesDuMonde = await listBlocksOfTypeForWorld(supabase, params.worldId, "quest");
  const titresConnus = quetesDuMonde.map((q) => (q.display as { label?: string } | null)?.label ?? q.entity_name);
  const valide = params.offre.kind === "nouvelle" ? validerNouvelleQuete(params.offre.quete, { presentIds, titresConnus }) : validerAnnonce(proposee, { titresConnus });
  if (!valide.ok) return valide;

  let giverId: string | null = null;
  if (params.offre.kind === "nouvelle") {
    giverId = params.offre.quete.giverId;
    if (!UUID.test(giverId)) {
      const ancree = await promoteSketch(supabase, { campaignId: params.campaignId, worldId: params.worldId, sessionId: params.sessionId, sketchId: giverId, callerId: params.callerId });
      if (!ancree.ok) return { ok: false, raison: "donneur_non_ancre" };
      giverId = ancree.entity.id;
    }
  }

  // V3.2-116 : le budget du donneur, tiré une fois. Une annonce affiche sa somme ; un donneur la garde secrète, à négocier.
  const budget = budgetDuDonneur({ seed: graineDeQuete(params.campaignId, valide.title), stakes: proposee.stakes, wealth: scene.life?.settlement.wealth ?? DEFAULT_NPC_WEALTH });
  const xp = recompensesSelonEnjeu(proposee.stakes, await niveauDuPersonnage(supabase, params.playerEntityId));
  const brute = construireQueteProposee(valide, { giverId, rewards: xp, newId: () => crypto.randomUUID() });
  const data = params.offre.kind === "annonce" ? recompenseConvenue(brute, budget) : brute;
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
    payload: { [params.offre.kind === "annonce" ? "notice_quest" : "new_quest"]: { title: valide.title, objectives: valide.objectives, stakes: proposee.stakes, giver_id: giverId } } as unknown as Json,
    status: "applied",
    autoApplied: true,
    appliedAt: new Date().toISOString(),
  });
  await poserLaCarte(supabase, { ...params, blockId: cree.block.id, entityId: entity.id, title: valide.title, data, budget, stakes: proposee.stakes });
  return { ok: true, blockId: cree.block.id, title: valide.title };
}

/** La carte de l'offre dans le fil : ce que la personne qui joue lit avant de répondre. La quête entre au Wiki, elle en a entendu parler. */
async function poserLaCarte(
  supabase: TypedClient,
  params: { campaignId: string; sessionId: string; sessionEventId: string; callerId: string; blockId: string; entityId: string; title: string; data: QuestBlockData; budget: number; stakes: QuestStakes }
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
        // V3.2-116 — secret du MJ : ce que le donneur peut payer. Le fil ne le lit jamais (`mapQuestOffer`).
        budget_po: params.budget,
        stakes: params.stakes,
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

// ——— V3.2-95 : la quête avance avec l'histoire ———

type BlocDeQuete = NonNullable<Awaited<ReturnType<typeof getBlockById>>>;

async function lireQuete(supabase: TypedClient, blockId: string): Promise<{ bloc: BlocDeQuete; data: QuestBlockData } | null> {
  const bloc = await getBlockById(supabase, blockId);
  const data = bloc?.block_type === "quest" ? zQuestBlockData.safeParse(bloc.data) : null;
  return bloc && data?.success ? { bloc, data: data.data } : null;
}

/** Les quêtes en cours du monde, en une requête. */
async function quetesEnCours(supabase: TypedClient, worldId: string) {
  return (await listBlocksOfTypeForWorld(supabase, worldId, "quest")).flatMap((bloc) => {
    const data = zQuestBlockData.safeParse(bloc.data);
    return data.success && data.data.state === "in_progress" ? [{ bloc, data: data.data }] : [];
  });
}

const titreDe = (bloc: BlocDeQuete) => (bloc.display as { label?: string } | null)?.label ?? "";

/** Écrit le nouvel état du bloc, puis l'événement qui le dit, avec le bloc d'avant pour « Annuler ce tour ». */
async function changerLaQuete(
  supabase: TypedClient,
  params: { sessionId: string; callerId: string; actor: "system" | "player"; bloc: BlocDeQuete; avant: QuestBlockData; apres: QuestBlockData; note: string; detail?: Record<string, unknown> }
): Promise<boolean> {
  const ecrit = await updateBlockContent(supabase, {
    id: params.bloc.id,
    expectedVersion: params.bloc.version,
    display: params.bloc.display,
    data: params.apres,
    visibilityLevel: params.bloc.visibility_level,
    visibilityScopeId: params.bloc.visibility_scope_id,
    changedBy: params.callerId,
  });
  if (!ecrit.ok) return false;
  await ecrireEvenement(supabase, {
    sessionId: params.sessionId,
    callerId: params.callerId,
    actor: params.actor,
    payload: {
      note: params.note,
      quest_change: { block_id: params.bloc.id, entity_id: params.bloc.entity_id, title: titreDe(params.bloc), from: params.avant.state, to: params.apres.state, ...params.detail },
      quest_before: { block_id: params.bloc.id, data: params.avant },
    },
  });
  return true;
}

/** Ce que le moteur doit savoir pour vérifier CETTE étape, et seulement cela : une lecture selon le genre de vérification. */
async function contexteDeLEtape(supabase: TypedClient, params: { campaignId: string; playerEntityId: string; check: QuestBlockData["objectives"][number]["check"] }): Promise<ContexteDEtape> {
  const vide: ContexteDEtape = { objets: [], morts: new Set(), lieux: [] };
  const c = params.check;
  if (!c) return vide;
  if (c.kind === "have_item") {
    const sac = await readInventorySnapshot(supabase, params.playerEntityId);
    const fiches = (sac?.items ?? []).flatMap((i) => ("ref" in i && i.ref.kind === "entity" ? [i.ref.id] : []));
    const noms = new Map((fiches.length > 0 ? await listEntitiesByIds(supabase, fiches) : []).map((e) => [e.id, e.name]));
    return { ...vide, objets: objetsPresentsDansLeSac(sac, noms) };
  }
  if (c.kind === "npc_dead") {
    // Trois échecs aux jets contre la mort : mort (règles 2024, `deathSaves.ts`).
    const etat = await getEntityRuntimeState(supabase, c.entity_id, params.campaignId);
    return { ...vide, morts: etat.death_saves.fail >= 3 ? new Set([c.entity_id]) : new Set() };
  }
  // Le lieu de la scène. Un lieu qui en contient d'autres (la ville du quartier) n'est pas déduit : l'étape vise le lieu exact.
  const scene = await getSceneState(supabase, params.campaignId);
  return { ...vide, lieux: scene ? [scene.locationId] : [] };
}

/** Remet ce que la réussite rapporte : l'XP à l'état de jeu, les pièces et objets au sac. Rend le texte de ce qui a été remis. */
async function remettreLesRecompenses(supabase: TypedClient, params: { campaignId: string; sessionId: string; callerId: string; playerEntityId: string; data: QuestBlockData; title: string }): Promise<string[]> {
  const { xp, receive } = remiseDesRecompenses(recompensesARemettre(params.data));
  const remis: string[] = [];
  if (xp > 0) {
    const etat = await getEntityRuntimeState(supabase, params.playerEntityId, params.campaignId);
    await applyRuntimeStateChange(supabase, {
      entityId: params.playerEntityId,
      campaignId: params.campaignId,
      patch: { xp: etat.xp + xp },
      note: `Récompense de la quête « ${params.title} » : ${xp} XP`,
      sessionId: params.sessionId,
      actor: "system",
      actorUserId: null,
    });
    remis.push(`${xp} XP`);
  }
  if (receive.length > 0) {
    const system = await readCurrencySystemForEntity(supabase, { entityId: params.playerEntityId, campaignId: params.campaignId });
    // V4-196 (G3) : un objet reçu en récompense garde d'où il vient (l'objet lié d'une Téléportation).
    const scene = await getSceneState(supabase, params.campaignId);
    const provenance = scene?.time ? { locationId: scene.locationId, siteId: villeDeLaScene(scene), jour: scene.time.day } : undefined;
    const recu = await applyTrade(supabase, { entityId: params.playerEntityId, trade: { give: [], receive }, actorUserId: params.callerId, system, ...(provenance ? { provenance } : {}) });
    if ("error" in recu || "missing" in recu) console.error("Récompense matérielle de quête non remise", params.title, "error" in recu ? recu.error : "échange court");
    else remis.push(...params.data.rewards.filter((r) => r.grant && r.grant.kind !== "xp").map((r) => r.text));
  }
  return remis;
}

export type EtapeResultat = { ok: true; fait: string; reussie: boolean } | { ok: false; raison: RefusDEtape | "interdit" | "introuvable" | "pas_en_cours" | "etape_inconnue" | "conflit" };

/**
 * V3.2-95 — la narration dit une étape accomplie (`quest_step`) : le moteur
 * vérifie ce qu'il peut (l'objet est-il dans le sac ? le PNJ est-il mort ?
 * est-on au lieu ?) et refuse ce qui est faux. La dernière étape fait
 * réussir la quête et remet la récompense, une seule fois : seule une quête
 * en cours se coche, et une quête réussie ne l'est plus. Un tour rejoué
 * (« raconter autrement ») n'appelle pas cette fonction.
 *
 * Coût : seulement quand la narration coche une étape. La campagne, le
 * bloc, une lecture selon la vérification ; une écriture du bloc, un
 * événement ; à la réussite, l'état de jeu et le sac.
 */
export async function cocherEtapeDeQuete(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; sessionId: string; callerId: string; playerEntityId: string; blockId: string; objectiveId: string }
): Promise<EtapeResultat> {
  if (!(await estLeMjDeLaPartie(supabase, params.campaignId, params.callerId))) return { ok: false, raison: "interdit" };
  const quete = await lireQuete(supabase, params.blockId);
  if (!quete) return { ok: false, raison: "introuvable" };
  const etape = quete.data.objectives.find((o) => o.id === params.objectiveId);
  if (!etape) return { ok: false, raison: "etape_inconnue" };
  if (quete.data.state !== "in_progress") return { ok: false, raison: "pas_en_cours" };

  const verifiee = verifierEtape(etape, await contexteDeLEtape(supabase, { campaignId: params.campaignId, playerEntityId: params.playerEntityId, check: etape.check }));
  if (!verifiee.ok) return verifiee;
  const cochee = cocherEtape(quete.data, etape.id);
  if (!cochee.ok) return cochee;

  const title = titreDe(quete.bloc);
  const ecrit = await changerLaQuete(supabase, {
    sessionId: params.sessionId,
    callerId: params.callerId,
    actor: "system",
    bloc: quete.bloc,
    avant: quete.data,
    apres: cochee.data,
    note: cochee.reussie ? `Quête réussie : ${title}` : `Étape accomplie : ${etape.text} (${title})`,
    detail: { objective_id: etape.id },
  });
  if (!ecrit) return { ok: false, raison: "conflit" };
  if (!cochee.reussie) return { ok: true, fait: `Étape accomplie de la quête « ${title} » : ${etape.text}.`, reussie: false };

  const remis = await remettreLesRecompenses(supabase, { ...params, data: cochee.data, title });
  const cadeau = await offrirUnCadeau(supabase, { ...params, data: cochee.data, title });
  if (cadeau) remis.push(cadeau);
  return { ok: true, fait: `La quête « ${title} » est réussie.${remis.length > 0 ? ` Récompense : ${remis.join(", ")}.` : ""}`, reussie: true };
}

/**
 * V3.2-95 — « j'abandonne la quête » : la quête nommée, ou la seule en
 * cours, passe abandonnée. Plusieurs en cours et aucune nommée : rien, le
 * moteur ne devine pas. Appelé après le premier événement du tour.
 *
 * Coût : seulement quand la phrase dit un abandon. La campagne, les quêtes
 * du monde (une requête), une écriture et un événement.
 */
export async function abandonnerQueteParLaPhrase(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; sessionId: string; callerId: string; phrase: string }
): Promise<{ ok: true; fait: string } | { ok: false; raison: "interdit" | "aucune_visee" | "conflit" }> {
  if (!(await estLeMjDeLaPartie(supabase, params.campaignId, params.callerId))) return { ok: false, raison: "interdit" };
  const enCours = await quetesEnCours(supabase, params.worldId);
  const blockId = queteVisee(
    params.phrase,
    enCours.map((q) => ({ blockId: q.bloc.id, title: titreDe(q.bloc) || q.bloc.entity_name }))
  );
  const quete = enCours.find((q) => q.bloc.id === blockId);
  const abandon = quete ? abandonnerQuete(quete.data) : null;
  if (!quete || !abandon?.ok) return { ok: false, raison: "aucune_visee" };
  const title = titreDe(quete.bloc);
  const ecrit = await changerLaQuete(supabase, { sessionId: params.sessionId, callerId: params.callerId, actor: "player", bloc: quete.bloc, avant: quete.data, apres: abandon.data, note: `Quête abandonnée : ${title}` });
  return ecrit ? { ok: true, fait: `Le personnage abandonne la quête « ${title} ».` } : { ok: false, raison: "conflit" };
}

/**
 * V3.2-95 — le moteur constate les échecs, au début de chaque tour : une
 * quête en cours dont le donneur est mort, ou dont le délai est passé,
 * échoue. Rend les faits que la narration reçoit.
 *
 * Coût, à chaque tour : les quêtes du monde (une requête). Seulement s'il
 * y en a en cours : la scène (l'heure), et l'état de jeu de chaque donneur.
 */
export async function constaterLesEchecs(supabase: TypedClient, params: { worldId: string; campaignId: string; sessionId: string; callerId: string }): Promise<string[]> {
  const enCours = await quetesEnCours(supabase, params.worldId);
  if (enCours.length === 0) return [];
  const scene = await getSceneState(supabase, params.campaignId);
  const maintenant = scene?.time ?? null;
  const faits: string[] = [];
  for (const quete of enCours) {
    const giverId = quete.data.giver?.kind === "entity" ? quete.data.giver.id : null;
    const donneurMort = giverId ? (await getEntityRuntimeState(supabase, giverId, params.campaignId)).death_saves.fail >= 3 : false;
    const raison = maintenant ? echecDeLaQuete(quete.data, { donneurMort, maintenant }) : donneurMort ? "donneur_mort" : null;
    if (!raison) continue;
    const title = titreDe(quete.bloc);
    const ecrit = await changerLaQuete(supabase, {
      sessionId: params.sessionId,
      callerId: params.callerId,
      actor: "system",
      bloc: quete.bloc,
      avant: quete.data,
      apres: { ...quete.data, state: "failed" },
      note: `Quête échouée : ${title}`,
      detail: { reason: raison },
    });
    if (ecrit) faits.push(raison === "donneur_mort" ? `La quête « ${title} » échoue : la personne qui l'avait confiée est morte.` : `La quête « ${title} » échoue : le délai est passé.`);
    else console.error("Échec de quête non écrit (conflit)", quete.bloc.id);
  }
  return faits;
}

// ——— V3.2-116 : la récompense se négocie ———

const AXE_AMITIE = "friendship_hostility" as const;

/** L'attitude du donneur envers le personnage, en bande (`null` : aucune suivie). */
async function attitudeEnvers(supabase: TypedClient, worldId: string, giverId: string, pcId: string): Promise<BandTier | null> {
  const { axes } = await getCurrentAttitude(supabase, worldId, giverId, pcId);
  const valeur = axes[AXE_AMITIE];
  return valeur === undefined ? null : bandTierFor(valeur);
}

/**
 * Sans somme convenue, à la réussite : un donneur très reconnaissant donne
 * une part de son budget ; les autres remercient. Rend le texte du cadeau,
 * ou `null`. Coût : le journal et l'attitude, seulement à la réussite d'une
 * quête confiée sans accord sur l'or.
 */
async function offrirUnCadeau(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; sessionId: string; callerId: string; playerEntityId: string; blockId: string; data: QuestBlockData; title: string }
): Promise<string | null> {
  const giverId = params.data.giver?.kind === "entity" ? params.data.giver.id : null;
  if (!giverId || sommeConvenue(params.data) !== null) return null;
  const tire = lireBudget(journal(await listSessionEvents(supabase, params.sessionId)), params.blockId);
  if (!tire) return null;
  const montant = cadeauDeReconnaissance({ budget: tire.budget, attitude: await attitudeEnvers(supabase, params.worldId, giverId, params.playerEntityId), seed: graineDeQuete(params.campaignId, params.title) });
  if (montant === null) return null;
  const system = await readCurrencySystemForEntity(supabase, { entityId: params.playerEntityId, campaignId: params.campaignId });
  const recu = await applyTrade(supabase, { entityId: params.playerEntityId, trade: { give: [], receive: [{ kind: "coins", coin: "gp", amount: montant }] }, actorUserId: params.callerId, system });
  if ("error" in recu || "missing" in recu) {
    console.error("Cadeau de reconnaissance non remis", params.title, "error" in recu ? recu.error : "échange court");
    return null;
  }
  return `${montant} po offertes en remerciement`;
}

interface CibleDeNegociation {
  bloc: BlocDeQuete;
  data: QuestBlockData;
  giverId: string;
  budget: number;
  stakes: QuestStakes;
}

/**
 * La quête dont on parle d'argent : la dernière offre en attente, sinon une
 * quête en cours, dont le donneur est là, que l'on n'a pas déjà négociée,
 * et dont le budget a été tiré à l'offre. Une annonce n'a pas de donneur :
 * sa somme est affichée, elle ne se négocie pas.
 */
async function trouverNegociation(supabase: TypedClient, params: { worldId: string; campaignId: string; sessionId: string }): Promise<CibleDeNegociation | null> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene) return null;
  const presents = new Set(presentsIci(scene).map((p) => p.entityId));
  const events = journal(await listSessionEvents(supabase, params.sessionId));
  const retenir = (bloc: CibleDeNegociation["bloc"], data: QuestBlockData): CibleDeNegociation | null => {
    const giverId = data.giver?.kind === "entity" ? data.giver.id : null;
    if (!giverId || !presents.has(giverId) || dejaNegociee(events, bloc.id)) return null;
    const tire = lireBudget(events, bloc.id);
    return tire ? { bloc, data, giverId, ...tire } : null;
  };
  for (const offre of [...offresEnAttente(events)].reverse()) {
    const quete = await lireQuete(supabase, offre.blockId);
    const cible = quete && quete.data.state === "not_started" ? retenir(quete.bloc, quete.data) : null;
    if (cible) return cible;
  }
  for (const quete of await quetesEnCours(supabase, params.worldId)) {
    const cible = retenir(quete.bloc, quete.data);
    if (cible) return cible;
  }
  return null;
}

/**
 * « Je veux 50 po » : y a-t-il une quête à négocier ? Rend le DD que le
 * moteur fixe ; la route pose alors le jet (Persuasion ou Intimidation,
 * lu dans la phrase). `null` : la phrase suit son chemin ordinaire.
 *
 * Coût : seulement quand la phrase parle d'argent. La scène, le journal,
 * le bloc de l'offre en attente, ou les quêtes du monde (une requête).
 */
export async function ddPourNegocier(supabase: TypedClient, params: { worldId: string; campaignId: string; sessionId: string }): Promise<number | null> {
  const cible = await trouverNegociation(supabase, params);
  return cible ? ddDeNegociation(cible.stakes) : null;
}

export type NegociationResultat = { ok: true; fait: string } | { ok: false; raison: "interdit" | "rien_a_negocier" | "conflit" };

/**
 * Le jet de négociation est lancé : sa marge (total moins DD) dévoile une
 * part du budget, et la somme convenue s'inscrit sur la quête et sur la
 * carte. Un échec garde l'offre ; un échec lourd vexe un donneur qui n'est
 * pas amical, qui retire la somme. Une négociation par quête ; « Annuler ce
 * tour » la défait (`quest_before`) et la rend possible.
 *
 * Coût : la campagne, la scène, le journal, le bloc, l'attitude du donneur,
 * son nom ; une écriture du bloc si la somme change ; un événement.
 */
export async function negocierRecompense(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; sessionId: string; callerId: string; playerEntityId: string; marge: number }
): Promise<NegociationResultat> {
  if (!(await estLeMjDeLaPartie(supabase, params.campaignId, params.callerId))) return { ok: false, raison: "interdit" };
  const cible = await trouverNegociation(supabase, params);
  if (!cible) return { ok: false, raison: "rien_a_negocier" };

  const avant = sommeConvenue(cible.data);
  const issue = issueDeNegociation({ budget: cible.budget, actuelle: avant, marge: params.marge, attitude: await attitudeEnvers(supabase, params.worldId, cible.giverId, params.playerEntityId) });
  const apres = issue.kind === "accord" ? recompenseConvenue(cible.data, issue.montant) : issue.kind === "vexe" ? recompenseConvenue(cible.data, null) : cible.data;
  const change = issue.kind !== "maintenue" && sommeConvenue(apres) !== avant;

  if (change) {
    const ecrit = await updateBlockContent(supabase, {
      id: cible.bloc.id,
      expectedVersion: cible.bloc.version,
      display: cible.bloc.display,
      data: apres,
      visibilityLevel: cible.bloc.visibility_level,
      visibilityScopeId: cible.bloc.visibility_scope_id,
      changedBy: params.callerId,
    });
    if (!ecrit.ok) return { ok: false, raison: "conflit" };
  }

  const title = titreDe(cible.bloc);
  const [giver] = await listEntitiesByIds(supabase, [cible.giverId]);
  const nom = giver?.name ?? "Le donneur";
  const montant = issue.kind === "accord" ? issue.montant : null;
  const note =
    issue.kind === "accord" ? `Récompense convenue : ${issue.montant} po (${title})` : issue.kind === "vexe" ? `Récompense retirée : ${title}` : `Négociation sans effet : ${title}`;
  await ecrireEvenement(supabase, {
    sessionId: params.sessionId,
    callerId: params.callerId,
    actor: "system",
    payload: {
      note,
      quest_negotiation: { block_id: cible.bloc.id, outcome: issue.kind, amount: montant, reward_text: texteDesRecompenses(apres) },
      ...(change ? { quest_before: { block_id: cible.bloc.id, data: cible.data } } : {}),
    },
  });
  const fait =
    issue.kind === "accord"
      ? `${nom} accepte de payer ${issue.montant} po pour la quête « ${title} ».`
      : issue.kind === "vexe"
        ? `${nom} se vexe de la demande et ne promet plus rien pour la quête « ${title} ».`
        : avant !== null
          ? `${nom} ne cède rien : la récompense de la quête « ${title} » reste de ${avant} po.`
          : `${nom} ne promet aucune somme pour la quête « ${title} ».`;
  return { ok: true, fait };
}
