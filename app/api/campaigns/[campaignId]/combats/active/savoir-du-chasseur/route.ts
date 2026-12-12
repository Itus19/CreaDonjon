import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { savoirDuChasseurALaTable } from "@/src/server/services/savoirDuChasseur";
import type { Locale } from "@/src/i18n/request";

const zParams = z.object({ campaignId: z.string().uuid() });

/**
 * V4-173 (Savoir du chasseur, esquisse 4A) — ce que le PJ de la joueuse sait
 * des créatures qui portent sa Marque du chasseur, par ligne du combat en cours.
 * Vide sans l'aptitude ou sans proie marquée. Le service tranche tout.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const parsed = zParams.safeParse(await params);
  if (!parsed.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const savoir = await savoirDuChasseurALaTable(supabase, { campaignId: parsed.data.campaignId, userId: user.id, locale: (await getLocale()) as Locale });
  return NextResponse.json({ savoir }, { status: 200 });
}
