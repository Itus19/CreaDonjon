import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { gensDevantLui } from "@/src/core/rules/sceneLife";
import { quelquUnIci } from "@/src/core/economie/comptoir";
import type { InfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import { commerceCherche, enversDuCommerce, infoboxDuLieuDuVice, LIEU_DU_COMMERCE, lieuxDuVice, reponseSurLeVice, saitOuCEst } from "@/src/core/worldgen/lieuxDuVice";
import { seCacheIci } from "@/src/core/worldgen/enversEnVille";
import { INTERDIT } from "@/src/core/worldgen/vice";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { insertImportedBlocks } from "@/src/server/repos/worldExport";
import { discoverEntity, listDiscoveredEntityIds } from "@/src/server/services/discoveries";
import { createImportedEntities } from "@/src/server/services/entities";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { addRelation } from "@/src/server/services/relations";
import { lireLaVille, type VilleDuLieu } from "@/src/server/services/villeConnue";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-217 — « où trouver un tripot ? » : le personnage apprend le chemin d'une
 * fumerie, d'un tripot, d'une maison close ou d'une fosse de combat de la
 * ville. Un lieu ouvert, n'importe qui l'indique, et dans la rue on le trouve
 * seul ; un lieu que la loi interdit, seulement quelqu'un du milieu. Les lieux
 * que le wiki écrit passent d'abord ; sinon la page naît du tirage de la ville.
 *
 * Coût (docs/QUOTAS.md) : rien sans une telle question ; sinon la scène, les
 * relations `part_of`, les blocs de la ville et de ses lieux (quatre
 * lectures), les découvertes, et la première fois l'écriture d'une page.
 */
export async function repondreSurLeVice(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; callerId: string; entityId: string; text: string }
): Promise<{ facts: string[]; sceneARelire: boolean }> {
  const rien = { facts: [], sceneARelire: false };
  const commerce = commerceCherche(p.text);
  if (commerce === null) return rien;
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene || scene.activeCombatId || scene.voyage) return rien;
  const ville = await lireLaVille(supabase, { locationId: scene.locationId, edges: await listPartOfRelationsForWorld(supabase, p.worldId) });
  if (!ville) return rien;
  const dansLaRue = scene.locationId === ville.townId;
  if (!dansLaRue && !quelquUnIci(scene, p.entityId)) return rien;

  const type = LIEU_DU_COMMERCE[commerce]!;
  const interdit = ville.settlement.history_present?.vice?.laws[commerce] === INTERDIT;
  // V4-337 : où vit ce commerce interdit. La garde ferme les yeux : n'importe qui l'indique. Au for intérieur : personne n'en dit rien.
  const degre = enversDuCommerce(ville.settlement, commerce)?.degre;
  const deBouche = interdit && (degre === undefined || seCacheIci(degre));
  if (deBouche && !gensDevantLui(scene).some((o) => saitOuCEst(commerce, o))) {
    return { facts: [reponseSurLeVice({ commerce, lieu: null, interdit, dit: false })], sceneARelire: false };
  }

  const duWiki = ville.lieux.filter((l) => l.type === type);
  const aNaitre = lieuxDuVice(ville.settlement).filter((l) => l.commerce === commerce && !ville.lieux.some((w) => w.name === l.name));
  const connus = await listDiscoveredEntityIds(supabase, p.campaignId, p.callerId);
  const page = duWiki.find((l) => !connus.has(l.id));
  const neuf = page ? undefined : aNaitre[0];
  const statut = ville.settlement.history_present?.vice?.laws[commerce] ?? null;
  const dire = (name: string) => reponseSurLeVice({ commerce, lieu: { name, statut }, interdit, dit: true, ...(degre ? { degre } : {}) });

  if (neuf && (await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }))) {
    const id = await faireNaitreLeLieu(supabase, { worldId: p.worldId, userId: p.callerId, ville, name: neuf.name, infobox: infoboxDuLieuDuVice(neuf, ville.townName) });
    if (id) {
      await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.callerId, entityId: id, level: "mentioned" });
      return { facts: [dire(neuf.name)], sceneARelire: true };
    }
  }
  if (page) {
    await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.callerId, entityId: page.id, level: "mentioned" });
    return { facts: [dire(page.name)], sceneARelire: true };
  }
  const deja = duWiki[0];
  return { facts: [deja ? dire(deja.name) : reponseSurLeVice({ commerce, lieu: null, interdit, dit: true, ...(degre ? { degre } : {}) })], sceneARelire: false };
}

/** La page d'un lieu dont on vient d'apprendre le chemin : son infobox, et sa place dans la ville. `null` si elle ne peut pas naître. */
export async function faireNaitreLeLieu(supabase: TypedClient, p: { worldId: string; userId: string; ville: VilleDuLieu; name: string; infobox: InfoboxBlockData }): Promise<string | null> {
  const [cree] = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.userId, items: [{ entityKind: "location", name: p.name, aliases: [] }], freshWorld: false });
  if (!cree) return null;
  await insertImportedBlocks(supabase, [
    {
      entityId: cree.id,
      blockType: "infobox",
      display: defaultBlockDisplay("infobox", "Infobox") as unknown as Json,
      data: p.infobox as unknown as Json,
      displayOrder: 0,
      visibilityLevel: "public",
      createdBy: p.userId,
    },
  ]);
  const lien = await addRelation(supabase, { worldId: p.worldId, sourceEntityId: cree.id, targetEntityId: p.ville.townId, relationType: "part_of", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId });
  if (!lien.ok) console.error("Lieu sans place dans sa ville", cree.id, lien.reason);
  return cree.id;
}
