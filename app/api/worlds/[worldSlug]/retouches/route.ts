import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { zAdresseDeRetouche, zRetoucheDemandee } from "@/src/core/schemas/retoucheDemandee";
import { donnerSaPage, lireLaContreeDuMj, lireLaVilleDuMj, poserUneRetouche, retirerUneRetouche, type RefusDeRetouche } from "@/src/server/services/retouchesDeLaCarte";
import { getWorldBySlug } from "@/src/server/services/worlds";

/**
 * V5-14 — les retouches de la carte, pour le MJ de ce monde seul (`isWorldAdmin`, dans le service) :
 * GET lit un palier entier, POST pose une retouche (ou fait naître la page d'une ville), DELETE en retire une.
 */
type Contexte = { params: Promise<{ worldSlug: string }> };

const REFUS: Record<RefusDeRetouche, { status: number; error: string }> = {
  forbidden: { status: 403, error: "Seul le MJ de ce monde peut retoucher sa carte." },
  not_found: { status: 404, error: "Cet endroit n'est plus sur la carte." },
  impossible: { status: 422, error: "Rien ne peut se poser là. Choisis un autre endroit." },
  plein: { status: 422, error: "Cette carte a trop de retouches : retires-en d'abord." },
  conflict: { status: 409, error: "La carte a changé entre-temps. Réessaie." },
  sans_page: { status: 409, error: "Cette ville n'a pas encore sa page." },
};
const refuser = (reason: RefusDeRetouche) => NextResponse.json({ error: REFUS[reason].error, reason }, { status: REFUS[reason].status });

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

const zLecture = z.object({ palier: z.enum(["contree", "ville"]), siteId: z.string().min(1).max(160) });
const zPose = z.union([z.strictObject({ demande: zRetoucheDemandee, remplace: zAdresseDeRetouche.optional() }), z.strictObject({ page: z.string().min(1).max(160) })]);

export async function GET(request: NextRequest, { params }: Contexte) {
  const parsed = zLecture.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Palier inconnu." }, { status: 400 });
  const d = await demandeur(params);
  if (d.refus) return d.refus;
  const { siteId } = parsed.data;
  const r = parsed.data.palier === "contree" ? await lireLaContreeDuMj(d.supabase, { ...d.qui, siteId }) : await lireLaVilleDuMj(d.supabase, { ...d.qui, siteId });
  return r.ok ? NextResponse.json(r) : refuser(r.reason);
}

export async function POST(request: NextRequest, { params }: Contexte) {
  const parsed = zPose.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Retouche invalide." }, { status: 400 });
  const d = await demandeur(params);
  if (d.refus) return d.refus;
  const r = "page" in parsed.data ? await donnerSaPage(d.supabase, { ...d.qui, siteId: parsed.data.page }) : await poserUneRetouche(d.supabase, { ...d.qui, ...parsed.data });
  return r.ok ? NextResponse.json(r) : refuser(r.reason);
}

export async function DELETE(request: NextRequest, { params }: Contexte) {
  const parsed = zAdresseDeRetouche.strict().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Retouche invalide." }, { status: 400 });
  const d = await demandeur(params);
  if (d.refus) return d.refus;
  const r = await retirerUneRetouche(d.supabase, { ...d.qui, adresse: parsed.data });
  return r.ok ? NextResponse.json(r) : refuser(r.reason);
}
