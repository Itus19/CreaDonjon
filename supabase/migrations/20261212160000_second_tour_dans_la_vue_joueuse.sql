-- V4-126 : les Réflexes de voleur dans la vue filtrée des joueuses (esquisse A).
-- Au round 1, l'ordre du tour des joueuses montre une seconde ligne « 2e tour » au rang d'Initiative moins 10.
-- Ce qu'il faut pour la placer vit dans `turn_usage.once` de l'allié : le décalage noté au début du combat
-- (`thief-thiefs-reflexes:offset`) et la marque du second tour ouvert (`thief-thiefs-reflexes:second_turn`,
-- « round|rang »). La vue les rend pour un allié seulement ; jamais pour un adversaire. Le type de retour change :
-- la fonction est supprimée puis recréée, avec ses droits. Aucune table ne change.

drop function if exists public.combat_player_view(uuid);

create function public.combat_player_view(p_combat uuid)
returns table (
  id uuid,
  label text,
  initiative int,
  display_order numeric,
  side text,
  entity_id uuid,
  conditions jsonb,
  hp_current int,
  hp_max int,
  temp_hp int,
  wound text,
  budget jsonb,
  pos_x numeric,
  pos_y numeric,
  mine boolean,
  form jsonb,
  opportunities jsonb,
  spell_object boolean,
  in_aura_of uuid[],
  reaction_at text,
  second_turn_offset text,
  second_turn text
)
language plpgsql
stable
security definer
set search_path = public, app
set row_security = off
as $$
#variable_conflict use_column
declare
  v_campaign uuid;
begin
  select c.campaign_id into v_campaign from combats c where c.id = p_combat;
  if v_campaign is null or not app.is_world_member(app.campaign_world_id(v_campaign)) then
    raise exception 'combat_player_view : accès refusé' using errcode = '42501';
  end if;

  return query
  with participants as (
    select cp.*,
           (cp.is_ally or exists (
              select 1 from campaign_characters cc
               where cc.campaign_id = v_campaign and cc.entity_id = cp.entity_id and cc.is_pc
           )) as ally,
           -- V3.1-181 : un adversaire que le groupe ne voit pas.
           (cp.hidden_from_players and not (cp.is_ally or exists (
              select 1 from campaign_characters cc
               where cc.campaign_id = v_campaign and cc.entity_id = cp.entity_id and cc.is_pc
           ))) as masque
      from combat_participants cp
     where cp.combat_id = p_combat
  )
  select p.id,
         case when p.masque then 'Quelqu''un' else p.label end,
         p.initiative,
         p.display_order,
         case when p.ally then 'ally' else 'enemy' end,
         case when p.ally then p.entity_id end,
         case when p.masque then '[]'::jsonb else p.conditions end,
         case when p.ally then p.hp_current end,
         case when p.ally then p.hp_max end,
         case when p.ally then p.temp_hp end,
         case
           when p.ally or p.masque then null
           when p.hp_current is null or p.hp_max is null then null
           when p.hp_current >= p.hp_max then 'unhurt'
           when p.hp_current * 2 > p.hp_max then 'hurt'
           when p.hp_current > 0 then 'bloodied'
           else 'down'
         end,
         -- V3.1-166 (ADR 0076) : le budget du tour d'un allié (le tour est public à la table) ; jamais celui d'un adversaire.
         case when p.ally then p.turn_usage -> 'budget' end,
         -- V3.1-169 (ADR 0077) : la position sur le plan ; V3.1-181 : sauf d'un adversaire masqué.
         case when p.masque then null else p.pos_x end,
         case when p.masque then null else p.pos_y end,
         -- V3.1-183 (ADR 0078) : la créature que l'appelant pilote ; la forme portée par un allié.
         p.controlled_by is not distinct from auth.uid() and p.controlled_by is not null,
         case when p.ally then p.form end,
         -- V4-65 (esquisse A) : les attaques d'opportunité offertes à un allié (`turn_usage.once`, clés `opportunite:<ligne>`,
         -- datées du tour) ; V4-109 : ses réactions offertes (clés `reaction:<règle>:<ligne>`). Jamais celles d'un adversaire.
         -- Le serveur ne garde que celles du tour en cours.
         case when p.ally then (
           select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
             from jsonb_each(case when jsonb_typeof(p.turn_usage -> 'once') = 'object' then p.turn_usage -> 'once' else '{}'::jsonb end) e
            where e.key like 'opportunite:%' or e.key like 'reaction:%'
         ) end,
         -- V4-107 : un objet de sort (l'Arme spirituelle) : la ligne qu'un sort pose en se convoquant lui-même.
         -- On ne la vise pas ; la joueuse doit le savoir pour ne pas la proposer comme cible.
         (p.summoned_by is not null and p.rule_key is not null and p.rule_key = p.source_rule_key),
         -- V4-146 (esquisse A) : les porteurs d'aura dans l'aura desquels le MJ a dit cet allié ; jamais pour un adversaire.
         case when p.ally then p.in_aura_of else '{}'::uuid[] end,
         -- V4-163 : le tour (« round:rang ») où la réaction d'un allié a été dépensée ; jamais pour un adversaire.
         case when p.ally then p.turn_usage ->> 'reaction_at' end,
         -- V4-126 : le décalage du second tour (Réflexes de voleur) et sa marque une fois ouvert ; jamais pour un adversaire.
         case when p.ally then p.turn_usage -> 'once' ->> 'thief-thiefs-reflexes:offset' end,
         case when p.ally then p.turn_usage -> 'once' ->> 'thief-thiefs-reflexes:second_turn' end
    from participants p;
end;
$$;

revoke execute on function public.combat_player_view(uuid) from public, anon;
grant execute on function public.combat_player_view(uuid) to authenticated;
