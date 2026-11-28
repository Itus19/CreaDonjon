import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { lireFinDePartie } from "@/src/server/services/soloFin";

const zParams = z.object({ campaignId: z.string().uuid() });

/**
 * ADR 0124 — L'écran de fin d'une partie solo : chronique, chiffres et
 * épilogue déjà écrit. Le personnage est celui de l'appelante, résolu par
 * le serveur. Lu une fois, à l'ouverture de l'écran (docs/QUOTAS.md).
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const adresse = zParams.safeParse(await params);
  if (!adresse.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const fin = await lireFinDePartie(supabase, { campaignId: adresse.data.campaignId, userId: user.id });
  if ("refus" in fin) return NextResponse.json({ error: fin.refus === "introuvable" ? "Partie introuvable." : "Cette partie n'est pas la tienne." }, { status: fin.refus === "introuvable" ? 404 : 403 });
  return NextResponse.json(fin, { status: 200 });
}
