import "server-only";
import { ref } from "@/src/core/plume/fait";
import { dire } from "@/src/server/services/recueilDesFaits";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { axesHerites, fusionnerHeritage, heritiersPossibles, relationDHeritage, type LienDHeritage } from "@/src/core/rules/heritage";
import { TRAITS_TRANSMIS } from "@/src/core/worldgen/traits";
import { zInventoryBlockData, type InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { listBlocksByTypeForEntities, listBlocksForEntity } from "@/src/server/repos/blocks";
import { getEntityById } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { listAllAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { insertRelation, listRelationsForEntity } from "@/src/server/repos/relations";
import { createBlock, updateBlockContent } from "@/src/server/services/blocks";
import { transmettreLesPossessions } from "@/src/server/services/heritageDesBiens";
import { discoverEntity } from "@/src/server/services/discoveries";
import { addAttitudeEvent } from "@/src/server/services/psyche";
import { airsDeFamille, poserLesTraitsDeFamille } from "@/src/server/services/traitsDeFamille";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";

type TypedClient = SupabaseClient<Database>;

const LIEN_LIBELLE: Record<LienDHeritage, string> = { enfant: "son enfant", fratrie: "son frère ou sa sœur", apprenti: "son apprenti·e" };

/**
 * ADR 0130 (2c) — Qui peut hériter du défunt : ses enfants, frères et sœurs
 * et apprentis du wiki, vivants. Sert l'écran de fin et la relève (qui
 * revérifie le choix). Coût : ses relations (deux requêtes), l'état de
 * chaque parent.
 */
export async function listerHeritiers(supabase: TypedClient, params: { campaignId: string; defuntId: string }): Promise<{ id: string; nom: string; lien: LienDHeritage }[]> {
  const relations = await listRelationsForEntity(supabase, params.defuntId);
  const lies = heritiersPossibles({ relations: relations.map((r) => ({ type: r.relation_type, direction: r.direction, autre: r.other.id })), morts: new Set() });
  if (lies.length === 0) return [];
  const etats = await Promise.all(lies.map(async (h) => [h.id, await getEntityRuntimeState(supabase, h.id, params.campaignId)] as const));
  const morts = new Set(etats.filter(([, e]) => e.death_saves.fail >= 3).map(([id]) => id));
  const noms = new Map(relations.map((r) => [r.other.id, r.other.name]));
  return lies.filter((h) => !morts.has(h.id)).map((h) => ({ ...h, nom: noms.get(h.id) ?? "" }));
}

/**
 * ADR 0130 (2c) — À l'ouverture d'un héritage : le lien écrit (héritier
 * créé), tout ce qui reste au défunt remis à l'héritier (l'ardoise a suivi
 * dans la scène), la moitié de ce que chaque PNJ pensait du défunt, et le
 * défunt connu de l'héritier. Rend les faits que la narration d'ouverture
 * reçoit. Un pas qui échoue se dit au journal du serveur sans arrêter les
 * autres : l'héritier entre en jeu de toute façon.
 *
 * Coût : une fois par héritage. Les deux inventaires, une écriture de
 * chacun, les attitudes envers le défunt (une lecture, puis un souvenir par
 * PNJ qui avait un avis), une découverte. Pour un enfant, ses traits de
 * famille : une dizaine de lectures, une écriture (V4-33).
 */
export async function recevoirHeritage(
  supabase: TypedClient,
  params: { worldId: string; campaignId: string; userId: string; defuntId: string; heritierId: string; lien: LienDHeritage | null; /** V3.2-158 : les mois passés depuis la mort ; les sentiments s'estompent d'autant. */ mois?: number }
): Promise<string[]> {
  const defunt = await getEntityById(supabase, params.defuntId);
  const nom = defunt?.name ?? "le défunt";
  const faits: string[] = [];
  const cible = ref(params.defuntId, nom);

  if (params.lien) {
    const lien = await insertRelation(supabase, {
      worldId: params.worldId,
      sourceEntityId: params.defuntId,
      targetEntityId: params.heritierId,
      relationType: relationDHeritage(params.lien),
      visibilityLevel: "public",
      visibilityScopeId: null,
      createdBy: params.userId,
    });
    if (!lien.ok && lien.reason !== "duplicate") console.error("Héritage : lien non écrit", params.defuntId, params.heritierId, lien.reason);
    faits.push(dire({ sorte: "heritier_parent", cible, moyen: { cle: params.lien, nom: LIEN_LIBELLE[params.lien] } }));
  } else {
    faits.push(dire({ sorte: "heritier_simple", cible }));
  }

  // V4-33 : l'enfant du personnage lui ressemble, là où la page qu'a écrite la personne qui joue ne dit rien.
  if (params.lien === "enfant") {
    const scene = await getSceneState(supabase, params.campaignId);
    await poserLesTraitsDeFamille(supabase, { worldId: params.worldId, scene, ids: [params.heritierId], traits: TRAITS_TRANSMIS, callerId: params.userId });
    const airs = await airsDeFamille(supabase, { worldId: params.worldId, entityId: params.heritierId, connus: async () => new Set([params.defuntId]) });
    faits.push(...airs.map((air) => dire({ sorte: "air_de_famille", texte: air })));
  }

  const objets = await transmettreLesBiens(supabase, params);
  if (objets !== null) faits.push(dire({ sorte: "biens_recus", cible, mesures: { quantite: objets } }));

  // V4-294 : ses murs, sa terre, ses parts, selon la coutume du lieu ; un nouveau venu n'en reçoit rien.
  if (params.lien) {
    const parents = await listerHeritiers(supabase, params);
    faits.push(...(await transmettreLesPossessions(supabase, { ...params, enfants: parents.filter((h) => h.lien === "enfant").map((h) => h.id) })));
  }

  const avis = await listAllAttitudesTowardTarget(supabase, { campaignId: params.campaignId, targetEntityId: params.defuntId });
  for (const a of avis) {
    if (a.source_entity_id === params.heritierId) continue;
    const deltas = axesHerites((a.axes ?? {}) as Record<string, unknown>, params.mois ?? 0);
    if (Object.keys(deltas).length === 0) continue;
    const r = await addAttitudeEvent(supabase, { sourceEntityId: a.source_entity_id, targetEntityId: params.heritierId, summary: `Pense de l'héritage de ${nom} la moitié de ce qu'il ou elle pensait du défunt${params.mois ? ", estompée par les années" : ""}.`, deltas, occurredAtIngame: null, origin: "system" });
    if (!r.ok) console.error("Héritage : sentiment non transmis", a.source_entity_id, r.reason);
  }

  await discoverEntity(supabase, { campaignId: params.campaignId, userId: params.userId, entityId: params.defuntId, level: "known" });
  return faits;
}

/** Les biens : rend le nombre d'objets transmis, ou `null` si le défunt n'avait pas d'inventaire lisible. */
async function transmettreLesBiens(supabase: TypedClient, params: { defuntId: string; heritierId: string; userId: string }): Promise<number | null> {
  const blocs = await listBlocksByTypeForEntities(supabase, [params.defuntId, params.heritierId], "inventory");
  const blocDefunt = blocs.find((b) => b.entity_id === params.defuntId);
  const lu = blocDefunt ? zInventoryBlockData.safeParse(blocDefunt.data) : null;
  if (!blocDefunt || !lu?.success) return null;

  let blocHeritier = blocs.find((b) => b.entity_id === params.heritierId);
  if (!blocHeritier) {
    const cree = await createBlock(supabase, { entityId: params.heritierId, blockType: "inventory", label: "Inventaire", visibilityLevel: "public", visibilityScopeId: null, createdBy: params.userId });
    if (!cree.ok) {
      console.error("Héritage : inventaire de l'héritier impossible à créer", params.heritierId, cree.reason);
      return null;
    }
    blocHeritier = (await listBlocksForEntity(supabase, params.heritierId)).find((b) => b.id === cree.block.id);
    if (!blocHeritier) return null;
  }
  const actuel = zInventoryBlockData.safeParse(blocHeritier.data);
  const depart: InventoryBlockData = actuel.success ? actuel.data : { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
  const fusion = fusionnerHeritage(depart, lu.data);

  // L'héritier d'abord : un échec ici laisse les biens au défunt, jamais perdus entre les deux.
  const versHeritier = await updateBlockContent(supabase, { id: blocHeritier.id, expectedVersion: blocHeritier.version, display: blocHeritier.display, data: fusion.heritier, visibilityLevel: blocHeritier.visibility_level, visibilityScopeId: blocHeritier.visibility_scope_id, changedBy: params.userId });
  if (!versHeritier.ok) {
    console.error("Héritage : biens non remis", params.heritierId, versHeritier.reason);
    return null;
  }
  const videDefunt = await updateBlockContent(supabase, { id: blocDefunt.id, expectedVersion: blocDefunt.version, display: blocDefunt.display, data: fusion.defunt, visibilityLevel: blocDefunt.visibility_level, visibilityScopeId: blocDefunt.visibility_scope_id, changedBy: params.userId });
  if (!videDefunt.ok) console.error("Héritage : l'inventaire du défunt n'a pas pu être vidé", params.defuntId, videDefunt.reason);
  return fusion.objets;
}

