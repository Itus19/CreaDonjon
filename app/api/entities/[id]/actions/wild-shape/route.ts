import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { wildShapeSchema } from "@/lib/characterActions/schemas";
import { getCampaign } from "@/src/server/services/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { changerFormesSauvages, lireFormesSauvages, redevenirSoiMeme, type ErreurFormesSauvages } from "@/src/server/services/formesSauvagesALaTable";
import type { Locale } from "@/src/i18n/request";

const MESSAGES: Record<ErreurFormesSauvages, string> = {
  not_beast: "La Forme sauvage ne prend que la forme d'une Bête.",
  cr_too_high: "Cette bête est trop puissante pour ce niveau de Druide.",
  no_fly_yet: "Pas de forme qui vole avant le niveau 8 de Druide.",
  already_known: "Cette forme est déjà connue.",
  too_many: "Toutes les formes connues de ce niveau sont prises.",
  swap_after_long_rest: "Une forme connue ne s'échange qu'après un repos long.",
  unknown_form: "Cette forme n'est pas parmi les formes connues.",
  not_a_beast_sheet: "La fiche de cette créature n'a pas de statistiques lisibles.",
  version_conflict: "La fiche a changé entre-temps : recharge la page.",
};

/**
 * V4-167 (esquisses 1A et 2A) — la Forme sauvage à la table : la rangée des
 * formes connues de la carte de l'aptitude, et « Redevenir soi-même ». Les
 * droits sont ceux de la fiche (`guardSheetActionRoute`) ; chaque changement
 * est revérifié par le moteur (FP, vol, nombre, échange au repos long).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, wildShapeSchema);
  if (!guard.ok) return guard.response;
  const { supabase, entityId, body, userId } = guard;
  const campaign = await getCampaign(supabase, body.campaignId);
  if (!campaign) return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });
  const locale = (await getLocale()) as Locale;
  const ctx = await resolveCharacterActionContext(supabase, entityId, body.campaignId, locale);
  if (!ctx) return NextResponse.json({ error: "Fiche de personnage introuvable." }, { status: 404 });

  if (body.geste === "lire") {
    return NextResponse.json(await lireFormesSauvages(supabase, { ctx, worldId: campaign.worldId, campaignId: body.campaignId, locale, avecPermises: body.permises }), { status: 200 });
  }
  if (body.geste === "redevenir") {
    const callerIsGm = await isWorldAdmin(supabase, { worldId: campaign.worldId, userId });
    const fait = await redevenirSoiMeme(supabase, { ctx, campaignId: body.campaignId, callerId: userId, callerIsGm });
    return fait ? NextResponse.json({ ok: true }, { status: 200 }) : NextResponse.json({ error: "Ce personnage n'est pas sous Forme sauvage." }, { status: 409 });
  }
  const r = await changerFormesSauvages(supabase, { ctx, campaignId: body.campaignId, actorUserId: userId, ...(body.geste === "ajouter" ? { ajout: body.cle } : { retrait: body.cle }) });
  if (!r.ok) return NextResponse.json({ error: MESSAGES[r.reason] }, { status: r.reason === "version_conflict" ? 409 : 422 });
  return NextResponse.json({ ok: true }, { status: 200 });
}
