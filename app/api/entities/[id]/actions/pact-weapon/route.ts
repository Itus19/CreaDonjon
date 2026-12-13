import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { pactWeaponSchema } from "@/lib/characterActions/schemas";
import { getCampaign } from "@/src/server/services/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { lierArmeDePacte, romprePacte } from "@/src/server/services/armeDePacte";
import type { Locale } from "@/src/i18n/request";

const MESSAGES: Record<string, string> = {
  not_found: "Fiche de personnage ou campagne introuvable.",
  feature_not_owned: "Ce personnage n'a pas le Pacte de la lame.",
  weapon_not_allowed: "Le pacte n'invoque qu'une arme courante ou de guerre de corps à corps.",
  weapon_not_held: "Il faut tenir une arme de corps à corps pour la lier au pacte.",
  item_not_found: "Cette arme n'est pas dans le sac.",
  limit_reached: "Déjà utilisée ce tour-ci.",
};

/**
 * V4-137 — la carte « Arme de pacte » : invoquer ou lier (action Bonus, payée
 * par l'activation de la fiche), ou rompre le lien. Droits de la fiche
 * (`guardSheetActionRoute`, `canEditEntity`) ; entrée Zod ; l'arme et le coût
 * sont revérifiés par le moteur. Coût : une activation et une écriture du sac.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, pactWeaponSchema);
  if (!guard.ok) return guard.response;
  const { supabase, entityId, body, userId } = guard;
  const campaign = await getCampaign(supabase, body.campaignId);
  if (!campaign) return NextResponse.json({ error: MESSAGES.not_found }, { status: 404 });
  const locale = (await getLocale()) as Locale;

  if (body.geste === "rompre") {
    const r = await romprePacte(supabase, { entityId, campaignId: body.campaignId, callerId: userId, locale });
    return r.ok ? NextResponse.json(r, { status: 200 }) : NextResponse.json({ error: MESSAGES.not_found }, { status: 404 });
  }
  const callerIsGm = await isWorldAdmin(supabase, { worldId: campaign.worldId, userId });
  const r = await lierArmeDePacte(supabase, {
    entityId,
    campaignId: body.campaignId,
    callerId: userId,
    callerIsGm,
    locale,
    type: body.type,
    ...(body.geste === "invoquer" ? { invoquer: body.weaponKey } : { lier: body.itemId }),
  });
  if (!r.ok) return NextResponse.json({ error: MESSAGES[r.reason] ?? "L'arme de pacte n'a pas pu être posée.", reason: r.reason }, { status: 400 });
  return NextResponse.json(r, { status: 200 });
}
