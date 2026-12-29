import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { readyActionSchema } from "@/lib/combats/schemas";
import { declencherALaTable, preparerALaTable } from "@/src/server/services/sePreparerTable";
import type { Locale } from "@/src/i18n/request";
import { brancherLesEclats } from "@/src/server/services/zonesALaTable";

// V4-258 : une créature convoquée qui part d'ici peut exploser (`eclatsDesConvoques.ts`).
brancherLesEclats();

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });

const MESSAGES = {
  not_found: { status: 404, error: "Combat ou participant introuvable." },
  not_running: { status: 409, error: "Le combat n'est pas en cours." },
  no_character: { status: 403, error: "Aucun personnage à toi dans cette campagne." },
  not_yours: { status: 403, error: "Tu ne fais agir que ton personnage." },
  forbidden: { status: 403, error: "Seul le MJ déclenche une action préparée." },
  plus_en_attente: { status: 409, error: "Cette action préparée n'attend plus (déjà jouée, perdue, ou la réaction est prise)." },
} as const;

/**
 * V4-67 (esquisse A) — Se tenir prêt à la table. Comme les actions communes :
 * pas la garde des routes de combat (réservées au MJ) ; préparer, le MJ pour
 * tous, une joueuse pour son PJ ; déclencher, le MJ seul ; le service le revérifie.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const parsedParams = zParams.safeParse(await params);
  if (!parsedParams.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const parsed = readyActionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const locale = (await getLocale()) as Locale;
  const corps = parsed.data;
  const result =
    corps.mode === "preparer"
      ? await preparerALaTable(supabase, { ...parsedParams.data, participantId: corps.participantId, declencheur: corps.declencheur, action: corps.action, userId: user.id, locale })
      : await declencherALaTable(supabase, { ...parsedParams.data, participantId: corps.participantId, cibleId: corps.cibleId, userId: user.id, locale });
  if (!result.ok) {
    const { status, error } = MESSAGES[result.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json(result, { status: 200 });
}
