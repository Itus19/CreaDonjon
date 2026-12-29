import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { jouerUnGesteDePiege, vueDesPiegesDuMj, zCorpsDePiege } from "@/src/server/services/piegesDuMj";
import { brancherLesEclats } from "@/src/server/services/zonesALaTable";

// V4-258 : une créature convoquée qui part d'ici peut exploser (`eclatsDesConvoques.ts`).
brancherLesEclats();

/**
 * V4-96 — les pièges d'un lieu, pour le MJ seul : GET lit les pièges posés
 * (`?lieu=<id>`) et les fiches du SRD qu'on peut poser ; POST joue un geste
 * (poser, retirer, repéré, neutralisé ou réarmé, déclencher). Les dés sont
 * lancés par le serveur (règle 8). Lu à l'ouverture de l'écran et après
 * chaque geste, jamais en sondage (docs/QUOTAS.md : deux à quatre lectures
 * par appel, une écriture par geste, plus la fiche de chaque cible déclenchée).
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
  const vue = await vueDesPiegesDuMj(supabase, { campaignId: p.data.campaignId, userId: user.id, locationId: q.data.lieu });
  if (vue === "forbidden") return NextResponse.json({ error: "Réservé au MJ de la campagne." }, { status: 403 });
  if (vue === "not_found") return NextResponse.json({ error: "Lieu introuvable." }, { status: 404 });
  return NextResponse.json(vue, { status: 200 });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const p = zParams.safeParse(await params);
  if (!p.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const corps = zCorpsDePiege.safeParse(await request.json().catch(() => null));
  if (!corps.success) return NextResponse.json({ error: "Corps invalide." }, { status: 400 });
  const { supabase, user } = await appelant();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const r = await jouerUnGesteDePiege(supabase, { campaignId: p.data.campaignId, userId: user.id, locationId: corps.data.locationId, geste: corps.data.geste });
  if (r === "forbidden") return NextResponse.json({ error: "Réservé au MJ de la campagne." }, { status: 403 });
  if (r === "not_found") return NextResponse.json({ error: "Lieu ou piège introuvable." }, { status: 404 });
  if ("erreur" in r) return NextResponse.json({ error: r.erreur }, { status: 422 });
  return NextResponse.json(r, { status: 200 });
}
