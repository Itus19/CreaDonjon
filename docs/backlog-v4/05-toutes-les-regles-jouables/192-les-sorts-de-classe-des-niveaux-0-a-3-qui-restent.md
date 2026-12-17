# ☑ V4-192 — Les sorts de classe des niveaux 0 à 3 qui restent · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les aptitudes des douze classes sont jouables, mais pas leurs listes de sorts : le relevé SRD (`docs/couverture-srd.md`, 16 décembre) compte 117 sorts des niveaux 0 à 3 non jouables, et des listes de classe jouables à 30-55 % (paladin 14/34, rôdeur 11/38, barde 35/116). Une personne qui joue un paladin ou une rôdeuse lance encore Bénédiction ou Peau d'écorce « laissé au récit ». Demande de l'auteur du 16 décembre (continuer le bloc « Toutes les règles jouables », rendre les classes jouables à 100 %).

**À faire.**
- Écrire en briques (`data/srd/spell-effects-2024.json`, charge v2) les sorts des niveaux 0 à 3 qui restent, **liste du paladin d'abord, puis celle du rôdeur**, puis les autres listes par ordre de manque : effets qui durent (modificateurs, état, effet de chaque tour, sauvegarde refaite), fin d'effet, sauvegarde, ou effet décrit quand le sort n'a aucune conséquence de règle (ADR 0059).
- Un sort à effet qui dure (genre `buff`) se joue en solo par l'exécuteur (V4-120) et à la table par une carte : sa carte (bloc `activation`) se déduit à l'import de sa charge, sans la réécrire à la main.
- Ce qui manque au moteur pour un sort se code dans le noyau d'abord, tests en premier, en réutilisant les briques (V4-54, V4-61).
- Une interface nouvelle passe d'abord par des esquisses montrées à l'auteur.
- Après fusion : import des sorts (`--only=Spells`), relevé de couverture régénéré, Project status republié.

**Sous-tâches Haiku** : régénérer le relevé de couverture, cocher le backlog.

**Critères d'acceptation**
- [ ] La liste du paladin des niveaux 1 à 3 est jouable en entier (relevé de couverture), sauf ce que les Limites nomment avec son ticket.
- [ ] La liste du rôdeur des niveaux 1 à 3 est jouable en entier, mêmes réserves.
- [ ] En solo, Bénédiction lancée sur trois alliés ajoute 1d4 à leurs attaques et sauvegardes, et tombe avec la concentration (test).
- [ ] À la table, un sort à effet qui dure a sa carte sur la fiche (test de la déduction).
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-120, V4-108, V4-110, V4-112.

**Ce qui a été fait** (branche `claude/project-thread-loyopf`).
- Paladin, niveaux 1 à 3 : Bénédiction, Bouclier de la foi, Héroïsme (immunité à Effrayé, PV temporaires au début de chaque tour), Aide (PV max et PV figés au niveau d'emplacement), Protection contre le poison, Protection contre le mal et le bien, Arme magique (liée à l'arme tenue, refus sans arme), Châtiment de fournaise (fenêtre des dégâts, brûlure par `follow_up`), Lumière du jour et Cercle magique (zones sur l'objet du sort, partiels), Purification de nourriture et d'eau, Localisation d'objet, Zone de vérité, Création de nourriture et d'eau (décrits).
- Rôdeur, niveaux 1 à 3 : Grande foulée, Peau d'écorce (plancher de CA, op `min`), Vision dans le noir, Protection contre l'énergie (une variante par type, nommée dans la phrase en solo), Frappe piégeuse, Passage sans trace (zone qui suit, +10 en Discrétion), Croissance d'épines, Invocation d'animaux (partiels), Saut, Alarme, Baies nourricières, Communication avec les animaux et avec les plantes, Messager animal, Détection des pièges, Localisation d'animaux ou de plantes, Antidétection, Croissance végétale (décrits).
- Noyau : carte de table déduite de la charge (`carteDuSort`, posée à l'import) ; formule d'un modificateur figée au niveau d'emplacement ; effet de chaque tour en PV temporaires (`effetDuPeriodique`) ; sauvegarde refaite au début du tour ; jets subis réservés à des types de créature (`from_creature_types`, `typeDeLAssaillant`) ; arme imprégnée (`armeImpregnee.ts`).
- Solo : effets de chaque tour joués au début du tour des PNJ et du personnage ; buff par l'exécuteur (effet figé avec les nombres du lanceur, fin d'état comprise).
- Tests : `sortsDeClasseV4192.test.ts` (Bénédiction : 3 cibles au 1er niveau, +1d4 attaque et sauvegarde, concentration), `carteDuSort.test.ts`, `etats.test.ts`, `durableEffects.test.ts`, `zonesQuiDurent.test.ts`, `armeImpregnee.test.ts`.

**Limites** (reprises dans [V4-193](193-les-restes-des-sorts-de-paladin-et-de-rodeur.md), faites dans la même PR sauf ce que V4-193 nomme encore).
- Un PNJ à fiche allégée ne lit pas les modificateurs d'un effet qui dure (Bénédiction, Bouclier de la foi posés sur lui).
- Une zone ne donne pas de jets subis (Cercle magique : Désavantage des attaques) ; la barrière du cercle se joue à la main.
- Se libérer d'un effet qui dure par une action (Frappe piégeuse) et l'Avantage d'une grande créature se jouent à la main.
- Croissance d'épines frappe à l'entrée, pas à chaque 1,50 m ; la meute d'Invocation d'animaux ne frappe pas en se déplaçant.
- Protection contre le mal et le bien et Cercle magique donnent l'Avantage contre Charmé et Effrayé au lieu de l'immunité.
- Lumière du jour sur un objet porté, dissipation des Ténèbres : à la main.

*Clôture (17 décembre, PR 395).* Paladin et rôdeur faits ; les autres listes et les cinq sorts encore partiels continuent dans V4-194.
