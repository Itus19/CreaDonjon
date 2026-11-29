import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { chroniqueDuJournal } from "@/src/core/rules/chronique";
import { phraseDuDefunt, sceneDeReleve } from "@/src/core/rules/releve";
import { APPEARANCE_LABEL, HIDDEN_LABEL, blockLabel } from "@/src/core/ai/npcPortrait";
import { releaseClaimedCharacter } from "@/src/server/repos/campaigns";
import { getEntityById } from "@/src/server/repos/entities";
import { listBlocksForEntity } from "@/src/server/repos/blocks";
import { deleteDiscoveriesForUser } from "@/src/server/repos/entityDiscoveries";
import { deleteFacetDiscoveriesForUser } from "@/src/server/repos/entityFacetDiscoveries";
import { endSession, getOpenSessionForCampaign, listSessionEvents } from "@/src/server/repos/sessions";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { getWorldById } from "@/src/server/repos/worlds";
import { appendNoteSegment } from "@/src/server/services/aiProposals";
import { createBlock } from "@/src/server/services/blocks";
import { endCombat } from "@/src/server/services/combats";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { personnageDuJoueur } from "@/src/server/services/soloFin";

type TypedClient = SupabaseClient<Database>;

export type ReleveRefus = "introuvable" | "interdit" | "vivant";

/**
 * ADR 0130 — La relève : le personnage est mort (trois échecs aux jets
 * contre la mort), quelqu'un d'autre reprend dans le même monde. Pour
 * l'instant, un nouveau personnage sans lien avec le défunt ; le compagnon
 * et l'héritier s'ajouteront ici.
 *
 * Dans l'ordre, pour qu'un échec en route laisse une partie qui se reprend :
 * 1. le combat en cours se clôt ;
 * 2. la page du défunt dit où et quand il a trouvé la mort (le monde se
 *    souvient ; ses liens avec les PNJ restent tels quels) ;
 * 3. la scène garde le lieu et l'heure, perd ce qui était au défunt, et
 *    attend l'ouverture (`releve`) ;
 * 4. la session se ferme : le nouveau personnage a son propre fil, sa
 *    chronique et son épilogue ;
 * 5. ce que le défunt avait découvert est oublié (brouillard de guerre :
 *    une personne neuve ne connaît ni les lieux ni les gens) ;
 * 6. le défunt n'est plus le personnage joué : la page solo envoie alors à
 *    la création, puis à l'ouverture.
 * Rien n'est effacé du défunt lui-même : sa fiche, son état (mort), ses
 * jets et son journal restent.
 *
 * Coût (docs/QUOTAS.md) : une fois par mort. Environ quinze requêtes.
 */
export async function passerLaMain(
  supabase: TypedClient,
  params: { campaignId: string; userId: string }
): Promise<{ ok: true; suite: string } | { refus: ReleveRefus }> {
  const qui = await personnageDuJoueur(supabase, params);
  if ("refus" in qui) return qui;
  const etat = await getEntityRuntimeState(supabase, qui.entityId, params.campaignId);
  if (etat.death_saves.fail < 3) return { refus: "vivant" };

  const avant = await getSceneState(supabase, params.campaignId);
  if (avant?.activeCombatId) await endCombat(supabase, { combatId: avant.activeCombatId, actorUserId: params.userId });

  const [scene, session, monde] = await Promise.all([getSceneState(supabase, params.campaignId), getOpenSessionForCampaign(supabase, params.campaignId), getWorldById(supabase, qui.worldId)]);
  if (!monde) return { refus: "introuvable" };

  const journal = session
    ? (await listSessionEvents(supabase, session.id)).map((e) => ({ id: e.id, seq: e.seq, kind: e.kind, actor: e.actor, payload: (e.payload as Record<string, unknown> | null) ?? {} }))
    : [];
  const chronique = chroniqueDuJournal(journal, { pjId: qui.entityId, maintenant: scene });
  const lieu = scene ? await getEntityById(supabase, scene.locationId) : null;
  await ecrireLaMort(supabase, { entityId: qui.entityId, userId: params.userId, texte: phraseDuDefunt({ jour: chronique.jourFin ?? scene?.time.day ?? null, lieu: lieu?.name ?? null }) });

  if (scene) await putSceneState(supabase, { campaignId: params.campaignId, state: sceneDeReleve(scene), updatedBy: params.userId });
  if (session) await endSession(supabase, session.id);
  await Promise.all([deleteDiscoveriesForUser(supabase, params), deleteFacetDiscoveriesForUser(supabase, params)]);
  await releaseClaimedCharacter(supabase, { ...params, entityId: qui.entityId });
  return { ok: true, suite: `/m/${monde.slug}/joueur/nouveau-personnage` };
}

/** Le paragraphe du défunt, au bloc texte général de sa page (créé s'il n'y en a pas). Un échec se dit au journal du serveur sans arrêter la relève. */
async function ecrireLaMort(supabase: TypedClient, params: { entityId: string; userId: string; texte: string }): Promise<void> {
  const blocs = await listBlocksForEntity(supabase, params.entityId);
  let bloc = blocs.find((b) => b.block_type === "text" && blockLabel(b) !== APPEARANCE_LABEL && blockLabel(b) !== HIDDEN_LABEL);
  if (!bloc) {
    const cree = await createBlock(supabase, { entityId: params.entityId, blockType: "text", label: "Description", visibilityLevel: "public", visibilityScopeId: null, createdBy: params.userId });
    if (!cree.ok) {
      console.error("Relève : page du défunt sans bloc texte, la mort n'y est pas écrite", params.entityId, cree.reason);
      return;
    }
    bloc = (await listBlocksForEntity(supabase, params.entityId)).find((b) => b.id === cree.block.id);
  }
  if (!bloc) return;
  const ajout = await appendNoteSegment(supabase, { blockId: bloc.id, entityId: params.entityId, segmentId: crypto.randomUUID(), text: params.texte, userId: params.userId });
  if (!ajout.ok) console.error("Relève : la mort n'a pas pu s'écrire sur la page du défunt", params.entityId, ajout.reason);
}
