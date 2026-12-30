import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * V3.2-49 (ADR 0118) — Les facettes découvertes de ces entités dans cette
 * partie : ce que toute la table sait, et ce que `userId` sait seul. Une
 * seule requête pour tous les présents d'une scène.
 */
export async function listFacetDiscoveries(
  supabase: TypedClient,
  params: { campaignId: string; entityIds: string[]; userId: string | null }
): Promise<Map<string, Set<string>>> {
  const result = new Map<string, Set<string>>();
  if (params.entityIds.length === 0) return result;
  // L'identifiant entre dans un filtre `or` en texte : un UUID, ou rien.
  if (params.userId !== null && !UUID.test(params.userId)) throw new Error("Identifiant de personne invalide");
  let query = supabase
    .from("entity_facet_discoveries")
    .select("entity_id, facet")
    .eq("campaign_id", params.campaignId)
    .in("entity_id", params.entityIds);
  query = params.userId ? query.or(`user_id.is.null,user_id.eq.${params.userId}`) : query.is("user_id", null);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  for (const row of data) {
    const set = result.get(row.entity_id) ?? new Set<string>();
    set.add(row.facet);
    result.set(row.entity_id, set);
  }
  return result;
}

/** Ajoute des facettes (déjà validées par l'appelant). L'appelant n'envoie que les nouvelles ; un doublon concurrent reste refusé par l'index unique. */
export async function insertFacetDiscoveries(
  supabase: TypedClient,
  rows: { campaignId: string; entityId: string; facet: string; userId: string | null; sourceEventId: string | null }[]
): Promise<void> {
  if (rows.length === 0) return;
  const { error } = await supabase.from("entity_facet_discoveries").insert(
    rows.map((r) => ({ campaign_id: r.campaignId, entity_id: r.entityId, facet: r.facet, user_id: r.userId, source_event_id: r.sourceEventId }))
  );
  if (error) throw new Error(error.message);
}

/**
 * ADR 0124 — Combien de facettes la personne qui joue a découvertes dans
 * cette partie (les siennes et celles de toute la table) : un chiffre de
 * l'écran de fin. Une requête de comptage, sans lignes renvoyées.
 */
export async function countFacetDiscoveries(supabase: TypedClient, params: { campaignId: string; userId: string }): Promise<number> {
  if (!UUID.test(params.userId)) throw new Error("Identifiant de personne invalide");
  const { count, error } = await supabase
    .from("entity_facet_discoveries")
    .select("entity_id", { count: "exact", head: true })
    .eq("campaign_id", params.campaignId)
    .or(`user_id.is.null,user_id.eq.${params.userId}`);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** V3.2-83 — « Annuler ce tour » : les indices que ces événements ont révélés s'en vont. Rend le nombre de lignes retirées. */
export async function deleteFacetDiscoveriesBySourceEvents(supabase: TypedClient, params: { campaignId: string; eventIds: readonly string[] }): Promise<number> {
  if (params.eventIds.length === 0) return 0;
  const { data, error } = await supabase
    .from("entity_facet_discoveries")
    .delete()
    .eq("campaign_id", params.campaignId)
    .in("source_event_id", [...params.eventIds])
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length;
}

/**
 * V3.2-87 — La vue joueur d'un PNJ construite EN BASE (`npc_player_view`,
 * security definer) : seulement les facettes découvertes, pour une joueuse
 * d'une table qui ne lit pas les blocs du MJ. `null` : pas membre de la
 * partie, ou PNJ d'un autre monde. Une lecture.
 */
export async function rpcNpcPlayerView(supabase: TypedClient, params: { campaignId: string; entityId: string }): Promise<unknown> {
  const { data, error } = await supabase.rpc("npc_player_view", { p_campaign: params.campaignId, p_entity: params.entityId });
  if (error) throw new Error(error.message);
  return data;
}

/** ADR 0130 — la relève : les secrets percés par le défunt partent avec lui. */
export async function deleteFacetDiscoveriesForUser(supabase: TypedClient, params: { campaignId: string; userId: string }): Promise<number> {
  const { data, error } = await supabase.from("entity_facet_discoveries").delete().eq("campaign_id", params.campaignId).eq("user_id", params.userId).select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length;
}

/**
 * V3.2-63 — « Comment tu le sais » : pour chaque facette découverte d'un PNJ,
 * la sorte du tour qui l'a fait découvrir et, pour un jet, ce qu'on a lancé
 * (`payload.check.what`, jamais tout le journal). Une lecture.
 */
export async function listFacetSources(
  supabase: TypedClient,
  params: { campaignId: string; entityId: string; userId: string | null }
): Promise<{ facet: string; kind: string | null; what: string | null }[]> {
  if (params.userId !== null && !UUID.test(params.userId)) throw new Error("Identifiant de personne invalide");
  let query = supabase
    .from("entity_facet_discoveries")
    .select("facet, session_events(kind, what:payload->check->>what)")
    .eq("campaign_id", params.campaignId)
    .eq("entity_id", params.entityId);
  query = params.userId ? query.or(`user_id.is.null,user_id.eq.${params.userId}`) : query.is("user_id", null);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data.map((row) => {
    const ev = row.session_events as { kind?: unknown; what?: unknown } | null;
    return { facet: row.facet, kind: typeof ev?.kind === "string" ? ev.kind : null, what: typeof ev?.what === "string" ? ev.what : null };
  });
}

/**
 * V3.2-169 — Ce que le personnage a entendu dire de lui : les facettes
 * `rumour:<id>` et `title:<id>` (V3.2-170) de la partie, sur les villes,
 * les siennes ou communes.
 */
export async function listReputationFacetDiscoveries(supabase: TypedClient, params: { campaignId: string; userId: string }): Promise<{ entityId: string; facet: string }[]> {
  if (!UUID.test(params.userId)) throw new Error("Identifiant de personne invalide");
  const { data, error } = await supabase
    .from("entity_facet_discoveries")
    .select("entity_id, facet")
    .eq("campaign_id", params.campaignId)
    // Opérateur `match` de PostgREST (expression régulière `~`) : les deux préfixes en un filtre.
    .filter("facet", "match", "^(rumour|title):")
    .or(`user_id.is.null,user_id.eq.${params.userId}`);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ entityId: r.entity_id, facet: r.facet }));
}

/**
 * V4-275 — Les secrets que le personnage a percés, sur toutes les pages : une
 * nature cachée, une aspiration, une ligne, une limite, un signe ou un indice
 * dissimulé. Une requête.
 */
export async function listSecretFacetDiscoveries(supabase: TypedClient, params: { campaignId: string; userId: string }): Promise<{ entityId: string; facet: string }[]> {
  if (!UUID.test(params.userId)) throw new Error("Identifiant de personne invalide");
  const { data, error } = await supabase
    .from("entity_facet_discoveries")
    .select("entity_id, facet")
    .eq("campaign_id", params.campaignId)
    .filter("facet", "match", "^(nature$|(aspiration|line|limit|mark):)")
    .or(`user_id.is.null,user_id.eq.${params.userId}`);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({ entityId: r.entity_id, facet: r.facet }));
}
