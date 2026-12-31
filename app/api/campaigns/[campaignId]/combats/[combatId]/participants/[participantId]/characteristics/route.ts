import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { guardCombatRoute } from "@/lib/combats/routeGuard";
import { getCombatParticipantById, listCombatParticipants } from "@/src/server/repos/combats";
import { avecLEngagement, estUnFamilier } from "@/src/server/services/familierALaTable";
import { getParticipantCharacteristics } from "@/src/server/services/combats";
import { comparerLeDanger } from "@/src/server/services/dangerDesCreatures";
import type { Locale } from "@/src/i18n/request";

/** Caracteristiques completes d'un participant (V1-E4 suite) — derouleur "Caracteristiques" de l'ecran Initiative : bloc de monstre complet ou reference vers la fiche de personnage. MJ seulement (V3.1-101) : la CA et les PV adverses n'arrivent jamais a un joueur. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ campaignId: string; combatId: string; participantId: string }> }
) {
  const guard = await guardCombatRoute(params);
  if (!guard.ok) return guard.response;
  const { supabase } = guard;
  const { campaignId } = guard.params;
  const participant = await getCombatParticipantById(supabase, guard.params.participantId!);
  if (!participant) {
    return NextResponse.json({ error: "Participant introuvable." }, { status: 404 });
  }
  const locale = (await getLocale()) as Locale;
  const lues = await getParticipantCharacteristics(supabase, { participant, campaignId, locale });
  // V4-138 : le familier d'un occultiste à l'Engagement du maître des chaînes vole ou nage à 12 m.
  const characteristics = estUnFamilier(participant)
    ? await avecLEngagement(supabase, { caracteristiques: lues, ligne: participant, participants: await listCombatParticipants(supabase, participant.combat_id), campaignId, locale })
    : lues;
  // V5-43 : dans un jeu sans classes, le danger de la créature face au groupe (la route est réservée à qui mène).
  if (characteristics.kind === "monster") {
    const statBlock = await comparerLeDanger(supabase, characteristics.statBlock, { campaignId, userId: null, locale });
    return NextResponse.json({ ...characteristics, statBlock }, { status: 200 });
  }
  return NextResponse.json(characteristics, { status: 200 });
}
