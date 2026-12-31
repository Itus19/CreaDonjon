import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { practiceGrantSchema } from "@/lib/characterActions/schemas";
import { accorderDesHeures, type RefusDOctroi } from "@/src/server/services/pratique";
import type { Locale } from "@/src/i18n/request";

const REFUS: Record<RefusDOctroi, { status: number; error: string }> = {
  forbidden: { status: 403, error: "Seul le MJ accorde des heures de pratique." },
  not_found: { status: 404, error: "Fiche ou campagne introuvable." },
  avec_classes: { status: 409, error: "Ce jeu de règles progresse par les classes, pas par la pratique." },
  age_inconnu: { status: 409, error: "Sa fiche ne dit pas son âge : écris-le d'abord." },
  competence_inconnue: { status: 400, error: "Cette compétence n'est pas dans le jeu de règles de la partie." },
};

/** V5-20 (`specs/regles-sans-classes.md` §3.2) : le MJ accorde des heures ou un niveau, hors du plafond de la journée ; V5-28 : il fait aussi passer des années. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, practiceGrantSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;

  const r = await accorderDesHeures(supabase, { entityId, campaignId: body.campaignId, callerId: userId, locale: (await getLocale()) as Locale, octrois: body.grants ?? [], ...(body.years ? { annees: body.years } : {}) });
  if (!r.ok) return NextResponse.json({ error: REFUS[r.reason].error }, { status: REFUS[r.reason].status });
  return NextResponse.json({ competences: r.competences, ...(r.annees !== undefined ? { annees: r.annees } : {}) });
}
