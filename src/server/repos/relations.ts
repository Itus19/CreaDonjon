import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { PartOfEdge } from "@/src/core/entity-tree/build-tree";
import { FAMILY_RELATION_TYPES, type FamilyRelationType } from "@/src/core/genealogy/buildFamilyTree";

type TypedClient = SupabaseClient<Database>;

export async function listPartOfRelationsForWorld(
  supabase: TypedClient,
  worldId: string
): Promise<PartOfEdge[]> {
  const { data, error } = await supabase
    .from("relations")
    .select("source_entity_id, target_entity_id")
    .eq("world_id", worldId)
    .eq("relation_type", "part_of");
  if (error) throw new Error(error.message);
  return data;
}

export interface FamilyRelationRow {
  id: string;
  source_entity_id: string;
  target_entity_id: string;
  relation_type: FamilyRelationType;
  visibility_level: string;
  visibility_scope_id: string | null;
  created_by: string | null;
}

/** Toutes les relations "famille" du monde (V2-H3, bloc genealogy) — un seul aller-retour, la construction de l'arbre se fait ensuite en memoire (src/core/genealogy). */
export async function listFamilyRelationsForWorld(
  supabase: TypedClient,
  worldId: string
): Promise<FamilyRelationRow[]> {
  const { data, error } = await supabase
    .from("relations")
    .select("id, source_entity_id, target_entity_id, relation_type, visibility_level, visibility_scope_id, created_by")
    .eq("world_id", worldId)
    .in("relation_type", FAMILY_RELATION_TYPES);
  if (error) throw new Error(error.message);
  return data as FamilyRelationRow[];
}

/** Meme forme que `listFamilyRelationsForWorld`, sans filtre de type — V2-H1 phase 5, bloc `relations_graph` : tout type de relation peut apparaitre dans le graphe, pas seulement la famille. */
export async function listAllRelationsForWorld(supabase: TypedClient, worldId: string): Promise<FamilyRelationRow[]> {
  const { data, error } = await supabase
    .from("relations")
    .select("id, source_entity_id, target_entity_id, relation_type, visibility_level, visibility_scope_id, created_by")
    .eq("world_id", worldId);
  if (error) throw new Error(error.message);
  return data as FamilyRelationRow[];
}

export interface OtherEntityRef {
  id: string;
  name: string;
  slug: string;
  entity_kind: string;
  /** V2, retour utilisateur point 2 — pour que publicShare.ts puisse retirer une relation qui pointe vers une fiche masquee. */
  is_public: boolean;
}

export interface RelationRow {
  id: string;
  relation_type: string;
  visibility_level: string;
  visibility_scope_id: string | null;
  created_by: string | null;
  direction: "out" | "in";
  other: OtherEntityRef;
}

/** Les deux sens (SCHEMA.md §8) : une relation stockee une fois, navigable des deux entites. */
export async function listRelationsForEntity(
  supabase: TypedClient,
  entityId: string
): Promise<RelationRow[]> {
  const [{ data: outgoing, error: outError }, { data: incoming, error: inError }] = await Promise.all([
    supabase
      .from("relations")
      .select(
        "id, relation_type, visibility_level, visibility_scope_id, created_by, other:target_entity_id(id, name, slug, entity_kind, is_public)"
      )
      .eq("source_entity_id", entityId),
    supabase
      .from("relations")
      .select(
        "id, relation_type, visibility_level, visibility_scope_id, created_by, other:source_entity_id(id, name, slug, entity_kind, is_public)"
      )
      .eq("target_entity_id", entityId),
  ]);
  if (outError) throw new Error(outError.message);
  if (inError) throw new Error(inError.message);

  return [
    ...outgoing.map((r) => ({ ...r, direction: "out" as const, other: r.other as unknown as OtherEntityRef })),
    ...incoming.map((r) => ({ ...r, direction: "in" as const, other: r.other as unknown as OtherEntityRef })),
  ];
}

export type InsertRelationResult = { ok: true } | { ok: false; reason: "duplicate" | "cycle" };

/**
 * `23505` (contrainte d'unicite sur source/cible/type) et `P0001` (le
 * declencheur anti-cycle de parent_of/part_of, genealogy_relations.sql) sont
 * deux refus attendus, pas des pannes — un clic sur "+ Ajouter une relation"
 * avec la selection par defaut (premiere entite, premier type) tombe
 * facilement sur l'un des deux. Toute autre erreur Postgres reste une
 * exception non rattrapee.
 */
export async function insertRelation(
  supabase: TypedClient,
  params: {
    worldId: string;
    sourceEntityId: string;
    targetEntityId: string;
    relationType: string;
    visibilityLevel: string;
    visibilityScopeId: string | null;
    createdBy: string;
    /** V3.2-45 — `{ seed }` pour un `works_at` né d'une personne calculée. */
    metadata?: Json;
  }
): Promise<InsertRelationResult> {
  const { error } = await supabase.from("relations").insert({
    ...(params.metadata !== undefined ? { metadata: params.metadata } : {}),
    world_id: params.worldId,
    source_entity_id: params.sourceEntityId,
    target_entity_id: params.targetEntityId,
    relation_type: params.relationType,
    visibility_level: params.visibilityLevel,
    visibility_scope_id: params.visibilityScopeId,
    created_by: params.createdBy,
  });
  if (!error) return { ok: true };
  if (error.code === "23505") return { ok: false, reason: "duplicate" };
  if (error.code === "P0001") return { ok: false, reason: "cycle" };
  throw new Error(error.message);
}

export async function deleteRelation(supabase: TypedClient, id: string): Promise<void> {
  const { error } = await supabase.from("relations").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/** V2-H1 phase 5 : « masquer un lien » dans `relations_graph` change la visibilite de la relation elle-meme — reutilise la barriere existante, jamais un second systeme de masquage. */
export async function updateRelationVisibility(
  supabase: TypedClient,
  id: string,
  params: { visibilityLevel: string; visibilityScopeId: string | null }
): Promise<void> {
  const { error } = await supabase
    .from("relations")
    .update({ visibility_level: params.visibilityLevel, visibility_scope_id: params.visibilityScopeId })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

/**
 * V3.2-30/31 — Les entités reliées à un lieu par `works_at` (personne → lieu),
 * dans l'ordre de création : la première tient la place du responsable
 * (l'aubergiste), les suivantes celles du personnel. La RLS borne déjà ce
 * que la personne qui joue peut lire.
 */
export async function listWorksAtForPlace(supabase: TypedClient, worldId: string, placeId: string): Promise<{ entityId: string; metadata: Json }[]> {
  const { data, error } = await supabase
    .from("relations")
    .select("source_entity_id, metadata")
    .eq("world_id", worldId)
    .eq("relation_type", "works_at")
    .eq("target_entity_id", placeId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data.map((r) => ({ entityId: r.source_entity_id, metadata: r.metadata }));
}

/**
 * V3.2-38 — Les liens « personne → lieu » du monde (`located_in`, `works_at`) :
 * qui vit ou travaille où, pour ranger les personnages du wiki par ville.
 */
export async function listPlaceLinksForWorld(supabase: TypedClient, worldId: string): Promise<{ source_entity_id: string; target_entity_id: string }[]> {
  const { data, error } = await supabase
    .from("relations")
    .select("source_entity_id, target_entity_id")
    .eq("world_id", worldId)
    .in("relation_type", ["located_in", "works_at"]);
  if (error) throw new Error(error.message);
  return data;
}

/**
 * V3.2-109 — Les notables d'une ville devenus pages : leur lien `located_in`
 * vers la ville porte l'identifiant du notable (`metadata.notable`). Rend
 * notable → entité.
 */
export async function listNotablePagesForCity(supabase: TypedClient, worldId: string, cityId: string): Promise<Map<string, string>> {
  const { data, error } = await supabase
    .from("relations")
    .select("source_entity_id, metadata")
    .eq("world_id", worldId)
    .eq("relation_type", "located_in")
    .eq("target_entity_id", cityId)
    .not("metadata->notable", "is", null);
  if (error) throw new Error(error.message);
  const out = new Map<string, string>();
  for (const r of data) {
    const notable = (r.metadata as { notable?: unknown } | null)?.notable;
    if (typeof notable === "string") out.set(notable, r.source_entity_id);
  }
  return out;
}

/** V4-39 — la page d'une institution de cette ville : la plus ancienne dont le lien `located_in` porte sa clé (`metadata.institution`) ; `null` : pas encore née. */
export async function trouverLaPageDUneInstitution(supabase: TypedClient, params: { worldId: string; cityId: string; institution: string }): Promise<string | null> {
  const { data, error } = await supabase
    .from("relations")
    .select("source_entity_id")
    .eq("world_id", params.worldId)
    .eq("relation_type", "located_in")
    .eq("target_entity_id", params.cityId)
    .eq("metadata->>institution", params.institution)
    .order("created_at")
    .limit(1);
  if (error) throw new Error(error.message);
  return data[0]?.source_entity_id ?? null;
}

/** V4-279 — la page d'un corps de plusieurs villes, par la maison qui en est déjà membre où que ce soit dans le monde ; `null` : il n'en a pas encore. */
export async function trouverLaPageDUnCorps(supabase: TypedClient, params: { worldId: string; corps: string }): Promise<string | null> {
  const { data, error } = await supabase
    .from("relations")
    .select("target_entity_id")
    .eq("world_id", params.worldId)
    .eq("relation_type", "member_of")
    .eq("metadata->>corps", params.corps)
    .order("created_at")
    .limit(1);
  if (error) throw new Error(error.message);
  return data[0]?.target_entity_id ?? null;
}

/** V3.2-158 — les relations d'un type dont la source est l'une de ces fiches (une ville prise change de `part_of`). */
export async function listRelationsOfTypeFromSources(
  supabase: TypedClient,
  params: { worldId: string; relationType: string; sourceIds: string[] }
): Promise<{ id: string; source_entity_id: string; target_entity_id: string; visibility_level: string }[]> {
  if (params.sourceIds.length === 0) return [];
  const { data, error } = await supabase
    .from("relations")
    .select("id, source_entity_id, target_entity_id, visibility_level")
    .eq("world_id", params.worldId)
    .eq("relation_type", params.relationType)
    .in("source_entity_id", params.sourceIds);
  if (error) throw new Error(error.message);
  return data;
}

/** Les liens de plusieurs types qui partent de ces entités, en une lecture (V4-115 : antre, lieux parents). */
export async function listRelationsOfTypesFromSources(
  supabase: TypedClient,
  params: { worldId: string; relationTypes: string[]; sourceIds: string[] }
): Promise<{ source_entity_id: string; target_entity_id: string; relation_type: string }[]> {
  if (params.sourceIds.length === 0 || params.relationTypes.length === 0) return [];
  const { data, error } = await supabase
    .from("relations")
    .select("source_entity_id, target_entity_id, relation_type")
    .eq("world_id", params.worldId)
    .in("relation_type", params.relationTypes)
    .in("source_entity_id", params.sourceIds);
  if (error) throw new Error(error.message);
  return data;
}

/** V4-220 — les liens de plusieurs types qui mènent à ces entités, en une lecture (qui mène ou sert les États de la carte). */
export async function listRelationsOfTypesToTargets(
  supabase: TypedClient,
  params: { worldId: string; relationTypes: string[]; targetIds: string[] }
): Promise<{ source_entity_id: string; target_entity_id: string; relation_type: string }[]> {
  if (params.targetIds.length === 0 || params.relationTypes.length === 0) return [];
  const { data, error } = await supabase
    .from("relations")
    .select("source_entity_id, target_entity_id, relation_type")
    .eq("world_id", params.worldId)
    .in("relation_type", params.relationTypes)
    .in("target_entity_id", params.targetIds);
  if (error) throw new Error(error.message);
  return data;
}

/** V4-220 — parmi ces personnes, celles qui tiennent un poste de notable d'une ville (`located_in` marqué `notable`), et la page de la ville. */
export async function listNotablePostsOf(supabase: TypedClient, params: { worldId: string; personIds: string[] }): Promise<{ source_entity_id: string; target_entity_id: string }[]> {
  if (params.personIds.length === 0) return [];
  const { data, error } = await supabase
    .from("relations")
    .select("source_entity_id, target_entity_id")
    .eq("world_id", params.worldId)
    .eq("relation_type", "located_in")
    .in("source_entity_id", params.personIds)
    .not("metadata->notable", "is", null);
  if (error) throw new Error(error.message);
  return data;
}

/**
 * V4-49 — les unions écrites de ces entités (`married_to`, `partner_of`), dans
 * les deux sens : ces liens sont symétriques et stockés une seule fois.
 * Une seule lecture, quel que soit le nombre d'entités.
 */
export async function listUnionsOf(supabase: TypedClient, params: { worldId: string; entityIds: string[] }): Promise<{ source_entity_id: string; target_entity_id: string; relation_type: string }[]> {
  if (params.entityIds.length === 0) return [];
  const ids = params.entityIds.join(",");
  const { data, error } = await supabase
    .from("relations")
    .select("source_entity_id, target_entity_id, relation_type")
    .eq("world_id", params.worldId)
    .in("relation_type", ["married_to", "partner_of"])
    .or(`source_entity_id.in.(${ids}),target_entity_id.in.(${ids})`);
  if (error) throw new Error(error.message);
  return data;
}
