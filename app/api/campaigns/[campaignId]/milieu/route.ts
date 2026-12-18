import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { jouerLeMilieu, vueDuMilieu, zGesteDuMilieu } from "@/src/server/services/milieuALaTable";

/**
 * V4-92 — l'outil « Milieu » du MJ : GET lit les dangers de la scène (météo
 * du lieu, ce que le MJ a posé) et les protections des personnages ; POST
 * allume ou éteint un danger, ou fait passer une heure. Dés du serveur
 * (règle 8). MJ seul ; lu à l'ouverture et après un geste, jamais en sondage.
 */
const zParams = z.object({ campaignId: z.string().uuid() });
const zCorps = z.object({ geste: zGesteDuMilieu }).strict();

async function appelant() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const p = zParams.safeParse(await params);
  if (!p.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const { supabase, user } = await appelant();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const vue = await vueDuMilieu(supabase, { campaignId: p.data.campaignId, userId: user.id });
  if (vue === "forbidden") return NextResponse.json({ error: "Réservé au MJ de la campagne." }, { status: 403 });
  if (vue === "not_found") return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });
  return NextResponse.json(vue, { status: 200 });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const p = zParams.safeParse(await params);
  if (!p.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const corps = zCorps.safeParse(await request.json().catch(() => null));
  if (!corps.success) return NextResponse.json({ error: "Corps invalide." }, { status: 400 });
  const { supabase, user } = await appelant();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const r = await jouerLeMilieu(supabase, { campaignId: p.data.campaignId, userId: user.id, geste: corps.data.geste });
  if (r === "forbidden") return NextResponse.json({ error: "Réservé au MJ de la campagne." }, { status: 403 });
  if (r === "not_found") return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });
  if ("erreur" in r) return NextResponse.json({ error: r.erreur }, { status: 422 });
  return NextResponse.json(r, { status: 200 });
}
