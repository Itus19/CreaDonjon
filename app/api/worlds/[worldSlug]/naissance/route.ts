import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { zVilleDeNaissance } from "@/lib/characterCreator/schemas";
import { listCampaigns } from "@/src/server/services/campaigns";
import { listerLesFoisEtLeurDoctrine } from "@/src/server/services/foiDuPersonnage";
import { naissanceProposee, terrePourLEcran } from "@/src/server/services/naissanceChoisie";
import { getWorldBySlug } from "@/src/server/services/worlds";

/** V5-26 : ce qu'une ville dit d'une naissance, pour l'écran de création sans classe. Rien n'est écrit ; une page que la RLS cache répond 404. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const ville = request.nextUrl.searchParams.get("ville");
  const lu = ville === null ? null : zVilleDeNaissance.safeParse({ ville });
  if (lu && !lu.success) return NextResponse.json({ error: "Ville invalide." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const world = await getWorldBySlug(supabase, worldSlug);
  const campaign = world ? (await listCampaigns(supabase, world.id))[0] : undefined;
  if (!lu) {
    // Remplacer un personnage depuis sa page : ce que ce monde propose ; `null`, des règles à classes.
    if (!world) return NextResponse.json({ error: "Monde introuvable." }, { status: 404 });
    const naissance = await naissanceProposee(supabase, { worldId: world.id, campaignId: campaign?.id ?? null });
    return NextResponse.json({ naissance, fois: naissance ? await listerLesFoisEtLeurDoctrine(supabase, world.id) : [] });
  }
  const terre = world && campaign ? await terrePourLEcran(supabase, { worldId: world.id, campaignId: campaign.id, villeId: lu.data.ville }) : null;
  return terre ? NextResponse.json({ terre }) : NextResponse.json({ error: "Ville introuvable." }, { status: 404 });
}
