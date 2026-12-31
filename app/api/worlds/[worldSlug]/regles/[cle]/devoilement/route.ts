import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { ecrireDevoilement } from "@/src/server/services/monstresDevoiles";
import { zDevoilement } from "@/src/core/rules/monstresDevoiles";

const zCle = z.string().min(1).max(200);

/** V4-463 — le MJ dévoile (ou recache) l'histoire et les caractéristiques d'un monstre. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ worldSlug: string; cle: string }> }) {
  const { worldSlug, cle } = await params;
  const corps = zDevoilement.safeParse(await request.json().catch(() => null));
  const entryKey = zCle.safeParse(cle);
  if (!corps.success || !entryKey.success) return NextResponse.json({ error: "Corps invalide." }, { status: 400 });

  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) return NextResponse.json({ error: "Monde introuvable." }, { status: 404 });

  const resultat = await ecrireDevoilement(supabase, { userId: user.id, worldId: world.id, entryKey: entryKey.data, devoilement: corps.data });
  if (resultat === "forbidden") return NextResponse.json({ error: "Réservé à la personne qui mène." }, { status: 403 });
  if (resultat === "no_campaign") return NextResponse.json({ error: "Ce monde n'a pas de campagne." }, { status: 409 });
  return NextResponse.json({ ok: true }, { status: 200 });
}
