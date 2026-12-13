import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { namesPageSchema } from "@/lib/characterActions/schemas";
import { getCampaign } from "@/src/server/services/campaigns";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { changerPageDesNoms, lirePageDesNoms, type ErreurPageDesNoms } from "@/src/server/services/pageDesNoms";
import type { Locale } from "@/src/i18n/request";

const MESSAGES: Record<ErreurPageDesNoms, string> = {
  feature_not_owned: "Ce personnage n'a pas le Présent des sauveurs.",
  deja_inscrit: "Ce nom est déjà sur la page.",
  page_pleine: "La page est pleine : efface un nom pour en inscrire un autre.",
  not_in_campaign: "Seul un personnage de la partie peut s'inscrire sur la page.",
  version_conflict: "La fiche a changé entre-temps : recharge la page.",
};

/**
 * V4-138 (esquisse 2A) — la page des noms du Présent des sauveurs, sur la
 * fiche de l'occultiste : la lire, inscrire un personnage de la partie, ou
 * effacer un nom. Droits de la fiche (`guardSheetActionRoute`, `canEditEntity`) ;
 * entrée Zod ; la place et la partie sont revérifiées par le moteur.
 * Coût : la fiche, les personnages de la partie ; une écriture du bloc du personnage.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, namesPageSchema);
  if (!guard.ok) return guard.response;
  const { supabase, entityId, body } = guard;
  const campaign = await getCampaign(supabase, body.campaignId);
  if (!campaign) return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });
  const locale = (await getLocale()) as Locale;
  const ctx = await resolveCharacterActionContext(supabase, entityId, body.campaignId, locale);
  if (!ctx) return NextResponse.json({ error: "Fiche de personnage introuvable." }, { status: 404 });

  if (body.geste === "lire") {
    const page = await lirePageDesNoms(supabase, { ctx, campaignId: body.campaignId });
    return page ? NextResponse.json(page, { status: 200 }) : NextResponse.json({ error: MESSAGES.feature_not_owned }, { status: 404 });
  }
  const r = await changerPageDesNoms(supabase, { ctx, campaignId: body.campaignId, geste: body.geste, entityId: body.nameEntityId });
  if (!r.ok) return NextResponse.json({ error: MESSAGES[r.reason], reason: r.reason }, { status: r.reason === "version_conflict" ? 409 : 400 });
  return NextResponse.json(r, { status: 200 });
}
