import "server-only";
import { listKeepItemEffectsForEntity } from "@/src/server/repos/activeEffects";
import { lignesQuiSeSeparent, refusDeSeSeparer } from "@/src/core/rules/maledictions";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { appliquerLeSavoir } from "@/src/core/butin/savoir";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { objetsQuiQuittentLaMain } from "@/src/core/rules/durableEffects";
import { listBlocksForEntity } from "@/src/server/repos/blocks";
import { updateBlockContent } from "@/src/server/services/blocks";
import { deleteEffectsBoundToItems } from "@/src/server/repos/activeEffects";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-24 (ADR 0036 §1) — lire et écrire le bloc `inventory` avec contrôle de
 * version. Feuille sans dépendance vers les actions de fiche, pour que
 * l'expiration des effets (une torche consumée, V4-187) puisse écrire le sac
 * sans cycle d'imports ; `inventoryActions` la réexporte.
 */
/** `kept_item` (V4-118, H12) : un effet retient l'objet (restriction `keep_item`), il ne quitte pas le porteur. */
export type InventoryActionError = "not_found" | "forbidden" | "conflict" | "insufficient_funds" | "item_not_found" | "unknown_coin" | "kept_item";

export interface InventoryActionOutcome {
  /** Le bloc tel qu'il est écrit — de quoi rafraîchir l'écran sans le recharger (`onBlockRefreshed`). */
  block: { id: string; version: number; data: InventoryBlockData };
}

export const EMPTY_INVENTORY: InventoryBlockData = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };

export interface LoadedInventory {
  /** V4-146 : la fiche qui porte le sac (les effets liés à ses objets). */
  entityId: string;
  id: string;
  version: number;
  display: Json;
  data: InventoryBlockData;
  visibilityLevel: string;
  visibilityScopeId: string | null;
}

/** Le bloc `inventory` de l'entité, ou `null` si elle n'en a pas encore. */
export async function loadInventory(supabase: TypedClient, entityId: string): Promise<LoadedInventory | null> {
  const row = (await listBlocksForEntity(supabase, entityId)).find((b) => b.block_type === "inventory");
  if (!row) return null;
  return {
    entityId,
    id: row.id,
    version: row.version,
    display: row.display,
    data: row.data as unknown as InventoryBlockData,
    visibilityLevel: row.visibility_level,
    visibilityScopeId: row.visibility_scope_id,
  };
}

export async function writeInventory(
  supabase: TypedClient,
  current: LoadedInventory,
  nextData: InventoryBlockData,
  actorUserId: string
): Promise<InventoryActionOutcome | { error: InventoryActionError }> {
  // V4-137 : une arme de pacte invoquée qui quitte la main disparaît (le lien tombe avec elle, ci-dessous).
  // V4-407 : ce qu'on a reconnu sur un objet se voit aussitôt sur tous ceux du sac.
  let next = appliquerLeSavoir(nextData);
  if (next.items.some((i) => i.conjured === "pact" && i.equipped !== true)) next = { ...next, items: next.items.filter((i) => i.conjured !== "pact" || i.equipped === true) };
  // V4-118 (H12) : un objet retenu par un effet (`keep_item`) ne quitte ni le sac ni la main. Lu seulement quand une ligne s'en va ou s'ôte.
  const separees = lignesQuiSeSeparent(current.data.items, next.items);
  if (separees.length > 0) {
    const retiennent = (await listKeepItemEffectsForEntity(supabase, current.entityId)).flatMap((r) => effectFromRow(r, current.entityId) ?? []);
    if (separees.some((id) => refusDeSeSeparer(id, retiennent) !== null)) return { error: "kept_item" };
  }
  const result = await updateBlockContent(supabase, {
    id: current.id,
    expectedVersion: current.version,
    display: current.display,
    data: next,
    visibilityLevel: current.visibilityLevel,
    visibilityScopeId: current.visibilityScopeId,
    changedBy: actorUserId,
  });
  if (!result.ok) return { error: result.reason === "forbidden" ? "forbidden" : result.reason === "conflict" ? "conflict" : "not_found" };
  // V4-146 : un effet lié à une arme (Arme sacrée) tombe quand elle quitte la main ; l'inventaire est déjà écrit.
  const laches = objetsQuiQuittentLaMain(current.data.items, next.items);
  if (laches.length > 0) {
    try {
      await deleteEffectsBoundToItems(supabase, { entityId: current.entityId, itemRefs: laches });
    } catch (e) {
      console.error("Effets liés aux objets lâchés non retirés", current.entityId, laches, e);
    }
  }
  return { block: { id: result.block.id, version: result.block.version, data: next } };
}


/**
 * V4-93 — change le sac d'une entité par une fonction pure (les munitions
 * rendues après un combat). Sans sac, rien ; un conflit de version est rendu
 * tel quel, l'appelant le dit au journal.
 */
export async function modifierLeSac(
  supabase: TypedClient,
  params: { entityId: string; actorUserId: string; changer: (inv: InventoryBlockData) => InventoryBlockData },
): Promise<InventoryActionOutcome | { error: InventoryActionError } | null> {
  const current = await loadInventory(supabase, params.entityId);
  if (!current) return null;
  return writeInventory(supabase, current, params.changer(current.data), params.actorUserId);
}

