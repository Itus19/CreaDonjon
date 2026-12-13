import { NextResponse, type NextRequest } from "next/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { gazeLinkSchema } from "@/lib/characterActions/schemas";
import { getCampaign } from "@/src/server/services/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { lienDePerception } from "@/src/server/services/familierALaTable";

/**
 * V4-138 (esquisse 3A) — la créature liée par la Perception transférée de ce
 * personnage, dans le combat en cours : le bandeau de l'écran de combat et la
 * pastille « Depuis » du lancer de sort. Lecture seule ; droits de la fiche
 * (`guardSheetActionRoute`) ; entrée Zod. Le lien est revérifié au lancer.
 * Coût : le combat, ses lignes et ses effets, à la demande de l'écran.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, gazeLinkSchema);
  if (!guard.ok) return guard.response;
  const { supabase, entityId, body, userId } = guard;
  const campaign = await getCampaign(supabase, body.campaignId);
  if (!campaign) return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });
  const callerIsGm = await isWorldAdmin(supabase, { worldId: campaign.worldId, userId });
  return NextResponse.json({ lie: await lienDePerception(supabase, { entityId, campaignId: body.campaignId, callerIsGm }) }, { status: 200 });
}
