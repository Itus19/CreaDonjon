import { ErreurDeReponse } from "@/lib/ui/demandesDeReponse";
import type { ReponseTirageSolo, ReponseVigilantSolo } from "@/lib/solo/types";

/**
 * V4-191 — les appels de l'échange d'Initiative de Vigilant. Ils partent d'un
 * geste (un clic), jamais d'un chargement ; l'écran se relit ensuite par son
 * mécanisme habituel (le canal temps réel du combat, ou le fil du solo).
 */

/** Ce que la route de la table accepte (`vigilantSchema`). */
export type GesteVigilantTable =
  | { kind: "demander"; ligneId: string; allieId: string }
  | { kind: "garder"; ligneId: string }
  | { kind: "annuler"; ligneId: string }
  | { kind: "repondre"; allieId: string; accepte: boolean };

function messageDe(corps: unknown, parDefaut: string): string {
  return corps && typeof corps === "object" && typeof (corps as { error?: unknown }).error === "string" ? (corps as { error: string }).error : parDefaut;
}

/** À la table : rend les phrases des faits ; un refus lève une `ErreurDeReponse` au message de la route. */
export async function envoyerVigilantTable(campaignId: string, combatId: string, geste: GesteVigilantTable, parDefaut: string): Promise<string[]> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/vigilant`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(geste),
  });
  const lu: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new ErreurDeReponse(messageDe(lu, parDefaut), res.status);
  const faits = lu && typeof lu === "object" ? (lu as { faits?: unknown }).faits : null;
  return Array.isArray(faits) ? faits.filter((f): f is string => typeof f === "string") : [];
}

/** En solo : `allieId` null pour garder son rang. */
export async function repondreVigilantSolo(campaignId: string, allieId: string | null, parDefaut: string): Promise<ReponseVigilantSolo> {
  const res = await fetch("/api/solo/vigilant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ campaignId, allieId }),
  });
  const lu: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new ErreurDeReponse(messageDe(lu, parDefaut), res.status);
  return lu as ReponseVigilantSolo;
}

/** V4-197 (Chaos maîtrisé, esquisse solo A) : garder l'un des deux dés d'un double tirage ; le serveur joue l'entrée, puis les PNJ. */
export async function garderLeTirageSoloApi(campaignId: string, valeur: number, parDefaut: string): Promise<ReponseTirageSolo> {
  const res = await fetch("/api/solo/tirage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ campaignId, valeur }),
  });
  const lu: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new ErreurDeReponse(messageDe(lu, parDefaut), res.status);
  return lu as ReponseTirageSolo;
}
