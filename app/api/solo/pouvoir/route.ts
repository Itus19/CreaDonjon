import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCampaignById, isCampaignGm } from "@/src/server/repos/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { lireLePouvoirDIci } from "@/src/server/services/tableauDuPouvoir";

const zCampaignId = z.string().uuid();

/**
 * V4-300 — ce que peut qui règne dans la ville de la scène, en lecture, pour le
 * MJ : groupes cachés compris. Réservé au MJ du monde et au MJ de la partie,
 * vérifié avant toute lecture (docs/SECURITE.md §2). Lu au clic, jamais en sondage.
 */
export async function GET(request: NextRequest) {
  const campaignId = zCampaignId.safeParse(request.nextUrl.searchParams.get("campaignId"));
  if (!campaignId.success) return NextResponse.json({ error: "Campagne invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const campaign = await getCampaignById(supabase, campaignId.data);
  const mj = campaign && ((await isWorldAdmin(supabase, { worldId: campaign.world_id, userId: user.id })) || (await isCampaignGm(supabase, { campaignId: campaign.id, userId: user.id })));
  if (!mj) return NextResponse.json({ error: "Réservé au MJ de la partie." }, { status: 403 });
  return NextResponse.json({ tableau: await lireLePouvoirDIci(supabase, campaign.id) }, { status: 200 });
}
