import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { pratiqueVue, type PratiqueVue } from "@/src/core/rules/fichePratique";
import { languesConnues, pageDesLangues } from "@/src/core/rules/langues";
import type { RuntimeState } from "@/src/core/schemas/runtimeState";
import { parlersDIci } from "@/src/core/worldgen/parlers";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { CharacterActionContext } from "@/src/server/services/characterActions";

/**
 * V5-27 — ce que la fiche sans classe montre de la pratique ; `undefined` avec
 * un jeu de règles à classes. Coût (docs/QUOTAS.md) : rien de plus que la
 * fiche, sauf une lecture de la scène quand des langues ont des heures.
 */
export async function pratiqueDeLaFiche(supabase: SupabaseClient<Database>, ctx: CharacterActionContext, etat: RuntimeState): Promise<PratiqueVue | undefined> {
  if (!ctx.competences) return undefined;
  const { catalogue, lecteur, dons, langues = {} } = ctx.competences;
  const scene = ctx.campaignId && Object.keys(langues).length > 0 ? await getSceneState(supabase, ctx.campaignId) : null;
  const page = pageDesLangues(scene);
  const noms = new Map([...(languesConnues(scene, ctx.entityId) ?? []), ...(page ? parlersDIci(page) : [])].map((l) => [l.key, l.name]));
  return pratiqueVue({
    catalogue, lecteur, dons,
    fiches: ctx.sheet.competences ?? [],
    pratique: etat.practice,
    heures: etat.practice?.hours ?? {},
    nomDeLaLangue: (cle) => noms.get(cle) ?? "Une langue d'ailleurs",
  });
}
