import { z } from "zod";

/**
 * V4-170 (ADR 0177) — la demande de fin de tour d'une joueuse, à la table.
 *
 * `public.end_own_turn` la dépose sur `combats.turn_end_request` après avoir
 * vérifié que la ligne est à elle ; l'écran du MJ la fait passer. Ce qui
 * reste à juger ici, avec l'ordre du tour que seul le serveur connaît
 * (`orderParticipants`) : la ligne demandée est-elle celle dont c'est le tour,
 * au round et au tour vus par la joueuse ? Sinon la demande est périmée et
 * s'efface sans rien faire. Il n'y a pas de « précédent ».
 */
export interface DemandeDeFinDeTour {
  participantId: string;
  round: number;
  turnIndex: number;
  userId: string;
}

const zDemande = z.object({
  participant: z.string().uuid(),
  round: z.number().int().min(0),
  turn_index: z.number().int().min(0),
  user_id: z.string().uuid(),
});

/** La colonne telle qu'en base ; illisible ou absente : aucune demande. */
export function lireDemandeDeFinDeTour(brut: unknown): DemandeDeFinDeTour | null {
  const lu = zDemande.safeParse(brut);
  if (!lu.success) return null;
  return { participantId: lu.data.participant, round: lu.data.round, turnIndex: lu.data.turn_index, userId: lu.data.user_id };
}

/**
 * `passer` : le tour de cette ligne, maintenant, et la table le permet.
 * `perimee` : tout le reste (un autre tour, un autre round, un combat qui n'est plus en cours, le droit coupé).
 */
export function verdictDeLaDemande(
  demande: DemandeDeFinDeTour,
  combat: { status: string; round: number; turnIndex: number },
  ordreIds: readonly string[],
  permis: boolean
): "passer" | "perimee" {
  if (!permis || combat.status !== "running") return "perimee";
  if (combat.round !== demande.round || combat.turnIndex !== demande.turnIndex) return "perimee";
  return ordreIds[combat.turnIndex] === demande.participantId ? "passer" : "perimee";
}

/** Une demande vaut-elle pour le tour affiché ? (L'écran de la joueuse montre « Fin demandée… ».) */
export function demandeEnCours(brut: unknown, tour: { round: number; turnIndex: number }): boolean {
  const d = lireDemandeDeFinDeTour(brut);
  return d !== null && d.round === tour.round && d.turnIndex === tour.turnIndex;
}
