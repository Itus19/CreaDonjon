import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { zInventoryBlockData, type InventoryBlockData, type InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { zItemPropertiesBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { cleMagique, estNonIdentifie, identifier, inventaireVuParLeJoueur, recuInconnu, remettreLesSecrets, type MoyenDIdentifier, type NatureDeLObjet } from "@/src/core/rules/identification";
import { apresUnReposLong, declencherLaMalediction, faitDeMalediction, liensALiberer, maledictionDeLaLigne, poserUneMalediction, refusDOter, refusDeRompreLeLien, type MaledictionPosee } from "@/src/core/rules/maledictions";
import { effectFromRow, effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { getCampaignById, listCampaignIdsForCharacter } from "@/src/server/repos/campaigns";
import { deleteFeatureEffect, insertFeatureEffect, listFeatureEffectsForEntity, listItemCurseEffectsForEntity } from "@/src/server/repos/activeEffects";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { serverRng } from "@/src/server/services/rng";


type TypedClient = SupabaseClient<Database>;

/**
 * V4-95 — identifier un objet magique et les malédictions, côté serveur.
 *
 * - **Le secret de l'objet inconnu** vit dans la ligne du sac (`identified:
 *   false` + sa fiche magique). Il ne part pas au navigateur : chaque chemin
 *   qui y envoie un sac passe par `sacPourLeNavigateur`, et une écriture du
 *   bloc entier par le navigateur le reprend (`remettreLesSecrets`). Seul le MJ
 *   d'une table le voit (une partie solo n'a pas de MJ humain : la personne
 *   qui joue ne le voit jamais). Limite connue : une lecture directe de la base
 *   par une joueuse le verrait (même limite qu'avant le choix A de V4-94).
 * - **Les malédictions** sont des effets qui durent (`entity_active_effects`),
 *   posés à l'harmonisation, au port ou par le MJ, levés par Délivrance des
 *   malédictions (`finDEffetsSolo`) ou par leur condition.
 */

/** Les natures (nom, catégorie) des fiches d'objet MAGIQUE parmi `cles`. Deux lectures groupées ; aucune sans clé. */
export async function naturesDesObjets(supabase: TypedClient, rulesetId: string, cles: readonly string[], locale: Locale = "fr"): Promise<Map<string, NatureDeLObjet>> {
  const uniques = [...new Set(cles)];
  if (uniques.length === 0) return new Map();
  const [fiches, noms] = await Promise.all([resolveEntryBlocksInRulesetBatch(supabase, rulesetId, uniques), resolveRuleNames(supabase, rulesetId, locale, uniques)]);
  const natures = new Map<string, NatureDeLObjet>();
  for (const cle of uniques) {
    const f = fiches.get(cle);
    if (f?.entryType !== "magic_item") continue;
    const props = zItemPropertiesBlockData.safeParse(f.blocksByType.get("item_properties") ?? {});
    natures.set(cle, { cle, nom: noms.get(cle) ?? cle, ...(props.success && props.data.category ? { categorie: props.data.category } : {}) });
  }
  return natures;
}

/** Les natures des lignes non identifiées d'un sac ; aucune lecture s'il n'y en a pas. */
export async function naturesDuSac(supabase: TypedClient, worldId: string, data: InventoryBlockData, locale: Locale = "fr"): Promise<Map<string, NatureDeLObjet>> {
  const cles = data.items.filter(estNonIdentifie).flatMap((i) => cleMagique(i) ?? []);
  if (cles.length === 0) return new Map();
  const rulesetId = await getWorldDefaultRulesetId(supabase, worldId);
  return rulesetId ? naturesDesObjets(supabase, rulesetId, cles, locale) : new Map();
}

/** Qui voit le secret d'un objet inconnu de cette fiche : le MJ du monde, sauf si la fiche joue en solo. */
export async function voitLesSecretsDuSac(supabase: TypedClient, p: { worldId: string; entityId: string; userId: string }): Promise<boolean> {
  if (!(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.userId }))) return false;
  const campagnes = await listCampaignIdsForCharacter(supabase, p.entityId);
  const lues = await Promise.all(campagnes.map((id) => getCampaignById(supabase, id)));
  return !lues.some((c) => c?.mode === "solo");
}

/** Le sac tel qu'il part au navigateur : déguisé pour qui ne voit pas le secret. Aucune lecture sans objet inconnu. */
export async function sacPourLeNavigateur(supabase: TypedClient, p: { worldId: string; entityId: string; userId: string; data: InventoryBlockData; toujoursDeguise?: boolean }): Promise<InventoryBlockData> {
  if (!p.data.items.some(estNonIdentifie)) return p.data;
  if (!p.toujoursDeguise && (await voitLesSecretsDuSac(supabase, p))) return p.data;
  return inventaireVuParLeJoueur(p.data, await naturesDuSac(supabase, p.worldId, p.data));
}

/** Les données d'un bloc `inventory` telles qu'elles partent au navigateur ; une donnée illisible passe telle quelle. */
export async function inventaireVisible(supabase: TypedClient, p: { worldId: string; entityId: string; userId: string; data: Json; toujoursDeguise?: boolean }): Promise<Json> {
  const lu = zInventoryBlockData.safeParse(p.data);
  if (!lu.success || !lu.data.items.some(estNonIdentifie)) return p.data;
  return (await sacPourLeNavigateur(supabase, { ...p, data: lu.data })) as unknown as Json;
}

/**
 * Avant l'écriture du bloc `inventory` entier (fiche, sac du solo) : le secret des lignes inconnues revient, et
 * une malédiction qui tient garde le lien (et l'Armure démoniaque sur le dos). Une lecture des malédictions,
 * seulement quand une ligne liée ou portée change.
 */
export async function avantEcritureDuSac(supabase: TypedClient, p: { worldId: string; entityId: string; userId: string; avant: InventoryBlockData; apres: InventoryBlockData }): Promise<InventoryBlockData> {
  let apres = p.apres;
  if (p.avant.items.some(estNonIdentifie) && !(await voitLesSecretsDuSac(supabase, p))) apres = remettreLesSecrets(p.avant, apres);
  const lache = p.avant.items.filter((a) => {
    const b = apres.items.find((x) => x.id === a.id);
    return (a.attuned === true && b?.attuned !== true) || (a.equipped === true && b?.equipped !== true);
  });
  if (lache.length === 0) return apres;
  const maudits = await maledictionsDObjet(supabase, p.entityId);
  if (maudits.length === 0) return apres;
  const retenues = new Map<string, InventoryItem>();
  for (const a of lache) {
    const lien = a.attuned === true && refusDeRompreLeLien(a.id, maudits) !== null;
    const port = a.equipped === true && refusDOter(a.id, maudits) !== null;
    if (lien || port) retenues.set(a.id, { ...a, ...(lien ? { attuned: true } : {}), ...(port ? { equipped: true } : {}) });
  }
  if (retenues.size === 0) return apres;
  const presentes = new Set(apres.items.map((i) => i.id));
  return {
    ...apres,
    // Une ligne maudite retirée revient (la Hache du berserker : on refuse de s'en séparer ; un lien ne se jette pas).
    items: [
      ...apres.items.map((i) => {
        const r = retenues.get(i.id);
        return r ? { ...i, ...(r.attuned ? { attuned: true } : {}), ...(r.equipped ? { equipped: true } : {}) } : i;
      }),
      ...[...retenues.values()].filter((r) => !presentes.has(r.id)),
    ],
  };
}

/** Les malédictions d'objet que porte la fiche, toutes campagnes. */
export async function maledictionsDObjet(supabase: TypedClient, entityId: string): Promise<ActiveDurableEffect[]> {
  return (await listItemCurseEffectsForEntity(supabase, entityId)).flatMap((r) => effectFromRow(r, entityId) ?? []);
}

/** La campagne où poser un effet sur cette fiche : celle donnée, sinon sa première. */
async function campagneDeLaFiche(supabase: TypedClient, entityId: string, campaignId: string | null): Promise<string | null> {
  if (campaignId) return campaignId;
  return (await listCampaignIdsForCharacter(supabase, entityId))[0] ?? null;
}

async function poserLEffet(supabase: TypedClient, p: { campaignId: string; entityId: string; effet: ActiveDurableEffect; sourceKey: string }): Promise<void> {
  const ligne = effectToRow(p.effet, p.sourceKey);
  await insertFeatureEffect(supabase, {
    campaignId: p.campaignId,
    bearer: { entityId: p.entityId },
    label: ligne.label,
    sourceKey: ligne.source_key,
    modifiers: ligne.modifiers as unknown as Json,
    duration: ligne.duration as unknown as Json,
    payload: ligne.payload as unknown as Json,
  });
}

/** Un refus de délier ou d'ôter un objet maudit, en mots ; `null` : permis. */
export async function refusSurObjetMaudit(supabase: TypedClient, p: { entityId: string; item: InventoryItem; attuned?: boolean; equipped?: boolean }): Promise<string | null> {
  const delie = p.attuned === false && p.item.attuned === true;
  const ote = p.equipped === false && p.item.equipped === true;
  if (!delie && !ote) return null;
  const maudits = await maledictionsDObjet(supabase, p.entityId);
  const tient = (delie ? refusDeRompreLeLien(p.item.id, maudits) : null) ?? (ote ? refusDOter(p.item.id, maudits) : null);
  return tient ? `${tient.label} : le lien ne se rompt qu'après Délivrance des malédictions.` : null;
}

/**
 * Après qu'une ligne a été liée ou enfilée : la malédiction de l'objet se déclenche (une fois). La ligne apprend
 * alors qu'elle est maudite. Rend le fait, ou `null`. Une lecture des malédictions, seulement pour un objet maudit.
 */
export async function declencherApresLeGeste(supabase: TypedClient, p: { entityId: string; campaignId: string | null; item: InventoryItem; geste: "attune" | "don"; nomDuPorteur?: string }): Promise<{ fait: string; item: InventoryItem } | null> {
  if (!maledictionDeLaLigne(p.item)) return null;
  const deja = await maledictionsDObjet(supabase, p.entityId);
  if (deja.some((e) => e.malediction?.objet === p.item.id)) return null;
  const r = declencherLaMalediction(p.item, p.geste, { porteur: p.entityId, tirage: serverRng.nextInt(3) });
  if (!r) return null;
  const campagne = await campagneDeLaFiche(supabase, p.entityId, p.campaignId);
  if (!campagne) return null;
  await poserLEffet(supabase, { campaignId: campagne, entityId: p.entityId, effet: r.effet, sourceKey: r.effet.malediction?.cle ?? "malediction" });
  return { fait: `${p.nomDuPorteur ?? "Le porteur"} : ${r.fait}.`, item: { ...p.item, curse_known: true } };
}

/** Après Délivrance des malédictions : les liens aux objets maudits dont la malédiction est tombée se rompent. */
export function liensRompus(avant: readonly ActiveDurableEffect[], finis: readonly string[]): string[] {
  return liensALiberer(avant, finis);
}

export type IdentifierErreur = "item_not_found" | "deja_connu" | "pas_une_potion" | "inconnu_du_moteur";

/**
 * Identifie une ligne du sac : le sort Identification, une gorgée, ou un Repos court passé dessus (l'appelant a
 * fait le repos). Rend le sac à écrire et le fait. Deux lectures de règles (nom, catégorie).
 */
export async function identifierLaLigne(
  supabase: TypedClient,
  p: { worldId: string; data: InventoryBlockData; itemId: string; moyen: MoyenDIdentifier; locale?: Locale },
): Promise<{ ok: true; data: InventoryBlockData; fait: string; malediction: boolean } | { ok: false; error: IdentifierErreur }> {
  const ligne = p.data.items.find((i) => i.id === p.itemId);
  if (!ligne) return { ok: false, error: "item_not_found" };
  if (!estNonIdentifie(ligne)) return { ok: false, error: "deja_connu" };
  const natures = await naturesDuSac(supabase, p.worldId, p.data, p.locale ?? "fr");
  const r = identifier(ligne, p.moyen, natures);
  if (!r.ok) return { ok: false, error: r.raison };
  return { ok: true, data: { ...p.data, items: p.data.items.map((i) => (i.id === p.itemId ? r.item : i)) }, fait: r.fait, malediction: r.malediction };
}

/** Les lignes reçues d'un autre (butin, don) : magiques, elles arrivent non identifiées. Une lecture de règles. */
export async function lignesRecuesInconnues(supabase: TypedClient, rulesetId: string, items: readonly InventoryItem[]): Promise<InventoryItem[]> {
  const natures = await naturesDesObjets(supabase, rulesetId, items.flatMap((i) => cleMagique(i) ?? []));
  return items.map((i) => recuInconnu(i, natures));
}

/** Le MJ (ou le moteur du monde) pose une malédiction sur une fiche. Rend le fait. */
export async function maudire(supabase: TypedClient, p: { campaignId: string; entityId: string; nom: string; def: MaledictionPosee; source: string; cle?: string }): Promise<string> {
  const effet = poserUneMalediction(p.def, { porteur: p.entityId, source: p.source, id: crypto.randomUUID(), ...(p.cle ? { cle: p.cle } : {}) });
  await poserLEffet(supabase, { campaignId: p.campaignId, entityId: p.entityId, effet, sourceKey: p.cle ?? "malediction" });
  return faitDeMalediction(p.nom, effet);
}

/** Le MJ lève une malédiction (fin de récit : la faute réparée). */
export async function leverLaMalediction(supabase: TypedClient, p: { campaignId: string; entityId: string; effectId: string }): Promise<boolean> {
  const rows = await listFeatureEffectsForEntity(supabase, p.entityId, p.campaignId);
  const row = rows.find((r) => r.id === p.effectId && (r.payload as { malediction?: unknown } | null)?.malediction !== undefined);
  if (!row) return false;
  await deleteFeatureEffect(supabase, row.id);
  return true;
}

/**
 * Après un Repos long : la sauvegarde que demande une malédiction (Possession démoniaque). `sauvegarde` : le jet du
 * serveur pour cette caractéristique (dés de la fiche). Rend les faits.
 */
export async function maledictionsAuReposLong(
  supabase: TypedClient,
  p: { campaignId: string; entityId: string; nom: string; sauvegarde: (ability: "str" | "dex" | "con" | "int" | "wis" | "cha") => Promise<number> },
): Promise<string[]> {
  const rows = await listFeatureEffectsForEntity(supabase, p.entityId, p.campaignId);
  const faits: string[] = [];
  for (const row of rows) {
    const e = effectFromRow(row, p.entityId);
    const jet = e?.malediction?.apresReposLong;
    if (!e || !jet) continue;
    const total = await p.sauvegarde(jet.ability);
    const r = apresUnReposLong(e, total);
    if (!r) continue;
    if (r.fin) await deleteFeatureEffect(supabase, row.id);
    faits.push(r.fin ? `${p.nom} se libère de ${e.label} (${total} contre DD ${jet.dc}).` : `${e.label} tient ${p.nom} (${total} contre DD ${jet.dc}).`);
  }
  return faits;
}

