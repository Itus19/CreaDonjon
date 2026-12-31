import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { manqueDesIntrigues, type Manque } from "@/src/core/intrigues/manque";
import { archetypesOfSheets } from "@/src/core/intrigues/pool";
import type { IntrigueState } from "@/src/core/intrigues/progress";
import { conditionDuPnj, type FicheDeCondition } from "@/src/core/rules/sceneLife";
import type { SceneState } from "@/src/core/rules/scene";
import { bonusDOffre, ligneRouge, psycheDeLaFiche } from "@/src/core/worldgen/condition";
import { zInfoboxBlockData, type InfoboxEntry } from "@/src/core/schemas/blocks/infobox";
import { zIntrigueBlockData } from "@/src/core/schemas/blocks/intrigue";
import { zPersonalityBlockData, type PersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zWorldviewBlockData, type WorldviewBlockData } from "@/src/core/schemas/blocks/worldview";
import { humeursIci, idsEnManque } from "@/src/server/services/consommateurs";
import { listBlocksByTypesForEntities, listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";

type TypedClient = SupabaseClient<Database>;

/** Les blocs d'une fiche qui disent la condition d'une personne : son caractère, ses convictions, son métier. */
export const BLOCS_DE_CONDITION = ["personality", "worldview", "infobox"];

/** V4-221 — ce que les fiches des présents disent de leur condition ; rien n'est lu ici. Un bloc illisible est tenu pour absent. */
export function fichesDeCondition(
  gens: readonly { entityId: string; age: number | null }[],
  blocs: readonly { entity_id: string; block_type: string; data: unknown }[],
  manque: ReadonlyMap<string, Manque>,
): FicheDeCondition[] {
  const personnalites = new Map<string, PersonalityBlockData>();
  const convictions = new Map<string, WorldviewBlockData>();
  const infoboxes = new Map<string, InfoboxEntry[]>();
  for (const b of blocs) {
    if (b.block_type === "personality") {
      const lu = zPersonalityBlockData.safeParse(b.data);
      if (lu.success) personnalites.set(b.entity_id, lu.data);
    } else if (b.block_type === "worldview") {
      const lu = zWorldviewBlockData.safeParse(b.data);
      if (lu.success) convictions.set(b.entity_id, lu.data);
    } else if (b.block_type === "infobox") {
      const lu = zInfoboxBlockData.safeParse(b.data);
      if (lu.success) infoboxes.set(b.entity_id, [...(infoboxes.get(b.entity_id) ?? []), ...lu.data.entries]);
    }
  }
  const archetypes = archetypesOfSheets(gens.map((g) => g.entityId), personnalites, infoboxes);
  return gens.map((g) => ({
    entityId: g.entityId,
    age: g.age,
    archetype: archetypes.get(g.entityId) ?? null,
    psyche: psycheDeLaFiche(personnalites.get(g.entityId) ?? null, convictions.get(g.entityId) ?? null),
    ...manque.get(g.entityId),
  }));
}

/**
 * V4-221 — le personnage offre de l'argent à un présent qui hésite : sa ligne
 * rouge refuse net, son manque ajoute au jet (de 0 à +5). `bonus` 0 hors d'une
 * ville connue. Coût, seulement quand la phrase offre de l'argent : les blocs
 * de sa fiche, et les intrigues du monde (qui a été ruiné).
 */
export async function offreFaceAuManque(supabase: TypedClient, p: { worldId: string; scene: SceneState | null; npcId: string }): Promise<{ kind: "ligne_rouge" } | { kind: "bonus"; bonus: number }> {
  const [blocs, rows] = await Promise.all([listBlocksByTypesForEntities(supabase, [p.npcId], BLOCS_DE_CONDITION), listBlocksOfTypeForWorld(supabase, p.worldId, ["intrigue"])]);
  const intrigues = rows.flatMap((r): IntrigueState[] => {
    const lu = zIntrigueBlockData.safeParse(r.data);
    return lu.success ? [lu.data] : [];
  });
  const [fiche] = fichesDeCondition([{ entityId: p.npcId, age: null }], blocs, manqueDesIntrigues(intrigues));
  if (!fiche) return { kind: "bonus", bonus: 0 };
  if (ligneRouge(fiche.psyche.lignes, "take_bribe")) return { kind: "ligne_rouge" };
  const { scene } = p;
  if (!scene?.life || scene.life.locationId !== scene.locationId) return { kind: "bonus", bonus: 0 };
  const enManque = idsEnManque(await humeursIci(supabase, { worldId: p.worldId, scene })).has(p.npcId);
  return { kind: "bonus", bonus: bonusDOffre(conditionDuPnj(scene.life, scene.time.day, { ...fiche, enManque }, scene.vies).condition) };
}
