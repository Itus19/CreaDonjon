import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { avancerApresLesReposEnAttente, minuteDeJeu, type MomentDAffliction } from "@/src/core/rules/afflictions";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { effetsDesPorteurs, epuisementDuPorteur, jetsDuPorteur, jouerLaConsequence, porteursDeLaCampagne } from "@/src/server/services/afflictionsEnBase";

/** Les sorts qui soignent une affliction (`REMEDES` du noyau dit ce que chacun lève). */
const SORTS_REMEDES = ["lesser-restoration", "greater-restoration", "heal"] as const;
type SortRemede = (typeof SORTS_REMEDES)[number];

export const estUnRemede = (cle: string): cle is SortRemede => (SORTS_REMEDES as readonly string[]).includes(cle);

/**
 * V4-218 — Restauration partielle, Restauration suprême ou Guérison lancée en
 * solo agit aussi sur ce que les afflictions tiennent : le sevrage, un poison,
 * la peur. Même règle que le « remède » du MJ. `cible` : la clé d'un porteur
 * (l'entité du personnage, ou `participant:<id>`) ; une personne sans fiche de
 * jeu n'a pas d'affliction, rien ne se passe.
 */
export async function soignerParLeSort(supabase: SupabaseClient<Database>, p: { campaignId: string; worldId: string; callerId: string; cible: string; sort: SortRemede }): Promise<string[]> {
  const { porteurs, combatId } = await porteursDeLaCampagne(supabase, p.campaignId);
  const porteur = porteurs.find((x) => x.cle === p.cible);
  if (!porteur) return [];
  const effets = await effetsDesPorteurs(supabase, p.campaignId, [porteur]);
  if (!effets.some((e) => e.affliction)) return [];
  const [scene, jets, niveau] = await Promise.all([
    getSceneState(supabase, p.campaignId),
    jetsDuPorteur(supabase, { campaignId: p.campaignId, worldId: p.worldId, porteur, moteur: MOTEUR_DES_AFFLICTIONS }),
    epuisementDuPorteur(supabase, { campaignId: p.campaignId, porteur, effets }),
  ]);
  const moment: MomentDAffliction = { kind: "remede", porteur: porteur.cle, remede: p.sort, maintenant: scene ? minuteDeJeu(scene.time) : 0 };
  const consequence = avancerApresLesReposEnAttente(effets, moment, porteur.cle, jets, { qui: () => porteur.nom, epuisement: () => niveau });
  return jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs: [porteur], consequence, avant: effets, note: "Remède", moteur: MOTEUR_DES_AFFLICTIONS });
}
