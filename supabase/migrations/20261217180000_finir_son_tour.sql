-- V4-170 (ADR 0177) — finir son tour depuis son téléphone, à la table.
--
-- 1. `combats.turn_end_request` (jsonb, nullable) : la demande d'une joueuse,
--    `{ participant, round, turn_index, user_id, at }`. Un drapeau d'accès,
--    jamais une valeur de jeu. L'écran du MJ la voit par le temps réel de
--    `combats` et fait passer le tour par sa propre route ; il l'efface.
-- 2. `end_own_turn` : la seule écriture d'une joueuse sur `combats`. Elle ne
--    dépose une demande que pour SA ligne (son PJ, ou une créature qu'elle
--    pilote), dans un combat en cours, au round et au tour qu'elle a vus, et
--    si le MJ n'a pas coupé `player_can_end_turn`. Il n'existe pas de
--    « précédent ». Que la ligne soit bien celle dont c'est le tour, le
--    serveur du MJ le vérifie avec l'ordre du tour (`orderParticipants`),
--    seule source de cet ordre : il n'est pas recopié ici.
-- 3. Toute bascule (tour, round, statut : suivant, précédent, annuler,
--    suspendre) efface la demande, quel que soit le chemin : un « Annuler »
--    du MJ ne doit jamais rendre vivante une demande déjà passée.

alter table combats add column turn_end_request jsonb
  check (turn_end_request is null or jsonb_typeof(turn_end_request) = 'object');

create function app.clear_turn_end_request()
returns trigger
language plpgsql
set search_path = public, app
as $$
begin
  if (new.round, new.turn_index, new.status) is distinct from (old.round, old.turn_index, old.status) then
    new.turn_end_request := null;
  end if;
  return new;
end;
$$;

create trigger combats_clear_turn_end_request
  before update on combats
  for each row execute function app.clear_turn_end_request();

create function public.end_own_turn(p_participant uuid, p_round integer, p_turn_index integer)
returns boolean
language plpgsql
security definer
set search_path = public, app
as $$
declare
  v_uid uuid := auth.uid();
  v_ligne combat_participants;
  v_combat combats;
  v_reglages jsonb;
begin
  if v_uid is null or p_participant is null or p_round is null or p_turn_index is null then
    return false;
  end if;
  select cp.* into v_ligne from combat_participants cp where cp.id = p_participant;
  if not found then
    return false;
  end if;
  -- La ligne du combat est verrouillée : deux demandes de suite ne se croisent pas.
  select c.* into v_combat from combats c where c.id = v_ligne.combat_id for update;
  if not found or v_combat.status <> 'running' or v_combat.round <> p_round or v_combat.turn_index <> p_turn_index then
    return false;
  end if;
  -- Sa ligne : son PJ dans cette campagne, ou une créature qu'elle contrôle (même règle que le journal, V3.1-183).
  -- `coalesce` : un `null` (ligne sans fiche ni pilote) ne doit jamais passer pour « pas refusé ».
  if not coalesce(
    (v_ligne.entity_id is not null and exists (
      select 1 from campaign_characters cc
       where cc.campaign_id = v_combat.campaign_id and cc.entity_id = v_ligne.entity_id and cc.user_id = v_uid and cc.is_pc))
    or v_ligne.controlled_by = v_uid,
    false
  ) then
    return false;
  end if;
  -- Le MJ peut couper le droit (Règles actives). Absent : permis.
  select ca.table_settings into v_reglages from campaigns ca where ca.id = v_combat.campaign_id;
  if v_reglages -> 'player_can_end_turn' = 'false'::jsonb then
    return false;
  end if;
  update combats
     set turn_end_request = jsonb_build_object(
           'participant', p_participant,
           'round', p_round,
           'turn_index', p_turn_index,
           'user_id', v_uid,
           'at', now())
   where id = v_combat.id;
  return true;
end;
$$;

revoke execute on function public.end_own_turn(uuid, integer, integer) from public, anon;
grant execute on function public.end_own_turn(uuid, integer, integer) to authenticated;
