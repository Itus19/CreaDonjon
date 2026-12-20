import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { placesDeDanseSchema } from "@/lib/combats/schemas";
import { placesDeLaDanseALaTable } from "@/src/server/services/reactionsTable";
import type { Locale } from "@/src/i18n/request";

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });

const MESSAGES = {
  not_found: { status: 404, error: "Combat ou participant introuvable." },
  forbidden: { status: 403, error: "Tu ne réponds que pour ton personnage." },
  plus_en_attente: { status: 409, error: "Cette réaction n'est plus possible." },
} as const;

/**
 * V4-197 (Déplacement exaltant, esquisse B) — les places de la danse offertes sous une ligne : celles du barde et
 * de chaque allié qui peut suivre. Lecture seule (rien n'est écrit), demandée quand la carte s'ouvre ; le MJ pour
 * toute ligne, une joueuse pour son personnage.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const parsedParams = zParams.safeParse(await params);
  if (!parsedParams.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const parsed = placesDeDanseSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const r = await placesDeLaDanseALaTable(supabase, { ...parsedParams.data, ...parsed.data, userId: user.id, locale: (await getLocale()) as Locale });
  if (!r.ok) {
    const { status, error } = MESSAGES[r.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json({ places: r.places, label: r.label, frappe: r.frappe }, { status: 200 });
}
