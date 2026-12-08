-- V3.2-270 : la conversion assistée du texte aux briques (reprend V3.1-140).
-- Le modèle lit le texte d'une règle et propose ses briques jouables
-- (`resources`, `activation`, `coverage`) ; la proposition est rangée dans
-- `ai_proposals` (world_id du monde, campaign_id et target_entity_id nuls,
-- payload { entryKey, blocks }) et ne s'écrit dans la variante qu'après
-- relecture (règle absolue 9).
--
-- Aucune table, aucune politique : seule la liste des genres s'allonge.

alter table ai_proposals drop constraint if exists ai_proposals_kind_check;
alter table ai_proposals add constraint ai_proposals_kind_check check (kind in
  ('create_entity','update_entity','create_block','update_block',
   'create_relation','set_discovery','update_mechanical','set_agenda',
   'set_attitude','set_deed','set_title','set_rule_blocks'));
