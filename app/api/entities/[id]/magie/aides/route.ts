import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { entityCampaignQuerySchema, searchParamsToObject } from "@/lib/queryParams/schemas";
import { createClient } from "@/lib/supabase/server";
import type { Locale } from "@/src/i18n/request";
import { canUserEditEntityById } from "@/src/server/services/permissions";
import { aidesALaTable } from "@/src/server/services/rituelALaTable";

const zEntityIdParams = z.object({ id: z.string().uuid() });

/** V5-42 : qui peut prêter ses points à un rituel de cette entité ; seulement des fiches que l'appelant tient. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const adresse = zEntityIdParams.safeParse(await params);
  const requete = entityCampaignQuerySchema.safeParse(searchParamsToObject(request.nextUrl.searchParams));
  if (!adresse.success || !requete.success || !requete.data.campaignId) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const entityId = adresse.data.id;
  if (!(await canUserEditEntityById(supabase, { entityId, userId: user.id }))) return NextResponse.json({ error: "Cette fiche n'est pas la tienne." }, { status: 403 });

  const aides = await aidesALaTable(supabase, { entityId, campaignId: requete.data.campaignId, userId: user.id, locale: (await getLocale()) as Locale });
  return NextResponse.json({ aides: aides.map(({ entityId: id, nom, reste }) => ({ id, nom, reste })) });
}
