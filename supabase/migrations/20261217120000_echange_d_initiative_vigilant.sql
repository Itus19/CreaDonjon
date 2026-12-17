-- V4-191 (Les dernières aptitudes de classe) — le changement signé accepte `initiative`.
--
-- Vigilant : « vous pouvez échanger votre Initiative avec celle d'un allié volontaire pour le
-- combat à venir ». À la table, l'allié qui accepte depuis son écran fait écrire les deux rangs
-- par le moteur, au nom d'une joueuse : le changement signé gagne le genre `initiative`
-- ({ id, initiative }), refusé hors de la fenêtre de l'échange (combat en préparation, aux jets
-- d'initiative, ou au round 1 avant que le premier tour ne passe). Le reste de la fonction est
-- celui de `20261213170000`. Aucune table, aucune politique RLS ne change.

create or replace function public.apply_engine_change(p_payload text, p_signature text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_payload  jsonb;
  v_secret   bytea;
  v_attendue text;
  v_issued   timestamptz;
  v_campaign uuid;
  v_change   jsonb;
  v_id       uuid;
  v_hp       int;
  v_temp     int;
  v_cond     jsonb;
  v_effect   jsonb;
  v_usage    jsonb;
  v_req      jsonb;
  v_per      jsonb;
  v_sum      jsonb;
  v_form     jsonb;
  v_pos      jsonb;
  v_lignes   int;
begin
  if p_payload is null or p_signature is null or length(p_payload) > 20000 then
    raise exception 'changement du moteur invalide' using errcode = '22023';
  end if;
  v_payload := p_payload::jsonb;
  if jsonb_typeof(v_payload) <> 'object'
     or exists (select 1 from jsonb_object_keys(v_payload) k where k not in ('key_id', 'nonce', 'issued_at', 'campaign_id', 'changes')) then
    raise exception 'changement du moteur invalide' using errcode = '22023';
  end if;

  select secret into v_secret
    from app_private.engine_signing_keys
   where id = v_payload ->> 'key_id' and active;
  if v_secret is null then
    raise exception 'clé de signature inconnue ou inactive' using errcode = '28000';
  end if;

  v_attendue := encode(extensions.hmac(convert_to(p_payload, 'UTF8'), v_secret, 'sha256'), 'hex');
  if v_attendue <> lower(p_signature) then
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
  if v_campaign is null or jsonb_typeof(v_payload -> 'changes') <> 'array'
     or jsonb_array_length(v_payload -> 'changes') = 0 or jsonb_array_length(v_payload -> 'changes') > 50 then
    raise exception 'changement du moteur invalide' using errcode = '22023';
  end if;

  for v_change in select value from jsonb_array_elements(v_payload -> 'changes') loop
    if jsonb_typeof(v_change) <> 'object'
       or exists (select 1 from jsonb_object_keys(v_change) k where k not in ('kind', 'id', 'hp', 'temp_hp', 'conditions', 'bearer', 'effect', 'turn_usage', 'expect_once', 'request', 'perception', 'summon', 'form', 'position', 'initiative')) then
      raise exception 'champ hors liste' using errcode = '22023';
    end if;
    v_id   := (v_change ->> 'id')::uuid;
    v_hp   := (v_change ->> 'hp')::int;
    v_temp := (v_change ->> 'temp_hp')::int;
    v_cond := v_change -> 'conditions';
    if (v_hp is not null and v_hp < 0) or (v_temp is not null and v_temp < 0)
       or (v_cond is not null and (jsonb_typeof(v_cond) <> 'array'
           or exists (select 1 from jsonb_array_elements(v_cond) c where jsonb_typeof(c) <> 'string'))) then
      raise exception 'valeur invalide' using errcode = '22023';
    end if;

    if v_change ->> 'kind' = 'participant' then
      update combat_participants cp
         set hp_current = coalesce(v_hp, cp.hp_current),
             temp_hp    = coalesce(v_temp, cp.temp_hp),
             conditions = coalesce(v_cond, cp.conditions)
       where cp.id = v_id
         and exists (select 1 from combats c where c.id = cp.combat_id and c.campaign_id = v_campaign);
    elsif v_change ->> 'kind' = 'runtime' then
      update entity_runtime_state rs
         set state = rs.state
                     || case when v_hp is null and v_temp is null then '{}'::jsonb
                             else jsonb_build_object('hp', jsonb_build_object(
                                    'current', coalesce(v_hp, (rs.state -> 'hp' ->> 'current')::int, 0),
                                    'temp',    coalesce(v_temp, (rs.state -> 'hp' ->> 'temp')::int, 0))) end
                     || case when v_cond is null then '{}'::jsonb else jsonb_build_object('conditions', v_cond) end,
             updated_at = now()
       where rs.entity_id = v_id and rs.campaign_id = v_campaign;
    elsif v_change ->> 'kind' = 'effect_add' then
      -- V3.1-130 : `effect` = { label, source_key, modifiers, duration, payload }, rien d'autre.
      v_effect := v_change -> 'effect';
      if v_effect is null or jsonb_typeof(v_effect) <> 'object'
         or exists (select 1 from jsonb_object_keys(v_effect) k where k not in ('label', 'source_key', 'modifiers', 'duration', 'payload'))
         or jsonb_typeof(v_effect -> 'label') <> 'string' or length(v_effect ->> 'label') not between 1 and 200
         or jsonb_typeof(v_effect -> 'modifiers') <> 'array'
         or jsonb_typeof(v_effect -> 'duration') <> 'object'
         or jsonb_typeof(v_effect -> 'payload') <> 'object' then
        raise exception 'effet invalide' using errcode = '22023';
      end if;
      if v_change ->> 'bearer' = 'participant' then
        insert into entity_active_effects (combat_participant_id, campaign_id, source_kind, source_key, label, modifiers, duration, payload)
        select cp.id, v_campaign, 'feature', v_effect ->> 'source_key', v_effect ->> 'label', v_effect -> 'modifiers', v_effect -> 'duration', v_effect -> 'payload'
          from combat_participants cp join combats c on c.id = cp.combat_id
         where cp.id = v_id and c.campaign_id = v_campaign;
      elsif v_change ->> 'bearer' = 'entity' then
        insert into entity_active_effects (entity_id, campaign_id, source_kind, source_key, label, modifiers, duration, payload)
        select cc.entity_id, v_campaign, 'feature', v_effect ->> 'source_key', v_effect ->> 'label', v_effect -> 'modifiers', v_effect -> 'duration', v_effect -> 'payload'
          from campaign_characters cc
         where cc.entity_id = v_id and cc.campaign_id = v_campaign
         limit 1;
      else
        raise exception 'porteur inconnu' using errcode = '22023';
      end if;
    elsif v_change ->> 'kind' = 'effect_remove' then
      delete from entity_active_effects e where e.id = v_id and e.campaign_id = v_campaign;
    elsif v_change ->> 'kind' = 'turn_usage' then
      -- V3.1-160 : `turn_usage` = { reaction_at: texte ou null, once: { clé: texte } }, rien d'autre.
      v_usage := v_change -> 'turn_usage';
      if v_usage is null or jsonb_typeof(v_usage) <> 'object'
         or exists (select 1 from jsonb_object_keys(v_usage) k where k not in ('reaction_at', 'once', 'budget'))
         or jsonb_typeof(v_usage -> 'reaction_at') not in ('string', 'null')
         or jsonb_typeof(v_usage -> 'once') <> 'object'
         or exists (select 1 from jsonb_each(v_usage -> 'once') e where jsonb_typeof(e.value) <> 'string')
         -- V3.1-165 (ADR 0076) : le budget du tour, s'il est là : `at` (texte), des nombres, et (V4-66) deux booléens.
         or (v_usage ? 'budget' and (
               jsonb_typeof(v_usage -> 'budget') <> 'object'
               or exists (select 1 from jsonb_object_keys(v_usage -> 'budget') k
                           where k not in ('at', 'action', 'bonus', 'attacks', 'extraNotMagic', 'moved', 'extraMovement', 'gestures', 'lightAttack', 'disengaged', 'hordeBreaker', 'derniereCible', 'interaction'))
               or jsonb_typeof(v_usage -> 'budget' -> 'at') <> 'string'
               -- V4-173 : `derniereCible` est un texte (l'id de la cible), `hordeBreaker` un booléen ; V4-90 : `interaction`, un booléen.
               or exists (select 1 from jsonb_each(v_usage -> 'budget') e
                           where e.key <> 'at' and jsonb_typeof(e.value) <> case when e.key = 'derniereCible' then 'string' when e.key in ('lightAttack', 'disengaged', 'hordeBreaker', 'interaction') then 'boolean' else 'number' end)))
         or length(v_usage::text) > 4000 then
        raise exception 'compte de tour invalide' using errcode = '22023';
      end if;
      -- V4-169 : `expect_once`, s'il est là, la clé d'offre que ce changement prend (texte, 300 au plus).
      if v_change ? 'expect_once' and (jsonb_typeof(v_change -> 'expect_once') <> 'string' or length(v_change ->> 'expect_once') not between 1 and 300) then
        raise exception 'compte de tour invalide' using errcode = '22023';
      end if;
      if v_change ? 'expect_once' and not exists (
           select 1 from combat_participants cp
            where cp.id = v_id
              and exists (select 1 from combats c where c.id = cp.combat_id and c.campaign_id = v_campaign)) then
        raise exception 'ligne hors de la campagne' using errcode = '28000';
      end if;
      update combat_participants cp
         set turn_usage = v_usage
       where cp.id = v_id
         and exists (select 1 from combats c where c.id = cp.combat_id and c.campaign_id = v_campaign)
         and (not (v_change ? 'expect_once')
              or (jsonb_typeof(cp.turn_usage -> 'once') = 'object' and (cp.turn_usage -> 'once') ? (v_change ->> 'expect_once')));
      if v_change ? 'expect_once' then
        get diagnostics v_lignes = row_count;
        if v_lignes = 0 then
          raise exception 'offre déjà prise' using errcode = 'CD409';
        end if;
      end if;
    elsif v_change ->> 'kind' = 'save_request' then
      -- V3.1-200 : `request` = { combat_id, target_id, label, ability, dc, effect, origin_roll_id }, rien d'autre.
      -- `id` est l'identifiant de la NOUVELLE demande, tiré par le serveur.
      v_req := v_change -> 'request';
      if v_req is null or jsonb_typeof(v_req) <> 'object'
         or exists (select 1 from jsonb_object_keys(v_req) k where k not in ('combat_id', 'target_id', 'label', 'ability', 'dc', 'effect', 'origin_roll_id'))
         or jsonb_typeof(v_req -> 'label') <> 'string' or length(v_req ->> 'label') not between 1 and 300
         or (v_req ->> 'ability') not in ('str', 'dex', 'con', 'int', 'wis', 'cha')
         or jsonb_typeof(v_req -> 'dc') <> 'number' or (v_req ->> 'dc')::int not between 1 and 40
         or jsonb_typeof(v_req -> 'effect') <> 'object' or length((v_req -> 'effect')::text) > 4000
         or jsonb_typeof(v_req -> 'origin_roll_id') not in ('string', 'null') then
        raise exception 'demande de sauvegarde invalide' using errcode = '22023';
      end if;
      insert into save_requests (id, campaign_id, combat_id, origin_roll_id, author_user_id, target_kind, target_id, target_entity_id, target_user_id, label, ability, dc, effect)
      select v_id, v_campaign, c.id,
             -- le jet d'origine : seulement un événement d'une session de CETTE campagne, sinon rien.
             (select se.id from session_events se join sessions s on s.id = se.session_id
               where se.id = (v_req ->> 'origin_roll_id')::uuid and s.campaign_id = v_campaign),
             auth.uid(), 'participant', cp.id, cp.entity_id,
             (select cc.user_id from campaign_characters cc
               where cc.campaign_id = v_campaign and cc.entity_id = cp.entity_id and cc.is_pc limit 1),
             v_req ->> 'label', v_req ->> 'ability', (v_req ->> 'dc')::int, v_req -> 'effect'
        from combat_participants cp join combats c on c.id = cp.combat_id
       where cp.id = (v_req ->> 'target_id')::uuid
         and c.id = (v_req ->> 'combat_id')::uuid
         and c.campaign_id = v_campaign
         and auth.uid() is not null;
    elsif v_change ->> 'kind' = 'perception' then
      -- V3.1-181 (ADR 0078) : le masquage recalculé par le serveur (drapeau d'accès) et le total de
      -- Discrétion d'un Caché. `perception` = { hidden_from_players?: booléen, stealth_total?: entier ou null }, rien d'autre.
      v_per := v_change -> 'perception';
      if v_per is null or jsonb_typeof(v_per) <> 'object'
         or exists (select 1 from jsonb_object_keys(v_per) k where k not in ('hidden_from_players', 'stealth_total'))
         or (v_per ? 'hidden_from_players' and jsonb_typeof(v_per -> 'hidden_from_players') <> 'boolean')
         or (v_per ? 'stealth_total' and jsonb_typeof(v_per -> 'stealth_total') not in ('number', 'null'))
         or (jsonb_typeof(v_per -> 'stealth_total') = 'number' and (v_per ->> 'stealth_total')::int not between -10 and 60) then
        raise exception 'perception invalide' using errcode = '22023';
      end if;
      update combat_participants cp
         set hidden_from_players = case when v_per ? 'hidden_from_players' then (v_per ->> 'hidden_from_players')::boolean else cp.hidden_from_players end,
             stealth_total       = case when v_per ? 'stealth_total' then (v_per ->> 'stealth_total')::int else cp.stealth_total end
       where cp.id = v_id
         and exists (select 1 from combats c where c.id = cp.combat_id and c.campaign_id = v_campaign);
    elsif v_change ->> 'kind' = 'summon' then
      -- V3.1-183 (ADR 0078) : une créature invoquée, ajoutée au combat. `id` : la nouvelle ligne (tirée par le serveur).
      -- `summon` = { summoner_id, rule_key, label, ac, hp_max, source_rule_key }, rien d'autre. La base ne croit
      -- pas le reste sur parole : celle qui invoque est un participant d'un combat de la campagne nommée, et c'est
      -- le PJ de l'appelant ; la créature est alliée, pilotée par l'appelant, au même combat.
      v_sum := v_change -> 'summon';
      if v_sum is null or jsonb_typeof(v_sum) <> 'object'
         or exists (select 1 from jsonb_object_keys(v_sum) k where k not in ('summoner_id', 'rule_key', 'label', 'ac', 'hp_max', 'source_rule_key'))
         or jsonb_typeof(v_sum -> 'rule_key') <> 'string' or length(v_sum ->> 'rule_key') not between 1 and 200
         or jsonb_typeof(v_sum -> 'label') <> 'string' or length(v_sum ->> 'label') not between 1 and 200
         or jsonb_typeof(v_sum -> 'ac') not in ('number', 'null') or jsonb_typeof(v_sum -> 'hp_max') not in ('number', 'null')
         or coalesce((v_sum ->> 'hp_max')::int, 1) not between 1 and 2000 or coalesce((v_sum ->> 'ac')::int, 10) not between 0 and 40
         or jsonb_typeof(v_sum -> 'source_rule_key') not in ('string', 'null') or length(coalesce(v_sum ->> 'source_rule_key', 'x')) > 200 then
        raise exception 'invocation invalide' using errcode = '22023';
      end if;
      insert into combat_participants (id, combat_id, source_kind, entity_id, rule_key, label, ac, hp_max, hp_current, is_ally, display_order, summoned_by, controlled_by, source_rule_key, pos_x, pos_y)
      select v_id, s.combat_id, 'statblock', null, v_sum ->> 'rule_key', v_sum ->> 'label', (v_sum ->> 'ac')::int, (v_sum ->> 'hp_max')::int, (v_sum ->> 'hp_max')::int,
             true, s.display_order + 0.5, s.id, auth.uid(), v_sum ->> 'source_rule_key', s.pos_x, s.pos_y
        from combat_participants s join combats c on c.id = s.combat_id
       where s.id = (v_sum ->> 'summoner_id')::uuid
         and c.campaign_id = v_campaign
         and auth.uid() is not null
         and exists (select 1 from campaign_characters cc
                      where cc.campaign_id = v_campaign and cc.entity_id = s.entity_id and cc.user_id = auth.uid() and cc.is_pc);
    elsif v_change ->> 'kind' = 'unsummon' then
      -- V3.1-183 : la fin de l'effet retire la créature ; seulement une créature invoquée, pilotée par l'appelant.
      delete from combat_participants cp
       where cp.id = v_id and cp.summoned_by is not null and cp.controlled_by = auth.uid()
         and exists (select 1 from combats c where c.id = cp.combat_id and c.campaign_id = v_campaign);
    elsif v_change ->> 'kind' = 'form' then
      -- V3.1-183 : la forme portée (Forme sauvage, Métamorphose) ; `form` = { rule_key, mode, label, source_rule_key? } ou null.
      v_form := v_change -> 'form';
      if v_form is null
         or (jsonb_typeof(v_form) = 'object' and (
               exists (select 1 from jsonb_object_keys(v_form) k where k not in ('rule_key', 'mode', 'label', 'source_rule_key'))
               or (v_form ->> 'mode') not in ('overlay', 'replace')
               or jsonb_typeof(v_form -> 'rule_key') <> 'string' or jsonb_typeof(v_form -> 'label') <> 'string'))
         or jsonb_typeof(v_form) not in ('object', 'null') then
        raise exception 'forme invalide' using errcode = '22023';
      end if;
      update combat_participants cp
         set form = case when jsonb_typeof(v_form) = 'null' then null else v_form end
       where cp.id = v_id
         and exists (select 1 from combats c where c.id = cp.combat_id and c.campaign_id = v_campaign);
    elsif v_change ->> 'kind' = 'position' then
      -- V4-172 : la place d'une créature alliée emportée par le moine (Porté par le vent). `position` = { x, y }, rien d'autre.
      v_pos := v_change -> 'position';
      if v_pos is null or jsonb_typeof(v_pos) <> 'object'
         or exists (select 1 from jsonb_object_keys(v_pos) k where k not in ('x', 'y'))
         or jsonb_typeof(v_pos -> 'x') <> 'number' or jsonb_typeof(v_pos -> 'y') <> 'number'
         or (v_pos ->> 'x')::numeric not between -1000 and 1000 or (v_pos ->> 'y')::numeric not between -1000 and 1000 then
        raise exception 'position invalide' using errcode = '22023';
      end if;
      update combat_participants cp
         set pos_x = (v_pos ->> 'x')::numeric,
             pos_y = (v_pos ->> 'y')::numeric
       where cp.id = v_id
         and exists (select 1 from combats c where c.id = cp.combat_id and c.campaign_id = v_campaign)
         and (cp.is_ally or exists (select 1 from campaign_characters cc
                                     where cc.campaign_id = v_campaign and cc.entity_id = cp.entity_id and cc.is_pc));
    elsif v_change ->> 'kind' = 'initiative' then
      -- V4-191 : l'échange d'Initiative de Vigilant. `initiative` = un entier de −10 à 60, seulement dans la fenêtre de l'échange.
      if jsonb_typeof(v_change -> 'initiative') <> 'number'
         or (v_change ->> 'initiative')::numeric <> floor((v_change ->> 'initiative')::numeric)
         or (v_change ->> 'initiative')::int not between -10 and 60 then
        raise exception 'initiative invalide' using errcode = '22023';
      end if;
      update combat_participants cp
         set initiative = (v_change ->> 'initiative')::int
       where cp.id = v_id
         and exists (select 1 from combats c
                      where c.id = cp.combat_id and c.campaign_id = v_campaign
                        and (c.status in ('draft', 'rolling') or (c.status = 'running' and c.round <= 1 and c.turn_index = 0)));
    else
      raise exception 'genre de changement inconnu' using errcode = '22023';
    end if;

    get diagnostics v_lignes = row_count;
    if v_lignes <> 1 then
      raise exception 'ligne hors de la campagne' using errcode = '28000';
    end if;
  end loop;

  delete from app_private.engine_change_nonces where seen_at < now() - interval '1 hour';
end;
$$;

revoke execute on function public.apply_engine_change(text, text) from public, anon;
grant execute on function public.apply_engine_change(text, text) to authenticated;
