import { REPONSE, type OffreDuFil } from "./demande";

/**
 * V4-204 — la réponse donnée sur la carte d'une offre du fil solo, vers la route et le corps d'aujourd'hui, et la
 * lecture de ce que la route rend. Pur : aucune route ne change, le serveur joue tout (règle 8).
 */
export interface EnvoiDuFil {
  route: "opportunite" | "reaction" | "pret";
  corps: Record<string, string | boolean | null>;
}

export function envoiDuFil(item: OffreDuFil, cle: string): EnvoiDuFil {
  const { pnjParticipantId } = item;
  if (item.kind === "opportunity_offer") return { route: "opportunite", corps: { pnjParticipantId, frapper: cle === REPONSE.agir } };
  if (item.kind === "event_reaction_offer") return { route: "reaction", corps: { pnjParticipantId, reagir: cle === REPONSE.agir } };
  return { route: "pret", corps: { pnjParticipantId, cibleId: cle === REPONSE.garder ? null : cle } };
}

/** V4-197 : la place choisie après un coup qui arrête le PNJ. */
export const envoiDeLaPlace = (item: OffreDuFil, place: string): EnvoiDuFil => ({ route: "opportunite", corps: { pnjParticipantId: item.pnjParticipantId, frapper: true, place } });

export interface SuiteDuCoup {
  faits: string[];
  places: { cle: string; label: string; metres: number }[];
}

/** La réponse d'un coup qui arrête le PNJ : ses faits et les places du demi-déplacement. `null` : rien à choisir. */
export function lireSuiteDuCoup(corps: unknown): SuiteDuCoup | null {
  if (!corps || typeof corps !== "object") return null;
  const { faits, places } = corps as { faits?: unknown; places?: unknown };
  if (!Array.isArray(places)) return null;
  const lues = places.flatMap((p: unknown): SuiteDuCoup["places"] => {
    if (!p || typeof p !== "object") return [];
    const { cle, label, metres } = p as { cle?: unknown; label?: unknown; metres?: unknown };
    return typeof cle === "string" && typeof label === "string" ? [{ cle, label, metres: typeof metres === "number" ? metres : 0 }] : [];
  });
  return lues.length > 0 ? { faits: Array.isArray(faits) ? faits.filter((f): f is string => typeof f === "string") : [], places: lues } : null;
}
