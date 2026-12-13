import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { poserUnMur } from "@/src/server/services/poserUnMur";

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });
/** Le plan va de −1 000 à +1 000 m (comme la place d'un jeton). */
const zPoint = z.object({ x: z.number().min(-1000).max(1000), y: z.number().min(-1000).max(1000) }).strict();
const zCorps = z.union([
  z.object({ zoneId: z.string().min(1).max(300), a: zPoint, b: zPoint, cote: z.enum(["left", "right", "inside", "outside"]).optional() }).strict(),
  z.object({ zoneId: z.string().min(1).max(300), retourner: z.literal(true) }).strict(),
]);

const MESSAGES = {
  not_found: { status: 404, error: "Combat ou mur introuvable." },
  not_running: { status: 409, error: "Le combat n'est pas en cours." },
  not_a_wall: { status: 409, error: "Cette zone n'est pas un mur." },
  not_yours: { status: 403, error: "Tu ne poses que les murs de ton personnage." },
  no_side: { status: 409, error: "Ce mur n'a pas de côté à retourner." },
} as const;

/**
 * V4-143 (esquisse A) — poser un mur par deux touches sur le plan, ou
 * retourner son côté actif (Mur de feu). Le MJ pose tous les murs, une
 * joueuse ceux de son personnage ; le service le revérifie.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const parsedParams = zParams.safeParse(await params);
  if (!parsedParams.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const parsed = zCorps.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const c = parsed.data;
  const geste = "retourner" in c ? { retourner: true as const } : { a: c.a, b: c.b, ...(c.cote ? { cote: c.cote } : {}) };
  try {
    const result = await poserUnMur(supabase, { ...parsedParams.data, userId: user.id, zoneId: c.zoneId, geste });
    if (!result.ok) {
      const { status, error } = MESSAGES[result.reason];
      return NextResponse.json({ error }, { status });
    }
    return NextResponse.json(result, { status: 200 });
  } catch (e) {
    console.error("Pose du mur impossible", parsedParams.data.combatId, e);
    return NextResponse.json({ error: "Le mur n'a pas pu être posé." }, { status: 500 });
  }
}
