import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { playEncashedTurnFromRoll } from "@/src/server/services/turnLoop";
import { narrerTourSoloSansFaillir } from "@/src/server/ai/soloNarration";
import { partieSansRecit } from "@/src/server/ai/resolveProvider";
import { jouerLesSuitesDuJet } from "@/src/server/services/suitesDuJet";
import type { Locale } from "@/src/i18n/request";
import type { EncashedTurnOutcome, FenetreReactionResponse, OffreInspirationResponse } from "@/lib/solo/types";
import { brancherLesSuitesAutomatiques } from "@/src/server/services/suitesAutomatiquesBranchees";

// V4-197 (Fragilisation occulte) : la suite d'une réaction automatique se joue par l'activation d'aptitude.
brancherLesSuitesAutomatiques();

// V3.2-273 (ADR 0146) : cette route attend un modèle d'IA (jusqu'à trois appels de 45 s) ;
// la durée permise est déclarée, au plafond du plan Hobby de Vercel (300 s).
export const maxDuration = 300;

const bodySchema = z.object({
  entityId: z.string().uuid(),
  campaignId: z.string().uuid(),
  worldSlug: z.string().min(1),
  /**
   * V3.2-20 — `false` : rendre le dé tout de suite, sans attendre le modèle ;
   * l'écran demande ensuite le récit à `.../[eventId]/raconter`. Absent : la
   * narration part dans la même requête, comme avant.
   */
  narrer: z.boolean().optional(),
  /** V4-119 (esquisse B) : la pastille du jet sait proposer la relance par l'Inspiration héroïque. */
  offrirInspiration: z.boolean().optional(),
});

/**
 * V3-B5 Phase 2 — Le troisième pendant de `POST /api/solo/tour` pour une
 * demande déjà posée : « un bouton de sa fiche, le modificateur est connu,
 * il s'ajoute au clic ». Contrairement à `.../encaisser`, aucun nombre ne
 * vient du client — un clic de fiche ne demande rien au joueur, c'est le
 * serveur qui tire le dé (`resolveIntentRequestFromRoll`, turnIntent.ts),
 * avec les mêmes fonctions que les anciens boutons d'action.
 *
 * Mêmes raisons d'erreur que `.../encaisser` — `resolveIntentRequestFromRoll`
 * ne rend jamais `out_of_range` (aucun nombre ne vient du client sur ce
 * chemin), mais la garde `ResolveIntentErrorReason` reste le meme type
 * fermé que l'autre route : la couvrir ici coûte une ligne, l'omettre
 * romprait le typage sans rien gagner.
 */
const REASON_STATUS = {
  not_found: 404,
  forbidden: 403,
  item_not_found: 404,
  not_a_weapon: 400,
  total_cover: 409,
  charmed_by_target: 409,
  not_a_spellcaster: 400,
  // V3.2-10 : les refus d'un échange (turnIntent.ts, `TradeErrorReason`).
  offer_not_found: 404,
  no_resale_price: 400,
  no_buyer_here: 400,
  conflict: 409,
  trade_refused: 400,
  no_tab_here: 409,
  tab_full: 409,
  tab_services_only: 400,
  no_pending_request: 409,
  out_of_range: 400,
  // V4-93 : refus du tir, posés avant le dé ; jamais rendus à l'encaissement, nommés pour le type.
  beyond_range: 409,
  beyond_reach: 409,
  no_ammunition: 409,
  // V4-116 : sous Verrou magique, aucun jet pour ouvrir sans magie.
  magic_lock: 409,
} as const;
const REASON_MESSAGE = {
  not_found: "Fiche de personnage introuvable ou sans ruleset résolvable.",
  forbidden: "Vous n'avez pas le droit de jouer cette fiche.",
  item_not_found: "Cet objet n'est plus dans l'inventaire.",
  not_a_weapon: "Cet objet n'est pas une arme.",
  total_cover: "La cible est entièrement à l'abri : on ne peut pas la viser d'ici.",
  charmed_by_target: "Charmé par cette cible, le personnage ne peut pas l\'attaquer.",
  not_a_spellcaster: "Cette fiche ne lance pas de sorts.",
  offer_not_found: "Cette offre n'est plus à la carte du lieu.",
  no_resale_price: "Cet objet n'a pas de prix connu : il ne se vend pas au prix de la table.",
  no_buyer_here: "Personne ici n'achète de denrées en gros : il faut un marché, ou quelqu'un qui en fait commerce, dans une ville de la carte.",
  conflict: "L'inventaire a changé entre-temps : réessaie.",
  trade_refused: "Le système monétaire du monde ne connaît pas la pièce de ce prix.",
  no_tab_here: "Rien n'est dû sur l'ardoise de ce lieu.",
  tab_full: "L'ardoise est pleine : règle-la avant d'y ajouter quelque chose.",
  tab_services_only: "Seul ce qui se consomme sur place va sur l'ardoise.",
  no_pending_request: "Aucun jet n'est demandé en ce moment.",
  out_of_range: "Un dé annoncé se lit entre 1 et 20.",
  beyond_range: "La cible est au-delà de la portée de cette arme.",
  beyond_reach: "La cible est hors de l'allonge de cette arme.",
  no_ammunition: "Plus de munitions pour cette arme.",
  magic_lock: "Sous Verrou magique, cela ne s'ouvre pas sans magie : il faut un sort comme Déblocage, ou la personne qui l'a posé.",
} as const;

export async function POST(request: NextRequest) {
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
    return NextResponse.json({ error: "Monde introuvable." }, { status: 404 });
  }

  const locale = (await getLocale()) as Locale;
  const outcome = await playEncashedTurnFromRoll(supabase, {
    entityId: parsed.data.entityId,
    campaignId: parsed.data.campaignId,
    callerId: user.id,
    locale,
    offrirInspiration: parsed.data.offrirInspiration === true,
  });

  if ("error" in outcome) {
    return NextResponse.json({ error: REASON_MESSAGE[outcome.error] }, { status: REASON_STATUS[outcome.error] });
  }
  // V3.1-216 : une réaction peut intervenir — le tour n'est pas joué, la
  // demande reste posée, et c'est le bandeau de réaction qui prend la suite.
  if ("window" in outcome) {
    const attente: FenetreReactionResponse = { fenetre: outcome.window };
    return NextResponse.json(attente, { status: 200 });
  }

  // V4-119 : le dé est tombé, la pastille propose de le relancer ; rien n'est joué.
  if ("inspiration" in outcome) {
    const offre: OffreInspirationResponse = { inspiration: outcome.inspiration };
    return NextResponse.json(offre, { status: 200 });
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
  const intentText = (result.record.detail.intent as { text?: string } | undefined)?.text ?? "";

  // La narration : TOUJOURS apres, TOUJOURS best-effort — meme raison et
  // meme forme que les deux autres routes du tour solo.
  if (result.record.eventId && parsed.data.narrer !== false) {
    const narre = await narrerTourSoloSansFaillir(supabase, {
      worldId: world.id,
      campaignId: parsed.data.campaignId,
      playerEntityId: parsed.data.entityId,
      userId: user.id,
      fromEventId: result.record.eventId,
      playerAction: intentText,
      facts: result.record.facts,
      changes: result.changes,
      hints: result.hints,
      playerHpMax: result.actorHpMax ?? null,
    });
    if (narre.ok) {
      result.narration = { text: narre.text, npcReaction: narre.npcReaction };
      // V3.2-18 : l'heure atteinte après la narration, pour l'en-tête.
      if (narre.time) result.time = narre.time;
      if (narre.scene) result.scene = narre.scene;
    }
    else {
    result.sansNarration = narre.raison;
    result.sansNarrationDetail = narre.detail;
  }
  }

  return NextResponse.json(result, { status: 200 });
}
