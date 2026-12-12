import { NextResponse } from "next/server";
import { guardCombatRoute } from "@/lib/combats/routeGuard";
import { lireProfilsLegendaires } from "@/src/server/services/profilsLegendaires";

/**
 * V4-115 (F3, esquisse A) — le budget légendaire et les Résistances légendaires de chaque ligne du combat,
 * pour les pastilles de l'écran d'initiative. MJ seulement (`guardCombatRoute`, paramètres validés par Zod) :
 * une joueuse ne voit pas les fiches des monstres.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const guard = await guardCombatRoute(params);
  if (!guard.ok) return guard.response;
  try {
    const profils = await lireProfilsLegendaires(guard.supabase, { campaignId: guard.params.campaignId, combatId: guard.params.combatId! });
    if (!profils) return NextResponse.json({ error: "Combat introuvable." }, { status: 404 });
    return NextResponse.json({ profils }, { status: 200 });
  } catch (e) {
    console.error("Profils légendaires illisibles", guard.params.combatId, e);
    return NextResponse.json({ error: "Profils légendaires illisibles." }, { status: 500 });
  }
}
