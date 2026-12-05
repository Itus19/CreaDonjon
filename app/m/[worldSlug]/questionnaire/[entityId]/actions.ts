"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getEntityById } from "@/src/server/repos/entities";
import { applyQuestionnaire, zQuestionnaireResult } from "@/src/server/services/questionnaire";
import { getWorldBySlug } from "@/src/server/services/worlds";

import { zSuiteQuestionnaire } from "@/lib/questionnaire/suite";

/**
 * V3.2-36 — « Appliquer » : écrit le résultat relu du questionnaire sur la
 * fiche (`applyQuestionnaire`), puis montre la synthèse (V3.2-134), qui mène
 * à la suite. Toute entrée est
 * validée par Zod (règle 4) ; le droit d'écrire est celui de la fiche.
 */
export async function appliquerQuestionnaireAction(worldSlug: string, entityId: string, suite: string, result: unknown): Promise<{ error: string } | void> {
  const parsed = z.object({ entityId: z.string().uuid(), suite: zSuiteQuestionnaire, result: zQuestionnaireResult }).safeParse({ entityId, suite, result });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Données invalides." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié." };
  const [world, entity] = await Promise.all([getWorldBySlug(supabase, worldSlug), getEntityById(supabase, parsed.data.entityId)]);
  if (!world || !entity || entity.world_id !== world.id) return { error: "Fiche introuvable." };

  const res = await applyQuestionnaire(supabase, { entityId: entity.id, userId: user.id, result: parsed.data.result });
  if (!res.ok) return { error: res.reason === "conflict" ? "La fiche a changé entre-temps : recharge la page." : "Tu ne peux pas modifier cette fiche." };
  redirect(`/m/${worldSlug}/questionnaire/${entity.id}/synthese?suite=${parsed.data.suite}`);
}
