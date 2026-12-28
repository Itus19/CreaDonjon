import { NextResponse } from "next/server";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { especesDeLaBase } from "@/src/server/services/longevites";

/**
 * V4-41 — les espèces qu'un peuple d'une carte peut avoir, et ce qu'elles
 * vivent (fiches de la base officielle). Demandée une fois, quand une carte
 * vient d'être lue ; aucune entrée à valider.
 */
export async function GET() {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  return NextResponse.json({ especes: await especesDeLaBase(supabase) });
}
