import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { fontOfMagicSchema } from "@/lib/characterActions/schemas";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { getCampaign } from "@/src/server/services/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { sourceDeMagieDeLaFiche, type SourceDeMagieRefus } from "@/src/server/services/sourceDeMagie";
import { spendTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";
import type { Locale } from "@/src/i18n/request";

const STATUTS: Record<SourceDeMagieRefus, number> = {
  pas_d_aptitude: 403,
  aucun_emplacement: 409,
  points_au_maximum: 409,
  niveau_trop_haut: 400,
  niveau_insuffisant: 409,
  points_insuffisants: 409,
  action_bonus_interdite: 409,
};

/**
 * V4-134 (esquisse A) — Source de magie depuis l'onglet Magie. Même barrière
 * que les autres gestes de la fiche (`guardSheetActionRoute` : Zod, session,
 * droit d'agir). En combat, la création paie l'action Bonus sur le budget de
 * la table. Le refus rend la phrase du moteur.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, fontOfMagicSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;

  const locale = (await getLocale()) as Locale;
  const ctx = await resolveCharacterActionContext(supabase, entityId, body.campaignId, locale);
  if (!ctx) return NextResponse.json({ error: "Fiche de personnage introuvable ou sans ruleset résolvable." }, { status: 404 });

  const campaignId = body.campaignId;
  const issue = await sourceDeMagieDeLaFiche(supabase, {
    ctx,
    campaignId,
    callerId: userId,
    demande: { mode: body.mode, niveau: body.niveau },
    payerBonus: async () => {
      if (!campaignId) return null;
      const campagne = await getCampaign(supabase, campaignId);
      if (!campagne) return null;
      const callerIsGm = await isWorldAdmin(supabase, { worldId: campagne.worldId, userId });
      const r = await spendTurnBudgetFor(supabase, { campaignId, actor: { entityId }, kind: "bonus", attacksPerAction: ctx.sheet.attacksPerAction, callerIsGm });
      if (!r) return null;
      return !r.interdit;
    },
  });
  if (!issue.ok) return NextResponse.json({ error: issue.fait }, { status: STATUTS[issue.refus] });
  return NextResponse.json({ fait: issue.fait, niveau: issue.niveau, points: issue.points }, { status: 200 });
}
