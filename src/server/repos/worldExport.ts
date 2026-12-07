import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

export interface WorldForExport {
  name: string;
  calendar: Json;
  defaultRulesetId: string | null;
}

export async function getWorldForExport(supabase: TypedClient, worldId: string): Promise<WorldForExport | null> {
  const { data, error } = await supabase
    .from("worlds")
    .select("name, calendar, default_ruleset_id")
    .eq("id", worldId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return { name: data.name, calendar: data.calendar, defaultRulesetId: data.default_ruleset_id };
}

/** Mode de l'unique campagne du monde (un monde = une campagne, migration 20260826100001) — `null` pour un monde plus ancien jamais complete. */
export async function getSingleCampaignMode(supabase: TypedClient, worldId: string): Promise<"campaign" | "solo" | null> {
  const { data, error } = await supabase.from("campaigns").select("mode").eq("world_id", worldId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.mode as "campaign" | "solo" | undefined) ?? null;
}

export interface ExportRulesetInfo {
  id: string;
  name: string;
  baseSystem: string;
  isOfficialBase: boolean;
  contentOrigin: string;
}

export async function getRulesetInfoForExport(supabase: TypedClient, rulesetId: string): Promise<ExportRulesetInfo | null> {
  const { data, error } = await supabase
    .from("rulesets")
    .select("id, name, base_system, is_official_base, content_origin")
    .eq("id", rulesetId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return { id: data.id, name: data.name, baseSystem: data.base_system, isOfficialBase: data.is_official_base, contentOrigin: data.content_origin };
}

export interface RulesetOverrideForExport {
  entry_key: string;
  block_type: string | null;
  action: string;
  payload: Json;
  patch: Json;
  note: string | null;
}

/**
 * TOUTES les surcharges d'un ruleset (contrairement a
 * `listEntryLevelOverridesForRuleset`/`listOverridesForRuleset`, deja dans
 * `rules.ts`, qui filtrent chacune sur un sous-ensemble precis pour leur
 * propre usage) — un export doit reconstruire la variante en entier, fiches
 * maison (`add_entry`) comme correctifs sur une fiche officielle
 * (`patch_block` sur `fireball`, ex. seed-dev.ts).
 */
export async function listAllOverridesForRuleset(supabase: TypedClient, rulesetId: string): Promise<RulesetOverrideForExport[]> {
  const { data, error } = await supabase
    .from("ruleset_overrides")
    .select("entry_key, block_type, action, payload, patch, note")
    .eq("ruleset_id", rulesetId)
    .order("created_at");
  if (error) throw new Error(error.message);
  return data;
}

export interface EntityForExport {
  id: string;
  entity_kind: string;
  slug: string;
  name: string;
  aliases: string[];
  current_mechanical_revision_id: string | null;
}

export async function listEntitiesForWorld(supabase: TypedClient, worldId: string): Promise<EntityForExport[]> {
  const { data, error } = await supabase
    .from("entities")
    .select("id, entity_kind, slug, name, aliases, current_mechanical_revision_id")
    .eq("world_id", worldId)
    .is("deleted_at", null);
  if (error) throw new Error(error.message);
  return data;
}

export interface BlockForExport {
  /** Lu pour la duplication (images des blocs, V3-F3) ; jamais recopie dans le fichier d'export. */
  id: string;
  entity_id: string;
  block_type: string;
  display: Json;
  data: Json;
  display_order: number;
  visibility_level: string;
}

export async function listBlocksForEntities(supabase: TypedClient, entityIds: string[]): Promise<BlockForExport[]> {
  if (entityIds.length === 0) return [];
  const { data, error } = await supabase
    .from("blocks")
    .select("id, entity_id, block_type, display, data, display_order, visibility_level")
    .in("entity_id", entityIds);
  if (error) throw new Error(error.message);
  return data;
}

export interface RelationForExport {
  source_entity_id: string;
  target_entity_id: string;
  relation_type: string;
  visibility_level: string;
}

export async function listRelationsForWorld(supabase: TypedClient, worldId: string): Promise<RelationForExport[]> {
  const { data, error } = await supabase
    .from("relations")
    .select("source_entity_id, target_entity_id, relation_type, visibility_level")
    .eq("world_id", worldId);
  if (error) throw new Error(error.message);
  return data;
}

export interface MechanicalRevisionForExport {
  id: string;
  entity_id: string;
  revision_number: number;
  mechanical_data: Json;
  change_note: string | null;
}

export async function listMechanicalRevisionsForEntities(
  supabase: TypedClient,
  entityIds: string[]
): Promise<MechanicalRevisionForExport[]> {
  if (entityIds.length === 0) return [];
  const { data, error } = await supabase
    .from("entity_mechanical_revisions")
    .select("id, entity_id, revision_number, mechanical_data, change_note")
    .in("entity_id", entityIds);
  if (error) throw new Error(error.message);
  return data;
}

// --- Ecriture (import) ---

export async function insertImportedWorld(
  supabase: TypedClient,
  params: { ownerId: string; name: string; slug: string; calendar: Json; defaultRulesetId: string }
): Promise<{ id: string }> {
  const { data, error } = await supabase
    .from("worlds")
    // V3.2-202 : le ruleset actif du monde, le même que celui de sa campagne. Sans lui, l'onglet Règles et
    // l'assistant de création (`listRuleEntriesForWorld`) ne trouvaient aucune entrée : pas d'espèce à choisir.
    .insert({ owner_id: params.ownerId, name: params.name, slug: params.slug, calendar: params.calendar, default_ruleset_id: params.defaultRulesetId })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export interface ImportedBlockInput {
  /** V3.1-189 : choisi avant l'insertion quand le fichier porte l'id d'origine du bloc (`ref`), pour recaler les references entre blocs. */
  id?: string;
  entityId: string;
  blockType: string;
  display: Json;
  data: Json;
  displayOrder: number;
  visibilityLevel: string;
  createdBy: string;
}

/** Rend les identifiants des blocs crees, dans l'ordre de `blocks` (verifie : un ecart leve une erreur plutot que de rattacher une image au mauvais bloc). */
export async function insertImportedBlocks(supabase: TypedClient, blocks: ImportedBlockInput[]): Promise<string[]> {
  if (blocks.length === 0) return [];
  const { data, error } = await supabase.from("blocks").insert(
    blocks.map((b) => ({
      ...(b.id ? { id: b.id } : {}),
      entity_id: b.entityId,
      block_type: b.blockType,
      display: b.display,
      data: b.data,
      display_order: b.displayOrder,
      visibility_level: b.visibilityLevel,
      created_by: b.createdBy,
    }))
  ).select("id, entity_id, block_type");
  if (error) throw new Error(error.message);
  const lignes = data ?? [];
  if (lignes.length !== blocks.length || lignes.some((l, k) => l.entity_id !== blocks[k].entityId || l.block_type !== blocks[k].blockType)) {
    throw new Error("Blocs importes rendus dans un autre ordre que celui de l'insertion : copie interrompue.");
  }
  return lignes.map((l) => l.id);
}

export interface ImportedRelationInput {
  worldId: string;
  sourceEntityId: string;
  targetEntityId: string;
  relationType: string;
  visibilityLevel: string;
  createdBy: string;
}

export async function insertImportedRelations(supabase: TypedClient, relations: ImportedRelationInput[]): Promise<void> {
  if (relations.length === 0) return;
  const { error } = await supabase.from("relations").insert(
    relations.map((r) => ({
      world_id: r.worldId,
      source_entity_id: r.sourceEntityId,
      target_entity_id: r.targetEntityId,
      relation_type: r.relationType,
      visibility_level: r.visibilityLevel,
      created_by: r.createdBy,
    }))
  );
  if (error) throw new Error(error.message);
}

export interface ImportedMechanicalRevisionInput {
  entityId: string;
  revisionNumber: number;
  mechanicalData: Json;
  changeNote: string | null;
  createdBy: string;
}

/** Retourne les lignes creees (avec leur nouvel id) pour reassigner ensuite `entities.current_mechanical_revision_id` — jamais par ordre de tableau, par la paire `(entity_id, revision_number)`, unique en base. */
export async function insertImportedMechanicalRevisions(
  supabase: TypedClient,
  revisions: ImportedMechanicalRevisionInput[]
): Promise<{ id: string; entity_id: string; revision_number: number }[]> {
  if (revisions.length === 0) return [];
  const { data, error } = await supabase
    .from("entity_mechanical_revisions")
    .insert(
      revisions.map((r) => ({
        entity_id: r.entityId,
        revision_number: r.revisionNumber,
        mechanical_data: r.mechanicalData,
        change_note: r.changeNote,
        created_by: r.createdBy,
      }))
    )
    .select("id, entity_id, revision_number");
  if (error) throw new Error(error.message);
  return data;
}

export async function setEntityCurrentRevision(supabase: TypedClient, entityId: string, revisionId: string): Promise<void> {
  const { error } = await supabase.from("entities").update({ current_mechanical_revision_id: revisionId }).eq("id", entityId);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// V3-F3 (ADR 0058) — les images d'un monde, pour les copier avec son wiki.

export interface AssetForCopy {
  id: string;
  storage_path: string;
  mime_type: string;
  byte_size: number;
  width: number | null;
  height: number | null;
  alt_text: string | null;
  visibility_level: string;
}

export async function listAssetsForWorld(supabase: TypedClient, worldId: string): Promise<AssetForCopy[]> {
  const { data, error } = await supabase
    .from("assets")
    .select("id, storage_path, mime_type, byte_size, width, height, alt_text, visibility_level")
    .eq("world_id", worldId);
  if (error) throw new Error(error.message);
  return data;
}

export type EntityAssetRow = Database["public"]["Tables"]["entity_assets"]["Row"];
export type BlockImageRow = Database["public"]["Tables"]["block_images"]["Row"];

export async function listEntityAssetsForEntities(supabase: TypedClient, entityIds: string[]): Promise<EntityAssetRow[]> {
  if (entityIds.length === 0) return [];
  const { data, error } = await supabase.from("entity_assets").select("*").in("entity_id", entityIds);
  if (error) throw new Error(error.message);
  return data;
}

export async function listBlockImagesForBlocks(supabase: TypedClient, blockIds: string[]): Promise<BlockImageRow[]> {
  if (blockIds.length === 0) return [];
  const { data, error } = await supabase.from("block_images").select("*").in("block_id", blockIds);
  if (error) throw new Error(error.message);
  return data;
}

export async function insertEntityAssets(supabase: TypedClient, rows: EntityAssetRow[]): Promise<void> {
  if (rows.length === 0) return;
  const { error } = await supabase.from("entity_assets").insert(rows);
  if (error) throw new Error(error.message);
}

export async function insertBlockImages(supabase: TypedClient, rows: Omit<BlockImageRow, "created_at">[]): Promise<void> {
  if (rows.length === 0) return;
  const { error } = await supabase.from("block_images").insert(rows);
  if (error) throw new Error(error.message);
}

