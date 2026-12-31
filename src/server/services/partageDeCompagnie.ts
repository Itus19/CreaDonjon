import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { enRoute, partagerLaPrime, pourTous } from "@/src/core/rules/compagnie";
import { gageDuJour, villeDesServices } from "@/src/core/economie/services";
import { SERVICES_SRD } from "@/src/core/rules/servicesSrd";
import { COMPAGNIES_FR } from "@/src/i18n/compagniesFr";
import { formatCpFr } from "@/src/i18n/fr";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { bouger } from "@/src/server/services/maisonDuPersonnage";
import { dire } from "@/src/server/services/recueilDesFaits";

type TypedClient = SupabaseClient<Database>;

const enPhrase = (texte: string) => dire({ sorte: "guilde", texte });
const somme = (cp: number) => (cp > 0 ? formatCpFr(cp) : null);

/**
 * V4-354 (`specs/societes.md` §11.7) — une quête réussie, vue de la compagnie :
 * la prime, déjà dans la bourse du personnage, se partage comme convenu.
 *
 * Coût : la scène à chaque quête réussie ; avec une compagnie en route, la
 * bourse (une révision du sac) et la scène.
 */
export async function partagerAvecLesSiens(supabase: TypedClient, p: { campaignId: string; callerId: string; playerEntityId: string; sommeCp: number }): Promise<string[]> {
  const scene = await getSceneState(supabase, p.campaignId);
  const c = scene?.compagnies?.[p.playerEntityId];
  if (!scene || !c || enRoute(c).length === 0) return [];
  const ville = scene.life && scene.life.locationId === scene.locationId ? villeDesServices(scene.life.settlement) : null;
  const partage = p.sommeCp > 0 ? partagerLaPrime(c, { sommeCp: p.sommeCp, jour: scene.time.day, gageCp: gageDuJour(ville, true, SERVICES_SRD) }) : null;
  const paye = partage !== null && (await bouger(supabase, { pcEntityId: p.playerEntityId, campaignId: p.campaignId, callerId: p.callerId }, partage.auPersonnageCp - p.sommeCp));
  const compagnie = pourTous(partage && paye ? partage.compagnie : c, "quete_reussie");
  await putSceneState(supabase, { campaignId: p.campaignId, state: { ...scene, compagnies: { ...scene.compagnies, [p.playerEntityId]: compagnie } }, updatedBy: p.callerId });
  if (!partage || !paye) return [];
  return [enPhrase(COMPAGNIES_FR.parts({ siens: partage.parts.map((x) => ({ nom: x.nom, somme: formatCpFr(x.cp) })), personnage: somme(partage.auPersonnageCp), caisse: somme(partage.aLaCaisseCp) }))];
}
