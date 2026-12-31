# ADR 0223 — Les heures de pratique vivent dans l'état de jeu, sans table nouvelle

**État** : acceptée le 31 décembre 2026 (V5-20). Précise l'ADR 0221, qui annonçait un changement de schéma.

## Contexte

Une entité sans classe garde des heures par compétence, et le noyau en déduit ses niveaux (règle 16). Où les garder ?

## Options

1. **Une table** `entity_practice (entity_id, campaign_id, skill_key, hours)` : une migration, sa RLS, une lecture de plus à chaque jet, et trois endroits à prolonger (« Annuler ce tour », la sauvegarde en fichier, la copie d'une partie).
2. **Une clé de l'état de jeu**, `entity_runtime_state.state.practice`, à côté de l'expérience, qui est le même genre de fait.

## Décision

L'option 2. L'état de jeu est déjà lu à chaque jet, déjà propre à une partie, déjà protégé, annulé et sauvegardé.

## Conséquences

- Aucune migration, aucune lecture de plus. Une écriture par jet qui crédite des heures, groupée avec le tour en solo.
- Chercher « qui a tant d'heures en Haches » dans tout un monde demanderait une table ; rien n'en a besoin. Les PNJ (V5-47) tirent leurs niveaux d'agrégats, ils ne gardent pas d'heures.
- Une technique cite l'aptitude du ruleset et le niveau de classe que ses formules lisent (`skill:<clé>@<niveau>`), pour que l'exécuteur d'effets ne change pas.
- Les six caractéristiques restent dans la fiche dérivée comme l'ombre des quatre compétences de fond : tout ce qui lit une caractéristique marche sans être réécrit.
