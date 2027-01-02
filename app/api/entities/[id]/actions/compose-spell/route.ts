import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { composeSpellSchema } from "@/lib/characterActions/schemas";
import { refusDeDecouverteFr } from "@/src/i18n/recettesFr";
import { avancerLHorloge } from "@/src/server/services/characterActions";
import { decouvrirUnSort } from "@/src/server/services/recettes";
import type { Locale } from "@/src/i18n/request";

const STATUT = { introuvable: 404, magie_des_regles: 409, en_combat: 409, regles_fermees: 403, composition: 400, trop_haut: 409, sans_points: 409 } as const;

/** V5-32 (`specs/regles-sans-classes.md` §7.5) : chercher un sort nouveau. Les dés, les points et le contrecoup sont au serveur. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, composeSpellSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;

  const r = await decouvrirUnSort(supabase, { entityId, campaignId: body.campaignId, callerId: userId, locale: (await getLocale()) as Locale, composition: body.composition, nom: body.name });
  if (!r.ok) return NextResponse.json({ error: refusDeDecouverteFr(r.refus) }, { status: STATUT[r.refus.raison] });
  const { ok: _ok, minutes, ...decouverte } = r;
  void _ok;
  await avancerLHorloge(supabase, body.campaignId, minutes, userId);
  return NextResponse.json(decouverte);
}
