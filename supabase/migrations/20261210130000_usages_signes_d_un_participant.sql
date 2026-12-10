-- V4-127 : la joueuse répond elle-même au Contresort qu'on lui offre contre le sort d'un monstre.
-- Si le sort passe, il part à ce moment-là, au nom de la joueuse : le moteur écrit les usages du
-- monstre (`resources_used`) et sa concentration. Le changement signé d'`apply_engine_change` ne
-- porte ni l'un ni l'autre ; cette fonction, à part, ne fait que ça, avec la même demande signée
-- (ADR 0041) : clé active, HMAC, 60 secondes, nonce servi une fois, ligne d'un combat de la campagne.
-- Aucune table, aucune politique RLS ne change.

create function public.engine_set_participant_usage(p_payload text, p_signature text)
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
  v_id       uuid;
  v_used     jsonb;
  v_conc     jsonb;
begin
  if p_payload is null or p_signature is null or length(p_payload) > 4000 then
    raise exception 'changement du moteur invalide' using errcode = '22023';
  end if;
  v_payload := p_payload::jsonb;
  if jsonb_typeof(v_payload) <> 'object'
     or exists (select 1 from jsonb_object_keys(v_payload) k where k not in ('key_id', 'nonce', 'issued_at', 'campaign_id', 'participant_id', 'resources_used', 'concentration')) then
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
  v_id := (v_payload ->> 'participant_id')::uuid;
  v_used := v_payload -> 'resources_used';
  v_conc := v_payload -> 'concentration';
  -- Des usages : un objet de nombres entiers positifs ; une concentration : un objet ou rien.
  if v_used is not null and (jsonb_typeof(v_used) <> 'object'
     or exists (select 1 from jsonb_each(v_used) e where jsonb_typeof(e.value) <> 'number' or (e.value)::numeric < 0 or (e.value)::numeric <> trunc((e.value)::numeric))) then
    raise exception 'changement du moteur invalide' using errcode = '22023';
  end if;
  if v_conc is not null and jsonb_typeof(v_conc) not in ('object', 'null') then
    raise exception 'changement du moteur invalide' using errcode = '22023';
  end if;

  update combat_participants cp
     set resources_used = coalesce(v_used, cp.resources_used),
         concentration  = case when v_payload ? 'concentration' then nullif(v_conc, 'null'::jsonb) else cp.concentration end
    from combats c
   where cp.id = v_id and c.id = cp.combat_id and c.campaign_id = v_campaign;
  if not found then
    raise exception 'participant hors de la campagne' using errcode = '28000';
  end if;
end;
$$;

revoke execute on function public.engine_set_participant_usage(text, text) from public, anon;
grant execute on function public.engine_set_participant_usage(text, text) to authenticated;
