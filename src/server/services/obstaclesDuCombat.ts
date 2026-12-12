import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { abriParLesObstacles, surTerrainDifficile, zObstacles, type Obstacle } from "@/src/core/rules/obstaclesDuCombat";
import { coverAcBonus } from "@/src/core/rules/planCover";
import type { CoverLevel } from "@/src/core/worldgen/spacePlan";
import type { Point } from "@/src/core/rules/geometry";
import { getCombatById, getCombatObstacles, setCombatObstacles, type CombatParticipantRow } from "@/src/server/repos/combats";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-161 (ADR 0167) — les obstacles du plan de combat, côté serveur : lus et
 * validés, écrits par le MJ d'un bloc, et l'abri qu'ils donnent à une cible.
 *
 * Coût (QUOTAS) : une lecture de la colonne `obstacles` par attaque dont
 * l'attaquant et la cible sont posés, et par pas compté ; l'écriture, une par
 * « Terminé ». `combats` est déjà publié en temps réel : aucun canal neuf.
 */

/** Les cases peintes du combat ; une liste illisible (donnée abîmée) se lit vide, et se dit dans les journaux du serveur. */
export async function lireObstacles(supabase: TypedClient, combatId: string): Promise<Obstacle[]> {
  const brut = await getCombatObstacles(supabase, combatId);
  const lu = zObstacles.safeParse(brut);
  if (!lu.success) {
    console.error("Obstacles du combat illisibles : le plan se lit sans obstacle", combatId, lu.error.issues[0]?.message);
    return [];
  }
  return lu.data;
}

export async function ecrireObstacles(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; obstacles: Obstacle[] },
): Promise<{ ok: true; count: number } | { ok: false; reason: "not_found" | "ended" }> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status === "ended") return { ok: false, reason: "ended" };
  await setCombatObstacles(supabase, params.combatId, params.obstacles as unknown as Json);
  return { ok: true, count: params.obstacles.length };
}

const posDe = (p: CombatParticipantRow): Point | null => (p.pos_x !== null && p.pos_y !== null ? { x: Number(p.pos_x), y: Number(p.pos_y) } : null);
const etatsDe = (p: CombatParticipantRow) => (Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []);

/**
 * L'abri du plan entre l'attaquant et la cible : les cases peintes, et les
 * autres créatures debout sur la ligne (abri partiel). `null` : l'un des deux
 * n'est pas posé, rien ne se mesure. Une créature à 0 PV ou À terre ne fait
 * pas écran.
 */
export function abriDuPlan(obstacles: readonly Obstacle[], lignes: readonly CombatParticipantRow[], attaquant: CombatParticipantRow, cible: CombatParticipantRow): { niveau: CoverLevel; bonus: number | null } | null {
  const de = posDe(attaquant);
  const vers = posDe(cible);
  if (!de || !vers) return null;
  const autres = lignes
    .filter((l) => l.id !== attaquant.id && l.id !== cible.id && (l.hp_current === null || l.hp_current > 0) && !etatsDe(l).includes("prone"))
    .flatMap((l) => {
      const p = posDe(l);
      return p ? [p] : [];
    });
  const niveau = abriParLesObstacles(obstacles, de, vers, autres);
  return { niveau, bonus: coverAcBonus(niveau) };
}

/** Le terrain difficile peint, pour le coût du pas (`coutDuPas`) ; `undefined` sans case difficile. */
export function terrainDifficilePeint(obstacles: readonly Obstacle[]): ((p: Point) => boolean) | undefined {
  return obstacles.some((o) => o.k === "difficult") ? (p) => surTerrainDifficile(obstacles, p) : undefined;
}
