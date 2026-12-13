import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dirigerLeVent } from "@/src/server/services/dirigerLeVent";

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });
/** Le plan va de −1 000 à +1 000 m (comme la place d'un jeton). */
const zPoint = z.object({ x: z.number().min(-1000).max(1000), y: z.number().min(-1000).max(1000) }).strict();
const zCorps = z.object({ zoneId: z.string().min(1).max(300), vers: zPoint }).strict();

const MESSAGES = {
  not_found: { status: 404, error: "Combat ou vent introuvable." },
  not_running: { status: 409, error: "Le combat n'est pas en cours." },
  not_aimed: { status: 409, error: "Cette zone ne se dirige pas." },
  not_yours: { status: 403, error: "Tu ne diriges que le vent de ton personnage." },
  no_direction: { status: 409, error: "Touche le plan ailleurs que sur le jeton qui lance le vent." },
  no_bonus: { status: 409, error: "Tourner le vent demande l'action Bonus, déjà prise ce tour." },
} as const;

/**
 * V4-187 (esquisse A) — diriger une ligne de vent (Bourrasque) d'une touche
 * vers où souffler ; la reprendre ensuite, c'est « Tourner le vent » (action
 * Bonus). Le MJ dirige tous les vents, une joueuse celui de son personnage ;
 * le service le revérifie.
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
  try {
    const result = await dirigerLeVent(supabase, { ...parsedParams.data, userId: user.id, zoneId: parsed.data.zoneId, vers: parsed.data.vers });
    if (!result.ok) {
      const { status, error } = MESSAGES[result.reason];
      return NextResponse.json({ error }, { status });
    }
    return NextResponse.json(result, { status: 200 });
  } catch (e) {
    console.error("Direction du vent impossible", parsedParams.data.combatId, e);
    return NextResponse.json({ error: "Le vent n'a pas pu être dirigé." }, { status: 500 });
  }
}
