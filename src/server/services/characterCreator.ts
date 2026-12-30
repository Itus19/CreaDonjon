import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { CharacterBlockData } from "@/src/core/schemas/blocks/character";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import type { SpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import { defaultBlockDisplay, type BlockType } from "@/src/core/schemas/blocks/registry";
import { createEntity, updateEntity, type UpdateEntityResult } from "@/src/server/services/entities";
import { getEntityById } from "@/src/server/repos/entities";
import { insertBlock, listBlocksForEntity, updateBlockWithVersionCheck, type BlockRow } from "@/src/server/repos/blocks";
import type { EntitySummary } from "@/src/server/repos/entities";
import { canUserEditEntity } from "@/src/server/services/permissions";
import { claimCampaignCharacter } from "@/src/server/repos/campaigns";
import { ecrireLaFoi } from "@/src/server/services/foiDuPersonnage";
import { descriptionEnBlocTexte, type ParagrapheDescription } from "@/src/core/entities/descriptionPersonnage";

type TypedClient = SupabaseClient<Database>;

/**
 * Cree l'entite et les blocs issus de l'assistant de creation de personnage
 * (specs/wiki-liens-et-personnages.md §B8, ecran MJ V2-G1). Meme visibilite
 * par defaut que "+ Personnage" dans `EntityBlocks.tsx` (public, aucune
 * portee) — l'assistant ne fait que preremplir un bloc que le MJ pourra
 * rouvrir et retoucher comme n'importe quel autre.
 *
 * `character`/`inventory` sont deja valides par
 * `createCharacterFromWizardSchema` (Zod, cote appelant) — pas de deuxieme
 * validation ici, `insertBlock` accepte du JSON brut par construction (meme
 * contrat que `createBlock`, qui lui utilise `defaultBlockData()`).
 */
export async function createCharacterFromWizard(
  supabase: TypedClient,
  params: {
    worldId: string;
    createdBy: string;
    name: string;
    character: CharacterBlockData;
    inventory: InventoryBlockData | undefined;
    spellcasting: SpellcastingBlockData | undefined;
    /**
     * V3.1-100 : une joueuse crée SON personnage. La fiche est réclamée dans
     * cette campagne AVANT d'écrire les blocs : sans cela, la joueuse n'a pas
     * encore le droit d'écrire sur une fiche qu'elle vient de créer
     * (`app.can_edit_entity`). Absent : création par le MJ, rien à réclamer.
     */
    claimInCampaignId?: string;
    /** V3.2-104 : l'étape « Description », qui devient le bloc Texte de la fiche. */
    description?: readonly ParagrapheDescription[];
    /** V4-326 : la foi choisie, écrite dans l'infobox de la page (là où les temples la lisent). */
    faith?: string;
  }
): Promise<EntitySummary> {
  const entity = await createEntity(supabase, {
    worldId: params.worldId,
    createdBy: params.createdBy,
    name: params.name,
    entityKind: "character",
    aliases: [],
  });

  if (params.claimInCampaignId) {
    const claimed = await claimCampaignCharacter(supabase, { campaignId: params.claimInCampaignId, entityId: entity.id });
    if (!claimed) throw new Error("Réclamation de la fiche tout juste créée refusée (invariant : elle n'est liée à personne).");
  }

  if (params.faith?.trim()) await ecrireLaFoi(supabase, { entityId: entity.id, foi: params.faith, userId: params.createdBy, pageNeuve: true });

  // V3.2-104 : avant la fiche jouable, comme la description d'une page ; c'est là que la narration lit l'apparence.
  const texte = params.description ? descriptionEnBlocTexte(params.description, () => crypto.randomUUID()) : null;
  if (texte && texte.segments.length > 0) {
    await insertBlock(supabase, {
      entityId: entity.id,
      blockType: "text",
      display: defaultBlockDisplay("text", "Description"),
      data: texte as unknown as Json,
      displayOrder: 500,
      visibilityLevel: "public",
      visibilityScopeId: null,
      createdBy: params.createdBy,
    });
  }

  await insertBlock(supabase, {
    entityId: entity.id,
    blockType: "character",
    display: defaultBlockDisplay("character", "Personnage"),
    data: params.character as Json,
    displayOrder: 1000,
    visibilityLevel: "public",
    visibilityScopeId: null,
    createdBy: params.createdBy,
  });

  if (params.inventory && params.inventory.items.length > 0) {
    await insertBlock(supabase, {
      entityId: entity.id,
      blockType: "inventory",
      display: defaultBlockDisplay("inventory", "Inventaire"),
      data: params.inventory as Json,
      displayOrder: 2000,
      visibilityLevel: "public",
      visibilityScopeId: null,
      createdBy: params.createdBy,
    });
  }

  if (params.spellcasting && params.spellcasting.known.length > 0) {
    await insertBlock(supabase, {
      entityId: entity.id,
      blockType: "spellcasting",
      display: defaultBlockDisplay("spellcasting", "Incantation"),
      data: params.spellcasting as Json,
      displayOrder: 3000,
      visibilityLevel: "public",
      visibilityScopeId: null,
      createdBy: params.createdBy,
    });
  }

  return entity;
}

/**
 * Met a jour le bloc `data` d'un type donne s'il existe deja (ecrase en
 * place, meme si la nouvelle donnee est "vide" — `overwriteCharacterFromWizard`
 * ci-dessous doit vraiment ECRASER, pas fusionner), sinon en cree un
 * seulement si `data` n'est pas vide (`shouldCreateIfMissing`) — memes
 * regles que `createCharacterFromWizard` : ne jamais poser un bloc
 * inventaire/incantation vide qu'un "+ Personnage" tout seul n'aurait pas.
 */
async function upsertWizardBlock(
  supabase: TypedClient,
  params: {
    entityId: string;
    existingBlocks: BlockRow[];
    blockType: BlockType;
    label: string;
    displayOrder: number;
    data: unknown;
    shouldCreateIfMissing: boolean;
    createdBy: string;
  }
): Promise<void> {
  const found = params.existingBlocks.find((b) => b.block_type === params.blockType);
  if (found) {
    await updateBlockWithVersionCheck(supabase, {
      id: found.id,
      expectedVersion: found.version,
      display: found.display,
      data: params.data as Json,
      visibilityLevel: found.visibility_level,
      visibilityScopeId: found.visibility_scope_id,
    });
    return;
  }
  if (!params.shouldCreateIfMissing) return;
  await insertBlock(supabase, {
    entityId: params.entityId,
    blockType: params.blockType,
    display: defaultBlockDisplay(params.blockType, params.label),
    data: params.data as Json,
    displayOrder: params.displayOrder,
    visibilityLevel: "public",
    visibilityScopeId: null,
    createdBy: params.createdBy,
  });
}

/**
 * Ecrase une entite EXISTANTE avec le resultat de l'assistant (retour
 * utilisateur : "Assistant de creation" lance depuis une fiche) — jamais de
 * nouvelle entite, jamais de changement de slug (independant du nom,
 * specs verifiees dans `src/server/repos/entities.ts`). Renomme l'entite au
 * nom du personnage et force `entity_kind: "character"` (l'assistant ne
 * produit jamais qu'un personnage), memes types/`entity_kind`/`aliases`
 * actuels preserves sauf le nom — sinon ecrase les blocs
 * `character`/`inventory`/`spellcasting` en place.
 */
export async function overwriteCharacterFromWizard(
  supabase: TypedClient,
  params: {
    entityId: string;
    expectedVersion: number;
    changedBy: string;
    name: string;
    character: CharacterBlockData;
    inventory: InventoryBlockData | undefined;
    spellcasting: SpellcastingBlockData | undefined;
    /** ADR 0130 (2b) : sans inventaire choisi, garde celui que la fiche a déjà (un compagnon qui reprend garde ses affaires). */
    garderInventaireExistant?: boolean;
    /** V4-326 : la foi choisie ; chaîne vide, aucune ; absente, l'assistant ne l'a pas demandée et la page ne change pas. */
    faith?: string;
  }
): Promise<UpdateEntityResult> {
  const current = await getEntityById(supabase, params.entityId);
  if (!current) return { ok: false, reason: "not_found" };

  // V2-M3 (Lot M) : cette fonction ecrase ensuite les blocs directement via
  // le repo (`upsertWizardBlock`), en contournant `blocks.ts` — le seul
  // garde-fou cote service pour tout ce module est donc ici, avant la
  // premiere ecriture. `updateEntity` (appele juste apres) revalide de son
  // cote pour le renommage, mais pas pour les blocs qui suivent.
  const allowed = await canUserEditEntity(supabase, {
    worldId: current.world_id,
    entityId: params.entityId,
    userId: params.changedBy,
  });
  if (!allowed) return { ok: false, reason: "forbidden" };

  const renamed = await updateEntity(supabase, {
    id: params.entityId,
    changedBy: params.changedBy,
    expectedVersion: params.expectedVersion,
    name: params.name,
    entityKind: "character",
    aliases: current.aliases,
    isPublic: current.is_public,
  });
  if (!renamed.ok) return renamed;

  const existingBlocks = await listBlocksForEntity(supabase, params.entityId);

  await upsertWizardBlock(supabase, {
    entityId: params.entityId,
    existingBlocks,
    blockType: "character",
    label: "Personnage",
    displayOrder: 1000,
    data: params.character,
    shouldCreateIfMissing: true,
    createdBy: params.changedBy,
  });

  const garder = params.garderInventaireExistant === true && !params.inventory && existingBlocks.some((b) => b.block_type === "inventory");
  if (!garder) await upsertWizardBlock(supabase, {
    entityId: params.entityId,
    existingBlocks,
    blockType: "inventory",
    label: "Inventaire",
    displayOrder: 2000,
    data: params.inventory ?? { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } },
    shouldCreateIfMissing: Boolean(params.inventory && params.inventory.items.length > 0),
    createdBy: params.changedBy,
  });

  await upsertWizardBlock(supabase, {
    entityId: params.entityId,
    existingBlocks,
    blockType: "spellcasting",
    label: "Incantation",
    displayOrder: 3000,
    data: params.spellcasting ?? { __v: 1, sources: [], known: [], prepared: [], slot_override: null },
    shouldCreateIfMissing: Boolean(params.spellcasting && params.spellcasting.known.length > 0),
    createdBy: params.changedBy,
  });

  if (params.faith !== undefined) await ecrireLaFoi(supabase, { entityId: params.entityId, foi: params.faith, userId: params.changedBy });

  return renamed;
}
