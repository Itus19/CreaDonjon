import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import type { AnswerSaveRequestInput } from "@/lib/saveRequests/schemas";
import { estUnRefusDejaRepondu } from "@/lib/ui/demandesDeReponse";
import { signalerGeste } from "@/lib/ui/signalGeste";

/**
 * V3.1-112 — répondre à une sauvegarde demandée (`POST …/save-requests/[id]/answer`).
 * Le seul appel des écrans de sauvegarde : la liste arrive avec la page, puis
 * par le temps réel (`SauvegardesProvider`).
 */

export interface ReponseSauvegarde {
  passed: boolean;
  natural: number | null;
  total: number;
  changes: string[];
  hints: string[];
  /** V3.1-163 (ADR 0075) : une fenêtre de réaction s'est ouverte sur la sauvegarde ; rien n'est encore écrit, le verdict viendra à la reprise. */
  rollWindowId?: string | null;
  /** V4-147 : ce que la réponse a fait bouger (Vague tonnante ratée) ; la table l'annonce, rien ne bouge d'office. */
  annonces?: AnnonceDeDeplacement[];
}

export type ResultatReponse = { ok: true; reponse: ReponseSauvegarde } | { ok: false; erreur: string; /** V4-162 : la première réponse a gagné (409), l'autre côté a déjà répondu. */ dejaRepondu?: boolean };

export async function repondreSauvegarde(
  campaignId: string,
  requestId: string,
  input: AnswerSaveRequestInput,
  erreurReseau: string
): Promise<ResultatReponse> {
  try {
    const res = await fetch(`/api/campaigns/${campaignId}/save-requests/${requestId}/answer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const corps: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const erreur = corps && typeof corps === "object" && "error" in corps && typeof corps.error === "string" ? corps.error : erreurReseau;
      return { ok: false, erreur, ...(estUnRefusDejaRepondu(res.status) ? { dejaRepondu: true } : {}) };
    }
    // V3.2-245 : les PV ou le fil ont pu changer ; l'écran solo, qui ne sonde plus, se relit.
    signalerGeste();
    return { ok: true, reponse: corps as ReponseSauvegarde };
  } catch (erreur: unknown) {
    console.error("Réponse à la sauvegarde non envoyée", erreur);
    return { ok: false, erreur: erreurReseau };
  }
}
