import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { obtenirEpilogue } from "@/src/server/services/soloFin";
import { AiRateLimitError } from "@/src/server/ai/callAi";

// V3.2-273 (ADR 0146) : cette route attend un modèle d'IA (jusqu'à trois appels de 45 s) ;
// la durée permise est déclarée, au plafond du plan Hobby de Vercel (300 s).
export const maxDuration = 300;

const zParams = z.object({ campaignId: z.string().uuid() });

const ERREURS = {
  introuvable: { status: 404, error: "Partie introuvable." },
  interdit: { status: 403, error: "Cette partie n'est pas la tienne." },
  vivant: { status: 409, error: "Ton personnage est encore en vie." },
  sans_ia: { status: 503, error: "Aucun fournisseur d'IA : déclare le tien dans ton compte." },
  vide: { status: 502, error: "L'IA n'a rien écrit. Réessaie plus tard." },
} as const;

/**
 * ADR 0124 — Écrit l'épilogue de la partie, une seule fois : un second appel
 * rend celui qui est déjà au journal, sans IA. Aucun corps.
 */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const adresse = zParams.safeParse(await params);
  if (!adresse.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  try {
    const r = await obtenirEpilogue(supabase, { campaignId: adresse.data.campaignId, userId: user.id });
    if ("refus" in r) {
      const e = ERREURS[r.refus];
      return NextResponse.json({ error: e.error }, { status: e.status });
    }
    return NextResponse.json(r, { status: 200 });
  } catch (erreur) {
    if (erreur instanceof AiRateLimitError) return NextResponse.json({ error: "Trop d'appels, réessaie dans quelques minutes." }, { status: 429 });
    throw erreur;
  }
}
