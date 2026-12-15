-- V4-94 (choix A de l'auteur, 14 décembre 2026) — un poison ou une maladie
-- pris « à son insu ».
--
-- La ligne d'effet (`entity_active_effects`) d'un PJ se lit par tout membre
-- du monde : elle ne porte plus que le mal déguisé (« Un mal inconnu », clé
-- `mal`). Le vrai état de l'affliction (son nom, son DD, ses compteurs) vit
-- ici, et seul qui mène la partie le lit et l'écrit. Le serveur le rejoint
-- aux effets quand l'appelant a ce droit ; un geste lancé par une joueuse ne
-- voit que le déguisement, et le mal avance au prochain geste du MJ.
--
-- Une ligne par effet, effacée avec lui.

create table affliction_secrets (
  effect_id    uuid primary key references entity_active_effects(id) on delete cascade,
  campaign_id  uuid not null references campaigns(id) on delete cascade,
  label        text not null check (char_length(label) between 1 and 120),
  affliction   jsonb not null check (jsonb_typeof(affliction) = 'object'),
  updated_at   timestamptz not null default now()
);

create index affliction_secrets_campaign_idx on affliction_secrets (campaign_id);

alter table affliction_secrets enable row level security;

create policy affliction_secrets_gm on affliction_secrets for all
  using (app.is_world_admin(app.campaign_world_id(campaign_id)) or app.campaign_role(campaign_id) = 'gm')
  with check (
    (app.is_world_admin(app.campaign_world_id(campaign_id)) or app.campaign_role(campaign_id) = 'gm')
    and exists (select 1 from entity_active_effects e where e.id = effect_id and e.campaign_id = affliction_secrets.campaign_id)
  );

comment on table affliction_secrets is 'V4-94 : le vrai état d''une affliction prise à son insu (nom, DD, compteurs). Secret du MJ ; la ligne d''effet ne porte que le mal déguisé.';
