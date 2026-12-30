import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { lireLeCarnet } from "@/src/server/services/recapitulatif";

const zParams = z.object({ campaignId: z.string().uuid(), avant: z.coerce.number().int().min(1).nullable() });

/**
 * V4-322 — Le carnet du personnage : ses journées finies, racontées par le moteur
 * d'après ce qu'il a vécu ou appris (règle 5). Lu quand on ouvre le volet Notes
 * et à chaque « plus ancien » (des gestes), jamais en sondage (docs/QUOTAS.md).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const adresse = zParams.safeParse({ ...(await params), avant: request.nextUrl.searchParams.get("avant") });
  if (!adresse.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const lu = await lireLeCarnet(supabase, { ...adresse.data, userId: user.id });
  if ("refus" in lu) return NextResponse.json({ error: lu.refus === "introuvable" ? "Partie introuvable." : "Cette partie n'est pas la tienne." }, { status: lu.refus === "introuvable" ? 404 : 403 });
  return NextResponse.json(lu, { status: 200 });
}
