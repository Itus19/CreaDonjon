import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { entityCampaignQuerySchema, searchParamsToObject } from "@/lib/queryParams/schemas";
import { createClient } from "@/lib/supabase/server";
import type { Locale } from "@/src/i18n/request";
import { checkSheetActionAccess } from "@/src/server/services/sheetActionAccess";
import { foiVue } from "@/src/server/services/foiEnJeu";

const zEntityIdParams = z.object({ id: z.string().uuid() });

/** V5-34 : la foi en jeu de cette entité, sous les droits de qui joue sa fiche ; 404 quand les fois n'ont pas d'effet dans cette partie. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const adresse = zEntityIdParams.safeParse(await params);
  const requete = entityCampaignQuerySchema.safeParse(searchParamsToObject(request.nextUrl.searchParams));
  if (!adresse.success || !requete.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  // Sa Faveur et ses actes ne regardent que qui la joue et qui mène la partie.
  const { access } = await checkSheetActionAccess(supabase, { userId: user.id, entityId: adresse.data.id, campaignId: requete.data.campaignId ?? null });
  if (access !== "ok") return NextResponse.json({ error: "Vous n'avez pas le droit de lire cette foi." }, { status: 403 });

  const vu = await foiVue(supabase, { entityId: adresse.data.id, campaignId: requete.data.campaignId ?? null, userId: user.id, locale: (await getLocale()) as Locale });
  return vu ? NextResponse.json(vu) : NextResponse.json({ error: "Dans cette partie, les fois n'ont pas d'effet." }, { status: 404 });
}
