# ☑ V4-363 — Des lieux où entrer dans chaque ville née de la carte · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une ville née de la carte n'a que sa page : ni auberge, ni marché, ni temple. Tant que personne n'écrit ces lieux (le MJ, ou l'ancien récit de l'IA), la rue est vide, aucune personne n'apparaît, et une partie sans récit ne peut ni dormir, ni acheter, ni parler. C'est le premier manque relevé par le banc de cent jours (V4-262, `docs/historique/2026-12-30-banc-de-partie.md`), qui écrit lui-même six lieux par ville pour pouvoir jouer. Une fois le ticket fait, la personne qui joue arrive dans une ville et peut aussitôt entrer quelque part.

**Déjà là, à reprendre et non à refaire.** Le genre d'un lieu et les gens qu'on y trouve (`placePresence.ts`, `sceneLife.ts`), son bâtiment sur le plan (V3.2-131), les enseignes qu'on remarque en flânant (V3.2-171), les lieux du vice qui naissent à la demande (V4-217), les relais des routes (V4-214), les lieux d'aventure (V4-43), les pièces d'un lieu (V4-20). Ne pas empiéter sur V4-326, qui donne un lieu à **chaque** foi : ici, un seul temple par ville, celui de la foi la plus suivie.

**À faire.**
- Noyau pur (`src/core/worldgen/lieuxOrdinaires.ts`) : auberges, tavernes, marché, temple, ateliers et casernes d'une ville, tirés de sa graine ; leur nombre suit la population, la zone et les traits de la carte (remparts, citadelle). Noms composés, sans jamais reprendre le nom de la ville (« je vais à Hornver » ne doit pas viser son marché).
- Service : en arrivant dans une ville née de la carte, les genres de lieux qui y manquent naissent en une fois (pages, infobox lisible, relation `part_of`). Un genre que le wiki porte déjà n'est jamais doublé. Une ville écrite à la main reste telle quelle.
- Le banc de partie n'écrit plus ses lieux : il joue dans ceux du moteur.
- Règles 9, 16 et 20 ; ADR 0104 (matérialiser à la découverte), 0132. Aucune couche nouvelle (V4-261). Dire le coût en requêtes.

**Critères d'acceptation**
- [x] Une ville de la carte a au moins une auberge et un atelier dès cent habitants ; une capitale en a plusieurs ; une ville déserte n'a rien (tests du noyau).
- [x] Arriver deux fois dans la même ville ne crée rien la seconde fois, et une auberge écrite à la main n'est pas doublée (tests du service).
- [x] « Je vais à l'auberge », sans récit, y mène et l'on y trouve du monde (banc de partie, sans ses lieux de secours).

**Dépend de.** V4-262 (fait).

**Ce qui a été fait** (30 décembre).
- **Noyau** : `src/core/worldgen/lieuxOrdinaires.ts`. Un hameau a un atelier ; dès cent habitants, une auberge ; dès cinq cents, taverne, marché et temple (plus tôt si la carte dit une place ou un temple) ; une caserne derrière des remparts. Une ville a neuf lieux, une capitale quatorze. Les noms évitent celui de la ville et les mots « porte », « place », « rue », « pont », qui y feraient entrer par erreur. Le temple dit la foi la plus suivie, jamais une foi cachée.
- **Service** : `lieuxDeLaVille.ts`, appelé par `marcherEnVille` quand le personnage arrive dans les rues d'une ville née de la carte. Un genre que la ville porte déjà ne naît pas. Une partie d'avant, déjà dans la rue d'une ville vide, les reçoit au premier déplacement écrit (`lireLeDeplacementDuTour`).
- **« Je vais à l'auberge » quand il y en a deux** : le moteur donne les noms et demande laquelle ; ensuite, la seule où l'on est déjà entré l'emporte.
- **Coût** : rien de plus quand rien ne manque. Une fois par ville : le droit de MJ, les slugs, une vérification et une révision par page, trois insertions groupées, une relecture de la ville.
- **Vérifié** : `lieuxOrdinaires.test.ts`, `lieuxDeLaVille.test.ts`, et dix jours du banc de partie sur Anteau, sans lieux de secours, deux passages identiques (148 tours : on dort, achète, travaille, prie et se bat dans deux villes).
- **À savoir** : un genre de lieu dont on supprime toutes les pages renaît à la prochaine arrivée. Un lieu par foi reste à V4-326.
