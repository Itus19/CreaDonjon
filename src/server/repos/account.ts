import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

export interface ProfileRow {
  id: string;
  display_name: string;
  locale: string;
  account_role: string;
}

export async function getOwnProfile(supabase: TypedClient, userId: string): Promise<ProfileRow | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, locale, account_role")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Le nom de connexion et le numéro de SON propre compte (V3.1-80, section
 * Identité de la page Compte). Le seul endroit où l'on montre son numéro à
 * soi-même ; RLS (`profiles_select`) laisse toujours lire sa propre ligne.
 */
export async function getOwnHandle(supabase: TypedClient, userId: string): Promise<{ name: string; tag: string } | null> {
  const { data, error } = await supabase.from("profiles").select("handle_name, handle_tag").eq("id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data?.handle_name || !data.handle_tag) return null;
  return { name: data.handle_name, tag: data.handle_tag };
}

export interface AdminAccountRow {
  id: string;
  handle_name: string;
  handle_tag: string;
  account_role: string;
  must_change_password: boolean;
  password_reset_requested_at: string | null;
  created_at: string;
}

/**
 * Tous les comptes de la plateforme (V3.1-10, panneau superadmin), avec leur
 * numéro (`handle_tag`, ADR 0195) pour distinguer deux comptes de même nom.
 * **À n'appeler qu'après `isSuperadmin`** : la RLS (`profiles_select`) laisse
 * déjà `is_superadmin()` traverser toutes les lignes, aucun client
 * service-role nécessaire pour une simple lecture.
 */
export async function listAllAccountsForAdmin(supabase: TypedClient): Promise<AdminAccountRow[]> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, handle_name, handle_tag, account_role, must_change_password, password_reset_requested_at, created_at")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

/** Demandes "mot de passe oublié" en attente (V3.1-10) — lecture groupée pour un panneau MJ/superadmin, jamais un aller-retour par membre. RLS (`profiles_select`, `app.shares_world_with`) borne déjà aux profils partageant un monde avec l'appelant. */
export async function getPasswordResetRequestsForUsers(supabase: TypedClient, userIds: string[]): Promise<Record<string, string>> {
  if (userIds.length === 0) return {};
  const { data, error } = await supabase
    .from("profiles")
    .select("id, password_reset_requested_at")
    .in("id", userIds)
    .not("password_reset_requested_at", "is", null);
  if (error) throw new Error(error.message);
  return Object.fromEntries(data.map((row) => [row.id, row.password_reset_requested_at as string]));
}

export async function updateOwnProfile(
  supabase: TypedClient,
  userId: string,
  params: { displayName?: string; locale?: string }
): Promise<void> {
  const patch: { display_name?: string; locale?: string } = {};
  if (params.displayName !== undefined) patch.display_name = params.displayName;
  if (params.locale !== undefined) patch.locale = params.locale;
  if (Object.keys(patch).length === 0) return;

  const { error } = await supabase.from("profiles").update(patch).eq("id", userId);
  if (error) throw new Error(error.message);
}

/**
 * Suppression du compte de l'appelant (app.delete_own_account, security
 * definer) : jamais de client service-role ici, la fonction SQL fait
 * elle-meme le travail sous ses propres privileges, confinee au strict
 * necessaire (voir la migration pour la portee exacte et ses limites).
 */
export async function deleteOwnAccount(supabase: TypedClient): Promise<void> {
  const { error } = await supabase.rpc("delete_own_account");
  if (error) throw new Error(error.message);
}

/**
 * Tag à 4 chiffres des comptes donnés (V3.1-15, ADR 0032) — **à n'appeler que
 * pour le MJ de la campagne** : c'est la route qui décide si l'appelant y a
 * droit, la RLS de `profiles` laissant passer tout compte qui partage un
 * monde. Lecture groupée, jamais un aller-retour par membre.
 */
export async function getHandleTagsForUsers(supabase: TypedClient, userIds: string[]): Promise<Record<string, string>> {
  if (userIds.length === 0) return {};
  const { data, error } = await supabase.from("profiles").select("id, handle_tag").in("id", userIds).not("handle_tag", "is", null);
  if (error) throw new Error(error.message);
  return Object.fromEntries(data.map((row) => [row.id, row.handle_tag as string]));
}
