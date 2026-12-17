-- V4-95 (« Compléter d'abord » de l'auteur, 17 décembre 2026) — l'objet
-- magique qu'un personnage n'a pas encore identifié.
--
-- La ligne du sac (bloc `inventory`) se lit par qui lit la fiche : elle ne
-- porte plus que ce qu'on voit de l'objet (« Fiole au contenu inconnu »,
-- « Épée longue ») et `identified: false`. Sa vraie identité (la fiche
-- magique, le sort inscrit, la référence) vit ici, et seul le MJ du monde la
-- lit et l'écrit.
--
-- Pour l'apprendre, la personne qui joue passe par `reveal_inventory_item` :
-- la fonction remet l'identité dans la ligne du sac et efface le secret, d'un
-- seul geste. Le serveur ne l'appelle qu'après avoir vérifié la règle (Repos
-- court passé à l'étudier, sort Identification, gorgée d'une potion, objet
-- qu'on enfile ou auquel on se lie). Un appel direct révèle l'objet dans le
-- sac, sous les yeux du MJ : on ne peut pas lire le secret sans le dévoiler.
--
-- Une ligne par objet inconnu, effacée avec la fiche.

create table inventory_item_secrets (
  entity_id   uuid not null references entities(id) on delete cascade,
  item_id     text not null check (char_length(item_id) between 1 and 120),
  secret      jsonb not null check (jsonb_typeof(secret) = 'object'),
  updated_at  timestamptz not null default now(),
  primary key (entity_id, item_id)
);

alter table inventory_item_secrets enable row level security;

create policy inventory_item_secrets_gm on inventory_item_secrets for all
  using (app.is_world_admin(app.entity_world_id(entity_id)))
  with check (app.is_world_admin(app.entity_world_id(entity_id)));

comment on table inventory_item_secrets is 'V4-95 : la vraie identité (ref, magic, spell, label) d''un objet du sac pas encore identifié. Secret du MJ ; la ligne du sac ne porte que ce qu''on en voit.';

-- Révèle l'objet `p_item_id` du bloc `p_block_id` : sa ligne reprend son
-- identité (et perd `identified`), la version du bloc monte, le secret
-- s'efface. Rend la ligne révélée, ou null (pas de secret, ou bloc inconnu).
create or replace function public.reveal_inventory_item(p_block_id uuid, p_item_id text)
returns jsonb
language plpgsql security definer set search_path = public, app as $$
declare
  v_block blocks%rowtype;
  v_secret jsonb;
  v_items jsonb;
  v_ligne jsonb := null;
  v_out jsonb := '[]'::jsonb;
  v_item jsonb;
begin
  select * into v_block from blocks where id = p_block_id and block_type = 'inventory' for update;
  if not found then
    return null;
  end if;
  if not app.can_edit_entity(v_block.entity_id) then
    raise exception 'reveal_inventory_item: accès refusé' using errcode = '42501';
  end if;
  select secret into v_secret from inventory_item_secrets where entity_id = v_block.entity_id and item_id = p_item_id;
  if v_secret is null then
    return null;
  end if;
  v_items := coalesce(v_block.data -> 'items', '[]'::jsonb);
  for v_item in select value from jsonb_array_elements(v_items) loop
    if v_item ->> 'id' = p_item_id then
      -- Ce qu'on voyait (référence de base ou apparence) laisse place à l'identité.
      v_ligne := (v_item - 'identified' - 'ref' - 'label') || v_secret;
      v_out := v_out || jsonb_build_array(v_ligne);
    else
      v_out := v_out || jsonb_build_array(v_item);
    end if;
  end loop;
  if v_ligne is null then
    return null;
  end if;
  update blocks set data = jsonb_set(v_block.data, '{items}', v_out), version = v_block.version + 1 where id = p_block_id;
  delete from inventory_item_secrets where entity_id = v_block.entity_id and item_id = p_item_id;
  return v_ligne;
end;
$$;

revoke all on function public.reveal_inventory_item(uuid, text) from public;
grant execute on function public.reveal_inventory_item(uuid, text) to authenticated;
