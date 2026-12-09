import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { pousserSurLePlan, zoneApresDeplacementForce, type SensDuDeplacement, type ZoneDeCombat } from "@/src/core/rules/deplacementForce";
import type { Point } from "@/src/core/rules/geometry";
import type { SceneState } from "@/src/core/rules/scene";
import { updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { planDeLaPiece } from "@/src/server/services/scenePlan";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-119 — le déplacement forcé (brique C11) écrit dans un combat solo : sur
 * le plan, la nouvelle place de la cible ; sans plan, la zone qu'elle prend
 * vis-à-vis du personnage (la boucle de tour la reporte dans la scène). La
 * bousculade (V4-68) et la botte Poussée passent toutes deux par ici ; le
 * calcul reste dans `deplacementForce.ts`. Rien ne provoque d'attaque
 * d'opportunité : la place est écrite directement, sans passer par le pas.
 *
 * Coût (docs/QUOTAS.md) : la pièce et son plan (lectures déjà faites par le
 * tour), une écriture de position si la cible bouge ; sans plan, aucune.
 */
export interface DeplacementForceEcrit {
  /** Les mètres parcourus ; 0 : un obstacle la retient. */
  metres: number;
  /** Sans plan, la zone de la cible après coup (vis-à-vis du personnage). */
  zone?: { entityId: string; zone: ZoneDeCombat };
}

const pos = (l: CombatParticipantRow): Point | null => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);

export async function deplacerDeForce(
  supabase: TypedClient,
  p: { scene: SceneState | null; lignes: readonly CombatParticipantRow[]; sourceId: string; cible: CombatParticipantRow; metres: number; sens: SensDuDeplacement }
): Promise<DeplacementForceEcrit> {
  const at: Record<string, Point> = {};
  for (const l of p.lignes) {
    const q = pos(l);
    if (q) at[l.id] = q;
  }
  if (p.scene && at[p.sourceId] && at[p.cible.id]) {
    const plan = (await planDeLaPiece(supabase, p.scene))?.plan ?? null;
    const r = plan ? pousserSurLePlan({ plan, at, sourceId: p.sourceId, cibleId: p.cible.id, metres: p.metres, sens: p.sens }) : null;
    if (r) {
      if (r.metres > 0) await updateCombatParticipant(supabase, p.cible.id, { position: r.point });
      return { metres: r.metres };
    }
  }
  const zone = p.scene?.present.find((x) => x.entityId === p.cible.entity_id)?.zone;
  const apres = zone === "engaged" || zone === "near" || zone === "far" ? zoneApresDeplacementForce(zone, p.metres, p.sens) : null;
  return { metres: p.metres, ...(apres && p.cible.entity_id ? { zone: { entityId: p.cible.entity_id, zone: apres } } : {}) };
}

/** « repoussé de 1,5 m », avec la virgule française. */
export const metresFr = (m: number) => `${String(m).replace(".", ",")} m`;
