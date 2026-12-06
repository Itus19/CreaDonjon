import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { APPEARANCE_LABEL, HIDDEN_LABEL, blockLabel } from "@/src/core/ai/npcPortrait";
import { listBlocksForEntity } from "@/src/server/repos/blocks";
import { appendNoteSegment } from "@/src/server/services/aiProposals";
import { createBlock } from "@/src/server/services/blocks";

type TypedClient = SupabaseClient<Database>;

/**
 * Un paragraphe public au bloc texte général d'une page (créé s'il n'y en a
 * pas) : la mort du personnage (ADR 0130), ou celle d'un PNJ pendant les
 * années d'absence (V3.2-158). Un échec se dit au journal du serveur sans
 * arrêter l'appelant.
 */
export async function ecrireSurLaPage(supabase: TypedClient, params: { entityId: string; userId: string; texte: string }): Promise<void> {
  const blocs = await listBlocksForEntity(supabase, params.entityId);
  let bloc = blocs.find((b) => b.block_type === "text" && blockLabel(b) !== APPEARANCE_LABEL && blockLabel(b) !== HIDDEN_LABEL);
  if (!bloc) {
    const cree = await createBlock(supabase, { entityId: params.entityId, blockType: "text", label: "Description", visibilityLevel: "public", visibilityScopeId: null, createdBy: params.userId });
    if (!cree.ok) {
      console.error("Page sans bloc texte, la mort n'y est pas écrite", params.entityId, cree.reason);
      return;
    }
    bloc = (await listBlocksForEntity(supabase, params.entityId)).find((b) => b.id === cree.block.id);
  }
  if (!bloc) return;
  const ajout = await appendNoteSegment(supabase, { blockId: bloc.id, entityId: params.entityId, segmentId: crypto.randomUUID(), text: params.texte, userId: params.userId });
  if (!ajout.ok) console.error("La mort n'a pas pu s'écrire sur la page", params.entityId, ajout.reason);
}
