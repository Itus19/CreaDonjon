-- V3.2-32 (specs/vie-du-monde.md §5.1, §11, ADR 0115) — L'agenda : les
-- exceptions datées qui écrasent la routine d'une personne, dans UNE partie.
--
-- Qui : une entité du wiki, ou la graine d'une personne calculée (pas encore
-- ancrée), jamais les deux. Quoi : un rendez-vous dans un lieu (`agenda`), ou
-- un état qui empêche la routine (`prison`, `injured`, `fled`). Quand : en
-- heures absolues de l'horloge de la partie (jour × 24 + heure), fin exclue ;
-- un état sans fin vaut jusqu'à nouvel ordre. Un rendez-vous dure au plus
-- une journée.
--
-- Un secret du MJ : seuls le MJ du monde et le MJ de la partie la lisent et
-- l'écrivent. Ajout et retrait seulement : une ligne passée s'efface.
--
-- `ai_proposals.kind` accepte `set_agenda` : un rendez-vous proposé par la
-- narration y est consigné, appliqué ou refusé (règle absolue 9).

create table life_agenda (
  id               uuid primary key default gen_random_uuid(),
  campaign_id      uuid not null references campaigns(id) on delete cascade,
  who_entity_id    uuid references entities(id) on delete cascade,
  who_seed         bigint check (who_seed between 0 and 4294967295),
  kind             text not null check (kind in ('agenda', 'prison', 'injured', 'fled')),
  place_entity_id  uuid references entities(id) on delete cascade,
  starts_at        integer not null check (starts_at >= 0),
  ends_at          integer,
  reason           text not null check (char_length(reason) between 1 and 200),
  source           text not null check (source in ('ai', 'gm', 'event')),
  proposal_id      uuid references ai_proposals(id) on delete set null,
  created_at       timestamptz not null default now(),
  check ((who_entity_id is null) <> (who_seed is null)),
  check (ends_at is null or ends_at > starts_at),
  check (kind <> 'agenda' or (place_entity_id is not null and ends_at is not null and ends_at - starts_at <= 24))
);

create index life_agenda_campaign_idx on life_agenda (campaign_id, ends_at);
create index life_agenda_who_idx on life_agenda (who_entity_id) where who_entity_id is not null;
create index life_agenda_place_idx on life_agenda (place_entity_id) where place_entity_id is not null;
create index life_agenda_proposal_idx on life_agenda (proposal_id) where proposal_id is not null;

alter table life_agenda enable row level security;

create policy life_agenda_select on life_agenda for select
  using (app.is_world_admin(app.campaign_world_id(campaign_id)) or app.campaign_role(campaign_id) = 'gm');
create policy life_agenda_insert on life_agenda for insert
  with check (app.is_world_admin(app.campaign_world_id(campaign_id)) or app.campaign_role(campaign_id) = 'gm');
create policy life_agenda_delete on life_agenda for delete
  using (app.is_world_admin(app.campaign_world_id(campaign_id)) or app.campaign_role(campaign_id) = 'gm');

comment on table life_agenda is 'V3.2-32 : rendez-vous et états datés qui écrasent la routine d''une personne (entité ou graine), dans une partie. Secret du MJ.';

alter table ai_proposals drop constraint if exists ai_proposals_kind_check;
alter table ai_proposals add constraint ai_proposals_kind_check check (kind in
  ('create_entity','update_entity','create_block','update_block',
   'create_relation','set_discovery','update_mechanical','set_agenda'));
