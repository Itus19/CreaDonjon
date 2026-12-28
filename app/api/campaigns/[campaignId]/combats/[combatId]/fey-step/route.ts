import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { feyStepSchema } from "@/lib/combats/schemas";
import { jouerLaFouleeALaTable, type FouleeTableRefus } from "@/src/server/services/fouleeFeeriqueTable";
import type { Locale } from "@/src/i18n/request";

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });

const MESSAGES: Record<FouleeTableRefus, { status: number; error: string }> = {
  not_found: { status: 404, error: "Combat ou créature introuvable." },
  not_running: { status: 409, error: "Le combat n'est pas en cours." },
  no_character: { status: 403, error: "Aucun personnage à toi dans cette campagne." },
  not_yours: { status: 403, error: "Tu ne fais agir que la créature que tu pilotes." },
  no_fey_step: { status: 400, error: "Cette créature n'a pas de Foulée féerique." },
  not_now: { status: 409, error: "Pas maintenant : la Foulée se prend une fois par tour, son humeur après elle." },
  no_target: { status: 400, error: "Cette créature ne peut pas être charmée ainsi." },
  too_far: { status: 400, error: "La créature est à plus de 3 m de l'esprit." },
  forbidden: { status: 409, error: "Un état empêche l'esprit d'agir." },
};

/**
 * V4-197 (Convocation de fée) — la Foulée féerique de l'esprit à la table : le MJ, ou la joueuse qui le pilote. Comme
 * les actions communes : pas la garde des routes de combat du MJ ; le service revérifie qui agit.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const parsedParams = zParams.safeParse(await params);
  if (!parsedParams.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const parsed = feyStepSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const result = await jouerLaFouleeALaTable(supabase, { ...parsedParams.data, ...parsed.data, userId: user.id, locale: (await getLocale()) as Locale });
  if (!result.ok) {
    const { status, error } = MESSAGES[result.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json(result, { status: 200 });
}
