import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { loadPiecesDuLieu } from "@/src/server/services/paliers";

const zParams = z.object({ campaignId: z.string().uuid() });
const zRecherche = z.object({ lieu: z.string().uuid() });

const ERREURS = {
  not_found: { status: 404, error: "Partie introuvable." },
  no_scene: { status: 409, error: "La partie n'a pas encore de scène." },
  inconnu: { status: 404, error: "Ton personnage ne connaît pas ce lieu." },
} as const;

/**
 * V5-12 — les pièces d'un lieu que le personnage connaît, lues à l'ouverture
 * du palier. Tout le filtrage se fait dans `loadPiecesDuLieu`, avant l'envoi.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const adresse = zParams.safeParse(await params);
  const recherche = zRecherche.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!adresse.success || !recherche.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const r = await loadPiecesDuLieu(supabase, { campaignId: adresse.data.campaignId, userId: user.id, lieu: recherche.data.lieu });
  if (!r.ok) {
    const e = ERREURS[r.reason];
    return NextResponse.json({ error: e.error }, { status: e.status });
  }
  return NextResponse.json(r.lieu);
}
