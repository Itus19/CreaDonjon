import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { repondreReaction, type RefusReaction } from "@/src/server/services/soloReactions";
import { getLocale } from "next-intl/server";
import type { Locale } from "@/src/i18n/request";

const zParams = z.object({ campaignId: z.string().uuid() });
const zCorps = z.object({ pnjParticipantId: z.string().uuid(), reagir: z.boolean() }).strict();

const ERREURS: Record<RefusReaction, { status: number; error: string }> = {
  not_found: { status: 404, error: "Partie introuvable." },
  forbidden: { status: 403, error: "Seule la personne qui joue cette partie solo peut répondre." },
  plus_en_attente: { status: 409, error: "Cette réaction n'attend plus de réponse." },
};

/**
 * V4-109 (esquisse A) — la réponse à la réaction que la ligne du fil offre
 * (Contresort, Représailles) : réagir ou laisser. Le serveur lance tout
 * (règle 8), puis le tour des PNJ reprend. Un geste, jamais un
 * sondage (docs/QUOTAS.md) ; le fil se relit ensuite par le chemin habituel.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const adresse = zParams.safeParse(await params);
  if (!adresse.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const corps = zCorps.safeParse(await request.json().catch(() => null));
  if (!corps.success) return NextResponse.json({ error: "Réponse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  try {
    const r = await repondreReaction(supabase, { campaignId: adresse.data.campaignId, callerId: user.id, ...corps.data, locale: (await getLocale()) as Locale });
    if (!r.ok) return NextResponse.json({ error: ERREURS[r.reason].error }, { status: ERREURS[r.reason].status });
    return NextResponse.json({ faits: r.faits }, { status: 200 });
  } catch (erreur) {
    console.error("Réponse à la réaction offerte en échec", erreur);
    return NextResponse.json({ error: "La réponse n'a pas pu être jouée. Recharge la partie." }, { status: 500 });
  }
}
