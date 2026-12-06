import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { lireDerouleDuCombat } from "@/src/server/services/soloCombatVolet";

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });

/** V3.2-67 — Le déroulé d'un combat de la partie, round par round. Lu au clic sur un combat de l'historique. */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const adresse = zParams.safeParse(await params);
  if (!adresse.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const lu = await lireDerouleDuCombat(supabase, { ...adresse.data, userId: user.id });
  if ("refus" in lu) return NextResponse.json({ error: lu.refus === "introuvable" ? "Combat introuvable." : "Cette partie n'est pas la tienne." }, { status: lu.refus === "introuvable" ? 404 : 403 });
  return NextResponse.json(lu, { status: 200 });
}
