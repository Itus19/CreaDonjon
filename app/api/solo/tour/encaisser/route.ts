import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { playEncashedTurn } from "@/src/server/services/turnLoop";
import { narrerTourSoloSansFaillir } from "@/src/server/ai/soloNarration";
import { negociationDansLaPhrase } from "@/src/core/rules/questReward";
import { negocierRecompense } from "@/src/server/services/soloQuests";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import type { Locale } from "@/src/i18n/request";
import type { EncashedTurnOutcome, FenetreReactionResponse, NarrationTourResponse } from "@/lib/solo/types";
import { recitManque, reponseEnDeuxTemps } from "@/lib/solo/tourEnDeuxTemps";
import { chronometre } from "@/lib/mesure/chrono";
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
  natural: z.number().int().min(1).max(20),
  origin: z.enum(["volet", "a_la_main"]),
});

/**
 * V3-B5 — Le pendant de `POST /api/solo/tour` pour une demande deja posee :
 * `natural` est un nombre NU (1 a 20), jamais un total — le modificateur qui
 * s'y ajoute vient de la demande, figee a sa pose (`pending_request`),
 * jamais recalcule ici depuis la fiche.
 *
 * Memes raisons d'erreur que `executeIntent`/`resolveIntentRequest`
 * (turnIntent.ts) ; `no_pending_request` et `out_of_range` sont propres a
 * l'encaissement.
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
  // V3.2-246 : une ligne de mesure par étape sous CREADONJON_MESURE=1, rien sinon.
  const marque = chronometre("encaisser");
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
  marque("authentification et monde");
  const outcome = await playEncashedTurn(supabase, {
    entityId: parsed.data.entityId,
    campaignId: parsed.data.campaignId,
    callerId: user.id,
    locale,
    natural: parsed.data.natural,
    origin: parsed.data.origin,
  });
  marque("playEncashedTurn");

  if ("error" in outcome) {
    return NextResponse.json({ error: REASON_MESSAGE[outcome.error] }, { status: REASON_STATUS[outcome.error] });
  }
  // V3.1-216 : une réaction peut intervenir — le tour n'est pas joué, la
  // demande reste posée, et c'est le bandeau de réaction qui prend la suite.
  if ("window" in outcome) {
    const attente: FenetreReactionResponse = { fenetre: outcome.window };
    return NextResponse.json(attente, { status: 200 });
  }

  const result: EncashedTurnOutcome = outcome;

  // La phrase d'origine du joueur (« j'attaque le gobelin ») n'a pas
  // retraverse cette requete : `resolveIntentRequest` la reprend de la
  // demande posee (`pending_request.player_action_text`) et la range dans
  // `intent.text`, exactement comme `executeIntent` le fait pour un tour
  // immediat — c'est ce que la narration attend en `playerAction`.
  const intentText = (result.record.detail.intent as { text?: string } | undefined)?.text ?? "";

  // V3.2-116 — le jet d'une négociation de quête (posé par `POST /api/solo/tour`) : sa marge fixe la somme, avant la narration qui la raconte.
  const jet = result.record.detail as { intent?: { kind?: unknown; action_id?: unknown }; check?: { total?: unknown; dc?: unknown } };
  if (
    result.record.eventId &&
    negociationDansLaPhrase(intentText) &&
    jet.intent?.kind === "skill_check" &&
    (jet.intent.action_id === "persuasion" || jet.intent.action_id === "intimidation") &&
    typeof jet.check?.total === "number" &&
    typeof jet.check.dc === "number"
  ) {
    try {
      const sessionId = await getOrOpenSessionForCampaign(supabase, parsed.data.campaignId);
      const negociee = await negocierRecompense(supabase, { worldId: world.id, campaignId: parsed.data.campaignId, sessionId, callerId: user.id, playerEntityId: parsed.data.entityId, marge: jet.check.total - jet.check.dc });
      if (negociee.ok) result.record.facts.push(negociee.fait);
      else if (negociee.raison !== "rien_a_negocier") console.warn(`Négociation de quête non appliquée (${negociee.raison})`);
    } catch (erreur) {
      console.error("Négociation de quête impossible", erreur);
    }
  }

  marque("négociation");
  if (!result.record.eventId) return NextResponse.json(result, { status: 200 });
  const eventId = result.record.eventId;

  // V3.2-273 (ADR 0146) : le jet joué part MAINTENANT, en première ligne ; le
  // récit suit dans la même réponse. La narration, TOUJOURS après et TOUJOURS
  // best-effort, même raison qu'en `POST /api/solo/tour` (specs/cible-locale-et-ia.md
  // §4 : aucune fonction essentielle ne dépend du succès d'un appel).
  return reponseEnDeuxTemps(result, async (emettre): Promise<NarrationTourResponse> => {
    const narre = await narrerTourSoloSansFaillir(supabase, {
      worldId: world.id,
      campaignId: parsed.data.campaignId,
      playerEntityId: parsed.data.entityId,
      userId: user.id,
      fromEventId: eventId,
      playerAction: intentText,
      facts: result.record.facts,
      changes: result.changes,
      hints: result.hints,
      playerHpMax: result.actorHpMax ?? null,
      surRecit: emettre,
    });
    marque("narration (contexte et IA)");
    if (!narre.ok) return recitManque(narre.raison, narre.detail);
    // V3.2-18 : l'heure atteinte après la narration, pour l'en-tête.
    return { narration: { text: narre.text, npcReaction: narre.npcReaction }, time: narre.time, ...(narre.scene ? { scene: narre.scene } : {}) };
  });
}
