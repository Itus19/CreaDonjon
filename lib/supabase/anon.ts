import "server-only";
import type { Cote } from "@/lib/poste/cote";
import { construireSansCookie } from "@/lib/supabase/cote";

/**
 * Client ANONYME côté serveur, sans cookie ni session (V3.1-84). Pour les
 * seules lectures publiques par nature, mises en cache entre les requêtes
 * (`unstable_cache` ne peut pas lire les cookies) : l'identité de
 * l'application, que la RLS ouvre à `anon`. Il voit exactement ce que voit
 * un visiteur non connecté, rien de plus : jamais la clé service.
 * Le côté se donne : sous `unstable_cache`, aucun en-tête ne se lit.
 */
export const createAnonClient = (cote: Cote) => construireSansCookie(cote);
