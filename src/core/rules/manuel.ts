import { z } from "zod";
import { zLangueEcrite } from "./etudesEtat";

/** Un livre qui enseigne une compétence, jusqu'à un niveau, dans une langue. */
export const zManuel = z.object({ skill: z.string().min(1).max(120), level: z.number().int().min(1).max(40), language: zLangueEcrite });
export type Manuel = z.infer<typeof zManuel>;

/** Un livre du SRD pèse cinq livres. */
export const POIDS_D_UN_LIVRE = { value: 5, unit: "lb" } as const;
