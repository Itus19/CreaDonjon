import { ErreurDeReponse } from "@/lib/ui/demandesDeReponse";
import type { DeSaisiUi } from "@/lib/ui/deDeLaTable";

/**
 * V4-109 (esquisse A) — répondre à une réaction offerte à la table
 * (Représailles) : `POST …/combats/[combatId]/reaction`. Part d'un geste, jamais
 * d'un chargement ; l'écran se relit ensuite par son canal habituel. Un refus
 * lève une `ErreurDeReponse` dont le message est celui de la route
 * (V4-162 : et dont le statut 409 dit « déjà répondu »).
 */
export async function repondreReactionTable(
  campaignId: string,
  combatId: string,
  corps: { reactorId: string; sourceId: string; regle: string; reagir: boolean; tableDice?: readonly DeSaisiUi[]; danse?: ChoixDeDanse },
  parDefaut: string
): Promise<string[]> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/reaction`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corps),
  });
  const lu: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ErreurDeReponse(lu && typeof lu === "object" && typeof (lu as { error?: unknown }).error === "string" ? (lu as { error: string }).error : parDefaut, res.status);
  }
  const faits = lu && typeof lu === "object" ? (lu as { faits?: unknown }).faits : null;
  return Array.isArray(faits) ? faits.filter((f): f is string => typeof f === "string") : [];
}

/** V4-197 (Déplacement exaltant) : une place proposée, telle que le serveur la calcule. */
export interface PlaceDeDanse {
  cle: string;
  label: string;
  metres: number;
}
/** V4-197 : ce que la carte de danse renvoie ; `frapper` (Frappes agiles, esquisse A) : la frappe d'abord. */
export interface ChoixDeDanse {
  barde: string;
  allie: { id: string; cle: string } | null;
  frapper?: boolean;
}
export interface PlacesDeDanse {
  label: string;
  /** V4-197 (Frappes agiles) : la rangée « Frapper d'abord » s'offre. */
  frappe: boolean;
  barde: PlaceDeDanse[];
  allies: { id: string; label: string; metres: number; places: PlaceDeDanse[] }[];
}

const lirePlaces = (v: unknown): PlaceDeDanse[] =>
  Array.isArray(v)
    ? v.flatMap((q) =>
        q && typeof q === "object" && typeof (q as PlaceDeDanse).cle === "string" && typeof (q as PlaceDeDanse).label === "string" && typeof (q as PlaceDeDanse).metres === "number"
          ? [{ cle: (q as PlaceDeDanse).cle, label: (q as PlaceDeDanse).label, metres: (q as PlaceDeDanse).metres }]
          : [],
      )
    : [];

/**
 * V4-197 (Déplacement exaltant, esquisse B) — les places de la danse offertes sous une ligne :
 * `POST …/reaction/places`, une lecture au montage de la carte. `null` : cette offre n'est pas une danse
 * (Représailles) ou n'est plus ouverte ; la carte reste alors la carte habituelle.
 */
export async function placesDeDanse(campaignId: string, combatId: string, corps: { reactorId: string; sourceId: string; regle: string }): Promise<PlacesDeDanse | null> {
  const res = await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/reaction/places`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corps),
  });
  if (!res.ok) return null;
  const lu: unknown = await res.json().catch(() => null);
  if (!lu || typeof lu !== "object") return null;
  const o = lu as { label?: unknown; frappe?: unknown; places?: { barde?: unknown; allies?: unknown } };
  const barde = lirePlaces(o.places?.barde);
  if (barde.length === 0) return null;
  const allies = Array.isArray(o.places?.allies)
    ? o.places.allies.flatMap((a: unknown) => {
        const x = a as { id?: unknown; label?: unknown; metres?: unknown; places?: unknown };
        return typeof x.id === "string" && typeof x.label === "string" && typeof x.metres === "number" ? [{ id: x.id, label: x.label, metres: x.metres, places: lirePlaces(x.places) }] : [];
      })
    : [];
  return { label: typeof o.label === "string" ? o.label : "", frappe: o.frappe === true, barde, allies };
}
