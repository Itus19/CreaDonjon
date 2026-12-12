import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { placerJetonSchema } from "@/lib/combats/schemas";
import { placerUnJetonSigne } from "@/src/server/services/combatPositions";
import type { Locale } from "@/src/i18n/request";

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });

const MESSAGES = {
  invalid_token: { status: 400, error: "Cette place n'est plus valable : déplace le jeton à la main." },
  not_found: { status: 404, error: "Combat ou participant introuvable." },
  ended: { status: 409, error: "Ce combat n'est pas en cours." },
  not_yours: { status: 403, error: "Le MJ place ce jeton." },
  refused: { status: 403, error: "Placement refusé." },
} as const;

/**
 * V4-147 (esquisse A) — « Placer les jetons » de la fenêtre « la cible
 * bouge » : écrit la place qu'une poussée ou une traction a calculée, signée
 * par le serveur. Le MJ place tout le monde, une joueuse son seul jeton.
 * Coût : voir `placerUnJetonSigne` (une écriture, une ligne de journal).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const parsedParams = zParams.safeParse(await params);
  if (!parsedParams.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const parsed = placerJetonSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const result = await placerUnJetonSigne(supabase, { ...parsedParams.data, userId: user.id, jeton: parsed.data.jeton, locale: (await getLocale()) as Locale });
  if (!result.ok) {
    const { status, error } = MESSAGES[result.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json(result, { status: 200 });
}
