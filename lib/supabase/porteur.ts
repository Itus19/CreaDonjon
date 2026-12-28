import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

/**
 * V4-4 — le client d'une personne connue par son jeton d'accès (en-tête
 * `Authorization`), sans cookie : un poste qui parle au portail. Clé publique
 * et RLS de cette personne, rien de plus.
 */
export function createClientDuPorteur(jeton: string) {
  return createSupabaseClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${jeton}` } },
  });
}
