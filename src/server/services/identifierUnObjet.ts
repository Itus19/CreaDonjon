import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { SORT_D_IDENTIFICATION, estNonIdentifie, gesteDIdentificationDansLaPhrase, identifier, ligneNommeeDansLaPhrase, ligneVueParLeJoueur, type MoyenDIdentifier } from "@/src/core/rules/identification";
import { itemLabel, resolveCharacterActionContext, takeShortRest } from "@/src/server/services/characterActions";
import { loadInventory, writeInventory } from "@/src/server/services/sacEcriture";
import { jetsDuPorteur } from "@/src/server/services/afflictionsEnBase";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { identifierLaLigne, naturesDuSac, sacPourLeNavigateur, type IdentifierErreur } from "@/src/server/services/maledictionsEtIdentification";

type TypedClient = SupabaseClient<Database>;

// V4-95 — à part de `maledictionsEtIdentification.ts`, que `blocks.ts` importe : ce geste écrit le sac par
// `sacEcriture.ts`, qui importe `blocks.ts` (pas de cycle, ADR 0054).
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
  const r = await identifierLaLigne(supabase, { worldId: ctx.worldId, data: sac.data, itemId: p.itemId, moyen: p.moyen, locale: p.locale });
  if (!r.ok) return { error: r.error };
  let repos: unknown;
  if (p.moyen === "short_rest") {
    repos = await takeShortRest(supabase, { entityId: p.entityId, campaignId: p.campaignId, hitDiceSpent: {}, actorUserId: p.userId, locale: p.locale, ctx });
    if (repos && typeof repos === "object" && "error" in repos) return { error: "not_found" };
  }
  const ecrit = await writeInventory(supabase, sac, r.data, p.userId);
  if ("error" in ecrit) return { error: ecrit.error === "forbidden" ? "forbidden" : "conflict" };
  const data = await sacPourLeNavigateur(supabase, { worldId: ctx.worldId, entityId: p.entityId, userId: p.userId, data: r.data });
  return { fait: r.fait, ...(repos ? { repos } : {}), block: { id: ecrit.block.id, version: ecrit.block.version, data } };
}

/**
 * Le tour solo : « je goûte la fiole » identifie une potion inconnue ; « j'étudie l'épée » pendant un repos court
 * appliqué identifie l'objet nommé (sinon le premier inconnu). Un seul objet par repos (SRD). Rend le fait, ou
 * `null` (rien d'inconnu, rien de dit). Aucune lecture quand le sac n'a rien d'inconnu.
 */
export async function identificationDuTourSolo(
  supabase: TypedClient,
  p: { worldId: string; entityId: string; callerId: string; texte: string; reposCourtFait: boolean; ruleNameByKey: Record<string, string> },
): Promise<string | null> {
  const geste = gesteDIdentificationDansLaPhrase(p.texte);
  if (!geste || (geste === "short_rest" && !p.reposCourtFait)) return null;
  const sac = await loadInventory(supabase, p.entityId);
  const inconnues = sac?.data.items.filter(estNonIdentifie) ?? [];
  if (!sac || inconnues.length === 0) return null;
  const natures = await naturesDuSac(supabase, p.worldId, sac.data);
  const visibles = inconnues.map((i) => ({ id: i.id, nom: itemLabel(ligneVueParLeJoueur(i, natures), p.ruleNameByKey) }));
  const nommee = ligneNommeeDansLaPhrase(p.texte, visibles);
  const candidates = geste === "taste" ? inconnues.filter((i) => identifier(i, "taste", natures).ok) : inconnues;
  const cible = candidates.find((i) => i.id === nommee) ?? candidates[0];
  if (!cible) return geste === "taste" ? "Il n'y a rien d'inconnu à goûter dans le sac." : null;
  const r = await identifierLaLigne(supabase, { worldId: p.worldId, data: sac.data, itemId: cible.id, moyen: geste });
  if (!r.ok) return null;
  const ecrit = await writeInventory(supabase, sac, r.data, p.callerId);
  if ("error" in ecrit) {
    console.error("[V4-95] Identification non écrite", cible.id, ecrit.error);
    return null;
  }
  return r.fait;
}

/** Le sort Identification lancé en solo : l'objet nommé par la phrase, sinon le premier inconnu du sac. */
export async function identificationParLeSortSolo(
  supabase: TypedClient,
  p: { worldId: string; entityId: string; callerId: string; texte: string; ruleNameByKey: Record<string, string> },
): Promise<string> {
  const sac = await loadInventory(supabase, p.entityId);
  const inconnues = sac?.data.items.filter(estNonIdentifie) ?? [];
  if (!sac || inconnues.length === 0) return "Le sort ne révèle rien de plus : rien d'inconnu dans le sac.";
  const natures = await naturesDuSac(supabase, p.worldId, sac.data);
  const nommee = ligneNommeeDansLaPhrase(p.texte, inconnues.map((i) => ({ id: i.id, nom: itemLabel(ligneVueParLeJoueur(i, natures), p.ruleNameByKey) })));
  const cible = inconnues.find((i) => i.id === nommee) ?? inconnues[0]!;
  const r = await identifierLaLigne(supabase, { worldId: p.worldId, data: sac.data, itemId: cible.id, moyen: "identify" });
  if (!r.ok) return "Le sort ne révèle rien de cet objet.";
  const ecrit = await writeInventory(supabase, sac, r.data, p.callerId);
  if ("error" in ecrit) return "Le sort a révélé l'objet, mais le sac n'a pas pu être mis à jour : relance le sort.";
  return r.fait;
}

/** Un JS du PJ, dés du serveur et bonus de sa fiche (comme la lutte contre une contagion). */
export async function sauvegardeDuPj(supabase: TypedClient, p: { campaignId: string; worldId: string; entityId: string; ability: "str" | "dex" | "con" | "int" | "wis" | "cha" }): Promise<number> {
  const jets = await jetsDuPorteur(supabase, { campaignId: p.campaignId, worldId: p.worldId, porteur: { cle: p.entityId, nom: "", entityId: p.entityId, participant: null, estPj: true }, moteur: MOTEUR_DES_AFFLICTIONS });
  return jets.sauvegarde(p.ability, "normal");
}
