import "server-only";
import { COIN_VALUE_CP } from "@/src/core/rules/currency";
import { splitCp } from "@/src/core/rules/tradeIntent";
import { afficheDeLaQuete, afficheDeLOffre, echeanceDe, suiteAuRegistre, type AfficheAuJournal } from "@/src/core/rules/registreDeGuilde";
import { RANGS, type Rang } from "@/src/core/rules/rangs";
import { partagerAvecLesSiens } from "@/src/server/services/partageDeCompagnie";
import { GUILDE_FR, nomDuRang } from "@/src/i18n/tableauFr";
import { formatCpFr } from "@/src/i18n/fr";
import { phraseDeLaPromesse } from "@/src/i18n/maisonFr";
import { lireLaBourseDuDonneur, payerOuDevoir } from "@/src/server/services/recompenseDue";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { ref } from "@/src/core/plume/fait";
import { dire } from "@/src/server/services/recueilDesFaits";
import type { Database, Json } from "@/src/types/database";
import type { ObjetFait } from "@/src/core/butin/recette";
import { zQuestBlockData, type QuestBlockData } from "@/src/core/schemas/blocks/quest";
import {
  abandonnerQuete,
  cocherEtapes,
  echecDeLaQuete,
  queteVisee,
  recompensesARemettre,
  remiseDesRecompenses,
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
import { joueCeSolo } from "@/src/server/services/quiJoue";
import { getBlockById, listBlocksByTypeForEntities, listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { insertAiProposal } from "@/src/server/repos/aiProposals";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { insertSessionEvent, listJournalDesQuetes, nextEventSeq } from "@/src/server/repos/sessions";
import { createBlock, updateBlockContent } from "@/src/server/services/blocks";
import { createEntity } from "@/src/server/services/entities";
import { discoverEntity } from "@/src/server/services/discoveries";
import { promoteSketch } from "@/src/server/services/sceneSketches";
import { applyTrade, readInventorySnapshot } from "@/src/server/services/inventoryActions";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { DEFAULT_NPC_WEALTH } from "@/src/server/services/npcSheet";
import { lireLesReglagesDuMonde } from "@/src/server/services/reglagesDuMonde";
import { getCurrentAttitude } from "@/src/server/services/psyche";

type TypedClient = SupabaseClient<Database>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const zClassLevels = z.object({ classes: z.array(z.object({ level: z.number().int().min(0) })) });

/**
 * V3.2-94 (ADR 0128) — Les quêtes du solo, côté serveur : le moteur en
 * offre une (V4-24, `quetesDuTour.ts`), la personne qui joue l'accepte ou la refuse. Les décisions
 * vivent dans `src/core/rules/soloQuests.ts` ; ici on lit et on écrit.
 *
 * Tout ce qui change passe par le journal du tour en cours, pour que
 * « Annuler ce tour » le défasse : la page d'une quête neuve naît d'une
 * proposition `create_entity` appliquée d'office (mise à la corbeille par
 * l'annulation), la carte est un événement du tour, et une réponse relève
 * le bloc d'avant (`quest_before`), que l'annulation remet.
 */

export type OffreDeQuete = { kind: "nouvelle"; quete: NouvelleQueteProposee } | { kind: "annonce"; quete: AnnonceProposee } | { kind: "existante"; blockId: string; /** Relue sur un panneau : elle n'a pas de donneur. */ affichee?: true };

/** V3.2-116 — la graine d'une quête dans une partie : son titre (unique dans le monde, `deja_connue`). Même quête, même budget. */
const graineDeQuete = (campaignId: string, title: string) => deriveSeed(0, campaignId, normalizeForMatching(title.trim()));

/** V4-353 — ce que le tableau d'une maison ajoute à une offre : ce qui va au journal, et la somme affichée, en pièces d'or. */
export interface OffreAffichee {
  guilde: AfficheAuJournal;
  primePo: number;
  /** V4-404 — l'objet assemblé promis avec la somme. */
  objet?: { name: string; rule: string; made: ObjetFait };
  /** Ce que la carte dit de la récompense : la somme, le rang, la caution, le délai. */
  surLaCarte: string;
}

export type OffrirQueteResultat = { ok: true; blockId: string; title: string; etapes: string[] } | { ok: false; raison: RefusDeQuete | "interdit" | "sans_scene" | "introuvable" | "donneur_non_ancre" };

export const journal = (rows: Awaited<ReturnType<typeof listJournalDesQuetes>>): JournalEvent[] =>
  rows.map((r) => ({ id: r.id, seq: r.seq, kind: r.kind, actor: r.actor, payload: (r.payload as Record<string, unknown> | null) ?? {} }));

export async function estLeMjDeLaPartie(supabase: TypedClient, campaignId: string, userId: string): Promise<boolean> {
  const campaign = await getCampaignById(supabase, campaignId);
  return campaign !== null && (await joueCeSolo(supabase, campaign, userId));
}

/** Le niveau total du personnage joué, 1 au moins (une fiche sans classe compte niveau 1). */
async function niveauDuPersonnage(supabase: TypedClient, entityId: string): Promise<number> {
  const [bloc] = await listBlocksByTypeForEntities(supabase, [entityId], "character");
  const parsed = bloc ? zClassLevels.safeParse(bloc.data) : null;
  return Math.max(1, parsed?.success ? parsed.data.classes.reduce((s, c) => s + c.level, 0) : 1);
}

export async function ecrireEvenement(supabase: TypedClient, params: { sessionId: string; callerId: string; actor: "system" | "player"; payload: Record<string, unknown> }): Promise<string> {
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
 * Quelqu'un confie une tâche, ou une annonce en promet une : le moteur la
 * valide (donneur présent, étapes, pas de doublon dans le wiki), crée la
 * page d'une quête neuve, puis pose la carte de l'offre dans le fil.
 * Une esquisse qui confie une quête s'ancre d'abord : une quête a besoin
 * d'un donneur qui existe dans le wiki.
 *
 * Coût (docs/QUOTAS.md) : seulement quand une quête s'offre.
 * La campagne, la scène, les quêtes du monde (une requête), le niveau du
 * personnage ; pour une quête neuve, une fiche, un bloc et sa donnée,
 * une proposition et une découverte ; un événement de journal.
 */
export async function offrirQuete(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; sessionId: string; sessionEventId: string; callerId: string; playerEntityId: string; offre: OffreDeQuete; /** Le nom sous lequel le personnage connaît qui la confie ; sinon celui de sa fiche. */ nomDuDonneur?: string; affiche?: OffreAffichee }
): Promise<OffrirQueteResultat> {
  if (!(await estLeMjDeLaPartie(supabase, params.campaignId, params.callerId))) return { ok: false, raison: "interdit" };
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene) return { ok: false, raison: "sans_scene" };
  const presentIds = [...presentsIci(scene).map((p) => p.entityId), ...esquissesIci(scene).map((s) => s.id)];

  if (params.offre.kind === "existante") {
    const bloc = await getBlockById(supabase, params.offre.blockId);
    const data = bloc?.block_type === "quest" ? zQuestBlockData.safeParse(bloc.data) : null;
    if (!bloc || !data?.success) return { ok: false, raison: "introuvable" };
    const valide = validerOffreExistante(data.data, presentIds, params.offre.affichee === true);
    if (!valide.ok) return valide;
    // Déjà sur une carte qui attend sa réponse : on ne pose pas une seconde carte.
    if (offresEnAttente(journal(await listJournalDesQuetes(supabase, params.sessionId))).some((o) => o.blockId === bloc.id)) return { ok: false, raison: "deja_proposee" };
    const title = (bloc.display as { label?: string } | null)?.label ?? "";
    // Une quête du wiki ne dit pas son enjeu : sérieux par défaut. Sa somme écrite au bloc reste la promesse de départ.
    const budget = budgetDuDonneur({ seed: graineDeQuete(params.campaignId, title), stakes: "serieux", wealth: scene.life?.settlement.wealth ?? DEFAULT_NPC_WEALTH });
    await poserLaCarte(supabase, { ...params, blockId: bloc.id, entityId: bloc.entity_id, title, data: data.data, budget, stakes: "serieux" });
    return { ok: true, blockId: bloc.id, title, etapes: data.data.objectives.map((o) => o.text) };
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
      const [esquisse, fiche] = [giverId, ancree.entity.id];
      // Les étapes qui la visaient visent désormais sa fiche.
      valide.objectives = valide.objectives.map((o) => (o.check && "entity_id" in o.check && o.check.entity_id === esquisse ? { ...o, check: { ...o.check, entity_id: fiche } } : o));
      giverId = fiche;
    }
  }

  // V3.2-116 : le budget du donneur, tiré une fois. Une annonce affiche sa somme ; un donneur la garde secrète, à négocier.
  const budget = params.affiche?.primePo ?? budgetDuDonneur({ seed: graineDeQuete(params.campaignId, valide.title), stakes: proposee.stakes, wealth: scene.life?.settlement.wealth ?? DEFAULT_NPC_WEALTH });
  const xp = recompensesSelonEnjeu(proposee.stakes, await niveauDuPersonnage(supabase, params.playerEntityId));
  const brute = construireQueteProposee(valide, { giverId, rewards: xp, newId: () => crypto.randomUUID() });
  const convenue = params.offre.kind === "annonce" ? recompenseConvenue(brute, budget > 0 ? budget : null) : brute;
  const objet = params.affiche?.objet;
  const data: QuestBlockData = objet ? { ...convenue, rewards: [...convenue.rewards, { id: "objet-promis", text: objet.name, grant: { kind: "item", ...objet } }] } : convenue;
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
  });
  if (!ecrit.ok) return { ok: false, raison: "interdit" };
  // V4-24 : le moteur l'a tirée, aucune IA ne l'a écrite. La proposition reste le fil par lequel l'annulation du tour retrouve la page.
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
  return { ok: true, blockId: cree.block.id, title: valide.title, etapes: valide.objectives.map((o) => o.text) };
}

/** La carte de l'offre dans le fil : ce que la personne qui joue lit avant de répondre. La quête entre au Wiki, elle en a entendu parler. */
async function poserLaCarte(
  supabase: TypedClient,
  params: { campaignId: string; sessionId: string; sessionEventId: string; callerId: string; blockId: string; entityId: string; title: string; data: QuestBlockData; budget: number; stakes: QuestStakes; nomDuDonneur?: string; affiche?: OffreAffichee }
): Promise<void> {
  const giverId = params.data.giver?.kind === "entity" ? params.data.giver.id : null;
  const [giver] = giverId && !params.nomDuDonneur ? await listEntitiesByIds(supabase, [giverId]) : [];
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
        giver_name: giverId ? (params.nomDuDonneur ?? giver?.name ?? null) : null,
        objectives: params.data.objectives.map((o) => o.text),
        reward_text: params.affiche ? params.affiche.surLaCarte : recompenses.length > 0 ? recompenses.join(" · ") : null,
        // V3.2-116 — secret du MJ : ce que le donneur peut payer. Le fil ne le lit jamais (`mapQuestOffer`).
        budget_po: params.budget,
        stakes: params.stakes,
        ...(params.affiche ? { guild: params.affiche.guilde } : {}),
      },
    },
  });
  await discoverEntity(supabase, { campaignId: params.campaignId, userId: params.callerId, entityId: params.entityId, level: "known", sourceEventId: params.sessionEventId });
}

export type ReponseResultat = { ok: true; fait: string; suites?: string[]; /** V4-354 : la quête qui vient d'être prise ; la compagnie en juge. */ prise?: { data: QuestBlockData; rang: Rang | null } } | { ok: false; raison: "interdit" | "aucune_offre" | "pas_en_attente" | "conflit" };

/**
 * La personne qui joue répond à une offre : par le bouton de la carte
 * (`blockId` donné) ou par une phrase (« j'accepte » : la dernière offre
 * en attente). Appelé APRÈS que le tour a écrit son premier événement :
 * le changement entre dans ce tour, et « Annuler ce tour » le défait.
 * Rend le fait que la narration reçoit.
 *
 * V4-353 : une affiche demande sa caution ; sans elle, la quête n'est pas
 * confiée et l'offre attend toujours.
 *
 * Coût : la campagne, le journal de la séance, le bloc ; une écriture du
 * bloc pour une acceptation ; un événement ; pour une affiche, le sac.
 */
export async function repondreAOffreDeQuete(
  supabase: TypedClient,
  params: { campaignId: string; sessionId: string; callerId: string; playerEntityId: string; decision: "accept" | "refuse"; blockId: string | null }
): Promise<ReponseResultat> {
  if (!(await estLeMjDeLaPartie(supabase, params.campaignId, params.callerId))) return { ok: false, raison: "interdit" };
  const events = journal(await listJournalDesQuetes(supabase, params.sessionId));
  const enAttente = offresEnAttente(events);
  const offre = params.blockId ? enAttente.find((o) => o.blockId === params.blockId) : enAttente.at(-1);
  if (!offre) return { ok: false, raison: "aucune_offre" };

  const bloc = await getBlockById(supabase, offre.blockId);
  const avant = bloc?.block_type === "quest" ? zQuestBlockData.safeParse(bloc.data) : null;
  if (!bloc || !avant?.success) return { ok: false, raison: "aucune_offre" };
  const reponse = repondreALOffre(avant.data, params.decision);
  if (!reponse.ok) return reponse;

  const affiche = params.decision === "accept" ? afficheDeLOffre(events, bloc.id) : null;
  const caution = affiche?.deposit_cp ?? 0;
  const suites: string[] = [];
  if (affiche && (caution > 0 || affiche.entrusts)) {
    // La caution sort et l'objet confié entre d'un seul geste : jamais l'un sans l'autre.
    const depot = await echanger(supabase, params, { give: enMonnaie(caution), receive: affiche.entrusts ? [{ kind: "item", item: { label: affiche.entrusts }, qty: 1 }] : [] });
    if (depot === "court") return { ok: true, fait: dire({ sorte: "guilde", texte: GUILDE_FR.cautionManque(formatCpFr(caution)) }) };
    if (depot === "raté") return { ok: false, raison: "conflit" };
    if (caution > 0) suites.push(dire({ sorte: "guilde", texte: GUILDE_FR.caution(formatCpFr(caution)) }));
    if (affiche.entrusts) suites.push(dire({ sorte: "guilde", texte: GUILDE_FR.pli(affiche.entrusts) }));
  }

  if (params.decision === "accept") {
    const echeance = affiche ? echeanceDe(affiche) : undefined;
    const ecrit = await updateBlockContent(supabase, {
      id: bloc.id,
      expectedVersion: bloc.version,
      display: bloc.display,
      data: echeance ? { ...reponse.data, deadline: echeance } : reponse.data,
      visibilityLevel: bloc.visibility_level,
      visibilityScopeId: bloc.visibility_scope_id,
      changedBy: params.callerId,
    });
    if (!ecrit.ok) {
      if (caution > 0) await echanger(supabase, params, { give: [], receive: enMonnaie(caution) });
      return { ok: false, raison: ecrit.reason === "forbidden" ? "interdit" : "conflit" };
    }
  }

  const title = offre.title || ((bloc.display as { label?: string } | null)?.label ?? "");
  const acceptee = params.decision === "accept";
  await ecrireEvenement(supabase, {
    sessionId: params.sessionId,
    callerId: params.callerId,
    actor: "player",
    payload: {
      note: acceptee ? `Quête acceptée : ${title}` : `Quête refusée : ${title}`,
      quest_change: { block_id: bloc.id, entity_id: bloc.entity_id, title, from: avant.data.state, to: reponse.data.state, decision: acceptee ? "accepted" : "refused", ...(affiche ? { guild: affiche } : {}) },
      ...(acceptee ? { quest_before: { block_id: bloc.id, data: avant.data } } : {}),
    },
  });
  return { ok: true, fait: dire({ sorte: acceptee ? "quete_acceptee" : "quete_refusee", moyen: { cle: "", nom: title } }), ...(suites.length > 0 ? { suites } : {}), ...(acceptee ? { prise: { data: avant.data, rang: affiche?.rank ?? null } } : {}) };
}

const enMonnaie = (cp: number) => splitCp(cp).map((c) => ({ kind: "coins" as const, coin: c.coin, amount: c.amount }));

/** Un échange avec le sac du personnage : `court`, il n'a pas de quoi. */
async function echanger(supabase: TypedClient, p: { campaignId: string; callerId: string; playerEntityId: string }, trade: Parameters<typeof applyTrade>[1]["trade"]): Promise<"fait" | "court" | "raté"> {
  const system = await readCurrencySystemForEntity(supabase, { entityId: p.playerEntityId, campaignId: p.campaignId });
  const res = await applyTrade(supabase, { entityId: p.playerEntityId, trade, actorUserId: p.callerId, system });
  if ("missing" in res) return "court";
  if (!("error" in res)) return "fait";
  console.error("Échange de quête non fait", res.error);
  return "raté";
}

/**
 * V4-353 — l'issue d'une quête prise au tableau, vue du comptoir : la caution
 * rendue ou perdue, le rang gagné, l'épreuve qui s'ouvre, la mise à l'épreuve.
 * Le rang n'est écrit nulle part : il se relit du journal. Une quête qui ne
 * vient pas d'un tableau ne dit rien.
 *
 * Coût : le journal des quêtes, à la fin d'une quête seulement ; le sac pour rendre une caution.
 */
async function issueAuComptoir(
  supabase: TypedClient,
  p: { campaignId: string; sessionId: string; callerId: string; playerEntityId: string; blockId: string; to: "succeeded" | "failed" | "abandoned"; /** Lu avant que l'issue ne soit écrite. */ events: readonly JournalEvent[] }
): Promise<{ rendu: string | null; suites: string[] }> {
  const affiche = afficheDeLaQuete(p.events, p.blockId);
  if (!affiche) return { rendu: null, suites: [] };
  const caution = affiche.deposit_cp > 0 ? formatCpFr(affiche.deposit_cp) : null;
  const reussie = p.to === "succeeded";
  const rendu = caution && reussie && (await echanger(supabase, p, { give: [], receive: enMonnaie(affiche.deposit_cp) })) === "fait" ? GUILDE_FR.cautionRendue(caution) : null;
  const { avant, apres } = suiteAuRegistre(p.events, p.playerEntityId, p);
  const epreuve = apres.epreuveOuverte !== null && apres.epreuveOuverte !== avant.epreuveOuverte ? apres.epreuveOuverte : null;
  // Les mots des rangs ne se lisent que le jour où l'un d'eux se dit.
  const campagne = apres.rang > avant.rang || epreuve !== null ? await getCampaignById(supabase, p.campaignId) : null;
  const rangs = campagne ? (await lireLesReglagesDuMonde(supabase, campagne.world_id))?.rangs : undefined;
  const textes = [
    ...(caution && !reussie ? [GUILDE_FR.cautionPerdue(caution)] : []),
    ...(apres.rang > avant.rang ? [GUILDE_FR.monte(nomDuRang(RANGS[apres.rang]!.cle, rangs))] : []),
    ...(epreuve !== null ? [GUILDE_FR.epreuve(nomDuRang(RANGS[epreuve]!.cle, rangs))] : []),
    ...(apres.aLEpreuve && !avant.aLEpreuve ? [GUILDE_FR.aLEpreuve] : []),
  ];
  return { rendu, suites: textes.map((texte) => dire({ sorte: "guilde", texte })) };
}

/** Y a-t-il une offre en attente ? Lu seulement quand la phrase ressemble à une réponse : une lecture du journal. */
export async function aUneOffreEnAttente(supabase: TypedClient, sessionId: string): Promise<boolean> {
  return offresEnAttente(journal(await listJournalDesQuetes(supabase, sessionId))).length > 0;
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

export type BlocDeQuete = NonNullable<Awaited<ReturnType<typeof getBlockById>>>;

async function lireQuete(supabase: TypedClient, blockId: string): Promise<{ bloc: BlocDeQuete; data: QuestBlockData } | null> {
  const bloc = await getBlockById(supabase, blockId);
  const data = bloc?.block_type === "quest" ? zQuestBlockData.safeParse(bloc.data) : null;
  return bloc && data?.success ? { bloc, data: data.data } : null;
}

/** Les quêtes du monde, en une requête. */
export async function lireLesQuetes(supabase: TypedClient, worldId: string) {
  return (await listBlocksOfTypeForWorld(supabase, worldId, "quest")).flatMap((bloc) => {
    const data = zQuestBlockData.safeParse(bloc.data);
    return data.success ? [{ bloc, data: data.data, titre: titreDe(bloc) || bloc.entity_name }] : [];
  });
}

const quetesEnCours = async (supabase: TypedClient, worldId: string) => (await lireLesQuetes(supabase, worldId)).filter((q) => q.data.state === "in_progress");

const titreDe = (bloc: BlocDeQuete) => (bloc.display as { label?: string } | null)?.label ?? "";

/** Écrit le nouvel état du bloc, puis l'événement qui le dit, avec le bloc d'avant pour « Annuler ce tour ». */
async function changerLaQuete(
  supabase: TypedClient,
  params: { sessionId: string; callerId: string; actor: "system" | "player"; bloc: BlocDeQuete; avant: QuestBlockData; apres: QuestBlockData; note: string; detail?: Record<string, unknown>; sac?: { entity_id: string; inventory: unknown } }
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
      ...(params.sac ? { others_inventory_before: [params.sac] } : {}),
    },
  });
  return true;
}

/** Remet ce que la réussite rapporte : l'XP à l'état de jeu, les pièces et objets au sac. Rend le texte de ce qui a été remis. */
async function remettreLesRecompenses(supabase: TypedClient, params: { campaignId: string; sessionId: string; callerId: string; playerEntityId: string; data: QuestBlockData; title: string }): Promise<{ remis: string[]; suites: string[] }> {
  const { xp, receive: promis } = remiseDesRecompenses(recompensesARemettre(params.data));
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
  // V4-351 : ce que le donneur ne peut pas payer reste dû, au lieu d'entrer dans la bourse.
  const scene = promis.length > 0 ? await getSceneState(supabase, params.campaignId) : null;
  const enPieces = (l: (typeof promis)[number]) => (l.kind === "coins" && Object.hasOwn(COIN_VALUE_CP, l.coin) ? l.amount * COIN_VALUE_CP[l.coin as keyof typeof COIN_VALUE_CP] : 0);
  const promisCp = promis.reduce((n, l) => n + enPieces(l), 0);
  const bourse = promisCp > 0 ? await lireLaBourseDuDonneur(supabase, { scene, donneurId: params.data.giver?.kind === "entity" ? params.data.giver.id : null }) : null;
  const regle = bourse && scene && promisCp > bourse.bourseCp ? await payerOuDevoir(supabase, { campaignId: params.campaignId, callerId: params.callerId, pcEntityId: params.playerEntityId, scene, bourse, promisCp }) : null;
  const receive = regle ? [...promis.filter((l) => enPieces(l) === 0), ...splitCp(regle.payeCp).map((c) => ({ kind: "coins" as const, coin: c.coin, amount: c.amount }))] : promis;
  if (receive.length > 0) {
    const system = await readCurrencySystemForEntity(supabase, { entityId: params.playerEntityId, campaignId: params.campaignId });
    // V4-196 (G3) : un objet reçu en récompense garde d'où il vient (l'objet lié d'une Téléportation).
    const provenance = scene?.time ? { locationId: scene.locationId, siteId: villeDeLaScene(scene), jour: scene.time.day } : undefined;
    const recu = await applyTrade(supabase, { entityId: params.playerEntityId, trade: { give: [], receive }, actorUserId: params.callerId, system, ...(provenance ? { provenance } : {}) });
    if ("error" in recu || "missing" in recu) console.error("Récompense matérielle de quête non remise", params.title, "error" in recu ? recu.error : "échange court");
    else remis.push(...params.data.rewards.filter((r) => r.grant && r.grant.kind !== "xp" && !(regle && r.grant.kind === "coins")).map((r) => r.text), ...(regle && regle.payeCp > 0 ? [formatCpFr(regle.payeCp)] : []));
  }
  if (regle) remis.push(phraseDeLaPromesse(regle.nom, regle.duCp));
  // V4-354 : la prime se partage avec sa compagnie, et la réussite resserre les liens.
  const suites = await partagerAvecLesSiens(supabase, { ...params, sommeCp: receive.reduce((n, l) => n + enPieces(l), 0) });
  return { remis, suites };
}

export type EtapeResultat = { ok: true; fait: string; reussie: boolean; /** V4-353 : ce que la guilde en dit. */ suites?: string[] } | { ok: false; raison: "pas_en_cours" | "etape_inconnue" | "conflit" };

/**
 * V3.2-95, V4-24 — coche des étapes d'une quête : le moteur vient d'en
 * constater le fait (`etapesConstatees`), ou la personne qui joue les coche
 * (`seCocheALaMain`). La dernière fait réussir la quête et remet la récompense,
 * une seule fois : seule une quête en cours se coche. Le sac d'avant la
 * récompense est relevé, pour « Annuler ce tour ».
 *
 * Coût : une écriture du bloc, un événement ; à la réussite, l'état de jeu et
 * le sac.
 */
export async function cocherDansLaQuete(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; sessionId: string; callerId: string; playerEntityId: string; actor: "system" | "player"; quete: { bloc: BlocDeQuete; data: QuestBlockData }; objectiveIds: readonly string[] }
): Promise<EtapeResultat> {
  const { quete } = params;
  const cochee = cocherEtapes(quete.data, params.objectiveIds);
  if (!cochee.ok) return cochee;
  const title = titreDe(quete.bloc);
  const events = cochee.reussie ? journal(await listJournalDesQuetes(supabase, params.sessionId)) : [];
  const faites = quete.data.objectives.filter((o) => params.objectiveIds.includes(o.id)).map((o) => o.text);
  const ecrit = await changerLaQuete(supabase, {
    sessionId: params.sessionId,
    callerId: params.callerId,
    actor: params.actor,
    bloc: quete.bloc,
    avant: quete.data,
    apres: cochee.data,
    note: cochee.reussie ? `Quête réussie : ${title}` : `Étape accomplie : ${faites.join(" ; ")} (${title})`,
    detail: { objective_ids: [...params.objectiveIds] },
    ...(cochee.reussie ? { sac: { entity_id: params.playerEntityId, inventory: await readInventorySnapshot(supabase, params.playerEntityId) } } : {}),
  });
  if (!ecrit) return { ok: false, raison: "conflit" };
  if (!cochee.reussie) return { ok: true, fait: dire({ sorte: "etape_accomplie", moyen: { cle: "", nom: title }, texte: faites.join(" ; ") }), reussie: false };

  const commun = { ...params, blockId: quete.bloc.id, data: cochee.data, title };
  const { remis, suites: parts } = await remettreLesRecompenses(supabase, commun);
  const cadeau = await offrirUnCadeau(supabase, commun);
  if (cadeau) remis.push(cadeau);
  const { rendu, suites: auComptoir } = await issueAuComptoir(supabase, { ...params, blockId: quete.bloc.id, to: "succeeded", events });
  if (rendu) remis.push(rendu);
  const suites = [...parts, ...auComptoir];
  return { ok: true, fait: dire({ sorte: "quete_reussie", moyen: { cle: "", nom: title }, ...(remis.length > 0 ? { texte: remis.join(", ") } : {}) }), reussie: true, ...(suites.length > 0 ? { suites } : {}) };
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
  params: { worldId: string; campaignId: string; sessionId: string; callerId: string; playerEntityId: string; phrase: string }
): Promise<{ ok: true; fait: string; suites?: string[] } | { ok: false; raison: "interdit" | "aucune_visee" | "conflit" }> {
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
  const events = journal(await listJournalDesQuetes(supabase, params.sessionId));
  const ecrit = await changerLaQuete(supabase, { sessionId: params.sessionId, callerId: params.callerId, actor: "player", bloc: quete.bloc, avant: quete.data, apres: abandon.data, note: `Quête abandonnée : ${title}` });
  if (!ecrit) return { ok: false, raison: "conflit" };
  const fait = dire({ sorte: "quete_abandonnee", moyen: { cle: "", nom: title } });
  const { suites } = await issueAuComptoir(supabase, { ...params, blockId: quete.bloc.id, to: "abandoned", events });
  return { ok: true, fait, ...(suites.length > 0 ? { suites } : {}) };
}

/**
 * V3.2-95 — le moteur constate les échecs, au début de chaque tour : une
 * quête en cours dont le donneur est mort, ou dont le délai est passé,
 * échoue. Rend les faits que la narration reçoit.
 *
 * Coût, à chaque tour : les quêtes du monde (une requête). Seulement s'il
 * y en a en cours : la scène (l'heure), et l'état de jeu de chaque donneur.
 */
export async function constaterLesEchecs(supabase: TypedClient, params: { worldId: string; campaignId: string; sessionId: string; callerId: string; playerEntityId: string }): Promise<string[]> {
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
    const events = journal(await listJournalDesQuetes(supabase, params.sessionId));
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
    if (ecrit) {
      faits.push(dire({ sorte: raison === "donneur_mort" ? "quete_perdue_donneur_mort" : "quete_perdue_delai", moyen: { cle: "", nom: title } }));
      faits.push(...(await issueAuComptoir(supabase, { ...params, blockId: quete.bloc.id, to: "failed", events })).suites);
    } else console.error("Échec de quête non écrit (conflit)", quete.bloc.id);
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
  const tire = lireBudget(journal(await listJournalDesQuetes(supabase, params.sessionId)), params.blockId);
  if (!tire) return null;
  const tirage = cadeauDeReconnaissance({ budget: tire.budget, attitude: await attitudeEnvers(supabase, params.worldId, giverId, params.playerEntityId), seed: graineDeQuete(params.campaignId, params.title) });
  if (tirage === null) return null;
  // V4-351 : un cadeau ne dépasse jamais la bourse de qui l'offre, et ne fait pas de dette.
  const bourse = await lireLaBourseDuDonneur(supabase, { scene: await getSceneState(supabase, params.campaignId), donneurId: giverId });
  const montant = bourse ? Math.min(tirage, Math.floor(bourse.bourseCp / COIN_VALUE_CP.gp)) : tirage;
  if (montant < 1) return null;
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
  const events = journal(await listJournalDesQuetes(supabase, params.sessionId));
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
  const eux = { acteur: ref(cible.giverId, nom), moyen: { cle: "", nom: title } };
  const fait = dire(
    issue.kind === "accord"
      ? { sorte: "negociation_accord", ...eux, mesures: { po: issue.montant } }
      : issue.kind === "vexe"
        ? { sorte: "negociation_vexe", ...eux }
        : avant !== null
          ? { sorte: "negociation_maintenue", ...eux, mesures: { po: avant } }
          : { sorte: "negociation_sans_somme", ...eux }
  );
  return { ok: true, fait };
}
