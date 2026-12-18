-- V4-96 (esquisse C) : un piège posé sur le plan joue quand un jeton entre sur ses cases, même
-- quand l'écran du MJ est fermé (choix de l'auteur, 17 décembre 2026). Le pas d'une joueuse passe
-- par le serveur avec ses droits : la RLS lui cache le bloc « Pièges » (réservé au MJ) et lui refuse
-- l'écriture de ce bloc et des obstacles du combat. Même demande signée que `engine_read_combat`
-- (ADR 0041, ADR 0069) : le moteur lit et écrit, rien n'est rendu au client de la joueuse.
--
-- 1. `engine_read_combat_traps` : les blocs « Pièges » du monde de la campagne qui portent un
--    piège posé sur le plan de ce combat (`data.traps[].plan.combatId`).
-- 2. `engine_spring_trap` : le piège qui a joué. Le moteur (TypeScript) calcule tout : l'état
--    d'après du piège, et les obstacles du combat avec ses cases (sorte `trap`, vues de la table).
--    La base remplace ce piège dans son bloc (même identifiant, version vérifiée), écrit la
--    facette « il a joué » pour toute la table, et les obstacles de ce combat. Rien d'autre.
-- Aucune table, aucune politique RLS ne change.

create function public.engine_read_combat_traps(p_payload text, p_signature text)
returns table (block_id uuid, entity_id uuid, version int, data jsonb)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_payload  jsonb;
  v_secret   bytea;
  v_issued   timestamptz;
  v_combat   uuid;
  v_campaign uuid;
  v_world    uuid;
begin
  if p_payload is null or p_signature is null or length(p_payload) > 2000 then
    raise exception 'lecture du moteur invalide' using errcode = '22023';
  end if;
  v_payload := p_payload::jsonb;
  if jsonb_typeof(v_payload) <> 'object'
     or exists (select 1 from jsonb_object_keys(v_payload) k where k not in ('key_id', 'nonce', 'issued_at', 'campaign_id', 'combat_id')) then
    raise exception 'lecture du moteur invalide' using errcode = '22023';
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
    raise exception 'demande périmée' using errcode = '28000';
  end if;

  insert into app_private.engine_change_nonces (nonce) values ((v_payload ->> 'nonce')::uuid)
  on conflict (nonce) do nothing;
  if not found then
    raise exception 'demande déjà servie' using errcode = '28000';
  end if;

  v_combat := (v_payload ->> 'combat_id')::uuid;
  v_campaign := (v_payload ->> 'campaign_id')::uuid;
  select ca.world_id into v_world
    from combats c join campaigns ca on ca.id = c.campaign_id
   where c.id = v_combat and c.campaign_id = v_campaign;
  if v_world is null then
    raise exception 'combat hors de la campagne' using errcode = '28000';
  end if;

  return query
    select b.id, b.entity_id, b.version, b.data
      from blocks b
      join entities e on e.id = b.entity_id
     where b.block_type = 'traps'
       and e.world_id = v_world
       and e.deleted_at is null
       and exists (
         select 1 from jsonb_array_elements(coalesce(b.data -> 'traps', '[]'::jsonb)) t
          where t -> 'plan' ->> 'combatId' = v_combat::text
       );
end;
$$;

revoke execute on function public.engine_read_combat_traps(text, text) from public, anon;
grant execute on function public.engine_read_combat_traps(text, text) to authenticated;

create function public.engine_spring_trap(p_payload text, p_signature text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_payload   jsonb;
  v_secret    bytea;
  v_issued    timestamptz;
  v_combat    uuid;
  v_campaign  uuid;
  v_world     uuid;
  v_block     uuid;
  v_entity    uuid;
  v_trap      jsonb;
  v_trap_id   text;
  v_traps     jsonb;
  v_obstacles jsonb;
begin
  if p_payload is null or p_signature is null or length(p_payload) > 100000 then
    raise exception 'changement du moteur invalide' using errcode = '22023';
  end if;
  v_payload := p_payload::jsonb;
  if jsonb_typeof(v_payload) <> 'object'
     or exists (select 1 from jsonb_object_keys(v_payload) k
                 where k not in ('key_id', 'nonce', 'issued_at', 'campaign_id', 'combat_id', 'block_id', 'expected_version', 'trap', 'obstacles')) then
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

  v_combat := (v_payload ->> 'combat_id')::uuid;
  v_campaign := (v_payload ->> 'campaign_id')::uuid;
  v_block := (v_payload ->> 'block_id')::uuid;
  v_trap := v_payload -> 'trap';
  v_trap_id := v_trap ->> 'id';
  v_obstacles := v_payload -> 'obstacles';
  if jsonb_typeof(v_trap) <> 'object' or v_trap_id is null or jsonb_typeof(v_obstacles) <> 'array' or jsonb_array_length(v_obstacles) > 2000 then
    raise exception 'changement du moteur invalide' using errcode = '22023';
  end if;

  select ca.world_id into v_world
    from combats c join campaigns ca on ca.id = c.campaign_id
   where c.id = v_combat and c.campaign_id = v_campaign;
  if v_world is null then
    raise exception 'combat hors de la campagne' using errcode = '28000';
  end if;

  -- Le bloc : un bloc « Pièges » du monde de la campagne, qui porte déjà ce piège sur ce combat.
  select b.entity_id, b.data -> 'traps' into v_entity, v_traps
    from blocks b join entities e on e.id = b.entity_id
   where b.id = v_block and b.block_type = 'traps' and e.world_id = v_world
     and b.version = (v_payload ->> 'expected_version')::int
   for update of b;
  if v_entity is null then
    raise exception 'bloc des pièges introuvable ou modifié entre-temps' using errcode = '40001';
  end if;
  if not exists (select 1 from jsonb_array_elements(v_traps) t where t ->> 'id' = v_trap_id and t -> 'plan' ->> 'combatId' = v_combat::text) then
    raise exception 'piège hors de ce combat' using errcode = '28000';
  end if;

  update blocks
     set data = jsonb_set(data, '{traps}', (
           select jsonb_agg(case when t ->> 'id' = v_trap_id then v_trap else t end order by n)
             from jsonb_array_elements(v_traps) with ordinality as x(t, n))),
         version = version + 1
   where id = v_block;

  insert into entity_facet_discoveries (campaign_id, entity_id, user_id, facet)
  values (v_campaign, v_entity, null, 'trap:' || v_trap_id || '--declenche')
  on conflict do nothing;

  update combats set obstacles = v_obstacles where id = v_combat;
end;
$$;

revoke execute on function public.engine_spring_trap(text, text) from public, anon;
grant execute on function public.engine_spring_trap(text, text) to authenticated;
