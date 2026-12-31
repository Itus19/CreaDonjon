import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { WORLD_TIMELINE_KIND } from "@/src/core/timeline/worldTimeline";
import { reglagesFixes } from "@/src/core/campaigns/registreDesReglages";
import { avecLesReglages, zReglagesDuMonde, type ReglagesDuMonde } from "@/src/core/worldgen/reglagesDuMonde";
import { getWorldSettingsRaw } from "@/src/server/repos/blocks";
import { listEntitiesByKinds } from "@/src/server/repos/entities";
import { getWorldOwnerId } from "@/src/server/repos/worlds";
import { ecrireLeMonde, lireLeMondeEtSesBlocs } from "@/src/server/services/carteDuMonde";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-277 — les réglages de l'histoire d'un monde généré, lus et changés en
 * cours de partie. Coût (docs/QUOTAS.md) : la lecture, une requête de quelques
 * octets par ouverture du solo ; le changement, la carte lue et réécrite, à
 * chaque geste de la personne qui mène.
 */

/** `null` : un monde sans carte n'a pas d'histoire à régler. */
export async function lireLesReglagesDuMonde(supabase: TypedClient, worldId: string): Promise<ReglagesDuMonde | null> {
  const brut = await getWorldSettingsRaw(supabase, worldId);
  if (!brut) return null;
  const lu = zReglagesDuMonde.safeParse(Object.fromEntries(Object.entries(brut).filter(([, v]) => v !== null)));
  if (!lu.success) console.error("Réglages du monde illisibles", worldId, lu.error.issues.slice(0, 3));
  return lu.success ? lu.data : {};
}

/** Le changement vaut dès l'année suivante de l'histoire : le passé ne se réécrit pas. */
export async function changerLesReglagesDuMonde(supabase: TypedClient, p: { worldId: string; userId: string; patch: ReglagesDuMonde }): Promise<"ok" | "fixed" | "forbidden" | "not_found" | "conflict"> {
  if (reglagesFixes(p.patch).length > 0) return "fixed";
  if ((await getWorldOwnerId(supabase, p.worldId)) !== p.userId) return "forbidden";
  const [frise] = await listEntitiesByKinds(supabase, p.worldId, [WORLD_TIMELINE_KIND]);
  if (!frise) return "not_found";
  for (let essai = 0; essai < 2; essai++) {
    const { carte } = await lireLeMondeEtSesBlocs(supabase, frise.id);
    if (!carte) return "not_found";
    const ecrit = await ecrireLeMonde(supabase, { carte, suivant: { ...carte.tire, world: avecLesReglages(carte.tire.world, p.patch) }, parties: ["carte"], userId: p.userId });
    if (ecrit.ok) return "ok";
    if (ecrit.reason !== "conflict") return ecrit.reason;
  }
  return "conflict";
}
