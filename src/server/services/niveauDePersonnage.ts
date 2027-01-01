import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/src/types/database";
import { lecteurDeCompetences } from "@/src/core/rules/competences";
import { niveauDePersonnage, sommeDesClasses } from "@/src/core/rules/niveauDePersonnage";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getRuntimeState } from "@/src/server/repos/runtimeState";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { competencesDuRuleset } from "@/src/server/services/competencesDuRuleset";
import { rulesetDeLaCampagne } from "@/src/server/services/memoireDesRegles";

const zClassLevels = z.object({ classes: z.array(z.object({ level: z.number().int().min(0) })) });

/** Le niveau d'une personne dont la fiche est déjà lue. */
export const niveauDe = (ctx: Pick<CharacterActionContext, "characterData" | "competences">): number => niveauDePersonnage(ctx.characterData.classes, ctx.competences);

/**
 * V5-50 — le même, sans lire la fiche entière ; 0 pour une entité qui n'en a
 * pas. Coût (docs/QUOTAS.md) : les blocs `character`, puis, pour qui n'a aucune
 * classe seulement, le catalogue (en mémoire cinq minutes) et son état.
 */
export async function niveauxDes(supabase: SupabaseClient<Database>, p: { campaignId: string; entityIds: readonly string[] }): Promise<Map<string, number>> {
  const blocs = await listBlocksByTypeForEntities(supabase, [...p.entityIds], "character");
  const sommes = new Map(blocs.map((b) => [b.entity_id, sommeDesClasses(zClassLevels.safeParse(b.data).data?.classes ?? [])] as const));
  const sansClasse = [...sommes].flatMap(([id, n]) => (n === 0 ? [id] : []));
  if (sansClasse.length === 0) return sommes;
  const rulesetId = await rulesetDeLaCampagne(supabase, p.campaignId);
  const catalogue = rulesetId ? await competencesDuRuleset(supabase, rulesetId) : null;
  if (!catalogue) return sommes;
  const niveaux = await Promise.all(
    sansClasse.map(async (id) => {
      const heures = zRuntimeState.safeParse((await getRuntimeState(supabase, id, p.campaignId))?.state).data?.practice?.hours ?? {};
      return [id, niveauDePersonnage([], { catalogue, lecteur: lecteurDeCompetences(catalogue, heures) })] as const;
    }),
  );
  return new Map([...sommes, ...niveaux]);
}
