import "server-only";
import { activateFeature } from "@/src/server/services/featureActivation";
import { enregistrerLeJoueurDeSuites } from "@/src/server/services/suitesAutomatiques";

/**
 * V4-197 (Fragilisation occulte) — branche le joueur des suites automatiques : la suite d'une réaction automatique
 * s'active comme celle d'une réaction choisie dans la fenêtre (`rollWindowResume`) : sans budget, enchaînée, sur la
 * créature du jet. Un refus du filtre de cible ne défait rien. Appelée au chargement des routes qui lancent un jet.
 */
export function brancherLesSuitesAutomatiques(): void {
  enregistrerLeJoueurDeSuites(async (supabase, s) => {
    const suite = await activateFeature(supabase, {
      entityId: s.entityId,
      campaignId: s.campaignId,
      ruleKey: s.ruleKey,
      activationId: s.activationId,
      variantId: null,
      targetParticipantIds: [s.cibleParticipantId],
      callerId: s.callerId,
      callerIsGm: s.callerIsGm,
      locale: s.locale,
      skipBudget: true,
      enchainee: true,
      ...(s.nombresDuJet ? { nombresDuJet: s.nombresDuJet } : {}),
    });
    if (!suite.ok && suite.reason !== "target_filtered") console.error("Suite automatique non jouée", s.ruleKey, s.activationId, suite.reason);
  });
}
