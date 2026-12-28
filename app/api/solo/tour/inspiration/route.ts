import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { playHeroicInspirationDecision } from "@/src/server/services/turnLoop";
import { partieSansRecit } from "@/src/server/ai/resolveProvider";
import { jouerLesSuitesDuJet } from "@/src/server/services/suitesDuJet";
import type { Locale } from "@/src/i18n/request";
import type { EncashedTurnOutcome, FenetreReactionResponse } from "@/lib/solo/types";
import { brancherLesSuitesAutomatiques } from "@/src/server/services/suitesAutomatiquesBranchees";

// V4-197 (Fragilisation occulte) : la suite d'une réaction automatique se joue par l'activation d'aptitude.
brancherLesSuitesAutomatiques();

const bodySchema = z.object({
  entityId: z.string().uuid(),
  campaignId: z.string().uuid(),
  worldSlug: z.string().min(1),
  /** `true` : dépenser l'Inspiration héroïque et relancer le d20 ; `false` : garder le dé tombé. */
  relancer: z.boolean(),
});

/**
 * V4-119 (esquisse B) — la réponse à l'offre d'Inspiration héroïque de la
 * pastille du jet (`.../encaisser-fiche` avec `offrirInspiration`). Le
 * SERVEUR relance le d20 (règle 8) et retire le point ; sans inspiration, le
 * refus est dit en clair. Le récit se demande ensuite à `.../[eventId]/raconter`,
 * comme après un jet de pastille ordinaire : cette route ne narre pas.
 */
const REFUS: Record<string, { status: number; message: string }> = {
  no_inspiration: { status: 409, message: "Tu n'as pas d'Inspiration héroïque à dépenser." },
  no_pending_request: { status: 409, message: "Aucun jet n'attend ta décision." },
  not_found: { status: 404, message: "Fiche de personnage introuvable ou sans ruleset résolvable." },
  forbidden: { status: 403, message: "Vous n'avez pas le droit de jouer cette fiche." },
};

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const world = await getWorldBySlug(supabase, parsed.data.worldSlug);
  if (!world) return NextResponse.json({ error: "Monde introuvable." }, { status: 404 });

  const locale = (await getLocale()) as Locale;
  const outcome = await playHeroicInspirationDecision(supabase, {
    entityId: parsed.data.entityId,
    campaignId: parsed.data.campaignId,
    callerId: user.id,
    locale,
    relancer: parsed.data.relancer,
  });
  if ("error" in outcome) {
    const refus = REFUS[outcome.error] ?? { status: 400, message: "Le jet n'a pas pu être joué." };
    return NextResponse.json({ error: refus.message }, { status: refus.status });
  }
  if ("window" in outcome) {
    const attente: FenetreReactionResponse = { fenetre: outcome.window };
    return NextResponse.json(attente, { status: 200 });
  }
  // V4-242 : les suites du tour ; le journal les garde, le récit demandé ensuite les relit.
  const result: EncashedTurnOutcome = await jouerLesSuitesDuJet(supabase, outcome, {
    campaignId: parsed.data.campaignId,
    world: { id: world.id, slug: world.slug },
    locale,
    callerId: user.id,
    entityId: parsed.data.entityId,
    sansRecit: await partieSansRecit(supabase, parsed.data.campaignId),
  });
  return NextResponse.json(result, { status: 200 });
}
