import { NextResponse, type NextRequest } from "next/server";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { repondreVigilantSolo } from "@/src/server/services/turnLoop";
import type { Locale } from "@/src/i18n/request";
import type { ReponseVigilantSolo } from "@/lib/solo/types";
import { brancherLesSuitesAutomatiques } from "@/src/server/services/suitesAutomatiquesBranchees";

// V4-197 (Fragilisation occulte) : la suite d'une réaction automatique se joue par l'activation d'aptitude.
brancherLesSuitesAutomatiques();

const bodySchema = z.object({
  campaignId: z.string().uuid(),
  /** L'allié avec qui échanger l'Initiative ; `null` : garder son rang. */
  allieId: z.string().uuid().nullable(),
});

const REFUS = {
  plus_en_attente: { status: 409, message: "La question de Vigilant n'est plus posée." },
  introuvable: { status: 404, message: "Cet allié n'est pas dans le combat." },
  pas_un_allie: { status: 400, message: "Ce n'est pas un allié." },
  neutralise: { status: 409, message: "Cet allié est Neutralisé : l'échange est impossible." },
  sans_initiative: { status: 409, message: "Cet allié n'a pas encore d'Initiative." },
} as const;

/**
 * V4-191 (esquisse S-B) — la réponse à la question de Vigilant en solo :
 * échanger son Initiative avec un allié, ou garder son rang. Le personnage est
 * celui que la personne joue dans cette partie (`personnageDuJoueur`), jamais
 * un identifiant venu du client.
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

  const r = await repondreVigilantSolo(supabase, {
    entityId: qui.entityId,
    campaignId: parsed.data.campaignId,
    callerId: user.id,
    locale: (await getLocale()) as Locale,
    allieId: parsed.data.allieId,
  });
  if (!r.ok) {
    const refus = REFUS[r.reason];
    return NextResponse.json({ error: refus.message }, { status: refus.status });
  }
  const reponse: ReponseVigilantSolo = { faits: r.faits, chained: r.chained };
  return NextResponse.json(reponse, { status: 200 });
}
