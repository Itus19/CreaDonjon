import { z } from "zod";

/**
 * V4-50 (specs/histoire-du-monde.md §20) — la violence des sociétés, ce qui en
 * est commun à l'histoire et au jeu : les marques qu'elle laisse à une ville.
 * Module PUR.
 */

/** Ce qui marque une ville, dans l'ordre des données gardées : on ajoute à la fin, on ne retire jamais. */
export const FORMES_DE_MARQUE = ["sack", "massacre", "purge"] as const;
export type FormeDeMarque = (typeof FORMES_DE_MARQUE)[number];
/** Une ville garde au plus tant de marques : les plus vives. */
export const MARQUES_MAX = 4;

/** Une marque au présent : sa forme, son année, sa force (1 à 10, jamais montrée), l'État qui l'a faite et le peuple visé quand on les connaît. */
export const zMarqueDeViolence = z.object({
  form: z.enum(FORMES_DE_MARQUE),
  year: z.number().int(),
  force: z.number().int().min(1).max(10),
  by: z.string().min(1).max(200).nullable(),
  people: z.string().min(1).max(64).nullable(),
});
export type MarqueDeViolence = z.infer<typeof zMarqueDeViolence>;
