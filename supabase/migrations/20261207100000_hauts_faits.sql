-- V3.2-166 (ADR 0136) — Les hauts faits du personnage joué.
--
-- Un acte notable du personnage dans UNE partie : sa nature (liste fermée,
-- specs/reputation.md §2.1), sa gravité, où et quand, qui l'a vu. Les rumeurs
-- qui en naissent, leur portée, la renommée et le jugement d'une ville ne
-- sont pas stockés : ils se recalculent depuis ces lignes (règle 16).
--
-- Un secret du MJ, comme `npc_knowledge` : seuls le MJ du monde et le MJ de
-- la partie la lisent. Ajout et retrait seulement (« Annuler ce tour »).
--
-- `ai_proposals.kind` gagne `set_deed` : un haut fait proposé par la
-- narration, consigné appliqué ou refusé (règle 9).

create table pc_deeds (
  id                   uuid primary key default gen_random_uuid(),
  campaign_id          uuid not null references campaigns(id) on delete cascade,
  subject_entity_id    uuid not null references entities(id) on delete cascade,
  kind                 text not null check (kind in (
    'meurtre','agression','vol','escroquerie','menace','trahison','profanation',
    'sauvetage','guerison','charite','protection','service_rendu','complot_dejoue',
    'clemence','liberation','monstre_vaincu','victoire','prodige','humiliation')),
  gravity              text not null check (gravity in ('mineur','notable','marquant','legendaire')),
  place_entity_id      uuid references entities(id) on delete set null,
  occurred_hour        integer not null,
  witness_ids          uuid[] not null default '{}',
  anonymous_witnesses  integer not null default 0 check (anonymous_witnesses >= 0),
  victim_entity_id     uuid references entities(id) on delete set null,
  faction_entity_id    uuid references entities(id) on delete set null,
  named                boolean not null default false,
  is_true              boolean not null default true,
  summary              text not null check (char_length(summary) between 1 and 300),
  origin               text not null check (origin in ('engine', 'ai')),
  source_event_id      uuid references session_events(id) on delete set null,
  proposal_id          uuid references ai_proposals(id) on delete set null,
  created_at           timestamptz not null default now()
);

create index pc_deeds_campaign_idx on pc_deeds (campaign_id, subject_entity_id, occurred_hour);
create index pc_deeds_event_idx on pc_deeds (source_event_id) where source_event_id is not null;

alter table pc_deeds enable row level security;

create policy pc_deeds_select on pc_deeds for select
  using (app.is_world_admin(app.campaign_world_id(campaign_id)) or app.campaign_role(campaign_id) = 'gm');
create policy pc_deeds_insert on pc_deeds for insert
  with check (app.is_world_admin(app.campaign_world_id(campaign_id)) or app.campaign_role(campaign_id) = 'gm');
create policy pc_deeds_delete on pc_deeds for delete
  using (app.is_world_admin(app.campaign_world_id(campaign_id)) or app.campaign_role(campaign_id) = 'gm');

comment on table pc_deeds is 'ADR 0136 : les hauts faits du personnage joué (nature, gravité, lieu, heure, témoins). Secret du MJ ; rumeurs et renommée se recalculent.';

alter table ai_proposals drop constraint if exists ai_proposals_kind_check;
alter table ai_proposals add constraint ai_proposals_kind_check check (kind in
  ('create_entity','update_entity','create_block','update_block',
   'create_relation','set_discovery','update_mechanical','set_agenda',
   'set_attitude','set_deed'));
