import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { entityCampaignQuerySchema, searchParamsToObject } from "@/lib/queryParams/schemas";
import { createClient } from "@/lib/supabase/server";
import type { Locale } from "@/src/i18n/request";
import { atelierDeMagieVu } from "@/src/server/services/atelierDeMagie";

const zEntityIdParams = z.object({ id: z.string().uuid() });

/** V5-33 : l'atelier de sorts et le grimoire de cette entité, sous les droits de qui les lit ; 404 quand la magie vient des règles. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const adresse = zEntityIdParams.safeParse(await params);
  const requete = entityCampaignQuerySchema.safeParse(searchParamsToObject(request.nextUrl.searchParams));
  if (!adresse.success || !requete.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const vu = await atelierDeMagieVu(supabase, { entityId: adresse.data.id, campaignId: requete.data.campaignId ?? null, userId: user.id, locale: (await getLocale()) as Locale });
  return vu ? NextResponse.json(vu) : NextResponse.json({ error: "Dans cette partie, la magie ne se compose pas." }, { status: 404 });
}
