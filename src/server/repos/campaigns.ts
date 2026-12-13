import "server-only";
import { cache } from "react";
import { marquerReglesEcrites } from "@/src/server/repos/epoqueDesRegles";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

export interface CampaignRow {
  id: string;
  world_id: string;
  name: string;
  ruleset_id: string;
  gm_user_id: string | null;
  mode: string;
  party_entity_id: string | null;
  /** Réglages de table bruts (lus par `parseTableSettings`) : AG-10 en tire le niveau « Joueurs », sans requête de plus. */
  table_settings: Json;
  created_at: string;
  updated_at: string;
}

const CAMPAIGN_COLUMNS = "id, world_id, name, ruleset_id, gm_user_id, mode, party_entity_id, table_settings, created_at, updated_at";

/**
 * `React.cache()` (audit P-01, meme motif que `listEntitiesForWorld`) —
 * appele DEUX fois par rendu authentifie : par `listCampaigns` (service,
 * lui-meme memoise, depuis le layout du monde) et par
 * `listPlayerVisibleEntityIds` (depuis `getEntityTree`, layout de section).
 * Memoiser le service ne suffisait donc pas : le second chemin refaisait
 * la requete. Portee bornee au rendu courant, comme les autres.
 */
export const listCampaignsForWorld = cache(async function listCampaignsForWorld(
  supabase: TypedClient,
  worldId: string
): Promise<CampaignRow[]> {
  const { data, error } = await supabase
    .from("campaigns")
    .select(CAMPAIGN_COLUMNS)
    .eq("world_id", worldId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data;
});

export async function getCampaignById(supabase: TypedClient, id: string): Promise<CampaignRow | null> {
  const { data, error } = await supabase
    .from("campaigns")
    .select(CAMPAIGN_COLUMNS)
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** `"world_already_has_campaign"` : violation de `campaigns_world_id_unique` (migration 20260826100001, "un monde = une campagne") — jamais une exception non geree, un monde deja complete peut re-tenter cet appel (double-soumission, etat client perime). */
export async function insertCampaign(
  supabase: TypedClient,
  params: { worldId: string; name: string; rulesetId: string; mode: string; gmUserId: string | null; partyEntityId: string; tableSettings?: Json }
): Promise<CampaignRow | "world_already_has_campaign"> {
  const { data, error } = await supabase
    .from("campaigns")
    .insert({
      world_id: params.worldId,
      name: params.name,
      ruleset_id: params.rulesetId,
      mode: params.mode,
      gm_user_id: params.gmUserId,
      party_entity_id: params.partyEntityId,
      ...(params.tableSettings !== undefined ? { table_settings: params.tableSettings } : {}),
    })
    .select(CAMPAIGN_COLUMNS)
    .single();
  if (error) {
    if (error.code === "23505") return "world_already_has_campaign";
    throw new Error(error.message);
  }
  return data;
}

/**
 * Change le ruleset epingle par une campagne (V2-G1 suite, "un monde = une
 * campagne") : le verrou d'origine ("une campagne epingle un ruleset precis,
 * jamais retroactif" — SCHEMA.md §9.5) protegeait les AUTRES campagnes d'un
 * meme monde d'un changement involontaire. Ce risque n'existe plus des lors
 * qu'un monde n'a plus qu'une seule campagne : `setActiveRuleset` propage
 * donc desormais le changement choisi en Reglages jusqu'ici, pour que les
 * jets et fiches de personnage utilisent reellement le ruleset affiche.
 */
export async function updateCampaignRuleset(supabase: TypedClient, params: { campaignId: string; rulesetId: string }): Promise<void> {
  const { error } = await supabase.from("campaigns").update({ ruleset_id: params.rulesetId }).eq("id", params.campaignId);
  if (error) throw new Error(error.message);
  marquerReglesEcrites();
}

/** Renommage depuis l'ecran de choix de monde (V2-M1, retour utilisateur : distinguer plusieurs copies d'un meme monde) — ne touche ni au nom du monde ni a son slug, seul `campaigns.name` change. */
export async function updateCampaignName(
  supabase: TypedClient,
  campaignId: string,
  name: string
): Promise<CampaignRow | null> {
  const { data, error } = await supabase
    .from("campaigns")
    .update({ name })
    .eq("id", campaignId)
    .is("deleted_at", null)
    .select(CAMPAIGN_COLUMNS)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/**
 * V3.1-108 (ADR 0043) — reglages de table, lus a part de `CAMPAIGN_COLUMNS` :
 * seuls les gestes de fiche et l'ecran de reglages en ont besoin. La valeur
 * brute est rendue telle quelle ; `parseTableSettings` (noyau) la complete.
 * `undefined` : campagne introuvable ou invisible.
 */
export async function getCampaignTableSettingsRaw(supabase: TypedClient, campaignId: string): Promise<Json | undefined> {
  const { data, error } = await supabase
    .from("campaigns")
    .select("table_settings")
    .eq("id", campaignId)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? data.table_settings : undefined;
}

/** Ecrit les reglages complets (RLS : administrateur du monde seulement). `false` si aucune ligne n'a ete touchee. */
export async function updateCampaignTableSettings(supabase: TypedClient, params: { campaignId: string; settings: Json }): Promise<boolean> {
  const { data, error } = await supabase
    .from("campaigns")
    .update({ table_settings: params.settings })
    .eq("id", params.campaignId)
    .is("deleted_at", null)
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export interface CampaignMemberRow {
  campaign_id: string;
  user_id: string;
  role: string;
  joined_at: string;
}

export async function listCampaignMembers(supabase: TypedClient, campaignId: string): Promise<CampaignMemberRow[]> {
  const { data, error } = await supabase
    .from("campaign_members")
    .select("campaign_id, user_id, role, joined_at")
    .eq("campaign_id", campaignId);
  if (error) throw new Error(error.message);
  return data;
}

/** Lien joueur reutilisable (V3.1-10) : un visiteur deja membre se reconnecte directement, sans repasser par le choix de role/personnage (campaign_members fait foi, ADR 0031). */
export async function isCampaignMember(supabase: TypedClient, params: { campaignId: string; userId: string }): Promise<boolean> {
  const { data, error } = await supabase
    .from("campaign_members")
    .select("user_id")
    .eq("campaign_id", params.campaignId)
    .eq("user_id", params.userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data !== null;
}

/** Ecran "Choisis ton personnage" (V3.1-10) : PJ ouverts (jamais reclames) de cette campagne. */
/**
 * V3.1-100 (ADR 0049) : les PJ que l'appelant peut réclamer, et ceux qu'un
 * lien nominatif qu'il a utilisé lui réserve. Passe par
 * `public.list_claimable_characters` : la joueuse ne lit pas les liens des
 * autres, c'est la base qui sait qu'un PJ est réservé.
 */
export async function listClaimableCharacterRows(
  supabase: TypedClient,
  campaignId: string
): Promise<{ entityId: string; reservedForMe: boolean }[]> {
  const { data, error } = await supabase.rpc("list_claimable_characters", { p_campaign_id: campaignId });
  if (error) throw new Error(error.message);
  return data.map((row) => ({ entityId: row.entity_id, reservedForMe: row.reserved_for_me }));
}

/**
 * Réclame un PJ pour SOI (V3.1-10, refait V3.1-100) : passe par
 * `public.claim_campaign_character`, seule voie d'écriture d'un joueur dans
 * `campaign_characters` (le MJ garde l'écriture directe). La fonction
 * vérifie la réservation d'un lien nominatif, et reste course-safe
 * (`user_id is null`) : `false` si quelqu'un est passé avant.
 */
export async function claimCampaignCharacter(supabase: TypedClient, params: { campaignId: string; entityId: string }): Promise<boolean> {
  const { data, error } = await supabase.rpc("claim_campaign_character", { p_campaign_id: params.campaignId, p_entity_id: params.entityId });
  if (error) throw new Error(error.message);
  return data === true;
}

export interface RevokeCampaignMemberResult {
  allowed: boolean;
  releasedCharacter: boolean;
  removedMember: boolean;
}

/** Expulse un membre du monde SANS toucher au lien d'invitation (V3.1-10, `app.revoke_campaign_member`) — distinct de la revocation d'un lien MJ nominatif (`revokeCampaignInvite`). Le droit ("MJ de ce monde ou superadmin") est verifie a l'interieur de la fonction SQL. */
export async function revokeCampaignMember(supabase: TypedClient, params: { campaignId: string; userId: string }): Promise<RevokeCampaignMemberResult> {
  const { data, error } = await supabase
    .rpc("revoke_campaign_member", { p_campaign_id: params.campaignId, p_user_id: params.userId })
    .single();
  if (error) throw new Error(error.message);
  return { allowed: data.allowed, releasedCharacter: data.released_character, removedMember: data.removed_member };
}

export async function insertCampaignMember(
  supabase: TypedClient,
  params: { campaignId: string; userId: string; role: string }
): Promise<CampaignMemberRow> {
  const { data, error } = await supabase
    .from("campaign_members")
    .upsert(
      { campaign_id: params.campaignId, user_id: params.userId, role: params.role },
      { onConflict: "campaign_id,user_id" }
    )
    .select("campaign_id, user_id, role, joined_at")
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export interface CampaignCharacterRow {
  campaign_id: string;
  entity_id: string;
  user_id: string | null;
  is_pc: boolean;
}

export async function listCampaignCharacters(supabase: TypedClient, campaignId: string): Promise<CampaignCharacterRow[]> {
  const { data, error } = await supabase
    .from("campaign_characters")
    .select("campaign_id, entity_id, user_id, is_pc")
    .eq("campaign_id", campaignId);
  if (error) throw new Error(error.message);
  return data;
}

/** V4-183 : les campagnes où joue ce personnage (une ligne par campagne ; la RLS ne montre que celles de l'appelant). */
export async function listCampaignIdsForCharacter(supabase: TypedClient, entityId: string): Promise<string[]> {
  const { data, error } = await supabase.from("campaign_characters").select("campaign_id").eq("entity_id", entityId);
  if (error) throw new Error(error.message);
  return data.map((r) => r.campaign_id);
}

/** `campaign_characters` a pour cle primaire litterale (campaign_id, entity_id) — un upsert direct fonctionne ici, contrairement a `entity_runtime_state` (index sur une expression, V1-B3). */
export async function upsertCampaignCharacter(
  supabase: TypedClient,
  params: { campaignId: string; entityId: string; userId: string | null; isPc: boolean }
): Promise<CampaignCharacterRow> {
  const { data, error } = await supabase
    .from("campaign_characters")
    .upsert(
      { campaign_id: params.campaignId, entity_id: params.entityId, user_id: params.userId, is_pc: params.isPc },
      { onConflict: "campaign_id,entity_id" }
    )
    .select("campaign_id, entity_id, user_id, is_pc")
    .single();
  if (error) throw new Error(error.message);
  return data;
}

/**
 * V2-M3 (Lot M) : cette entite est-elle la fiche PJ que CET utilisateur a
 * revendiquee dans une campagne de ce monde ? Un monde n'a qu'une seule
 * campagne (migration 20260826100001) mais cette requete ne suppose pas
 * cette contrainte — elle traverse toutes les campagnes du monde, pas
 * seulement "la" campagne, par robustesse si cette regle change un jour.
 */
export async function isOwnCampaignCharacter(
  supabase: TypedClient,
  params: { worldId: string; entityId: string; userId: string }
): Promise<boolean> {
  const { data, error } = await supabase
    .from("campaign_characters")
    .select("entity_id, campaigns!inner(world_id)")
    .eq("entity_id", params.entityId)
    .eq("user_id", params.userId)
    .eq("campaigns.world_id", params.worldId)
    .limit(1);
  if (error) throw new Error(error.message);
  return data.length > 0;
}

/**
 * Fiches PJ (`is_pc = true`) de la campagne d'UN monde ("un monde = une
 * campagne", V2-G1) — sert a restreindre le journal cote joueur (ecran
 * d'accueil) aux seules fiches de personnages joueurs, jamais les PNJ/lieux
 * du MJ qui pourraient reveler un secret.
 */
export async function listPcEntityIdsForWorld(supabase: TypedClient, worldId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("campaign_characters")
    .select("entity_id, campaigns!inner(world_id)")
    .eq("campaigns.world_id", worldId)
    .eq("is_pc", true);
  if (error) throw new Error(error.message);
  return data.map((r) => r.entity_id);
}

/**
 * V3.2-89 (ADR 0126) — la fiche « Groupe — … » de la campagne d'un monde :
 * propre à la partie, elle ne suit pas dans la copie d'une nouvelle partie,
 * qui crée la sienne.
 */
export async function listPartyEntityIdsForWorld(supabase: TypedClient, worldId: string): Promise<string[]> {
  const { data, error } = await supabase.from("campaigns").select("party_entity_id").eq("world_id", worldId).is("deleted_at", null);
  if (error) throw new Error(error.message);
  return data.flatMap((r) => (r.party_entity_id ? [r.party_entity_id] : []));
}

/** V3.2-268 — les fiches revendiquées dans une partie : jamais voilées en « inconnu·e » (ADR 0144). */
export async function listClaimedCharacterEntityIds(supabase: TypedClient, campaignId: string): Promise<string[]> {
  const { data, error } = await supabase.from("campaign_characters").select("entity_id").eq("campaign_id", campaignId);
  if (error) throw new Error(error.message);
  return data.map((r) => r.entity_id);
}

/** V2-M4 (Lot M) : vers quelle fiche rediriger un joueur qui vient de se connecter (premiere reclamation ou reouverture du meme lien) — l'inverse de `isOwnCampaignCharacter` (qui verifie UNE entite precise), ici on cherche LAQUELLE. `null` si aucune (MJ, ou joueur sans personnage revendique). */
export async function getClaimedCharacterEntityId(
  supabase: TypedClient,
  params: { campaignId: string; userId: string }
): Promise<string | null> {
  const { data, error } = await supabase
    .from("campaign_characters")
    .select("entity_id")
    .eq("campaign_id", params.campaignId)
    .eq("user_id", params.userId)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.entity_id ?? null;
}

export interface GmCampaignRow {
  campaign_id: string;
  campaign_name: string;
  world_id: string;
  world_name: string;
  world_slug: string;
}

/**
 * Campagnes ou l'utilisateur courant est MJ, toutes mondes confondus
 * (V2-K7, onglet Collaboration des Reglages — pas de vue equivalente
 * avant ce ticket, `getCampaignRolesForWorld` etant deja bornee a un seul
 * monde). RLS filtre deja `campaign_members`/`campaigns`/`worlds` par
 * appartenance (SCHEMA.md §19) : rien a ajouter ici.
 */
export async function listGmCampaignsForUser(supabase: TypedClient, userId: string): Promise<GmCampaignRow[]> {
  const { data, error } = await supabase
    .from("campaign_members")
    .select("campaign_id, campaigns!inner(name, world_id, worlds!inner(name, slug))")
    .eq("user_id", userId)
    .eq("role", "gm");
  if (error) throw new Error(error.message);
  return data.map((row) => ({
    campaign_id: row.campaign_id,
    campaign_name: row.campaigns.name,
    world_id: row.campaigns.world_id,
    world_name: row.campaigns.worlds.name,
    world_slug: row.campaigns.worlds.slug,
  }));
}

/**
 * Resout un email en id de compte, sans jamais lire `auth.users` depuis
 * l'application (SCHEMA.md §3) : passe par `find_user_id_by_email`
 * (migration 20260804140001), une fonction `security definer` etroite qui
 * ne renvoie qu'un id, meme patron que `resolve_share_link`. `null` si
 * aucun compte n'existe pour cet email.
 */
export async function findUserIdByEmail(supabase: TypedClient, email: string): Promise<string | null> {
  const { data, error } = await supabase.rpc("find_user_id_by_email", { p_email: email });
  if (error) throw new Error(error.message);
  return data;
}

/** V3.2-32 — Vrai si cette personne est MJ de cette partie (`campaign_members.role = 'gm'`). */
export async function isCampaignGm(supabase: TypedClient, params: { campaignId: string; userId: string }): Promise<boolean> {
  const { data, error } = await supabase
    .from("campaign_members")
    .select("role")
    .eq("campaign_id", params.campaignId)
    .eq("user_id", params.userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.role === "gm";
}

/** ADR 0130 — la relève : le défunt n'est plus le personnage de la personne qui joue. Écriture réservée à qui mène la partie (RLS `campaign_characters_write`). */
export async function releaseClaimedCharacter(supabase: TypedClient, params: { campaignId: string; userId: string; entityId: string }): Promise<void> {
  const { error } = await supabase.from("campaign_characters").delete().eq("campaign_id", params.campaignId).eq("user_id", params.userId).eq("entity_id", params.entityId);
  if (error) throw new Error(error.message);
}
