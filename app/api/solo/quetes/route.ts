import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { cocherALaMain } from "@/src/server/services/quetesDuTour";

const bodySchema = z.object({
  campaignId: z.string().uuid(),
  /** Le bloc `quest`, et l'étape à cocher dans ce bloc. */
  blockId: z.string().uuid(),
  objectiveId: z.string().min(1).max(100),
});

const REFUS = {
  interdit: { status: 403, message: "Ce n'est pas ta partie." },
  introuvable: { status: 404, message: "Cette étape n'existe pas dans tes quêtes." },
  pas_en_cours: { status: 409, message: "Cette étape n'est plus à faire." },
  verifiee_par_le_moteur: { status: 409, message: "Cette étape se coche toute seule quand la chose est faite." },
  conflit: { status: 409, message: "La quête vient de changer. Recharge la page puis réessaie." },
} as const;

/**
 * V4-24 — Cocher soi-même une étape de quête que le moteur ne sait pas vérifier
 * (« convaincre la baronne »). Le droit, l'appartenance de la quête à la partie
 * et ce qui se coche à la main se décident dans `cocherALaMain`.
 */
export async function POST(request: NextRequest) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const r = await cocherALaMain(supabase, { ...parsed.data, callerId: user.id });
  if (!r.ok) return NextResponse.json({ error: REFUS[r.raison].message }, { status: REFUS[r.raison].status });
  return NextResponse.json({ fait: r.fait, reussie: r.reussie }, { status: 200 });
}
