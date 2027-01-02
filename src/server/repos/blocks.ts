import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

export interface BlockRow {
  id: string;
  entity_id: string;
  block_type: string;
  display: Json;
  data: Json;
  display_order: number;
  version: number;
  visibility_level: string;
  visibility_scope_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

const BLOCK_COLUMNS =
  "id, entity_id, block_type, display, data, display_order, version, visibility_level, visibility_scope_id, created_by, created_at, updated_at";

export async function listBlocksForEntity(supabase: TypedClient, entityId: string): Promise<BlockRow[]> {
  const { data, error } = await supabase
    .from("blocks")
    .select(BLOCK_COLUMNS)
    .eq("entity_id", entityId)
    .order("display_order");
  if (error) throw new Error(error.message);
  return data as BlockRow[];
}

/** Vue generale du monde (V2-H2) : tous les blocs d'un type donne parmi une liste d'entites — pas de `world_id` sur `blocks`, l'appelant fournit deja les entites du monde (`listEntitiesForWorld`) plutot qu'une jointure ici. */
export async function listBlocksByTypeForEntities(
  supabase: TypedClient,
  entityIds: string[],
  blockType: string
): Promise<BlockRow[]> {
  if (entityIds.length === 0) return [];
  const { data, error } = await supabase
    .from("blocks")
    .select(BLOCK_COLUMNS)
    .in("entity_id", entityIds)
    .eq("block_type", blockType);
  if (error) throw new Error(error.message);
  return data as BlockRow[];
}

/**
 * V4-118 (H6) : les fiches dont le sac tient cette ligne (un objet fabriqué donné à une autre créature). Une requête,
 * seulement quand un tel objet tombe en morceaux ; la RLS ne rend que les sacs que l'appelant peut lire.
 */
export async function listEntitiesHoldingItem(supabase: TypedClient, itemId: string): Promise<string[]> {
  const { data, error } = await supabase.from("blocks").select("entity_id").eq("block_type", "inventory").contains("data", { items: [{ id: itemId }] }).limit(5);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => r.entity_id);
}

/**
 * V4-197 (Arme occulte) : les fiches dont le sac tient une arme liée à cette entité (`bonded_to`), pour la convocation.
 * Une requête, seulement quand on convoque ; la RLS ne rend que les sacs que l'appelant peut lire.
 */
export async function listEntitiesHoldingItemsBondedTo(supabase: TypedClient, entityId: string): Promise<string[]> {
  const { data, error } = await supabase.from("blocks").select("entity_id").eq("block_type", "inventory").contains("data", { items: [{ bonded_to: entityId }] }).limit(5);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => r.entity_id);
}

/** V3.1-96 : plusieurs types de blocs en UNE requête (la Chronologie du monde lit `timeline` et `character` ensemble). */
export async function listBlocksByTypesForEntities(
  supabase: TypedClient,
  entityIds: string[],
  blockTypes: readonly string[]
): Promise<BlockRow[]> {
  if (entityIds.length === 0 || blockTypes.length === 0) return [];
  const { data, error } = await supabase
    .from("blocks")
    .select(BLOCK_COLUMNS)
    .in("entity_id", entityIds)
    .in("block_type", [...blockTypes]);
  if (error) throw new Error(error.message);
  return data as BlockRow[];
}

export interface BlockVisibilityRow {
  entity_id: string;
  visibility_level: string;
  visibility_scope_id: string | null;
  created_by: string | null;
}

/**
 * Retour utilisateur : des fiches censees etre invisibles a un joueur
 * apparaissaient quand meme (liste "lien vers une fiche", sommaire du
 * wiki joueur) — `otherEntities`/l'arborescence ne filtraient jusqu'ici
 * QUE par appartenance au monde, jamais par visibilite (les entites
 * elles-memes n'ont pas de niveau de visibilite propre, seuls leurs
 * blocs en ont un). Une seule requete pour tout le monde (meme motif que
 * `listBlocksByTypeForEntities` : l'appelant fournit deja les entites du
 * monde, jamais une jointure sur `blocks` qui n'a pas de `world_id`) —
 * l'appelant determine ensuite, par entite, si AU MOINS un bloc est
 * visible a ce viewer (`canSee`), la definition retenue de "fiche
 * visible a un joueur" en l'absence de visibilite propre a l'entite.
 */
export async function listBlockVisibilityForEntities(supabase: TypedClient, entityIds: string[]): Promise<BlockVisibilityRow[]> {
  if (entityIds.length === 0) return [];
  const { data, error } = await supabase
    .from("blocks")
    .select("entity_id, visibility_level, visibility_scope_id, created_by")
    .in("entity_id", entityIds);
  if (error) throw new Error(error.message);
  return data;
}

export async function getBlockById(supabase: TypedClient, id: string): Promise<BlockRow | null> {
  const { data, error } = await supabase
    .from("blocks")
    .select(BLOCK_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as BlockRow | null;
}

/** Le plus grand `display_order` actuel de l'entite, pour ajouter un bloc en fin de liste. */
export async function maxDisplayOrder(supabase: TypedClient, entityId: string): Promise<number> {
  const { data, error } = await supabase
    .from("blocks")
    .select("display_order")
    .eq("entity_id", entityId)
    .order("display_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.display_order ?? 0;
}

/** Erreur d'insertion qui conserve le code Postgres (ex. "23505", violation de contrainte unique) — les appelants qui n'en ont pas besoin la traitent comme une `Error` ordinaire, ceux qui veulent distinguer une violation de contrainte (`createBlock`, V2.1-5) lisent `code`. */
export class InsertBlockError extends Error {
  constructor(
    message: string,
    public readonly code: string | undefined
  ) {
    super(message);
    this.name = "InsertBlockError";
  }
}

export async function insertBlock(
  supabase: TypedClient,
  params: {
    /** V3.1-189 : fourni par une duplication, qui doit connaitre les nouveaux ids AVANT l'insertion pour recaler les references entre blocs (`remapBlockIds`). Absent : la base le genere. */
    id?: string;
    entityId: string;
    blockType: string;
    display: Json;
    data: Json;
    displayOrder: number;
    visibilityLevel: string;
    visibilityScopeId: string | null;
    createdBy: string;
  }
): Promise<BlockRow> {
  const { data, error } = await supabase
    .from("blocks")
    .insert({
      ...(params.id ? { id: params.id } : {}),
      entity_id: params.entityId,
      block_type: params.blockType,
      display: params.display,
      data: params.data,
      display_order: params.displayOrder,
      visibility_level: params.visibilityLevel,
      visibility_scope_id: params.visibilityScopeId,
      created_by: params.createdBy,
    })
    .select(BLOCK_COLUMNS)
    .single();
  if (error) throw new InsertBlockError(error.message, error.code);
  return data as BlockRow;
}

/**
 * Insere un bloc `generator` de section, silencieux si un autre appel
 * concurrent l'a deja cree entre-temps (V2-J9) — `ensureGeneratorToolsEntity`
 * (src/server/services/entities.ts) relit les cles existantes puis boucle
 * sur les sections manquantes ; deux appels presque simultanes peuvent lire
 * le meme etat avant que l'un des deux n'ecrive, d'ou une vraie collision
 * possible malgre l'idempotence apparente du code applicatif. L'index
 * unique `blocks_generator_section_key_uniq` (migration
 * 20260904150000) est le seul garde-fou fiable ; ce repo se contente de
 * ne pas transformer sa violation (23505) en erreur — le bloc existe deja,
 * c'est exactement le resultat voulu — et rend alors ce bloc-la.
 */
export async function insertGeneratorSectionBlockIfMissing(
  supabase: TypedClient,
  params: {
    entityId: string;
    display: Json;
    data: Json;
    displayOrder: number;
    visibilityLevel: string;
    visibilityScopeId: string | null;
    createdBy: string;
    sectionKey: string;
  }
): Promise<BlockRow | null> {
  const { data, error } = await supabase
    .from("blocks")
    .insert({
      entity_id: params.entityId,
      block_type: "generator",
      display: params.display,
      data: params.data,
      display_order: params.displayOrder,
      visibility_level: params.visibilityLevel,
      visibility_scope_id: params.visibilityScopeId,
      created_by: params.createdBy,
    })
    .select(BLOCK_COLUMNS)
    .single();
  if (!error) return data as BlockRow;
  if (error.code !== "23505") throw new Error(error.message);
  const { data: existant, error: erreurDeLecture } = await supabase
    .from("blocks")
    .select(BLOCK_COLUMNS)
    .eq("entity_id", params.entityId)
    .eq("block_type", "generator")
    .eq("data->>key", params.sectionKey)
    .maybeSingle();
  if (erreurDeLecture) throw new Error(erreurDeLecture.message);
  return existant as BlockRow | null;
}

/** `null` en retour signifie version perimee (concurrence optimiste), pas une erreur. */
export async function updateBlockWithVersionCheck(
  supabase: TypedClient,
  params: {
    id: string;
    expectedVersion: number;
    display: Json;
    data: Json;
    visibilityLevel: string;
    visibilityScopeId: string | null;
  }
): Promise<BlockRow | null> {
  const { data, error } = await supabase
    .from("blocks")
    .update({
      display: params.display,
      data: params.data,
      visibility_level: params.visibilityLevel,
      visibility_scope_id: params.visibilityScopeId,
      version: params.expectedVersion + 1,
    })
    .eq("id", params.id)
    .eq("version", params.expectedVersion)
    .select(BLOCK_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as BlockRow | null;
}

/**
 * Reordonnancement : une seule colonne, une seule ligne (docs/BACKLOG.md
 * V0-04). `display_order` est un `numeric` : inserer entre le 3e et le 4e
 * bloc s'ecrit 3.5, jamais une reecriture de toute la liste.
 */
export async function updateBlockDisplayOrder(
  supabase: TypedClient,
  params: { id: string; expectedVersion: number; displayOrder: number }
): Promise<BlockRow | null> {
  const { data, error } = await supabase
    .from("blocks")
    .update({ display_order: params.displayOrder, version: params.expectedVersion + 1 })
    .eq("id", params.id)
    .eq("version", params.expectedVersion)
    .select(BLOCK_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as BlockRow | null;
}

/** Un changement de l'enregistrement groupe : l'etat COMPLET du bloc, version attendue comprise. */
export interface BlockBatchChange {
  id: string;
  version: number;
  display: Json;
  data: Json;
  visibilityLevel: string;
  visibilityScopeId: string | null;
  displayOrder: number;
}

/**
 * V3.1-31 — ecrit plusieurs blocs d'une fiche en UNE transaction
 * (`public.save_entity_blocks`, `security invoker` : la RLS s'applique). Tout
 * ou rien : une version perimee (ou un bloc d'une autre fiche) annule
 * l'ensemble et renvoie `null`, comme `updateBlockWithVersionCheck` pour un
 * bloc seul.
 */
export async function saveEntityBlocksBatch(
  supabase: TypedClient,
  entityId: string,
  changes: BlockBatchChange[]
): Promise<BlockRow[] | null> {
  const { data, error } = await supabase.rpc("save_entity_blocks", {
    p_entity: entityId,
    p_changes: changes.map((c) => ({
      id: c.id,
      version: c.version,
      display: c.display,
      data: c.data,
      visibility_level: c.visibilityLevel,
      visibility_scope_id: c.visibilityScopeId,
      display_order: c.displayOrder,
    })) as Json,
  });
  if (error) {
    // `PT409` : levee par la fonction (version perimee, bloc hors de la fiche).
    if (error.code === "PT409") return null;
    throw new Error(error.message);
  }
  return (data ?? []) as unknown as BlockRow[];
}

export async function deleteBlock(supabase: TypedClient, id: string): Promise<void> {
  const { error } = await supabase.from("blocks").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/**
 * AG-19 (ADR 0107) — le bloc « Objet équipable » des artéfacts d'un sac, avec
 * le nom de leur fiche, en une requête. Sous la RLS de l'appelant : un bloc ou
 * une fiche qu'il ne voit pas n'arrive pas (règle 5), et l'objet n'apporte
 * alors rien à sa fiche.
 */
export async function listEquippableBlocksForEntities(supabase: TypedClient, entityIds: string[]): Promise<{ entityId: string; name: string; data: Json }[]> {
  if (entityIds.length === 0) return [];
  const { data, error } = await supabase.from("blocks").select("entity_id, data, entities!inner(name)").in("entity_id", entityIds).eq("block_type", "equippable");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => {
    const entite = row.entities as { name: string } | { name: string }[] | null;
    const name = Array.isArray(entite) ? (entite[0]?.name ?? "") : (entite?.name ?? "");
    return { entityId: row.entity_id, name, data: row.data };
  });
}

/**
 * V4-285 — l'identifiant, la fiche, le type et la version des blocs de ces types dans un monde, sans leur contenu
 * (les trois blocs du monde généré pèsent ensemble plus d'un Mo). Une requête, sous la RLS de l'appelant.
 */
export async function getBlockVersionsForWorld(supabase: TypedClient, worldId: string, blockTypes: readonly string[]): Promise<{ id: string; entityId: string; blockType: string; version: number }[]> {
  const { data, error } = await supabase
    .from("blocks")
    .select("id, entity_id, block_type, version, entities!inner(world_id, deleted_at)")
    .in("block_type", [...blockTypes])
    .eq("entities.world_id", worldId)
    .is("entities.deleted_at", null)
    .order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []).map((l) => ({ id: l.id, entityId: l.entity_id, blockType: l.block_type, version: l.version }));
}

/** V4-419 — Les peuples du monde généré (leur espèce et ce qu'elle vit ici), sans le reste du bloc ; `null` pour un monde sans carte. */
export async function getCulturesForWorld(supabase: TypedClient, worldId: string): Promise<Json | null> {
  const { data, error } = await supabase
    .from("blocks")
    .select("cultures:data->world->cultures, entities!inner(world_id, deleted_at)")
    .eq("block_type", "generated_world")
    .eq("entities.world_id", worldId)
    .is("entities.deleted_at", null)
    .limit(1);
  if (error) throw new Error(error.message);
  return data?.[0]?.cultures ?? null;
}

/**
 * V4-22 — Les légendes du monde généré et son année présente, sans le reste du
 * bloc (la carte entière pèse des centaines de ko) : quelques ko. `null` pour
 * un monde sans carte, ou pour qui ne peut pas la lire (RLS).
 */
export async function getLegendsForWorld(supabase: TypedClient, worldId: string): Promise<{ legends: Json | null; presentYear: Json | null } | null> {
  const { data, error } = await supabase
    .from("blocks")
    .select("legends:data->history->legends, presentYear:data->history->presentYear, entities!inner(world_id, deleted_at)")
    .eq("block_type", "generated_world")
    .eq("entities.world_id", worldId)
    .is("entities.deleted_at", null)
    .limit(1);
  if (error) throw new Error(error.message);
  const ligne = (data as unknown as { legends: Json | null; presentYear: Json | null }[] | null)?.[0];
  return ligne ? { legends: ligne.legends, presentYear: ligne.presentYear } : null;
}

/**
 * V4-310 — Les langues des peuples du monde généré et sa graine, sans le reste
 * du bloc : quelques ko. `null` pour un monde sans carte, ou pour qui ne peut
 * pas la lire (RLS).
 */
export async function getTonguesForWorld(supabase: TypedClient, worldId: string): Promise<{ tongues: Json | null; seed: Json | null } | null> {
  const { data, error } = await supabase
    .from("blocks")
    .select("tongues:data->history->tongues, seed:data->world->seed, entities!inner(world_id, deleted_at)")
    .eq("block_type", "generated_world")
    .eq("entities.world_id", worldId)
    .is("entities.deleted_at", null)
    .limit(1);
  if (error) throw new Error(error.message);
  const ligne = (data as unknown as { tongues: Json | null; seed: Json | null }[] | null)?.[0];
  return ligne ? { tongues: ligne.tongues, seed: ligne.seed } : null;
}

/** Une clé oubliée ici se lit comme « absente » : le réglage paraîtrait revenir à son défaut. */
const REGLAGES_DU_MONDE = ["politique", "diplomatie", "parente", "rites", "guilde", "travail", "savoirs", "services", "butin", "eveils", "canalisation", "denrees", "ombre", "finances", "parole", "fois", "rangs", "coutumes", "langues", "personnes", "vies", "profondeur", "lieuxProfonds", "letalite", "repeuplement", "enigmes", "grandDonjon"] as const;

/** V4-277 — Les réglages de l'histoire d'un monde généré, sans le reste du bloc : quelques octets. `null` pour un monde sans carte, ou pour qui ne peut pas la lire (RLS). */
export async function getWorldSettingsRaw(supabase: TypedClient, worldId: string): Promise<Record<(typeof REGLAGES_DU_MONDE)[number], Json | null> | null> {
  const { data, error } = await supabase
    .from("blocks")
    .select(`${REGLAGES_DU_MONDE.map((k) => `${k}:data->world->${k}`).join(", ")}, entities!inner(world_id, deleted_at)`)
    .eq("block_type", "generated_world")
    .eq("entities.world_id", worldId)
    .is("entities.deleted_at", null)
    .order("created_at")
    .limit(1);
  if (error) throw new Error(error.message);
  const ligne = (data as unknown as Record<string, Json | null>[] | null)?.[0];
  return ligne ? (Object.fromEntries(REGLAGES_DU_MONDE.map((k) => [k, ligne[k] ?? null])) as Record<(typeof REGLAGES_DU_MONDE)[number], Json | null>) : null;
}

/**
 * V4-326 — Les fois au présent du monde généré et ce que chaque ville en
 * pratique, sans le reste du bloc : 32 ko pour Anteau, doctrines comprises (V4-384). Le présent vit dans
 * `world_season` (ADR 0215), ou dans la carte d'un monde rangé à l'ancienne.
 * `null` pour un monde sans histoire, ou pour qui ne peut pas la lire (RLS).
 */
export async function getFaithsForWorld(supabase: TypedClient, worldId: string): Promise<{ creeds: Json | null; faiths: Json | null; doctrines: Json | null } | null> {
  const lire = async (type: "world_season" | "generated_world", chemin: string) => {
    const { data, error } = await supabase
      .from("blocks")
      .select(`creeds:data->${chemin}->creeds, faiths:data->${chemin}->faiths, doctrines:data->${chemin}->doctrines, entities!inner(world_id, deleted_at)`)
      .eq("block_type", type)
      .eq("entities.world_id", worldId)
      .is("entities.deleted_at", null)
      .order("created_at")
      .limit(1);
    if (error) throw new Error(error.message);
    return (data as unknown as { creeds: Json | null; faiths: Json | null; doctrines: Json | null }[] | null)?.[0] ?? null;
  };
  const saison = await lire("world_season", "present");
  const lu = saison ?? (await lire("generated_world", "history->present"));
  return lu ? { creeds: lu.creeds, faiths: lu.faiths, doctrines: lu.doctrines } : null;
}

/** V5-26 — les lieux habités d'un monde, le plus peuplé d'abord : leur page, leur nom et leur population, rien d'autre. Vide pour qui ne lit pas ces blocs (RLS). */
export async function listSettlementNames(supabase: TypedClient, worldId: string, limit: number): Promise<{ id: string; name: string; population: number }[]> {
  const { data, error } = await supabase
    .from("blocks")
    .select("population:data->population, entities!inner(id, name, world_id, deleted_at)")
    .eq("block_type", "settlement")
    .eq("entities.world_id", worldId)
    .is("entities.deleted_at", null)
    .order("data->population", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data as unknown as { population: number | null; entities: { id: string; name: string } }[]).map((l) => ({ id: l.entities.id, name: l.entities.name, population: l.population ?? 0 }));
}

/** V5-38 — les sorts que chaque ville d'un monde enseigne, sans le reste de sa page (un ko par ville qui en tient, une douzaine sur Anteau). */
export async function listTownSpells(supabase: TypedClient, worldId: string): Promise<Json[]> {
  const { data, error } = await supabase
    .from("blocks")
    .select("known:data->history_present->spells->known, entities!inner(world_id, deleted_at)")
    .eq("block_type", "settlement")
    .eq("entities.world_id", worldId)
    .is("entities.deleted_at", null)
    .not("data->history_present->spells", "is", null);
  if (error) throw new Error(error.message);
  return (data as unknown as { known: Json }[]).map((l) => l.known);
}

/**
 * V4-384 — de quoi déduire les doctrines d'un monde dont le présent n'en garde
 * pas (histoire d'avant ce ticket) : ses religions, ses langues et les mœurs de
 * ses villes. Une ou deux lectures, 75 ko environ pour Anteau : à la création
 * d'un personnage seulement, jamais dans un tour de jeu. `null` sans carte lisible (RLS).
 */
export async function getOldFaithSourcesForWorld(supabase: TypedClient, worldId: string): Promise<{ seed: Json; religions: Json; tongues: Json; present: Record<string, Json | null> } | null> {
  const CLES = ["creeds", "faiths", "mores", "intimates", "ancestry"] as const;
  const lire = async (type: "world_season" | "generated_world", champs: string) => {
    const { data, error } = await supabase
      .from("blocks")
      .select(`${champs}, entities!inner(world_id, deleted_at)`)
      .eq("block_type", type)
      .eq("entities.world_id", worldId)
      .is("entities.deleted_at", null)
      .order("created_at")
      .limit(1);
    if (error) throw new Error(error.message);
    return (data as unknown as Record<string, Json | null>[] | null)?.[0] ?? null;
  };
  const presentDe = (chemin: string) => CLES.map((k) => `${k}:data->${chemin}->${k}`).join(", ");
  const [monde, saison] = await Promise.all([lire("generated_world", "seed:data->world->seed, religions:data->world->religions, tongues:data->history->tongues"), lire("world_season", presentDe("present"))]);
  if (!monde) return null;
  const lu = saison ?? (await lire("generated_world", presentDe("history->present")));
  return { seed: monde.seed ?? null, religions: monde.religions ?? null, tongues: monde.tongues ?? null, present: Object.fromEntries(CLES.map((k) => [k, lu?.[k] ?? null])) };
}

export interface WorldBlockRow extends BlockRow {
  entity_name: string;
  entity_slug: string;
}

/**
 * V3.2-94 — tous les blocs d'un type dans un monde, en UNE requête (jointure
 * sur `entities`, fiches à la corbeille exclues). `listActiveQuestsForWorld`
 * lisait les blocs fiche par fiche : une requête par entité du monde, à
 * chaque tour du solo (docs/QUOTAS.md Q1). V4-240 : une liste de types se lit
 * aussi en une requête.
 */
export async function listBlocksOfTypeForWorld(supabase: TypedClient, worldId: string, blockType: string | readonly string[]): Promise<WorldBlockRow[]> {
  const { data, error } = await supabase
    .from("blocks")
    .select(`${BLOCK_COLUMNS}, entities!inner(name, slug, world_id, deleted_at)`)
    .in("block_type", typeof blockType === "string" ? [blockType] : [...blockType])
    .eq("entities.world_id", worldId)
    .is("entities.deleted_at", null)
    .order("display_order");
  if (error) throw new Error(error.message);
  return (data as unknown as (BlockRow & { entities: { name: string; slug: string } })[]).map(({ entities, ...row }) => ({ ...row, entity_name: entities.name, entity_slug: entities.slug }));
}
