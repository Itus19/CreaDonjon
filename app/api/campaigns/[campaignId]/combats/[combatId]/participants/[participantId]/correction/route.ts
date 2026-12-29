import { NextResponse, type NextRequest } from "next/server";
import { guardCombatRoute } from "@/lib/combats/routeGuard";
import { zCorrection } from "@/src/core/rules/correctionsALaMain";
import { corrigerALaMain } from "@/src/server/services/correctionsALaMain";
import { brancherLesEclats } from "@/src/server/services/zonesALaTable";

// V4-258 : une créature convoquée qui part d'ici peut exploser (`eclatsDesConvoques.ts`).
brancherLesEclats();

type Params = { params: Promise<{ campaignId: string; combatId: string; participantId: string }> };

const ERREURS = {
  not_found: { status: 404, error: "Participant introuvable dans ce combat." },
  not_a_character: { status: 400, error: "Seul un personnage a un épuisement et une inspiration." },
  not_running: { status: 409, error: "Le combat n'est pas en cours : il n'y a pas de tour à rendre." },
} as const;

/**
 * V4-160 — corriger à la main en combat : PV, PV temporaires, initiative, CA du combat,
 * épuisement, inspiration, ou rendre l'action, l'action bonus, la réaction, le mouvement.
 * Aucune règle jouée ; le journal marque « à la main ». MJ seulement (garde des routes de combat).
 */
export async function POST(request: NextRequest, { params }: Params) {
  const guard = await guardCombatRoute(params);
  if (!guard.ok) return guard.response;

  const parsed = zCorrection.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });

  const result = await corrigerALaMain(guard.supabase, {
    campaignId: guard.params.campaignId,
    combatId: guard.params.combatId!,
    participantId: guard.params.participantId!,
    correction: parsed.data,
    actorUserId: guard.userId,
  });
  if (!result.ok) {
    const { status, error } = ERREURS[result.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json({ note: result.note }, { status: 200 });
}
