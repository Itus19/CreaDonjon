import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { dependanceDUnPnj, SIGNES_DE_L_HUMEUR, substanceDeLaPersonne, type HumeurDeConsommation } from "@/src/core/rules/dependancePnj";
import { minuteDeJeu } from "@/src/core/rules/minutesDeJeu";
import type { SceneState } from "@/src/core/rules/scene";
import { gensDevantLui } from "@/src/core/rules/sceneLife";
import { occupantId } from "@/src/core/worldgen/placePresence";
import { substancesDuMonde, type SubstancesDuMonde } from "@/src/server/services/reglesDesSubstances";

/** L'humeur des personnes qui consomment devant le personnage, par leur identifiant dans la scène. Pure, avec les règles du monde. */
export function humeursDesConsommateurs(scene: SceneState, monde: SubstancesDuMonde): { id: string; graine: number; humeur: HumeurDeConsommation }[] {
  const fiches = [...monde.values()].map((s) => s.bloc);
  return gensDevantLui(scene).flatMap((o) => {
    const prise = o.consomme ? substanceDeLaPersonne(o.seed, fiches) : null;
    const regle = prise ? monde.get(prise.substance)?.dependance : null;
    return regle ? [{ id: occupantId(o), graine: o.seed, humeur: dependanceDUnPnj({ graine: o.seed, regle, maintenant: minuteDeJeu(scene.time) }).humeur }] : [];
  });
}

/**
 * V4-218 — ce que le personnage voit des personnes qui consomment (V4-217) :
 * les signes, jamais la substance ni la dépendance (règle 5). Leur état se
 * rejoue de leur graine, il n'est gardé nulle part. Aucune lecture si personne
 * ici ne consomme ; sinon, les règles du monde, en mémoire.
 */
export async function signesDesConsommateurs(supabase: SupabaseClient<Database>, p: { worldId: string; scene: SceneState }): Promise<Map<string, string>> {
  if (p.scene.activeCombatId || !gensDevantLui(p.scene).some((o) => o.consomme)) return new Map();
  return new Map(
    humeursDesConsommateurs(p.scene, await substancesDuMonde(supabase, p.worldId)).flatMap(({ id, graine, humeur }) => {
      if (humeur === "ordinaire") return [];
      const signes = SIGNES_DE_L_HUMEUR[humeur];
      return [[id, signes[graine % signes.length]!] as const];
    })
  );
}
