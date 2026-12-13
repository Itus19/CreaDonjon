import { NextResponse, type NextRequest } from "next/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { effectOrderSchema } from "@/lib/characterActions/schemas";
import { changerOrdreDesEffets } from "@/src/server/services/characterActions";

/** V4-183 (choix A de l'auteur) : l'ordre des effets simultanés, posé d'avance. Le droit d'éditer la fiche suffit, comme l'équipement. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, effectOrderSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;
  await changerOrdreDesEffets(supabase, { entityId, campaignId: body.campaignId, preference: body.preference, actorUserId: userId });
  return new NextResponse(null, { status: 204 });
}
