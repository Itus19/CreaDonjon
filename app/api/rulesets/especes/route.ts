import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { especesDuRuleset } from "@/src/server/services/longevites";
import { profilDuRuleset } from "@/src/server/services/profilDuRuleset";
import { sortsDuRuleset } from "@/src/server/services/sortsDuRuleset";

const zDemande = z.object({ ruleset: z.guid().optional() });

/**
 * V4-41, V4-419 — les espèces qu'un peuple peut avoir et ce qu'elles vivent,
 * lues dans le jeu de règles demandé (le SRD 5.2 sans choix). Demandée une
 * fois par ruleset, par l'écran qui prépare un monde. V4-417 : avec un
 * ruleset, son profil et ce qu'il contient, d'où viennent les défauts. V5-38 :
 * quand la magie vient du monde, les sorts que son histoire peut trouver.
 */
export async function GET(request: NextRequest) {
  const demande = zDemande.safeParse({ ruleset: request.nextUrl.searchParams.get("ruleset") ?? undefined });
  if (!demande.success) return NextResponse.json({ error: "Jeu de règles invalide." }, { status: 400 });
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const { ruleset } = demande.data;
  const [especes, profil, sorts] = await Promise.all([especesDuRuleset(supabase, ruleset), ruleset ? profilDuRuleset(supabase, ruleset) : null, ruleset ? sortsDuRuleset(supabase, ruleset) : []]);
  return NextResponse.json({ especes, ...(profil ?? {}), ...(sorts.length > 0 ? { sorts } : {}) });
}
