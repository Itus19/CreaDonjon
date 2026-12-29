-- ADR 0194 : le wiki d'un monde dont le ruleset est `personal_reference` peut
-- être partagé (décision de l'auteur, 29 décembre 2026). Seul un lien
-- `public_only` passe : le wiki public n'envoie aucune carte de règle quand la
-- chaîne du monde contient un ruleset personnel (`resolveRuleRefPreviews`,
-- audience `public`). Tout autre `scope` reste refusé, comme depuis
-- 20260817130001.
create or replace function app.forbid_share_personal_ruleset()
returns trigger language plpgsql security definer set search_path = public, app as $$
declare
  world_origin text;
  campaign_origin text;
begin
  if new.scope = 'public_only' then
    return new;
  end if;

  select r.content_origin into world_origin
    from worlds w join rulesets r on r.id = w.default_ruleset_id
   where w.id = new.world_id;

  if world_origin = 'personal_reference' then
    raise exception 'Un monde utilisant un ruleset de reference personnelle ne peut pas etre partage';
  end if;

  if new.campaign_id is not null then
    select r.content_origin into campaign_origin
      from campaigns c join rulesets r on r.id = c.ruleset_id
     where c.id = new.campaign_id;

    if campaign_origin = 'personal_reference' then
      raise exception 'Une campagne fondee sur un ruleset de reference personnelle ne peut pas etre partagee';
    end if;
  end if;

  return new;
end;
$$;
