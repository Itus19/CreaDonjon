-- V3.2-239 (ADR 0140) — reprendre une partie solo depuis un fichier de sauvegarde.
--
-- Une seule fonction, en une seule transaction : elle supprime la partie
-- (son monde, et tout ce qui en dépend, en cascade) puis réécrit chaque
-- table du fichier avec ses identifiants. Un fichier refusé au milieu ne
-- laisse rien derrière lui : la transaction entière est annulée.
--
-- `security invoker` : la fonction n'a aucun droit de plus que la personne
-- qui l'appelle. Chaque suppression et chaque insertion passe par la RLS de
-- sa table, comme si elle les faisait une à une. Le service
-- (`src/server/services/gameSave.ts`) valide le fichier, recale les comptes
-- et les rulesets, et décide s'il est plus récent, avant d'appeler.
--
-- La liste des tables est écrite ici, en dur, dans l'ordre d'écriture : les
-- noms ne viennent jamais du fichier. Elle suit `src/core/saves/tables.ts`.
-- Les colonnes sont lues dans le catalogue, sauf les colonnes calculées.
--
-- Remplacer une partie supprime et réécrit ses révisions mécaniques : ce
-- n'est pas la mise à jour d'une révision (règle 17), la même révision
-- revient, identique, sous le même identifiant.

create or replace function public.import_game_save(p_world_id uuid, p_game_id uuid, p_tables jsonb)
returns void
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_table text;
  v_cols text;
  v_tables constant text[] := array[
    'worlds', 'entities', 'entity_mechanical_revisions', 'blocks', 'relations', 'entity_true_names',
    'assets', 'block_images', 'entity_assets', 'map_layers', 'map_regions', 'map_pins',
    'entity_templates', 'world_radio_stations',
    'campaigns', 'campaign_members', 'campaign_characters', 'campaign_entity_snapshots', 'sessions',
    'session_events', 'session_event_gm_details', 'personality_events', 'scene_states', 'combats',
    'combat_participants', 'entity_runtime_state', 'entity_active_effects', 'entity_discoveries',
    'entity_facet_discoveries', 'entity_attitudes', 'attitude_events', 'npc_knowledge', 'ai_proposals',
    'pc_deeds', 'pc_titles', 'life_agenda', 'dice_rolls', 'roll_requests', 'roll_request_gm_details',
    'save_requests', 'map_region_reveals', 'session_journal_entries', 'campaign_encounters'
  ];
begin
  if v_uid is null then
    raise exception 'Non authentifié.' using errcode = '42501';
  end if;
  if p_tables is null or jsonb_typeof(p_tables) <> 'object' then
    raise exception 'Sauvegarde illisible.' using errcode = '22023';
  end if;
  -- Le fichier porte un seul monde et une seule partie : ceux qu'on remplace.
  if jsonb_typeof(p_tables -> 'worlds') <> 'array' or jsonb_array_length(p_tables -> 'worlds') <> 1
     or (p_tables -> 'worlds' -> 0 ->> 'id') is distinct from p_world_id::text
     or (p_tables -> 'worlds' -> 0 ->> 'owner_id') is distinct from v_uid::text then
    raise exception 'Le monde du fichier n''est pas celui de la partie.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_tables -> 'campaigns') <> 'array' or jsonb_array_length(p_tables -> 'campaigns') <> 1
     or (p_tables -> 'campaigns' -> 0 ->> 'id') is distinct from p_game_id::text
     or (p_tables -> 'campaigns' -> 0 ->> 'world_id') is distinct from p_world_id::text then
    raise exception 'La partie du fichier n''est pas celle qu''on reprend.' using errcode = '22023';
  end if;

  -- Une partie qui existe déjà ici n'est remplacée que par la personne qui la possède.
  select owner_id into v_owner from public.worlds where id = p_world_id;
  if found and v_owner is distinct from v_uid then
    raise exception 'Cette partie appartient à un autre compte.' using errcode = '42501';
  end if;
  if exists (select 1 from public.campaigns where id = p_game_id and world_id <> p_world_id) then
    raise exception 'Cette partie appartient à un autre monde de cette base.' using errcode = '22023';
  end if;

  delete from public.worlds where id = p_world_id;

  foreach v_table in array v_tables loop
    if jsonb_typeof(p_tables -> v_table) <> 'array' then
      raise exception 'Sauvegarde incomplète : la table % manque.', v_table using errcode = '22023';
    end if;
    -- La révision courante d'une fiche est écrite avant la révision elle-même :
    -- sa clé étrangère est différée (`entities_current_revision_fk`), vérifiée à la fin.
    select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
      into v_cols
      from information_schema.columns
     where table_schema = 'public' and table_name = v_table and is_generated = 'NEVER';
    execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1)', v_table, v_cols, v_cols, v_table)
      using p_tables -> v_table;
  end loop;
end;
$$;

revoke all on function public.import_game_save(uuid, uuid, jsonb) from public, anon;
grant execute on function public.import_game_save(uuid, uuid, jsonb) to authenticated;
