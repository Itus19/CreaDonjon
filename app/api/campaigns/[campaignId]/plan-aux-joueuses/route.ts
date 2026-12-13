import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { writePlanMontre } from "@/src/server/services/tableSettings";

/**
 * V4-174 — le MJ montre ou cache le plan du combat aux joueuses du jeu à
 * distance. Écriture réservée au MJ (la RLS de `campaigns` le revérifie) ; la
 * barrière des positions est côté serveur, dans la vue des joueuses.
 */
const zParams = z.object({ campaignId: z.string().uuid() });
const zCorps = z.object({ shown: z.boolean() }).strict();

export async function PUT(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const p = zParams.safeParse(await params);
  if (!p.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const corps = zCorps.safeParse(await request.json().catch(() => null));
  if (!corps.success) return NextResponse.json({ error: "Corps invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const result = await writePlanMontre(supabase, { userId: user.id, campaignId: p.data.campaignId, shown: corps.data.shown });
  if (result === "forbidden") return NextResponse.json({ error: "Réservé au MJ de la campagne." }, { status: 403 });
  if (result === "not_found") return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });
  return NextResponse.json({ shown: result.remote_plan_shown }, { status: 200 });
}
