import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { getEntityById } from "@/src/server/repos/entities";
import { getCampaignCharacters } from "@/src/server/services/campaigns";
import { listEtatsASource } from "@/src/server/services/definitionsDEtats";
import { getActiveCombatForCampaign, getCombatDetail, listCombatsForCampaign, listConditionNames } from "@/src/server/services/combats";
import { listMonstersForInitiative } from "@/src/server/services/encounters";

type TypedClient = SupabaseClient<Database>;

/**
 * Tout ce que l'outil Initiative lit pour s'afficher (une vague, puis les
 * fiches des PJ) : la page « Initiative » et, avec V4-165, la vue « Bataille »
 * du jeu à distance partent de la même lecture.
 *
 * `seulementSiCombatActif` : le jeu à distance n'a besoin de l'outil que s'il y a un combat
 * à montrer ; sans combat actif, une seule lecture légère (le combat actif) et `null`, au
 * lieu de la liste des monstres et de celle des états (docs/QUOTAS.md Q4).
 */
export async function loadInitiativeScreen(
  supabase: TypedClient,
  params: { campaignId: string; rulesetId: string; locale: Locale; seulementSiCombatActif?: boolean }
) {
  const { campaignId, rulesetId, locale } = params;
  const active = params.seulementSiCombatActif ? await getActiveCombatForCampaign(supabase, campaignId) : undefined;
  if (params.seulementSiCombatActif && !active) return null;

  const [activeLu, combats, characters, monsters, conditions, etatsASource] = await Promise.all([
    active !== undefined ? Promise.resolve(active) : getActiveCombatForCampaign(supabase, campaignId),
    listCombatsForCampaign(supabase, campaignId),
    getCampaignCharacters(supabase, campaignId),
    listMonstersForInitiative(supabase, rulesetId, locale),
    listConditionNames(supabase, rulesetId, locale),
    listEtatsASource(supabase, rulesetId),
  ]);

  const pcs = characters.filter((c) => c.is_pc);
  const entities = await Promise.all(pcs.map((c) => getEntityById(supabase, c.entity_id)));
  const pcOptions = entities.filter((e): e is NonNullable<typeof e> => e !== null).map((e) => ({ id: e.id, name: e.name }));
  const activeCombat = activeLu ? await getCombatDetail(supabase, activeLu.id) : null;

  return { activeCombat, combats, pcOptions, monsters, conditions, etatsASource };
}
