# 0243 — Le wiki hors ligne : un registre en fichier, un retour en cinq pas, sans migration

**Date :** 2027-01-02
**Statut :** acceptée (V5-6). Détaille l'ADR 0141, qu'elle resserre sur un point. Suit les ADR 0065, 0140, 0234, 0238 et 0239. Lignes directrices : `specs/wiki-hors-ligne.md`.

## Contexte

L'ADR 0141 pose le principe : comparer bloc par bloc, avec la version emportée comme repère, et arbitrer les vrais conflits. Elle laissait ouverts l'endroit où se garde ce repère (« probablement une table : une migration »), les numéros créés en parallèle, les relations, les images, la visibilité. Depuis, le thème « La base sur le poste » a fixé le cadre : deux bases aux mêmes identifiants, aucune requête qui lit les deux (ADR 0238), et deux échanges déjà faits par un registre ou des fichiers de la machine (ADR 0239 et 0241).

## Options pour le repère

- **Une table** (`offline_carried_versions`) : écrite dans la même transaction que la copie, mais elle existerait aussi en ligne, vide, avec sa RLS et ses tests, pour une donnée qui n'a de sens que sur une machine. Une migration à soumettre.
- **Une colonne par ligne emportée** (`carried_version`) : touche `entities`, `blocks` et les tables de carte, en ligne comme sur le poste, et ne sait rien d'une ligne supprimée.
- **Un fichier de la machine**, par monde emporté : des versions et des empreintes, aucun texte. Pas de migration. Il n'est pas écrit dans la transaction de la base.

## Décision

1. **Le repère vit dans un fichier de la machine**, `mondes-emportes/<monde>.json`, comme le registre des règles (ADR 0239). Ce qui manque à un fichier, l'atomicité, est rendu par une règle de comparaison : **deux lignes de même empreinte des deux côtés ne sont jamais un conflit**. Un registre en retard se rattrape donc seul au retour suivant ; un registre perdu fait de toute différence un conflit, jamais un écrasement.
2. **Le repère décide, pas les dates**, et une absence ne vaut suppression que si le registre connaît la ligne : la machine ne reçoit que ce que la personne peut lire en ligne.
3. **La table fait foi.** Le retour finit en reposant sur la machine les lignes de la table telles quelles. La table donne aussi les numéros : une fiche née hors ligne garde son identifiant et reçoit son numéro de page (`slug`) en ligne ; une révision mécanique, son rang.
4. **Un seul mécanisme, cinq pas** : relever (machine), comparer (table), montrer et arbitrer (machine), écrire (table), réaligner (machine). Emporter un monde est un retour dont le registre est vide. Rien ne s'écrit avant le quatrième pas, qui ne part que sur un geste.
5. **Tout ce qui monte passe par les services existants**, sous la session en ligne de la personne. Un refus de version périmée redevient un conflit. La version écartée est inscrite dans l'historique en ligne de la fiche avant l'écriture de la version gardée.
6. **L'en-tête d'une fiche se compare champ par champ ; le contenu d'un bloc et sa visibilité, ensemble.** Le retour n'élargit jamais une visibilité de lui-même.
7. **Les comptes ne sont pas recalés** : un compte témoin par membre du monde (identifiant et nom affiché), qui ne peut ouvrir aucune session.
8. **Le retour part sur un geste**, pas sur une minuterie : il demande un arbitrage et consomme de la sortie réseau.

## Ce que cela change à l'ADR 0141

Son point 6 disait que les séances, les combats et les jets « se lisent » hors ligne. Au premier lot, **ils ne sont pas emportés** : seuls se lisent le Livre de sessions et les fiches des personnages, qui vivent dans le monde et sont verrouillés sur la machine. Copier les journaux coûterait de la sortie réseau pour une lecture que personne n'a demandée. Le reste de l'ADR 0141 tient tel quel.

## Conséquences

- **Aucune migration.** Le seul changement de signature demandé aux services existants : créer une fiche avec un identifiant fourni.
- Un fichier de plus à garder : le retour en cours contient du texte réservé au MJ, protégé comme la base de la machine, et effacé à la fin.
- Les lignes sans version (épingles, calques, relations) n'ont pas le filet de la version attendue : le service de montée relit leur empreinte juste avant d'écrire.
- Un bloc passé hors de la vue de la personne ressemble à un bloc supprimé : l'écran dit « supprimé ou retiré de ta vue », et garder sa version le fait remonter sous un identifiant neuf.
- Onze tickets (V5-86 à V5-96), le noyau de comparaison d'abord, l'écran d'arbitrage après esquisses.
