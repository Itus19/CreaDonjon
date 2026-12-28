import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { modePoste } from "@/lib/poste/mode";
import { createClientDuPorteur } from "@/lib/supabase/porteur";
import { zDemandeDeSignature } from "@/src/core/rules/demandeDeSignature";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { engineSigningKeyFromEnv, signerAvecLaCle } from "@/src/server/services/engineSigning";
import { isWorldAdmin } from "@/src/server/services/permissions";

/** Un piège avec ses obstacles, le plus gros corps que la base accepte (100 000 caractères), et de la marge. */
const TAILLE_MAX = 150_000;

/**
 * V4-4 (ADR 0187) — le portail signe pour un poste, qui n'a pas la clé.
 *
 * Droit : la session arrive par l'en-tête `Authorization` (pas de cookie, donc
 * rien qu'un autre site puisse déclencher), et seule une personne qui
 * ADMINISTRE le monde de la partie est servie : elle peut déjà y écrire
 * directement. Une joueuse est refusée, sinon elle signerait elle-même ses
 * touches et ses dégâts. Chaque fonction de la base borne ensuite le texte
 * signé à la campagne nommée. La clé ne sort jamais.
 *
 * Coût (docs/QUOTAS.md) : une vérification de session, la campagne, les rôles.
 */
export async function POST(request: NextRequest) {
  if (modePoste()) return NextResponse.json({ error: "Un poste ne signe pas." }, { status: 404 });
  const jeton = /^Bearer ([A-Za-z0-9._-]+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!jeton) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  const supabase = createClientDuPorteur(jeton);
  const {
    data: { user },
  } = await supabase.auth.getUser(jeton);
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const texte = await request.text();
  if (texte.length > TAILLE_MAX) return NextResponse.json({ error: "Demande trop longue." }, { status: 413 });
  let brut: unknown = null;
  try {
    brut = JSON.parse(texte);
  } catch {
    // catch-attendu : un corps qui n'est pas du JSON est refusé juste après, comme tout corps invalide.
  }
  const demande = zDemandeDeSignature.safeParse(brut);
  if (!demande.success) return NextResponse.json({ error: "Demande invalide." }, { status: 400 });

  // « Refusé » pour une campagne inconnue aussi : la réponse ne dit pas si elle existe.
  const campagne = await getCampaignById(supabase, demande.data.corps.campaign_id);
  if (!campagne || !(await isWorldAdmin(supabase, { worldId: campagne.world_id, userId: user.id }))) {
    return NextResponse.json({ error: "Seule la personne qui mène cette partie joue depuis l'app installée." }, { status: 403 });
  }

  try {
    return NextResponse.json(signerAvecLaCle(demande.data, engineSigningKeyFromEnv()), { headers: { "Cache-Control": "no-store" } });
  } catch (erreur) {
    if (erreur instanceof ZodError) return NextResponse.json({ error: "Demande invalide." }, { status: 400 });
    throw erreur;
  }
}
