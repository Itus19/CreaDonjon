import type { GesteDEnchantement } from "@/src/core/butin/enchanter";
import type { EnchantementVu } from "@/src/server/services/enchantement";
import type { GesteDeGemme } from "@/src/core/butin/gemmes";
import { posterActionFiche } from "@/lib/ui/ficheDesApi";
import type { DevisVus } from "@/src/server/services/commandesDAtelier";
import type { AideVue, AtelierVu, GroupeAFabriquer, LigneAFabriquer, OuvrageVu } from "@/src/server/services/fabrication";

/**
 * V4-212 : les appels de l'écran de l'atelier (`POST …/actions/fabrication`). Les trois lectures partent de
 * l'ouverture de l'onglet ou du dépliage d'un groupe, jamais d'un sondage (docs/QUOTAS.md) ; les écritures, d'un
 * geste. Un refus lève une `ErreurLancer` dont le message (en mots, du serveur) est affiché tel quel.
 */

type Geste =
  | { kind: "atelier" }
  | { kind: "magiques" }
  | { kind: "aides"; workId: string }
  | { kind: "bases"; itemKey: string }
  | { kind: "devis"; itemKey: string }
  | { kind: "declarer"; itemKey?: string; baseKey?: string; spellKey?: string; make?: { material: string; traits?: string[] } }
  | { kind: "jours"; workId: string; jours: number; aides?: string[] }
  | { kind: "corriger"; workId: string; outil?: string | null; maxAides?: number | null; travailFait?: number }
  | { kind: "abandonner"; workId: string }
  | { kind: "enchantable"; itemId: string }
  | GesteDeGemme
  | GesteDEnchantement;

const corps = (campaignId: string | null, geste: Geste) => ({ campaignId, geste });

export const lireAtelier = (entityId: string, campaignId: string | null, parDefaut: string) =>
  posterActionFiche<{ atelier: AtelierVu }>(entityId, "fabrication", corps(campaignId, { kind: "atelier" }), parDefaut).then((r) => r.atelier);

export const lireMagiques = (entityId: string, campaignId: string | null, parDefaut: string) =>
  posterActionFiche<{ groupes: GroupeAFabriquer[] }>(entityId, "fabrication", corps(campaignId, { kind: "magiques" }), parDefaut).then((r) => r.groupes);

export const lireAutresBases = (entityId: string, campaignId: string | null, itemKey: string, parDefaut: string) =>
  posterActionFiche<{ variantes: LigneAFabriquer[] }>(entityId, "fabrication", corps(campaignId, { kind: "bases", itemKey }), parDefaut).then((r) => r.variantes);

export const lireAides = (entityId: string, campaignId: string | null, workId: string, parDefaut: string) =>
  posterActionFiche<{ aides: AideVue[] }>(entityId, "fabrication", corps(campaignId, { kind: "aides", workId }), parDefaut).then((r) => r.aides);

/** V4-408 : ce que les ateliers d'ici demandent pour cet objet ; `null` : aucun atelier ici. */
export const lireDevis = (entityId: string, campaignId: string | null, itemKey: string, parDefaut: string) =>
  posterActionFiche<{ devis: DevisVus | null }>(entityId, "fabrication", corps(campaignId, { kind: "devis", itemKey }), parDefaut).then((r) => r.devis);

/** V4-412 : ce qu'on peut faire de la magie de cet objet du sac. */
export const lireEnchantable = (entityId: string, campaignId: string | null, itemId: string, parDefaut: string) =>
  posterActionFiche<{ enchantable: EnchantementVu }>(entityId, "fabrication", corps(campaignId, { kind: "enchantable", itemId }), parDefaut).then((r) => r.enchantable);

/** Un geste d'écriture : rend les faits en mots et les ouvrages relus. */
export const jouerLaFabrication = (entityId: string, campaignId: string | null, geste: Exclude<Geste, { kind: "atelier" | "magiques" | "aides" | "bases" | "devis" | "enchantable" }>, parDefaut: string) =>
  posterActionFiche<{ faits: string[]; ouvrages: OuvrageVu[] }>(entityId, "fabrication", corps(campaignId, geste), parDefaut);
