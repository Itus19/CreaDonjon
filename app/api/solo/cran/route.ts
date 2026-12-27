import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { conseilDeCran } from "@/src/server/services/conseilDeCran";

/**
 * V4-17 — Le cran du récit conseillé à la personne connectée, d'après la
 * vitesse de ses derniers récits. Lecture seule et propre à l'appelant : aucune
 * entrée, donc aucun schéma Zod à poser (règle 4).
 */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  return NextResponse.json({ conseil: await conseilDeCran(supabase, user.id) });
}
