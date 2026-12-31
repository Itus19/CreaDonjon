import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { loadPaliers } from "@/src/server/services/paliers";

const zParams = z.object({ campaignId: z.string().uuid() });
/** `autour` : l'identifiant d'une ville sur la carte (`b-12`). */
const zRecherche = z.object({ autour: z.string().min(1).max(64).optional() });

const ERREURS = {
  not_found: { status: 404, error: "Partie introuvable." },
  no_scene: { status: 409, error: "La partie n'a pas encore de scène." },
  inconnu: { status: 404, error: "Ton personnage ne connaît pas cet endroit." },
} as const;

/**
 * V5-12 — le fil d'Ariane du personnage et la contrée où il se tient, lus à
 * l'ouverture de l'onglet Carte ; avec `autour`, la contrée d'une autre ville
 * connue. Tout le filtrage se fait dans `loadPaliers`, avant l'envoi.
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
  const r = await loadPaliers(supabase, { campaignId: adresse.data.campaignId, userId: user.id, autour: recherche.data.autour });
  if (!r.ok) {
    const e = ERREURS[r.reason];
    return NextResponse.json({ error: e.error }, { status: e.status });
  }
  return NextResponse.json({ fil: r.fil, contree: r.contree });
}
