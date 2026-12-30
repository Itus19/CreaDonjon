import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { summonHealSchema } from "@/lib/combats/schemas";
import { soignerAuContact, type RefusDeSoin } from "@/src/server/services/gestesDuConvoqueTable";
import type { Locale } from "@/src/i18n/request";

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });

const MESSAGES: Record<RefusDeSoin, { status: number; error: string }> = {
  not_found: { status: 404, error: "Combat ou créature introuvable." },
  not_running: { status: 409, error: "Le combat n'est pas en cours." },
  no_character: { status: 403, error: "Aucun personnage à toi dans cette campagne." },
  not_yours: { status: 403, error: "Tu ne fais agir que la créature que tu pilotes." },
  no_heal: { status: 400, error: "Cette créature n'a pas de soin à donner." },
  spent: { status: 409, error: "Elle a déjà donné ce soin." },
  no_target: { status: 400, error: "Elle ne peut pas soigner cette créature." },
  too_far: { status: 400, error: "La créature à soigner est hors de sa portée." },
  forbidden: { status: 409, error: "Un état empêche la créature d'agir." },
};

/**
 * V4-258 — le soin au contact d'une créature convoquée à la table : le MJ, ou la personne qui la pilote. Pas la garde
 * des routes de combat du MJ ; le service revérifie qui agit, les dés sont au serveur.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const parsedParams = zParams.safeParse(await params);
  if (!parsedParams.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const parsed = summonHealSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const result = await soignerAuContact(supabase, { ...parsedParams.data, ...parsed.data, userId: user.id, locale: (await getLocale()) as Locale });
  if (!result.ok) {
    const { status, error } = MESSAGES[result.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json(result, { status: 200 });
}
