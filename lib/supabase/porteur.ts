import "server-only";
import { construireSansCookie } from "@/lib/supabase/cote";

/**
 * V4-4 — le client d'une personne connue par son jeton d'accès (en-tête
 * `Authorization`), sans cookie : un poste qui parle au portail. Clé publique
 * et RLS de cette personne, rien de plus. Seul le portail le reçoit : toujours la table.
 */
export const createClientDuPorteur = (jeton: string) => construireSansCookie("table", jeton);
