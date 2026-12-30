import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { gensDuLieu, institutionDuPresent } from "@/src/core/rules/sceneLife";
import { CATALOGUE_DES_CORPS } from "@/src/core/worldgen/corps";
import { cleDuCorps, corpsDeLInstitution, nomDuCorpsPresent, type CorpsPresent } from "@/src/core/worldgen/diplomatieEnVille";
import { INSTITUTIONS } from "@/src/core/worldgen/societe";
import { estCachee, nomDeLaPage } from "@/src/core/worldgen/societeEnVille";
import { getEntityById } from "@/src/server/repos/entities";
import { insertRelation, trouverLaPageDUnCorps, trouverLaPageDUneInstitution } from "@/src/server/repos/relations";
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
 *
 * V4-279 : quand l'institution est la maison d'un corps de plusieurs villes
 * (une Église, un ordre, une ligue de guildes), le corps a sa page lui aussi, la
 * même partout, et l'institution en est `member_of` : ce qu'on y gagne de
 * renom vaut dans toutes ses villes. Une lecture de plus, trois écritures la première fois.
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
  const corps = corpsDeLInstitution(p.scene.life?.settlement.history_present?.diplomacy, x.key);
  if (corps) await rattacherAuCorps(supabase, { ...p, institutionId: page, corps });
  const membre = await insertRelation(supabase, { worldId: p.worldId, sourceEntityId: p.entityId, targetEntityId: page, relationType: "member_of", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.callerId });
  if (!membre.ok && membre.reason !== "duplicate") console.error("Appartenance non créée", x.key, membre.reason);
  await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.callerId, entityId: page, level: "known" });
}

/** La page du corps, née à la première de ses maisons que le personnage découvre, et l'institution d'ici qui en est membre. */
async function rattacherAuCorps(supabase: TypedClient, p: { worldId: string; campaignId: string; callerId: string; institutionId: string; corps: CorpsPresent }): Promise<void> {
  const cle = cleDuCorps(p.corps);
  let page = await trouverLaPageDUnCorps(supabase, { worldId: p.worldId, corps: cle });
  if (page === null) {
    const { fait } = CATALOGUE_DES_CORPS[p.corps.body];
    const nee = await promoteToEntity(supabase, {
      worldId: p.worldId,
      createdBy: p.callerId,
      name: nomDuCorpsPresent(p.corps),
      entityKind: "faction",
      visibilityLevel: "public",
      visibilityScopeId: null,
      blocks: [{ label: "Description", text: `${fait.charAt(0).toUpperCase()}${fait.slice(1)}. Son siège est à ${p.corps.seat.name}, depuis l'an ${p.corps.since}.` }],
    });
    if (!nee.ok) return console.error("Page d'un corps non créée", cle, nee.reason);
    page = nee.entity.id;
  }
  const lien = await insertRelation(supabase, { worldId: p.worldId, sourceEntityId: p.institutionId, targetEntityId: page, relationType: "member_of", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.callerId, metadata: { corps: cle } });
  if (!lien.ok && lien.reason !== "duplicate") return console.error("Institution sans lien à son corps", cle, lien.reason);
  await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.callerId, entityId: page, level: "known" });
}
