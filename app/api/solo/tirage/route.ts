import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { garderLeTirageSolo } from "@/src/server/services/tirageAuChoixSolo";
import type { Locale } from "@/src/i18n/request";
import type { ReponseTirageSolo } from "@/lib/solo/types";
import { brancherLesSuitesAutomatiques } from "@/src/server/services/suitesAutomatiquesBranchees";

// Le tour des PNJ qui suit peut jouer la suite d'une réaction automatique.
brancherLesSuitesAutomatiques();

const bodySchema = z.object({
  campaignId: z.string().uuid(),
  /** Le dé gardé ; le serveur le vérifie parmi les deux qu'il a lancés. */
  valeur: z.number().int().min(1).max(100),
});

const REFUS = {
  plus_en_attente: { status: 409, message: "Aucun tirage n'attend de choix." },
  tirage_inconnu: { status: 400, message: "Ce dé n'est pas l'un des deux tirés." },
} as const;

/**
 * V4-197 (Chaos maîtrisé, esquisse solo A) — garder l'un des deux dés d'un double tirage en solo. Le personnage est
 * celui que la personne joue dans cette partie (`personnageDuJoueur`), jamais un identifiant venu du client.
 */
export async function POST(request: NextRequest) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Corps invalide." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const qui = await personnageDuJoueur(supabase, { campaignId: parsed.data.campaignId, userId: user.id });
  if ("refus" in qui) return NextResponse.json({ error: qui.refus === "interdit" ? "Ce n'est pas ta partie." : "Partie introuvable." }, { status: qui.refus === "interdit" ? 403 : 404 });

  const r = await garderLeTirageSolo(supabase, {
    entityId: qui.entityId,
    campaignId: parsed.data.campaignId,
    callerId: user.id,
    locale: (await getLocale()) as Locale,
    valeur: parsed.data.valeur,
  });
  if (!r.ok) {
    const refus = REFUS[r.reason];
    return NextResponse.json({ error: refus.message }, { status: refus.status });
  }
  const reponse: ReponseTirageSolo = { faits: r.faits };
  return NextResponse.json(reponse, { status: 200 });
}
