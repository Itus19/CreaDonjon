import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardSheetActionRoute } from "@/lib/characterActions/routeGuard";
import { longRestSchema } from "@/lib/characterActions/schemas";
import { takeLongRest } from "@/src/server/services/characterActions";
import { afflictionsAuReposLong } from "@/src/server/services/afflictions";
import { getEntityById } from "@/src/server/repos/entities";
import { sauvegardeDuPj } from "@/src/server/services/identifierUnObjet";
import { maledictionsAuReposLong } from "@/src/server/services/maledictionsEtIdentification";
import { manifesterApresUnRepos } from "@/src/server/services/savoirDesObjets";
import type { Locale } from "@/src/i18n/request";
import { brancherLesEclats } from "@/src/server/services/zonesALaTable";

// V4-258 : une créature convoquée qui part d'ici peut exploser (`eclatsDesConvoques.ts`).
brancherLesEclats();

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await guardSheetActionRoute(request, params, longRestSchema);
  if (!guard.ok) return guard.response;
  const { supabase, userId, entityId, body } = guard;

  const locale = (await getLocale()) as Locale;
  const result = await takeLongRest(supabase, {
    entityId,
    campaignId: body.campaignId,
    actorUserId: userId,
    locale,
  });

  if ("error" in result) {
    return NextResponse.json({ error: "Fiche de personnage introuvable ou sans ruleset résolvable." }, { status: 404 });
  }
  // V4-94 : la lutte contre une contagion à la fin du repos ; une panne n'annule pas le repos.
  if (body.campaignId) {
    try {
      await afflictionsAuReposLong(supabase, { campaignId: body.campaignId, entityId, callerId: userId });
    } catch (err) {
      console.error("Afflictions au Repos long impossibles", entityId, err);
    }
    // V4-95 : la sauvegarde qu'une malédiction demande après un Repos long (Possession démoniaque).
    try {
      const campaignId = body.campaignId;
      const fiche = await getEntityById(supabase, entityId);
      if (fiche) await maledictionsAuReposLong(supabase, { campaignId, entityId, nom: "Le personnage", sauvegarde: (a) => sauvegardeDuPj(supabase, { campaignId, worldId: fiche.world_id, entityId, ability: a }) });
    } catch (err) {
      console.error("[V4-95] Malédictions au Repos long impossibles", entityId, err);
    }
  }
  // V4-407 : ce qu'on porte se montre à chaque repos ; `noterLesManifestations` dit ses pannes, elles n'annulent pas le repos.
  await manifesterApresUnRepos(supabase, { entityId, campaignId: body.campaignId, userId });
  return NextResponse.json(result, { status: 200 });
}
