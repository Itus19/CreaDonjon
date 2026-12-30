import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { PartOfEdge } from "@/src/core/entity-tree/build-tree";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import { infoboxDuLieuOrdinaire, lieuxQuiManquent } from "@/src/core/worldgen/lieuxOrdinaires";
import { insertImportedBlocks, insertImportedRelations } from "@/src/server/repos/worldExport";
import { createImportedEntities } from "@/src/server/services/entities";
import { isWorldAdmin } from "@/src/server/services/permissions";
import type { VilleDuLieu } from "@/src/server/services/villeConnue";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-363 — les auberges, tavernes, marché, temple et chapelles, ateliers et casernes qui
 * manquent à une ville née de la carte naissent quand le personnage y arrive :
 * une page chacun, son infobox lisible et sa place dans la ville. Ce sont des
 * faits du monde : « Annuler ce tour » ne les retire pas. Rend les arêtes
 * `part_of` de ces lieux, vide quand rien ne manque.
 *
 * Coût (docs/QUOTAS.md) : rien quand rien ne manque (la ville est déjà lue par
 * l'appelant) ; une fois par ville, le droit de MJ, les slugs du monde, une
 * vérification par page, puis trois insertions groupées et une révision par
 * page (de une page au hameau à dix-sept dans une capitale à quatre fois).
 */
export async function faireNaitreLesLieuxDeLaVille(supabase: TypedClient, p: { worldId: string; userId: string; ville: Pick<VilleDuLieu, "townId" | "townName" | "settlement" | "lieux"> }): Promise<PartOfEdge[]> {
  const { ville } = p;
  const lieux = lieuxQuiManquent(ville.settlement, ville.lieux);
  if (lieux.length === 0 || !(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.userId }))) return [];
  const pages = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.userId, items: lieux.map((l) => ({ entityKind: "location", name: l.name, aliases: [] })), freshWorld: false });
  const parNom = new Map(lieux.map((l) => [l.name, l]));
  await insertImportedBlocks(
    supabase,
    pages.flatMap((page) => {
      const lieu = parNom.get(page.name);
      if (!lieu) return [];
      return [
        {
          entityId: page.id,
          blockType: "infobox",
          display: defaultBlockDisplay("infobox", "Infobox") as unknown as Json,
          data: infoboxDuLieuOrdinaire(lieu, ville.townName) as unknown as Json,
          displayOrder: 0,
          visibilityLevel: "public",
          createdBy: p.userId,
        },
      ];
    })
  );
  await insertImportedRelations(
    supabase,
    pages.map((page) => ({ worldId: p.worldId, sourceEntityId: page.id, targetEntityId: ville.townId, relationType: "part_of", visibilityLevel: "public", createdBy: p.userId }))
  );
  return pages.map((page) => ({ source_entity_id: page.id, target_entity_id: ville.townId }));
}
