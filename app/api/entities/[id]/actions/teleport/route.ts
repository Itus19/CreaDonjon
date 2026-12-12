import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { teleportParJetonSchema } from "@/lib/characterActions/schemas";
import { getCampaign } from "@/src/server/services/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { teleporterParLeJeton, type TeleportParJetonRefus } from "@/src/server/services/teleportationTable";
import type { Locale } from "@/src/i18n/request";

const MESSAGES: Record<TeleportParJetonRefus, { status: number; error: string }> = {
  invalid_token: { status: 400, error: "Cette téléportation n'est plus valable : pose le jeton à la main." },
  used: { status: 409, error: "Cette téléportation a déjà été posée." },
  not_running: { status: 409, error: "Aucun combat en cours sur le plan." },
  not_found: { status: 404, error: "Ton jeton n'est pas sur le plan." },
  too_far: { status: 409, error: "Ce point est hors de portée de la téléportation." },
  occupied: { status: 409, error: "Ce point est déjà occupé : choisis un espace libre." },
  unseen: { status: 409, error: "Tu ne vois pas ce point : la téléportation exige un espace que tu vois." },
  refused: { status: 403, error: "Placement refusé." },
};

/**
 * V4-147 (esquisse A) — « Choisir sur le plan » de la fenêtre « la cible
 * bouge », après un sort de téléportation lancé depuis la fiche (Foulée
 * brumeuse). Garde commune des actions de fiche (`canEditEntity`), entrée Zod ;
 * le jeton signé dit la portée, le serveur vérifie le point et l'écrit.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, teleportParJetonSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;
  const campaign = await getCampaign(supabase, body.campaignId);
  if (!campaign) return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });
  const callerIsGm = await isWorldAdmin(supabase, { worldId: campaign.worldId, userId });
  const locale = (await getLocale()) as Locale;
  const fiche = await resolveCharacterActionContext(supabase, entityId, body.campaignId, locale);
  if (!fiche) return NextResponse.json({ error: "Fiche de personnage introuvable." }, { status: 404 });
  const result = await teleporterParLeJeton(supabase, { campaignId: body.campaignId, entityId, jeton: body.jeton, destination: body.destination, fiche, callerIsGm, userId, locale });
  if (!result.ok) {
    const { status, error } = MESSAGES[result.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json(result, { status: 200 });
}
