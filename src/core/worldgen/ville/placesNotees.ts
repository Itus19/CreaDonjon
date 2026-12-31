import { z } from "zod";
import { MAX_SPACE_METRES, SIDES } from "../spacePlan";

/**
 * V5-13 (ADR 0222, points 5 et 7) — une page fixe sa place : un point en mètres
 * depuis le centre de la ville, jamais un rang, et l'enveloppe de son bâtiment.
 * Notée une fois, elle ne dépend plus du générateur : que la ville grandisse,
 * qu'un quartier change de main, le lieu reste où il est, et ses pièces aussi.
 */
const zPoint = z.number().min(-5_000).max(5_000);
const zMetres = z.number().positive().max(MAX_SPACE_METRES);

export const zPlaceNotee = z.object({ x: zPoint, y: zPoint, w: zMetres, d: zMetres, street: z.enum(SIDES) });
export type PlaceNotee = z.infer<typeof zPlaceNotee>;

export const PLACES_NOTEES_MAX = 400;
/** Par identifiant de page. */
export const zPlacesNotees = z.record(z.string().min(1).max(160), zPlaceNotee).refine((r) => Object.keys(r).length <= PLACES_NOTEES_MAX, { message: "Trop de places notées." });

/** L'enveloppe du bâtiment où se tient la scène : ce qu'il faut pour tirer ses pièces sans relire la ville à chaque tour. */
export const zBatimentDeLaScene = z.object({ locationId: z.string(), w: zMetres, d: zMetres, street: z.enum(SIDES) });
export type BatimentDeLaScene = z.infer<typeof zBatimentDeLaScene>;
