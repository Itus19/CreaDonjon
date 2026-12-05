import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { RELATIONSHIP_AXIS_KEYS } from "@/src/core/psyche/keys";
import { getEntityById } from "@/src/server/repos/entities";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { setAttitudeFacade } from "@/src/server/services/psyche";

const zParams = z.object({ id: z.string().uuid() });
const zAxe = z.enum(RELATIONSHIP_AXIS_KEYS);
const zBody = z.object({
  targetEntityId: z.string().uuid(),
  /** La façade entière, axe par axe ; `null` : il montre ce qu'il ressent. */
  facade: z
    .record(z.string(), z.number().int().min(-100).max(100))
    .refine((f) => Object.keys(f).every((k) => zAxe.safeParse(k).success), { message: "Axe inconnu." })
    .nullable(),
  summary: z.string().trim().min(1).max(500),
});

/**
 * V3.2-15 (ADR 0111) — Le MJ pose, corrige ou lève la façade d'une fiche
 * envers une cible : ce qu'elle laisse voir, quand ce n'est pas ce qu'elle
 * ressent. Un souvenir d'origine `gm` au journal de la paire.
 *
 * Réservé au MJ du monde : la façade est un secret, comme la vérité qu'elle
 * cache, et l'écran d'une personne qui joue n'en voit que l'effet.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const parsedParams = zParams.safeParse(await params);
  if (!parsedParams.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const parsed = zBody.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const source = await getEntityById(supabase, parsedParams.data.id);
  if (!source || !(await isWorldAdmin(supabase, { worldId: source.world_id, userId: user.id }))) {
    return NextResponse.json({ error: "Vous ne pouvez pas modifier cette fiche." }, { status: 403 });
  }

  const result = await setAttitudeFacade(supabase, {
    sourceEntityId: source.id,
    targetEntityId: parsed.data.targetEntityId,
    facade: parsed.data.facade,
    summary: parsed.data.summary,
    origin: "gm",
  });
  if (!result.ok) {
    if (result.reason === "no_campaign") return NextResponse.json({ error: "Ce monde n'a pas de campagne active." }, { status: 400 });
    return NextResponse.json({ error: "Axe inconnu." }, { status: 400 });
  }
  return NextResponse.json({ axes: result.axes, shownAxes: result.shownAxes }, { status: 200 });
}
