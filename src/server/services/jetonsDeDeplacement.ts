import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { canonicalJson } from "@/src/core/rules/engineChange";
import type { EngineSigningKey } from "@/src/server/services/engineSigning";

/**
 * V4-147 (esquisse A) — les jetons signés de la fenêtre « la cible bouge » à
 * la table. Rien ne bouge d'office : le serveur calcule la place (poussée,
 * traction) ou la portée (téléportation) et la signe ; le bouton de la
 * fenêtre la renvoie, et seul ce qui a été signé s'écrit. Ainsi une joueuse
 * ne pose pas un jeton où elle veut en se disant « poussée ».
 *
 * - `placement` : une place calculée pour un participant (« Placer les jetons »).
 * - `teleport` : la portée d'une téléportation (« Choisir sur le plan ») ; le
 *   point se choisit ensuite, vérifié comme à l'activation (distance, espace
 *   libre, vue). Il ne sert qu'une fois : son heure s'inscrit dans l'état de
 *   jeu de qui se téléporte (`ressource TELEPORT_JETON`).
 *
 * Même clé et même forme que le jeton de dégâts (HMAC-SHA256, dix minutes).
 */
const zJetonPlacement = z
  .object({
    k: z.literal("placement"),
    combat: z.string().uuid(),
    participant: z.string().uuid(),
    x: z.number().finite(),
    y: z.number().finite(),
    iat: z.string().datetime(),
  })
  .strict();
export type JetonPlacement = z.infer<typeof zJetonPlacement>;

const zJetonTeleport = z
  .object({
    k: z.literal("teleport"),
    combat: z.string().uuid(),
    participant: z.string().uuid(),
    entity: z.string().uuid(),
    range_m: z.number().positive().max(10000),
    described: z.boolean(),
    /** V4-197 (Foulée des fées) : la règle qui téléporte (le sort, l'aptitude), notée avec la place de départ. */
    rule: z.string().min(1).max(120).optional(),
    iat: z.string().datetime(),
  })
  .strict();
export type JetonTeleport = z.infer<typeof zJetonTeleport>;

/** La ressource de l'état de jeu où s'inscrit l'heure (ms) du dernier jeton de téléportation servi. */
export const TELEPORT_JETON = "teleport:jeton";

const DUREE_MS = 10 * 60 * 1000;

/** V4-118 : exporté pour les autres jetons de la table (la réserve de dégâts), même clé, même forme. */
export function signer(corps: object, key: EngineSigningKey): string {
  const texte = canonicalJson(corps);
  const signature = createHmac("sha256", key.secret).update(texte, "utf8").digest("hex");
  return `${Buffer.from(texte, "utf8").toString("base64url")}.${signature}`;
}

export function lire<T>(token: string, schema: z.ZodType<T & { iat: string }>, key: EngineSigningKey, now: Date): T | null {
  const [corps, signature] = token.split(".");
  if (!corps || !signature || !/^[0-9a-f]{64}$/.test(signature)) return null;
  const texte = Buffer.from(corps, "base64url").toString("utf8");
  const attendue = createHmac("sha256", key.secret).update(texte, "utf8").digest();
  if (!timingSafeEqual(attendue, Buffer.from(signature, "hex"))) return null;
  let brut: unknown;
  try {
    brut = JSON.parse(texte);
  } catch (erreur) {
    console.error("V4-147 : jeton de déplacement illisible", erreur);
    return null;
  }
  const lu = schema.safeParse(brut);
  if (!lu.success) return null;
  const age = now.getTime() - Date.parse(lu.data.iat);
  return age >= 0 && age <= DUREE_MS ? lu.data : null;
}

export function signerPlacement(p: { combatId: string; participantId: string; point: { x: number; y: number }; now?: Date }, key: EngineSigningKey): string {
  return signer(
    zJetonPlacement.parse({ k: "placement", combat: p.combatId, participant: p.participantId, x: p.point.x, y: p.point.y, iat: (p.now ?? new Date()).toISOString() }),
    key,
  );
}

export function lirePlacement(token: string, key: EngineSigningKey, now: Date = new Date()): JetonPlacement | null {
  return lire(token, zJetonPlacement, key, now);
}

export function signerTeleport(p: { combatId: string; participantId: string; entityId: string; porteeM: number; decrit: boolean; regle?: string; now?: Date }, key: EngineSigningKey): string {
  return signer(
    zJetonTeleport.parse({ k: "teleport", combat: p.combatId, participant: p.participantId, entity: p.entityId, range_m: p.porteeM, described: p.decrit, ...(p.regle ? { rule: p.regle } : {}), iat: (p.now ?? new Date()).toISOString() }),
    key,
  );
}

export function lireTeleport(token: string, key: EngineSigningKey, now: Date = new Date()): JetonTeleport | null {
  return lire(token, zJetonTeleport, key, now);
}
