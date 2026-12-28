import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { creaturesCharmeesALaTable } from "@/src/server/services/charmesALaTable";

const zParams = z.object({ campaignId: z.string().uuid() });
const zQuery = z.object({ entityId: z.string().uuid() });

/**
 * V4-195 (Charmé à la table, esquisse A) — les créatures du combat en cours que ce personnage a charmées,
 * pour les pastilles « Charmé par toi » d'un test social. Vide sans combat. Le service tranche l'accès.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const parsed = zParams.safeParse(await params);
  const query = zQuery.safeParse({ entityId: request.nextUrl.searchParams.get("entityId") });
  if (!parsed.success || !query.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  try {
    const charmees = await creaturesCharmeesALaTable(supabase, { campaignId: parsed.data.campaignId, userId: user.id, entityId: query.data.entityId });
    return NextResponse.json({ charmees }, { status: 200 });
  } catch (e) {
    console.error("Créatures charmées illisibles", parsed.data.campaignId, e);
    return NextResponse.json({ error: "Créatures charmées illisibles." }, { status: 500 });
  }
}
