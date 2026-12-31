import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { lireTesCharges } from "@/src/server/services/charges";

const zParams = z.object({ campaignId: z.string().uuid() });

/**
 * V4-299 — « Mes charges » : ce que le personnage tient, ses comptes et ses
 * décisions. Filtré côté serveur : ni incident à venir, ni ce qui manque dans
 * des livres qu'il n'a pas ouverts (règle 5). Lu quand on ouvre le volet, et
 * après un tour s'il est resté ouvert ; jamais en sondage (docs/QUOTAS.md).
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const adresse = zParams.safeParse(await params);
  if (!adresse.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const lu = await lireTesCharges(supabase, { campaignId: adresse.data.campaignId, userId: user.id });
  if ("refus" in lu) return NextResponse.json({ error: lu.refus === "introuvable" ? "Partie introuvable." : "Cette partie n'est pas la tienne." }, { status: lu.refus === "introuvable" ? 404 : 403 });
  return NextResponse.json(lu, { status: 200 });
}
