import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Skill } from "@/src/core/rules/abilities";
import { lecteurDeCompetences, saitReconnaitre } from "@/src/core/rules/competences";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import { getRuntimeState } from "@/src/server/repos/runtimeState";
import { competencesDuRuleset } from "@/src/server/services/competencesDuRuleset";
import { rulesetDeLaCampagne } from "@/src/server/services/memoireDesRegles";

/**
 * V5-46 — ce savoir est-il assez poussé pour dire les défenses d'une créature
 * (§2.6, palier 5) ? Faux dans un jeu à classes. Coût : le catalogue, en
 * mémoire cinq minutes, puis une lecture de l'état du personnage.
 */
export async function reconnaitUneCreature(supabase: SupabaseClient<Database>, p: { campaignId: string; entityId: string; skill: Skill }): Promise<boolean> {
  const rulesetId = await rulesetDeLaCampagne(supabase, p.campaignId);
  const catalogue = rulesetId ? await competencesDuRuleset(supabase, rulesetId) : null;
  if (!catalogue) return false;
  const heures = zRuntimeState.safeParse((await getRuntimeState(supabase, p.entityId, p.campaignId))?.state).data?.practice?.hours ?? {};
  return saitReconnaitre(lecteurDeCompetences(catalogue, heures).test(p.skill));
}
