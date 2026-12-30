import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { CONTROLE_MINUTES, aReprendre, animesALaTable, echeanceEnClair, echusAuTemps, enMinutesDuMonde, nombreAAnimer, nombreAReprendre, type MortAnime } from "@/src/core/rules/mortsAnimes";
import type { SceneState } from "@/src/core/rules/scene";
import { getActiveCombatForCampaign, listCombatParticipants, updateCombatParticipant } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";

type TypedClient = SupabaseClient<Database>;

export const ANIMATION_DES_MORTS_TABLE = "animate-dead";
/** La variante qui réaffirme l'emprise au lieu d'animer (fiche jouable du sort). */
export const VARIANTE_REAFFIRMER = "reaffirm";
const NOMS = { skeleton: "Squelette", zombie: "Zombi" } as const;

/**
 * V4-195 (Animation des morts, à la table) — le moteur suit l'emprise de 24 heures, comme en solo, mais sans page :
 * chaque mort-vivant animé est noté sur l'état de jeu de son lanceur (`morts_animes`, son nom et l'échéance en minute
 * du monde de la scène). En combat, ses lignes viennent de la convocation (`combatForms`). Relancer le sort avec la
 * variante « Réaffirmer l'emprise » reprend ceux qui obéissent encore (quatre au 3e niveau, deux de plus par niveau).
 * Coût (QUOTAS) : la scène et l'état de jeu lus, une écriture de l'état ; les échéances d'abord (`echeancesALaTable`).
 */
export async function animerDesMortsALaTable(
  supabase: TypedClient,
  p: { campaignId: string; entityId: string; entityName: string; callerIsGm: boolean; callerId: string; slotLevel: number; variantId: string | null },
): Promise<string[]> {
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return ["Animation des morts : la campagne n'a pas d'horloge de scène, le MJ suit les 24 heures à la main."];
  const faits = await echeancesALaTable(supabase, { ...p, scene });
  const etat = await getEntityRuntimeState(supabase, p.entityId, p.campaignId);
  const liste: MortAnime[] = etat.morts_animes ?? [];
  const jusqua = enMinutesDuMonde(scene.time) + CONTROLE_MINUTES;
  let suivante: MortAnime[];
  if (p.variantId === VARIANTE_REAFFIRMER) {
    const repris = aReprendre(liste, scene.time, nombreAReprendre(p.slotLevel), jusqua);
    if (repris.length === 0) return [...faits, `Aucun mort-vivant n'obéit encore à ${p.entityName} : Animation des morts ne reprend personne.`];
    const ids = new Set(repris.map((m) => m.entityId));
    suivante = [...liste.filter((m) => !ids.has(m.entityId)), ...repris];
    faits.push(`${p.entityName} réaffirme son emprise sur ${repris.map((m) => m.entityId).join(", ")} : ils obéissent jusqu'au ${echeanceEnClair(jusqua)}.`);
  } else {
    const cle = p.variantId === "zombie" ? "zombie" : "skeleton";
    const nouveaux = animesALaTable(liste, { cle, nomDeBase: NOMS[cle], total: nombreAAnimer(p.slotLevel), jusqua });
    suivante = [...liste, ...nouveaux].slice(-60);
    faits.push(`${nouveaux.map((m) => m.entityId).join(", ")} obéi${nouveaux.length > 1 ? "ssent" : "t"} à ${p.entityName} jusqu'au ${echeanceEnClair(jusqua)} (24 heures), puis devien${nouveaux.length > 1 ? "nent" : "t"} hostile${nouveaux.length > 1 ? "s" : ""} si le sort n'est pas relancé.`);
  }
  await applyRuntimeStateChange(supabase, { entityId: p.entityId, campaignId: p.campaignId, patch: { morts_animes: suivante }, note: "Animation des morts : l'emprise", actor: p.callerIsGm ? "gm" : "player", actorUserId: p.callerId });
  return faits;
}

/**
 * L'emprise échue (24 heures de la scène sans relance) : les morts-vivants quittent la liste du lanceur et cessent
 * d'obéir. En combat, le MJ voit leurs lignes changer de camp (autant de lignes nées de ce sort, convoquées par la
 * ligne du lanceur, que de morts échus) ; une personne qui joue ne réécrit pas les lignes : la phrase le dit au MJ.
 * Coût (QUOTAS) : l'état de jeu lu ; rien d'autre sans mort échu.
 */
export async function echeancesALaTable(
  supabase: TypedClient,
  p: { campaignId: string; entityId: string; entityName: string; callerIsGm: boolean; callerId: string; scene?: SceneState | null },
): Promise<string[]> {
  const etat = await getEntityRuntimeState(supabase, p.entityId, p.campaignId);
  const liste = etat.morts_animes ?? [];
  if (liste.length === 0) return [];
  const scene = p.scene === undefined ? await getSceneState(supabase, p.campaignId) : p.scene;
  if (!scene) return [];
  const echus = echusAuTemps(liste, scene.time);
  if (echus.length === 0) return [];
  const ids = new Set(echus.map((m) => m.entityId));
  const noms = echus.map((m) => m.entityId).join(", ");
  const faits = [`${noms} ${echus.length > 1 ? "cessent" : "cesse"} d'obéir à ${p.entityName} : 24 heures ont passé sans que le sort soit relancé. ${echus.length > 1 ? "Ils deviennent hostiles" : "Il devient hostile"}.`];
  // La note de l'état de jeu porte la phrase : un repos, qui ne rend pas de phrases, la laisse au journal.
  await applyRuntimeStateChange(supabase, { entityId: p.entityId, campaignId: p.campaignId, patch: { morts_animes: liste.filter((m) => !ids.has(m.entityId)) }, note: `Animation des morts : ${faits[0]}`, actor: p.callerIsGm ? "gm" : "player", actorUserId: p.callerId });
  const combat = await getActiveCombatForCampaign(supabase, p.campaignId);
  if (!combat) return faits;
  const lignes = await listCombatParticipants(supabase, combat.id);
  const maitre = lignes.find((l) => l.entity_id === p.entityId);
  const siennes = maitre ? lignes.filter((l) => l.summoned_by === maitre.id && l.source_rule_key === ANIMATION_DES_MORTS_TABLE && l.is_ally === maitre.is_ally).sort((a, b) => a.display_order - b.display_order).slice(0, echus.length) : [];
  if (siennes.length === 0) return faits;
  if (!p.callerIsGm) return [...faits, `Le MJ fait changer de camp ${siennes.map((l) => l.label).join(", ")}.`];
  for (const l of siennes) await updateCombatParticipant(supabase, l.id, { isAlly: !maitre!.is_ally });
  return [...faits, `${siennes.map((l) => l.label).join(", ")} ${siennes.length > 1 ? "changent" : "change"} de camp.`];
}
