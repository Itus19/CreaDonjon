import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fonctionsDeLaTable, jouerUneFonction, zGesteDeFonction } from "@/src/server/services/fonctions";

/**
 * V4-293 — ce que tiennent les personnages de la table (`specs/societes.md`
 * §12.2) : GET lit leurs fonctions et le compte de la saison ; POST en donne
 * une, en retire une, ou compte les saisons passées. MJ seul ; lu à
 * l'ouverture et après un geste, jamais en sondage.
 */
const zParams = z.object({ campaignId: z.string().uuid() });
const zCorps = z.object({ geste: zGesteDeFonction }).strict();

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
  const vue = await fonctionsDeLaTable(supabase, { campaignId: p.data.campaignId, userId: user.id });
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
  const r = await jouerUneFonction(supabase, { campaignId: p.data.campaignId, userId: user.id, geste: corps.data.geste });
  if (r === "forbidden") return NextResponse.json({ error: "Réservé au MJ de la campagne." }, { status: 403 });
  if (r === "not_found") return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });
  if ("erreur" in r) return NextResponse.json({ error: r.erreur }, { status: 422 });
  return NextResponse.json(r, { status: 200 });
}
