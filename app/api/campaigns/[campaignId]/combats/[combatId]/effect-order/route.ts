import { NextResponse, type NextRequest } from "next/server";
import { guardCombatRoute } from "@/lib/combats/routeGuard";
import { effectOrderParticipantSchema } from "@/lib/combats/schemas";
import { poserOrdreDuMonstre } from "@/src/server/services/combatActionsRestantes";

/** V4-185 : l'ordre des effets simultanés d'un monstre, posé par le MJ (MJ seulement, comme toute route gardée du combat). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const guard = await guardCombatRoute(params);
  if (!guard.ok) return guard.response;
  const body = await request.json().catch(() => null);
  const parsed = effectOrderParticipantSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  const ok = await poserOrdreDuMonstre(guard.supabase, { campaignId: guard.params.campaignId, combatId: guard.params.combatId!, ...parsed.data, userId: guard.userId });
  if (!ok) return NextResponse.json({ error: "Combat ou participant introuvable." }, { status: 404 });
  return new NextResponse(null, { status: 204 });
}
