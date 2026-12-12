import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { guardCombatRoute } from "@/lib/combats/routeGuard";
import { zObstacles } from "@/src/core/rules/obstaclesDuCombat";
import { ecrireObstacles } from "@/src/server/services/obstaclesDuCombat";

type Params = { params: Promise<{ campaignId: string; combatId: string }> };

const zCorps = z.object({ obstacles: zObstacles }).strict();

const ERREURS = {
  not_found: { status: 404, error: "Combat introuvable." },
  ended: { status: 409, error: "Le combat est terminé : son plan ne change plus." },
} as const;

/**
 * V4-161 (ADR 0167) — le MJ écrit les cases d'obstacle du plan d'un bloc
 * (« Terminé ») : mur, abri important, abri partiel, terrain difficile.
 * MJ seulement (garde des routes de combat, et RLS de `combats`).
 */
export async function PUT(request: NextRequest, { params }: Params) {
  const guard = await guardCombatRoute(params);
  if (!guard.ok) return guard.response;

  const parsed = zCorps.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });

  const result = await ecrireObstacles(guard.supabase, { campaignId: guard.params.campaignId, combatId: guard.params.combatId!, obstacles: parsed.data.obstacles });
  if (!result.ok) {
    const { status, error } = ERREURS[result.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json({ count: result.count }, { status: 200 });
}
