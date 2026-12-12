-- V4-146 : la pastille « Plein soleil » du MJ (Sensibilité au soleil, Nimbe sacré).
-- `combats.lighting` accepte `sunlight` : une lumière vive pour la vue, et du soleil
-- pour les règles qui le lisent. Les combats existants ne changent pas.
alter table combats drop constraint if exists combats_lighting_check;
alter table combats add constraint combats_lighting_check check (lighting in ('sunlight', 'bright', 'dim', 'dark'));
