import "server-only";
import { marquerLaProvenance } from "@/src/core/rules/voyageLointain";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { applyCurrencyDelta, isStandardCoin, type CurrencyDelta, type CurrencySystem } from "@/src/core/rules/currency";
import { poidsDuLien } from "@/src/core/butin/rarete";
import { LIENS_DU_LIVRE, ligneDeliee, ligneQuiSeLie, resteUnLien } from "@/src/core/rules/harmonisation";
import { maledictionDeLaLigne } from "@/src/core/rules/maledictions";
import { zInventoryBlockData, type InventoryBlockData, type InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { settleTrade, type Trade, type TradeMissing } from "@/src/core/rules/trade";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { createBlock } from "@/src/server/services/blocks";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { declencherApresLeGeste, faitDeLaRevelation, naturesDuSac, refusSurObjetMaudit, revelerLaLigne } from "@/src/server/services/maledictionsEtIdentification";
import { aReconnaitre, cleMagique, estNonIdentifie } from "@/src/core/rules/identification";
import { apprendreLaNature } from "@/src/server/services/artefactsJouables";
import { getEntityById } from "@/src/server/repos/entities";
import { EMPTY_INVENTORY, loadInventory, writeInventory, type InventoryActionError, type InventoryActionOutcome, type LoadedInventory } from "@/src/server/services/sacEcriture";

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
export type { InventoryActionError, InventoryActionOutcome } from "@/src/server/services/sacEcriture";
export { modifierLeSac } from "@/src/server/services/sacEcriture";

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
  params: {
    entityId: string;
    trade: Trade;
    actorUserId: string;
    system: CurrencySystem;
    /** V4-196 (G3) : où l'échange a lieu ; les objets reçus le retiennent (l'« objet lié » d'une Téléportation). */
    provenance?: { locationId: string; siteId?: string | null; jour: number };
  }
): Promise<InventoryActionOutcome | { status: "short"; missing: TradeMissing[] } | { error: InventoryActionError }> {
  let current = await loadInventory(supabase, params.entityId);
  const outcome = settleTrade(current?.data ?? EMPTY_INVENTORY, params.trade, () => crypto.randomUUID(), params.system);
  if (outcome.status === "short") return outcome;
  if (params.provenance) {
    outcome.inventory = { ...outcome.inventory, items: marquerLaProvenance(current?.data.items ?? [], outcome.inventory.items, params.provenance) };
  }
  if (!current) {
    const created = await createInventory(supabase, params.entityId, params.actorUserId);
    if ("error" in created) return created;
    current = created;
  }
  return writeInventory(supabase, current, outcome.inventory, params.actorUserId);
}

/**
 * V4-51 — range dans le sac une ligne déjà faite (un artefact, avec son nom et sa page), sans l'empiler. L'appelant a
 * rangé son secret à part. Une fiche sans sac en reçoit un.
 */
export async function rangerUneLigne(
  supabase: TypedClient,
  params: { entityId: string; ligne: InventoryItem; actorUserId: string; provenance: { locationId: string; jour: number } },
): Promise<InventoryActionOutcome | { error: InventoryActionError }> {
  const current = (await loadInventory(supabase, params.entityId)) ?? (await createInventory(supabase, params.entityId, params.actorUserId));
  if ("error" in current) return current;
  const items = [...current.data.items, ...marquerLaProvenance([], [params.ligne], params.provenance)];
  return writeInventory(supabase, current, { ...current.data, items }, params.actorUserId);
}

/**
 * V3.2-8 — l'inventaire d'une fiche tel qu'il est en base, pour l'annulation
 * d'un tour (`undo_before`). Une seule lecture ciblée (bloc `inventory`) ;
 * `null` si la fiche n'en a pas encore.
 */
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
  params: { entityId: string; itemId: string; equipped?: boolean; attuned?: boolean; actorUserId: string; campaignId?: string | null }
): Promise<(InventoryActionOutcome & { malediction?: string }) | { error: InventoryActionError | "attunement_full" | "cursed"; limit?: number; message?: string }> {
  let current = await loadInventory(supabase, params.entityId);
  if (!current) return { error: "item_not_found" };
  let ligne = current.data.items.find((item) => item.id === params.itemId);
  if (!ligne) return { error: "item_not_found" };
  // V4-95 : s'en servir (l'enfiler, s'y lier) fait connaître un objet inconnu, sans sa malédiction (SRD : le porter
  // donne des indices) ; sa malédiction, elle, se déclenche plus bas.
  let revelation: string | null = null;
  if (estNonIdentifie(ligne) && (params.equipped === true || params.attuned === true)) {
    const r = await revelerPourSEnServir(supabase, { entityId: params.entityId, sac: current, itemId: params.itemId, geste: params.attuned === true ? "attune" : "don", userId: params.actorUserId });
    if (r) {
      current = r.sac;
      ligne = r.ligne;
      revelation = r.fait;
    }
  }
  // V4-95 : le lien à un objet maudit ne se rompt pas tant que sa malédiction tient (ni l'Armure démoniaque ne s'ôte).
  const refus = await refusSurObjetMaudit(supabase, { entityId: params.entityId, item: ligne, ...(params.attuned !== undefined ? { attuned: params.attuned } : {}), ...(params.equipped !== undefined ? { equipped: params.equipped } : {}) });
  if (refus) return { error: "cursed", message: refus };
  // V4-125, V5-51 : le nombre de liens et le temps d'un lien viennent du réglage de la partie. La fiche n'est lue que
  // pour se lier, ou pour enfiler un objet maudit (sans lien à nouer, c'est le port qui déclenche sa malédiction).
  const seLie = params.attuned === true && ligne.attuned !== true;
  const enfileMaudit = params.equipped === true && ligne.equipped !== true && maledictionDeLaLigne(ligne) !== null;
  const ctx = seLie || enfileMaudit ? await resolveCharacterActionContext(supabase, params.entityId, params.campaignId ?? null, "fr") : null;
  // V4-402 : un objet lourd à l'âme compte deux liens.
  const limite = ctx ? ctx.sheet.attunementSlots : LIENS_DU_LIVRE;
  if (seLie && !resteUnLien(current.data.items, ligne, limite, poidsDuLien)) return { error: "attunement_full", limit: limite ?? 0 };
  // AG-19 : l'harmonisation se change au même endroit que l'équipement. Hors campagne, aucun repos ne viendrait : le lien se noue aussitôt.
  const liee = seLie ? ligneQuiSeLie(ligne, params.campaignId ? (ctx?.harmonisation.bond ?? "short_rest") : "instant") : params.attuned === false ? ligneDeliee(ligne) : ligne;
  const devenue: InventoryItem = { ...liee, ...(params.equipped !== undefined ? { equipped: params.equipped } : {}) };
  let items = current.data.items.map((item) => (item.id === params.itemId ? devenue : item));
  // V4-95 : se lier (ou enfiler l'Armure démoniaque) déclenche la malédiction de l'objet ; la ligne la connaît alors.
  const geste = devenue.attuned === true && ligne.attuned !== true ? "attune" : params.equipped === true && ligne.equipped !== true ? (ctx?.harmonisation.limit === "none" ? "attune" : "don") : null;
  const declencher = (g: "attune" | "don") => declencherApresLeGeste(supabase, { entityId: params.entityId, campaignId: params.campaignId ?? null, item: devenue, geste: g });
  // Sans lien à nouer, l'enfiler vaut les deux gestes : une malédiction n'en attend qu'un.
  const maudit = geste === null ? null : ((await declencher(geste)) ?? (params.equipped === true && geste === "attune" && !seLie ? await declencher("don") : null));
  if (maudit) items = items.map((item) => (item.id === params.itemId ? maudit.item : item));
  const ecrit = await writeInventory(supabase, current, { ...current.data, items }, params.actorUserId);
  const faits = [revelation, maudit?.fait ?? null].filter((f): f is string => f !== null);
  return faits.length > 0 && !("error" in ecrit) ? { ...ecrit, malediction: faits.join(" ") } : ecrit;
}

/**
 * V4-95 — l'objet inconnu dont on se sert se révèle : rangé à part, par `reveal_inventory_item` (le sac est relu) ;
 * d'avant le rangement, la ligne perd simplement sa marque. Rend le sac à jour, la ligne et le fait ; `null` si
 * rien ne se révèle (aucun secret).
 */
async function revelerPourSEnServir(
  supabase: TypedClient,
  p: { entityId: string; sac: LoadedInventory; itemId: string; geste: "attune" | "don"; userId: string },
): Promise<{ sac: LoadedInventory; ligne: InventoryItem; fait: string } | null> {
  const ligne = p.sac.data.items.find((i) => i.id === p.itemId);
  // V4-407 : un objet assemblé se porte sans qu'on le connaisse ; ses effets jouent, et finissent par se montrer.
  if (!ligne || aReconnaitre(ligne.made)) return null;
  const worldId = (await getEntityById(supabase, p.entityId))?.world_id;
  if (!worldId) return null;
  const enLigne = cleMagique(ligne) !== null && (await naturesDuSac(supabase, worldId, p.sac.data)).has(cleMagique(ligne)!);
  if (enLigne) {
    const { identified, ...connue } = ligne;
    void identified;
    const vue = connue as InventoryItem;
    const { fait } = await faitDeLaRevelation(supabase, { worldId, item: vue, moyen: p.geste });
    return { sac: { ...p.sac, data: { ...p.sac.data, items: p.sac.data.items.map((i) => (i.id === p.itemId ? vue : i)) } }, ligne: vue, fait };
  }
  const revelee = await revelerLaLigne(supabase, { blockId: p.sac.id, itemId: p.itemId });
  if (!revelee) return null;
  const relu = await loadInventory(supabase, p.entityId);
  if (!relu) return null;
  const { fait } = await faitDeLaRevelation(supabase, { worldId, item: revelee, moyen: p.geste });
  await apprendreLaNature(supabase, { worldId, userId: p.userId, item: revelee });
  return { sac: relu, ligne: relu.data.items.find((i) => i.id === p.itemId) ?? revelee, fait };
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
