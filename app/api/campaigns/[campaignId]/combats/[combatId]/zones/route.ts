import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { lireZonesDuPlan } from "@/src/server/services/zonesDuPlan";

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });

/**
 * V4-108 (esquisse A) — les zones qui durent du combat, peintes sur le plan.
 * Le MJ et les joueuses de la campagne ; une joueuse ne reçoit que les zones
 * dont le jeton central est dans sa vue filtrée (le service le tranche).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const parsed = zParams.safeParse(await params);
  if (!parsed.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  try {
    const r = await lireZonesDuPlan(supabase, { ...parsed.data, userId: user.id });
    if (!r.ok) return NextResponse.json({ error: "Combat introuvable." }, { status: 404 });
    return NextResponse.json({ zones: r.zones, liberations: r.liberations, extinctions: r.extinctions, retensions: r.retensions, ramassages: r.ramassages, conduites: r.conduites, reveils: r.reveils, incendies: r.incendies, couvertures: r.couvertures }, { status: 200 });
  } catch (e) {
    console.error("Lecture des zones du plan impossible", parsed.data.combatId, e);
    return NextResponse.json({ error: "Zones illisibles." }, { status: 500 });
  }
}
