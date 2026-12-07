import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { GAME_SAVE_TABLES, type SaveTableName } from "@/src/core/saves/tables";
import type { SaveRow } from "@/src/core/saves/gameSave";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-238 (ADR 0140) — les lectures d'une sauvegarde de partie.
 *
 * Une lecture par table, filtrée par le monde ou la partie (jamais une liste
 * d'identifiants dans l'adresse : un monde généré compte des milliers de
 * fiches), par pages de 1 000 lignes (le plafond de PostgREST), triée par
 * clé pour que deux exports d'un même état donnent le même fichier.
 *
 * La RLS s'applique : le propriétaire du monde lit tout son monde, secrets
 * du MJ compris, et c'est le seul à qui la route ouvre l'export.
 */

const PAGE = 1000;

interface Filtre {
  /** Colonne filtrée : la table elle-même, ou `table_jointe.colonne` à travers `jointure`. */
  colonne: string;
  /** Jointure interne à ajouter à la sélection, qui ne sert qu'à filtrer (retirée des lignes). */
  jointure?: string;
  /** L'état de jeu peut aussi valoir hors de toute partie (`campaign_id` nul) : on le prend aussi. */
  partieOuNul?: boolean;
  /** Seulement les lignes propres au monde (les modèles de fiche livrés avec l'app ont `world_id` nul). */
  par: "monde" | "partie";
}

const PAR_FICHE = { colonne: "entities.world_id", jointure: "entities!entity_id!inner(world_id)", par: "monde" } as const;
const PAR_BLOC = { colonne: "blocks.entities.world_id", jointure: "blocks!block_id!inner(entities!entity_id!inner(world_id))", par: "monde" } as const;
const PAR_MONDE = { colonne: "world_id", par: "monde" } as const;
const PAR_PARTIE = { colonne: "campaign_id", par: "partie" } as const;

const FILTRES: Record<SaveTableName, Filtre> = {
  worlds: { colonne: "id", par: "monde" },
  entities: PAR_MONDE,
  entity_mechanical_revisions: PAR_FICHE,
  blocks: PAR_FICHE,
  relations: PAR_MONDE,
  entity_true_names: PAR_MONDE,
  assets: PAR_MONDE,
  block_images: PAR_BLOC,
  entity_assets: PAR_FICHE,
  map_layers: PAR_BLOC,
  map_regions: PAR_BLOC,
  map_pins: PAR_BLOC,
  entity_templates: PAR_MONDE,
  world_radio_stations: PAR_MONDE,
  campaigns: { colonne: "id", par: "partie" },
  campaign_members: PAR_PARTIE,
  campaign_characters: PAR_PARTIE,
  campaign_entity_snapshots: PAR_PARTIE,
  sessions: PAR_PARTIE,
  session_events: { colonne: "sessions.campaign_id", jointure: "sessions!session_id!inner(campaign_id)", par: "partie" },
  session_event_gm_details: {
    colonne: "session_events.sessions.campaign_id",
    jointure: "session_events!event_id!inner(sessions!session_id!inner(campaign_id))",
    par: "partie",
  },
  personality_events: PAR_FICHE,
  scene_states: PAR_PARTIE,
  combats: PAR_PARTIE,
  combat_participants: { colonne: "combats.campaign_id", jointure: "combats!combat_id!inner(campaign_id)", par: "partie" },
  entity_runtime_state: { ...PAR_FICHE, partieOuNul: true },
  entity_active_effects: { ...PAR_FICHE, partieOuNul: true },
  entity_discoveries: PAR_PARTIE,
  entity_facet_discoveries: PAR_PARTIE,
  entity_attitudes: PAR_PARTIE,
  attitude_events: PAR_PARTIE,
  npc_knowledge: PAR_PARTIE,
  ai_proposals: PAR_MONDE,
  pc_deeds: PAR_PARTIE,
  pc_titles: PAR_PARTIE,
  life_agenda: PAR_PARTIE,
  dice_rolls: PAR_PARTIE,
  roll_requests: PAR_PARTIE,
  roll_request_gm_details: { colonne: "roll_requests.campaign_id", jointure: "roll_requests!request_id!inner(campaign_id)", par: "partie" },
  save_requests: PAR_PARTIE,
  map_region_reveals: PAR_PARTIE,
  session_journal_entries: PAR_PARTIE,
  campaign_encounters: PAR_PARTIE,
};

/** Clé de tri des tables sans colonne `id` : leur clé primaire. */
const CLES: Partial<Record<SaveTableName, string[]>> = {
  entity_true_names: ["entity_id"],
  block_images: ["block_id", "asset_id"],
  entity_assets: ["entity_id", "asset_id", "role"],
  campaign_members: ["user_id"],
  campaign_characters: ["entity_id"],
  campaign_entity_snapshots: ["entity_id"],
  session_event_gm_details: ["event_id"],
  scene_states: ["campaign_id"],
  roll_request_gm_details: ["request_id"],
  map_region_reveals: ["region_id"],
};

/** Toutes les lignes d'une table qui appartiennent à ce monde ou à cette partie, colonnes du fichier seulement. */
export async function listSaveRows(
  supabase: TypedClient,
  table: SaveTableName,
  scope: { worldId: string; gameId: string }
): Promise<SaveRow[]> {
  const def = GAME_SAVE_TABLES.find((t) => t.name === table)!;
  const filtre = FILTRES[table];
  const valeur = filtre.par === "monde" ? scope.worldId : scope.gameId;
  const cles = CLES[table] ?? ["id"];
  const selection = [...def.columns, ...(filtre.jointure ? [filtre.jointure] : [])].join(",");
  // Le nom de la table est une valeur : le client typé ne sait pas la suivre.
  const client = supabase as unknown as SupabaseClient;
  const lignes: SaveRow[] = [];
  for (let debut = 0; ; debut += PAGE) {
    let requete = client.from(table).select(selection).eq(filtre.colonne, valeur);
    if (filtre.partieOuNul) requete = requete.or(`campaign_id.eq.${scope.gameId},campaign_id.is.null`);
    if (table === "entity_templates") requete = requete.eq("is_builtin", false);
    for (const cle of cles) requete = requete.order(cle);
    const { data, error } = await requete.range(debut, debut + PAGE - 1);
    if (error) throw new Error(`${table} : ${error.message}`);
    const page = (data ?? []) as unknown as Record<string, unknown>[];
    for (const ligne of page) {
      lignes.push(Object.fromEntries(def.columns.map((c) => [c, ligne[c] ?? null])) as SaveRow);
    }
    if (page.length < PAGE) return lignes;
  }
}

export interface SaveRulesetInfo {
  id: string;
  name: string;
  isOfficialBase: boolean;
  baseSystem: string;
}

export async function listRulesetsForSave(supabase: TypedClient, ids: string[]): Promise<SaveRulesetInfo[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from("rulesets").select("id, name, is_official_base, base_system").in("id", ids).order("id");
  if (error) throw new Error(error.message);
  return data.map((r) => ({ id: r.id, name: r.name, isOfficialBase: r.is_official_base, baseSystem: r.base_system }));
}

/** Les fenêtres de jet encore ouvertes : elles ne voyagent pas (`tables.ts`), l'export prévient. */
export async function countOpenRollWindows(supabase: TypedClient, gameId: string): Promise<number> {
  const { count, error } = await supabase
    .from("roll_windows")
    .select("id", { count: "exact", head: true })
    .eq("campaign_id", gameId)
    .is("closed_at", null);
  if (error) throw new Error(error.message);
  return count ?? 0;
}
