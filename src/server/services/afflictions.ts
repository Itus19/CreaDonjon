import "server-only";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { avancerLesAfflictionsEnBase, effetsDesPorteurs, ficheDesAfflictions, jetsDesPorteurs, jouerLaConsequence, porteursDeLaCampagne, type MoteurDesAfflictions } from "@/src/server/services/afflictionsEnBase";
import { getCampaign } from "@/src/server/services/campaigns";
import { listFeatureEffectsForEntity, updateFeatureEffect } from "@/src/server/repos/activeEffects";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { AFFLICTIONS_SRD, consequenceVide, estDeguise, fusionner, minuteDeJeu, noterUnReposEnAttente, recuperer } from "@/src/core/rules/afflictions";
import { effectFromRow, effectToRow } from "@/src/core/rules/durableEffects";
import { avecLesSecrets } from "@/src/server/services/afflictionsSecretes";
import type { Json } from "@/src/types/database";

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
  if (!rows.some((r) => (r.payload as { affliction?: unknown } | null)?.affliction)) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  const fin = scene ? minuteDeJeu(scene.time) : 0;
  const faits = await avancerLesAfflictionsEnBase(supabase, {
    campaignId: p.campaignId,
    callerId: p.callerId,
    moment: { kind: "repos_long", porteur: p.entityId, fin },
    seulement: [p.entityId],
    note: "Repos long : poisons et maladies",
    moteur: MOTEUR_DES_AFFLICTIONS,
  });
  // Un mal caché que l'appelant ne lit pas (une joueuse à la table, sans le secret du MJ) : le repos est noté
  // sur son déguisement, et le prochain geste du MJ le rejoue (`rejouerLesReposEnAttente`).
  const effets = await avecLesSecrets(supabase, rows.flatMap((row) => effectFromRow(row, p.entityId) ?? []));
  for (const e of effets) {
    if (!estDeguise(e.affliction)) continue;
    await updateFeatureEffect(supabase, e.instanceId, { payload: effectToRow(noterUnReposEnAttente(e, fin), e.ruleKey ?? "affliction").payload as unknown as Json });
  }
  return faits;
}

/**
 * La convalescence (V4-94) : après trois jours de repos, un JS de Constitution
 * DD 15 ; réussi, l'Avantage contre ses contagions pendant 24 heures. Rien
 * sans contagion en cours. `porteurs` : leurs clés (un PJ par son entité).
 */
export async function convalescenceEnBase(supabase: Parameters<MoteurDesAfflictions["appliquer"]>[0], p: { campaignId: string; callerId: string; porteurs: readonly string[] }): Promise<string[]> {
  const campagne = await getCampaign(supabase, p.campaignId);
  if (!campagne) return [];
  const [{ porteurs: tous, combatId }, scene] = await Promise.all([porteursDeLaCampagne(supabase, p.campaignId), getSceneState(supabase, p.campaignId)]);
  const porteurs = tous.filter((x) => p.porteurs.includes(x.cle));
  const effets = await effetsDesPorteurs(supabase, p.campaignId, porteurs);
  const malades = porteurs.filter((x) => effets.some((e) => e.bearer === x.cle && e.affliction?.famille === "contagion" && !e.affliction.cle.startsWith("immunite:")));
  if (malades.length === 0) return [];
  const jets = await jetsDesPorteurs(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, porteurs: malades, moteur: MOTEUR_DES_AFFLICTIONS });
  const maintenant = scene ? minuteDeJeu(scene.time) : 0;
  const r = AFFLICTIONS_SRD.contagions.recuperation;
  let c = consequenceVide();
  for (const x of malades) {
    const siennes = effets.filter((e) => e.bearer === x.cle && !e.affliction?.cle.startsWith("immunite:"));
    c = fusionner(c, recuperer(siennes, x.cle, jets.get(x.cle)!.sauvegarde(r.caracteristique, "normal"), maintenant, x.nom));
  }
  return jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs: malades, consequence: c, avant: effets, note: "Convalescence", moteur: MOTEUR_DES_AFFLICTIONS });
}
