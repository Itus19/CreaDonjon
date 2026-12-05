import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { chroniqueDuJournal } from "@/src/core/rules/chronique";
import { phraseDuDefunt, sceneDeReleve, sceneDuCompagnon } from "@/src/core/rules/releve";
import { APPEARANCE_LABEL, HIDDEN_LABEL, blockLabel } from "@/src/core/ai/npcPortrait";
import { releaseClaimedCharacter, upsertCampaignCharacter } from "@/src/server/repos/campaigns";
import { getEntityById } from "@/src/server/repos/entities";
import { listBlocksForEntity } from "@/src/server/repos/blocks";
import { deleteDiscoveriesForUser } from "@/src/server/repos/entityDiscoveries";
import { deleteFacetDiscoveriesForUser } from "@/src/server/repos/entityFacetDiscoveries";
import { endSession, getOpenSessionForCampaign, insertSessionEvent, listSessionEvents, nextEventSeq } from "@/src/server/repos/sessions";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { listerCompagnons } from "@/src/server/services/soloCompagnons";
import { listerHeritiers } from "@/src/server/services/soloHeritage";
import type { LienDHeritage } from "@/src/core/rules/heritage";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { getWorldById } from "@/src/server/repos/worlds";
import { appendNoteSegment } from "@/src/server/services/aiProposals";
import { createBlock } from "@/src/server/services/blocks";
import { endCombat } from "@/src/server/services/combats";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { personnageDuJoueur } from "@/src/server/services/soloFin";

type TypedClient = SupabaseClient<Database>;

export type ReleveRefus = "introuvable" | "interdit" | "vivant" | "pas_compagnon" | "pas_heritier";

/**
 * Qui reprend : quelqu'un de neuf, un compagnon présent à la mort (ADR 0130,
 * 2b), ou un héritier (2c) : un parent du wiki (`entityId`) ou une personne
 * à créer, reliée au défunt (`lien`).
 */
export type ModeDeReleve =
  | { mode: "nouveau" }
  | { mode: "compagnon"; entityId: string }
  | { mode: "heritier"; entityId: string }
  | { mode: "heritier"; lien: LienDHeritage };

/**
 * ADR 0130 — La relève : le personnage est mort (trois échecs aux jets
 * contre la mort), quelqu'un d'autre reprend dans le même monde : un
 * nouveau personnage sans lien avec le défunt, ou un compagnon présent à sa
 * mort (2b), ou un héritier (2c).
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
 * Un compagnon (2b) saute 3 et 5 : la scène continue sans ouverture, il
 * sait ce que le défunt savait ; le fil neuf s'ouvre sur « X reprend la
 * route », puis la création écrit sa fiche complète sur sa propre page.
 * Un héritier (2c) suit le chemin du nouveau personnage, mais la scène garde
 * l'ardoise et note qui hérite de qui : l'ouverture lui remet les biens, les
 * dettes et la moitié des sentiments des PNJ (`recevoirHeritage`).
 * Rien n'est effacé du défunt lui-même : sa fiche, son état (mort), ses
 * jets et son journal restent.
 *
 * Coût (docs/QUOTAS.md) : une fois par mort. Environ quinze requêtes.
 */
export async function passerLaMain(
  supabase: TypedClient,
  params: { campaignId: string; userId: string; qui: ModeDeReleve }
): Promise<{ ok: true; suite: string } | { refus: ReleveRefus }> {
  const qui = await personnageDuJoueur(supabase, params);
  if ("refus" in qui) return qui;
  const etat = await getEntityRuntimeState(supabase, qui.entityId, params.campaignId);
  if (etat.death_saves.fail < 3) return { refus: "vivant" };

  const avant = await getSceneState(supabase, params.campaignId);
  // 2b : le compagnon est vérifié AVANT la clôture du combat, qui emporte les buts de combat (qui défendait qui).
  const compagnon = params.qui.mode === "compagnon" ? params.qui.entityId : null;
  if (compagnon && !(await listerCompagnons(supabase, { campaignId: params.campaignId, pjId: qui.entityId, scene: avant })).some((c) => c.id === compagnon)) {
    return { refus: "pas_compagnon" };
  }
  // 2c : un héritier du wiki est revérifié côté serveur, jamais pris du client.
  const heritierId = params.qui.mode === "heritier" && "entityId" in params.qui ? params.qui.entityId : null;
  if (heritierId && !(await listerHeritiers(supabase, { campaignId: params.campaignId, defuntId: qui.entityId })).some((h) => h.id === heritierId)) {
    return { refus: "pas_heritier" };
  }
  if (avant?.activeCombatId) await endCombat(supabase, { combatId: avant.activeCombatId, actorUserId: params.userId });

  const [scene, session, monde] = await Promise.all([getSceneState(supabase, params.campaignId), getOpenSessionForCampaign(supabase, params.campaignId), getWorldById(supabase, qui.worldId)]);
  if (!monde) return { refus: "introuvable" };

  const journal = session
    ? (await listSessionEvents(supabase, session.id)).map((e) => ({ id: e.id, seq: e.seq, kind: e.kind, actor: e.actor, payload: (e.payload as Record<string, unknown> | null) ?? {} }))
    : [];
  const chronique = chroniqueDuJournal(journal, { pjId: qui.entityId, maintenant: scene });
  const lieu = scene ? await getEntityById(supabase, scene.locationId) : null;
  await ecrireLaMort(supabase, { entityId: qui.entityId, userId: params.userId, texte: phraseDuDefunt({ jour: chronique.jourFin ?? scene?.time.day ?? null, lieu: lieu?.name ?? null }) });

  const base = { campaignId: params.campaignId, userId: params.userId };
  if (compagnon) {
    // 2b : on reste dans la scène ; le compagnon était là et garde ce que le défunt savait (aucun oubli).
    if (scene) await putSceneState(supabase, { ...base, state: sceneDuCompagnon(scene, compagnon), updatedBy: params.userId });
    if (session) await endSession(supabase, session.id);
    await premierFaitDuCompagnon(supabase, { campaignId: params.campaignId, compagnonId: compagnon, defuntNom: (await getEntityById(supabase, qui.entityId))?.name ?? null });
    // Un PJ ouvert, puis le défunt lâché : la création reprend la fiche du compagnon (`?pj=`), le réclame et lui écrit sa fiche complète.
    await upsertCampaignCharacter(supabase, { campaignId: params.campaignId, entityId: compagnon, userId: null, isPc: true });
    await releaseClaimedCharacter(supabase, { ...base, entityId: qui.entityId });
    return { ok: true, suite: `/m/${monde.slug}/joueur/nouveau-personnage?pj=${compagnon}` };
  }
  const heritage = params.qui.mode === "heritier" ? { defuntId: qui.entityId, lien: "lien" in params.qui ? params.qui.lien : null } : undefined;
  if (scene) await putSceneState(supabase, { ...base, state: sceneDeReleve(scene, heritage), updatedBy: params.userId });
  if (session) await endSession(supabase, session.id);
  await Promise.all([deleteDiscoveriesForUser(supabase, base), deleteFacetDiscoveriesForUser(supabase, base)]);
  // 2c : un parent du wiki devient un PJ ouvert, que la création reprend (`?pj=`), comme un compagnon.
  if (heritierId) await upsertCampaignCharacter(supabase, { campaignId: params.campaignId, entityId: heritierId, userId: null, isPc: true });
  await releaseClaimedCharacter(supabase, { ...base, entityId: qui.entityId });
  return { ok: true, suite: `/m/${monde.slug}/joueur/nouveau-personnage${heritierId ? `?pj=${heritierId}` : ""}` };
}

/** 2b — le premier fait du fil neuf : sans ouverture, il dit qui reprend. Écrit par le moteur, qu'« Annuler ce tour » ne défait pas. */
async function premierFaitDuCompagnon(supabase: TypedClient, params: { campaignId: string; compagnonId: string; defuntNom: string | null }): Promise<void> {
  const nom = (await getEntityById(supabase, params.compagnonId))?.name ?? "Ton compagnon";
  const fait = params.defuntNom ? `${nom} reprend la route, là où ${params.defuntNom} a trouvé la mort.` : `${nom} reprend la route.`;
  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
  await insertSessionEvent(supabase, {
    sessionId,
    seq: await nextEventSeq(supabase, sessionId),
    kind: "rule_application",
    actor: "system",
    actorUserId: null,
    payload: { __v: 1, source: RELEVE_SOURCE, releve: { entity_id: params.compagnonId }, changes_text: [fait], hints_text: [], ignored_text: [] } as unknown as Json,
  });
}

/** La source du journal pour le premier fait d'un compagnon qui reprend. */
export const RELEVE_SOURCE = "releve";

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
