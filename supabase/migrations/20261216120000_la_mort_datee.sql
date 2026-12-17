-- V4-175 (ADR 0176) — la mort datée.
--
-- Rappel à la vie (dix jours) ou Retour à la vie (une minute) demandent depuis
-- quand une créature est morte. La base le note au passage, quel que soit le
-- chemin qui écrit (serveur, changement signé d'une joueuse, MJ) : un fait,
-- pas un calcul (règle 16). Le repère : le combat en cours et son round, et
-- l'heure de jeu de la scène quand la partie en a une. Le code ne l'écrit
-- jamais : une valeur envoyée par un client est remplacée.
--
-- 1. Une fiche (PJ, compagnon, PNJ) meurt à trois échecs aux jets contre la
--    mort : `entity_runtime_state.state.died_at`.
-- 2. Une ligne de combat tombe à 0 PV (un monstre en meurt) :
--    `combat_participants.zero_hp_at`.
-- Forme commune : { combat?: { id, round }, time?: { day, hour, minute } } ;
-- `{}` : la chute est sûre, son moment inconnu. Un retour au-dessus (trois
-- échecs effacés, des PV rendus) efface la date.

alter table combat_participants
  add column zero_hp_at jsonb
  constraint combat_participants_zero_hp_at_objet check (zero_hp_at is null or jsonb_typeof(zero_hp_at) = 'object');

comment on column combat_participants.zero_hp_at is
  'V4-175 : quand la ligne est tombée à 0 PV ({ combat: { id, round }, time: { day, hour, minute } }), posé par le déclencheur stamp_participant_zero_hp seul.';

-- Le repère du moment, pour une campagne : le combat en cours (son round) et l'heure de la scène.
-- Lit seulement les lignes de cette campagne ; rien n'en sort que ce repère.
create or replace function app.repere_du_moment(p_campaign uuid, p_combat uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, app
set row_security = off
as $$
declare
  v_combat record;
  v_time jsonb;
  v_out jsonb := '{}'::jsonb;
begin
  if p_combat is not null then
    select id, round into v_combat from combats where id = p_combat;
  else
    select id, round into v_combat from combats
     where campaign_id = p_campaign and status = 'running'
     order by updated_at desc
     limit 1;
  end if;
  if v_combat.id is not null then
    v_out := v_out || jsonb_build_object('combat', jsonb_build_object('id', v_combat.id, 'round', greatest(coalesce(v_combat.round, 0), 0)));
  end if;
  select state->'time' into v_time from scene_states where campaign_id = p_campaign;
  if jsonb_typeof(v_time) = 'object'
     and jsonb_typeof(v_time->'day') = 'number'
     and jsonb_typeof(v_time->'hour') = 'number'
     and jsonb_typeof(v_time->'minute') = 'number' then
    v_out := v_out || jsonb_build_object('time', jsonb_build_object('day', (v_time->>'day')::int, 'hour', (v_time->>'hour')::int, 'minute', (v_time->>'minute')::int));
  end if;
  return v_out;
end;
$$;

revoke all on function app.repere_du_moment(uuid, uuid) from public, anon, authenticated;

-- 1. La fiche : trois échecs posent la date, un retour l'efface, une fiche déjà morte garde la sienne.
create or replace function app.stamp_runtime_death()
returns trigger
language plpgsql
security definer
set search_path = public, app
set row_security = off
as $$
declare
  v_fail int := case when jsonb_typeof(new.state->'death_saves'->'fail') = 'number' then (new.state->'death_saves'->>'fail')::int else 0 end;
  v_old_fail int := 0;
begin
  if tg_op = 'UPDATE' and jsonb_typeof(old.state->'death_saves'->'fail') = 'number' then
    v_old_fail := (old.state->'death_saves'->>'fail')::int;
  end if;
  if v_fail < 3 then
    new.state := new.state - 'died_at';
  elsif tg_op = 'UPDATE' and v_old_fail >= 3 then
    new.state := case when old.state ? 'died_at' then jsonb_set(new.state, '{died_at}', old.state->'died_at') else new.state - 'died_at' end;
  elsif tg_op = 'INSERT' and jsonb_typeof(new.state->'died_at') = 'object' then
    -- Une fiche rendue telle quelle (une sauvegarde en fichier, ADR 0140) garde la date de sa mort.
    null;
  elsif new.campaign_id is null then
    new.state := jsonb_set(new.state, '{died_at}', '{}'::jsonb);
  else
    new.state := jsonb_set(new.state, '{died_at}', app.repere_du_moment(new.campaign_id, null));
  end if;
  return new;
end;
$$;

revoke all on function app.stamp_runtime_death() from public, anon, authenticated;

create trigger stamp_runtime_death
  before insert or update of state on entity_runtime_state
  for each row execute function app.stamp_runtime_death();

-- 2. La ligne de combat : la chute à 0 PV pose la date, des PV rendus l'effacent.
create or replace function app.stamp_participant_zero_hp()
returns trigger
language plpgsql
security definer
set search_path = public, app
set row_security = off
as $$
declare
  v_campaign uuid;
begin
  if new.hp_current is null or new.hp_current > 0 then
    new.zero_hp_at := null;
  elsif tg_op = 'UPDATE' and old.hp_current is not null and old.hp_current <= 0 then
    new.zero_hp_at := old.zero_hp_at;
  elsif tg_op = 'INSERT' then
    -- Une ligne posée déjà à 0 PV : rendue d'une sauvegarde, elle garde sa date ; sinon (un corps), la chute est sûre, son moment inconnu.
    new.zero_hp_at := case when jsonb_typeof(new.zero_hp_at) = 'object' then new.zero_hp_at else '{}'::jsonb end;
  else
    select campaign_id into v_campaign from combats where id = new.combat_id;
    new.zero_hp_at := app.repere_du_moment(v_campaign, new.combat_id);
  end if;
  return new;
end;
$$;

revoke all on function app.stamp_participant_zero_hp() from public, anon, authenticated;

create trigger stamp_participant_zero_hp
  before insert or update of hp_current, zero_hp_at on combat_participants
  for each row execute function app.stamp_participant_zero_hp();

-- 3. Relever au nom d'une joueuse (la table) : Retour à la vie lancé par son personnage sur un autre.
-- Le changement signé d'`apply_engine_change` ne porte pas les jets contre la mort ; cette fonction, à part,
-- ne fait que ça, avec la même demande signée (ADR 0041 : clé active, HMAC, 60 secondes, nonce servi une
-- fois, cible de la campagne nommée). Le serveur a déjà tranché (`verdictDeRelevee`) : PV rendus, jets
-- remis à zéro, Inconscient levé. Le malus du retour passe par `effect_add` d'`apply_engine_change`.
create function public.engine_raise_dead(p_payload text, p_signature text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_payload  jsonb;
  v_secret   bytea;
  v_issued   timestamptz;
  v_campaign uuid;
  v_hp       int;
begin
  if p_payload is null or p_signature is null or length(p_payload) > 2000 then
    raise exception 'changement du moteur invalide' using errcode = '22023';
  end if;
  v_payload := p_payload::jsonb;
  if jsonb_typeof(v_payload) <> 'object'
     or exists (select 1 from jsonb_object_keys(v_payload) k where k not in ('key_id', 'nonce', 'issued_at', 'campaign_id', 'entity_id', 'participant_id', 'hp'))
     or jsonb_typeof(v_payload -> 'hp') <> 'number'
     or (v_payload ? 'entity_id') = (v_payload ? 'participant_id') then
    raise exception 'changement du moteur invalide' using errcode = '22023';
  end if;

  select secret into v_secret
    from app_private.engine_signing_keys
   where id = v_payload ->> 'key_id' and active;
  if v_secret is null then
    raise exception 'clé de signature inconnue ou inactive' using errcode = '28000';
  end if;
  if encode(extensions.hmac(convert_to(p_payload, 'UTF8'), v_secret, 'sha256'), 'hex') <> lower(p_signature) then
    raise exception 'signature invalide' using errcode = '28000';
  end if;

  v_issued := (v_payload ->> 'issued_at')::timestamptz;
  if v_issued is null or abs(extract(epoch from (now() - v_issued))) > 60 then
    raise exception 'changement périmé' using errcode = '28000';
  end if;

  insert into app_private.engine_change_nonces (nonce) values ((v_payload ->> 'nonce')::uuid)
  on conflict (nonce) do nothing;
  if not found then
    raise exception 'changement déjà appliqué' using errcode = '28000';
  end if;

  v_campaign := (v_payload ->> 'campaign_id')::uuid;
  v_hp := (v_payload ->> 'hp')::int;
  if v_hp < 1 or v_hp > 10000 then
    raise exception 'changement du moteur invalide' using errcode = '22023';
  end if;

  if v_payload ? 'entity_id' then
    update entity_runtime_state rs
       set state = rs.state
                   || jsonb_build_object('hp', jsonb_build_object('current', v_hp, 'temp', 0))
                   || jsonb_build_object('death_saves', jsonb_build_object('success', 0, 'fail', 0))
                   || jsonb_build_object('conditions', coalesce((select jsonb_agg(c) from jsonb_array_elements(coalesce(rs.state -> 'conditions', '[]'::jsonb)) c where c not in ('"unconscious"'::jsonb, '"dead"'::jsonb)), '[]'::jsonb)),
           updated_at = now()
     where rs.entity_id = (v_payload ->> 'entity_id')::uuid and rs.campaign_id = v_campaign;
  else
    update combat_participants cp
       set hp_current = v_hp,
           temp_hp = 0,
           conditions = coalesce((select jsonb_agg(c) from jsonb_array_elements(coalesce(cp.conditions, '[]'::jsonb)) c where c not in ('"unconscious"'::jsonb, '"dead"'::jsonb)), '[]'::jsonb)
      from combats c
     where cp.id = (v_payload ->> 'participant_id')::uuid and c.id = cp.combat_id and c.campaign_id = v_campaign;
  end if;
  if not found then
    raise exception 'cible hors de la campagne' using errcode = '28000';
  end if;
end;
$$;

revoke execute on function public.engine_raise_dead(text, text) from public, anon;
grant execute on function public.engine_raise_dead(text, text) to authenticated;
