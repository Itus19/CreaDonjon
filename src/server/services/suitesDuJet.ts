import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { EncashedTurnOutcome } from "@/lib/solo/types";
import { negociationDansLaPhrase } from "@/src/core/rules/questReward";
import { jouerApresTour } from "@/src/server/services/apresTour";
import { revealAcFromAttack } from "@/src/server/services/checkClues";
import { ouvrirQuetesDIntrigue } from "@/src/server/services/intrigues";
import { noterLesSuites } from "@/src/server/services/suitesAuJournal";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import type { EncashedTurn } from "@/src/server/services/turnLoop";

type TypedClient = SupabaseClient<Database>;
type TourEncaisse = Exclude<EncashedTurn, { window: string } | { error: string }>;

export interface ParamsDesSuitesDuJet {
  campaignId: string;
  world: { id: string; slug: string };
  locale: Locale;
  callerId: string;
  entityId: string;
  sansRecit: boolean;
  marque?: (etape: string) => void;
}

/**
 * V4-242 — Les suites d'un tour dont le jet vient d'être encaissé, avant le
 * récit : les mêmes que celles d'un tour sans dé (`jouerApresTour`). Un jet
 * demandé se termine par une autre route que la phrase : sans ce passage,
 * aucun indice ne se révélait et personne n'agissait après un dé.
 *
 * **Une fois par geste.** Une attaque qui touche enchaîne un jet de dégâts :
 * les suites attendent ce dernier dé. Seules la CA que l'attaque a montrée et
 * les indices vus en chemin partent tout de suite, car le jet suivant ne les
 * porte plus. Un jet d'initiative n'est pas un geste : il n'a pas de suites.
 *
 * Rend le tour tel que l'écran peut le recevoir : ce que le serveur garde pour
 * lui (le texte des indices d'intrigue) en est retiré (règle 5).
 */
export async function jouerLesSuitesDuJet(supabase: TypedClient, tour: TourEncaisse, p: ParamsDesSuitesDuJet): Promise<EncashedTurnOutcome> {
  const { indicesRemarques = [], duMonde, sceneARelire, ...result } = tour;
  const eventId = result.record.eventId;
  const intent = result.record.detail.intent as { text?: string; kind?: string; action_id?: string } | undefined;
  if (!eventId) return result;

  // Une suite qui échoue ne retire rien au jet, déjà joué et journalisé.
  try {
    const sessionId = await getOrOpenSessionForCampaign(supabase, p.campaignId);
    if (result.chained !== null || intent?.kind === "initiative") {
      const commun = { campaignId: p.campaignId, worldId: p.world.id, callerId: p.callerId };
      const [, pistes] = await Promise.all([
        revealAcFromAttack(supabase, { ...commun, actorEntityId: p.entityId, eventId, detail: result.record.detail }),
        indicesRemarques.length > 0 ? ouvrirQuetesDIntrigue(supabase, { ...commun, sessionId, sessionEventId: eventId, playerEntityId: p.entityId, clues: indicesRemarques }) : [],
      ]);
      result.record.facts.push(...pistes);
      await noterLesSuites(supabase, { sessionId, eventId, faits: duMonde?.faits ?? [], types: duMonde?.types ?? [], sansRecit: p.sansRecit });
      return result;
    }
    await jouerApresTour(supabase, {
      campaignId: p.campaignId,
      world: p.world,
      locale: p.locale,
      callerId: p.callerId,
      entityId: p.entityId,
      text: intent?.text ?? "",
      sessionId,
      result,
      eventId,
      reponseQuete: null,
      aTerre: false,
      negociation: margeDeLaNegociation(result.record.detail, intent),
      // Le marchandage au dé fixe ses prix en résolvant le jet (`turnIntent.ts`).
      marchandage: null,
      indicesRemarques,
      ...(duMonde ? { duMonde } : {}),
      sceneARelire: sceneARelire === true,
      sansRecit: p.sansRecit,
      ...(p.marque ? { marque: p.marque } : {}),
    });
  } catch (erreur) {
    console.error("Suites du jet impossibles à jouer", erreur);
  }
  return result;
}

/** V3.2-116 — le jet d'une négociation de quête : sa marge fixe la somme, avant le récit qui la raconte. */
function margeDeLaNegociation(detail: Record<string, unknown>, intent: { text?: string; kind?: string; action_id?: string } | undefined): { marge: number } | null {
  if (intent?.kind !== "skill_check" || (intent.action_id !== "persuasion" && intent.action_id !== "intimidation")) return null;
  if (!negociationDansLaPhrase(intent.text ?? "")) return null;
  const check = detail.check as { total?: unknown; dc?: unknown } | undefined;
  return typeof check?.total === "number" && typeof check.dc === "number" ? { marge: check.total - check.dc } : null;
}
