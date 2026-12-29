import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { piegesDuCombat } from "@/src/server/services/piegesDuMj";
import { brancherLesEclats } from "@/src/server/services/zonesALaTable";

// V4-258 : une créature convoquée qui part d'ici peut exploser (`eclatsDesConvoques.ts`).
brancherLesEclats();

/**
 * V4-96 (esquisse C) — les pièges posés sur le plan de ce combat, pour l'écran
 * de bataille du MJ seul : leurs cases, leur état, s'ils sont repérés. Lu à
 * l'ouverture de l'écran et après un geste sur un piège, jamais par pas ni en
 * sondage (docs/QUOTAS.md : trois lectures, dont tous les blocs « Pièges » du
 * monde en une requête).
 */
const zParams = z.object({ campaignId: z.string().uuid(), combatId: z.string().uuid() });

export async function GET(_request: Request, { params }: { params: Promise<{ campaignId: string; combatId: string }> }) {
  const p = zParams.safeParse(await params);
  if (!p.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const vue = await piegesDuCombat(supabase, { campaignId: p.data.campaignId, userId: user.id, combatId: p.data.combatId });
  if (vue === "forbidden") return NextResponse.json({ error: "Réservé au MJ de la campagne." }, { status: 403 });
  if (vue === "not_found") return NextResponse.json({ error: "Combat introuvable." }, { status: 404 });
  return NextResponse.json(vue, { status: 200 });
}
