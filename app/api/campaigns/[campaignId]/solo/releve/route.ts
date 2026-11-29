import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { passerLaMain } from "@/src/server/services/soloReleve";

const zParams = z.object({ campaignId: z.string().uuid() });
/** ADR 0130 : liste fermée des relèves ; l'héritier s'y ajoutera. Le compagnon est revérifié côté serveur contre la scène. */
const zCorps = z.discriminatedUnion("mode", [z.object({ mode: z.literal("nouveau") }).strict(), z.object({ mode: z.literal("compagnon"), entityId: z.string().uuid() }).strict()]);

const ERREURS = {
  introuvable: { status: 404, error: "Partie introuvable." },
  interdit: { status: 403, error: "Cette partie n'est pas la tienne." },
  vivant: { status: 409, error: "Ton personnage est encore en vie." },
  pas_compagnon: { status: 409, error: "Cette personne ne peut pas reprendre la route." },
} as const;

/**
 * ADR 0130 — La relève, depuis l'écran de fin : le défunt repose, quelqu'un
 * d'autre reprend dans le même monde. Rend l'adresse où continuer (la
 * création du nouveau personnage). Le personnage et son état sont relus ici,
 * jamais pris de la requête.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ campaignId: string }> }) {
  const adresse = zParams.safeParse(await params);
  if (!adresse.success) return NextResponse.json({ error: "Adresse invalide." }, { status: 400 });
  const corps = zCorps.safeParse(await request.json().catch(() => null));
  if (!corps.success) return NextResponse.json({ error: "Demande invalide." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const r = await passerLaMain(supabase, { campaignId: adresse.data.campaignId, userId: user.id, qui: corps.data });
  if ("refus" in r) {
    const e = ERREURS[r.refus];
    return NextResponse.json({ error: e.error }, { status: e.status });
  }
  return NextResponse.json({ suite: r.suite }, { status: 200 });
}
