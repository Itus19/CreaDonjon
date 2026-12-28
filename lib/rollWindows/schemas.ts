import { z } from "zod";
import { CUNNING_STRIKES } from "@/src/core/schemas/cunningStrikes";

/**
 * V3.1-160 (ADR 0075) — ce qu'on fait d'une fenêtre de réaction : répondre
 * (sa propre ligne), « Continuer » (le MJ), ou reprendre (l'auteur du jet,
 * quand elle s'est fermée sans lui).
 */
export const rollWindowActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("answer"),
    index: z.number().int().min(0).max(19),
    use: z.boolean(),
    /** V4-125 (esquisse A) : les Frappes malicieuses cochées avec l'Attaque sournoise ; revérifiées par le serveur. */
    strikes: z.array(z.enum(CUNNING_STRIKES)).max(2).optional(),
    /** V4-197 (Omniprésence) : la seconde cible du Croc-en-jambe, une ligne du combat offerte par la fenêtre. */
    second_target: z.string().uuid().optional(),
    /** V4-197 (Échappatoire brumeuse) : l'option qui suit la téléportation (`<règle>#<activation>`), offerte par la fenêtre. */
    after: z.string().min(1).max(200).optional(),
  }),
  z.object({ action: z.literal("continue") }),
  z.object({ action: z.literal("resume") }),
]);
export type RollWindowAction = z.infer<typeof rollWindowActionSchema>;
