import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { loadKnownWorldMap } from "@/src/server/services/worldMap";

const zParams = z.object({ campaignId: z.string().uuid() });

const ERREURS = {
  not_found: { status: 404, error: "Partie introuvable." },
  no_map: { status: 404, error: "Ce monde n'a pas de carte." },
  no_geometry: { status: 409, error: "Cette carte a été importée avant qu'on sache la dessiner : réimporte-la pour la voir." },
} as const;

/**
 * V3.2-142 — la carte du monde telle que la connaît la personne qui joue,
 * lue à l'ouverture de l'onglet Carte (un geste : docs/CABLAGE.md C1). Tout
 * le filtrage se fait dans `loadKnownWorldMap`, avant l'envoi.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const adresse = zParams.safeParse(await params);
  if (!adresse.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const r = await loadKnownWorldMap(supabase, { campaignId: adresse.data.campaignId, userId: user.id });
  if (!r.ok) {
    const e = ERREURS[r.reason];
    return NextResponse.json({ error: e.error }, { status: e.status });
  }
  return NextResponse.json(r.view, { status: 200 });
}
