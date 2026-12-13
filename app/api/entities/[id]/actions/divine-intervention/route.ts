import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { divineInterventionSpellsSchema } from "@/lib/characterActions/schemas";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { sortsDInterventionDuClerc } from "@/src/server/services/sortsDIntervention";
import type { Locale } from "@/src/i18n/request";

/**
 * V4-171 (esquisse 3A) — les sorts de clerc que l'Intervention divine peut
 * lancer, préparés ou non, pour la rangée de la table ; lue au toucher.
 * Lecture seule, droits de la fiche (`guardSheetActionRoute`) ; le lancer est
 * revérifié par `castSpell` (`interventionPermise`).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, divineInterventionSpellsSchema);
  if (!guard.ok) return guard.response;
  const { supabase, entityId, body } = guard;
  const locale = (await getLocale()) as Locale;
  const ctx = await resolveCharacterActionContext(supabase, entityId, body.campaignId, locale);
  if (!ctx) return NextResponse.json({ error: "Fiche de personnage introuvable." }, { status: 404 });
  return NextResponse.json(await sortsDInterventionDuClerc(supabase, { ctx, campaignId: body.campaignId, locale }), { status: 200 });
}
