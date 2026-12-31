import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

export interface CombatRow {
  id: string;
  campaign_id: string;
  session_id: string | null;
  name: string | null;
  round: number;
  turn_index: number;
  status: string;
  created_at: string;
  updated_at: string;
  /** V3.1-181 (ADR 0078) : la lumière ambiante du combat (`bright`, `dim`, `dark`), réglée par le MJ. */
  lighting: string;
  /** V4-161 (ADR 0167) : les cases peintes du plan (`{ c, r, k }`), lues avec le combat ; validées côté client par `zObstacles`. */
  obstacles: Json;
  /**
   * V4-170 (ADR 0177) : la demande de fin de tour d'une joueuse. Hors de
   * `COMBAT_COLUMNS` (lue à part, `getTurnEndRequest`) ; présente seulement
   * dans la ligne que porte le signal temps réel de `combats`.
   */
  turn_end_request?: Json | null;
}

const COMBAT_COLUMNS = "id, campaign_id, session_id, name, round, turn_index, status, created_at, updated_at, lighting, obstacles";

export async function insertCombat(
  supabase: TypedClient,
  params: { campaignId: string; sessionId: string | null; name: string | null }
): Promise<CombatRow> {
  const { data, error } = await supabase
    .from("combats")
    .insert({ campaign_id: params.campaignId, session_id: params.sessionId, name: params.name })
    .select(COMBAT_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function getCombatById(supabase: TypedClient, id: string): Promise<CombatRow | null> {
  const { data, error } = await supabase.from("combats").select(COMBAT_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** Le combat en cours (jamais termine) le plus recent d'une campagne — au plus un a la fois dans l'usage attendu, mais rien ne l'impose en base. */
export async function getActiveCombatForCampaign(supabase: TypedClient, campaignId: string): Promise<CombatRow | null> {
  const { data, error } = await supabase
    .from("combats")
    .select(COMBAT_COLUMNS)
    .eq("campaign_id", campaignId)
    .neq("status", "ended")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** "Mes combats" (V1-E4) — tous les combats d'une campagne, les plus recents d'abord. */
export async function listCombatsForCampaign(supabase: TypedClient, campaignId: string): Promise<CombatRow[]> {
  const { data, error } = await supabase
    .from("combats")
    .select(COMBAT_COLUMNS)
    .eq("campaign_id", campaignId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data;
}

export async function updateCombat(
  supabase: TypedClient,
  id: string,
  patch: { name?: string | null; round?: number; turnIndex?: number; status?: string; sessionId?: string; lighting?: "sunlight" | "bright" | "dim" | "dark" }
): Promise<CombatRow> {
  const update: Database["public"]["Tables"]["combats"]["Update"] = {};
  if (patch.sessionId !== undefined) update.session_id = patch.sessionId;
  if (patch.name !== undefined) update.name = patch.name;
  if (patch.round !== undefined) update.round = patch.round;
  if (patch.turnIndex !== undefined) update.turn_index = patch.turnIndex;
  if (patch.status !== undefined) update.status = patch.status;
  if (patch.lighting !== undefined) update.lighting = patch.lighting;
  const { data, error } = await supabase.from("combats").update(update).eq("id", id).select(COMBAT_COLUMNS).single();
  if (error) throw new Error(error.message);
  return data;
}

/**
 * V4-161 (ADR 0167) — les cases d'obstacle peintes par le MJ, lues à part :
 * seulement par les jets qui mesurent un abri et par le pas. Rendues telles
 * quelles (`Json`) : le service les valide (`zObstacles`).
 */
export async function getCombatObstacles(supabase: TypedClient, combatId: string): Promise<Json> {
  const { data, error } = await supabase.from("combats").select("obstacles").eq("id", combatId).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.obstacles ?? [];
}

/** V4-161 : le MJ écrit toutes les cases d'un bloc (« Valider ») ; la RLS de `combats` réserve l'écriture à l'administrateur du monde. */
export async function setCombatObstacles(supabase: TypedClient, combatId: string, obstacles: Json): Promise<void> {
  const { error } = await supabase.from("combats").update({ obstacles }).eq("id", combatId);
  if (error) throw new Error(error.message);
}

export interface CombatParticipantRow {
  id: string;
  combat_id: string;
  source_kind: string;
  entity_id: string | null;
  rule_key: string | null;
  label: string;
  initiative: number | null;
  ac: number | null;
  hp_max: number | null;
  hp_current: number | null;
  temp_hp: number;
  conditions: Json;
  concentration: Json;
  /** V3.1-129 : usages consommés de l'instance (recharge d'une capacité de créature). */
  resources_used: Json;
  /** V3.1-160 (ADR 0075) : réaction dépensée (datée) et usages « une fois par tour ». */
  turn_usage: Json;
  is_ally: boolean;
  display_order: number;
  created_at: string;
  /** V3.1-169 (ADR 0077) : position sur le plan, en mètres ; `null` tant que le jeton n'est pas posé. */
  pos_x: number | null;
  pos_y: number | null;
  /** V3.1-181 (ADR 0078) : drapeau d'accès — aucun PJ ne voit la créature ; la vue des joueuses la masque. */
  hidden_from_players: boolean;
  /** V4-146 (esquisse A) : les lignes dans l'aura desquelles le MJ a dit celle-ci, sans plan (migration du 11 décembre 2026, 12 h). */
  in_aura_of?: string[];
  /** V3.1-181 : total du test de Discrétion d'un Caché (lancé par le serveur). */
  stealth_total: number | null;
  /** V3.1-183 (ADR 0078) : la forme portée (`{ rule_key, mode, label, source_rule_key? }`), la ligne de celle qui invoque, la joueuse qui pilote, la règle qui l'a fait naître. */
  form: Json | null;
  summoned_by: string | null;
  controlled_by: string | null;
  source_rule_key: string | null;
  /** V4-175 (ADR 0176) : quand la ligne est tombée à 0 PV, posé par la base seule ; absent d'une lecture signée d'avant la migration du 16 décembre 2026. */
  zero_hp_at?: Json | null;
  /**
   * V4-175 (esquisse A) : pas une colonne. Le détail du combat du MJ (`getCombatDetail`) l'ajoute à une ligne morte :
   * depuis combien de minutes de jeu (`null` : moment inconnu). Un aperçu pour « dans le délai » ; le serveur tranche.
   */
  mort?: { minutes: number | null };
}

const PARTICIPANT_COLUMNS =
  "id, combat_id, source_kind, entity_id, rule_key, label, initiative, ac, hp_max, hp_current, temp_hp, conditions, concentration, resources_used, turn_usage, is_ally, display_order, created_at, pos_x, pos_y, hidden_from_players, stealth_total, form, summoned_by, controlled_by, source_rule_key, in_aura_of, zero_hp_at";

export async function listCombatParticipants(supabase: TypedClient, combatId: string): Promise<CombatParticipantRow[]> {
  const { data, error } = await supabase
    .from("combat_participants")
    .select(PARTICIPANT_COLUMNS)
    .eq("combat_id", combatId)
    .order("display_order");
  if (error) throw new Error(error.message);
  return data;
}

/** V4-390 — Ces lignes-là, sans savoir de quel combat : la plume les connaît par leurs faits. */
export async function listCombatParticipantsByIds(supabase: TypedClient, ids: readonly string[]): Promise<CombatParticipantRow[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from("combat_participants").select(PARTICIPANT_COLUMNS).in("id", [...ids]);
  if (error) throw new Error(error.message);
  return data;
}

/**
 * V3.2-60 — La dernière ligne de combat de chaque entité dans une partie
 * (PV et conditions), pour l'état visible d'un présent. Une requête,
 * seulement les colonnes utiles ; la plus récente par entité gagne.
 */
export async function listLatestCombatLinesForEntities(
  supabase: TypedClient,
  params: { campaignId: string; entityIds: string[] }
): Promise<Map<string, { hpCurrent: number | null; hpMax: number | null; conditions: string[]; /** V4-198 : le sort qu'il tient par concentration (`{ label }`), ou `null`. */ concentration: string | null }>> {
  const out = new Map<string, { hpCurrent: number | null; hpMax: number | null; conditions: string[]; concentration: string | null }>();
  if (params.entityIds.length === 0) return out;
  const { data, error } = await supabase
    .from("combat_participants")
    .select("entity_id, hp_current, hp_max, conditions, concentration, created_at, combats!inner(campaign_id)")
    .eq("combats.campaign_id", params.campaignId)
    .in("entity_id", params.entityIds)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  for (const r of data) {
    if (!r.entity_id || out.has(r.entity_id)) continue;
    const conditions = Array.isArray(r.conditions) ? r.conditions.filter((c): c is string => typeof c === "string") : [];
    const c = r.concentration;
    const label = typeof c === "object" && c !== null && !Array.isArray(c) ? (c as { label?: unknown }).label : null;
    out.set(r.entity_id, { hpCurrent: r.hp_current, hpMax: r.hp_max, conditions, concentration: typeof label === "string" && label.length > 0 ? label : null });
  }
  return out;
}

/** ADR 0124 — Les lignes d'UNE entité dans plusieurs combats, avec le statut du combat : une requête pour le bilan de fin. */
export async function listEntityCombatLines(
  supabase: TypedClient,
  params: { entityId: string; combatIds: string[] }
): Promise<{ combatId: string; hpCurrent: number | null; status: string }[]> {
  if (params.combatIds.length === 0) return [];
  const { data, error } = await supabase
    .from("combat_participants")
    .select("combat_id, hp_current, combats(status)")
    .eq("entity_id", params.entityId)
    .in("combat_id", params.combatIds);
  if (error) throw new Error(error.message);
  return data.map((r) => ({ combatId: r.combat_id, hpCurrent: r.hp_current, status: (r.combats as unknown as { status: string } | null)?.status ?? "unknown" }));
}

export async function getCombatParticipantById(supabase: TypedClient, id: string): Promise<CombatParticipantRow | null> {
  const { data, error } = await supabase.from("combat_participants").select(PARTICIPANT_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export interface InsertCombatParticipantParams {
  combatId: string;
  sourceKind: "entity" | "statblock" | "custom";
  entityId: string | null;
  ruleKey: string | null;
  label: string;
  ac: number | null;
  hpMax: number | null;
  hpCurrent: number | null;
  isAlly: boolean;
  displayOrder: number;
}

export async function insertCombatParticipant(
  supabase: TypedClient,
  params: InsertCombatParticipantParams
): Promise<CombatParticipantRow> {
  const { data, error } = await supabase
    .from("combat_participants")
    .insert({
      combat_id: params.combatId,
      source_kind: params.sourceKind,
      entity_id: params.entityId,
      rule_key: params.ruleKey,
      label: params.label,
      ac: params.ac,
      hp_max: params.hpMax,
      hp_current: params.hpCurrent,
      is_ally: params.isAlly,
      display_order: params.displayOrder,
    })
    .select(PARTICIPANT_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export interface CombatParticipantPatch {
  label?: string;
  initiative?: number | null;
  ac?: number | null;
  hpCurrent?: number | null;
  /** V4-142 : les PV maximum d'une créature née d'une division (pouding noir). */
  hpMax?: number | null;
  tempHp?: number;
  conditions?: Json;
  concentration?: Json;
  /** V3.1-129 : usages consommés de l'instance (recharge d'une capacité), remplacés en entier. */
  resourcesUsed?: Json;
  /** V3.1-160 : le compte de tour, remplacé en entier. */
  turnUsage?: Json;
  /** V3.1-169 : la position sur le plan (les deux ensemble, `null` pour retirer le jeton). */
  position?: { x: number; y: number } | null;
  /** V3.1-181 : le masquage (drapeau d'accès) et le total de Discrétion d'un Caché. */
  hiddenFromPlayers?: boolean;
  stealthTotal?: number | null;
  /** V3.1-183 : la forme portée, `null` pour l'ôter. */
  form?: Json | null;
  /** V4-146 (esquisse A) : les porteurs d'aura dits par le MJ, remplacés en entier. */
  inAuraOf?: string[];
  /** V4-195 : le camp, quand une emprise prend fin (Animation des morts échue). */
  isAlly?: boolean;
}

export async function updateCombatParticipant(
  supabase: TypedClient,
  id: string,
  patch: CombatParticipantPatch
): Promise<CombatParticipantRow> {
  const update: Database["public"]["Tables"]["combat_participants"]["Update"] = {};
  if (patch.label !== undefined) update.label = patch.label;
  if (patch.initiative !== undefined) update.initiative = patch.initiative;
  if (patch.ac !== undefined) update.ac = patch.ac;
  if (patch.hpCurrent !== undefined) update.hp_current = patch.hpCurrent;
  if (patch.hpMax !== undefined) update.hp_max = patch.hpMax;
  if (patch.tempHp !== undefined) update.temp_hp = patch.tempHp;
  if (patch.conditions !== undefined) update.conditions = patch.conditions;
  if (patch.concentration !== undefined) update.concentration = patch.concentration;
  if (patch.resourcesUsed !== undefined) update.resources_used = patch.resourcesUsed;
  if (patch.turnUsage !== undefined) update.turn_usage = patch.turnUsage;
  if (patch.hiddenFromPlayers !== undefined) update.hidden_from_players = patch.hiddenFromPlayers;
  if (patch.stealthTotal !== undefined) update.stealth_total = patch.stealthTotal;
  if (patch.form !== undefined) update.form = patch.form;
  if (patch.inAuraOf !== undefined) update.in_aura_of = patch.inAuraOf;
  if (patch.isAlly !== undefined) update.is_ally = patch.isAlly;
  if (patch.position !== undefined) {
    update.pos_x = patch.position?.x ?? null;
    update.pos_y = patch.position?.y ?? null;
  }
  const { data, error } = await supabase
    .from("combat_participants")
    .update(update)
    .eq("id", id)
    .select(PARTICIPANT_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deleteCombatParticipant(supabase: TypedClient, id: string): Promise<void> {
  const { error } = await supabase.from("combat_participants").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/** Suppression definitive d'un combat ("Mes combats", V1-E4) — ses participants suivent par `on delete cascade`. */
export async function deleteCombat(supabase: TypedClient, id: string): Promise<void> {
  const { error } = await supabase.from("combats").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/** Une ligne de `public.combat_player_view` (V3.1-102, ADR 0040) : déjà filtrée par la base, telle quelle. */
export interface PlayerCombatViewRow {
  id: string;
  label: string;
  initiative: number | null;
  display_order: number;
  side: string;
  entity_id: string | null;
  conditions: Json;
  hp_current: number | null;
  hp_max: number | null;
  temp_hp: number | null;
  wound: string | null;
  /** V3.1-166 (ADR 0076) : le budget du tour d'un allié ; absent avant la migration du 166, `null` pour un adversaire. */
  budget?: Json | null;
  /** V3.1-169 (ADR 0077) : position sur le plan ; absente avant la migration du 169. */
  pos_x?: number | null;
  pos_y?: number | null;
  /** V3.1-183 : la créature est pilotée par l'appelant ; la forme portée par un allié. */
  mine?: boolean | null;
  form?: Json | null;
  /** V4-65 : les attaques d'opportunité offertes à un allié (`opportunite:<ligne>` → tour) ; absente avant la migration du 9 décembre 2026. */
  opportunities?: Json | null;
  /** V4-107 : un objet de sort (l'Arme spirituelle), qu'on ne vise pas ; absente avant la migration du 10 décembre 2026 (16 h). */
  spell_object?: boolean | null;
  /** V4-146 (esquisse A) : les porteurs d'aura dans l'aura desquels le MJ a dit cet allié ; absente avant la migration du 11 décembre 2026 (12 h). */
  in_aura_of?: string[] | null;
  /** V4-163 : le tour où la réaction d'un allié a été dépensée ; absente avant la migration du 12 décembre 2026 (12 h). */
  reaction_at?: string | null;
  /** V4-126 : le décalage du second tour d'un allié (Réflexes de voleur) et sa marque ouverte ; absentes avant la migration du 12 décembre 2026 (16 h). */
  second_turn_offset?: string | null;
  second_turn?: string | null;
  /** V4-175 : la ligne est morte (migration `20261217160000`) ; absent avant elle. */
  dead?: boolean | null;
  /** V4-175 : depuis combien de minutes de jeu ; `null` : moment inconnu. */
  died_minutes_ago?: number | null;
}

/**
 * V3.1-102 — l'initiative telle qu'une joueuse a le droit de la voir. La
 * fonction refuse (code 42501) tout appelant qui n'est pas membre du monde :
 * renvoyé ici comme `null`, jamais comme une liste vide qui laisserait croire
 * à un combat sans participant.
 */
export async function listPlayerCombatViewRows(supabase: TypedClient, combatId: string): Promise<PlayerCombatViewRow[] | null> {
  const { data, error } = await supabase.rpc("combat_player_view", { p_combat: combatId });
  if (error) {
    if (error.code === "42501") return null;
    throw new Error(error.message);
  }
  return data;
}

/**
 * V3.1-103 (ADR 0040) — une joueuse écrit l'Initiative de SON PJ pendant les jets (`public.set_own_initiative`
 * refait toutes les vérifications). Rend la ligne avant et après, ou `null` si la base refuse.
 */
export async function setOwnInitiative(supabase: TypedClient, participantId: string, value: number): Promise<{ before?: unknown; after?: unknown } | null> {
  const { data, error } = await supabase.rpc("set_own_initiative", { p_participant: participantId, p_value: value });
  if (error) throw new Error(error.message);
  if (data === null || typeof data !== "object" || Array.isArray(data)) return null;
  return data as { before?: unknown; after?: unknown };
}

/**
 * V3.1-169 (ADR 0077) — une joueuse déplace SON PJ. `public.set_own_position`
 * refait toutes les vérifications (PJ réclamé par l'appelant, combat en cours,
 * bornes) et rend `null` sinon. Rend la ligne avant et après, pour le journal.
 */
export async function setOwnPosition(
  supabase: TypedClient,
  params: { participantId: string; x: number; y: number }
): Promise<{ before: unknown; after: unknown } | null> {
  const { data, error } = await supabase.rpc("set_own_position", { p_participant: params.participantId, p_x: params.x, p_y: params.y });
  if (error) throw new Error(error.message);
  if (data === null || typeof data !== "object" || Array.isArray(data)) return null;
  const written = data as { before?: unknown; after?: unknown };
  return { before: written.before, after: written.after };
}

/**
 * V3.1-183 (ADR 0078) — une créature invoquée, ajoutée par le MJ (une joueuse
 * passe par le changement signé `summon`). Alliée, à côté de celle qui invoque.
 */
export async function insertSummonedParticipant(
  supabase: TypedClient,
  params: {
    id: string;
    summoner: Pick<CombatParticipantRow, "id" | "combat_id" | "display_order" | "pos_x" | "pos_y">;
    ruleKey: string;
    label: string;
    ac: number | null;
    hpMax: number | null;
    controlledBy: string | null;
    sourceRuleKey: string | null;
  }
): Promise<CombatParticipantRow> {
  const { data, error } = await supabase
    .from("combat_participants")
    .insert({
      id: params.id,
      combat_id: params.summoner.combat_id,
      source_kind: "statblock",
      entity_id: null,
      rule_key: params.ruleKey,
      label: params.label,
      ac: params.ac,
      hp_max: params.hpMax,
      hp_current: params.hpMax,
      is_ally: true,
      display_order: Number(params.summoner.display_order) + 0.5,
      summoned_by: params.summoner.id,
      controlled_by: params.controlledBy,
      source_rule_key: params.sourceRuleKey,
      pos_x: params.summoner.pos_x,
      pos_y: params.summoner.pos_y,
    })
    .select(PARTICIPANT_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

/**
 * V4-170 (ADR 0177) — la demande de fin de tour d'une joueuse, lue à part
 * (hors de `COMBAT_COLUMNS` : seuls l'écran du MJ et la vue des joueuses s'en
 * servent). Rendue telle quelle ; le cœur la lit (`lireDemandeDeFinDeTour`).
 */
export async function getTurnEndRequest(supabase: TypedClient, combatId: string): Promise<Json | null> {
  const { data, error } = await supabase.from("combats").select("turn_end_request").eq("id", combatId).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.turn_end_request ?? null;
}

/**
 * V4-170 — efface la demande si le combat est toujours au round et au tour
 * qu'elle visait, en une seule écriture conditionnelle : deux onglets du MJ
 * qui la voient en même temps ne la prennent qu'une fois. MJ seulement (RLS).
 */
export async function claimTurnEndRequest(supabase: TypedClient, combatId: string, at: { round: number; turnIndex: number }): Promise<boolean> {
  const { data, error } = await supabase
    .from("combats")
    .update({ turn_end_request: null })
    .eq("id", combatId)
    .eq("round", at.round)
    .eq("turn_index", at.turnIndex)
    .not("turn_end_request", "is", null)
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length === 1;
}

/** V4-170 — efface une demande périmée, quelle qu'elle soit. MJ seulement (RLS). */
export async function dropTurnEndRequest(supabase: TypedClient, combatId: string): Promise<void> {
  const { error } = await supabase.from("combats").update({ turn_end_request: null }).eq("id", combatId).not("turn_end_request", "is", null);
  if (error) throw new Error(error.message);
}

/** V4-170 — la barrière d'une joueuse : `public.end_own_turn` (sa ligne, son tour vu, le droit de la table). */
export async function requestOwnTurnEnd(supabase: TypedClient, p: { participantId: string; round: number; turnIndex: number }): Promise<boolean> {
  const { data, error } = await supabase.rpc("end_own_turn", { p_participant: p.participantId, p_round: p.round, p_turn_index: p.turnIndex });
  if (error) throw new Error(error.message);
  return data === true;
}
