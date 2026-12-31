import "server-only";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { isPlayerOnlyInWorld } from "@/src/server/services/permissions";

/**
 * V4-391 : une joueuse connectée qui ouvre le lien public va au wiki des
 * joueuses, où sont les règles. `null` : rester sur la vue publique (visite
 * anonyme, personne hors de ce monde, ou qui le mène et veut voir ce que le
 * public voit). Session de la personne, sous sa RLS — jamais la clé service.
 */
export async function adresseDuWikiJoueuse(params: {
  worldId: string;
  worldSlug: string;
  entitySlug: string | null;
}): Promise<string | null> {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return null;
  const world = await getWorldBySlug(supabase, params.worldSlug);
  if (!world || world.id !== params.worldId) return null;
  if (!(await isPlayerOnlyInWorld(supabase, { worldId: world.id, userId: user.id }))) return null;
  const base = `/m/${world.slug}/joueur/wiki`;
  return params.entitySlug ? `${base}/${params.entitySlug}` : base;
}
