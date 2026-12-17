import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { reposLongDesPnj } from "@/src/server/services/malusDuRetour";

/**
 * V4-175 — la nuit passe aussi pour les PNJ : le « Repos long » de toute la table l'appelle une fois, après les PJ.
 * Le malus du retour d'entre les morts que porte un PNJ baisse d'un point (sauf s'il compte déjà ses jours sur
 * l'horloge de la scène). MJ seul ; un geste, jamais un sondage.
 */
const zParams = z.object({ campaignId: z.string().uuid() });
const zCorps = z.object({}).strict();

export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const p = zParams.safeParse(await params);
  if (!p.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const corps = zCorps.safeParse(await request.json().catch(() => null));
  if (!corps.success) return NextResponse.json({ error: "Corps invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const r = await reposLongDesPnj(supabase, { campaignId: p.data.campaignId, userId: user.id });
  if (r === "forbidden") return NextResponse.json({ error: "Réservé au MJ de la campagne." }, { status: 403 });
  return NextResponse.json(r, { status: 200 });
}
