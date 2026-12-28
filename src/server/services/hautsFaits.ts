import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { hautsFaitsDesCoups, jugerHautFaitPropose, type CoupDuTour, type HautFaitPropose } from "@/src/core/reputation/hautsFaits";
import { phraseDuHautFait, type DeedGravity, type DeedKind } from "@/src/core/reputation/natures";
import { insertAiProposal } from "@/src/server/repos/aiProposals";
import { listCombatParticipants } from "@/src/server/repos/combats";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { insertNpcKnowledge } from "@/src/server/repos/npcKnowledge";
import { insertPcDeeds } from "@/src/server/repos/pcDeeds";
import { listRelationsForEntity } from "@/src/server/repos/relations";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { consignerLesTortsDuPersonnage } from "@/src/server/services/intrigues";

type TypedClient = SupabaseClient<Database>;

/** Où et quand, et qui était là : ce que le tour sait déjà, passé par l'appelant (aucune lecture ici pour ça). */
export interface ScenaDuHautFait {
  worldId: string;
  campaignId: string;
  sessionEventId: string;
  callerId: string;
  pcEntityId: string;
  pcName: string;
  placeId: string | null;
  /** L'heure de jeu absolue (`jour × 24 + heure`). */
  hour: number;
  /** Les présents RÉELS de la pièce (fiches du wiki) : ils voient. */
  presentIds: readonly string[];
  /** Les figurants sans fiche de la pièce : ils voient, mais personne ne retient leur savoir. */
  anonymousWitnesses: number;
}

/** V4-47 : combien de personnes ont vu cet acte, fiches et figurants, sans le personnage ni une victime à terre. */
export const nombreDeTemoins = (scene: Pick<ScenaDuHautFait, "presentIds" | "pcEntityId" | "anonymousWitnesses">, f: Pick<HautFaitAEcrire, "victimId" | "victimeTemoin">): number =>
  temoinsDe(scene, f).length + scene.anonymousWitnesses;

const temoinsDe = (scene: Pick<ScenaDuHautFait, "presentIds" | "pcEntityId">, f: Pick<HautFaitAEcrire, "victimId" | "victimeTemoin">): string[] =>
  scene.presentIds.filter((id) => id !== scene.pcEntityId && (f.victimeTemoin || id !== f.victimId));

export interface HautFaitAEcrire {
  kind: DeedKind;
  gravity: DeedGravity;
  victimId: string | null;
  /** Le nom de la victime pour la phrase ; lu depuis sa fiche quand il manque. */
  victimLabel?: string | null;
  /** La victime voit-elle encore ? Un vaincu à terre ne témoigne pas. */
  victimeTemoin: boolean;
  origin: "engine" | "ai";
  proposalId: string | null;
  /** V4-46 : la phrase du moteur, sans sujet, quand celle de la nature ne dit pas assez. */
  phrase?: string;
}

/**
 * V3.2-166 (ADR 0136, specs/reputation.md §2) — Écrit des hauts faits du
 * personnage et ce que leurs témoins en savent.
 *
 * Les témoins sont les présents à fiche de la pièce, moins une victime à
 * terre. Chacun apprend le fait tout de suite (`npc_knowledge`, source
 * `observation`, lié au tour : « Annuler ce tour » l'efface avec le haut
 * fait). La faction de la victime (`member_of`) est notée : c'est par elle que
 * la rumeur ira plus loin (V3.2-167). Le résumé est la phrase du moteur.
 *
 * `named` reste faux ici : savoir si les témoins connaissent le nom du
 * personnage est la question de la rencontre (V3.2-168), qui la tranche par
 * ce que chaque PNJ sait de lui.
 *
 * Coût : une lecture des noms et une des liens de chaque victime (rare), une
 * écriture groupée des hauts faits et une de savoir.
 */
export async function ecrireHautsFaits(supabase: TypedClient, scene: ScenaDuHautFait, faits: readonly HautFaitAEcrire[]): Promise<number> {
  if (faits.length === 0) return 0;
  const victimes = [...new Set(faits.map((f) => f.victimId).filter((id): id is string => id !== null))];
  const [noms, factions] = await Promise.all([
    victimes.length > 0 ? listEntitiesByIds(supabase, victimes) : Promise.resolve([]),
    Promise.all(victimes.map(async (id) => [id, await factionDe(supabase, id)] as const)),
  ]);
  const nomDe = new Map(noms.map((e) => [e.id, e.name]));
  const factionDeVictime = new Map(factions);

  const lignes = faits.map((f) => {
    const temoins = temoinsDe(scene, f);
    const victime = f.victimLabel ?? (f.victimId ? (nomDe.get(f.victimId) ?? null) : null);
    return {
      campaignId: scene.campaignId,
      subjectEntityId: scene.pcEntityId,
      kind: f.kind,
      gravity: f.gravity,
      placeEntityId: scene.placeId,
      occurredHour: scene.hour,
      witnessIds: temoins,
      anonymousWitnesses: scene.anonymousWitnesses,
      victimEntityId: f.victimId,
      factionEntityId: f.victimId ? (factionDeVictime.get(f.victimId) ?? null) : null,
      named: false,
      summary: `${scene.pcName} ${f.phrase ?? phraseDuHautFait(f.kind, victime)}.`.slice(0, 300),
      origin: f.origin,
      sourceEventId: scene.sessionEventId,
      proposalId: f.proposalId,
    };
  });
  const ids = await insertPcDeeds(supabase, lignes);
  // V4-237 : un acte grave laisse aussi un tort dans la mémoire de la ville, d'où une histoire peut naître.
  try {
    await consignerLesTortsDuPersonnage(supabase, {
      worldId: scene.worldId,
      campaignId: scene.campaignId,
      callerId: scene.callerId,
      sessionEventId: scene.sessionEventId,
      pcEntityId: scene.pcEntityId,
      placeId: scene.placeId,
      hour: scene.hour,
      faits: lignes.flatMap((l, i) => (ids[i] ? [{ id: ids[i]!, kind: l.kind, gravity: l.gravity, victimId: l.victimEntityId, witnessIds: l.witnessIds, anonymousWitnesses: l.anonymousWitnesses, named: l.named }] : [])),
    });
  } catch (e) {
    // Le haut fait est écrit ; sans son tort, aucune histoire n'en naîtra, mais le tour passe.
    console.error("Tort du personnage non consigné", e);
  }
  await insertNpcKnowledge(supabase, {
    campaignId: scene.campaignId,
    subjectId: scene.pcEntityId,
    facts: lignes.flatMap((l) => l.witnessIds.map((knowerId) => ({ knowerId, facet: null, claim: l.summary, isTrue: true, source: "observation" as const, toldById: null }))),
    sourceEventId: scene.sessionEventId,
  });
  return lignes.length;
}

async function factionDe(supabase: TypedClient, entityId: string): Promise<string | null> {
  const liens = await listRelationsForEntity(supabase, entityId);
  return liens.find((l) => l.direction === "out" && l.relation_type === "member_of" && l.other?.entity_kind === "faction")?.other.id ?? null;
}

/**
 * La narration propose un haut fait (`pc_deed`, règle 9) : le moteur le juge
 * (`jugerHautFaitPropose`), le consigne dans `ai_proposals` (`set_deed`),
 * appliqué ou refusé avec sa raison, puis l'écrit. Réservé au MJ du monde
 * (en solo, la personne qui joue).
 */
export async function proposerHautFait(
  supabase: TypedClient,
  scene: ScenaDuHautFait,
  propose: HautFaitPropose
): Promise<{ ok: true; fait: HautFaitAEcrire } | { ok: false; raison: "forbidden" | "victime_absente" | "trop_grave" }> {
  if (!(await isWorldAdmin(supabase, { worldId: scene.worldId, userId: scene.callerId }))) return { ok: false, raison: "forbidden" };
  const commun = { worldId: scene.worldId, campaignId: scene.campaignId, sessionEventId: scene.sessionEventId, kind: "set_deed" as const, targetEntityId: propose.victimId };
  const verdict = jugerHautFaitPropose(propose, { presentIds: scene.presentIds });
  if (!verdict.ok) {
    console.warn(`Haut fait refusé par le moteur (${verdict.raison}) : ${propose.kind}`);
    await insertAiProposal(supabase, { ...commun, payload: { deed: propose } as unknown as Json, status: "rejected", validationErrors: { raison: verdict.raison } as Json });
    return { ok: false, raison: verdict.raison };
  }
  const proposal = await insertAiProposal(supabase, {
    ...commun,
    payload: { deed: { kind: verdict.kind, gravity: verdict.gravity, victimId: verdict.victimId } } as unknown as Json,
    status: "applied",
    autoApplied: true,
    appliedAt: new Date().toISOString(),
  });
  const fait: HautFaitAEcrire = { kind: verdict.kind, gravity: verdict.gravity, victimId: verdict.victimId, victimeTemoin: true, origin: "ai", proposalId: proposal.id };
  await ecrireHautsFaits(supabase, scene, [fait]);
  return { ok: true, fait };
}

/**
 * Le moteur relève seul les coups du personnage qui mettent quelqu'un à terre
 * pendant son tour (`hautsFaitsDesCoups`). `coups` : les changements de PV du
 * tour sur des lignes de combat. Une lecture des lignes du combat, seulement
 * quand un coup en fait tomber une. Rend les hauts faits écrits : la loi du lieu
 * leur répond (`justice.ts`, V4-47).
 */
export async function releverLesCoups(
  supabase: TypedClient,
  scene: ScenaDuHautFait,
  params: { combatId: string | null; agresseurId: string | null; coups: readonly CoupDuTour[] }
): Promise<HautFaitAEcrire[]> {
  const tombes = params.coups.filter((c) => c.from > 0 && c.to <= 0 && c.who.startsWith("participant:"));
  if (tombes.length === 0 || !params.combatId) return [];
  if (!(await isWorldAdmin(supabase, { worldId: scene.worldId, userId: scene.callerId }))) return [];
  const lignes = new Map(
    (await listCombatParticipants(supabase, params.combatId)).map((p) => [`participant:${p.id}`, { entityId: p.entity_id, label: p.label, fiche: p.source_kind === "entity" && p.entity_id !== null }] as const)
  );
  const faits = hautsFaitsDesCoups(tombes, { lignes, pcEntityId: scene.pcEntityId, agresseurId: params.agresseurId });
  const aEcrire = faits.map((f) => ({ kind: f.kind, gravity: f.gravity, victimId: f.victimId, victimLabel: f.victimLabel, victimeTemoin: false, origin: "engine" as const, proposalId: null }));
  await ecrireHautsFaits(supabase, scene, aEcrire);
  return aEcrire;
}
