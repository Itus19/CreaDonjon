import "server-only";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { avancerLesAfflictionsEnBase, ficheDesAfflictions, type MoteurDesAfflictions } from "@/src/server/services/afflictionsEnBase";
import { listFeatureEffectsForEntity } from "@/src/server/repos/activeEffects";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { minuteDeJeu } from "@/src/core/rules/afflictions";

/**
 * V4-94 — le moteur des afflictions par défaut : la fiche par
 * `resolveCharacterActionContext`, les dégâts et les états par
 * `applyResolvedEffects`. Pour qui est au-dessus du cœur d'application
 * (le tour solo, la bascule de tour, les routes) ; `targetedRoll.ts` bâtit
 * le sien sur place (ADR 0054 : pas de cycle).
 */
export const MOTEUR_DES_AFFLICTIONS: MoteurDesAfflictions = {
  async fiche(supabase, entityId, campaignId) {
    const ctx = await resolveCharacterActionContext(supabase, entityId, campaignId, "fr");
    return ctx ? ficheDesAfflictions(ctx) : null;
  },
  appliquer: (supabase, params) => applyResolvedEffects(supabase, params),
};

/**
 * Après un Repos long : la lutte contre une contagion (Fièvre rieuse), dés du
 * serveur. Une lecture de ses effets quand il n'a pas de contagion.
 */
export async function afflictionsAuReposLong(supabase: Parameters<MoteurDesAfflictions["appliquer"]>[0], p: { campaignId: string; entityId: string; callerId: string }): Promise<string[]> {
  const rows = await listFeatureEffectsForEntity(supabase, p.entityId, p.campaignId);
  if (!rows.some((r) => (r.payload as { affliction?: { famille?: string } } | null)?.affliction?.famille === "contagion")) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  return avancerLesAfflictionsEnBase(supabase, {
    campaignId: p.campaignId,
    callerId: p.callerId,
    moment: { kind: "repos_long", porteur: p.entityId, fin: scene ? minuteDeJeu(scene.time) : 0 },
    seulement: [p.entityId],
    note: "Repos long : la maladie",
    moteur: MOTEUR_DES_AFFLICTIONS,
  });
}
