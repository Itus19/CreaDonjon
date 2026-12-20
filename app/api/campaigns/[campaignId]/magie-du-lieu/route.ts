import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { jouerUnGesteDeMagieDuLieu, vueDeLaMagieDuLieu, zCorpsDeMagieDuLieu } from "@/src/server/services/magieDuLieuDuMj";

/**
 * V4-196 (esquisse 1 A) — la « Magie du lieu », pour le MJ seul : GET lit les
 * objets et illusions du lieu (`?lieu=<id>`), les personnages et les villes de
 * la carte ; POST joue un geste (objet, illusion, Téléportation). Les dés sont
 * lancés par le serveur (règle 8). Lu à l'ouverture du bloc et après chaque
 * geste, jamais en sondage (docs/QUOTAS.md : quatre à six lectures par appel,
 * une écriture par geste).
 */
const zParams = z.object({ campaignId: z.string().uuid() });
const zQuery = z.object({ lieu: z.string().uuid() });

async function appelant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const p = zParams.safeParse(await params);
  const q = zQuery.safeParse({ lieu: request.nextUrl.searchParams.get("lieu") });
  if (!p.success || !q.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const { supabase, user } = await appelant();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const vue = await vueDeLaMagieDuLieu(supabase, { campaignId: p.data.campaignId, userId: user.id, locationId: q.data.lieu });
  if (vue === "forbidden") return NextResponse.json({ error: "Réservé au MJ de la campagne." }, { status: 403 });
  if (vue === "not_found") return NextResponse.json({ error: "Lieu introuvable." }, { status: 404 });
  return NextResponse.json(vue, { status: 200 });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const p = zParams.safeParse(await params);
  if (!p.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const corps = zCorpsDeMagieDuLieu.safeParse(await request.json().catch(() => null));
  if (!corps.success) return NextResponse.json({ error: "Corps invalide." }, { status: 400 });
  const { supabase, user } = await appelant();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const r = await jouerUnGesteDeMagieDuLieu(supabase, { campaignId: p.data.campaignId, userId: user.id, locationId: corps.data.locationId, geste: corps.data.geste });
  if (r === "forbidden") return NextResponse.json({ error: "Réservé au MJ de la campagne." }, { status: 403 });
  if (r === "not_found") return NextResponse.json({ error: "Lieu introuvable." }, { status: 404 });
  if ("erreur" in r) return NextResponse.json({ error: r.erreur }, { status: 422 });
  return NextResponse.json(r, { status: 200 });
}
