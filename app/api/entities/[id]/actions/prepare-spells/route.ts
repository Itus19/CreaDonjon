import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { prepareSpellsSchema } from "@/lib/characterActions/schemas";
import { prepareSpells } from "@/src/server/services/characterActions";
import type { Locale } from "@/src/i18n/request";

/**
 * V3.2-219 — changer ses sorts préparés après un repos long (esquisse A du
 * grimoire). Mêmes droits qu'un repos (`guardSheetActionRoute`) ; le service
 * vérifie que la préparation est rouverte, que chaque sort vient du grimoire
 * et que le budget de la classe tient.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, prepareSpellsSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;

  const locale = (await getLocale()) as Locale;
  const result = await prepareSpells(supabase, {
    entityId,
    campaignId: body.campaignId,
    prepared: body.prepared,
    cantripSwap: body.cantripSwap,
    actorUserId: userId,
    locale,
  });

  if ("error" in result) {
    const statut = {
      not_found: 404,
      not_refreshable: 409,
      no_spellbook: 400,
      not_in_spellbook: 400,
      too_many: 400,
      duplicate: 400,
      bad_cantrip: 400,
      one_swap_only: 400,
      version_conflict: 409,
    } as const;
    const message = {
      not_found: "Fiche de personnage introuvable ou sans ruleset résolvable.",
      not_refreshable: "Les sorts préparés ne se changent qu'au sortir d'un repos long (ou d'un repos court, un seul, avec Mémorisation de sort).",
      no_spellbook: "Ce personnage n'a pas de grimoire.",
      not_in_spellbook: "Un sort préparé doit venir du grimoire.",
      too_many: "Trop de sorts préparés pour ton niveau.",
      duplicate: "Un sort figure deux fois dans la liste.",
      bad_cantrip: "Cet échange de sort mineur n'est pas possible.",
      one_swap_only: "Après un repos court, la Mémorisation de sort ne permet d'échanger qu'un seul sort préparé.",
      version_conflict: "La fiche a changé entre-temps : recharge-la.",
    } as const;
    return NextResponse.json({ error: message[result.error] }, { status: statut[result.error] });
  }
  return new NextResponse(null, { status: 204 });
}
