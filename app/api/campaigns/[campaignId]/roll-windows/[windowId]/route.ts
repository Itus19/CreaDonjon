import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rollWindowActionSchema } from "@/lib/rollWindows/schemas";
import { getRollWindow } from "@/src/server/repos/rollWindows";
import { answerRollWindow, continueRollWindow, resumeRollWindow } from "@/src/server/services/rollWindowResume";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { narrerTourSoloSansFaillir } from "@/src/server/ai/soloNarration";
import { getWorldById } from "@/src/server/repos/worlds";
import { partieSansRecit } from "@/src/server/ai/resolveProvider";
import { jouerLesSuitesDuJet } from "@/src/server/services/suitesDuJet";
import type { ResumedRoll } from "@/src/server/services/rollWindowResume";
import type { Locale } from "@/src/i18n/request";
import { brancherLesSuitesAutomatiques } from "@/src/server/services/suitesAutomatiquesBranchees";

// V4-197 (Fragilisation occulte) : la suite d'une réaction automatique se joue par l'activation d'aptitude.
brancherLesSuitesAutomatiques();

// V3.2-273 (ADR 0146) : cette route attend un modèle d'IA (jusqu'à trois appels de 45 s) ;
// la durée permise est déclarée, au plafond du plan Hobby de Vercel (300 s).
export const maxDuration = 300;

const zParams = z.object({ campaignId: z.string().uuid(), windowId: z.string().uuid() });

/**
 * V3.1-160 (ADR 0075) — répondre à une fenêtre de réaction, « Continuer »
 * (le MJ), ou la reprendre (l'auteur du jet). Les barrières sont en base :
 * `answer_roll_window` (sa propre ligne, une fois), `close_roll_window` (tout
 * le monde a répondu, ou le MJ), `engine_resume_roll_window` (l'auteur, une
 * fois, demande signée).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string; windowId: string }> }) {
  const parsedParams = zParams.safeParse(await params);
  if (!parsedParams.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const parsed = rollWindowActionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const { campaignId, windowId } = parsedParams.data;
  const row = await getRollWindow(supabase, windowId);
  if (!row || row.campaign_id !== campaignId) return NextResponse.json({ error: "Fenêtre introuvable." }, { status: 404 });
  const locale = (await getLocale()) as Locale;
  const action = parsed.data;

  if (action.action === "resume") {
    if (row.author_user_id !== user.id || row.status !== "closed" || row.resumed_at !== null) {
      return NextResponse.json({ error: "Cette fenêtre ne se reprend pas (pas ton jet, encore ouverte, ou déjà reprise)." }, { status: 409 });
    }
    const resumed = await resumeRollWindow(supabase, { windowId, campaignId, callerId: user.id, locale });
    await narrerSiTourSolo(supabase, { campaignId, userId: user.id, locale, resumed });
    return NextResponse.json({ ok: true, closed: true, resumed }, { status: 200 });
  }
  const result =
    action.action === "answer"
      ? await answerRollWindow(supabase, { windowId, index: action.index, use: action.use, callerId: user.id, locale, ...(action.strikes ? { strikes: action.strikes } : {}), ...(action.second_target ? { secondTarget: action.second_target } : {}), ...(action.after ? { after: action.after } : {}) })
      : await continueRollWindow(supabase, { windowId, callerId: user.id, locale });
  if (result.ok && result.resumed) await narrerSiTourSolo(supabase, { campaignId, userId: user.id, locale, resumed: result.resumed });
  if (!result.ok && result.reason === "invalid_target") return NextResponse.json({ error: "Cette créature n'est pas une cible possible." }, { status: 400 });
  if (!result.ok && result.reason === "invalid_strikes") return NextResponse.json({ error: "Ces Frappes malicieuses ne tiennent pas (trop de dés, ou un effet impossible)." }, { status: 400 });
  if (!result.ok) return NextResponse.json({ error: result.reason === "not_found" ? "Fenêtre introuvable." : "Cette réponse ne t'appartient pas, ou la fenêtre est fermée." }, { status: result.reason === "not_found" ? 404 : 403 });
  return NextResponse.json(result, { status: 200 });
}

/**
 * V3.1-216 — un tour solo repris ici est un tour comme un autre : la
 * narration vient APRÈS, best-effort, et ne dit que ce que le moteur a
 * tranché (règle absolue 8). Elle vit dans la route, jamais dans la boucle
 * de tour (`turnIntent.noAi.test.ts` le verrouille).
 */
async function narrerSiTourSolo(
  supabase: Awaited<ReturnType<typeof createClient>>,
  params: { campaignId: string; userId: string; locale: Locale; resumed: ResumedRoll },
): Promise<void> {
  if (params.resumed.origin !== "solo_turn") return;
  const repris = params.resumed.result;
  if ("error" in repris || "window" in repris) return;
  const campaign = await getCampaignById(supabase, params.campaignId);
  const world = campaign ? await getWorldById(supabase, campaign.world_id) : null;
  if (!campaign || !world) throw new Error(`Partie sans monde : ${params.campaignId}`);
  // V4-242 : les suites du tour d'abord ; le tour rendu à l'écran est celui qu'elles complètent.
  const tour = await jouerLesSuitesDuJet(supabase, repris, {
    campaignId: params.campaignId,
    world: { id: world.id, slug: world.slug },
    locale: params.locale,
    callerId: params.userId,
    entityId: params.resumed.entityId,
    sansRecit: await partieSansRecit(supabase, params.campaignId),
  });
  params.resumed.result = tour;
  if (!tour.record.eventId) return;
  const narre = await narrerTourSoloSansFaillir(supabase, {
    worldId: campaign.world_id,
    campaignId: params.campaignId,
    playerEntityId: params.resumed.entityId,
    userId: params.userId,
    fromEventId: tour.record.eventId,
    playerAction: (tour.record.detail.intent as { text?: string } | undefined)?.text ?? "",
    facts: tour.record.facts,
    changes: tour.changes,
    hints: tour.hints,
  });
  if (narre.ok) {
    tour.narration = { text: narre.text, npcReaction: narre.npcReaction };
    // V3.2-18 : l'heure atteinte après la narration, pour l'en-tête.
    if (narre.time) tour.time = narre.time;
    if (narre.scene) tour.scene = narre.scene;
  }
    else {
    tour.sansNarration = narre.raison;
    tour.sansNarrationDetail = narre.detail;
  }
}
