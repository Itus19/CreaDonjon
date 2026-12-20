import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import { distance, type Point } from "@/src/core/rules/geometry";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { alliesDuDetournement, detournementDe, tailleDeLaLigne } from "@/src/core/rules/declencheursDeMonstre";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { depenserReaction, peutReagir, usageDe } from "@/src/server/services/reactionDuParticipant";

type TypedClient = SupabaseClient<Database>;

/*
 * V4-176 puis V4-184 — Détourner l'attaque (chef gobelin), à part d'`opportunite.ts` pour que le jet ciblé de la
 * table (`targetedRoll.ts`) et la reprise de sa fenêtre la lisent sans cycle d'import.
 */

/**
 * V4-184 — ce que Détourner l'attaque permet sur cette cible : le PNJ qui la tient (réaction libre ce round, en
 * état de réagir), sa règle, et les alliés qui peuvent prendre sa place (le plus de PV d'abord). Le solo prend le
 * premier ; la table les offre tous au MJ (esquisse A). `null` : pas de détournement possible. Lecture seule.
 */
export async function detournementPossible(
  supabase: TypedClient,
  params: { campaignId: string; targetId: string }
): Promise<{ gobelin: CombatParticipantRow; profil: NonNullable<ReturnType<typeof detournementDe>>; combat: CombatRow; allies: CombatParticipantRow[] } | null> {
  const scene = await getSceneState(supabase, params.campaignId);
  if (!scene?.activeCombatId) return null;
  const [combat, lignes] = await Promise.all([getCombatById(supabase, scene.activeCombatId), listCombatParticipants(supabase, scene.activeCombatId)]);
  if (!combat || combat.status !== "running") return null;
  const gobelin = params.targetId.startsWith("participant:")
    ? lignes.find((p) => p.id === params.targetId.slice("participant:".length))
    : lignes.find((p) => p.entity_id !== null && `entity:${p.entity_id}` === params.targetId);
  if (!gobelin?.entity_id) return null;
  const autres = lignes.filter((l) => l.id !== gobelin.id && l.is_ally === gobelin.is_ally && (l.hp_current ?? 0) > 0 && l.entity_id !== null);
  if (autres.length === 0) return null;
  const blocs = await listBlocksByTypeForEntities(supabase, [...new Set([gobelin.entity_id, ...autres.map((a) => a.entity_id!)])], "statblock");
  const fiches = new Map(blocs.flatMap((b) => {
    const f = zStatblockBlockData.safeParse(b.data);
    return f.success ? [[b.entity_id, f.data] as const] : [];
  }));
  const profil = detournementDe(fiches.get(gobelin.entity_id)?.reactions ?? []);
  if (!profil) return null;
  if (!peutReagir(gobelin, scene, await definitionsDEtatsDeLaCampagne(supabase, params.campaignId)) || !reactionLibreCeRound(usageDe(gobelin), combat.round)) return null;
  const etatsDe = (l: CombatParticipantRow) => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);
  const place = (l: CombatParticipantRow): Point | null => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);
  const zoneDe = (l: CombatParticipantRow) => scene.present?.find((x) => x.entityId === l.entity_id)?.zone ?? null;
  const ici = place(gobelin);
  const possibles = alliesDuDetournement(
    profil,
    autres.flatMap((l): { id: string; taille: ReturnType<typeof tailleDeLaLigne>; pv: number; distance: number | null }[] => {
      const la = place(l);
      // Sans plan : seulement un allié dans la même zone que lui (au contact du personnage comme lui).
      if (!ici || !la) return zoneDe(l) !== null && zoneDe(l) === zoneDe(gobelin) ? [{ id: l.id, taille: tailleDeLaLigne(etatsDe(l), fiches.get(l.entity_id!)?.size), pv: l.hp_current ?? 0, distance: null }] : [];
      return [{ id: l.id, taille: tailleDeLaLigne(etatsDe(l), fiches.get(l.entity_id!)?.size), pv: l.hp_current ?? 0, distance: distance(ici, la) }];
    })
  );
  const allies = possibles.flatMap((a) => lignes.filter((l) => l.id === a.id));
  return allies.length > 0 ? { gobelin, profil, combat, allies } : null;
}

/** V4-184 — le détournement joué : la réaction du PNJ dépensée, les deux places échangées sur le plan. */
export async function echangerPourLeDetournement(
  supabase: TypedClient,
  p: { gobelin: CombatParticipantRow; cible: CombatParticipantRow; combat: CombatRow; callerId: string }
): Promise<void> {
  await depenserReaction(supabase, p.gobelin, p.combat, p.callerId);
  const ici = p.gobelin.pos_x !== null && p.gobelin.pos_y !== null ? { x: Number(p.gobelin.pos_x), y: Number(p.gobelin.pos_y) } : null;
  const la = p.cible.pos_x !== null && p.cible.pos_y !== null ? { x: Number(p.cible.pos_x), y: Number(p.cible.pos_y) } : null;
  if (ici && la) {
    await updateCombatParticipant(supabase, p.gobelin.id, { position: la });
    await updateCombatParticipant(supabase, p.cible.id, { position: ici });
  }
}

