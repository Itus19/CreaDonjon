import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { selleSchema } from "@/lib/combats/schemas";
import { gesteDeSelleALaTable, type RefusDeSelleTable } from "@/src/server/services/selleALaTable";
import type { Locale } from "@/src/i18n/request";

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });

const MESSAGES: Record<RefusDeSelleTable, { status: number; error: string }> = {
  not_found: { status: 404, error: "Combat, participant ou monture introuvable." },
  not_running: { status: 409, error: "Le combat n'est pas en cours." },
  no_character: { status: 403, error: "Aucun personnage à toi dans cette campagne." },
  not_yours: { status: 403, error: "Tu ne mènes que ton personnage." },
  forbidden: { status: 403, error: "Seul le MJ décide si une monture est contrôlée ou libre." },
  not_your_turn: { status: 409, error: "Ce n'est pas ton tour." },
  already_mounted: { status: 409, error: "Déjà en selle, ou cette monture porte déjà quelqu'un." },
  not_a_mount: { status: 409, error: "Cette créature ne peut pas servir de monture." },
  mount_too_far: { status: 409, error: "La monture doit être à 1,5 m." },
  mount_too_small: { status: 409, error: "La monture doit faire au moins une taille de plus que son cavalier." },
  not_enough_movement: { status: 409, error: "Il faut la moitié de sa Vitesse pour monter ou descendre." },
  immobile: { status: 409, error: "Sa Vitesse est de 0." },
  not_mounted: { status: 409, error: "Pas en selle." },
  not_controlled: { status: 409, error: "Une monture libre agit à son tour, à sa guise." },
  mount_acted: { status: 409, error: "La monture a déjà agi ce tour-ci." },
};

/**
 * V4-188 (esquisse 1A) — monter, descendre, donner un ordre à sa monture
 * contrôlée, ou (MJ) la rendre contrôlée ou libre. Le MJ pour tout le monde,
 * une joueuse pour son seul PJ ; le service le revérifie.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const parsedParams = zParams.safeParse(await params);
  if (!parsedParams.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const parsed = selleSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const result = await gesteDeSelleALaTable(supabase, { ...parsedParams.data, ...parsed.data, userId: user.id, locale: (await getLocale()) as Locale });
  if (!result.ok) {
    const { status, error } = MESSAGES[result.reason];
    return NextResponse.json({ error: result.detail ? `${error} (${result.detail})` : error }, { status });
  }
  return NextResponse.json(result, { status: 200 });
}
