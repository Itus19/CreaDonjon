import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { loadVilleConnue } from "@/src/server/services/villeConnue";

const zParams = z.object({ campaignId: z.string().uuid() });

const ERREURS = {
  not_found: { status: 404, error: "Partie introuvable." },
  no_scene: { status: 409, error: "La partie n'a pas encore de scène." },
  no_town: { status: 409, error: "Ton personnage n'est pas dans une ville." },
} as const;

/**
 * V3.2-132 — le plan de la ville où se trouve le personnage, au fil des
 * découvertes, lu avec la carte à l'ouverture de l'onglet (un geste :
 * docs/CABLAGE.md C1). Tout le filtrage se fait dans `loadVilleConnue`, avant l'envoi.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const adresse = zParams.safeParse(await params);
  if (!adresse.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const r = await loadVilleConnue(supabase, { campaignId: adresse.data.campaignId, userId: user.id });
  if (!r.ok) {
    const e = ERREURS[r.reason];
    return NextResponse.json({ error: e.error }, { status: e.status });
  }
  return NextResponse.json({ town: r.town, view: r.view }, { status: 200 });
}
