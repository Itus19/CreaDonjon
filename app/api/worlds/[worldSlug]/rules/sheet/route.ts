import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getLocale } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getWorldBySlug } from "@/src/server/services/worlds";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { enregistrerFiche, lireFichePourEditeur } from "@/src/server/services/editeurDeFiche";
import { marquerPropositionAppliquee } from "@/src/server/services/ruleBricksProposals";
import { ENTRY_TYPES } from "@/src/core/schemas/rule-blocks/entry-types";

/**
 * V4-63 — la route unique de l'éditeur de fiche (`specs/editeur-de-fiche.md`
 * §4.3, ligne 3). Toutes les familles passent par ici ; la donnée de chaque
 * bloc est validée par le schéma Zod de son type dans `construireFiche`
 * (src/core/rules/editeurDeFiche.ts), avant toute écriture. Réservée au MJ
 * du monde, et seulement dans sa variante active (règle 18).
 */

const zCle = z.string().trim().min(1).max(200);
const zParams = z.object({ worldSlug: z.string().trim().min(1).max(200) });

const zCorps = z
  .object({
    /** Absente : créer. Présente : modifier cette fiche. */
    entryKey: zCle.optional(),
    entryType: z.enum(ENTRY_TYPES),
    name: z.string().max(200),
    blocks: z.array(z.object({ block_type: z.string().min(1).max(60), data: z.unknown() }).strict()).max(40),
    /** V3.2-270 : la proposition du modèle relue dans l'éditeur ; elle passe « appliquée » avec ce qui est écrit. */
    proposalId: z.string().uuid().optional(),
    /** V4-63, PR 3 : la classe d'une sous-classe, à sa création (fixe ensuite). */
    parentClassKey: zCle.optional(),
  })
  .strict();

async function autoriser(worldSlugBrut: string) {
  const p = zParams.safeParse({ worldSlug: worldSlugBrut });
  if (!p.success) return { erreur: NextResponse.json({ error: "Adresse invalide." }, { status: 400 }) } as const;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { erreur: NextResponse.json({ error: "Non authentifié." }, { status: 401 }) } as const;
  const world = await getWorldBySlug(supabase, p.data.worldSlug);
  // « Refusé » et « introuvable » se confondent : un monde qu'on ne voit pas n'est pas annoncé.
  if (!world || !(await isWorldAdmin(supabase, { worldId: world.id, userId: user.id }))) {
    return { erreur: NextResponse.json({ error: "Réservé au MJ de ce monde." }, { status: 403 }) } as const;
  }
  return { supabase, worldId: world.id, userId: user.id } as const;
}

const STATUTS = { no_variant: 409, not_found: 404, invalid: 400, type_mismatch: 400 } as const;

/** Les blocs d'une fiche tels que le moteur les lit, pour la rouvrir dans l'éditeur. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const cle = zCle.safeParse(request.nextUrl.searchParams.get("entryKey"));
  if (!cle.success) return NextResponse.json({ error: "Clé de fiche invalide." }, { status: 400 });
  const a = await autoriser(worldSlug);
  if ("erreur" in a) return a.erreur;
  const r = await lireFichePourEditeur(a.supabase, { worldId: a.worldId, entryKey: cle.data, locale: await getLocale() });
  if (!r.ok) {
    const error = r.reason === "no_variant" ? "Choisis d'abord une variante (« Règles actives ») : une règle officielle ne se modifie jamais." : "Fiche introuvable.";
    return NextResponse.json({ error, reason: r.reason }, { status: STATUTS[r.reason] });
  }
  return NextResponse.json(r.fiche);
}

/** Créer (sans `entryKey`) ou modifier une fiche. */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ worldSlug: string }> }) {
  const { worldSlug } = await params;
  const corps = zCorps.safeParse(await request.json().catch(() => null));
  if (!corps.success) return NextResponse.json({ error: corps.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });
  const a = await autoriser(worldSlug);
  if ("erreur" in a) return a.erreur;
  const { proposalId, ...fiche } = corps.data;
  const r = await enregistrerFiche(a.supabase, { worldId: a.worldId, ...fiche, locale: await getLocale() });
  if (!r.ok) return NextResponse.json({ error: r.message, reason: r.reason, erreurs: r.erreurs }, { status: STATUTS[r.reason] });
  if (proposalId && fiche.entryKey) {
    // Ce qui a réellement été écrit des blocs qu'une proposition remplit (effets d'un sort, ou briques d'une aptitude).
    const ecrit = Object.fromEntries(
      ["effects", "resources", "activation", "coverage", "forced_save_failures"].map((t) => [t, fiche.blocks.find((b) => b.block_type === t)?.data ?? null])
    );
    const p = await marquerPropositionAppliquee(a.supabase, { proposalId, worldId: a.worldId, userId: a.userId, entryKey: fiche.entryKey, ecrit });
    // La fiche est écrite : une proposition déjà classée ailleurs ne fait pas échouer l'enregistrement.
    if (!p.ok) console.error("proposition d'effets non marquée appliquée", p.reason);
  }
  return NextResponse.json(r, { status: corps.data.entryKey ? 200 : 201 });
}
