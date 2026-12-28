import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { urlDuPortail } from "@/lib/poste/mode";
import type { DemandeDeSignature } from "@/src/core/rules/demandeDeSignature";
import type { Database } from "@/src/types/database";

const zReponse = z.object({ payload: z.string().min(2), signature: z.string().regex(/^[0-9a-f]{64}$/) });
const zRefus = z.object({ error: z.string() });
const DELAI_MS = 10_000;

/**
 * V4-4 (ADR 0187) — sur un poste, la signature se demande au portail, qui
 * garde seul `ENGINE_SIGNING_KEY`. La session de la personne part dans
 * l'en-tête ; le portail ne signe que pour qui administre le monde de la
 * partie. Le poste envoie ensuite lui-même le texte signé à la base.
 *
 * Coût (docs/QUOTAS.md) : un appel au portail par lecture ou écriture signée,
 * donc seulement quand une réaction est possible ; rien sur un tour ordinaire.
 */
export async function demanderSignatureAuPortail(supabase: SupabaseClient<Database>, demande: DemandeDeSignature): Promise<{ payload: string; signature: string }> {
  const { data } = await supabase.auth.getSession();
  const jeton = data.session?.access_token;
  if (!jeton) throw new Error("Signature du moteur : personne n'est connecté sur ce poste.");
  let reponse: Response;
  try {
    reponse = await fetch(`${urlDuPortail()}/api/moteur/signature`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${jeton}` },
      body: JSON.stringify(demande),
      // Le jeton ne suit jamais une redirection vers une autre adresse.
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(DELAI_MS),
    });
  } catch (cause) {
    throw new Error("Le portail ne répond pas : cette action du combat ne peut pas être signée.", { cause });
  }
  const corps: unknown = await reponse.json().catch(() => null);
  if (!reponse.ok) {
    const refus = zRefus.safeParse(corps);
    throw new Error(`Signature refusée par le portail (${reponse.status})${refus.success ? ` : ${refus.data.error}` : ""}`);
  }
  return zReponse.parse(corps);
}
