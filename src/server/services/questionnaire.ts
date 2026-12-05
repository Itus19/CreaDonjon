import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database, Json } from "@/src/types/database";
import { deltaToward } from "@/src/core/psyche/apply";
import { INTEREST_KEYS } from "@/src/core/psyche/interests";
import { PERSONALITY_POLE_KEYS, WORLDVIEW_POLE_KEYS, type PersonalityPoleKey, type WorldviewPoleKey } from "@/src/core/psyche/keys";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zWorldviewBlockData } from "@/src/core/schemas/blocks/worldview";
import { listBlocksForEntity } from "@/src/server/repos/blocks";
import { createBlock, updateBlockContent } from "@/src/server/services/blocks";
import { addPersonalityEvent, addWorldviewEvent } from "@/src/server/services/psyche";
import { canUserEditEntityById } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;

const zPole = z.number().int().min(-100).max(100);

/**
 * V3.2-36 — ce que l'écran du questionnaire envoie : le résultat calculé dans
 * le navigateur par le noyau (`questionnaire.ts`), relu et peut-être corrigé
 * par la personne. Rien n'en sort de la base : c'est une saisie comme une
 * autre, validée ici (règle 4).
 */
export const zQuestionnaireResult = z.object({
  personality: z.record(z.enum(PERSONALITY_POLE_KEYS), zPole),
  worldview: z.record(z.enum(WORLDVIEW_POLE_KEYS), zPole),
  priority: z.array(z.enum(PERSONALITY_POLE_KEYS)).max(2),
  aspirations: z
    .array(z.object({ horizon: z.enum(["life", "arc", "session"]), text: z.string().trim().min(1).max(200) }))
    .max(3),
  interests: z.array(z.object({ key: z.enum(INTEREST_KEYS), value: zPole.refine((v) => v !== 0) })).max(INTEREST_KEYS.length),
  /** Facultative : `null` quand la partie intimité a été sautée (la fiche garde la sienne). */
  intimacy: zPersonalityBlockData.shape.intimacy.unwrap().unwrap().nullable(),
});
export type QuestionnaireResult = z.infer<typeof zQuestionnaireResult>;

export type ApplyQuestionnaireResult = { ok: true } | { ok: false; reason: "forbidden" | "conflict" };

const SUMMARY = "Questionnaire de psyché";

/**
 * Applique un questionnaire à une fiche, en écrasant pôles, prioritaires,
 * aspirations, intérêts (et l'intimité si elle a été remplie). Les pôles
 * passent par le journal (un souvenir « Questionnaire de psyché » par bloc,
 * delta calculé pour atteindre la valeur malgré l'amortissement) ; le reste
 * par l'écriture du bloc, qui recalcule aussi les façades (V3.2-40). Un bloc
 * absent est créé, visible des joueurs comme le reste de la fiche.
 *
 * Coût : une lecture des blocs, puis deux à six écritures, une fois.
 */
export async function applyQuestionnaire(supabase: TypedClient, params: { entityId: string; userId: string; result: QuestionnaireResult }): Promise<ApplyQuestionnaireResult> {
  if (!(await canUserEditEntityById(supabase, { entityId: params.entityId, userId: params.userId }))) return { ok: false, reason: "forbidden" };
  const { result } = params;
  const blocs = await listBlocksForEntity(supabase, params.entityId);

  const assurer = async (blockType: "personality" | "worldview", label: string) => {
    const existant = blocs.find((b) => b.block_type === blockType);
    if (existant) return { id: existant.id, version: existant.version, data: existant.data, display: existant.display, visibilityLevel: existant.visibility_level, visibilityScopeId: existant.visibility_scope_id };
    const cree = await createBlock(supabase, { entityId: params.entityId, blockType, label, visibilityLevel: "players", visibilityScopeId: null, createdBy: params.userId });
    if (!cree.ok) return null;
    const b = cree.block;
    return { id: b.id, version: b.version, data: b.data, display: b.display as unknown as Json, visibilityLevel: b.visibilityLevel, visibilityScopeId: b.visibilityScopeId };
  };

  // Tempérament : pôles par le journal, puis le reste du bloc.
  const perso = await assurer("personality", "Personnalité");
  if (!perso) return { ok: false, reason: "forbidden" };
  const persoData = zPersonalityBlockData.parse(perso.data);
  const persoDeltas: Partial<Record<PersonalityPoleKey, number>> = {};
  for (const key of PERSONALITY_POLE_KEYS) {
    const d = deltaToward(persoData.poles.find((p) => p.key === key)?.value ?? 0, result.personality[key] ?? 0);
    if (d !== 0) persoDeltas[key] = d;
  }
  let version = perso.version;
  let data = persoData;
  if (Object.keys(persoDeltas).length > 0) {
    const ev = await addPersonalityEvent(supabase, { blockId: perso.id, expectedVersion: version, summary: SUMMARY, deltas: persoDeltas, occurredAtIngame: null, origin: "player", actorUserId: params.userId });
    if (!ev.ok) return { ok: false, reason: ev.reason === "conflict" ? "conflict" : "forbidden" };
    version = ev.block.version;
    data = zPersonalityBlockData.parse(ev.block.data);
  }
  const ecrit = await updateBlockContent(supabase, {
    id: perso.id,
    expectedVersion: version,
    display: perso.display,
    data: {
      ...data,
      priority: result.priority,
      aspirations: result.aspirations.map((a) => ({ id: crypto.randomUUID(), text: a.text, horizon: a.horizon, intensity: 2, visibility: { level: "public", scopeId: null } })),
      interests: result.interests,
      intimacy: result.intimacy ?? data.intimacy,
    },
    visibilityLevel: perso.visibilityLevel,
    visibilityScopeId: perso.visibilityScopeId,
    changedBy: params.userId,
  });
  if (!ecrit.ok) return { ok: false, reason: ecrit.reason === "conflict" ? "conflict" : "forbidden" };

  // Convictions : les pôles seulement.
  const vues = await assurer("worldview", "Convictions");
  if (!vues) return { ok: false, reason: "forbidden" };
  const vuesData = zWorldviewBlockData.parse(vues.data);
  const vuesDeltas: Partial<Record<WorldviewPoleKey, number>> = {};
  for (const key of WORLDVIEW_POLE_KEYS) {
    const d = deltaToward(vuesData.poles.find((p) => p.key === key)?.value ?? 0, result.worldview[key] ?? 0);
    if (d !== 0) vuesDeltas[key] = d;
  }
  if (Object.keys(vuesDeltas).length > 0) {
    const ev = await addWorldviewEvent(supabase, { blockId: vues.id, expectedVersion: vues.version, summary: SUMMARY, deltas: vuesDeltas, occurredAtIngame: null, origin: "player", actorUserId: params.userId });
    if (!ev.ok) return { ok: false, reason: ev.reason === "conflict" ? "conflict" : "forbidden" };
  }
  return { ok: true };
}
