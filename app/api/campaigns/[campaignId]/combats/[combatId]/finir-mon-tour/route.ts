import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { finirMonTourSchema } from "@/lib/combats/schemas";
import { demanderLaFinDeSonTour } from "@/src/server/services/finDeTourJoueuse";

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });

/**
 * V4-170 (ADR 0177) — « Finir mon tour », depuis l'écran d'une joueuse. Pas la
 * garde des routes de combat (réservées au MJ) : la barrière est
 * `public.end_own_turn`, avec le compte de la joueuse. La route ne fait que
 * déposer la demande ; l'écran du MJ fait passer le tour.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const adresse = zParams.safeParse(await params);
  if (!adresse.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const corps = finirMonTourSchema.safeParse(await request.json().catch(() => null));
  if (!corps.success) return NextResponse.json({ error: corps.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  try {
    const r = await demanderLaFinDeSonTour(supabase, { ...adresse.data, ...corps.data });
    if (r === "refusee") {
      return NextResponse.json({ error: "Ce n'est pas ton tour, ou le MJ a gardé la main sur les tours." }, { status: 403 });
    }
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (erreur) {
    console.error("Fin de tour d'une joueuse non déposée", erreur);
    return NextResponse.json({ error: "La demande n'a pas pu être déposée." }, { status: 500 });
  }
}
