import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { lireLeTableau } from "@/src/server/services/tableauDuPouvoir";

const zDemande = z.object({ campaignId: z.string().uuid(), id: z.string().min(1).max(160) });

/**
 * V4-300 — le tableau d'une fonction que le personnage tient : ce qui est en
 * vigueur, ce qu'on peut prendre, l'effet attendu. Lu quand on l'ouvre, jamais
 * en sondage (docs/QUOTAS.md). Un groupe qui se cache n'y est jamais (règle 5).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const demande = zDemande.safeParse({ ...(await params), id: request.nextUrl.searchParams.get("id") });
  if (!demande.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const lu = await lireLeTableau(supabase, { ...demande.data, userId: user.id });
  if ("refus" in lu) return NextResponse.json({ error: lu.refus === "introuvable" ? "Partie introuvable." : "Cette partie n'est pas la tienne." }, { status: lu.refus === "introuvable" ? 404 : 403 });
  return NextResponse.json(lu, { status: 200 });
}
