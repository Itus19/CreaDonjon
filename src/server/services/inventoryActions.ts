import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { applyCurrencyDelta, isStandardCoin, type CurrencyDelta, type CurrencySystem } from "@/src/core/rules/currency";
import { zInventoryBlockData, type InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { settleTrade, type Trade, type TradeMissing } from "@/src/core/rules/trade";
import { listBlocksByTypeForEntities, listBlocksForEntity } from "@/src/server/repos/blocks";
import { createBlock, updateBlockContent } from "@/src/server/services/blocks";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { objetsQuiQuittentLaMain } from "@/src/core/rules/durableEffects";
import { deleteEffectsBoundToItems } from "@/src/server/repos/activeEffects";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-24 (ADR 0036 §1) — les pièces et l'équipement restent dans le bloc
 * `inventory` ; ces services en sont le seul chemin d'écriture depuis la fiche
 * et la Table. Ils relisent le bloc, appliquent la règle du noyau
 * (`applyCurrencyDelta` : `depositCoins` / `spendCoins`, platine et électrum hors du
 * regroupement) et l'écrivent avec contrôle de version, par `updateBlockContent` :
 * droit d'édition de l'entité, validation Zod du bloc et UNE révision par geste
 * (l'économie de campagne et le journal lisent le porte-monnaie dans les
 * révisions). Jamais un renvoi du bloc entier par le client.
 */
export type InventoryActionError = "not_found" | "forbidden" | "conflict" | "insufficient_funds" | "item_not_found" | "unknown_coin";

export interface InventoryActionOutcome {
  /** Le bloc tel qu'il est écrit — de quoi rafraîchir l'écran sans le recharger (`onBlockRefreshed`). */
  block: { id: string; version: number; data: InventoryBlockData };
}

const EMPTY_INVENTORY: InventoryBlockData = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };

interface LoadedInventory {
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
async function loadInventory(supabase: TypedClient, entityId: string): Promise<LoadedInventory | null> {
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

async function writeInventory(
  supabase: TypedClient,
  current: LoadedInventory,
  nextData: InventoryBlockData,
  actorUserId: string
): Promise<InventoryActionOutcome | { error: InventoryActionError }> {
  // V4-137 : une arme de pacte invoquée qui quitte la main disparaît (le lien tombe avec elle, ci-dessous).
  let next = nextData;
  if (next.items.some((i) => i.conjured === "pact" && i.equipped !== true)) next = { ...next, items: next.items.filter((i) => i.conjured !== "pact" || i.equipped === true) };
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
 * Dépôt (delta positif) et dépense (delta négatif) par pièce. Refus sans rien
 * écrire (`insufficient_funds`) si le total ne suffit pas, même en cassant de
 * plus grosses pièces. Une fiche sans bloc `inventory` en reçoit un à la volée
 * pour un dépôt, comme l'écran le faisait avant.
 *
 * V3.1-218 (ADR 0102) : selon le système monétaire de la fiche
 * (`readCurrencySystemForEntity`). Une pièce ni du système ni des cinq du SRD
 * est refusée (`unknown_coin`) : on ne crée pas une pièce par une faute de frappe.
 */
export async function changeCurrency(
  supabase: TypedClient,
  params: { entityId: string; delta: CurrencyDelta; actorUserId: string; system: CurrencySystem }
): Promise<InventoryActionOutcome | { error: InventoryActionError }> {
  const known = new Set(params.system.coins.map((c) => c.key));
  if (Object.keys(params.delta).some((k) => !known.has(k) && !isStandardCoin(k))) return { error: "unknown_coin" };
  let current = await loadInventory(supabase, params.entityId);
  const base = current?.data ?? EMPTY_INVENTORY;
  const currency = applyCurrencyDelta(base.currency, params.delta, params.system);
  if (!currency) return { error: "insufficient_funds" };

  if (!current) {
    const created = await createInventory(supabase, params.entityId, params.actorUserId);
    if ("error" in created) return created;
    current = created;
  }
  return writeInventory(supabase, current, { ...base, currency }, params.actorUserId);
}

/** Pose un bloc `inventory` vide sur une fiche qui n'en a pas (dépôt, achat). */
async function createInventory(supabase: TypedClient, entityId: string, actorUserId: string): Promise<LoadedInventory | { error: InventoryActionError }> {
  const created = await createBlock(supabase, {
    entityId,
    blockType: "inventory",
    label: "Inventaire",
    visibilityLevel: "public",
    visibilityScopeId: null,
    createdBy: actorUserId,
  });
  if (!created.ok) return { error: created.reason === "forbidden" ? "forbidden" : "conflict" };
  return {
    entityId,
    id: created.block.id,
    version: created.block.version,
    display: created.block.display as unknown as Json,
    data: EMPTY_INVENTORY,
    visibilityLevel: created.block.visibilityLevel,
    visibilityScopeId: created.block.visibilityScopeId,
  };
}

/**
 * V3.2-8 (ADR 0110) — règle un échange (`settleTrade`) et l'écrit : une
 * révision du bloc `inventory`, par le même chemin que la bourse. Un échange
 * court n'écrit rien et rend ce qui manque : ce n'est pas une erreur, c'est
 * un fait du tour (V3.2-10). Les identifiants des objets reçus sont tirés ici
 * (`crypto.randomUUID`), jamais par le client.
 */
export async function applyTrade(
  supabase: TypedClient,
  params: { entityId: string; trade: Trade; actorUserId: string; system: CurrencySystem }
): Promise<InventoryActionOutcome | { status: "short"; missing: TradeMissing[] } | { error: InventoryActionError }> {
  let current = await loadInventory(supabase, params.entityId);
  const outcome = settleTrade(current?.data ?? EMPTY_INVENTORY, params.trade, () => crypto.randomUUID(), params.system);
  if (outcome.status === "short") return outcome;
  if (!current) {
    const created = await createInventory(supabase, params.entityId, params.actorUserId);
    if ("error" in created) return created;
    current = created;
  }
  return writeInventory(supabase, current, outcome.inventory, params.actorUserId);
}

/**
 * V3.2-8 — l'inventaire d'une fiche tel qu'il est en base, pour l'annulation
 * d'un tour (`undo_before`). Une seule lecture ciblée (bloc `inventory`) ;
 * `null` si la fiche n'en a pas encore.
 */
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

export async function readInventorySnapshot(supabase: TypedClient, entityId: string): Promise<InventoryBlockData | null> {
  const row = (await listBlocksByTypeForEntities(supabase, [entityId], "inventory"))[0];
  if (!row) return null;
  const parsed = zInventoryBlockData.safeParse(row.data);
  if (!parsed.success) {
    console.error("Inventaire illisible, non relevé pour l'annulation", entityId, parsed.error.issues);
    return null;
  }
  return parsed.data;
}

/**
 * V3.2-8 — « Annuler ce tour » remet l'inventaire relevé au début du tour.
 * `null` relevé : la fiche n'avait pas d'inventaire, il revient vide. Rien
 * n'est écrit si l'inventaire n'a pas bougé (pas de révision inutile).
 * Rend `true` si une écriture a eu lieu.
 */
export async function restoreInventory(
  supabase: TypedClient,
  params: { entityId: string; before: InventoryBlockData | null; actorUserId: string }
): Promise<boolean> {
  const current = await loadInventory(supabase, params.entityId);
  if (!current) return false;
  const target = params.before ?? EMPTY_INVENTORY;
  if (JSON.stringify(current.data) === JSON.stringify(target)) return false;
  const written = await writeInventory(supabase, current, target, params.actorUserId);
  if ("error" in written) {
    console.error("Inventaire non restauré à l'annulation", params.entityId, written.error);
    return false;
  }
  return true;
}

/** Équipe ou déséquipe un objet de l'inventaire. */
export async function setItemEquipped(
  supabase: TypedClient,
  params: { entityId: string; itemId: string; equipped?: boolean; attuned?: boolean; actorUserId: string }
): Promise<InventoryActionOutcome | { error: InventoryActionError | "attunement_full"; limit?: number }> {
  const current = await loadInventory(supabase, params.entityId);
  if (!current) return { error: "item_not_found" };
  if (!current.data.items.some((item) => item.id === params.itemId)) return { error: "item_not_found" };
  // V4-125 : trois objets harmonisés au plus (règles 2024), quatre avec Utilisation d'objets magiques (Voleur 13).
  // La fiche n'est lue que pour une harmonisation de plus.
  const dejaHarmonises = current.data.items.filter((item) => item.attuned && item.id !== params.itemId).length;
  if (params.attuned === true && dejaHarmonises >= 3) {
    const ctx = await resolveCharacterActionContext(supabase, params.entityId, null, "fr");
    const limite = ctx?.sheet.attunementSlots ?? 3;
    if (dejaHarmonises >= limite) return { error: "attunement_full", limit: limite };
  }
  // AG-19 : l'harmonisation se coche au même endroit que l'équipement.
  const changement = { ...(params.equipped !== undefined ? { equipped: params.equipped } : {}), ...(params.attuned !== undefined ? { attuned: params.attuned } : {}) };
  const items = current.data.items.map((item) => (item.id === params.itemId ? { ...item, ...changement } : item));
  return writeInventory(supabase, current, { ...current.data, items }, params.actorUserId);
}

/**
 * V3.2-80 — Cache un objet porté, avec le DD secret pour le trouver, ou le
 * remet en vue. `concealDc` est retiré quand l'objet redevient visible.
 */
export async function setItemConcealment(
  supabase: TypedClient,
  params: { entityId: string; itemId: string; concealed: boolean; concealDc?: number; actorUserId: string }
): Promise<InventoryActionOutcome | { error: InventoryActionError }> {
  const current = await loadInventory(supabase, params.entityId);
  if (!current) return { error: "item_not_found" };
  if (!current.data.items.some((item) => item.id === params.itemId)) return { error: "item_not_found" };
  const items = current.data.items.map((item) => {
    if (item.id !== params.itemId) return item;
    const reste = { ...item };
    delete reste.conceal_dc;
    return params.concealed ? { ...reste, concealed: true, ...(params.concealDc !== undefined ? { conceal_dc: params.concealDc } : {}) } : { ...reste, concealed: false };
  });
  return writeInventory(supabase, current, { ...current.data, items }, params.actorUserId);
}


/**
 * V4-137 (Pacte de la lame) — l'arme de pacte invoquée : une arme de la règle
 * `weaponKey`, posée tenue en main (`conjured: "pact"`). Les armes invoquées
 * avant restent tant que le nouveau lien n'est pas posé : le service les retire
 * ensuite (`retirerArmesDePacteInvoquees`), pour qu'un refus ne coûte pas l'ancienne.
 * Une écriture du sac.
 */
export async function poserArmeDePacteInvoquee(
  supabase: TypedClient,
  params: { entityId: string; weaponKey: string; actorUserId: string; newId: string }
): Promise<{ itemId: string } | { error: InventoryActionError }> {
  const current = await loadInventory(supabase, params.entityId);
  if (!current) return { error: "item_not_found" };
  const items = [...current.data.items, { id: params.newId, ref: { kind: "rule" as const, key: params.weaponKey }, qty: 1, equipped: true, conjured: "pact" as const }];
  const ecrit = await writeInventory(supabase, current, { ...current.data, items }, params.actorUserId);
  return "error" in ecrit ? ecrit : { itemId: params.newId };
}

/**
 * V4-137 — le lien rompu : les armes de pacte invoquées disparaissent, sauf
 * `garder` (la nouvelle) ; avec `seulement`, celle-là seule (un lien refusé).
 * Une écriture, seulement s'il y a quelque chose à retirer.
 */
export async function retirerArmesDePacteInvoquees(supabase: TypedClient, params: { entityId: string; actorUserId: string; garder?: string; seulement?: string }): Promise<void> {
  const current = await loadInventory(supabase, params.entityId);
  const part = (i: { id: string; conjured?: "pact" }) => i.conjured === "pact" && i.id !== params.garder && (params.seulement === undefined || i.id === params.seulement);
  if (!current || !current.data.items.some(part)) return;
  const ecrit = await writeInventory(supabase, current, { ...current.data, items: current.data.items.filter((i) => !part(i)) }, params.actorUserId);
  if ("error" in ecrit) throw new Error(`Armes de pacte invoquées non retirées : ${ecrit.error}`);
}
