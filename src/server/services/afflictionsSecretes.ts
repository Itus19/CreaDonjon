import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { deguiser, devoiler, estDeguise } from "@/src/core/rules/afflictions";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { listAfflictionSecrets, upsertAfflictionSecret } from "@/src/server/repos/afflictionSecrets";

/**
 * V4-94 (choix A de l'auteur) — le secret d'un mal pris « à son insu ». La
 * ligne d'effet ne garde que le déguisement (`effectToRow`) ; le vrai état
 * vit dans `affliction_secrets`, que seul qui mène la partie lit (RLS). Ici,
 * on le rejoint aux effets lus, et on l'écrit après une pose ou une mise à
 * jour. Une lecture de plus, seulement quand un effet est déguisé.
 */
type TypedClient = SupabaseClient<Database>;

/** Les effets, avec leur vrai état quand l'appelant a le droit de le lire ; sinon, tels quels (déguisés). */
export async function avecLesSecrets(supabase: TypedClient, effets: ActiveDurableEffect[]): Promise<ActiveDurableEffect[]> {
  const ids = effets.filter((e) => estDeguise(e.affliction)).map((e) => e.instanceId);
  if (ids.length === 0) return effets;
  const secrets = new Map((await listAfflictionSecrets(supabase, ids)).map((s) => [s.effect_id, s.affliction]));
  return effets.map((e) => (secrets.has(e.instanceId) ? devoiler(e, secrets.get(e.instanceId)) : e));
}

/**
 * Après l'écriture de la ligne `effectId` : son secret, s'il en a un. Une
 * joueuse n'a pas le droit de l'écrire : l'erreur se dit (journal du serveur),
 * l'effet reste déguisé, et le MJ le verra « mal inconnu ».
 */
export async function ecrireLeSecret(supabase: TypedClient, p: { effectId: string; campaignId: string; effet: ActiveDurableEffect }): Promise<void> {
  const { secret } = deguiser(p.effet);
  if (!secret) return;
  try {
    await upsertAfflictionSecret(supabase, { effectId: p.effectId, campaignId: p.campaignId, label: secret.label, affliction: secret.affliction as unknown as Json });
  } catch (err) {
    console.error("[V4-94] Secret d'une affliction non écrit (l'appelant ne mène pas la partie ?)", p.effectId, err);
  }
}
