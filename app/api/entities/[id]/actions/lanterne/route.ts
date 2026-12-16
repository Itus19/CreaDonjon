import { NextResponse, type NextRequest } from "next/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { lanterneSchema } from "@/lib/characterActions/schemas";
import { tournerLaLanterne, type RefusDeFaisceau } from "@/src/server/services/lumieresPortees";

const MESSAGES: Record<RefusDeFaisceau, { status: number; error: string }> = {
  forbidden: { status: 403, error: "Ce n'est pas ta fiche." },
  not_lit: { status: 409, error: "Aucune lanterne sourde n'est allumée." },
  no_position: { status: 409, error: "Le jeton n'est pas posé sur le plan." },
  no_direction: { status: 409, error: "Touche un point à côté du jeton, pas dessus." },
};

/**
 * V4-187 (esquisse A de l'auteur) — tourner la lanterne sourde d'une touche
 * sur le plan : son cône regarde de la place du jeton vers ce point. Aucune
 * action ; le droit d'éditer la fiche suffit, comme la pastille de flamme.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, lanterneSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;
  try {
    const r = await tournerLaLanterne(supabase, { campaignId: body.campaignId, entityId, userId, vers: body.vers });
    if (!r.ok) {
      const { status, error } = MESSAGES[r.reason];
      return NextResponse.json({ error }, { status });
    }
    return NextResponse.json({ phrase: r.phrase, vers: r.vers }, { status: 200 });
  } catch (e) {
    console.error("V4-187 : lanterne non tournée", entityId, e);
    return NextResponse.json({ error: "La lanterne n'a pas pu tourner." }, { status: 500 });
  }
}
