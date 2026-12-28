import "server-only";
import { FonctionDuPortail, modePoste } from "@/lib/poste/mode";

/**
 * V4-4 (ADR 0187) — la SEULE lecture de `SUPABASE_SERVICE_ROLE_KEY` dans
 * l'app, pour les trois fabriques de clients service-role (`service.ts`,
 * `serviceAccountAuth.ts`, `serviceAccountProvisioning.ts`). Un poste refuse,
 * même si la clé traîne dans son environnement. `cleService.test.ts` échoue si
 * un autre fichier la lit.
 */
export function cleServiceRole(): string {
  if (modePoste()) throw new FonctionDuPortail("Lire la base au nom du serveur");
  return process.env.SUPABASE_SERVICE_ROLE_KEY!;
}

/** Vrai quand un client service-role peut se construire ici. */
export function cleServiceDisponible(): boolean {
  return !modePoste() && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
}
