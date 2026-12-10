import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { summonChoicesSchema } from "@/lib/characterActions/schemas";
import { getCampaign } from "@/src/server/services/campaigns";
import { formesAuLancer } from "@/src/server/services/formesAuLancer";
import type { Locale } from "@/src/i18n/request";

/**
 * V4-122 — les formes qu'une convocation laisse choisir au lancer (Appel de
 * familier : les formes du sort, et les autres bêtes de FP 0 du wiki),
 * nommées, pour la rangée de formes de l'onglet Actions. Lecture seule ; le
 * choix est revérifié par `activateFeature` au lancer.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, summonChoicesSchema);
  if (!guard.ok) return guard.response;
  const { supabase, body } = guard;
  const campaign = await getCampaign(supabase, body.campaignId);
  if (!campaign) return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });
  const locale = (await getLocale()) as Locale;
  const formes = await formesAuLancer(supabase, { worldId: campaign.worldId, ruleKey: body.ruleKey, locale });
  return NextResponse.json(formes, { status: 200 });
}
