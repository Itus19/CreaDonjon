import { NextResponse } from "next/server";
import { guardCombatRoute } from "@/lib/combats/routeGuard";
import { honorerLaFinDeTour } from "@/src/server/services/finDeTourJoueuse";
import { EmptyCombatError } from "@/src/core/rules/combat";

/**
 * V4-170 (ADR 0177) — l'écran de bataille du MJ a vu une demande de fin de
 * tour d'une joueuse : le serveur la juge et, si c'est bien son tour, fait
 * passer le tour comme au clic du MJ. MJ seulement ; aucun corps (la demande
 * est lue en base, jamais crue du client).
 */
export async function POST(_request: Request, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const guard = await guardCombatRoute(params);
  if (!guard.ok) return guard.response;
  try {
    const r = await honorerLaFinDeTour(guard.supabase, { combatId: guard.params.combatId!, actorUserId: guard.userId });
    return NextResponse.json(r, { status: 200 });
  } catch (error) {
    if (error instanceof EmptyCombatError) return NextResponse.json({ error: error.message }, { status: 400 });
    console.error("Fin de tour demandée non passée", error);
    return NextResponse.json({ error: "Le tour n'a pas pu passer." }, { status: 500 });
  }
}
