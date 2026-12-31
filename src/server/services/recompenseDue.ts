import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { bourseDuCommanditaire, devoirAuPersonnage, partager, type Commanditaire } from "@/src/core/economie/recompense";
import { maisonVide } from "@/src/core/rules/maisonDuPersonnage";
import { villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import { conditionDuPnj } from "@/src/core/rules/sceneLife";
import { institutionDeLaPersonne } from "@/src/core/worldgen/societeEnVille";
import { personneDeSociete } from "@/src/core/worldgen/condition";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { putSceneState } from "@/src/server/repos/sceneStates";
import { BLOCS_DE_CONDITION, fichesDeCondition } from "@/src/server/services/conditionDesGens";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

export interface BourseDuDonneur {
  donneurId: string;
  commanditaire: Commanditaire;
  bourseCp: number;
}

/**
 * V4-351 — ce que cette personne peut vraiment payer ; `null` : rien ne la
 * borne (le réglage de monde est resté simple, ou l'on n'est pas en ville).
 * Coût : les blocs de sa fiche, à la réussite d'une quête seulement.
 */
export async function lireLaBourseDuDonneur(supabase: TypedClient, p: { scene: SceneState | null; donneurId: string | null }): Promise<BourseDuDonneur | null> {
  const { scene, donneurId } = p;
  if (!donneurId || !scene?.life || !villeDeLaScene(scene) || !scene.life.settlement.history_present?.services) return null;
  const [fiche] = fichesDeCondition([{ entityId: donneurId, age: null }], await listBlocksByTypesForEntities(supabase, [donneurId], BLOCS_DE_CONDITION), new Map());
  if (!fiche) return null;
  const { personne, condition } = conditionDuPnj(scene.life, scene.time.day, fiche, scene.vies);
  const institution = institutionDeLaPersonne(personneDeSociete(personne, scene.life.settlement), scene.life.settlement);
  const commanditaire: Commanditaire = { aisance: condition.aisance, archetype: personne.archetype, institution: institution ? institution.force / 10 : null };
  return { donneurId, commanditaire, bourseCp: bourseDuCommanditaire(commanditaire) };
}

/** Ce qui se paie tout de suite. Le reste devient une dette envers le personnage, gardée dans la scène : « Annuler ce tour » la défait. */
export async function payerOuDevoir(supabase: TypedClient, p: { campaignId: string; callerId: string; pcEntityId: string; scene: SceneState; bourse: BourseDuDonneur; promisCp: number }): Promise<{ payeCp: number; duCp: number; nom: string }> {
  const { payeCp, duCp } = partager(p.promisCp, p.bourse.bourseCp);
  const cityId = villeDeLaScene(p.scene);
  if (duCp === 0 || !cityId) return { payeCp: p.promisCp, duCp: 0, nom: "" };
  const [fiche] = await listEntitiesByIds(supabase, [p.bourse.donneurId]);
  const nom = fiche?.name ?? "Le donneur";
  const jour = p.scene.time.day;
  const maison = devoirAuPersonnage(p.scene.maisons?.[p.pcEntityId] ?? maisonVide(jour), { avec: p.bourse.donneurId, nom, cityId, jour, duCp, commanditaire: p.bourse.commanditaire });
  await putSceneState(supabase, { campaignId: p.campaignId, state: { ...p.scene, maisons: { ...(p.scene.maisons ?? {}), [p.pcEntityId]: maison } }, updatedBy: p.callerId });
  return { payeCp, duCp, nom };
}
