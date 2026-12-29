import { NextResponse, type NextRequest } from "next/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { hpChangeSchema } from "@/lib/characterActions/schemas";
import { getLocale } from "next-intl/server";
import type { Locale } from "@/src/i18n/request";
import { changeHp } from "@/src/server/services/characterActions";
import { brancherLesEclats } from "@/src/server/services/zonesALaTable";

// V4-258 : une créature convoquée qui part d'ici peut exploser (`eclatsDesConvoques.ts`).
brancherLesEclats();

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, hpChangeSchema, "hp");
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;

  const locale = (await getLocale()) as Locale;
  await changeHp(supabase, {
    entityId,
    campaignId: body.campaignId,
    delta: body.delta,
    actorUserId: userId,
    locale,
  });

  return new NextResponse(null, { status: 204 });
}
