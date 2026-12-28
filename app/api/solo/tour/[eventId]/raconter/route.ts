import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { listRecitsDuTour } from "@/src/server/repos/sessions";
import { reponseDuRecit } from "@/lib/solo/tourEnDeuxTemps";
import { narrerTourSoloSansFaillir, reconstructTurnForNarration } from "@/src/server/ai/soloNarration";
import type { NarrationTourResponse } from "@/lib/solo/types";

// V3.2-273 (ADR 0146) : cette route attend un modèle d'IA (jusqu'à trois appels de 45 s) ;
// la durée permise est déclarée, au plafond du plan Hobby de Vercel (300 s).
export const maxDuration = 300;

const paramsSchema = z.object({ eventId: z.string().uuid() });
const bodySchema = z.object({
  entityId: z.string().uuid(),
  campaignId: z.string().uuid(),
  worldSlug: z.string().min(1),
});

/**
 * V3.2-20 — La PREMIÈRE narration d'un jet déjà encaissé, demandée à part.
 *
 * Avant, `.../encaisser-fiche` tirait le dé PUIS attendait le modèle avant de
 * répondre : avec un modèle local, le dé défilait une quinzaine de secondes
 * à l'écran alors que le serveur le connaissait déjà. Désormais l'écran
 * encaisse avec `narrer: false`, affiche le dé tout de suite, puis appelle
 * cette route pour le récit.
 *
 * Rien n'est relancé ni recalculé : les faits sont relus dans le journal
 * (`reconstructTurnForNarration`, comme « raconter autrement »). La
 * narration reste best-effort (`narrerTourSoloSansFaillir`) : un échec
 * laisse le tour joué, et la raison remonte à l'écran.
 *
 * Une seule fois par jet : si une narration porte déjà ce `from_event`
 * (double clic, onglet rechargé), la route refuse (409) au lieu d'en écrire
 * une seconde. V4-18 : sauf si ce récit a été coupé en route (« Raconter ce
 * tour »). « Raconter autrement » reste le chemin pour une autre version.
 *
 * V3.2-213 : sert aussi à l'ouverture de la partie, quand l'IA ne l'a pas
 * racontée au départ (« Raconter l'ouverture », dans le fil).
 *
 * Coût (docs/QUOTAS.md) : une invocation de plus par jet, et trois lectures
 * légères (session, jet, application de règles) en plus de la narration
 * elle-même, déjà comptée avant ce ticket.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ eventId: string }> }) {
  const parsedParams = paramsSchema.safeParse(await params);
  if (!parsedParams.success) {
    return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  }
  const eventId = parsedParams.data.eventId;
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  }

  const world = await getWorldBySlug(supabase, parsed.data.worldSlug);
  if (!world) {
    // V3.2-278 : chaque 404 de cette route dit, dans la console du serveur, quelle étape a refusé.
    console.warn("Récit du jet refusé : monde introuvable", { eventId, worldSlug: parsed.data.worldSlug });
    return NextResponse.json({ error: "Monde introuvable." }, { status: 404 });
  }

  // La RLS de `session_events` borne déjà ces lectures aux membres du monde.
  const sessionId = await getOrOpenSessionForCampaign(supabase, parsed.data.campaignId);
  // V4-18 : un récit coupé en route se redemande ; un récit entier, non.
  const recits = await listRecitsDuTour(supabase, sessionId, eventId);
  if (recits.some((r) => !r.coupe)) {
    return NextResponse.json({ error: "Ce tour est déjà raconté." }, { status: 409 });
  }
  const tour = await reconstructTurnForNarration(supabase, sessionId, eventId);
  if (!tour.ok) {
    console.warn("Récit du jet refusé : tour introuvable", { eventId, sessionId, raison: tour.reason });
    return NextResponse.json({ error: tour.reason }, { status: 404 });
  }

  // V4-18 (ADR 0148, point 7) : le récit part au fil de l'eau ; les refus, plus haut, restent du JSON avec leur statut.
  return reponseDuRecit(async (emettre): Promise<NarrationTourResponse> => {
    const narre = await narrerTourSoloSansFaillir(supabase, {
      worldId: world.id,
      campaignId: parsed.data.campaignId,
      playerEntityId: parsed.data.entityId,
      userId: user.id,
      fromEventId: eventId,
      playerAction: tour.playerAction,
      facts: tour.facts,
      changes: tour.changes,
      hints: tour.hints,
      // V3.2-213 : l'ouverture, redemandée, reste sans jet de PNJ.
      // V4-18 : après un récit coupé, ce que le tour a fait au jeu est déjà fait.
      ...(tour.npcCheckAllowed === false || recits.length > 0 ? { npcCheckAllowed: false } : {}),
      surRecit: emettre,
    });

    return narre.ok
      ? { narration: { text: narre.text, npcReaction: narre.npcReaction }, time: narre.time, ...(narre.scene ? { scene: narre.scene } : {}) }
      : { narration: null, time: null, sansNarration: narre.raison, sansNarrationDetail: narre.detail };
  });
}
