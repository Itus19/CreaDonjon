import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { avecHumeurs, humeurObservee, parlerConnu, type ObservationKind } from "@/src/core/rules/observations";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { proposeWorldNote } from "@/src/server/services/soloWorldNotes";
import { isWorldAdmin } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Observation {
  npcId: string;
  kind: ObservationKind;
  text: string;
}

export interface ObservationsAppliquees {
  humeurs: number;
  paroles: { decouvertes: number; notees: number };
}

/**
 * V3.2-64 — Ce que la narration a montré des présents (`observations`),
 * confronté au wiki puis retenu par le moteur. L'objet vu suit son propre
 * chemin (`addNarratedItem`, `npc_item`).
 *
 * - **emotion** : l'humeur du présent dans la scène (`disposition`), esquisse
 *   comprise. Une écriture de la scène au plus, et rien si rien ne change.
 * - **speech** : si le bloc `personality` du PNJ dit déjà sa façon de parler,
 *   elle est découverte telle que le wiki la dit (facette `speech`) et
 *   l'observation n'y change rien ; sinon elle devient une note du monde
 *   (`ai_proposals`, relisible dans l'onglet Changements). Une esquisse n'a
 *   pas de page : sa façon de parler n'est pas retenue.
 *
 * Tout est lié au tour (`sessionEventId`) : « Annuler ce tour » retire la
 * facette et la note, et restaure la scène d'avant. Réservé au MJ du monde
 * (en solo, la personne qui joue), seul à lire le bloc `personality`.
 *
 * Coût : une lecture et une écriture de la scène s'il y a une émotion ; une
 * lecture groupée des blocs `personality` s'il y a une parole ; puis une
 * facette ou une note par parole (trois au plus).
 */
export async function appliquerObservations(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; sessionId: string; sessionEventId: string; callerId: string; observations: readonly Observation[] }
): Promise<ObservationsAppliquees> {
  const resultat: ObservationsAppliquees = { humeurs: 0, paroles: { decouvertes: 0, notees: 0 } };
  if (params.observations.length === 0) return resultat;
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.callerId }))) return resultat;

  const humeurs = params.observations.flatMap((o) => {
    if (o.kind !== "emotion") return [];
    const humeur = humeurObservee(o.text);
    return humeur ? [{ id: o.npcId, humeur }] : [];
  });
  if (humeurs.length > 0) {
    const scene = await getSceneState(supabase, params.campaignId);
    const apres = scene ? avecHumeurs(scene, humeurs) : null;
    if (scene && apres && apres !== scene) {
      await putSceneState(supabase, { campaignId: params.campaignId, state: apres, updatedBy: params.callerId });
      resultat.humeurs = humeurs.length;
    }
  }

  const paroles = params.observations.filter((o) => o.kind === "speech" && UUID.test(o.npcId));
  if (paroles.length > 0) {
    const blocs = await listBlocksByTypesForEntities(supabase, [...new Set(paroles.map((p) => p.npcId))], ["personality"]);
    for (const parole of paroles) {
      const bloc = blocs.find((b) => b.entity_id === parole.npcId);
      const fiche = bloc ? zPersonalityBlockData.safeParse(bloc.data) : null;
      if (fiche?.success && parlerConnu(fiche.data.speech)) {
        const { revealed } = await revealFacets(supabase, { campaignId: params.campaignId, entityId: parole.npcId, facets: ["speech"], userId: null, sourceEventId: params.sessionEventId });
        resultat.paroles.decouvertes += revealed.length;
        continue;
      }
      await proposeWorldNote(supabase, {
        worldId: params.worldId,
        campaignId: params.campaignId,
        sessionId: params.sessionId,
        sessionEventId: params.sessionEventId,
        entityId: parole.npcId,
        text: `Façon de parler : ${parole.text.trim()}`,
        aspect: "recit",
        callerId: params.callerId,
      });
      resultat.paroles.notees += 1;
    }
  }
  return resultat;
}
