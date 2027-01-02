import "server-only";
import { z } from "zod";
import type { Personne } from "@/lib/poste/billet";
import { coteDuClient } from "@/lib/supabase/cote";
import { createClient } from "@/lib/supabase/server";

const reponseSchema = z.object({ access_token: z.string(), refresh_token: z.string() });

/**
 * V5-72 — ouvre la session de la machine au nom de cette personne, et pose son
 * cookie. La clé des comptes reste ici : la page ne la voit jamais. Ensuite la
 * session se renouvelle seule, sans Internet (ADR 0234).
 */
export async function ouvrirLaSessionDeLaMachine(personne: Personne): Promise<void> {
  const supabase = await createClient();
  const { POSTE_BASE_URL: url, POSTE_CLE_COMPTES: cle } = process.env;
  if (coteDuClient(supabase) !== "machine" || !url || !cle) throw new Error("La session de la machine ne s'ouvre que de son côté.");
  const reponse = await fetch(`${url}/auth/v1/poste/session`, { method: "POST", headers: { "content-type": "application/json", "x-cle-des-comptes": cle }, body: JSON.stringify(personne) });
  if (!reponse.ok) throw new Error(`La base de la machine a refusé la session (${reponse.status}).`);
  const { error } = await supabase.auth.setSession(reponseSchema.parse(await reponse.json()));
  if (error) throw error;
}
