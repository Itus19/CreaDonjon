# 0147 — Le DD d'un jet vient de la chose visée, puis de la scène

**Date :** 2026-12-07
**Statut :** acceptée le 8 décembre 2026 (V3.2-277) ; prolonge l'ADR 0113 et remplace le palier provisoire de l'ADR 0145 §2.

## Contexte

Depuis V3.2-272 (ADR 0145), un test que le lexique lit seul (« je fouille la pièce », « je crochète la serrure ») prend le palier « moyen », DD 15, faute de mieux. L'auteur veut que le moteur fixe le DD comme un MJ, d'après la difficulté réelle : la chose visée porte sa difficulté, la situation la module (choix du 7 décembre, option « DD de la chose, puis conditions »). Règle 8 : le moteur chiffre, jamais le modèle. Règle 16 : rien de dérivé n'est stocké.

## Options

- **A — Un champ de difficulté sur chaque bloc** (serrure, mur, porte), saisi ou tiré à la création de la page. Demande un changement de schéma et une saisie pour chaque lieu existant.
- **B — Un tirage à graine fixe, sans champ.** La qualité d'une chose sans DD se tire de la graine du lieu, de la pièce et du nom de la chose, pondérée par la richesse de la ville : même lieu, même chose, même qualité, à chaque jet (ADR 0104, « matérialisés par tirage à graine fixe »). Retenu.
- **C — Laisser le palier du modèle partout.** Refusé : une phrase claire n'appelle plus le modèle (ADR 0145), et le modèle ne voit ni la lumière ni la pluie.

## Décision

1. **Ordre de priorité du DD**, du plus fort au plus faible : le DD saisi à la main ; le jet opposé d'un PNJ (V3.2-82) ; la reconnaissance d'un sort (V3.2-147, 15 + niveau) ; **le DD de la chose visée** ; le palier du modèle (phrase ambiguë) ou, pour une phrase claire, « moyen » (15). Seuls ces deux derniers niveaux reçoivent les conditions de la scène ; un DD saisi, un jet opposé ou un sort à reconnaître restent tels quels.
2. **Le DD de la chose** vient d'abord de ce qui existe : pour une fouille (Investigation ou Perception), le plus petit DD parmi les choses cachées à portée de la cible que la révélation lira ensuite (`conceal_dc` d'un objet caché, DD d'un passage dissimulé, V3.2-81, même cible et même portée que `revealCluesFromCheck`). La fouille réussit donc si l'on trouve au moins la plus facile ; chaque chose garde son propre DD à la révélation.
3. **Ce qui n'a aucun DD** se lit dans la phrase (une liste fermée de mots du noyau), et seulement pour le test qui lui va :
   - une **serrure** (« serrure », « crocheter », « cadenas », « verrou ») avec Escamotage ou un test de Dextérité : simple 15, bonne 20, de maître 25 ;
   - un **mur** (« mur », « muraille », « rempart », « paroi », « façade ») avec Athlétisme ou un test de Force : rugueux 10, lisse 15, glissant 20 ;
   - une **porte ou un coffre à forcer** (« porte », « coffre », « malle », « volet », « enfoncer », « forcer ») avec Athlétisme ou un test de Force : légère 10, solide 15, renforcée 20.
   La qualité se tire à graine fixe (option B) : une ville modeste penche vers le bas de la table, une ville réputée vers le haut. Les valeurs suivent la table des DD du DMG 2024 (facile 10, moyen 15, difficile 20, très difficile 25) ; leur répartition par qualité est un choix maison.
4. **Les conditions de la scène**, liste fermée et pure (`src/core/rules/fineDc.ts`), chacune ±2 ou ±5, ou l'avantage et le désavantage quand les règles 2024 le disent :
   - **pénombre** : +2 à une fouille, une serrure, un geste d'adresse ; désavantage à la Perception (règle 2024 de la zone faiblement obscurcie) ;
   - **noir** : +5 à une fouille, une serrure, une escalade ; désavantage à la Perception. La vision dans le noir du personnage remonte la lumière d'un cran ;
   - **pluie, neige, grésil dehors** : +2 à une serrure, une escalade, une fouille ; **averse, orage, grêle dehors** : +5, et désavantage à la Perception ;
   - **vent fort dehors** : +2 à une escalade ; **tempête** : +5 ;
   - **hâte** (un combat en cours, ou « vite », « à la hâte », « précipitamment » dans la phrase) : +2 à une fouille, une serrure, une escalade, un geste d'adresse ;
   - **outil** : outils de voleur −2 sur une serrure, aucun +5 ; corde, grappin ou matériel d'escalade −2 sur un mur ; pied-de-biche : avantage pour forcer (règle 2024 de l'objet) ;
   - **aide d'un présent** : avantage (action Aider, 2024). Le noyau la connaît ; le serveur ne la branche pas encore pour un test, car l'aide d'un compagnon n'est posée aujourd'hui que pour une attaque en combat.
   Une condition qui ne concerne pas la tâche ne compte pas : persuader sous la pluie reste DD 15.
5. **Plafond** : le total reste entre 5 et 30.
6. **Le détail part dans le fait du jet** (« contre DD 22 (serrure de bonne facture 20, pluie dehors +2) ») et dans le journal (`check.dc_detail`). L'écran le retire avec le DD quand `solo_show_outcome` est faux. Pour une fouille, la base s'appelle toujours « fouille », qu'une chose soit cachée ou non : le récit ne doit pas apprendre qu'il y avait quelque chose.
7. **Rien n'est stocké** hors de la demande posée et du journal du jet : le DD se recalcule à chaque jet. Aucun appel d'IA de plus.

## Conséquences

- Crocheter une serrure de bonne facture la nuit sous la pluie, sans outils : 20 + 2 (pluie) + 5 (noir) + 5 (sans outils) ; avec des outils de voleur : 20 + 2 + 5 − 2.
- Une chose ne porte pas son identité au-delà de son nom : deux coffres de la même pièce ont la même qualité. Assez pour l'instant ; une identité par meuble du plan (ADR 0132) le corrigera quand un ticket le demandera.
- Quand l'issue est montrée, un DD de fouille sous 15 trahit une chose cachée facile à trouver. Le réglage par défaut cache le DD.
- Une fouille lit une fois de plus les blocs de la cible à la pose de la demande ; la météo n'est lue que pour une tâche qu'elle touche.
