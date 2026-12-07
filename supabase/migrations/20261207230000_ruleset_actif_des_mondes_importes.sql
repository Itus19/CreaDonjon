-- V3.2-202 : un monde importé (fichier, carte Azgaar) ou copié pour une partie solo
-- naissait sans ruleset actif (`worlds.default_ruleset_id` vide) : l'onglet Règles
-- et l'assistant de création de personnage ne trouvaient aucune entrée, donc
-- aucune espèce, classe ni historique à choisir. Le code remplit désormais la
-- colonne à l'import ; cette migration rattrape les mondes déjà créés en leur
-- donnant le ruleset de leur campagne (un monde = une campagne).
-- Données seulement : aucun changement de schéma ni de RLS.
update worlds w
set default_ruleset_id = c.ruleset_id
from campaigns c
where c.world_id = w.id
  and w.default_ruleset_id is null;
