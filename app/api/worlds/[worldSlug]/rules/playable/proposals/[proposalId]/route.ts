import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { applyRuleBricksProposal, rejectRuleBricksProposal } from "@/src/server/services/ruleBricksProposals";
import { zActivationBlockData, zCoverageBlockData, zRuleResourcesBlockData } from "@/src/core/schemas/rule-blocks/playable";
import { zForcedSaveFailuresBlockData, zModifiersBlockData } from "@/src/core/schemas/rule-blocks/blocks";

const paramsSchema = z.object({ worldSlug: z.string().trim().min(1).max(200), proposalId: z.string().uuid() });

/** Mêmes blocs que la route d'enregistrement de l'éditeur : absent, inchangé ; `null`, retiré. */
const bodySchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("apply"),
      entryKey: z.string().trim().min(1).max(200),
      resources: zRuleResourcesBlockData.nullable().optional(),
      activation: zActivationBlockData.nullable().optional(),
      coverage: zCoverageBlockData.nullable().optional(),
      // L'éditeur renvoie aussi ces blocs quand la personne les a touchés pendant la relecture.
      forced_save_failures: zForcedSaveFailuresBlockData.nullable().optional(),
      modifiers: zModifiersBlockData.nullable().optional(),
    })
    .strict(),
  z.object({ action: z.literal("reject"), entryKey: z.string().trim().min(1).max(200) }).strict(),
]);

const MESSAGES = {
  not_found: "Proposition introuvable.",
  not_pending: "Cette proposition a déjà été relue.",
  no_variant: "Choisis d'abord une variante (« Règles actives ») : une règle officielle ne se modifie jamais.",
  invalid: "Les briques ne sont pas valides.",
} as const;

/**
 * V3.2-270 — la relecture d'une proposition de briques : `apply` écrit les
 * briques relues (celles du modèle ou leur correction) dans la variante par
 * `savePlayableBlocks`, `reject` la classe. La proposition doit appartenir
 * au monde de l'adresse et viser la règle donnée. Réservé au MJ du monde.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ worldSlug: string; proposalId: string }> }) {
  const parsedParams = paramsSchema.safeParse(await params);
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsedParams.success || !parsed.success) {
    return NextResponse.json({ error: parsed.error?.issues[0]?.message ?? "Requête invalide." }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const world = await getWorldBySlug(supabase, parsedParams.data.worldSlug);
  if (!world) return NextResponse.json({ error: "Monde introuvable." }, { status: 404 });
  if (!(await isWorldAdmin(supabase, { worldId: world.id, userId: user.id }))) {
    return NextResponse.json({ error: "Réservé au MJ de ce monde." }, { status: 403 });
  }

  const commun = { proposalId: parsedParams.data.proposalId, worldId: world.id, userId: user.id, entryKey: parsed.data.entryKey };
  const result =
    parsed.data.action === "reject"
      ? await rejectRuleBricksProposal(supabase, commun)
      : await applyRuleBricksProposal(supabase, {
          ...commun,
          blocks: {
            resources: parsed.data.resources,
            activation: parsed.data.activation,
            coverage: parsed.data.coverage,
            forced_save_failures: parsed.data.forced_save_failures,
            modifiers: parsed.data.modifiers,
          },
        });
  if (!result.ok) {
    const status = result.reason === "not_found" ? 404 : result.reason === "invalid" ? 400 : 409;
    return NextResponse.json({ error: result.message ?? MESSAGES[result.reason], reason: result.reason }, { status });
  }
  return NextResponse.json({ ok: true });
}
