import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { gensDuLieu, institutionDuPresent } from "@/src/core/rules/sceneLife";
import { INSTITUTIONS } from "@/src/core/worldgen/societe";
import { estCachee, nomDeLaPage } from "@/src/core/worldgen/societeEnVille";
import { getEntityById } from "@/src/server/repos/entities";
import { insertRelation, trouverLaPageDUneInstitution } from "@/src/server/repos/relations";
import { discoverEntity } from "@/src/server/services/discoveries";
import { promoteToEntity } from "@/src/server/services/promotion";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-39 (specs/histoire-du-monde.md §27) — une personne calculée qui devient
 * une page entre avec son institution : la page de la guilde ou de l'ordre est
 * celle que la ville a déjà, ou naît ici (une faction, `located_in` vers la
 * ville avec la clé de l'institution), et la personne en est `member_of`.
 *
 * Une institution qui se cache n'a ni page ni lien public (règle 5) : seul le
 * récit réservé au MJ la dit. Coût : rien pour qui n'est d'aucune institution ;
 * sinon une lecture, et trois écritures la première fois.
 */
export async function rattacherASonInstitution(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; callerId: string; scene: SceneState; entityId: string; seed: number }
): Promise<void> {
  const cityId = p.scene.life?.cityId;
  const occupant = gensDuLieu(p.scene).find((o) => o.seed === p.seed);
  const x = occupant && p.scene.life ? institutionDuPresent(p.scene.life, occupant) : null;
  if (!cityId || x === null || estCachee(x.key)) return;

  let page = await trouverLaPageDUneInstitution(supabase, { worldId: p.worldId, cityId, institution: x.key });
  if (page === null) {
    const ville = await getEntityById(supabase, cityId);
    if (!ville) return;
    const { usage } = INSTITUTIONS[x.key];
    const nee = await promoteToEntity(supabase, {
      worldId: p.worldId,
      createdBy: p.callerId,
      name: nomDeLaPage(x.key, ville.name),
      entityKind: "faction",
      visibilityLevel: "public",
      visibilityScopeId: null,
      blocks: [{ label: "Description", text: `${usage.charAt(0).toUpperCase()}${usage.slice(1)}.` }],
    });
    if (!nee.ok) return console.error("Page d'institution non créée", x.key, nee.reason);
    page = nee.entity.id;
    const lien = await insertRelation(supabase, { worldId: p.worldId, sourceEntityId: page, targetEntityId: cityId, relationType: "located_in", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.callerId, metadata: { institution: x.key } });
    if (!lien.ok) console.error("Institution sans lien à sa ville", x.key, lien.reason);
  }
  const membre = await insertRelation(supabase, { worldId: p.worldId, sourceEntityId: p.entityId, targetEntityId: page, relationType: "member_of", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.callerId });
  if (!membre.ok && membre.reason !== "duplicate") console.error("Appartenance non créée", x.key, membre.reason);
  await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.callerId, entityId: page, level: "known" });
}
