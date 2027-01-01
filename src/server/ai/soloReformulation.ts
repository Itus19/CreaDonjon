import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { RegistreDuRecit } from "@/src/core/campaigns/recit";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { demandeDeReformulation, garderLaReformulation, vautDEtreReformule, type Reformulation } from "@/src/core/plume/reformulation";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import { insertSessionEvent, listPassagesDuGeste, nextEventSeq } from "@/src/server/repos/sessions";
import { texteDuGeste } from "@/src/server/services/turnFil";
import { runAiCompletion } from "./callAi";
import type { AiProvider } from "./provider";
import { resolveProviderForUser } from "./resolveProvider";
import { mesureDuRecit } from "./soloConteuse";

type TypedClient = SupabaseClient<Database>;

/** Assez pour varier une tournure, pas assez pour inventer. */
const TEMPERATURE = 0.4;

/** Un appel, puis le garde. Seul chemin d'un texte de la plume vers un modèle (règles 10, 12 et 13). */
export async function reformuler(
  supabase: TypedClient,
  provider: AiProvider,
  p: { userId: string; campaignId: string | null; texte: string; registre: RegistreDuRecit }
): Promise<Reformulation & { ms: number; jetons: number }> {
  const { messages, jetonsMax } = demandeDeReformulation(p.texte, p.registre);
  const debut = Date.now();
  const result = await runAiCompletion(
    supabase,
    provider,
    { userId: p.userId, campaignId: p.campaignId, purpose: "solo_rephrase" },
    { messages, temperature: TEMPERATURE, maxOutputTokens: jetonsMax, disableThinking: true },
    undefined,
    // Diffusé pour ne pas dépendre d'un délai total (V4-18), jamais montré avant que le garde ait lu la fin.
    () => {}
  );
  const mesure = { ms: Date.now() - debut, jetons: result.outputTokens };
  // Un texte coupé en route a perdu sa fin : le garde n'a pas à en juger.
  return result.coupe ? { ok: false, motif: "vide", detail: result.coupe, ...mesure } : { ...garderLaReformulation(p.texte, result.text), ...mesure };
}

/**
 * V4-317 (ADR 0198, point 6) — Au cran `reformule`, le texte que la plume vient
 * d'écrire est déjà à l'écran ; un petit modèle le récrit, et sa version prend
 * la place au fil si le garde l'accepte. Sinon il ne se passe rien : ni
 * fournisseur absent, ni panne, ni refus ne changent quoi que ce soit pour la
 * personne qui joue ; la console du serveur dit pourquoi.
 *
 * Le texte rendu n'est lu par aucune règle : il est journalisé et affiché.
 *
 * Coût (docs/QUOTAS.md) : le réglage, les fournisseurs du compte et les deux
 * passages du geste en lecture ; une ligne au journal quand il est accepté.
 */
export async function reformulerLeTour(supabase: TypedClient, p: { userId: string; campaignId: string; sessionId: string; eventId: string }): Promise<void> {
  try {
    const provider = await resolveProviderForUser(supabase, p.userId);
    if (!provider) return;
    const [passages, brut] = await Promise.all([listPassagesDuGeste(supabase, p.sessionId, p.eventId), getCampaignTableSettingsRaw(supabase, p.campaignId)]);
    const ecrit = texteDuGeste(passages, p.eventId);
    if (!ecrit || !vautDEtreReformule(ecrit.texte)) return;

    const rendu = await reformuler(supabase, provider, { userId: p.userId, campaignId: p.campaignId, texte: ecrit.texte, registre: parseTableSettings(brut).recit.registre_plume });
    if (!rendu.ok) {
      console.info("Texte reformulé refusé, celui du moteur reste", { motif: rendu.motif, detail: rendu.detail });
      return;
    }
    await insertSessionEvent(supabase, {
      sessionId: p.sessionId,
      seq: await nextEventSeq(supabase, p.sessionId),
      kind: "narration",
      actor: "ai",
      actorUserId: p.userId,
      payload: { __v: 1, from_event: p.eventId, text: rendu.texte, npc_reaction: null, reformule: ecrit.sources, mesure: mesureDuRecit(provider, rendu.ms, rendu.jetons) } as unknown as Json,
    });
  } catch (erreur) {
    console.error("Reformulation du tour impossible, le texte du moteur reste", erreur);
  }
}
