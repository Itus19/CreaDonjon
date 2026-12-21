import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Activation } from "@/src/core/schemas/rule-blocks/playable";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { armeNommeeDansLaPhrase, armesLieesA, convoquerLArme, lierUneArme, type RefusDeLien } from "@/src/core/rules/armesLiees";
import { getActiveCombatForCampaign } from "@/src/server/repos/combats";
import { listEntitiesHoldingItem, listEntitiesHoldingItemsBondedTo } from "@/src/server/repos/blocks";
import { itemLabel, type CharacterActionContext } from "@/src/server/services/characterActions";
import { loadInventory, writeInventory } from "@/src/server/services/sacEcriture";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-197 (Arme occulte) — les briques `bond_weapon` et `summon_bonded` d'une activation, côté serveur : l'arme choisie
 * (la rangée du panneau, ou la phrase du solo) est vérifiée AVANT toute dépense, puis le sac s'écrit après. Le lien
 * vit sur la ligne du sac (`bonded_to`) ; la convocation la reprend même dans le sac d'une autre créature.
 */

export type LienDArme =
  | { ok: true; genre: "lier"; itemId: string; nom: string; max: number; renonce?: string; nomRenonce?: string }
  | { ok: true; genre: "convoquer"; itemId: string; nom: string; chez: string | null }
  | { ok: false; reason: "bond_in_combat" | "bond_refused" | "weapon_not_bonded"; detail?: string };

type Ligne = InventoryItem & { bonded_to?: string; equipped?: boolean };

function estUneArme(item: InventoryItem, ctx: Pick<CharacterActionContext, "weaponByKey">): boolean {
  const ref = (item as { ref?: { kind: string; key?: string } }).ref;
  return ref?.kind === "rule" && typeof ref.key === "string" && Boolean(ctx.weaponByKey[ref.key]);
}

export async function preparerLeLienDArme(
  supabase: TypedClient,
  p: { activation: Activation; ctx: CharacterActionContext; entityId: string; campaignId: string; objetDuSac?: string; renonce?: string; phrase?: string },
): Promise<LienDArme | null> {
  const items = (p.ctx.inventoryData?.items ?? []) as Ligne[];
  const nom = (i: InventoryItem) => itemLabel(i, p.ctx.ruleNameByKey);

  if (p.activation.bond_weapon) {
    // « Au cours d'un Repos court » : un rituel d'une heure, jamais en plein combat.
    if ((await getActiveCombatForCampaign(supabase, p.campaignId))?.status === "running") return { ok: false, reason: "bond_in_combat" };
    const libres = items.filter((i) => i.bonded_to !== p.entityId && estUneArme(i, p.ctx));
    const itemId = p.objetDuSac ?? armeNommeeDansLaPhrase(libres.map((i) => ({ id: i.id, nom: nom(i) })), p.phrase);
    const arme = itemId ? items.find((i) => i.id === itemId) : undefined;
    if (!arme || !estUneArme(arme, p.ctx)) return { ok: false, reason: "bond_refused", detail: "item_not_found" satisfies RefusDeLien };
    const liees = armesLieesA(items, p.entityId).filter((i) => i.id !== arme.id);
    const renonce = p.renonce ?? (liees.length >= p.activation.bond_weapon.max ? (armeNommeeDansLaPhrase(liees.map((i) => ({ id: i.id, nom: nom(i) })), p.phrase) ?? undefined) : undefined);
    const essai = lierUneArme(items, { itemId: arme.id, moi: p.entityId, max: p.activation.bond_weapon.max, ...(renonce ? { renonce } : {}) });
    if (!essai.ok) return { ok: false, reason: "bond_refused", detail: essai.reason };
    const quittee = renonce ? items.find((i) => i.id === renonce) : undefined;
    return { ok: true, genre: "lier", itemId: arme.id, nom: nom(arme), max: p.activation.bond_weapon.max, ...(quittee ? { renonce: quittee.id, nomRenonce: nom(quittee) } : {}) };
  }

  if (p.activation.summon_bonded) {
    // Les candidates : les armes liées de son sac qui ne sont pas en main, puis celles qu'une autre créature tient.
    const candidates: { id: string; nom: string; chez: string | null }[] = items
      .filter((i) => i.bonded_to === p.entityId && i.equipped !== true)
      .map((i) => ({ id: i.id, nom: nom(i), chez: null }));
    const ailleurs = p.objetDuSac && candidates.some((c) => c.id === p.objetDuSac) ? [] : p.objetDuSac ? await listEntitiesHoldingItem(supabase, p.objetDuSac) : await listEntitiesHoldingItemsBondedTo(supabase, p.entityId);
    for (const autre of ailleurs.filter((id) => id !== p.entityId)) {
      const sac = await loadInventory(supabase, autre);
      for (const i of (sac?.data.items ?? []) as Ligne[]) if (i.bonded_to === p.entityId) candidates.push({ id: i.id, nom: nom(i), chez: autre });
    }
    const itemId = p.objetDuSac ?? armeNommeeDansLaPhrase(candidates, p.phrase);
    const choisie = candidates.find((c) => c.id === itemId);
    if (!choisie) return { ok: false, reason: "weapon_not_bonded", ...(itemId ? { detail: itemId } : {}) };
    return { ok: true, genre: "convoquer", itemId: choisie.id, nom: choisie.nom, chez: choisie.chez };
  }
  return null;
}

/** Écrit le lien ou la convocation (après la dépense) ; rend les phrases du journal. Un sac fermé à l'appelant laisse la main au MJ. */
export async function ecrireLeLienDArme(supabase: TypedClient, lien: Extract<LienDArme, { ok: true }>, p: { entityId: string; entityName: string; callerId: string }): Promise<string[]> {
  const mien = await loadInventory(supabase, p.entityId);
  if (!mien) return [`${lien.nom} : sac introuvable, le MJ tranche.`];
  if (lien.genre === "lier") {
    const essai = lierUneArme(mien.data.items as Ligne[], { itemId: lien.itemId, moi: p.entityId, max: lien.max, ...(lien.renonce ? { renonce: lien.renonce } : {}) });
    const ecrit = essai.ok ? await writeInventory(supabase, mien, { ...mien.data, items: essai.items }, p.callerId) : { error: essai.reason };
    if ("error" in ecrit) return [`${lien.nom} : le sac a changé entre-temps, le lien n'est pas posé (${ecrit.error}).`];
    return [`${lien.nom} est désormais liée à ${p.entityName}${lien.nomRenonce ? ` ; le lien avec ${lien.nomRenonce} tombe` : ""}.`];
  }
  let items = mien.data.items as Ligne[];
  if (lien.chez) {
    // Reprise dans le sac d'une autre créature : la ligne quitte son sac, puis entre dans le sien, en main.
    const autre = await loadInventory(supabase, lien.chez);
    const ligne = (autre?.data.items as Ligne[] | undefined)?.find((i) => i.id === lien.itemId && i.bonded_to === p.entityId);
    if (!autre || !ligne) return [`${lien.nom} n'est plus là où elle était : le MJ la rend à la main.`];
    const retire = await writeInventory(supabase, autre, { ...autre.data, items: autre.data.items.filter((i) => i.id !== lien.itemId) }, p.callerId);
    if ("error" in retire) return [`${lien.nom} revient dans la main de ${p.entityName}, mais le sac de la créature qui la tenait est fermé ici : le MJ la rend.`];
    items = [...items.filter((i) => i.id !== lien.itemId), { ...ligne, equipped: false }];
  }
  const essai = convoquerLArme(items, { itemId: lien.itemId, moi: p.entityId });
  const ecrit = essai.ok ? await writeInventory(supabase, mien, { ...mien.data, items: essai.items }, p.callerId) : { error: essai.reason };
  if ("error" in ecrit) return [`${lien.nom} : le sac a changé entre-temps, l'arme n'est pas remise en main (${ecrit.error}).`];
  return [`${lien.nom} revient dans la main de ${p.entityName}.`];
}
