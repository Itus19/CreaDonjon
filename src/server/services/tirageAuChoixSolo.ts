import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { activateFeature } from "@/src/server/services/featureActivation";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { jouerTourDesPnj } from "@/src/server/services/soloNpcTurns";
import type { ChoixDeTable } from "@/src/core/rules/tirageAuChoix";

/**
 * V4-197 (Chaos maîtrisé, esquisse solo A) — le double tirage d'une table en solo : la carte dans le fil, le tour
 * des PNJ attend la réponse. `tirageEnAttenteSolo` arrête le tour (les PNJ jouent après) ; `garderLeTirageSolo`
 * rejoue la table avec le dé gardé, puis les PNJ qui attendaient ; une phrase écrite sans répondre garde le premier.
 */
type TypedClient = SupabaseClient<Database>;

interface Qui {
  entityId: string;
  campaignId: string;
  callerId: string;
  locale: Locale;
}

/** Un double tirage attend : il se marque « le tour des PNJ attend », et la question revient au fil. Une lecture. */
export async function tirageEnAttenteSolo(supabase: TypedClient, p: Qui): Promise<ChoixDeTable | null> {
  const choix = (await getEntityRuntimeState(supabase, p.entityId, p.campaignId)).table_choice;
  if (!choix) return null;
  if (!choix.tour_des_pnj) {
    await applyRuntimeStateChange(supabase, { entityId: p.entityId, campaignId: p.campaignId, patch: { table_choice: { ...choix, tour_des_pnj: true } }, note: `${choix.label} : le tour attend le choix`, actor: "system" });
  }
  const [a, b] = choix.tirages;
  return { label: choix.label, tirages: [a!, b!] };
}

export async function garderLeTirageSolo(
  supabase: TypedClient,
  p: Qui & { valeur: number }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: "plus_en_attente" | "tirage_inconnu" }> {
  const choix = (await getEntityRuntimeState(supabase, p.entityId, p.campaignId)).table_choice;
  if (!choix) return { ok: false, reason: "plus_en_attente" };
  const garde = choix.tirages.find((t) => t.valeur === p.valeur);
  if (!garde) return { ok: false, reason: "tirage_inconnu" };
  const r = await activateFeature(supabase, {
    entityId: p.entityId,
    campaignId: p.campaignId,
    ruleKey: choix.rule_key,
    activationId: choix.activation_id,
    variantId: null,
    targetParticipantIds: [],
    callerId: p.callerId,
    callerIsGm: true,
    locale: p.locale,
    skipBudget: true,
    tirageGarde: p.valeur,
  });
  if (!r.ok) return { ok: false, reason: "tirage_inconnu" };
  const faits = [`${choix.label} : ${garde.valeur} gardé (${garde.entree ?? "rien"}).`, ...r.changes];
  if (choix.tour_des_pnj) faits.push(...(await jouerTourDesPnj(supabase, { campaignId: p.campaignId, callerId: p.callerId, pcEntityId: p.entityId, locale: p.locale })));
  return { ok: true, faits };
}

/** Une phrase écrite sans répondre : le premier dé est gardé, et les PNJ qui attendaient jouent avant elle. */
export async function tirageSansReponseSolo(supabase: TypedClient, p: Qui): Promise<string[]> {
  const choix = (await getEntityRuntimeState(supabase, p.entityId, p.campaignId)).table_choice;
  const premier = choix?.tirages[0];
  if (!premier) return [];
  const r = await garderLeTirageSolo(supabase, { ...p, valeur: premier.valeur });
  return r.ok ? r.faits : [];
}
