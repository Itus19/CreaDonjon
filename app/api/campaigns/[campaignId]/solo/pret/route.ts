import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getLocale } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { repondrePret, type RefusPret } from "@/src/server/services/soloPret";
import type { Locale } from "@/src/i18n/request";

const zParams = z.object({ campaignId: z.string().uuid() });
const zCorps = z.object({ pnjParticipantId: z.string().uuid(), cibleId: z.string().uuid().nullable() }).strict();

const ERREURS: Record<RefusPret, { status: number; error: string }> = {
  not_found: { status: 404, error: "Partie introuvable." },
  forbidden: { status: 403, error: "Seule la personne qui joue cette partie solo peut répondre." },
  plus_en_attente: { status: 409, error: "Cette action prête n'attend plus de réponse." },
  cible_invalide: { status: 400, error: "Cette cible n'est pas à la portée de l'action prête." },
};

/**
 * V4-67 (esquisse B) — la réponse à l'action prête que la ligne du fil
 * propose : une cible, ou « Pas encore » (`cibleId: null`). Le serveur joue
 * tout (règle 8), puis le tour des PNJ reprend. Un geste, jamais un sondage
 * (docs/QUOTAS.md) ; le fil se relit ensuite par le chemin habituel.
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
    const r = await repondrePret(supabase, { campaignId: adresse.data.campaignId, callerId: user.id, ...corps.data, locale: (await getLocale()) as Locale });
    if (!r.ok) return NextResponse.json({ error: ERREURS[r.reason].error }, { status: ERREURS[r.reason].status });
    return NextResponse.json({ faits: r.faits }, { status: 200 });
  } catch (erreur) {
    console.error("Réponse à l'action prête en échec", erreur);
    return NextResponse.json({ error: "La réponse n'a pas pu être jouée. Recharge la partie." }, { status: 500 });
  }
}
