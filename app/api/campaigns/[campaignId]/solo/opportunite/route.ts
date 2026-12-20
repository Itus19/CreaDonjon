import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { repondreOpportunite, type RefusOpportunite } from "@/src/server/services/soloOpportunite";
import { getLocale } from "next-intl/server";
import type { Locale } from "@/src/i18n/request";

const zParams = z.object({ campaignId: z.string().uuid() });
const zCorps = z.object({ pnjParticipantId: z.string().uuid(), frapper: z.boolean(), place: z.string().min(1).max(80).optional() }).strict();

const ERREURS: Record<RefusOpportunite, { status: number; error: string }> = {
  not_found: { status: 404, error: "Partie introuvable." },
  forbidden: { status: 403, error: "Seule la personne qui joue cette partie solo peut répondre." },
  plus_en_attente: { status: 409, error: "Cette attaque d'opportunité n'attend plus de réponse." },
};

/**
 * V4-65 (esquisse B) — la réponse à l'attaque d'opportunité que la carte du
 * fil offre : « Frapper au passage » ou « Le laisser partir ». Le serveur
 * lance tout (règle 8), puis le tour des PNJ reprend. Un geste, jamais un
 * sondage (docs/QUOTAS.md) ; le fil se relit ensuite par le chemin habituel.
 * V4-197 (Vengeur implacable, esquisse A) : un coup qui arrête le PNJ rend les
 * places du demi-déplacement (`places`) ; la carte renvoie la choisie (`place`).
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
    const r = await repondreOpportunite(supabase, { campaignId: adresse.data.campaignId, callerId: user.id, ...corps.data, locale: (await getLocale()) as Locale });
    if (!r.ok) return NextResponse.json({ error: ERREURS[r.reason].error }, { status: ERREURS[r.reason].status });
    return NextResponse.json({ faits: r.faits, ...(r.places ? { places: r.places.map((p) => ({ cle: p.cle, label: p.label, metres: p.metres })) } : {}) }, { status: 200 });
  } catch (erreur) {
    console.error("Réponse à l'attaque d'opportunité en échec", erreur);
    return NextResponse.json({ error: "La réponse n'a pas pu être jouée. Recharge la partie." }, { status: 500 });
  }
}
