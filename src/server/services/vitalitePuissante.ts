import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { CHOIX_INCANTATION_PUISSANTE, IMPACTS_BENIS_AMELIORES, ONCE_SORT_MINEUR_BLESSANT, sortMineurDeClerc } from "@/src/core/rules/clerc";
import { clesDesAptitudes } from "@/src/core/rules/sheet";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { daterPourLeTour } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-171 — Incantation puissante améliorée (Clerc 14) : « lorsque vous lancez
 * un sort mineur de Clerc et infligez des dégâts à une créature par son biais »,
 * deux fois le mod. de Sagesse en PV temporaires, à soi ou à une créature à
 * 18 m. Après un tel sort qui a blessé, l'usage se date pour le tour : la carte
 * de l'aptitude (activation `potent-vitality`, nombre `turn.cantrip_damage`)
 * ne s'ouvre qu'alors. Le solo l'active ensuite de lui-même (`soloSpells.ts`).
 *
 * Rend `true` si l'usage a été daté. Coût : rien sans l'aptitude, l'option ou
 * des dégâts ; sinon une écriture de la ligne du lanceur.
 */
export async function daterSortMineurBlessant(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerIsGm: boolean; sort: { level?: number; lists?: readonly string[] } | null; degats: number },
): Promise<boolean> {
  const cles = clesDesAptitudes(p.ctx.sheet.features);
  if (p.degats <= 0 || !sortMineurDeClerc(p.sort) || !cles.includes(IMPACTS_BENIS_AMELIORES) || !cles.includes(CHOIX_INCANTATION_PUISSANTE)) return false;
  await daterPourLeTour(supabase, { campaignId: p.campaignId, actor: { entityId: p.ctx.entityId }, cles: [ONCE_SORT_MINEUR_BLESSANT], callerIsGm: p.callerIsGm });
  return true;
}
