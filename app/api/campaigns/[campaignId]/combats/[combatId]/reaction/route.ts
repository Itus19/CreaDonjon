import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { reactionTableSchema } from "@/lib/combats/schemas";
import { optionsAuJetALaTable } from "@/src/server/services/optionsAuJet";
import { repondreReactionALaTable } from "@/src/server/services/reactionsTable";
import type { Locale } from "@/src/i18n/request";

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });

const MESSAGES = {
  not_found: { status: 404, error: "Combat ou participant introuvable." },
  forbidden: { status: 403, error: "Tu ne réponds que pour ton personnage." },
  plus_en_attente: { status: 409, error: "Cette réaction n'est plus possible." },
} as const;

/**
 * V4-109 (esquisse A) — répondre à une réaction offerte à la table
 * (Représailles) : « Frapper » ou « Pas cette fois ». Pas la garde des
 * routes de combat (réservées au MJ) : le MJ répond pour toute ligne, une
 * joueuse pour son personnage ; le service le vérifie, les dés sont au serveur.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const parsedParams = zParams.safeParse(await params);
  if (!parsedParams.success) {
    return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  }
  const body = await request.json().catch(() => null);
  const parsed = reactionTableSchema.safeParse(body);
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

  const locale = (await getLocale()) as Locale;
  const result = await repondreReactionALaTable(supabase, {
    ...parsedParams.data,
    ...parsed.data,
    userId: user.id,
    locale,
    // V4-211 : un sort suspendu pour Contresort repart (réponse du MJ) avec ses options au jet.
    jouerLesOptions: optionsAuJetALaTable(supabase, { campaignId: parsedParams.data.campaignId, callerId: user.id, callerIsGm: true, locale }),
  });
  if (!result.ok) {
    const { status, error } = MESSAGES[result.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json({ faits: result.faits }, { status: 200 });
}
