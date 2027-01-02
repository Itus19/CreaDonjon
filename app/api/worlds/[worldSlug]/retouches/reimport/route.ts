import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { zCarteNouvelle } from "@/src/core/worldgen/retouches/reimport";
import { annuler, reimporter, type RefusDeReimport } from "@/src/server/services/reimportDeLaCarte";
import { getWorldBySlug } from "@/src/server/services/worlds";

/**
 * V5-78 — la carte corrigée d'un monde, pour son MJ seul (`isWorldAdmin` et
 * `canEditEntity`, dans le service) : POST la réimporte, DELETE annule le
 * dernier réimport. Le corps pèse environ 1,1 Mo pour Anteau, sous les 4,5 Mo
 * de l'hébergeur (docs/QUOTAS.md).
 */
type Contexte = { params: Promise<{ worldSlug: string }> };

const REFUS: Record<RefusDeReimport, { status: number; error: string }> = {
  forbidden: { status: 403, error: "Seul le MJ de ce monde peut changer sa carte." },
  not_found: { status: 404, error: "Ce monde n'a pas de carte à corriger." },
  solo: { status: 409, error: "Une partie solo se joue dans ce monde : son histoire est déjà écrite sur cette carte, elle ne se réimporte pas." },
  autre_carte: { status: 422, error: "Ce fichier est une autre carte : moins de la moitié des villes se reconnaissent. Crée plutôt un monde neuf." },
  plein: { status: 422, error: "Cette correction demande trop de retouches. Crée plutôt un monde neuf, ou retire d'abord des retouches." },
  conflict: { status: 409, error: "La carte a changé entre-temps. Recharge la page et réessaie." },
  rien_a_annuler: { status: 409, error: "Il n'y a pas de réimport à annuler." },
};
const refuser = (reason: RefusDeReimport) => NextResponse.json({ error: REFUS[reason].error, reason }, { status: REFUS[reason].status });

async function demandeur(params: Contexte["params"]) {
  const { worldSlug } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { refus: NextResponse.json({ error: "Non authentifié." }, { status: 401 }) };
  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) return { refus: NextResponse.json({ error: "Monde introuvable." }, { status: 404 }) };
  return { supabase, qui: { worldId: world.id, userId: user.id } };
}

export async function POST(request: NextRequest, { params }: Contexte) {
  // Qui demande d'abord : un corps d'un mégaoctet ne se lit pas pour une personne inconnue.
  const d = await demandeur(params);
  if (d.refus) return d.refus;
  const parsed = zCarteNouvelle.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Ce fichier de carte est illisible." }, { status: 400 });
  const r = await reimporter(d.supabase, { ...d.qui, nouvelle: parsed.data });
  return r.ok ? NextResponse.json(r) : refuser(r.reason);
}

/** Sans corps ni paramètre : il n'y a qu'un réimport à annuler, le dernier. */
export async function DELETE(_request: NextRequest, { params }: Contexte) {
  const d = await demandeur(params);
  if (d.refus) return d.refus;
  const r = await annuler(d.supabase, d.qui);
  return r.ok ? NextResponse.json(r) : refuser(r.reason);
}
