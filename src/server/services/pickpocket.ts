import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { annoncerLesDecouvertes, resoudreLesVols, tentativesContreLePersonnage } from "@/src/core/rules/sceneLife";
import { changeCurrency, readInventorySnapshot } from "@/src/server/services/inventoryActions";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-39 — Le vol à la tire dans le tour (`specs/vie-du-monde.md` §7.5).
 *
 * Appelé par la boucle du tour juste après que l'horloge a avancé. D'abord
 * les manques déjà en attente qui doivent se dire maintenant (l'heure est
 * venue, ou la bourse sert ce tour), puis les vols des heures qui viennent
 * de passer. Un vol remarqué devient un fait du tour ; un vol non remarqué
 * retire les pièces (une révision du bloc `inventory`, par le même chemin
 * que la bourse de la fiche) et ne dit rien.
 *
 * Coût (docs/QUOTAS.md) : aucune requête tant qu'aucun vol n'est tenté, ce
 * qui est l'immense majorité des tours ; une tentative lit l'inventaire et le
 * système monétaire, et un vol réussi écrit une révision. « Annuler ce
 * tour » remet l'inventaire et la scène relevés avant le tour.
 */
export async function volsDuTour(
  supabase: TypedClient,
  params: {
    scene: SceneState;
    /** L'heure de la scène avant que l'horloge avance. */
    depuis: { day: number; hour: number };
    perceptionPassive: number;
    /** Faux pendant un sommeil : seules les découvertes en attente comptent. */
    volsPossibles: boolean;
    /** Le personnage paie ou reçoit quelque chose ce tour. */
    bourseUtilisee: boolean;
    entityId: string;
    campaignId: string;
    callerId: string;
  }
): Promise<{ scene: SceneState; faits: string[] }> {
  const annonce = annoncerLesDecouvertes(params.scene, params.bourseUtilisee);
  const tentatives = params.volsPossibles ? tentativesContreLePersonnage(annonce.scene, params.depuis) : [];
  if (tentatives.length === 0) return annonce;

  const inventaire = await readInventorySnapshot(supabase, params.entityId);
  if (!inventaire) return annonce;
  const issue = resoudreLesVols(annonce.scene, tentatives, params.perceptionPassive, inventaire.currency);
  if (Object.keys(issue.delta).length > 0) {
    const system = await readCurrencySystemForEntity(supabase, { entityId: params.entityId, campaignId: params.campaignId });
    const ecrit = await changeCurrency(supabase, { entityId: params.entityId, delta: issue.delta, actorUserId: params.callerId, system });
    if ("error" in ecrit) {
      // Pas de manque à découvrir pour des pièces qui n'ont pas quitté la bourse.
      console.error("Vol à la tire non appliqué à l'inventaire", params.entityId, ecrit.error);
      return { scene: annonce.scene, faits: [...annonce.faits, ...issue.faits] };
    }
  }
  return { scene: issue.scene, faits: [...annonce.faits, ...issue.faits] };
}
