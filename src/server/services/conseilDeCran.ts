import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { conseillerCran, type ConseilDeCran } from "@/src/core/ai/cransDuRecit";
import { listDerniersAppelsDuRecit } from "@/src/server/repos/aiUsage";
import { listMesuresDesRecits } from "@/src/server/repos/sessions";

/** Assez pour une médiane, peu pour suivre un changement de machine ou de réglage. */
const DERNIERS_RECITS = 6;

const zMesure = z.object({ modele: z.string(), ms: z.number(), jetons: z.number() });

/**
 * V4-17 — Le cran conseillé à ce compte, d'après ses derniers récits avec le
 * modèle qui sert maintenant (celui du dernier appel : une mesure d'un autre
 * modèle ne dit rien de celui-ci). `null` : rien à conseiller encore.
 *
 * Coût (docs/QUOTAS.md) : deux lectures de six lignes au plus, quand le réglage
 * s'affiche, jamais pendant un tour.
 */
export async function conseilDeCran(supabase: SupabaseClient<Database>, userId: string): Promise<ConseilDeCran | null> {
  const [appels, brutes] = await Promise.all([listDerniersAppelsDuRecit(supabase, userId, DERNIERS_RECITS), listMesuresDesRecits(supabase, userId, DERNIERS_RECITS)]);
  const modele = appels[0]?.model;
  if (modele === undefined) return null;
  const duModele = appels.filter((a) => a.model === modele);
  const mesures = brutes.flatMap((b) => {
    const lue = zMesure.safeParse(b);
    return lue.success && lue.data.modele === modele ? [{ ms: lue.data.ms, jetons: lue.data.jetons }] : [];
  });
  return conseillerCran({ mesures, appels: duModele.length, appelsSansReponse: duModele.filter((a) => a.outputTokens === 0).length });
}
