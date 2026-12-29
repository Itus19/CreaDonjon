import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { jouerLAffliction, vueDesAfflictions, zCorpsDAffliction } from "@/src/server/services/afflictionsDuMj";
import { brancherLesEclats } from "@/src/server/services/zonesALaTable";

// V4-258 : une créature convoquée qui part d'ici peut exploser (`eclatsDesConvoques.ts`).
brancherLesEclats();

/**
 * V4-94 — les afflictions de la table, pour le MJ seul : GET lit les porteurs
 * et leurs poisons, contagions, peurs (le MJ voit aussi ce qu'un porteur
 * ignore) ; POST joue un geste (exposer, remède, secouer, un jour passe).
 * Les dés sont lancés par le serveur (règle 8). Lu à l'ouverture de l'écran
 * et après chaque geste, jamais en sondage.
 */
const zParams = z.object({ campaignId: z.string().uuid() });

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
  const vue = await vueDesAfflictions(supabase, { campaignId: p.data.campaignId, userId: user.id });
  if (vue === "forbidden") return NextResponse.json({ error: "Réservé au MJ de la campagne." }, { status: 403 });
  return NextResponse.json(vue, { status: 200 });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const p = zParams.safeParse(await params);
  if (!p.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const corps = zCorpsDAffliction.safeParse(await request.json().catch(() => null));
  if (!corps.success) return NextResponse.json({ error: "Corps invalide." }, { status: 400 });
  const { supabase, user } = await appelant();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const r = await jouerLAffliction(supabase, { campaignId: p.data.campaignId, userId: user.id, cibles: corps.data.cibles, geste: corps.data.geste });
  if (r === "forbidden") return NextResponse.json({ error: "Réservé au MJ de la campagne." }, { status: 403 });
  if (r === "not_found") return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });
  if ("erreur" in r) return NextResponse.json({ error: r.erreur }, { status: 422 });
  return NextResponse.json(r, { status: 200 });
}
