import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { entreesDeLaVariante } from "@/src/core/rules/convocation";
import { effectToRow } from "@/src/core/rules/durableEffects";
import { passifsDuConvoque } from "@/src/core/rules/pouvoirsDuConvoque";
import { zTraitsBlockData, type StatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import { insertFeatureEffect } from "@/src/server/repos/activeEffects";
import type { EngineChangeLine } from "@/src/server/services/engineSigning";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-258 — ce que les traits de sa forme font durer sur une créature convoquée (`passive`), prêt à écrire sur sa ligne
 * de combat : ses auras, ce que subit qui la frappe, son explosion. `maitreCle` : la clé de porteur du lanceur, qu'une
 * zone « autre que le lanceur » épargne. Un nombre qui manque au lanceur : l'effet n'est pas posé, et on le dit.
 */
export function lignesDesPassifs(
  blocks: readonly { blockType: string; data: unknown }[],
  p: { stat: StatBlockBlockData; varianteId: string | null | undefined; refs: Readonly<Record<string, number>>; participantId: string; maitreCle: string; round: number | null },
): ReturnType<typeof effectToRow>[] {
  const lus = zTraitsBlockData.safeParse(blocks.find((b) => b.blockType === "traits")?.data);
  if (!lus.success) return [];
  const traits = entreesDeLaVariante(lus.data.traits, p.stat, p.varianteId);
  if (!traits.some((t) => t.passive)) return [];
  try {
    return passifsDuConvoque(traits, { bearer: `participant:${p.participantId}`, refs: p.refs, epargnes: [p.maitreCle], round: p.round }).map((x) => effectToRow(x.effet, x.cle));
  } catch (err) {
    console.error("V4-258 : les traits d'une créature convoquée n'ont pas pu se chiffrer", p.participantId, err);
    return [];
  }
}

/** Écriture directe (le MJ, le solo) : une insertion par effet. */
export async function poserLesPassifs(supabase: TypedClient, p: { campaignId: string; participantId: string; rows: ReturnType<typeof lignesDesPassifs> }): Promise<void> {
  for (const row of p.rows)
    await insertFeatureEffect(supabase, { campaignId: p.campaignId, bearer: { participantId: p.participantId }, label: row.label, sourceKey: row.source_key, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
}

/** Les mêmes pour une personne qui joue : des changements signés, à la suite de la convocation. */
export function changementsDesPassifs(participantId: string, rows: ReturnType<typeof lignesDesPassifs>): EngineChangeLine[] {
  return rows.map((row) => ({ kind: "effect_add" as const, id: participantId, bearer: "participant" as const, effect: { label: row.label, source_key: row.source_key, modifiers: row.modifiers, duration: row.duration, payload: row.payload as Record<string, unknown> } }));
}
