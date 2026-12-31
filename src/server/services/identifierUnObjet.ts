import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { aReconnaitre, SORT_D_IDENTIFICATION, estNonIdentifie, gesteDIdentificationDansLaPhrase, ligneNommeeDansLaPhrase, potionInconnueVue, ligneVueParLeJoueur, type MoyenDIdentifier } from "@/src/core/rules/identification";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { etudierUnObjet, reconnaitreParLeSort } from "@/src/server/services/savoirDesObjets";
import { itemLabel, resolveCharacterActionContext, takeShortRest } from "@/src/server/services/characterActions";
import { loadInventory, writeInventory, type LoadedInventory } from "@/src/server/services/sacEcriture";
import { apprendreLaNature } from "@/src/server/services/artefactsJouables";
import { jetsDuPorteur } from "@/src/server/services/afflictionsEnBase";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { identifierLaLigne, naturesDuSac, sacPourLeNavigateur, type IdentifierErreur } from "@/src/server/services/maledictionsEtIdentification";

type TypedClient = SupabaseClient<Database>;

// V4-95 — à part de `maledictionsEtIdentification.ts`, que `blocks.ts` importe : ce geste écrit le sac par
// `sacEcriture.ts`, qui importe `blocks.ts` (pas de cycle, ADR 0054).
/**
 * Identifie et écrit : une ligne rangée à part se révèle en base, puis sa malédiction connue s'écrit ; une ligne
 * d'avant s'écrit par le sac entier. Rend le fait et le bloc écrit.
 */
async function identifierEtEcrire(
  supabase: TypedClient,
  p: { worldId: string; entityId: string; sac: LoadedInventory; itemId: string; moyen: MoyenDIdentifier; userId: string; locale?: Locale },
): Promise<{ fait: string; block: { id: string; version: number; data: InventoryBlockData } } | { error: IdentifierErreur | "forbidden" | "conflict" }> {
  const r = await identifierLaLigne(supabase, { worldId: p.worldId, blockId: p.sac.id, data: p.sac.data, itemId: p.itemId, moyen: p.moyen, ...(p.locale ? { locale: p.locale } : {}) });
  if (!r.ok) return { error: r.error };
  if (r.kind === "a_ecrire") {
    const ecrit = await writeInventory(supabase, p.sac, r.data, p.userId);
    if ("error" in ecrit) return { error: ecrit.error === "forbidden" ? "forbidden" : "conflict" };
    const connue = r.data.items.find((i) => i.id === p.itemId);
    if (connue?.artefact && connue.made) await apprendreLaNature(supabase, { worldId: p.worldId, userId: p.userId, item: connue, ...(p.locale ? { locale: p.locale } : {}) });
    return { fait: r.fait, block: { id: ecrit.block.id, version: ecrit.block.version, data: r.data } };
  }
  await apprendreLaNature(supabase, { worldId: p.worldId, userId: p.userId, item: r.item, ...(p.locale ? { locale: p.locale } : {}) });
  const relu = await loadInventory(supabase, p.entityId);
  if (!relu) return { error: "item_not_found" };
  if (!r.malediction) return { fait: r.fait, block: { id: relu.id, version: relu.version, data: relu.data } };
  const data = { ...relu.data, items: relu.data.items.map((i) => (i.id === p.itemId ? { ...i, curse_known: true as const } : i)) };
  const ecrit = await writeInventory(supabase, relu, data, p.userId);
  if ("error" in ecrit) return { fait: r.fait, block: { id: relu.id, version: relu.version, data: relu.data } };
  return { fait: r.fait, block: { id: ecrit.block.id, version: ecrit.block.version, data } };
}

/**
 * Depuis la fiche (table ou solo) : le Repos court de la fiche d'abord pour « Étudier », la vérification du sort
 * pour Identification, puis l'identification écrite. Rend le fait et le sac tel qu'il part au navigateur.
 */
export async function identifierDepuisLaFiche(
  supabase: TypedClient,
  p: { entityId: string; campaignId: string | null; itemId: string; moyen: MoyenDIdentifier; userId: string; locale: Locale },
): Promise<{ fait: string; repos?: unknown; block: { id: string; version: number; data: InventoryBlockData } } | { error: IdentifierErreur | "not_found" | "sans_le_sort" | "forbidden" | "conflict" }> {
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  if (!ctx) return { error: "not_found" };
  const sac = await loadInventory(supabase, p.entityId);
  if (!sac) return { error: "item_not_found" };
  if (p.moyen === "identify" && !(ctx.spellcastingData?.known ?? []).some((k) => k.ref.kind === "rule" && k.ref.key === SORT_D_IDENTIFICATION)) return { error: "sans_le_sort" };
  // Un seul objet par repos (SRD) : la ligne doit être là et inconnue avant de dépenser le repos.
  const ligne = sac.data.items.find((i) => i.id === p.itemId);
  if (!ligne) return { error: "item_not_found" };
  if (!estNonIdentifie(ligne)) return { error: "deja_connu" };
  let repos: unknown;
  if (p.moyen === "short_rest") {
    repos = await takeShortRest(supabase, { entityId: p.entityId, campaignId: p.campaignId, hitDiceSpent: {}, actorUserId: p.userId, locale: p.locale, ctx });
    if (repos && typeof repos === "object" && "error" in repos) return { error: "not_found" };
  }
  const sacFrais = p.moyen === "short_rest" ? ((await loadInventory(supabase, p.entityId)) ?? sac) : sac;
  // V4-407 : en solo, un objet assemblé se comprend une propriété à la fois ; à la table, il garde la règle du SRD.
  const enSolo = aReconnaitre(ligne.made) && p.campaignId !== null && (await getCampaignById(supabase, p.campaignId))?.mode === "solo";
  const qui = { worldId: ctx.worldId, campaignId: p.campaignId, entityId: p.entityId, userId: p.userId, ruleNameByKey: ctx.ruleNameByKey, sac: sacFrais, itemId: p.itemId };
  const appris = !enSolo ? null
    : p.moyen === "identify" ? await reconnaitreParLeSort(supabase, qui)
    : p.moyen === "short_rest" ? await etudierUnObjet(supabase, { ...qui, arcanes: ctx.sheet.skills.arcana.mod, jour: (await getSceneState(supabase, p.campaignId!))?.time.day ?? 0, posement: true })
    : null;
  if (appris) {
    const bloc = appris.block ?? { id: sacFrais.id, version: sacFrais.version, data: sacFrais.data };
    return { fait: appris.fait, ...(repos ? { repos } : {}), block: { ...bloc, data: await sacPourLeNavigateur(supabase, { worldId: ctx.worldId, entityId: p.entityId, userId: p.userId, data: bloc.data }) } };
  }
  const r = await identifierEtEcrire(supabase, { worldId: ctx.worldId, entityId: p.entityId, sac: sacFrais, itemId: p.itemId, moyen: p.moyen, userId: p.userId, locale: p.locale });
  if ("error" in r) return { error: r.error };
  const data = await sacPourLeNavigateur(supabase, { worldId: ctx.worldId, entityId: p.entityId, userId: p.userId, data: r.block.data });
  return { fait: r.fait, ...(repos ? { repos } : {}), block: { ...r.block, data } };
}

/**
 * Le tour solo : « je goûte la fiole » identifie une potion inconnue ; « j'étudie l'épée » pendant un repos court
 * appliqué identifie l'objet nommé (sinon le premier inconnu). Un seul objet par repos (SRD). Rend le fait, ou
 * `null` (rien d'inconnu, rien de dit). Aucune lecture quand le sac n'a rien d'inconnu.
 */
export async function identificationDuTourSolo(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; entityId: string; callerId: string; texte: string; reposCourtFait: boolean; ruleNameByKey: Record<string, string>; /** V4-407 : son bonus en Arcanes, le jour, et le test d'Arcanes que le tour a déjà lancé. */ arcanes: number; jour: number; jetDuTour: number | null },
): Promise<string | null> {
  const geste = gesteDIdentificationDansLaPhrase(p.texte);
  if (!geste || (geste === "short_rest" && !p.reposCourtFait)) return null;
  const sac = await loadInventory(supabase, p.entityId);
  const inconnues = sac?.data.items.filter(estNonIdentifie) ?? [];
  if (!sac || inconnues.length === 0) return null;
  const natures = await naturesDuSac(supabase, p.worldId, sac.data);
  const visibles = inconnues.map((i) => ({ id: i.id, nom: itemLabel(ligneVueParLeJoueur(i, natures), p.ruleNameByKey) }));
  const nommee = ligneNommeeDansLaPhrase(p.texte, visibles);
  const candidates = geste === "taste" ? inconnues.filter((i) => potionInconnueVue(ligneVueParLeJoueur(i, natures))) : inconnues;
  const cible = candidates.find((i) => i.id === nommee) ?? candidates[0];
  if (!cible) return geste === "taste" ? "Il n'y a rien d'inconnu à goûter dans le sac." : null;
  if (geste === "short_rest") {
    const appris = await etudierUnObjet(supabase, { worldId: p.worldId, campaignId: p.campaignId, entityId: p.entityId, userId: p.callerId, ruleNameByKey: p.ruleNameByKey, sac, itemId: cible.id, arcanes: p.arcanes, jour: p.jour, posement: true, jet: p.jetDuTour });
    if (appris) return appris.fait;
  }
  const r = await identifierEtEcrire(supabase, { worldId: p.worldId, entityId: p.entityId, sac, itemId: cible.id, moyen: geste, userId: p.callerId });
  if ("error" in r) {
    if (r.error === "forbidden" || r.error === "conflict") console.error("[V4-95] Identification non écrite", cible.id, r.error);
    return geste === "taste" && r.error === "pas_une_potion" ? "Ce n'est pas une potion : il n'y a rien à goûter." : null;
  }
  return r.fait;
}

/** Le sort Identification lancé en solo : l'objet nommé par la phrase, sinon le premier inconnu du sac. */
export async function identificationParLeSortSolo(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string | null; entityId: string; callerId: string; texte: string; ruleNameByKey: Record<string, string> },
): Promise<string> {
  const sac = await loadInventory(supabase, p.entityId);
  const inconnues = sac?.data.items.filter(estNonIdentifie) ?? [];
  if (!sac || inconnues.length === 0) return "Le sort ne révèle rien de plus : rien d'inconnu dans le sac.";
  const natures = await naturesDuSac(supabase, p.worldId, sac.data);
  const nommee = ligneNommeeDansLaPhrase(p.texte, inconnues.map((i) => ({ id: i.id, nom: itemLabel(ligneVueParLeJoueur(i, natures), p.ruleNameByKey) })));
  const cible = inconnues.find((i) => i.id === nommee) ?? inconnues[0]!;
  const appris = await reconnaitreParLeSort(supabase, { worldId: p.worldId, campaignId: p.campaignId, entityId: p.entityId, userId: p.callerId, ruleNameByKey: p.ruleNameByKey, sac, itemId: cible.id });
  if (appris) return appris.fait;
  const r = await identifierEtEcrire(supabase, { worldId: p.worldId, entityId: p.entityId, sac, itemId: cible.id, moyen: "identify", userId: p.callerId });
  if ("error" in r) return r.error === "forbidden" || r.error === "conflict" ? "Le sort a révélé l'objet, mais le sac n'a pas pu être mis à jour : relance le sort." : "Le sort ne révèle rien de cet objet.";
  return r.fait;
}

/** Un JS du PJ, dés du serveur et bonus de sa fiche (comme la lutte contre une contagion). */
export async function sauvegardeDuPj(supabase: TypedClient, p: { campaignId: string; worldId: string; entityId: string; ability: "str" | "dex" | "con" | "int" | "wis" | "cha" }): Promise<number> {
  const jets = await jetsDuPorteur(supabase, { campaignId: p.campaignId, worldId: p.worldId, porteur: { cle: p.entityId, nom: "", entityId: p.entityId, participant: null, estPj: true }, moteur: MOTEUR_DES_AFFLICTIONS });
  return jets.sauvegarde(p.ability, "normal");
}
