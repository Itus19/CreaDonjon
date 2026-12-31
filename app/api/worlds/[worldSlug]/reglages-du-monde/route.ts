import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { zReglagesDuMonde } from "@/src/core/worldgen/reglagesDuMonde";
import { changerLesReglagesDuMonde } from "@/src/server/services/reglagesDuMonde";
import { getWorldBySlug } from "@/src/server/services/worlds";

/** V4-277 — ce que l'histoire du monde simule, changé en cours de partie par la personne à qui le monde appartient. */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const parsed = zReglagesDuMonde.strict().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) return NextResponse.json({ error: "Monde introuvable." }, { status: 404 });

  const issue = await changerLesReglagesDuMonde(supabase, { worldId: world.id, userId: user.id, patch: parsed.data });
  if (issue === "ok") return NextResponse.json({ ok: true }, { status: 200 });
  if (issue === "fixed") return NextResponse.json({ error: "Ce réglage se choisit à la création du monde et ne change plus." }, { status: 409 });
  if (issue === "forbidden") return NextResponse.json({ error: "Seule la personne à qui appartient ce monde peut le régler." }, { status: 403 });
  if (issue === "not_found") return NextResponse.json({ error: "Ce monde n'a pas de carte." }, { status: 404 });
  return NextResponse.json({ error: "Le monde a changé entre-temps ; réessaie." }, { status: 409 });
}
