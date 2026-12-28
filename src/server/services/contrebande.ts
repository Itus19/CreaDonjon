import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { FamilleDeDenree } from "@/src/core/economie/familles";
import { interdits } from "@/src/core/economie/marcheNoir";
import { denreeEnGros } from "@/src/core/economie/negoce";
import type { PolitiqueDuLieu } from "@/src/core/economie/politiques";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { LOTS_FR, lotsFr } from "@/src/i18n/denreesFr";
import { applyTrade } from "@/src/server/services/inventoryActions";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-88 — ce que le personnage porte et que la ville interdit : les lots de
 * denrées. Un objet ordinaire (une dague là où le fer est interdit) ne se
 * saisit pas : c'est le commerce que la loi défend, pas l'usage.
 */
export interface LotInterdit {
  id: string;
  famille: FamilleDeDenree;
  qty: number;
  label: string;
}

export function lotsInterdits(items: readonly InventoryItem[], politiques: readonly PolitiqueDuLieu[]): LotInterdit[] {
  const lots = items.flatMap((i): LotInterdit[] => {
    const denree = i.trade_good && i.qty > 0 ? denreeEnGros(i.trade_good) : null;
    return denree ? [{ id: i.id, famille: denree.famille, qty: i.qty, label: lotsFr(LOTS_FR[denree.cle].un.toLowerCase(), i.qty) }] : [];
  });
  return interdits(lots, politiques);
}

/** La garde prend ces lots. Rend ceux qui ont vraiment quitté le sac. */
export async function saisirDesLots(supabase: TypedClient, p: { entityId: string; campaignId: string; callerId: string; lots: readonly LotInterdit[] }): Promise<LotInterdit[]> {
  if (p.lots.length === 0) return [];
  const system = await readCurrencySystemForEntity(supabase, { entityId: p.entityId, campaignId: p.campaignId });
  const ecrit = await applyTrade(supabase, { entityId: p.entityId, trade: { give: p.lots.map((l) => ({ kind: "item" as const, itemId: l.id, qty: l.qty })), receive: [] }, actorUserId: p.callerId, system });
  if ("error" in ecrit || "status" in ecrit) {
    console.error("Saisie de la contrebande non écrite", p.entityId, ecrit);
    return [];
  }
  return [...p.lots];
}
