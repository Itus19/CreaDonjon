-- V3.2-170 (ADR 0136, specs/reputation.md §8) — Le surnom qu'une ville donne
-- au personnage joué (« le Boucher du Gué »).
--
-- Un par ville et par personnage dans UNE partie, justifié par un haut fait
-- que la ville raconte (`deed_id`) : la narration le propose, le moteur le
-- juge (règle 9). Le reste (la rue, l'humeur de la ville) se recalcule.
--
-- Secret du MJ comme `pc_deeds` : la personne qui joue le lit par la facette
-- `title:<id>` de la ville, une fois que son personnage l'a entendu.
-- Ajout et retrait seulement : effacer le haut fait efface le surnom.
--
-- `ai_proposals.kind` gagne `set_title`.

create table pc_titles (
  id                   uuid primary key default gen_random_uuid(),
  campaign_id          uuid not null references campaigns(id) on delete cascade,
  subject_entity_id    uuid not null references entities(id) on delete cascade,
  city_entity_id       uuid not null references entities(id) on delete cascade,
  title                text not null check (char_length(title) between 3 and 60),
  deed_id              uuid not null references pc_deeds(id) on delete cascade,
  source_event_id      uuid references session_events(id) on delete set null,
  proposal_id          uuid references ai_proposals(id) on delete set null,
  created_at           timestamptz not null default now(),
  unique (campaign_id, subject_entity_id, city_entity_id)
);

create index pc_titles_event_idx on pc_titles (source_event_id) where source_event_id is not null;

alter table pc_titles enable row level security;

create policy pc_titles_select on pc_titles for select
  using (app.is_world_admin(app.campaign_world_id(campaign_id)) or app.campaign_role(campaign_id) = 'gm');
create policy pc_titles_insert on pc_titles for insert
  with check (app.is_world_admin(app.campaign_world_id(campaign_id)) or app.campaign_role(campaign_id) = 'gm');
create policy pc_titles_delete on pc_titles for delete
  using (app.is_world_admin(app.campaign_world_id(campaign_id)) or app.campaign_role(campaign_id) = 'gm');

comment on table pc_titles is 'ADR 0136 : le surnom qu''une ville donne au personnage joué, justifié par un haut fait. Secret du MJ ; lu par la facette title:<id> de la ville.';

alter table ai_proposals drop constraint if exists ai_proposals_kind_check;
alter table ai_proposals add constraint ai_proposals_kind_check check (kind in
  ('create_entity','update_entity','create_block','update_block',
   'create_relation','set_discovery','update_mechanical','set_agenda',
   'set_attitude','set_deed','set_title'));
