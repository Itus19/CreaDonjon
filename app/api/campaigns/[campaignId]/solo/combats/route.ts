import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { lireCombatsDuVolet } from "@/src/server/services/soloCombatVolet";

const zParams = z.object({ campaignId: z.string().uuid() });

/**
 * V3.2-67 — Le volet Combat du solo : le combat en cours et l'historique.
 * Lu quand on ouvre le volet (un geste), jamais en sondage (docs/QUOTAS.md).
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const adresse = zParams.safeParse(await params);
  if (!adresse.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const lu = await lireCombatsDuVolet(supabase, { campaignId: adresse.data.campaignId, userId: user.id });
  if ("refus" in lu) return NextResponse.json({ error: lu.refus === "introuvable" ? "Partie introuvable." : "Cette partie n'est pas la tienne." }, { status: lu.refus === "introuvable" ? 404 : 403 });
  return NextResponse.json(lu, { status: 200 });
}
