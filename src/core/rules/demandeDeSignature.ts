import { z } from "zod";
import { zEngineChange, zEngineRaiseDead, zEngineReadRequest, zEngineSpellTrapPlace, zEngineTrapSpring, zEngineUsageChange, zEngineWindowOpen, zEngineWindowResume } from "./engineChange";

/**
 * V4-4 (ADR 0187) — ce que le moteur demande à signer, avant la clé : le genre
 * et le corps, sans `key_id`, `nonce` ni `issued_at`, que pose celui qui signe.
 * Le portail signe pour lui-même ou pour un poste avec cette même forme : le
 * corps repasse par le schéma fermé du genre, une clé en trop est refusée.
 */
const SCHEMAS = {
  changement: zEngineChange,
  lecture: zEngineReadRequest,
  fenetre_ouvrir: zEngineWindowOpen,
  fenetre_reprendre: zEngineWindowResume,
  usages: zEngineUsageChange,
  relever: zEngineRaiseDead,
  piege: zEngineTrapSpring,
  glyphe: zEngineSpellTrapPlace,
} as const;

export const zDemandeDeSignature = z
  .object({
    genre: z.enum(["changement", "lecture", "fenetre_ouvrir", "fenetre_reprendre", "usages", "relever", "piege", "glyphe"]),
    /** Un jeton de dégâts donne le sien : la base refuse qu'il serve deux fois. */
    nonce: z.string().uuid().optional(),
    corps: z.object({ campaign_id: z.string().uuid() }).passthrough(),
  })
  .strict();
export type DemandeDeSignature = z.infer<typeof zDemandeDeSignature>;

/** Le corps complet, prêt à signer. Jette une `ZodError` s'il ne respecte pas le schéma de son genre. */
export function corpsASigner(demande: DemandeDeSignature, pose: { key_id: string; nonce: string; issued_at: string }): Record<string, unknown> {
  return SCHEMAS[demande.genre].parse({ ...demande.corps, ...pose, nonce: demande.nonce ?? pose.nonce });
}
