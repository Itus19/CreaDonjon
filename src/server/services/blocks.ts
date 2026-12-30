import "server-only";
import { blocSansLEnvers } from "@/src/core/worldgen/enversCache";
import { withInterestFacades } from "@/src/server/services/interestFacades";
import { personalityForNonGm, zPersonalityBlockData, type PersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { filterBlocks, type Viewer, type VisibilityLevel } from "@/src/core/visibility";
import type { BlockDisplay } from "@/src/core/schemas/blocks/envelope";
import {
  BLOCK_TYPES,
  type BlockType,
  dataSchemaForBlockType,
  imposedVisibility,
  defaultBlockData,
  defaultBlockDisplay,
} from "@/src/core/schemas/blocks/registry";
import {
  type BlockRow,
  deleteBlock as repoDeleteBlock,
  getBlockById,
  insertBlock,
  InsertBlockError,
  listBlocksForEntity,
  maxDisplayOrder,
  saveEntityBlocksBatch,
  updateBlockDisplayOrder,
  updateBlockWithVersionCheck,
} from "@/src/server/repos/blocks";
import { getEntityById } from "@/src/server/repos/entities";
import { composeCharacterName } from "@/src/core/rules/characterName";
import { getBlockImageAssetId } from "@/src/server/repos/blockImages";
import { updateAssetVisibility } from "@/src/server/repos/assets";
import type { MapBlockData } from "@/src/core/schemas/blocks/map";
import { imagesAbandonnees } from "@/src/core/images/imagesDeCarte";
import { buildViewerForWorld } from "@/src/server/services/visibility";
import { recordEntityRevision } from "@/src/server/services/entityHistory";
import { canUserEditEntityById } from "@/src/server/services/permissions";
import { updateEntity } from "@/src/server/services/entities";
import { deleteAsset, deleteAssetIfUnreferenced } from "@/src/server/services/storage";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { avantEcritureDuSac, declencherApresLeGeste, inventaireVisible } from "@/src/server/services/maledictionsEtIdentification";

type TypedClient = SupabaseClient<Database>;

export interface VisibleBlock {
  id: string;
  entityId: string;
  blockType: string;
  display: BlockDisplay;
  data: Json;
  displayOrder: number;
  version: number;
  visibilityLevel: string;
  visibilityScopeId: string | null;
  /**
   * V3.1-64 : `true` quand le lecteur n'est pas l'auteur du bloc. « Privé »
   * veut dire « son auteur seul » : la RLS refuse qu'un autre y passe le bloc,
   * la pastille le saute donc. Absent = auteur (un bloc qu'on vient de créer).
   */
  nonAuteur?: boolean;
}

/** Exportee pour reutilisation par `generators.ts` (V2-J9bis) : le panneau MJ Generateurs a besoin de la forme complete d'un bloc (version/visibilite comprises) pour editer une table en place, pas seulement ses donnees. */
export function toVisibleBlock(row: BlockRow): VisibleBlock {
  return {
    id: row.id,
    entityId: row.entity_id,
    blockType: row.block_type,
    display: row.display as unknown as BlockDisplay,
    data: row.data,
    displayOrder: row.display_order,
    version: row.version,
    visibilityLevel: row.visibility_level,
    visibilityScopeId: row.visibility_scope_id,
  };
}

function toVisibilityAware(row: BlockRow) {
  return {
    ...row,
    visibility: {
      level: row.visibility_level as VisibilityLevel,
      scopeId: row.visibility_scope_id,
      createdBy: row.created_by,
    },
  };
}

/** Le même filtre que `listVisibleBlocks`, sur des lignes déjà lues par lot (V3.1-82 : plusieurs fiches en une requête). */
export function filtrerBlocsVisibles<R extends BlockRow>(rows: readonly R[], viewer: Viewer): R[] {
  return filterBlocks(rows.map((row) => ({ ...toVisibilityAware(row), row })), viewer).map((aware) => aware.row);
}

function personalityDataForNonGm(data: Json): Json {
  const parsed = zPersonalityBlockData.safeParse(data);
  if (!parsed.success) return data;
  return { ...parsed.data, ...personalityForNonGm(parsed.data) } as unknown as Json;
}

/**
 * Liste filtree par visibilite (docs/SCHEMA.md §4.2, §19.2) : la RLS ne
 * filtre que l'appartenance au monde, la visibilite fine (public/players/
 * gm/...) est resolue ici, cote service, avant l'envoi.
 */
export async function listVisibleBlocks(
  supabase: TypedClient,
  worldId: string,
  entityId: string,
  userId: string
): Promise<VisibleBlock[]> {
  const [rows, viewer] = await Promise.all([
    listBlocksForEntity(supabase, entityId),
    buildViewerForWorld(supabase, worldId, userId),
  ]);
  const visible = filterBlocks(rows.map(toVisibilityAware), viewer);
  // V3.2-40 : hors MJ du monde et hors auteur du bloc, un bloc `personality`
  // ne livre que les intérêts MONTRÉS (règle 5).
  const mj = viewer.kind === "user" && (viewer.worldRole === "owner" || viewer.worldRole === "editor");
  return Promise.all(
    visible.map(async (row) => {
      const bloc = toVisibleBlock(row);
      let filtre = !mj && row.created_by !== userId && row.block_type === "personality" ? personalityDataForNonGm(row.data) : bloc.data;
      // V4-339 (règle 5) : hors MJ, la page d'une ville dit la loi, jamais l'envers.
      if (!mj) filtre = blocSansLEnvers(row.block_type, filtre) as Json;
      // V4-95 (règle 5) : un objet magique non identifié part déguisé, sauf pour le MJ d'une table.
      if (row.block_type === "inventory") filtre = await inventaireVisible(supabase, { worldId, entityId, userId, data: row.data });
      return { ...bloc, data: filtre, ...(row.created_by !== userId ? { nonAuteur: true } : {}) };
    })
  );
}

function isBlockType(value: string): value is BlockType {
  return (BLOCK_TYPES as readonly string[]).includes(value);
}

/**
 * Un seul fond de wiki actif a la fois par fiche (V2-G13, retour
 * utilisateur) : applique cote serveur, pas seulement dans l'UI — cocher
 * "definir le fond du wiki" sur un bloc decoche silencieusement ce meme
 * champ sur tout autre bloc `image` de la meme entite, jamais une race qui
 * pourrait en laisser deux actifs entre deux onglets.
 */
async function clearOtherWikiBackgrounds(supabase: TypedClient, entityId: string, exceptBlockId: string): Promise<void> {
  const rows = await listBlocksForEntity(supabase, entityId);
  for (const row of rows) {
    if (row.id === exceptBlockId || row.block_type !== "image") continue;
    const data = row.data as { useAsWikiBackground?: boolean } | null;
    if (!data?.useAsWikiBackground) continue;
    await updateBlockWithVersionCheck(supabase, {
      id: row.id,
      expectedVersion: row.version,
      display: row.display,
      data: { ...data, useAsWikiBackground: false } as Json,
      visibilityLevel: row.visibility_level,
      visibilityScopeId: row.visibility_scope_id,
    });
  }
}

/**
 * Un bloc `map` mode "own" ecrit sa visibilite sur `blocks.visibility_level`,
 * mais l'image qu'il porte vit dans une ligne `assets` distincte, filtree
 * par sa PROPRE `visibility_level` a la lecture (RLS `assets_select`,
 * migration 20260804150001) — jamais celle du bloc. Sans ce rappel, changer
 * la visibilite du bloc apres coup (dropdown) laisse l'image lisible a son
 * ancien niveau (CLAUDE.md regle 4 : resolution cote serveur, avant l'envoi).
 * Ne s'applique qu'a `mode: "own"` — le mode "ref" ne porte pas d'asset,
 * seule sa fiche `carte` source en porte un.
 */
async function syncMapAssetVisibility(
  supabase: TypedClient,
  data: Json,
  visibilityLevel: string,
  visibilityScopeId: string | null
): Promise<void> {
  const mapData = data as unknown as MapBlockData;
  if (mapData.mode !== "own") return;
  for (const assetId of [mapData.assetId, mapData.thumbnailAssetId]) {
    if (assetId) await updateAssetVisibility(supabase, assetId, { visibilityLevel, visibilityScopeId });
  }
}

/** Edition redactionnelle d'un bloc = nouvelle revision de son entite (V1-C3, specs/wiki-blocs.md §4.5). `changeSource` distingue une proposition IA appliquee (V1-F3) d'une edition manuelle. */
async function recordBlockRevision(
  supabase: TypedClient,
  entityId: string,
  changedBy: string,
  changeSource: "user" | "ai" = "user"
): Promise<void> {
  const entity = await getEntityById(supabase, entityId);
  if (!entity) return;
  await recordEntityRevision(supabase, { entity, changeSource, changedBy });
}

export type CreateBlockResult =
  | { ok: true; block: VisibleBlock }
  | { ok: false; reason: "forbidden" }
  | { ok: false; reason: "duplicate_block_type" };

export async function createBlock(
  supabase: TypedClient,
  params: {
    entityId: string;
    blockType: string;
    label: string;
    visibilityLevel: string;
    visibilityScopeId: string | null;
    createdBy: string;
  }
): Promise<CreateBlockResult> {
  if (!isBlockType(params.blockType)) {
    throw new Error(`Type de bloc inconnu : ${params.blockType}`);
  }

  // V2-M3 (Lot M) : ajouter un bloc a une entite est une ecriture sur
  // cette entite, meme garde que `updateEntity`.
  const allowed = await canUserEditEntityById(supabase, { entityId: params.entityId, userId: params.createdBy });
  if (!allowed) return { ok: false, reason: "forbidden" };

  const display = defaultBlockDisplay(params.blockType, params.label);
  const data = defaultBlockData(params.blockType);
  // V3.2-33 : un bloc réservé au MJ l'est quoi qu'en dise la requête.
  const visibility = imposedVisibility(params.blockType, params);
  const displayOrder = (await maxDisplayOrder(supabase, params.entityId)) + 1000;

  let row: BlockRow;
  try {
    row = await insertBlock(supabase, {
      entityId: params.entityId,
      blockType: params.blockType,
      display,
      data: data as Json,
      displayOrder,
      visibilityLevel: visibility.visibilityLevel,
      visibilityScopeId: visibility.visibilityScopeId,
      createdBy: params.createdBy,
    });
  } catch (error) {
    // V2.1-5 : au plus un bloc personality/worldview par fiche (index unique
    // blocks_personality_worldview_uniq, migration 20260904220000) — une
    // violation de cette contrainte precise est un refus attendu, jamais
    // une erreur 500 opaque.
    if (error instanceof InsertBlockError && error.code === "23505") {
      return { ok: false, reason: "duplicate_block_type" };
    }
    throw error;
  }
  await recordBlockRevision(supabase, params.entityId, params.createdBy);
  return { ok: true, block: toVisibleBlock(row) };
}

/** Cree un bloc puis lui donne tout de suite son contenu — le pas commun a `statblock`/`quest`/`price_list` (promotion d'un tirage, V3.2-10 carte tiree depuis le solo) (jamais `personality`/`worldview` : leurs poles passent par le journal de psyche, cf. `createPsycheBlock` plus bas). */
export async function createBlockWithData(
  supabase: TypedClient,
  params: { entityId: string; blockType: string; label: string; visibilityLevel: string; visibilityScopeId: string | null; createdBy: string; data: unknown }
): Promise<{ ok: true } | { ok: false }> {
  const created = await createBlock(supabase, {
    entityId: params.entityId,
    blockType: params.blockType,
    label: params.label,
    visibilityLevel: params.visibilityLevel,
    visibilityScopeId: params.visibilityScopeId,
    createdBy: params.createdBy,
  });
  if (!created.ok) return { ok: false };
  const saved = await updateBlockContent(supabase, {
    id: created.block.id,
    expectedVersion: created.block.version,
    display: created.block.display,
    data: params.data,
    visibilityLevel: created.block.visibilityLevel,
    visibilityScopeId: created.block.visibilityScopeId,
    changedBy: params.createdBy,
  });
  return saved.ok ? { ok: true } : { ok: false };
}

/**
 * Recompose le nom de l'entite « Prenom Nom » quand le prenom ou le nom du
 * bloc `character` ont change (V3.1-48). Passe par `updateEntity` (droit
 * d'ecriture, version, revision). Les mentions du wiki pointent l'entite par
 * `id` : elles suivent ; le `label` qu'un auteur a ecrit n'est jamais
 * reecrit (specs/wiki-liens-et-personnages.md §A1). Un echec de renommage
 * n'annule pas l'enregistrement du bloc, mais il est journalise.
 */
async function renameEntityAfterNameChange(
  supabase: TypedClient,
  params: { entityId: string; before: unknown; after: unknown; changedBy: string }
): Promise<void> {
  const names = (data: unknown) => {
    const d = (data ?? {}) as { given_name?: unknown; family_name?: unknown };
    return {
      given: typeof d.given_name === "string" ? d.given_name : undefined,
      family: typeof d.family_name === "string" ? d.family_name : undefined,
    };
  };
  const before = names(params.before);
  const after = names(params.after);
  if (before.given === after.given && before.family === after.family) return;
  const composed = composeCharacterName(after.given, after.family);
  if (!composed) return;
  const entity = await getEntityById(supabase, params.entityId);
  if (!entity || entity.name === composed) return;
  const renamed = await updateEntity(supabase, {
    id: entity.id,
    changedBy: params.changedBy,
    expectedVersion: entity.version,
    name: composed,
    entityKind: entity.entity_kind,
    aliases: entity.aliases,
    isPublic: entity.is_public,
  });
  if (!renamed.ok) console.error("Renommage de l'entite apres changement de prenom/nom impossible", params.entityId, renamed.reason);
}

export async function updateBlockContent(
  supabase: TypedClient,
  params: {
    id: string;
    expectedVersion: number;
    display: Json;
    data: unknown;
    visibilityLevel: string;
    visibilityScopeId: string | null;
    changedBy: string;
    changeSource?: "user" | "ai";
    /**
     * V4-260 : une écriture du moteur sur la fiche de la frise du monde (carte
     * et chronologie). Chaque révision y recopierait le monde entier, pour un
     * historique que personne ne consulte. Posé par le code du moteur seul,
     * jamais d'après une requête ; un geste du MJ garde sa révision.
     */
    sansRevision?: true;
  }
): Promise<{ ok: true; block: VisibleBlock } | { ok: false; reason: "conflict" | "not_found" | "forbidden" }> {
  const existing = await getBlockById(supabase, params.id);
  if (!existing) return { ok: false, reason: "not_found" };
  if (!isBlockType(existing.block_type)) {
    throw new Error(`Type de bloc inconnu en base : ${existing.block_type}`);
  }

  // V2-M3 (Lot M) : verifie avant de valider/ecrire — un refus ne doit pas
  // dependre de la forme des donnees envoyees.
  const allowed = await canUserEditEntityById(supabase, { entityId: existing.entity_id, userId: params.changedBy });
  if (!allowed) return { ok: false, reason: "forbidden" };
  // V3.1-64 : « Privé » = son auteur seul. La RLS refuserait l'écriture d'un
  // autre ; on le dit proprement (403) au lieu d'une erreur de base (500).
  if (params.visibilityLevel === "private" && existing.visibility_level !== "private" && existing.created_by !== params.changedBy) {
    return { ok: false, reason: "forbidden" };
  }

  // Ici l'inconnu est une FAUTE, pas un cas a tolerer : on edite un bloc
  // precis, et ne pas savoir le valider doit refuser l'ecriture plutot que
  // la laisser passer. Message explicite au lieu du `TypeError` opaque que
  // produisait l'appel direct a `.parse` sur un schema absent.
  const schema = dataSchemaForBlockType(existing.block_type);
  if (!schema) throw new Error(`Type de bloc inconnu : "${existing.block_type}".`);
  const validatedData = await avantEcritureBloc(supabase, existing, schema.parse(params.data), params.changedBy);
  const visibility = imposedVisibility(existing.block_type, params);

  const row = await updateBlockWithVersionCheck(supabase, {
    id: params.id,
    expectedVersion: params.expectedVersion,
    display: params.display,
    data: validatedData as Json,
    visibilityLevel: visibility.visibilityLevel,
    visibilityScopeId: visibility.visibilityScopeId,
  });
  if (!row) return { ok: false, reason: "conflict" };
  if (!params.sansRevision) await recordBlockRevision(supabase, existing.entity_id, params.changedBy, params.changeSource ?? "user");
  await apresEcritureBloc(supabase, { existing, row, validatedData, changedBy: params.changedBy });

  return { ok: true, block: toVisibleBlock(row) };
}

/**
 * Ce que le moteur ajoute au contenu validé d'UN bloc, avant l'écriture :
 * V3.2-40, les façades des centres d'intérêt d'un bloc `personality`
 * (`withInterestFacades`), calculées par le serveur et jamais reçues du client.
 */
async function avantEcritureBloc(supabase: TypedClient, existing: BlockRow, validatedData: unknown, changedBy: string): Promise<unknown> {
  // V4-95 : le secret d'un objet inconnu revient, et une malédiction qui tient garde le lien.
  if (existing.block_type === "inventory") {
    const avant = zInventoryBlockData.safeParse(existing.data);
    const entity = avant.success ? await getEntityById(supabase, existing.entity_id) : null;
    if (!avant.success || !entity) return validatedData;
    return avantEcritureDuSac(supabase, { worldId: entity.world_id, entityId: existing.entity_id, userId: changedBy, avant: avant.data, apres: zInventoryBlockData.parse(validatedData) });
  }
  if (existing.block_type !== "personality") return validatedData;
  return withInterestFacades(supabase, existing.entity_id, validatedData as PersonalityBlockData);
}

/**
 * Ce qu'une ecriture de contenu entraine pour UN bloc, une fois la ligne
 * ecrite : commun a l'ecriture d'un bloc seul (`updateBlockContent`) et a
 * l'enregistrement groupe de l'editeur plein ecran (`saveEntityBlocks`).
 */
async function apresEcritureBloc(
  supabase: TypedClient,
  params: { existing: BlockRow; row: BlockRow; validatedData: unknown; changedBy: string }
): Promise<void> {
  const { existing, row, validatedData } = params;
  if (existing.block_type === "image" && (validatedData as { useAsWikiBackground?: boolean }).useAsWikiBackground) {
    await clearOtherWikiBackgrounds(supabase, existing.entity_id, row.id);
  }

  if (existing.block_type === "character") {
    await renameEntityAfterNameChange(supabase, {
      entityId: existing.entity_id,
      before: existing.data,
      after: validatedData,
      changedBy: params.changedBy,
    });
  }

  if (existing.block_type === "inventory") await maledictionsDuSacEcrit(supabase, { existing, row, changedBy: params.changedBy });

  if (existing.block_type === "map") {
    await syncMapAssetVisibility(supabase, row.data, row.visibility_level, row.visibility_scope_id);
    // V3.1-128 : une image remplacee ne reste pas dans le stockage.
    for (const assetId of imagesAbandonnees(existing.data, row.data)) {
      await deleteAssetIfUnreferenced(supabase, assetId);
    }
  }
}

/**
 * V4-95 : une ligne maudite que le bloc écrit vient de lier (ou d'enfiler, l'Armure démoniaque) déclenche sa
 * malédiction ; la ligne apprend qu'elle est maudite (une écriture de plus, seulement alors).
 */
async function maledictionsDuSacEcrit(supabase: TypedClient, p: { existing: BlockRow; row: BlockRow; changedBy: string }): Promise<void> {
  const avant = zInventoryBlockData.safeParse(p.existing.data);
  const apres = zInventoryBlockData.safeParse(p.row.data);
  if (!avant.success || !apres.success) return;
  const maudites: { id: string; curse_known: true }[] = [];
  for (const item of apres.data.items) {
    const a = avant.data.items.find((x) => x.id === item.id);
    const geste = item.attuned === true && a?.attuned !== true ? "attune" : item.equipped === true && a?.equipped !== true ? "don" : null;
    if (!geste) continue;
    try {
      const r = await declencherApresLeGeste(supabase, { entityId: p.existing.entity_id, campaignId: null, item, geste });
      if (r && !item.curse_known) maudites.push({ id: item.id, curse_known: true });
    } catch (e) {
      console.error("[V4-95] Malédiction d'objet non posée", item.id, e);
    }
  }
  if (maudites.length === 0) return;
  const data = { ...apres.data, items: apres.data.items.map((i) => (maudites.some((m) => m.id === i.id) ? { ...i, curse_known: true as const } : i)) };
  const ecrit = await updateBlockWithVersionCheck(supabase, { id: p.row.id, expectedVersion: p.row.version, display: p.row.display, data: data as unknown as Json, visibilityLevel: p.row.visibility_level, visibilityScopeId: p.row.visibility_scope_id });
  if (!ecrit) console.error("[V4-95] Ligne maudite non marquée (version changée)", p.row.id);
}

export interface BlockChangeInput {
  id: string;
  version: number;
  display: Json;
  data: unknown;
  visibilityLevel: string;
  visibilityScopeId: string | null;
  displayOrder: number;
}

export type SaveEntityBlocksResult =
  | { ok: true; blocks: VisibleBlock[] }
  | { ok: false; reason: "conflict" | "not_found" | "forbidden" };

/**
 * V3.1-31 — l'enregistrement de l'editeur plein ecran : plusieurs blocs d'une
 * fiche, contenu et ordre, en UNE ecriture. Tout ou rien (`save_entity_blocks`,
 * une transaction) : une version perimee annule l'ensemble.
 *
 * Memes barrieres que `updateBlockContent`, dans le meme ordre : le droit
 * d'ecrire avant toute validation (un refus ne depend pas de la forme des
 * donnees), puis chaque bloc doit appartenir a CETTE fiche, puis chaque
 * `data` est validee par le schema de son type (`ZodError` remonte : 400).
 * Une seule revision de l'entite pour tout l'enregistrement.
 */
export async function saveEntityBlocks(
  supabase: TypedClient,
  params: { entityId: string; changes: BlockChangeInput[]; changedBy: string }
): Promise<SaveEntityBlocksResult> {
  const allowed = await canUserEditEntityById(supabase, { entityId: params.entityId, userId: params.changedBy });
  if (!allowed) return { ok: false, reason: "forbidden" };

  // Lus sous la RLS du lecteur : un bloc qu'il ne voit pas est « introuvable ».
  const existants = new Map((await listBlocksForEntity(supabase, params.entityId)).map((b) => [b.id, b]));
  const valides: { existing: BlockRow; change: BlockChangeInput; validatedData: unknown }[] = [];
  for (const change of params.changes) {
    const existing = existants.get(change.id);
    if (!existing) return { ok: false, reason: "not_found" };
    if (!isBlockType(existing.block_type)) throw new Error(`Type de bloc inconnu en base : ${existing.block_type}`);
    const schema = dataSchemaForBlockType(existing.block_type);
    if (!schema) throw new Error(`Type de bloc inconnu : "${existing.block_type}".`);
    valides.push({ existing, change, validatedData: await avantEcritureBloc(supabase, existing, schema.parse(change.data), params.changedBy) });
  }

  const rows = await saveEntityBlocksBatch(
    supabase,
    params.entityId,
    valides.map(({ existing, change, validatedData }) => ({
      id: change.id,
      version: change.version,
      display: change.display,
      data: validatedData as Json,
      ...imposedVisibility(existing.block_type, change),
      displayOrder: change.displayOrder,
    }))
  );
  if (!rows) return { ok: false, reason: "conflict" };

  await recordBlockRevision(supabase, params.entityId, params.changedBy, "user");
  const parId = new Map(rows.map((r) => [r.id, r]));
  for (const { existing, validatedData } of valides) {
    const row = parId.get(existing.id);
    if (row) await apresEcritureBloc(supabase, { existing, row, validatedData, changedBy: params.changedBy });
  }
  return { ok: true, blocks: rows.map(toVisibleBlock) };
}

export async function reorderBlock(
  supabase: TypedClient,
  params: { id: string; expectedVersion: number; displayOrder: number; changedBy: string }
): Promise<{ ok: true; block: VisibleBlock } | { ok: false; reason: "conflict" | "not_found" | "forbidden" }> {
  const existing = await getBlockById(supabase, params.id);
  if (!existing) return { ok: false, reason: "not_found" };
  const allowed = await canUserEditEntityById(supabase, { entityId: existing.entity_id, userId: params.changedBy });
  if (!allowed) return { ok: false, reason: "forbidden" };

  const row = await updateBlockDisplayOrder(supabase, params);
  if (!row) return { ok: false, reason: "conflict" };
  return { ok: true, block: toVisibleBlock(row) };
}

export async function deleteBlock(
  supabase: TypedClient,
  id: string,
  changedBy: string
): Promise<{ ok: true } | { ok: false; reason: "forbidden" }> {
  const existing = await getBlockById(supabase, id);
  if (!existing) return { ok: true }; // idempotent (voir l'appelant) : rien a faire n'est pas un refus
  const allowed = await canUserEditEntityById(supabase, { entityId: existing.entity_id, userId: changedBy });
  if (!allowed) return { ok: false, reason: "forbidden" };

  // Bloc `image` (V2-L1) : `block_images` est cascade-supprimee avec le
  // bloc (FK `on delete cascade`), mais son `asset_id` ne l'est jamais —
  // l'asset (Storage) doit etre retire explicitement ici, sous peine d'un
  // orphelin permanent dans le bucket a chaque suppression de bloc image.
  const assetId = existing.block_type === "image" ? await getBlockImageAssetId(supabase, id) : null;

  await repoDeleteBlock(supabase, id);
  if (assetId) await deleteAsset(supabase, assetId);
  // V3.1-128 : un bloc `map` porte ses images dans ses donnees ; elles ne
  // partent que si aucun autre bloc (fiche ou bloc duplique) ne les designe.
  if (existing.block_type === "map") {
    for (const mapAssetId of imagesAbandonnees(existing.data, null)) {
      await deleteAssetIfUnreferenced(supabase, mapAssetId);
    }
  }
  await recordBlockRevision(supabase, existing.entity_id, changedBy);
  return { ok: true };
}
