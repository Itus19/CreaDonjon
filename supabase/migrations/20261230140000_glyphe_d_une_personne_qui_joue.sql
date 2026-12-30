-- V4-195 (Glyphe de garde) — le glyphe tracé par une personne qui joue à la table.
--
-- Le bloc « Pièges » d'un lieu est réservé au MJ (visibilité `gm`, écriture du MJ) : une personne qui joue ne peut
-- ni le lire ni l'écrire. Quand elle lance Glyphe de garde, le moteur (TypeScript) calcule le piège posé par le sort
-- (le DD de ses sorts, le type et les dés, ou le sort rangé) et le signe ; cette fonction l'ajoute au bloc du lieu,
-- ou crée le bloc s'il n'existe pas encore. Elle n'ajoute qu'un piège posé par un sort (`sort` présent), jamais un
-- piège du MJ, et ne remplace rien. La personne qui joue ne lit pas le bloc : la fonction donne elle-même au piège
-- le premier identifiant libre (`<clé>-<n>`, comme `poserLePiegeDuSort`). Le lanceur connaît son glyphe : ses
-- facettes de détection (`trap:<id>--<détection>`) lui sont révélées.
--
-- Rend l'identifiant donné au piège. Coût (QUOTAS) : un appel, une lecture du bloc et une écriture, une écriture
-- de facette par détection.

create function public.engine_place_spell_trap(p_payload text, p_signature text)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_payload   jsonb;
  v_secret    bytea;
  v_issued    timestamptz;
  v_campaign  uuid;
  v_world     uuid;
  v_location  uuid;
  v_user      uuid;
  v_block     uuid;
  v_traps     jsonb;
  v_cle       text;
  v_n         int := 1;
  v_trap      jsonb;
  v_trap_id   text;
  v_facets    jsonb;
  v_display   jsonb;
begin
  if p_payload is null or p_signature is null or length(p_payload) > 20000 then
    raise exception 'changement du moteur invalide' using errcode = '22023';
  end if;
  v_payload := p_payload::jsonb;
  if coalesce(jsonb_typeof(v_payload), '') <> 'object'
     or exists (select 1 from jsonb_object_keys(v_payload) k
                 where k not in ('key_id', 'nonce', 'issued_at', 'campaign_id', 'location_id', 'user_id', 'trap', 'detections', 'display')) then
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
  v_location := (v_payload ->> 'location_id')::uuid;
  v_user := (v_payload ->> 'user_id')::uuid;
  v_trap := v_payload -> 'trap';
  v_facets := coalesce(v_payload -> 'detections', '[]'::jsonb);
  v_display := v_payload -> 'display';
  -- Seulement un piège posé par un sort (ses chiffres viennent du lanceur), jamais un piège du MJ.
  v_cle := v_trap ->> 'cle';
  if coalesce(jsonb_typeof(v_trap), '') <> 'object' or v_cle is null or v_cle !~ '^[a-z0-9-]{1,40}$' or coalesce(jsonb_typeof(v_trap -> 'sort'), '') <> 'object'
     or jsonb_typeof(v_facets) <> 'array' or jsonb_array_length(v_facets) > 10
     or exists (select 1 from jsonb_array_elements(v_facets) f where jsonb_typeof(f) <> 'string' or (f #>> '{}') !~ '^[a-z0-9_-]{1,20}$')
     or coalesce(jsonb_typeof(v_display), '') <> 'object' then
    raise exception 'changement du moteur invalide' using errcode = '22023';
  end if;
  -- Qui pose le glyphe : l'utilisateur qui appelle, membre du monde de la campagne.
  if v_user is null or v_user <> auth.uid() then
    raise exception 'lanceur hors de la demande' using errcode = '28000';
  end if;

  select ca.world_id into v_world from campaigns ca where ca.id = v_campaign;
  if v_world is null or not exists (select 1 from entities e where e.id = v_location and e.world_id = v_world) then
    raise exception 'lieu hors de la campagne' using errcode = '28000';
  end if;
  if not app.is_world_member(v_world) then
    raise exception 'lanceur hors du monde' using errcode = '28000';
  end if;

  select b.id, b.data -> 'traps' into v_block, v_traps
    from blocks b
   where b.entity_id = v_location and b.block_type = 'traps'
   order by b.display_order
   limit 1
   for update of b;
  v_traps := coalesce(v_traps, '[]'::jsonb);
  if jsonb_typeof(v_traps) <> 'array' or jsonb_array_length(v_traps) >= 40 then
    raise exception 'bloc des pièges plein' using errcode = '22023';
  end if;
  -- Le premier identifiant libre, `<clé>-<n>` (40 caractères au plus).
  while exists (select 1 from jsonb_array_elements(v_traps) t where t ->> 'id' = left(v_cle || '-' || v_n, 40)) loop
    v_n := v_n + 1;
  end loop;
  v_trap_id := left(v_cle || '-' || v_n, 40);
  v_trap := jsonb_set(v_trap, '{id}', to_jsonb(v_trap_id));

  if v_block is null then
    insert into blocks (entity_id, block_type, data, display, display_order, visibility_level, created_by)
    values (
      v_location, 'traps', jsonb_build_object('__v', 1, 'traps', jsonb_build_array(v_trap)), v_display,
      coalesce((select max(display_order) from blocks where entity_id = v_location), 0) + 1000, 'gm', v_user
    );
  else
    update blocks
       set data = jsonb_set(data, '{traps}', v_traps || jsonb_build_array(v_trap)),
           version = version + 1
     where id = v_block;
  end if;

  insert into entity_facet_discoveries (campaign_id, entity_id, user_id, facet)
  select v_campaign, v_location, v_user, 'trap:' || v_trap_id || '--' || (f #>> '{}') from jsonb_array_elements(v_facets) f
  on conflict do nothing;
  return v_trap_id;
end;
$$;

revoke execute on function public.engine_place_spell_trap(text, text) from public, anon;
grant execute on function public.engine_place_spell_trap(text, text) to authenticated;
