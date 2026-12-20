import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { rangerItemSchema } from "@/lib/characterActions/schemas";
import { rangerDepuisLaFiche } from "@/src/server/services/sacSansFondSolo";
import type { Locale } from "@/src/i18n/request";
import { getCampaign } from "@/src/server/services/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";

const ERREURS = {
  not_found: { message: "Fiche de personnage introuvable.", status: 404 },
  item_not_found: { message: "Cet objet n'est pas dans le sac.", status: 404 },
  pas_un_contenant: { message: "Cet objet ne contient rien ainsi.", status: 400 },
  refuse: { message: "Rien n'a bougé.", status: 409 },
  forbidden: { message: "Vous n'avez pas le droit de modifier cet inventaire.", status: 403 },
  conflict: { message: "L'inventaire a été modifié entre-temps. Réessayez.", status: 409 },
} as const;

/**
 * V4-196 (esquisse A) — « Ranger » et « Sortir » de l'onglet Sac (Sac sans fond). Rend le fait et le sac
 * déjà déguisé pour qui ne voit pas les secrets ; un geste qui perdrait le sac rend d'abord `aConfirmer`.
 * Lectures : la campagne, la fiche, le sac ; une écriture au plus (le sac) ; en combat, le budget du tour.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, rangerItemSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;
  const locale = (await getLocale()) as Locale;
  // En combat, « Sortir » dépense l'action Utiliser : le MJ écrit le budget directement, un joueur par changement signé.
  const campagne = body.campaignId ? await getCampaign(supabase, body.campaignId) : null;
  const callerIsGm = campagne ? await isWorldAdmin(supabase, { worldId: campagne.worldId, userId }) : false;
  const r = await rangerDepuisLaFiche(supabase, { entityId, campaignId: body.campaignId, itemId: body.itemId, contenantId: body.contenantId, confirmer: body.confirmer, userId, callerIsGm, locale });
  if ("error" in r) {
    const { message, status } = ERREURS[r.error];
    return NextResponse.json({ error: r.fait ?? message }, { status });
  }
  return NextResponse.json(r, { status: 200 });
}
