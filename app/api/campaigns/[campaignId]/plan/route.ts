import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { deplacerSurLePlan, loadVueDuPlan } from "@/src/server/services/vueDuPlan";

const zParams = z.object({ campaignId: z.string().uuid() });
/** Un point en mètres ; un plan ne dépasse jamais 40 m (V3.2-122), la marge refuse le reste. */
const zCorps = z.object({ x: z.number().finite().min(0).max(100), y: z.number().finite().min(0).max(100) }).strict();

const ERREURS = {
  not_found: { status: 404, error: "Partie introuvable." },
  not_solo: { status: 409, error: "Le plan de la pièce ne se montre qu'en partie solo." },
  forbidden: { status: 403, error: "Seule la personne qui joue cette partie voit son plan." },
  no_scene: { status: 404, error: "La partie n'a pas encore de scène." },
  no_place: { status: 422, error: "Aucune place libre par là." },
  no_movement: { status: 409, error: "Ton personnage a déjà fait tout son mouvement ce round-ci." },
} as const;

async function appelante() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

/**
 * V3.2-140 — le plan de la pièce tel que le voit le personnage, lu à
 * l'ouverture de l'onglet Plan et après chaque tour (docs/CABLAGE.md C1). Tout
 * le filtrage se fait dans `loadVueDuPlan`, avant l'envoi (règle absolue 5).
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const adresse = zParams.safeParse(await params);
  if (!adresse.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const { supabase, user } = await appelante();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const r = await loadVueDuPlan(supabase, { campaignId: adresse.data.campaignId, userId: user.id });
  if (!r.ok) {
    const e = ERREURS[r.reason];
    return NextResponse.json({ error: e.error }, { status: e.status });
  }
  return NextResponse.json(r.view, { status: 200 });
}

/** Propose un déplacement vers un point du plan ; le moteur choisit la place et rend la vue d'après. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const adresse = zParams.safeParse(await params);
  if (!adresse.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const corps = zCorps.safeParse(await request.json().catch(() => null));
  if (!corps.success) return NextResponse.json({ error: "Point invalide." }, { status: 400 });
  const { supabase, user } = await appelante();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  try {
    const r = await deplacerSurLePlan(supabase, { campaignId: adresse.data.campaignId, userId: user.id, target: corps.data });
    if (!r.ok) {
      const e = ERREURS[r.reason];
      return NextResponse.json({ error: e.error }, { status: e.status });
    }
    return NextResponse.json(r.view, { status: 200 });
  } catch (erreur) {
    console.error("Déplacement sur le plan en échec", erreur);
    return NextResponse.json({ error: "Le déplacement n'a pas pu s'écrire." }, { status: 500 });
  }
}
