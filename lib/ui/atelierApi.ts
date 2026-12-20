import { posterActionFiche } from "@/lib/ui/ficheDesApi";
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
  | { kind: "declarer"; itemKey?: string; baseKey?: string; spellKey?: string }
  | { kind: "jours"; workId: string; jours: number; aides?: string[] }
  | { kind: "corriger"; workId: string; outil?: string | null; maxAides?: number | null; travailFait?: number }
  | { kind: "abandonner"; workId: string };

const corps = (campaignId: string | null, geste: Geste) => ({ campaignId, geste });

export const lireAtelier = (entityId: string, campaignId: string | null, parDefaut: string) =>
  posterActionFiche<{ atelier: AtelierVu }>(entityId, "fabrication", corps(campaignId, { kind: "atelier" }), parDefaut).then((r) => r.atelier);

export const lireMagiques = (entityId: string, campaignId: string | null, parDefaut: string) =>
  posterActionFiche<{ groupes: GroupeAFabriquer[] }>(entityId, "fabrication", corps(campaignId, { kind: "magiques" }), parDefaut).then((r) => r.groupes);

export const lireAutresBases = (entityId: string, campaignId: string | null, itemKey: string, parDefaut: string) =>
  posterActionFiche<{ variantes: LigneAFabriquer[] }>(entityId, "fabrication", corps(campaignId, { kind: "bases", itemKey }), parDefaut).then((r) => r.variantes);

export const lireAides = (entityId: string, campaignId: string | null, workId: string, parDefaut: string) =>
  posterActionFiche<{ aides: AideVue[] }>(entityId, "fabrication", corps(campaignId, { kind: "aides", workId }), parDefaut).then((r) => r.aides);

/** Un geste d'écriture : rend les faits en mots et les ouvrages relus. */
export const jouerLaFabrication = (entityId: string, campaignId: string | null, geste: Exclude<Geste, { kind: "atelier" | "magiques" | "aides" | "bases" }>, parDefaut: string) =>
  posterActionFiche<{ faits: string[]; ouvrages: OuvrageVu[] }>(entityId, "fabrication", corps(campaignId, geste), parDefaut);
