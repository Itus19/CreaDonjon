# ☑ V3.2-142 — La carte du monde dessinée, limitée à ce que sait le personnage · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [15-rendu-des-cartes](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Dessin en canvas 2D dans le style d'Azgaar, comme la démo : biomes, côtes lissées, relief et forêts en icônes, rivières, routes, frontières, villes et noms. La carte se dessine une fois par niveau de zoom puis se garde en cache ; zoom et déplacement à la souris et au pincement.
- Le serveur filtre avant l'envoi : le MJ reçoit tout ; un joueur ne reçoit que les cellules autour des lieux découverts et des chemins parcourus, et les villes qu'il connaît (règle 5, découvertes).
- Remplace G-7c (`specs/generation-du-monde.md`).

**Sous-tâches Haiku** : planche du catalogue.

**Critères d'acceptation**
- [x] Une ville non découverte n'est jamais envoyée à un joueur (`mapView.test.ts`, `worldMap.test.ts`).
- [x] La carte d'Anteau entière s'affiche en moins d'une seconde sur un téléphone récent : ≈ 55 ms dans Chromium sans accélération, en vue téléphone. À revérifier sur un vrai téléphone (section « À vérifier par l'auteur »).

*Fait (5 décembre)* : le pays connu est celui à 80 km d'une ville découverte (les cellules d'Anteau font une soixantaine de kilomètres) ; les chemins parcourus s'y ajouteront quand le voyage les retiendra. Une personne qui ne peut pas lire les blocs réservés au MJ (joueuse d'une table) n'a pas de carte pour l'instant : en solo, la personne qui joue est la MJ de son monde.

**Dépend de.** V3.2-141.
