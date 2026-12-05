-- V3.2-15 (ADR 0111) — Une façade proposée par la narration.
--
-- Un PNJ présent se met à feindre envers le personnage, ou cesse de feindre :
-- l'IA nomme une bande, le moteur juge et pose le chiffre (règle absolue 9).
-- La proposition est consignée dans `ai_proposals` sous un genre nouveau,
-- `set_attitude`, appliquée ou refusée avec sa raison. Sa charge utile garde
-- la façade d'avant, pour qu'« Annuler ce tour » la remette.
--
-- Aucune table, aucune politique : seule la liste des genres s'allonge.

alter table ai_proposals drop constraint if exists ai_proposals_kind_check;
alter table ai_proposals add constraint ai_proposals_kind_check check (kind in
  ('create_entity','update_entity','create_block','update_block',
   'create_relation','set_discovery','update_mechanical','set_agenda',
   'set_attitude'));
