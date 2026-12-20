import "server-only";
import { z } from "zod";
import type { ReserveDeDegats } from "@/src/core/rules/effectList";
import { zSaveRequestEffect } from "@/src/core/rules/saveRequest";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import { engineSigningKeyFromEnv, type EngineSigningKey } from "@/src/server/services/engineSigning";
import { lire, signer } from "@/src/server/services/jetonsDeDeplacement";

/**
 * V4-118 (H4, esquisse table A) — le jeton signé d'une réserve de dégâts
 * retenue au jet (total, plafond, cibles, issues des sauvegardes), et la
 * retenue elle-même. Sans dépendance vers le jet ciblé : celui-ci (le sort
 * de zone) et les activations l'appellent ; « Infliger » vit dans
 * `reserveALaTable.ts`.
 */

/** La ressource de l'état de jeu du lanceur où s'inscrit l'heure (ms) du dernier jeton de réserve servi. */
export const RESERVE_JETON = "reserve:jeton";

const zJetonReserve = z
  .object({
    k: z.literal("reserve"),
    combat: z.string().uuid(),
    entity: z.string().uuid(),
    label: z.string().min(1).max(200),
    total: z.number().int().min(0).max(10000),
    plafond: z.number().int().min(0).max(10000).nullable(),
    cibles: z.array(z.string().uuid()).min(2).max(20),
    damage_type: z.string().min(1).max(40).optional(),
    /** Un sort à sauvegarde : l'issue de chaque cible, déjà lancée au jet, et ce que vaut une réussite (« moitié »). */
    sauvegardes: z.record(z.string().uuid(), z.boolean()).optional(),
    on_success: z.string().min(1).max(40).optional(),
    /** Les PJ pris dans la zone : leur demande de sauvegarde, prête, que « Infliger » ouvre avec leur part pour dégâts. */
    demandes: z
      .array(z.object({ participantId: z.string().uuid(), label: z.string().min(1).max(200), ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]), dc: z.number().int().min(0).max(40), effect: zSaveRequestEffect }).strict())
      .max(20)
      .optional(),
    iat: z.string().datetime(),
  })
  .strict();
export type JetonReserve = z.infer<typeof zJetonReserve>;

export function signerReserve(p: Omit<JetonReserve, "k" | "iat"> & { now?: Date }, key: EngineSigningKey): string {
  const { now, ...corps } = p;
  return signer(zJetonReserve.parse({ k: "reserve", ...corps, iat: (now ?? new Date()).toISOString() }), key);
}

export function lireReserve(token: string, key: EngineSigningKey, now: Date = new Date()): JetonReserve | null {
  return lire(token, zJetonReserve, key, now);
}

/** Ce que la rangée reçoit pour faire choisir les parts. */
export interface ReserveARepartir {
  jeton: string;
  /** Le nom de la capacité ou du sort, pour l'étiquette de la carte. */
  label: string;
  total: number;
  plafond: number | null;
  cibles: { participantId: string; label: string; part: number }[];
}

/**
 * Au jet : les dégâts de la réserve sont-ils à faire répartir ? À la table
 * seulement (le solo lit la phrase), en combat, sur deux cibles au moins.
 * Rend alors les effets sans ces dégâts, et la réserve à répartir.
 */
export function retenirLaReserve(p: {
  reserve: ReserveDeDegats | undefined;
  effects: readonly ResolvedEffect[];
  solo: boolean;
  combatId: string | null;
  entityId: string;
  label: string;
  participants: readonly CombatParticipantRow[];
  /** Un sort à sauvegarde : l'issue de chaque cible (par ligne) et ce que vaut une réussite ; la part s'y plie à « Infliger ». */
  sauvegardes?: Readonly<Record<string, boolean>>;
  onSuccess?: string;
  /** Les demandes de sauvegarde des PJ, ouvertes à « Infliger » avec leur part. */
  demandes?: JetonReserve["demandes"];
}): { effects: ResolvedEffect[]; aRepartir: ReserveARepartir | null } {
  const lignes = Object.keys(p.reserve?.parts ?? {}).flatMap((cle) => {
    const ligne = cle.startsWith("participant:") ? p.participants.find((x) => `participant:${x.id}` === cle) : undefined;
    return ligne ? [ligne] : [];
  });
  if (!p.reserve || p.solo || !p.combatId || lignes.length < 2 || lignes.length !== Object.keys(p.reserve.parts).length) return { effects: [...p.effects], aRepartir: null };
  const reserve = p.reserve;
  const jeton = signerReserve(
    { combat: p.combatId, entity: p.entityId, label: p.label.slice(0, 200), total: reserve.total, plafond: reserve.plafond, cibles: lignes.map((l) => l.id), ...(reserve.damage_type ? { damage_type: reserve.damage_type } : {}), ...(p.sauvegardes ? { sauvegardes: { ...p.sauvegardes } } : {}), ...(p.onSuccess ? { on_success: p.onSuccess } : {}), ...(p.demandes && p.demandes.length > 0 ? { demandes: p.demandes } : {}) },
    engineSigningKeyFromEnv(),
  );
  return {
    effects: p.effects.filter((e) => !(e.action === "deal_damage" && e.pool)),
    aRepartir: { jeton, label: p.label, total: reserve.total, plafond: reserve.plafond, cibles: lignes.map((l) => ({ participantId: l.id, label: l.label, part: reserve.parts[`participant:${l.id}`] ?? 0 })) },
  };
}

