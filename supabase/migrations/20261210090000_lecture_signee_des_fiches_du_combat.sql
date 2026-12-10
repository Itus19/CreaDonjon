-- V4-128 : le moteur lit les blocs de stats des participants d'un combat au nom d'une joueuse.
-- Quand une joueuse lance un sort, le serveur agit avec ses droits : la RLS lui cache le bloc de stats
-- d'un PNJ du wiki réservé au MJ, et Contresort de ce PNJ n'était pas repéré (V4-109). Même demande
-- signée que `engine_read_combat` (ADR 0041) : le moteur lit, rien n'est rendu au client de la joueuse.
-- Seuls les blocs `statblock` des entités qui sont participants de ce combat.

create function public.engine_read_combat_statblocks(p_payload text, p_signature text)
returns table (entity_id uuid, data jsonb)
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
  if not exists (select 1 from combats c where c.id = v_combat and c.campaign_id = v_campaign) then
    raise exception 'combat hors de la campagne' using errcode = '28000';
  end if;

  return query
    select b.entity_id, b.data
      from blocks b
     where b.block_type = 'statblock'
       and b.entity_id in (select cp.entity_id from combat_participants cp where cp.combat_id = v_combat and cp.entity_id is not null);
end;
$$;

revoke execute on function public.engine_read_combat_statblocks(text, text) from public, anon;
grant execute on function public.engine_read_combat_statblocks(text, text) to authenticated;
