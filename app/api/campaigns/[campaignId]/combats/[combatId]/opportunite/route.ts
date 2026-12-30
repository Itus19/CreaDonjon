import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { opportuniteTableSchema } from "@/lib/combats/schemas";
import { repondreOpportuniteALaTable } from "@/src/server/services/opportunitesTable";
import type { Locale } from "@/src/i18n/request";
import { brancherLesEclats } from "@/src/server/services/zonesALaTable";

// V4-258 : une créature convoquée qui part d'ici peut exploser (`eclatsDesConvoques.ts`).
brancherLesEclats();

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });

const MESSAGES = {
  not_found: { status: 404, error: "Combat ou participant introuvable." },
  forbidden: { status: 403, error: "Tu ne réponds que pour ton personnage." },
  plus_en_attente: { status: 409, error: "Cette attaque d'opportunité n'est plus possible." },
} as const;

/**
 * V4-65 (esquisse A) — répondre à une attaque d'opportunité offerte à la
 * table : « Frapper au passage » ou « Laisser partir ». Pas la garde des
 * routes de combat (réservées au MJ) : le MJ répond pour toute ligne, une
 * joueuse pour son personnage ; le service le vérifie, les dés sont au serveur.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const parsedParams = zParams.safeParse(await params);
  if (!parsedParams.success) {
    return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  }
  const body = await request.json().catch(() => null);
  const parsed = opportuniteTableSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  }

  const result = await repondreOpportuniteALaTable(supabase, {
    ...parsedParams.data,
    ...parsed.data,
    userId: user.id,
    locale: (await getLocale()) as Locale,
  });
  if (!result.ok) {
    const { status, error } = MESSAGES[result.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json({ faits: result.faits }, { status: 200 });
}
