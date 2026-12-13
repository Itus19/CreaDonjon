import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { quiveringPalmSchema } from "@/lib/characterActions/schemas";
import { getCampaign } from "@/src/server/services/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { finirLesVibrationsALaTable, lireVibrations } from "@/src/server/services/paumeVibratoireALaTable";
import type { Locale } from "@/src/i18n/request";

/**
 * V4-172 (esquisse 3A) — la Paume vibratoire à la table : les créatures qui
 * vibrent des coups de ce moine, et « Achever ▸ » ou « Laisser ». Les droits
 * sont ceux de la fiche (`guardSheetActionRoute`) ; le moteur revérifie que la
 * créature vibre de CE moine avant toute sauvegarde.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, quiveringPalmSchema);
  if (!guard.ok) return guard.response;
  const { supabase, entityId, body, userId } = guard;
  const campaign = await getCampaign(supabase, body.campaignId);
  if (!campaign) return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });
  const locale = (await getLocale()) as Locale;
  const ctx = await resolveCharacterActionContext(supabase, entityId, body.campaignId, locale);
  if (!ctx) return NextResponse.json({ error: "Fiche de personnage introuvable." }, { status: 404 });
  const callerIsGm = await isWorldAdmin(supabase, { worldId: campaign.worldId, userId });

  if (body.geste === "lire") return NextResponse.json({ vibrations: await lireVibrations(supabase, { ctx, campaignId: body.campaignId, callerIsGm }) }, { status: 200 });
  const r = await finirLesVibrationsALaTable(supabase, { ctx, campaignId: body.campaignId, callerId: userId, callerIsGm, locale, participantId: body.participantId, achever: body.geste === "achever" });
  if (!r.ok) return NextResponse.json({ error: r.reason === "not_vibrating" ? "Cette créature ne vibre pas des coups de ce moine." : `Paume vibratoire refusée (${r.detail ?? "inconnu"}).` }, { status: r.reason === "not_vibrating" ? 409 : 422 });
  return NextResponse.json({ ok: true, faits: r.faits }, { status: 200 });
}
