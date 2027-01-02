import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { cleParCote } from "@/lib/supabase/cote";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { epoqueDesRegles } from "@/src/server/repos/epoqueDesRegles";

/**
 * V4-124, V4-420 — ce qu'un ruleset dit et qui se relit à chaque tour (ses
 * états, ses langues), gardé en mémoire du processus cinq minutes. Une écriture
 * des règles par l'app la rend périmée ; une autre instance attend la fin.
 *
 * Partager entre personnes est sans risque : la donnée d'un ruleset est la même
 * pour toute la table, et seul un appelant qui a déjà pu lire la campagne (RLS)
 * arrive jusqu'ici.
 *
 * V5-72 : sur l'app installée, la clé porte le côté du client. Les règles
 * officielles ont le même identifiant dans les deux bases.
 */
const DUREE_MS = 5 * 60 * 1000;

export interface EnMemoire<T> {
  expire: number;
  /** L'époque des règles à la lecture : une écriture de l'app depuis la rend périmée. */
  epoque: number;
  valeur: Promise<T>;
}

export function retenir<T>(memoire: Map<string, EnMemoire<T>>, supabase: SupabaseClient<Database>, pour: string, lire: () => Promise<T>): Promise<T> {
  const cle = cleParCote(supabase, pour);
  const connu = memoire.get(cle);
  if (connu && connu.expire > Date.now() && connu.epoque === epoqueDesRegles()) return connu.valeur;
  const valeur = lire();
  memoire.set(cle, { expire: Date.now() + DUREE_MS, epoque: epoqueDesRegles(), valeur });
  // Une lecture en échec n'est pas gardée ; l'erreur atteint toujours l'appelant.
  valeur.then(undefined, () => memoire.delete(cle));
  return valeur;
}

const parCampagne = new Map<string, EnMemoire<string | null>>();

/** Le ruleset d'une campagne ; `null` si elle est introuvable. */
export const rulesetDeLaCampagne = (supabase: SupabaseClient<Database>, campaignId: string): Promise<string | null> =>
  retenir(parCampagne, supabase, campaignId, async () => (await getCampaignById(supabase, campaignId))?.ruleset_id ?? null);

/** Pour les tests : tout oublier. */
export const oublierLesCampagnes = (): void => parCampagne.clear();
