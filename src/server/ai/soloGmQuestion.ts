import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Viewer } from "@/src/core/visibility";
import { buildSoloGmQuestionContext } from "@/src/server/services/turnContext";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { CONSIGNE_QUESTION_MJ, nettoyerRecit } from "@/src/core/ai/conteuse";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import type { AiProvider } from "./provider";
import { runAiCompletion } from "./callAi";

type TypedClient = SupabaseClient<Database>;

/**
 * V3-D4 — Le bouton « MJ » : une question posée HORS du temps de jeu.
 *
 * **Ne touche jamais au tour.** Contrairement à `narrateSoloTurn`
 * (V3-B2/B4), cette fonction n'appelle ni `playTurn` ni `executeIntent` —
 * elle ne lit ni n'écrit `entity_runtime_state`, ne fait pas avancer
 * `scene_states.time`, ne dépense aucun budget d'action. C'est précisément
 * la garantie du ticket (« MJ ne fait pas avancer le temps ») : verrouillée
 * par `turnIntent.noAi.test.ts`, qui vérifie que ce fichier et la route qui
 * l'appelle ne mentionnent aucune des fonctions de la boucle de tour.
 *
 * **Journalisée en `note`, jamais en `player_action`/`roll`.** Le fil
 * (V3-D4 Phase 1) l'affiche sur un liseré d'accent qui dit en toutes
 * lettres qu'elle est hors du temps de jeu — jamais confondue avec un fait
 * de tour.
 *
 * **Le contexte court du récit (V4-19).** La même scène et le même cran que la
 * conteuse (`contexteQuestionMj`), avec les faits du dernier tour ; aucune
 * recherche dans les règles : la consigne demande de le dire plutôt que d'en
 * inventer une.
 */

/** Un garde-fou contre une sortie qui s'emballe ; la consigne demande deux à quatre phrases. */
const JETONS_MAX = 700;

export interface SoloGmQuestionParams {
  worldId: string;
  campaignId: string;
  playerEntityId: string;
  /** Le viewer du joueur qui pose la question — jamais un viewer `gm` (règle absolue 11). */
  viewer: Viewer;
  userId: string;
  sessionId: string;
  question: string;
}

export interface SoloGmQuestionOutcome {
  ok: boolean;
  eventId?: string;
  answer?: string;
  invalidReason?: string;
  inputTokens: number;
  outputTokens: number;
}

export async function askSoloGm(supabase: TypedClient, provider: AiProvider, params: SoloGmQuestionParams): Promise<SoloGmQuestionOutcome> {
  const { recit } = parseTableSettings(await getCampaignTableSettingsRaw(supabase, params.campaignId));
  const { text: context } = await buildSoloGmQuestionContext(supabase, {
    worldId: params.worldId,
    campaignId: params.campaignId,
    playerEntityId: params.playerEntityId,
    viewer: params.viewer,
    sessionId: params.sessionId,
    question: params.question,
    cran: recit.cran === "aucun" || recit.cran === "reformule" ? "petit" : recit.cran,
    scenesIntimes: recit.scenes_intimes,
  });

  const result = await runAiCompletion(
    supabase,
    provider,
    { userId: params.userId, campaignId: params.campaignId, purpose: "solo_gm_question" },
    {
      messages: [
        { role: "system", content: CONSIGNE_QUESTION_MJ },
        { role: "user", content: context },
      ],
      maxOutputTokens: JETONS_MAX,
      disableThinking: true,
    },
    undefined,
    // Rien ne s'affiche en route, mais le flux remplace le délai total d'un modèle local par un délai de silence (V4-18).
    () => {}
  );

  const answer = nettoyerRecit(result.text);
  if (answer === null) {
    return { ok: false, invalidReason: "réponse vide", inputTokens: result.inputTokens, outputTokens: result.outputTokens };
  }

  const seq = await nextEventSeq(supabase, params.sessionId);
  const event = await insertSessionEvent(supabase, {
    sessionId: params.sessionId,
    seq,
    kind: "note",
    actor: "ai",
    actorUserId: params.userId,
    payload: { __v: 1, question: params.question, answer } as unknown as Json,
  });

  return { ok: true, eventId: event.id, answer, inputTokens: result.inputTokens, outputTokens: result.outputTokens };
}
