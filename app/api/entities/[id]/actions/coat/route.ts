import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { coatWeaponSchema } from "@/lib/characterActions/schemas";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { getCampaign } from "@/src/server/services/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { enduireALaTable } from "@/src/server/services/poisonALaTable";
import type { Locale } from "@/src/i18n/request";

const MESSAGES = {
  not_found: { status: 404, error: "Fiche de personnage ou campagne introuvable." },
  no_dose: { status: 409, error: "Cette dose ne s'applique pas sur une arme, ou n'est plus dans le sac." },
  no_weapon: { status: 409, error: "Il faut tenir en main l'arme à enduire." },
} as const;

/**
 * V4-132 (modèle de V4-94) — enduire une arme tenue d'une dose de poison du
 * sac, à la table. Entrée Zod, droit d'agir sur la fiche (garde commune,
 * `canEditEntity`) ; le service revérifie la dose et l'arme, paie l'action
 * Bonus en combat, et pose l'enduit (la dose part au coup qui blesse).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, coatWeaponSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;
  const campaign = await getCampaign(supabase, body.campaignId);
  if (!campaign) return NextResponse.json({ error: MESSAGES.not_found.error }, { status: 404 });
  const callerIsGm = await isWorldAdmin(supabase, { worldId: campaign.worldId, userId });
  const r = await enduireALaTable(supabase, { entityId, campaignId: body.campaignId, callerId: userId, callerIsGm, locale: (await getLocale()) as Locale, doseId: body.doseId, armeId: body.armeId, moteur: MOTEUR_DES_AFFLICTIONS });
  if (!r.ok) {
    const { status, error } = MESSAGES[r.reason];
    return NextResponse.json({ error: r.detail ?? error }, { status });
  }
  return NextResponse.json(r, { status: 200 });
}
