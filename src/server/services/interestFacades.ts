import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { placeChain } from "@/src/core/entity-tree/placeChain";
import { applyFacades } from "@/src/core/psyche/facade";
import type { PersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { effectiveEquilibrium, normsRecord, zRegimeBlockData, type RegimeBlockData } from "@/src/core/worldgen/regime";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { getEntityById } from "@/src/server/repos/entities";
import { listPartOfRelationsForWorld, listRelationsForEntity } from "@/src/server/repos/relations";

type TypedClient = SupabaseClient<Database>;

/** Les liens qui disent où vit une personne : où elle travaille, où elle se trouve (comme le casting des intrigues). */
const PLACING = new Set(["works_at", "located_in"]);

/**
 * Le régime de la ville d'une personne : son premier lieu (`works_at`,
 * `located_in`), puis la chaîne `part_of` jusqu'au premier lieu qui porte un
 * bloc « Régime ». Lu sous la RLS de qui écrit : le régime est réservé au MJ,
 * une autre personne n'en trouve aucun.
 */
async function regimeOfPerson(supabase: TypedClient, entityId: string): Promise<RegimeBlockData | null> {
  const [entity, relations] = await Promise.all([getEntityById(supabase, entityId), listRelationsForEntity(supabase, entityId)]);
  if (!entity) return null;
  const lieu = relations.find((r) => r.direction === "out" && PLACING.has(r.relation_type))?.other.id;
  if (!lieu) return null;
  const chain = placeChain(lieu, await listPartOfRelationsForWorld(supabase, entity.world_id));
  const blocs = await listBlocksByTypesForEntities(supabase, chain, ["regime"]);
  for (const id of chain) {
    const bloc = blocs.find((b) => b.entity_id === id);
    if (!bloc) continue;
    const parsed = zRegimeBlockData.safeParse(bloc.data);
    if (parsed.success) return parsed.data;
    console.error("Bloc Régime illisible, façades calculées sans norme", id, parsed.error.issues);
    return null;
  }
  return null;
}

/**
 * V3.2-40 — À l'enregistrement d'un bloc `personality`, le moteur recalcule
 * ce que la personne montre de ses centres d'intérêt (specs/vie-du-monde.md
 * §10.3) : jamais ce que le client envoie. L'emprise retenue est celle de
 * l'équilibre (un choc passager ne change pas une façade de toute une vie).
 * Sans ville à régime lisible, on montre ce qu'on vit.
 *
 * Coût (`docs/QUOTAS.md`) : rien sans intérêt ; sinon quatre lectures, à
 * l'enregistrement d'une fiche seulement.
 */
export async function withInterestFacades(supabase: TypedClient, entityId: string, data: PersonalityBlockData): Promise<PersonalityBlockData> {
  if (data.interests.length === 0) return data;
  const regime = await regimeOfPerson(supabase, entityId);
  const pole = (key: string) => data.poles.find((p) => p.key === key)?.value ?? 0;
  const interests = applyFacades(
    {
      seed: deriveSeed(0, entityId),
      interests: data.interests,
      frankness: pole("frankness_concealment"),
      authority: pole("authority_independence"),
      impulse: pole("impulse_prudence"),
    },
    regime ? { norms: normsRecord(regime), grip: effectiveEquilibrium(regime).grip } : null
  );
  return { ...data, interests };
}
