import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Rng } from "@/src/core/dice/rng";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { effectToRow } from "@/src/core/rules/durableEffects";
import { coupSurLesDoubles, effetADoubles, phraseDesDoubles, voitAuTraversDesDoubles } from "@/src/core/rules/imageMiroir";
import type { Perceiver } from "@/src/core/rules/perception";
import { deleteFeatureEffect, updateFeatureEffect } from "@/src/server/repos/activeEffects";
import { applySignedEngineChange, type EngineChangeLine } from "@/src/server/services/engineSigning";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-195 (Image miroir à la table) — une attaque vient de toucher une ligne du combat : si elle porte des doubles, un
 * d6 par double ; un 3 ou plus, un double prend le coup à sa place. Le compte restant s'écrit sur la ligne de l'effet
 * (le MJ directement ; une joueuse par écriture signée : l'effet retiré puis reposé avec son compte), et l'effet tombe
 * avec le dernier double. Un assaillant Aveuglé, ou doté de vision aveugle ou véritable, n'est pas trompé.
 * Coût (QUOTAS) : aucune lecture ; une écriture seulement quand un double tombe.
 */
export async function coupSurLesDoublesALaTable(
  supabase: TypedClient,
  p: {
    campaignId: string;
    effets: readonly ActiveDurableEffect[];
    /** La clé de porteur de la cible (`porteurDeLaLigne`). */
    porteur: string;
    /** Qui porte l'effet, pour la reposer par écriture signée : l'entité d'un PJ, ou la ligne du combat. */
    ligne: { bearer: "participant" | "entity"; id: string };
    porteurLabel: string;
    assaillant: { conditions: readonly string[]; senses: Perceiver["senses"] };
    callerIsGm: boolean;
    rng: Rng;
  },
): Promise<{ phrase: string; detourne: boolean } | null> {
  const effet = effetADoubles(p.effets, p.porteur);
  if (!effet || effet.doubles === undefined) return null;
  if (voitAuTraversDesDoubles(p.assaillant)) return null;
  const coup = coupSurLesDoubles(effet.doubles, p.rng);
  if (coup.detourne) {
    const row = effectToRow({ ...effet, doubles: coup.restants }, effet.ruleKey ?? "");
    if (p.callerIsGm) {
      if (coup.restants === 0) await deleteFeatureEffect(supabase, effet.instanceId);
      else await updateFeatureEffect(supabase, effet.instanceId, { payload: row.payload as unknown as Json });
    } else {
      const changes: EngineChangeLine[] = [{ kind: "effect_remove", id: effet.instanceId }];
      if (coup.restants > 0) {
        changes.push({
          kind: "effect_add",
          id: p.ligne.id,
          bearer: p.ligne.bearer,
          effect: { label: row.label, source_key: row.source_key, modifiers: row.modifiers as unknown[], duration: row.duration as unknown as Record<string, unknown>, payload: row.payload as unknown as Record<string, unknown> },
        });
      }
      await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes });
    }
  }
  return { phrase: phraseDesDoubles(coup, p.porteurLabel), detourne: coup.detourne };
}
