import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { CranConte } from "@/src/core/campaigns/recit";
import type { CampaignTableSettings } from "@/src/core/campaigns/tableSettings";
import { apercuDuRecit, consigneConteuse, morceauEntre, nettoyerRecit, type MorceauDeRecit } from "@/src/core/ai/conteuse";
import { CRANS_DU_RECIT } from "@/src/core/ai/cransDuRecit";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { demanderDeLAideApresLeRecit } from "@/src/server/services/demandeApresRecit";
import { advanceSceneAfterNarration } from "@/src/server/services/narrationScene";
import { recordSketchSpeechAndMaybeAnchor } from "@/src/server/services/sceneSketches";
import { buildSoloTurnContext } from "@/src/server/services/turnContext";
import type { GameTime } from "@/src/core/rules/scene";
import { runAiCompletion } from "./callAi";
import { AiProviderError, type AiProvider } from "./provider";
import type { SoloNarrationOutcome, SoloNarrationParams } from "./soloNarration";

/** La même que l'ancien récit (V3.2-102) : assez de variété, sans perdre le fil. */
const TEMPERATURE = 0.7;

/** Au plus une dizaine d'envois par seconde vers l'écran : un modèle distant écrit bien plus vite qu'on ne lit. */
const CADENCE_MS = 100;

/**
 * V4-18 — Des bouts bruts du modèle aux morceaux montrés : la mise en forme se
 * fait ici, pour qu'une réflexion ou un titre ne parte jamais vers l'écran.
 */
export function diffuserLeRecit(emettre: (morceau: MorceauDeRecit) => void): (bout: string) => void {
  let brut = "";
  let montre = "";
  let dernier = 0;
  return (bout) => {
    brut += bout;
    const maintenant = Date.now();
    if (maintenant - dernier < CADENCE_MS) return;
    const suivant = apercuDuRecit(brut);
    const morceau = morceauEntre(montre, suivant);
    if (!morceau) return;
    montre = suivant;
    dernier = maintenant;
    emettre(morceau);
  };
}

/**
 * V4-17 (ADR 0148) — Le récit en texte simple. Un seul appel, sans outil ni
 * schéma ; le texte reçu est affiché et journalisé, et **rien n'en est tiré** :
 * aucune fonction plus bas ne le reçoit, à part le journal et l'écran (point 4
 * de l'ADR, verrouillé par `soloConteuse.test.ts`).
 *
 * Ce qui suit le récit ne dépend que du moteur et de ce que la personne a
 * écrit : à qui elle a parlé, ce que les présents demandent, les allées et
 * venues désormais dites.
 */
export async function conterLeTour(
  supabase: SupabaseClient<Database>,
  provider: AiProvider,
  params: SoloNarrationParams,
  reglages: Pick<CampaignTableSettings, "recit" | "solo_destiny">,
  cran: CranConte
): Promise<SoloNarrationOutcome> {
  const contexte = await buildSoloTurnContext(supabase, {
    worldId: params.worldId,
    campaignId: params.campaignId,
    playerEntityId: params.playerEntityId,
    viewer: params.viewer,
    sessionId: params.sessionId,
    playerAction: params.playerAction,
    fromEventId: params.fromEventId,
    facts: params.facts,
    changes: params.changes,
    hints: params.hints,
    playerHpMax: params.playerHpMax ?? null,
    conteuse: cran,
  });

  const debut = Date.now();
  const result = await runAiCompletion(
    supabase,
    provider,
    { userId: params.userId, campaignId: params.campaignId, purpose: "solo_turn" },
    {
      messages: [
        { role: "system", content: consigneConteuse(reglages.recit, cran) },
        { role: "user", content: contexte.text },
      ],
      temperature: TEMPERATURE,
      maxOutputTokens: CRANS_DU_RECIT[cran].jetonsMax,
      disableThinking: true,
    },
    undefined,
    // Sans écran qui écoute (l'ouverture, une reprise), le flux sert quand même : c'est lui qui remplace le délai total (V4-18).
    diffuserLeRecit(params.surRecit ?? (() => {}))
  );
  const ms = Date.now() - debut;
  const couts = { inputTokens: result.inputTokens, outputTokens: result.outputTokens };
  const recit = nettoyerRecit(result.text);
  if (recit === null && result.coupe) throw new AiProviderError(result.coupe, "Récit coupé avant sa première phrase");
  if (recit === null) return { ok: false, invalidReason: "récit vide", ...couts };

  const event = await insertSessionEvent(supabase, {
    sessionId: params.sessionId,
    seq: await nextEventSeq(supabase, params.sessionId),
    kind: "narration",
    actor: "ai",
    actorUserId: params.userId,
    payload: { __v: 1, from_event: params.fromEventId, text: recit, npc_reaction: null, mesure: mesureDuRecit(provider, ms, result.outputTokens), ...(result.coupe ? { coupe: result.coupe } : {}) } as unknown as Json,
  });

  // V3-C2, V3.2-44 — parler à une esquisse avance son ancrage dans le wiki. Lu sur la phrase de la personne, jamais sur le récit.
  if (contexte.addressedNpcId) {
    try {
      // Un id de vrai PNJ est ignoré : seule une esquisse s'ancre.
      await recordSketchSpeechAndMaybeAnchor(supabase, {
        campaignId: params.campaignId,
        worldId: params.worldId,
        sessionId: params.sessionId,
        sketchId: contexte.addressedNpcId,
        callerId: params.userId,
      });
    } catch (erreur) {
      console.error("Mémorisation de l'échange avec l'esquisse impossible", erreur);
    }
  }

  // Un tour déjà joué (« raconter autrement ») ne redemande rien.
  if (params.npcCheckAllowed !== false) {
    await demanderDeLAideApresLeRecit(
      supabase,
      {
        worldId: params.worldId,
        campaignId: params.campaignId,
        sessionId: params.sessionId,
        sessionEventId: event.id,
        callerId: params.userId,
        playerEntityId: params.playerEntityId,
        destiny: reglages.solo_destiny,
      },
      contexte
    );
  }

  // V3.2-31 — les allées et venues données à ce récit sont dites.
  let time: GameTime | null = null;
  try {
    time = await advanceSceneAfterNarration(supabase, { campaignId: params.campaignId, callerId: params.userId });
  } catch (erreur) {
    console.error("Allées et venues non marquées dites après la narration", erreur);
  }

  return { ok: true, eventId: event.id, narration: recit, texteSimple: true, ...(time ? { time } : {}), ...couts };
}

/**
 * V4-17 — Le temps qu'a pris le récit, gardé dans son événement (jsonb, aucune
 * migration) : c'est ce qui permet de conseiller un cran (`conseillerCran`).
 */
export function mesureDuRecit(provider: Pick<AiProvider, "model">, ms: number, jetons: number): { modele: string; ms: number; jetons: number } {
  return { modele: provider.model, ms, jetons };
}
