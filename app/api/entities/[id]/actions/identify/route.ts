import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { identifyItemSchema } from "@/lib/characterActions/schemas";
import { identifierDepuisLaFiche } from "@/src/server/services/identifierUnObjet";
import type { Locale } from "@/src/i18n/request";

const ERREURS = {
  not_found: { message: "Fiche de personnage introuvable.", status: 404 },
  item_not_found: { message: "Cet objet n'est pas dans le sac.", status: 404 },
  deja_connu: { message: "Cet objet est déjà identifié.", status: 409 },
  pas_une_potion: { message: "On ne goûte qu'une potion.", status: 400 },
  inconnu_du_moteur: { message: "Le moteur ne connaît pas la fiche de cet objet.", status: 400 },
  sans_le_sort: { message: "Ce personnage ne connaît pas le sort Identification.", status: 400 },
  forbidden: { message: "Vous n'avez pas le droit de modifier cet inventaire.", status: 403 },
  conflict: { message: "L'inventaire a été modifié entre-temps. Réessayez.", status: 409 },
} as const;

/**
 * V4-95 (esquisse A) — « Étudier » (un Repos court passé au contact de l'objet), « Goûter » (une potion), ou le sort
 * Identification. Rend le fait en mots et le sac, déjà déguisé pour qui ne voit pas les secrets. Lectures : la
 * fiche, le sac, les noms et catégories des objets inconnus ; écritures : le repos (s'il y en a un) et le sac.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, identifyItemSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;
  const locale = (await getLocale()) as Locale;
  const r = await identifierDepuisLaFiche(supabase, { entityId, campaignId: body.campaignId, itemId: body.itemId, moyen: body.moyen, userId, locale });
  if ("error" in r) {
    const { message, status } = ERREURS[r.error];
    return NextResponse.json({ error: message }, { status });
  }
  return NextResponse.json(r, { status: 200 });
}
