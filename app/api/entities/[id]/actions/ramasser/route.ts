import { NextResponse, type NextRequest } from "next/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { ramasserSchema } from "@/lib/characterActions/schemas";
import { ramasserDuSol } from "@/src/server/services/ramasser";

const ERREURS = {
  not_here: { message: "Cet objet n'est pas au sol ici.", status: 404 },
  too_far: { message: "Cet objet est tombé trop loin : approche-toi d'abord sur le plan.", status: 409 },
  item_not_found: { message: "Cet objet n'est plus dans ton sac.", status: 404 },
  conflict: { message: "L'inventaire a été modifié entre-temps. Réessaie.", status: 409 },
  forbidden: { message: "Tu n'as pas le droit de modifier cet inventaire.", status: 403 },
  not_found: { message: "Fiche introuvable.", status: 404 },
} as const;

/** V4-180 (esquisse C) — « Ramasser » : l'objet lâché revient dans les mains du personnage. Le droit d'éditer la fiche suffit. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, ramasserSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;
  const r = await ramasserDuSol(supabase, { campaignId: body.campaignId, entityId, itemId: body.itemId, callerId: userId });
  if (!r.ok) {
    const { message, status } = ERREURS[r.reason];
    return NextResponse.json({ error: message }, { status });
  }
  return NextResponse.json({ ok: true }, { status: 200 });
}
