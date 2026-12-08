import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getLocale } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { resolveProviderForUser } from "@/src/server/ai/resolveProvider";
import { AiRateLimitError } from "@/src/server/ai/callAi";
import { proposeRuleBricksForEntry } from "@/src/server/services/ruleBricksProposals";
import type { Locale } from "@/src/i18n/request";

// Un ou deux appels de modèle (jusqu'à une minute chacun en local) : la durée permise est déclarée, au plafond du plan Hobby de Vercel.
export const maxDuration = 300;

const paramsSchema = z.object({ worldSlug: z.string().trim().min(1).max(200) });
const bodySchema = z.object({ entryKey: z.string().trim().min(1).max(200) }).strict();

const MESSAGES = {
  not_found: "Règle introuvable.",
  no_text: "Cette règle n'a pas de texte à convertir.",
  official_base: "Choisis d'abord une variante (« Règles actives ») : une règle officielle ne se modifie jamais.",
  model_failed: "Le modèle n'a pas proposé de briques valides. Réessaie, ou saisis-les à la main.",
} as const;

/**
 * V3.2-270 — « Proposer depuis le texte » : le modèle lit la règle et
 * propose ses briques, rangées dans `ai_proposals` (`pending`). Aucune
 * écriture dans le ruleset (règle absolue 9) : l'éditeur affiche la
 * proposition en brouillon, la personne la relit, puis l'enregistre par
 * `proposals/[proposalId]`. Réservé au MJ du monde.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ worldSlug: string }> }) {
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

  const provider = await resolveProviderForUser(supabase, user.id);
  if (!provider) return NextResponse.json({ error: "Aucun fournisseur d'IA : déclare le tien dans ton compte." }, { status: 503 });

  try {
    const result = await proposeRuleBricksForEntry(supabase, provider, {
      worldId: world.id,
      userId: user.id,
      entryKey: parsed.data.entryKey,
      locale: (await getLocale()) as Locale,
    });
    if (!result.ok) {
      const status = result.reason === "not_found" ? 404 : result.reason === "model_failed" ? 422 : 409;
      return NextResponse.json({ error: MESSAGES[result.reason], reason: result.reason, problems: result.reason === "model_failed" ? result.problems : undefined }, { status });
    }
    return NextResponse.json(result);
  } catch (error) {
    // Seul le cas connu est intercepté ; tout le reste remonte (500 de Next), jamais avalé.
    if (error instanceof AiRateLimitError) {
      return NextResponse.json({ error: "Trop de propositions demandées, réessaie dans quelques minutes." }, { status: 429 });
    }
    throw error;
  }
}
