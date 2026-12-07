import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { writingAssistSchema } from "@/lib/blocks/schemas";
import { getBlockById } from "@/src/server/repos/blocks";
import { getEntityById } from "@/src/server/repos/entities";
import { proposeTextForBlock } from "@/src/server/ai/writingAssist";
import { proposeHistoireProse } from "@/src/server/ai/histoireProse";
import { blockLabel } from "@/src/core/ai/npcPortrait";
import { lignesDuBlocHistoire } from "@/src/core/ai/histoireProse";
import { TITRE_HISTOIRE } from "@/src/core/worldgen/history/histoire";
import { zTextBlockData } from "@/src/core/schemas/blocks/text";
import { resolveProviderForUser } from "@/src/server/ai/resolveProvider";
import { AiRateLimitError } from "@/src/server/ai/callAi";

// V3.2-273 (ADR 0146) : cette route attend un modèle d'IA (jusqu'à trois appels de 45 s) ;
// la durée permise est déclarée, au plafond du plan Hobby de Vercel (300 s).
export const maxDuration = 300;

/**
 * Assistance redactionnelle (V1-F3) : propose du texte pour un bloc `text`
 * existant. N'ecrit jamais le bloc directement — chaque proposition devient
 * une ligne `ai_proposals` en attente, relue via `POST /api/ai-proposals/
 * [proposalId]/apply` (ou `/reject`). Le bloc et l'entite viennent de la
 * route (`blockId`), jamais du corps de la requete ni de la sortie du
 * modele — c'est ce qui rend vrai "le modele ne peut referencer que des
 * identifiants fournis dans le contexte du tour" (critere du ticket).
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ blockId: string }> }) {
  const { blockId } = await params;

  const body = await request.json().catch(() => null);
  const parsed = writingAssistSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  }

  const block = await getBlockById(supabase, blockId);
  if (!block || block.block_type !== "text") {
    return NextResponse.json({ error: "Bloc de texte introuvable." }, { status: 404 });
  }
  const entity = await getEntityById(supabase, block.entity_id);
  if (!entity) {
    return NextResponse.json({ error: "Entité introuvable." }, { status: 404 });
  }

  // V3.1-224 (ADR 0103) : le fournisseur de CE compte, sinon celui de l'environnement.
  const provider = await resolveProviderForUser(supabase, user.id);
  if (!provider) {
    return NextResponse.json({ error: "Aucun fournisseur d'IA : déclare le tien dans ton compte." }, { status: 503 });
  }

  // V3.2-194 (PR 3) : la section « Histoire » se récrit en prose depuis sa
  // propre liste datée, et la prose qui invente une date ou un nom est refusée.
  // Le bloc n'est lisible que du MJ (RLS), donc seul le MJ arrive ici.
  const histoire = blockLabel(block) === TITRE_HISTOIRE ? zTextBlockData.safeParse(block.data) : null;

  try {
    const context = { worldId: entity.world_id, entityId: entity.id, userId: user.id };
    if (histoire?.success) {
      const lignes = lignesDuBlocHistoire(histoire.data);
      return NextResponse.json(await proposeHistoireProse(supabase, provider, context, blockId, lignes, parsed.data.instruction), { status: 200 });
    }
    const proposals = await proposeTextForBlock(
      supabase,
      provider,
      context,
      blockId,
      parsed.data.instruction
    );
    return NextResponse.json(proposals, { status: 200 });
  } catch (error) {
    if (error instanceof AiRateLimitError) {
      return NextResponse.json({ error: "Trop de propositions demandées, réessaie dans quelques minutes." }, { status: 429 });
    }
    throw error;
  }
}
