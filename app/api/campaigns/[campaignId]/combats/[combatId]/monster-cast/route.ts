import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { monsterCastSchema } from "@/lib/combats/schemas";
import { lancerPourUnMonstre } from "@/src/server/services/monstresALaTable";
import type { Locale } from "@/src/i18n/request";
import { brancherLesEclats } from "@/src/server/services/zonesALaTable";

// V4-258 : une créature convoquée qui part d'ici peut exploser (`eclatsDesConvoques.ts`).
brancherLesEclats();

const zParams = z.object({
  campaignId: z.string().uuid(),
  combatId: z.string().uuid(),
});

const MESSAGES = {
  not_found: { status: 404, error: "Combat ou participant introuvable." },
  not_running: { status: 409, error: "Le combat n'est pas en cours." },
  forbidden: { status: 403, error: "Seul le MJ fait agir un monstre." },
  action_inconnue: {
    status: 422,
    error: "Ce sort ou cette action n'est pas dans la fiche du lanceur.",
  },
  plus_d_usage: {
    status: 409,
    error: "Plus d'usage : la capacité n'est pas rechargée.",
  },
  sans_cible: { status: 400, error: "Coche au moins une cible." },
  sort_vole: { status: 409, error: "Ce sort lui a été volé (Voleur de sorts) : il ne peut plus le lancer pendant 8 heures." },
  sous_silence: { status: 409, error: "Dans une zone de Silence : un sort à composante verbale ne peut pas être lancé." },
  legendaire_impossible: { status: 409, error: "Action légendaire impossible : pas pendant son propre tour, plus assez de budget ce round, ou action déjà jouée depuis son dernier tour." },
} as const;

/**
 * V4-127 (esquisse A) — le MJ fait lancer à un monstre ou à un PNJ un sort de son incantation, ou une
 * action à sauvegarde, sur les cibles cochées. Le service revérifie que l'appelant est le MJ du combat.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const parsedParams = zParams.safeParse(await params);
  if (!parsedParams.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const parsed = monsterCastSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const locale = (await getLocale()) as Locale;
  const result = await lancerPourUnMonstre(supabase, {
    ...parsedParams.data,
    ...parsed.data,
    userId: user.id,
    locale,
  });
  if (!result.ok) {
    const { status, error } = MESSAGES[result.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json(result, { status: 200 });
}
