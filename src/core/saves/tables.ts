/**
 * V3.2-237 (ADR 0140) — les tables d'une partie solo, dans le fichier ou
 * dehors, et pourquoi.
 *
 * Une sauvegarde garde ses identifiants (ADR 0140, point 3) : c'est la même
 * partie qui voyage d'une base à l'autre. Elle copie donc les lignes
 * **telles quelles**, colonne pour colonne, plutôt que le format d'export de
 * monde (qui renumérote, rabat les visibilités restreintes sur « MJ » et ne
 * porte ni cartes, ni vrais noms, ni fiches supprimées).
 *
 * L'ordre de `GAME_SAVE_TABLES` est l'ordre d'écriture à l'import : une
 * table vient après celles qu'elle référence.
 *
 * Un test confronte cette liste aux types générés de la base : une table ou
 * une colonne nouvelle fait échouer les tests tant qu'elle n'a pas dit si
 * elle entre dans le fichier (ADR 0140, conséquences).
 */

export interface SaveTable {
  name: string;
  /** Le monde de la partie (le wiki, ses cartes, ses images) ou l'état de jeu. */
  part: "world" | "game";
  columns: readonly string[];
  /** Colonnes qui portent un identifiant de compte : recalées sur la personne qui importe (ADR 0140, point 3). */
  userColumns?: readonly string[];
  /** Colonnes tableau d'identifiants de compte (`uuid[]`), recalées de même. */
  userArrayColumns?: readonly string[];
  /** La table porte `visibility_level` + `visibility_scope_id` : une portée « user » est un compte, recalé de même. */
  scoped?: boolean;
  /** Colonnes calculées par la base (`generated always`) : jamais écrites, jamais exportées. */
  generated?: readonly string[];
}

export const GAME_SAVE_TABLES = [
  // --- Le monde ---
  {
    name: "worlds",
    part: "world",
    columns: ["id", "owner_id", "name", "slug", "calendar", "default_ruleset_id", "entity_kind_order", "wiki_background", "wiki_welcome_message", "created_at", "updated_at", "deleted_at"],
    userColumns: ["owner_id"],
  },
  {
    name: "entities",
    part: "world",
    columns: ["id", "world_id", "entity_kind", "name", "aliases", "slug", "is_public", "display_order", "current_mechanical_revision_id", "version", "created_at", "created_by", "updated_at", "deleted_at", "deleted_by"],
    userColumns: ["created_by", "deleted_by"],
    generated: ["search_fr"],
  },
  {
    name: "entity_mechanical_revisions",
    part: "world",
    columns: ["id", "entity_id", "revision_number", "mechanical_data", "change_note", "based_on_ruleset_entry_id", "created_at", "created_by"],
    userColumns: ["created_by"],
  },
  {
    name: "blocks",
    part: "world",
    columns: ["id", "entity_id", "block_type", "display", "data", "display_order", "visibility_level", "visibility_scope_id", "version", "created_at", "created_by", "updated_at"],
    userColumns: ["created_by"],
    scoped: true,
  },
  {
    name: "relations",
    part: "world",
    columns: ["id", "world_id", "source_entity_id", "target_entity_id", "relation_type", "metadata", "visibility_level", "visibility_scope_id", "created_at", "created_by"],
    userColumns: ["created_by"],
    scoped: true,
  },
  { name: "entity_true_names", part: "world", columns: ["entity_id", "world_id", "true_name", "true_aliases", "created_at", "updated_at"] },
  {
    name: "assets",
    part: "world",
    columns: ["id", "world_id", "storage_path", "mime_type", "byte_size", "width", "height", "alt_text", "visibility_level", "visibility_scope_id", "created_at", "uploaded_by"],
    userColumns: ["uploaded_by"],
    scoped: true,
  },
  { name: "block_images", part: "world", columns: ["block_id", "asset_id", "available_modes", "hue", "chroma", "created_at"] },
  { name: "entity_assets", part: "world", columns: ["entity_id", "asset_id", "role", "align", "display_order", "display_size_pct"] },
  {
    name: "map_layers",
    part: "world",
    columns: ["id", "block_id", "name", "display_order", "visibility_level", "visibility_scope_id", "created_at", "created_by", "updated_at"],
    userColumns: ["created_by"],
    scoped: true,
  },
  {
    name: "map_regions",
    part: "world",
    columns: ["id", "block_id", "layer_id", "ref", "name", "shape", "fill_color", "border_color", "fog_gated", "visibility_level", "visibility_scope_id", "created_at", "created_by", "updated_at"],
    userColumns: ["created_by"],
    scoped: true,
  },
  {
    name: "map_pins",
    part: "world",
    columns: ["id", "block_id", "layer_id", "ref", "label", "x", "y", "size", "visibility_level", "visibility_scope_id", "created_at", "created_by", "updated_at"],
    userColumns: ["created_by"],
    scoped: true,
  },
  { name: "entity_templates", part: "world", columns: ["id", "world_id", "entity_kind", "name", "icon", "blocks", "is_builtin", "created_at"] },
  {
    name: "world_radio_stations",
    part: "world",
    columns: ["id", "world_id", "label", "url", "display_order", "created_at", "created_by"],
    userColumns: ["created_by"],
  },

  // --- La partie ---
  {
    name: "campaigns",
    part: "game",
    columns: ["id", "world_id", "gm_user_id", "name", "mode", "party_entity_id", "rng_seed", "ruleset_id", "table_settings", "target_session_minutes", "created_at", "updated_at", "deleted_at"],
    userColumns: ["gm_user_id"],
  },
  { name: "campaign_members", part: "game", columns: ["campaign_id", "user_id", "role", "joined_at"], userColumns: ["user_id"] },
  { name: "campaign_characters", part: "game", columns: ["campaign_id", "entity_id", "user_id", "is_pc"], userColumns: ["user_id"] },
  { name: "campaign_entity_snapshots", part: "game", columns: ["campaign_id", "entity_id", "mechanical_revision_id", "pinned_at"] },
  { name: "sessions", part: "game", columns: ["id", "campaign_id", "title", "summary", "started_at", "ended_at"] },
  {
    name: "session_events",
    part: "game",
    columns: ["id", "session_id", "seq", "kind", "actor", "actor_user_id", "payload", "visible_to", "created_at"],
    userColumns: ["actor_user_id"],
    userArrayColumns: ["visible_to"],
  },
  { name: "session_event_gm_details", part: "game", columns: ["event_id", "payload", "created_at"] },
  // Rangée ici parce qu'elle cite le journal ; elle appartient au monde (la psyché d'une entité).
  { name: "personality_events", part: "world", columns: ["id", "entity_id", "deltas", "summary", "origin", "is_public", "occurred_at_ingame", "session_event_id", "created_at"] },
  { name: "scene_states", part: "game", columns: ["campaign_id", "state", "updated_at", "updated_by"], userColumns: ["updated_by"] },
  { name: "combats", part: "game", columns: ["id", "campaign_id", "session_id", "name", "status", "round", "turn_index", "lighting", "obstacles", "turn_end_request", "created_at", "updated_at"] },
  {
    name: "combat_participants",
    part: "game",
    columns: [
      "id", "combat_id", "entity_id", "label", "display_order", "initiative", "is_ally", "hidden_from_players", "ac", "hp_current", "hp_max", "temp_hp",
      "conditions", "concentration", "resources_used", "turn_usage", "form", "rule_key", "source_kind", "source_rule_key", "summoned_by", "controlled_by",
      "stealth_total", "pos_x", "pos_y", "in_aura_of", "zero_hp_at", "created_at",
    ],
    userColumns: ["controlled_by"],
  },
  { name: "entity_runtime_state", part: "game", columns: ["id", "entity_id", "campaign_id", "state", "updated_at"] },
  {
    name: "entity_active_effects",
    part: "game",
    columns: ["id", "entity_id", "campaign_id", "combat_participant_id", "label", "source_kind", "source_key", "modifiers", "payload", "duration", "applied_at_event", "expires_at_event", "created_at"],
  },
  // V4-94 : le vrai état d'un mal pris à son insu ; après l'effet qu'il éclaire.
  { name: "affliction_secrets", part: "game", columns: ["effect_id", "campaign_id", "label", "affliction", "updated_at"] },
  { name: "entity_discoveries", part: "game", columns: ["id", "campaign_id", "entity_id", "user_id", "detail_level", "source_event_id", "discovered_at"], userColumns: ["user_id"] },
  { name: "entity_facet_discoveries", part: "game", columns: ["id", "campaign_id", "entity_id", "user_id", "facet", "source_event_id", "discovered_at"], userColumns: ["user_id"] },
  { name: "entity_attitudes", part: "game", columns: ["id", "campaign_id", "source_entity_id", "target_entity_id", "axes", "shown_axes", "updated_at"] },
  {
    name: "attitude_events",
    part: "game",
    columns: ["id", "campaign_id", "source_entity_id", "target_entity_id", "deltas", "shown_deltas", "summary", "origin", "is_public", "occurred_at_ingame", "session_event_id", "created_at"],
  },
  {
    name: "npc_knowledge",
    part: "game",
    columns: ["id", "campaign_id", "knower_entity_id", "subject_entity_id", "facet", "claim", "is_true", "source", "told_by_entity_id", "source_event_id", "learned_at"],
  },
  {
    name: "ai_proposals",
    part: "game",
    columns: ["id", "world_id", "campaign_id", "session_event_id", "kind", "payload", "status", "validation_errors", "target_entity_id", "auto_applied", "reviewed_by", "applied_at", "created_at"],
    userColumns: ["reviewed_by"],
  },
  {
    name: "pc_deeds",
    part: "game",
    columns: [
      "id", "campaign_id", "subject_entity_id", "kind", "summary", "gravity", "is_true", "named", "origin", "place_entity_id", "faction_entity_id", "victim_entity_id",
      "witness_ids", "anonymous_witnesses", "occurred_hour", "proposal_id", "source_event_id", "created_at",
    ],
  },
  { name: "pc_titles", part: "game", columns: ["id", "campaign_id", "subject_entity_id", "city_entity_id", "title", "deed_id", "proposal_id", "source_event_id", "created_at"] },
  {
    name: "life_agenda",
    part: "game",
    columns: ["id", "campaign_id", "who_entity_id", "who_seed", "kind", "place_entity_id", "starts_at", "ends_at", "reason", "source", "proposal_id", "created_at"],
  },
  {
    name: "dice_rolls",
    part: "game",
    columns: ["id", "campaign_id", "session_id", "entity_id", "expression", "ast", "result", "detail", "context", "rolled_by", "rolled_by_user_id", "seed_step", "visibility_level", "created_at"],
    userColumns: ["rolled_by_user_id"],
  },
  {
    name: "roll_requests",
    part: "game",
    columns: [
      "id", "campaign_id", "session_id", "event_id", "answer_event_id", "label", "check_kind", "check_key", "advantage", "by_hand", "dc_shown", "status",
      "target_entity_id", "target_user_id", "author_user_id", "natural_roll", "total", "answered_at", "created_at",
    ],
    userColumns: ["author_user_id", "target_user_id"],
  },
  { name: "roll_request_gm_details", part: "game", columns: ["request_id", "dc"] },
  {
    name: "save_requests",
    part: "game",
    columns: [
      "id", "campaign_id", "combat_id", "label", "ability", "dc", "effect", "status", "origin_roll_id", "target_kind", "target_id", "target_entity_id",
      "target_user_id", "author_user_id", "answered_by", "natural_roll", "total", "answered_at", "created_at",
    ],
    userColumns: ["author_user_id", "answered_by", "target_user_id"],
  },
  { name: "map_region_reveals", part: "game", columns: ["campaign_id", "region_id", "revealed_at"] },
  {
    name: "session_journal_entries",
    part: "game",
    columns: ["id", "campaign_id", "entity_id", "assigned_to", "status", "ingame_date", "written_at", "validated_at", "created_at", "created_by"],
    userColumns: ["assigned_to", "created_by"],
  },
  {
    name: "campaign_encounters",
    part: "game",
    columns: ["id", "campaign_id", "name", "band", "participants", "party_level", "party_size", "created_at", "created_by", "updated_at"],
    userColumns: ["created_by"],
  },
] as const satisfies readonly SaveTable[];

export type SaveTableName = (typeof GAME_SAVE_TABLES)[number]["name"];

/** Les tables de la base qui n'entrent pas dans le fichier, et pourquoi. */
export const GAME_SAVE_EXCLUDED_TABLES: Record<string, string> = {
  rulesets: "Les règles : le fichier nomme le ruleset de la partie, il ne le copie pas (ADR 0140).",
  ruleset_entries: "Les règles : nommées par le ruleset, jamais copiées.",
  ruleset_entry_blocks: "Les règles : nommées par le ruleset, jamais copiées.",
  ruleset_entry_refs: "Les règles : nommées par le ruleset, jamais copiées.",
  ruleset_entry_translations: "Les règles : nommées par le ruleset, jamais copiées.",
  ruleset_overrides: "Les règles : une variante appartient à son ruleset, pas à la partie.",
  ai_usage_log: "Le journal de consommation de l'IA reste dans la base où les appels ont eu lieu (règle 13).",
  ai_providers: "Les fournisseurs d'IA portent des clés : aucun secret dans le fichier.",
  ai_provider_choices: "Réglage du compte, pas de la partie.",
  inventory_item_secrets: "V4-95 : les objets inconnus que le MJ d'une table a marqués ; une partie solo n'en pose pas (la personne qui joue est son propre MJ).",
  account_reset_tokens: "Jetons de compte : aucun secret dans le fichier.",
  profiles: "Le compte, pas la partie : la personne qui importe garde le sien.",
  app_identity: "Réglage de l'app, pas de la partie.",
  player_title_tiers: "Réglage de l'app, pas de la partie.",
  background_images: "Images de fond du compte, pas de la partie.",
  share_links: "Liens de partage : des jetons, et ils ne valent que dans leur base.",
  campaign_invites: "Invitations : des jetons ; une partie solo n'invite personne.",
  world_members: "Les autres comptes du monde : seul le propriétaire voyage, recalé à l'import.",
  entity_grants: "Fiches confiées à d'autres comptes : sans objet en solo.",
  entity_revisions: "L'historique des modifications du wiki : rien n'en dépend pour reprendre la partie, et c'est le plus lourd.",
  chunks: "Valeur dérivée (règle 16) : les morceaux et leurs embeddings se recalculent.",
  embedding_queue: "File de calcul des embeddings : dérivée.",
  campaign_chat_messages: "La messagerie d'une table à plusieurs : sans objet en solo.",
  campaign_chat_reads: "La messagerie d'une table à plusieurs : sans objet en solo.",
  session_reads: "Où l'écran de chaque compte s'est arrêté de lire : de l'affichage, propre à la base.",
  availability_requests: "L'agenda d'une table humaine : sans objet en solo.",
  availability_declines: "L'agenda d'une table humaine : sans objet en solo.",
  real_sessions: "L'agenda d'une table humaine : sans objet en solo.",
  real_session_availabilities: "L'agenda d'une table humaine : sans objet en solo.",
  roll_windows:
    "Une fenêtre de jet ne s'écrit que par une fonction du moteur (aucune écriture directe permise) et ne dure qu'un tour : sauvegarder entre deux tours. L'export prévient si une fenêtre est ouverte.",
};
