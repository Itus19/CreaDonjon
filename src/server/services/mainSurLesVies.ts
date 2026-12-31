import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { zSettlementBlockData, type SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { saisonDeLaSimulation, type SceneState } from "@/src/core/rules/scene";
import { ceQuiLuiEstArrive, ecrireUnFaitDeVie, retirerUnFaitDeVie, viesPourLeMj, type RefusDuFait } from "@/src/core/rules/mainSurLesVies";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import type { EvenementDeVie } from "@/src/core/worldgen/filDeVieEtat";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getSceneLives, getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-361 — le fil de vie à l'écran : ce que la page d'une personne en montre,
 * et la main du MJ. Tout vit dans la scène (V4-274), aucune table de plus.
 * Coût (docs/QUOTAS.md) : une petite lecture à l'ouverture de la page d'une
 * personne ; une à l'ouverture de l'outil du MJ ; deux ou trois lectures et une
 * écriture par fait noté.
 */

export type FaitDeSaVie = ReturnType<typeof ceQuiLuiEstArrive>[number];

/** Les faits appris de cette personne, en phrases datées. `null` : rien d'appris. */
export async function lireSaVie(supabase: TypedClient, p: { campaignId: string; entityId: string }): Promise<FaitDeSaVie[] | null> {
  const vies = await getSceneLives(supabase, p.campaignId);
  const faits = ceQuiLuiEstArrive(vies?.gens.find((v) => v.id === p.entityId));
  return faits.length > 0 ? faits : null;
}

export type ViesDuMj = ReturnType<typeof viesPourLeMj>;
/** `null` : les vies de ce monde sont figées. */
export async function lireLesViesDuMj(supabase: TypedClient, campaignId: string): Promise<ViesDuMj | null> {
  const vies = await getSceneLives(supabase, campaignId);
  return vies ? viesPourLeMj(vies) : null;
}

async function saVille(supabase: TypedClient, scene: SceneState, villeId: string | undefined): Promise<SettlementBlockData | null> {
  if (!villeId) return null;
  if (scene.life && villeDeLaScene(scene) === villeId) return scene.life.settlement;
  const [bloc] = await listBlocksByTypeForEntities(supabase, [villeId], "settlement");
  if (!bloc) return null;
  const lu = zSettlementBlockData.safeParse(bloc.data);
  if (!lu.success) console.error("Bloc settlement illisible, vie non avancée", villeId, lu.error.issues.slice(0, 3));
  return lu.success ? lu.data : null;
}

/** Le MJ note un fait de vie d'une personne suivie. */
export async function noterUnFaitDeVie(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; userId: string; id: string; quoi: EvenementDeVie; texte: string | null; dit: boolean }
): Promise<{ ok: true; gens: ViesDuMj } | { ok: false; raison: RefusDuFait }> {
  const [scene, calendrier] = await Promise.all([getSceneState(supabase, p.campaignId), getCalendar(supabase, p.worldId)]);
  const date = scene && saisonDeLaSimulation(scene.time.day, calendrier);
  if (!scene || !date) return { ok: false, raison: "figees" };
  const settlement = await saVille(supabase, scene, scene.vies?.gens.find((v) => v.id === p.id)?.ville);
  const r = ecrireUnFaitDeVie(scene, { id: p.id, quoi: p.quoi, texte: p.texte, dit: p.dit, quand: date.annee * 4 + date.saison, settlement });
  if (!r.ok) return r;
  await putSceneState(supabase, { campaignId: p.campaignId, state: r.scene, updatedBy: p.userId });
  return { ok: true, gens: viesPourLeMj(r.scene.vies) };
}

/** Le MJ retire un fait de sa main. `null` : introuvable. */
export async function effacerUnFaitDeVie(supabase: TypedClient, p: { campaignId: string; userId: string; id: string; saison: number; quoi: string }): Promise<ViesDuMj | null> {
  const scene = await getSceneState(supabase, p.campaignId);
  const suite = scene && retirerUnFaitDeVie(scene, p);
  if (!suite) return null;
  await putSceneState(supabase, { campaignId: p.campaignId, state: suite, updatedBy: p.userId });
  return viesPourLeMj(suite.vies);
}
