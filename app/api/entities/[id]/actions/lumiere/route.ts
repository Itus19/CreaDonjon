import { NextResponse, type NextRequest } from "next/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { lumiereSchema } from "@/lib/characterActions/schemas";
import { gesteDeLumiere, type RefusDeLumiere } from "@/src/server/services/lumieresPortees";

const MESSAGES: Record<RefusDeLumiere, { status: number; error: string }> = {
  forbidden: { status: 403, error: "Ce n'est pas ta fiche." },
  not_found: { status: 404, error: "Cet objet n'est plus dans le sac." },
  not_a_light: { status: 409, error: "Cet objet ne s'allume pas." },
  no_tinderbox: { status: 409, error: "Il faut une boîte d'allume-feu dans le sac." },
  already_lit: { status: 409, error: "Elle est déjà allumée." },
  not_lit: { status: 409, error: "Elle n'est pas allumée." },
  no_hood: { status: 409, error: "Seule la lanterne à capuchon en a un." },
  no_bonus: { status: 409, error: "L'action Bonus est déjà prise ce tour." },
  no_interaction: { status: 409, error: "Un état empêche d'agir : la lumière reste allumée." },
  no_oil: { status: 409, error: "Il faut une flasque d'huile dans le sac." },
  bag_busy: { status: 409, error: "Le sac vient de changer : recommence." },
};

/**
 * V4-187 (esquisse A de l'auteur) — la pastille de flamme du Sac : allumer
 * une torche, une bougie, une lampe ou une lanterne (boîte d'allume-feu,
 * action Bonus en combat), l'éteindre, ou baisser le capuchon d'une lanterne.
 * Le droit d'éditer la fiche suffit, comme l'équipement.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, lumiereSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;
  try {
    const r = await gesteDeLumiere(supabase, { campaignId: body.campaignId, entityId, userId, ligneId: body.ligneId, geste: body.geste });
    if (!r.ok) {
      const { status, error } = MESSAGES[r.reason];
      return NextResponse.json({ error }, { status });
    }
    return NextResponse.json({ phrase: r.phrase }, { status: 200 });
  } catch (e) {
    console.error("V4-187 : geste de lumière impossible", entityId, e);
    return NextResponse.json({ error: "La lumière n'a pas pu changer." }, { status: 500 });
  }
}
