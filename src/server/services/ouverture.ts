import "server-only";
import { minutesJusquAuLendemain } from "@/src/core/rules/releve";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { advanceSceneTime } from "@/src/core/rules/scene";
import { choisirOuverture, faitsDOuverture, type Moment } from "@/src/core/rules/ouverture";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { narrerTourSoloSansFaillir } from "@/src/server/ai/soloNarration";
import { createEntity } from "@/src/server/services/entities";
import { serverRng } from "@/src/server/services/rng";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { listSceneChoices, setScene } from "@/src/server/services/soloScene";
import { recevoirHeritage } from "@/src/server/services/soloHeritage";
import { readGameSeed } from "@/src/server/services/tableSettings";

type TypedClient = SupabaseClient<Database>;

/** La source du journal : le premier tour d'une partie, que la chronique et la narration relisent. */
export const OPENING_SOURCE = "opening";

/** Le nom du lieu posé dans un monde qui n'en a aucun (un monde vierge) ; la personne qui joue le renomme dans le wiki. */
const LIEU_PAR_DEFAUT = "Le Carrefour";

/** L'heure d'une scène neuve (`emptyScene`) : l'ouverture avance l'horloge de là. */
const HEURE_DE_SCENE_NEUVE = 8;

export type OuvertureErreur = "deja_ouverte" | "lieu_inconnu";

/**
 * V3.2-93 — Ouvre une partie solo : le moteur fixe le lieu, l'heure et
 * l'accroche (`choisirOuverture`), pose la scène, écrit le premier tour au
 * journal, puis demande la narration d'ouverture d'après ces faits. Un échec
 * de la narration ne défait rien : la partie est ouverte, et la personne qui
 * joue peut écrire son premier geste (`narrerTourSoloSansFaillir`).
 *
 * Un monde vierge n'a aucun lieu : un seul est créé, masqué comme toute
 * fiche, pour que la scène ait où se tenir.
 *
 * Coût (docs/QUOTAS.md) : une fois par partie. Une lecture de la scène, la
 * liste des lieux, la graine, la pose de scène habituelle (`setScene`), une
 * écriture de la scène et un événement de journal, puis la narration.
 */
export async function ouvrirLaPartie(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; userId: string; playerEntityId: string; lieuId: string | null; moment: Moment; accrocheId: string | null }
): Promise<{ ok: true; narree: boolean } | { error: OuvertureErreur }> {
  // ADR 0130 : une scène marquée `releve` attend le personnage qui reprend après une mort ; toute autre scène veut dire « déjà ouverte ».
  const existante = await getSceneState(supabase, params.campaignId);
  if (existante && !existante.releve) return { error: "deja_ouverte" };

  let { locations: lieux } = await listSceneChoices(supabase, params.worldId);
  if (lieux.length === 0 && params.lieuId === null) {
    const cree = await createEntity(supabase, { worldId: params.worldId, createdBy: params.userId, name: LIEU_PAR_DEFAUT, entityKind: "location", aliases: [] });
    lieux = [{ id: cree.id, name: cree.name }];
  }
  const ouverture = choisirOuverture({
    lieux,
    lieuId: params.lieuId,
    moment: params.moment,
    accrocheId: params.accrocheId,
    graine: await readGameSeed(supabase, params.campaignId),
    rng: serverRng,
  });
  if (!ouverture) return { error: "lieu_inconnu" };

  // La scène habituelle (découvertes, vie du lieu), puis l'horloge à l'heure de l'ouverture.
  const posee = await setScene(supabase, { campaignId: params.campaignId, worldId: params.worldId, locationId: ouverture.lieu.id, present: [], callerId: params.userId });
  // Après une mort, le monde ne remonte pas le temps : on arrive le lendemain, à l'heure de l'accroche.
  const minutes = existante ? minutesJusquAuLendemain(existante.time, ouverture.heure) : ((ouverture.heure - HEURE_DE_SCENE_NEUVE + 24) % 24) * 60;
  const { releve: _marque, heritage, absence, ...sansMarque } = posee;
  void _marque;
  if (minutes > 0 || existante) await putSceneState(supabase, { campaignId: params.campaignId, state: advanceSceneTime(sansMarque, minutes), updatedBy: params.userId });

  // V3.2-158 : des années ont passé depuis la mort ; le moteur les a fait vivre, la narration les raconte d'abord.
  const faits = [...(absence?.faits ?? []), ...faitsDOuverture(ouverture)];
  // ADR 0130 (2c) : l'héritier ou l'héritière reçoit ce qui reste au défunt avant d'entrer en jeu ; la narration le sait.
  if (heritage) faits.push(...(await recevoirHeritage(supabase, { worldId: params.worldId, campaignId: params.campaignId, userId: params.userId, defuntId: heritage.defuntId, heritierId: params.playerEntityId, lien: heritage.lien, mois: absence?.mois ?? 0 })));
  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);
  const evenement = await insertSessionEvent(supabase, {
    sessionId,
    seq: await nextEventSeq(supabase, sessionId),
    kind: "rule_application",
    // Le moteur, pas la personne qui joue : l'ouverture n'est pas un tour qu'« Annuler ce tour » défait.
    actor: "system",
    actorUserId: null,
    payload: {
      __v: 1,
      source: OPENING_SOURCE,
      opening: { location_id: ouverture.lieu.id, hour: ouverture.heure, hook: ouverture.accroche.id },
      changes_text: faits,
      hints_text: [],
      ignored_text: [],
    } as unknown as Json,
  });

  const narration = await narrerTourSoloSansFaillir(supabase, {
    worldId: params.worldId,
    campaignId: params.campaignId,
    playerEntityId: params.playerEntityId,
    userId: params.userId,
    fromEventId: evenement.id,
    playerAction: absence
      ? "Ouverture de la partie : dis d'abord, en quelques phrases, le temps passé et ce qui a changé d'après les faits ci-dessus (rien d'autre), puis raconte la première scène, au lieu, à l'heure et d'après l'accroche, et laisse la main au personnage."
      : "Ouverture de la partie : raconte la première scène, au lieu, à l'heure et d'après l'accroche ci-dessus, puis laisse la main au personnage.",
    facts: faits,
    changes: [],
    hints: [],
    // Personne n'a encore rien tenté : aucun jet de PNJ à l'ouverture.
    npcCheckAllowed: false,
  });
  return { ok: true, narree: narration.ok };
}
