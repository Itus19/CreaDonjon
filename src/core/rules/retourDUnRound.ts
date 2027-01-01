import type { RuntimeState } from "../schemas/runtimeState";
import type { SceneState } from "./scene";

/**
 * V5-41 (`specs/poignees-du-temps-et-de-la-matiere.md` §2.4) — reprendre un
 * round : ce qui revient, et ce que le temps ne rend pas. Module PUR.
 */

/**
 * Le corps du personnage revient ; sa réserve de magie, elle, a payé le sort,
 * et ce qu'il a appris lui reste (il se souvient du round).
 */
export function etatDuRoundRepris(avant: RuntimeState, maintenant: RuntimeState, reserve: string | null): RuntimeState {
  const { hp, hit_dice, exhaustion, inspiration, spell_slots_used, pact_slots_used, conditions, death_saves, concentration } = avant;
  const resources = { ...avant.resources };
  if (reserve) resources[reserve] = maintenant.resources[reserve] ?? 0;
  return { ...maintenant, hp, hit_dice, exhaustion, inspiration, spell_slots_used, pact_slots_used, conditions, death_saves, concentration, resources };
}

/** Ce que le combat bouge dans la scène ; l'horloge, les ventes, la justice et le monde n'en sont pas. */
const DU_COMBAT = ["positions", "present", "illusions", "objetsDuMonde", "auSol", "enVol", "concentrationsPnj", "usagesPnj", "actionsPreparees", "aideRecue", "convoques"] as const satisfies readonly (keyof SceneState)[];

export function sceneDuRoundRepris(avant: SceneState, maintenant: SceneState): SceneState {
  const scene: Record<string, unknown> = { ...maintenant };
  for (const cle of DU_COMBAT) {
    if (avant[cle] === undefined) delete scene[cle];
    else scene[cle] = avant[cle];
  }
  return scene as unknown as SceneState;
}
