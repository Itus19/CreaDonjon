import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { infligerReserveSchema } from "@/lib/characterActions/schemas";
import { infligerLaReserve, type InfligerRefus } from "@/src/server/services/reserveALaTable";
import { getCampaign } from "@/src/server/services/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import type { Locale } from "@/src/i18n/request";

/**
 * V4-118 (H4, esquisse table A) — « Infliger » une réserve de dégâts répartie
 * après le jet. Entrée Zod, droit d'agir sur la fiche du lanceur (garde
 * commune, `canEditEntity`), puis le service : seul ce que le serveur a signé
 * au jet s'inflige, une fois. Une lecture du combat et une écriture par cible
 * touchée, comme un jet ciblé.
 */
const MESSAGES: Record<InfligerRefus, string> = {
  token_invalid: "Cette réserve n'est plus valable : relance le geste.",
  token_used: "Cette réserve a déjà été infligée.",
  parts_invalid: "Ces parts dépassent la réserve ou le plafond par cible.",
  no_combat: "Le combat de cette réserve n'est plus en cours.",
};

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, infligerReserveSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;
  const campaign = await getCampaign(supabase, body.campaignId);
  if (!campaign) return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });
  const callerIsGm = await isWorldAdmin(supabase, { worldId: campaign.worldId, userId });
  const locale = (await getLocale()) as Locale;
  const result = await infligerLaReserve(supabase, { entityId, campaignId: body.campaignId, jeton: body.jeton, parts: body.parts, callerId: userId, callerIsGm, locale });
  if (!result.ok) return NextResponse.json({ error: MESSAGES[result.reason], reason: result.reason }, { status: result.reason === "token_used" ? 409 : 400 });
  return NextResponse.json(result, { status: 200 });
}
