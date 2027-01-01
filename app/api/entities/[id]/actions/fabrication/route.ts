import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { aidesPossiblesDeLOuvrage, atelierDeLaFiche, autresBasesDeLaFiche, devisDUnObjet, enchantableDeLaFiche, jouerUnGesteDeFabrication, magiquesDeLaFiche, zGesteDeFabrication } from "@/src/server/services/fabrication";
import type { Locale } from "@/src/i18n/request";

const zCorps = z.object({ campaignId: z.string().uuid().nullable(), geste: zGesteDeFabrication }).strict();

const ERREURS = {
  not_found: { message: "Fiche de personnage introuvable.", status: 404 },
  gm_only: { message: "Seul le MJ de la campagne corrige un ouvrage.", status: 403 },
  work_not_found: { message: "Cet ouvrage n'est plus en cours.", status: 404 },
  invalid: { message: "Dis quel objet fabriquer, ou quel sort recopier.", status: 400 },
  conflict: { message: "Le sac a été modifié entre-temps. Réessayez.", status: 409 },
} as const;

/**
 * V4-89 — la fabrication à la table : voir les ouvrages, en déclarer un, y ajouter des journées, l'abandonner ;
 * le MJ corrige l'outil, le nombre d'aides ou le travail fait. Corps validé par Zod (règle 4), droit d'écrire la
 * fiche vérifié par la porte commune (`canEditEntity`, règle 22). Lu à l'ouverture et après chaque geste, jamais en
 * sondage (docs/QUOTAS.md) : la fiche et le sac, les fiches de l'objet et des outils (trois requêtes par ouvrage),
 * une ou deux révisions du sac par geste.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, zCorps);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;
  const locale = (await getLocale()) as Locale;
  // V4-212 : les trois lectures de l'écran de l'atelier (rien n'est écrit).
  const geste = body.geste;
  // V4-408 : le devis d'une commande ; la scène se lit sous la RLS de la personne qui demande.
  if (geste.kind === "devis") return NextResponse.json({ devis: await devisDUnObjet(supabase, { campaignId: body.campaignId, itemKey: geste.itemKey }) }, { status: 200 });
  // V4-412 : ce qu'un objet choisi peut recevoir ou perdre de magie.
  if (geste.kind === "enchantable") {
    const vu = await enchantableDeLaFiche(supabase, { entityId, campaignId: body.campaignId, itemId: geste.itemId, locale });
    return vu === "not_found" ? NextResponse.json({ error: ERREURS.not_found.message }, { status: 404 }) : NextResponse.json({ enchantable: vu }, { status: 200 });
  }
  if (geste.kind === "atelier" || geste.kind === "magiques" || geste.kind === "bases" || geste.kind === "aides") {
    const lu =
      geste.kind === "atelier"
        ? await atelierDeLaFiche(supabase, { entityId, campaignId: body.campaignId, userId, locale })
        : geste.kind === "magiques"
          ? await magiquesDeLaFiche(supabase, { entityId, campaignId: body.campaignId, locale })
          : geste.kind === "bases"
            ? await autresBasesDeLaFiche(supabase, { entityId, campaignId: body.campaignId, itemKey: geste.itemKey, locale })
            : await aidesPossiblesDeLOuvrage(supabase, { entityId, campaignId: body.campaignId, workId: geste.workId, locale });
    if (lu === "invalid") return NextResponse.json({ error: ERREURS.invalid.message }, { status: 400 });
    if (lu === "not_found" || lu === "work_not_found") return NextResponse.json({ error: ERREURS[lu].message }, { status: 404 });
    return NextResponse.json(geste.kind === "atelier" ? { atelier: lu } : geste.kind === "magiques" ? { groupes: lu } : geste.kind === "bases" ? { variantes: lu } : { aides: lu }, { status: 200 });
  }
  const r = await jouerUnGesteDeFabrication(supabase, { entityId, campaignId: body.campaignId, userId, locale, geste: body.geste });
  if ("error" in r) {
    const { message, status } = ERREURS[r.error];
    return NextResponse.json({ error: message }, { status });
  }
  if ("refus" in r) return NextResponse.json({ error: r.refus }, { status: 422 });
  return NextResponse.json(r, { status: 200 });
}
