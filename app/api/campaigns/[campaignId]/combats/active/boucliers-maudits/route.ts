import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { porteursDuBouclier } from "@/src/server/services/boucliersMaudits";

const zParams = z.object({ campaignId: z.string().uuid() });

/**
 * V4-95 (esquisse A) — les personnages du combat en cours qui portent le Bouclier d'attraction des projectiles
 * maudit, pour la pastille de l'outil de dés du MJ. MJ seulement ; le service tranche tout.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const parsed = zParams.safeParse(await params);
  if (!parsed.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const porteurs = await porteursDuBouclier(supabase, { campaignId: parsed.data.campaignId, userId: user.id });
  if (porteurs === "forbidden") return NextResponse.json({ error: "Réservé au MJ." }, { status: 403 });
  return NextResponse.json({ porteurs }, { status: 200 });
}
