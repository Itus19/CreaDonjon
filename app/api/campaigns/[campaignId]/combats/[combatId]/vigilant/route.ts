import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { vigilantSchema } from "@/lib/combats/schemas";
import { vigilantALaTable } from "@/src/server/services/vigilantTable";

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });

const MESSAGES = {
  not_found: { status: 404, error: "Combat introuvable." },
  forbidden: { status: 403, error: "Ce n'est pas ton personnage." },
  fenetre_fermee: { status: 409, error: "Le premier tour a commencé : l'échange n'est plus possible." },
  plus_en_attente: { status: 409, error: "Cette demande n'est plus en attente." },
  neutralise: { status: 409, error: "Cet allié est Neutralisé." },
  pas_un_allie: { status: 400, error: "Ce n'est pas un allié." },
  sans_initiative: { status: 409, error: "Il faut d'abord une Initiative des deux côtés." },
} as const;

/**
 * V4-191 — l'échange d'Initiative du don Vigilant. La joueuse qui a le don
 * demande à un allié, l'allié (ou le MJ pour lui) répond ; le MJ peut aussi
 * échanger directement. La barrière d'une joueuse est la modification signée
 * (`apply_engine_change`), qui n'écrit l'Initiative qu'avant le premier tour.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const parsedParams = zParams.safeParse(await params);
  if (!parsedParams.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const parsed = vigilantSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const result = await vigilantALaTable(supabase, { ...parsedParams.data, userId: user.id, action: parsed.data });
  if (!result.ok) {
    const { status, error } = MESSAGES[result.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json({ faits: result.faits }, { status: 200 });
}
