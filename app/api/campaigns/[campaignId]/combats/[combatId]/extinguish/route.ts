import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { eteindreLesFlammes } from "@/src/server/services/extinctionALaTable";

const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });
const zCorps = z.object({ participantId: z.string().uuid() }).strict();

const MESSAGES = {
  not_found: { status: 404, error: "Combat ou participant introuvable." },
  not_running: { status: 409, error: "Le combat n'est pas en cours." },
  no_character: { status: 403, error: "Aucun personnage à toi dans cette campagne." },
  not_yours: { status: 403, error: "Tu ne fais agir que ton personnage." },
  not_burning: { status: 409, error: "Cette créature n'est pas en feu." },
} as const;

/**
 * V4-132 (esquisse A) — éteindre les flammes (feu grégeois) à la table : le
 * MJ fait agir tout le monde, une joueuse son seul PJ ; le service le
 * revérifie, paie l'action, retire « En feu » et met À terre.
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

  const result = await eteindreLesFlammes(supabase, { ...parsedParams.data, ...parsed.data, userId: user.id });
  if (!result.ok) {
    const { status, error } = MESSAGES[result.reason];
    return NextResponse.json({ error }, { status });
  }
  return NextResponse.json(result, { status: 200 });
}
