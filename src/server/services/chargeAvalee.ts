import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { consequenceVide, type Consequence } from "@/src/core/rules/afflictions";
import { runEffectList } from "@/src/core/rules/effectList";
import type { EffectPayload } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import type { PorteurDAffliction } from "@/src/server/services/afflictionsEnBase";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/**
 * Ce que fait une chose avalée, fumée ou appliquée à qui s'en sert : une
 * plante altérée (V4-99), une dose (V4-218). La charge passe par l'exécuteur
 * commun, dés du serveur (règle 8). Les soins s'écrivent ici ; les effets qui
 * durent sont rendus dans la conséquence, que l'appelant joue avec le reste.
 * `null` : la règle est refusée par l'exécuteur, et c'est journalisé.
 */
export async function jouerUneCharge(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; combatId: string | null; porteur: PorteurDAffliction; charge: EffectPayload; cle: string; note: string; /** La tolérance : ce qui dure ne dure que la moitié. */ moitie?: boolean }
): Promise<{ consequence: Consequence; faits: string[] } | null> {
  const { porteur } = p;
  const joue = runEffectList({
    effects: p.charge.effects, durableEffects: p.charge.durable_effects, actorId: porteur.cle, targetIds: [porteur.cle], ctx: { actors: { [porteur.cle]: { conditions: [], features: [], numbers: {} } } },
    originId: p.cle, currentTurn: null, round: null, rng: serverRng, locale: "fr",
  });
  if (!joue.ok) {
    console.error("Charge refusée", p.cle, joue.reason, joue.detail);
    return null;
  }
  const faits: string[] = [];
  const soins = joue.effects.filter((e) => e.action === "heal");
  if (soins.length > 0) {
    const fiche = porteur.estPj && porteur.entityId ? await MOTEUR_DES_AFFLICTIONS.fiche(supabase, porteur.entityId, p.campaignId) : null;
    if (fiche || porteur.participant) {
      const actor = fiche && porteur.entityId ? { entityId: porteur.entityId, name: fiche.name, hpMax: fiche.hpMax, speed: fiche.speed } : null;
      await MOTEUR_DES_AFFLICTIONS.appliquer(supabase, { campaignId: p.campaignId, callerId: p.callerId, actor, scene: null, spend: null, effects: soins, note: p.note, fromEventId: null, combatId: p.combatId });
      faits.push(`${p.note} soigne ${porteur.nom} de ${soins.reduce((s, e) => s + e.amount, 0)} points de vie.`);
    }
  }
  const poser = joue.applied.map((e) => ({ ...e, ruleKey: p.cle, ...(p.moitie && e.remainingRounds !== null ? { remainingRounds: Math.max(1, Math.floor(e.remainingRounds / 2)) } : {}) }));
  return { consequence: { ...consequenceVide(), poser, ...(poser.length > 0 ? { faits: [`L'effet de ${p.note} commence pour ${porteur.nom}${p.moitie ? ", moins longtemps qu'avant" : ""}.`] } : {}) }, faits };
}
