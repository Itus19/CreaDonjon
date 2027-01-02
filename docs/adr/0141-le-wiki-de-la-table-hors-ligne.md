# 0141 — Le wiki de la table hors ligne : comparer bloc par bloc, arbitrer les vrais conflits

**Date :** 2026-12-07
**Statut :** acceptée sur le principe le 7 décembre 2026 (demande de l'auteur, fil « Préparer la sauvegarde de partie solo ») ; le détail est écrit depuis le 2 janvier 2027 (V5-6 : ADR 0242 et `specs/wiki-hors-ligne.md`, qui resserrent le point 6). Complète l'ADR 0140, qu'elle ne modifie pas.

## Contexte

L'auteur veut jouer en solo et préparer sur sa machine, y compris sans Internet, pendant que les personnes de sa table continuent d'utiliser et de modifier l'app en ligne comme aujourd'hui. Au retour d'Internet, les deux versions doivent se comparer : « la plus récente gagne, mais les modifications des joueurs peuvent compter davantage, il faut pouvoir arbitrer ». Il prépare rarement hors ligne : c'est une option, pas l'usage courant.

L'ADR 0140 dit « on ne fusionne jamais deux sauvegardes ». Elle vaut pour une partie solo, qui n'a qu'un auteur. Le wiki de la table en a plusieurs : remplacer en entier écraserait le travail de quelqu'un.

## Options

(A) Tout ou rien, la version la plus récente du monde gagne : simple, mais efface des modifications sans rapport entre elles. (B) Comparer page par page : un joueur qui corrige un bloc et l'auteur qui en écrit un autre sur la même page entrent en conflit pour rien. (C) Comparer bloc par bloc, avec la version emportée comme point de départ. (D) Fusionner le texte à l'intérieur d'un bloc : fin, mais fragile sur des blocs typés, et sans demande.

## Décision

(C).

1. **Deux règles selon l'auteur des données.** Partie solo : la sauvegarde entière la plus récente gagne (ADR 0140). Wiki et monde de la table : comparaison bloc par bloc.
2. **La version emportée sert de repère.** En emportant un monde hors ligne, la copie locale retient la version de chaque bloc (`blocks.version`, déjà en base). Au retour : modifié d'un seul côté, le changement passe ; page ou bloc neuf d'un côté, il est ajouté de l'autre ; modifié des deux côtés, ou supprimé d'un côté et modifié de l'autre, c'est un conflit.
3. **Un conflit ne se règle jamais seul contre un joueur.** L'écran d'arbitrage montre les deux versions, qui a écrit et quand, et propose : garder la mienne, garder celle en ligne, garder les deux. La plus récente est présélectionnée, sauf quand l'autre version vient d'une autre personne que l'auteur : là, rien n'est présélectionné.
4. **Rien n'est perdu.** La version écartée reste dans l'historique de la fiche (`entity_revisions`).
5. **Le retour passe par les services existants** : mêmes contrôles (`canEditEntity`, Zod, version attendue) qu'une modification faite à la main. Le refus de version périmée (ADR 0065) est le détecteur de conflit.
6. **Reste en ligne seulement** : une séance de la table en cours, les combats, les jets, l'état de jeu des personnages des joueurs. Hors ligne, ils se lisent et ne se modifient pas.

## Conséquences

- Points à traiter par la spécification (V5-6) : les numéros de page par monde et les numéros de révision mécanique créés en parallèle, les relations, les images, la visibilité qui ne doit pas changer en traversant.
- Probablement une table pour retenir la version emportée : une migration, à soumettre à l'auteur.
- C'est le chantier le plus coûteux du plan local (de l'ordre de 10 à 14 tickets) : il vient en dernier, après le lanceur (V5-4) et l'échange des sauvegardes solo (V5-5).
