import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createCampaignSchema } from "@/lib/campaigns/schemas";
import { createCampaign, listCampaigns } from "@/src/server/services/campaigns";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { peutJouerEnSolo } from "@/src/server/services/account";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const supabase = await createClient();

  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) {
    return NextResponse.json({ error: "Monde introuvable." }, { status: 404 });
  }

  const campaigns = await listCampaigns(supabase, world.id);
  return NextResponse.json({ campaigns }, { status: 200 });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;

  const body = await request.json().catch(() => null);
  const parsed = createCampaignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  }

  const world = await getWorldBySlug(supabase, worldSlug);
  if (!world) {
    return NextResponse.json({ error: "Monde introuvable." }, { status: 404 });
  }

  // V2-M2 (Lot M) : meme verrou que la creation de monde — ce chemin de
  // reparation (monde plus ancien sans campagne) ne doit pas devenir une
  // troisieme facon de contourner le mode solo.
  if (parsed.data.mode === "solo" && !(await peutJouerEnSolo(supabase, user.id))) {
    return NextResponse.json({ error: "Le mode solo est réservé au superadmin." }, { status: 403 });
  }

  const campaign = await createCampaign(supabase, {
    worldId: world.id,
    createdBy: user.id,
    name: parsed.data.name,
    rulesetId: parsed.data.rulesetId,
    mode: parsed.data.mode,
  });
  if (campaign === "world_already_has_campaign") {
    return NextResponse.json({ error: "Ce monde a déjà une campagne (un monde = une campagne)." }, { status: 409 });
  }
  return NextResponse.json(campaign, { status: 201 });
}
