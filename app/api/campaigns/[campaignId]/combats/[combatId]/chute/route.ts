import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { chuteSchema } from "@/lib/combats/schemas";
import { resoudreLaChute } from "@/src/server/services/volALaTable";

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });

const MESSAGES = {
  not_found: { status: 404, error: "Combat ou participant introuvable." },
  not_running: { status: 409, error: "Le combat n'est pas en cours." },
  forbidden: { status: 403, error: "Tu ne résous que la chute de ton personnage (se poser sans dommage reste au MJ)." },
  not_falling: { status: 409, error: "Cette chute est déjà résolue (ou la créature tient encore en l'air)." },
  bad_total: { status: 400, error: "Ce total ne sort pas de ces dés." },
} as const;

/** V4-182 (esquisse A) — la chute d'un jeton en l'air devenu À terre ou neutralisé ; le MJ, ou la joueuse pour son PJ (le service le revérifie). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const parsedParams = zParams.safeParse(await params);
  if (!parsedParams.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const parsed = chuteSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const { total, ...reste } = parsed.data;
  const result = await resoudreLaChute(supabase, { ...parsedParams.data, ...reste, ...(total !== undefined ? { total } : {}), userId: user.id });
  if (!result.ok) {
    const { status, error } = MESSAGES[result.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json(result, { status: 200 });
}
