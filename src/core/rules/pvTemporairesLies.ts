import { z } from "zod";

/**
 * V4-197 (Voie de l'Arbre-Monde : Vitalité de l'arbre) — des PV temporaires qui tombent avec l'effet qui les a donnés
 * (« ceux qui restent disparaissent quand votre Rage prend fin »). La brique : `temp_hp.ends_with: "<effet>"`, l'id d'un
 * effet durable de celui qui les donne. Le lien se garde dans la charge utile de cet effet (`pvTemporairesLies`) : à sa
 * fin, chaque porteur lié perd ses PV temporaires, s'ils sont encore ceux-là. Comme les PV temporaires ne s'additionnent
 * pas (on garde le plus grand), un total plus haut que le don vient d'une autre source : il reste. Fonctions PURES.
 */
export const CLE_PV_LIES = "pvTemporairesLies";

export const zPvLie = z.object({ porteur: z.string().min(1).max(100), montant: z.number().int().min(1).max(9999) }).strict();
export type PvLie = z.infer<typeof zPvLie>;

/** Les liens que porte la charge utile d'un effet ; une charge mal formée n'en porte aucun. */
export function pvLiesDuPayload(payload: unknown): PvLie[] {
  if (!payload || typeof payload !== "object") return [];
  const lu = z.array(zPvLie).max(40).safeParse((payload as Record<string, unknown>)[CLE_PV_LIES]);
  return lu.success ? lu.data : [];
}

/** Ajoute des dons à ceux déjà liés : un nouveau don au même porteur remplace l'ancien (le dernier compte). */
export function lierDesPv(existants: readonly PvLie[], nouveaux: readonly PvLie[]): PvLie[] {
  const parPorteur = new Map(existants.map((l) => [l.porteur, l]));
  for (const n of nouveaux) if (n.montant > 0) parPorteur.set(n.porteur, n);
  return [...parPorteur.values()].slice(-40);
}

/** Les PV temporaires du porteur une fois l'effet fini : rien s'ils sont au plus le don (ce qu'il en reste), sinon inchangés. */
export function pvTemporairesApresLaFin(actuels: number, lie: number): number {
  return actuels > 0 && actuels <= lie ? 0 : actuels;
}
