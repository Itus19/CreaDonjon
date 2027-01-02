# Backlog V5 — Le jeu s'agrandit

**Version :** 2.0 — 31 décembre 2026 (choix de l'auteur, fil « Réorganiser les backlogs restants » : tout ce qui reste à construire tient ici, il n'y a pas de backlog V7 ; avant : 1.0 — 8 décembre 2026, le hors ligne, puis la carte le 30 décembre).

## La place de ce backlog

Trois backlogs, dans cet ordre :

1. **V4 se ferme** (`docs/BACKLOG_V4.md`) : il termine ses thèmes commencés et n'en reçoit plus.
2. **V5, ce fichier** : toutes les fonctionnalités qui restent. **Toute idée nouvelle entre ici**, dans un thème existant ou un thème neuf, avec le numéro libre suivant.
3. **V6, la refonte graphique** (`docs/BACKLOG_V6.md`) : en dernier, écran par écran, quand tous les écrans existent.

**Les écrans nés dans le V5 restent simples** : ils suivent le catalogue et la grammaire des mécaniques, sans recherche d'apparence, puisque le V6 les redessine tous. Un ticket d'écran du V5 ajoute son écran à la carte des écrans du V6 (V6-5).

## Les thèmes, dans l'ordre

| Ordre | Thème | Tickets | Quand |
|---|---|---|---|
| 1 | [Les règles sans classes](backlog-v5/04-les-regles-sans-classes/00-contexte.md) : les règles de l'auteur, des heures de pratique au lieu d'une classe, une magie composée, des créatures assemblées | V5-19 à 52, V5-65 | Tout de suite ; le socle (V5-20 à 22) d'abord |
| 1, à côté | [La carte, du monde à la pièce](backlog-v5/03-la-carte-du-monde-a-la-piece/00-contexte.md) : Azgaar pour la terre seule, la contrée, la météo qui suit le relief, les retouches du MJ, les routes nées du commerce | V5-7 à 18, V5-63, V5-64, V5-68, V5-78 | Tout de suite ; ne touche pas le même code que les règles |
| 2 | [Les images du monde](backlog-v5/05-les-images-du-monde/00-contexte.md) : un générateur d'images léger sur le poste | V5-53 à 61, V5-82 à 84 | Après le choix de l'auteur entre les propositions A, B et C ; V5-54 (mesure sur la Surface) peut partir avant |
| 3 | [La base sur le poste](backlog-v5/01-la-base-sur-le-poste/00-contexte.md) et [le wiki hors ligne](backlog-v5/02-le-wiki-hors-ligne/00-contexte.md) : l'étape C, jouer et préparer sans connexion | V5-1 à 6, V5-66, 67, 69 à 76, V5-86 à 96 | À côté du reste, depuis le choix de l'auteur du 1er janvier 2027 : une migration nouvelle s'applique sur la base du poste comme en ligne, le schéma peut donc continuer à bouger. Le wiki hors ligne est conçu (V5-6, ADR 0243, `specs/wiki-hors-ligne.md`, sans migration) ; son chantier (V5-86 à 96) reste en dernier |
| Au fil des demandes | [La table et le wiki](backlog-v5/06-la-table-et-le-wiki/00-contexte.md) : ce que les joueuses lisent, ce que le MJ montre | V5-62 | Quand l'auteur le demande |

Les règles et la carte avancent en parallèle. Dans chaque thème, l'ordre des tickets est dans son `00-contexte.md`.

Décisions du hors ligne : ADR 0140 (la sauvegarde la plus récente gagne), ADR 0141 (le wiki de la table hors ligne), ADR 0142 (l'app sur le poste) ; lignes directrices `specs/app-sur-le-poste.md`. De la carte : `docs/audit/2026-12-30-generation-de-carte.md`. Des règles sans classes : `specs/regles-sans-classes.md`, ADR 0221. Des images : `docs/audit/2026-12-30-generateur-d-images.md`. De la dépendance à Supabase et à Vercel : `docs/audit/2026-12-31-dependance-supabase-vercel.md`.

Même format que les autres backlogs : ce fichier est l'index, chaque ticket a son fichier. Pour lire un ticket : `npm run ticket -- V5-20`. La colonne « Ancien numéro » dit d'où vient un ticket déménagé. Prochain numéro libre : **V5-85**.

## Tickets

| Ticket | État | Claude | IA du jeu | Titre | Ancien numéro |
|---|---|---|---|---|---|
| [V5-1](backlog-v5/01-la-base-sur-le-poste/01-essayer-la-base-sans-docker.md) | ☑ | Opus | sans | Essayer la base sur le poste sans Docker, pour chiffrer la suite | V4-9 |
| [V5-2](backlog-v5/01-la-base-sur-le-poste/02-une-base-neuve-se-monte-sans-retouche.md) | ☑ | Opus | sans | Une base neuve se monte sans retouche : deux migrations portent le même numéro | V4-10 |
| [V5-3](backlog-v5/01-la-base-sur-le-poste/03-commerce-et-train-de-vie-sur-une-base-neuve.md) | ☑ | Opus | sans | Le commerce et le train de vie s'écrivent aussi sur une base neuve | V4-11 |
| [V5-4](backlog-v5/01-la-base-sur-le-poste/04-le-lanceur-local-complet.md) | — | Sonnet | sans | Un double-clic lance le jeu en local (**remplacé** par V5-66 et la suite du thème) | V4-12 |
| [V5-5](backlog-v5/01-la-base-sur-le-poste/05-la-sauvegarde-la-plus-recente-gagne.md) | ☑ | Opus | sans | Au lancement et à la fermeture, la sauvegarde la plus récente gagne | V4-13 |
| [V5-66](backlog-v5/01-la-base-sur-le-poste/66-les-pieces-de-la-base-dans-l-installateur.md) | ☑ | Opus | sans | Les pièces de la base dans l'installateur | — |
| [V5-67](backlog-v5/01-la-base-sur-le-poste/67-l-app-installee-demarre-et-arrete-sa-base.md) | ☑ | Opus | sans | L'app installée démarre, surveille et arrête sa base | — |
| [V5-69](backlog-v5/01-la-base-sur-le-poste/69-les-fichiers-sur-le-disque.md) | ☑ | Opus | sans | Les images et les cartes se rangent sur le disque | — |
| [V5-70](backlog-v5/01-la-base-sur-le-poste/70-les-migrations-de-la-base-du-poste.md) | ☑ | Opus | sans | Les migrations s'appliquent à la base du poste à chaque mise à jour | — |
| [V5-71](backlog-v5/01-la-base-sur-le-poste/71-le-premier-demarrage-de-la-base.md) | ☑ | Sonnet | sans | Le premier démarrage : les règles et l'écran d'attente | — |
| [V5-72](backlog-v5/01-la-base-sur-le-poste/72-la-table-en-ligne-le-solo-sur-la-machine.md) | ☑ | Opus | sans | La table en ligne, le solo sur la machine : deux bases dans une app | — |
| [V5-73](backlog-v5/01-la-base-sur-le-poste/73-copier-ses-regles-personnelles.md) | ☑ | Opus | sans | Copier ses règles personnelles depuis la table | — |
| [V5-74](backlog-v5/01-la-base-sur-le-poste/74-descendre-ses-parties-sur-la-machine.md) | ☑ | Sonnet | sans | Descendre ses parties solo sur la machine | — |
| [V5-75](backlog-v5/01-la-base-sur-le-poste/75-les-traductions-officielles-dans-un-fichier.md) | ☑ | Opus | sans | Les règles du SRD en français sur une base neuve | — |
| [V5-76](backlog-v5/01-la-base-sur-le-poste/76-l-identite-du-poste-hors-ligne.md) | ☑ | Opus | sans | L'identité du poste hors ligne, et la signature du moteur faite sur place | — |
| [V5-6](backlog-v5/02-le-wiki-hors-ligne/06-concevoir-le-wiki-de-la-table-hors-ligne.md) | ☑ | Fable | sans | Concevoir le wiki de la table hors ligne : spécification et tickets | V4-14 |
| [V5-86](backlog-v5/02-le-wiki-hors-ligne/86-le-noyau-de-comparaison.md) | ☐ | Opus | sans | Le noyau de comparaison : ce qui monte, ce qui descend, ce qui demande | — |
| [V5-87](backlog-v5/02-le-wiki-hors-ligne/87-la-liste-le-registre-les-comptes-temoins.md) | ☐ | Opus | sans | Ce qui s'emporte est écrit noir sur blanc : la liste des tables, le registre, les comptes témoins | — |
| [V5-88](backlog-v5/02-le-wiki-hors-ligne/88-emporter-un-monde-sur-la-machine.md) | ☐ | Opus | sans | Emporter le monde de sa table sur la machine | — |
| [V5-89](backlog-v5/02-le-wiki-hors-ligne/89-le-monde-emporte-s-ouvre-et-se-modifie.md) | ☐ | Sonnet | sans | Sur la machine, le monde emporté s'ouvre, se modifie, et dit ce qui attend | — |
| [V5-90](backlog-v5/02-le-wiki-hors-ligne/90-le-retour-comparer-sans-rien-ecrire.md) | ☐ | Opus | sans | Le retour, d'abord : comparer avec la table sans rien écrire | — |
| [V5-91](backlog-v5/02-le-wiki-hors-ligne/91-le-retour-ecrire-sans-rien-perdre.md) | ☐ | Opus | sans | Le retour, ensuite : écrire par les services, ne rien perdre, réaligner la machine | — |
| [V5-92](backlog-v5/02-le-wiki-hors-ligne/92-l-ecran-du-retour.md) | ☐ | Sonnet | sans | L'écran du retour : un résumé, puis chaque conflit côte à côte | — |
| [V5-93](backlog-v5/02-le-wiki-hors-ligne/93-cartes-images-et-relations-traversent.md) | ☐ | Opus | sans | Cartes, épingles, images et relations traversent aussi | — |
| [V5-94](backlog-v5/02-le-wiki-hors-ligne/94-reglages-du-monde-modeles-et-stations.md) | ☐ | Sonnet | sans | Réglages du monde, modèles de fiche et stations de radio reviennent aussi | — |
| [V5-95](backlog-v5/02-le-wiki-hors-ligne/95-essai-de-bout-en-bout.md) | ☐ | Opus | sans | Essayer le voyage entier, coupures comprises | — |
| [V5-96](backlog-v5/02-le-wiki-hors-ligne/96-a-verifier-par-l-auteur.md) | ☐ | Sonnet | sans | À vérifier par l'auteur : préparer hors ligne sur la Surface, puis revenir | — |
| [V5-7](backlog-v5/03-la-carte-du-monde-a-la-piece/07-auditer-la-generation-de-carte.md) | ☑ | Fable | sans | Auditer la génération de carte : Azgaar, les projets ouverts, le zoom du monde à la pièce, le relief et la météo, les routes, les retouches du MJ | — |
| [V5-8](backlog-v5/03-la-carte-du-monde-a-la-piece/08-une-seule-table-du-climat-par-biome.md) | ☑ | Opus | sans | Une seule table du climat par biome | — |
| [V5-9](backlog-v5/03-la-carte-du-monde-a-la-piece/09-garder-le-climat-et-le-vent-de-chaque-cellule.md) | ☑ | Opus | sans | Garder le climat et le vent de chaque cellule ; lire le climat d'un endroit quelconque | — |
| [V5-10](backlog-v5/03-la-carte-du-monde-a-la-piece/10-concevoir-les-paliers-et-les-retouches.md) | ☑ | Fable | sans | Concevoir les cinq paliers et les retouches du MJ : ADR, spécification, esquisses | — |
| [V5-11](backlog-v5/03-la-carte-du-monde-a-la-piece/11-la-contree-a-la-demande.md) | ☑ | Opus | sans | La contrée à la demande : le pays autour d'une ville, tiré par une suite de bâtisseurs | — |
| [V5-12](backlog-v5/03-la-carte-du-monde-a-la-piece/12-l-ecran-des-paliers.md) | ☑ | Sonnet | sans | L'écran des paliers : du monde à la pièce dans l'onglet Carte | — |
| [V5-13](backlog-v5/03-la-carte-du-monde-a-la-piece/13-le-plan-de-ville-lit-son-site-et-sa-societe.md) | ☑ | Opus | sans | Le plan d'une ville lit son site et sa société | — |
| [V5-14](backlog-v5/03-la-carte-du-monde-a-la-piece/14-les-retouches-du-mj.md) | ☑ | Opus | sans | Le MJ retouche la carte : le monde, la contrée et la ville | — |
| [V5-15](backlog-v5/03-la-carte-du-monde-a-la-piece/15-la-meteo-se-deplace.md) | ☑ | Opus | sans | La météo se déplace, et la saison ferme des passages | — |
| [V5-16](backlog-v5/03-la-carte-du-monde-a-la-piece/16-concevoir-les-routes-qui-naissent.md) | ☑ | Fable | sans | Concevoir les routes qui naissent et la capacité d'accueil d'une terre | — |
| [V5-17](backlog-v5/03-la-carte-du-monde-a-la-piece/17-une-terre-qui-dit-ce-qu-elle-nourrit.md) | ☑ | Opus | sans | Une terre qui dit ce qu'elle nourrit : la capacité d'accueil par cellule | — |
| [V5-18](backlog-v5/03-la-carte-du-monde-a-la-piece/18-les-routes-naissent-du-commerce.md) | ☑ | Opus | sans | Les routes naissent du commerce, sur le relief | — |
| [V5-68](backlog-v5/03-la-carte-du-monde-a-la-piece/68-nos-emplacements-de-villes.md) | ☑ | Opus | sans | Nos emplacements de villes : tirés de la terre, plus rien d'Azgaar dans la société | — |
| [V5-81](backlog-v5/03-la-carte-du-monde-a-la-piece/81-partir-de-rien.md) | ☑ | Opus | sans | Partir de rien : les peuples naissent de la terre, sans États ni fois de la carte | — |
| [V5-63](backlog-v5/03-la-carte-du-monde-a-la-piece/63-importer-un-donjon-dessine-ailleurs.md) | ☑ | Sonnet | sans | Importer un donjon dessiné ailleurs comme un lieu du wiki | — |
| [V5-64](backlog-v5/03-la-carte-du-monde-a-la-piece/64-regler-l-histoire-sur-les-cartes-generees.md) | ☑ | Opus | sans | Régler les épidémies et la drogue sur les cartes que l'app génère | — |
| [V5-78](backlog-v5/03-la-carte-du-monde-a-la-piece/78-reimporter-une-carte-sur-un-monde-existant.md) | ☑ | Opus | sans | Réimporter une carte corrigée sur un monde existant, sans perdre ni l'histoire, ni les pages, ni les retouches | — |
| [V5-19](backlog-v5/04-les-regles-sans-classes/19-concevoir-les-regles-sans-classes.md) | ☑ | Fable | sans | Concevoir les règles sans classes : la spec, l'ADR et les tickets | V4-431 |
| [V5-20](backlog-v5/04-les-regles-sans-classes/20-le-journal-de-pratique.md) | ☑ | Opus | sans | Le journal de pratique : des heures gardées, des niveaux recalculés | V4-432 |
| [V5-21](backlog-v5/04-les-regles-sans-classes/21-la-fiche-sans-classe.md) | ☑ | Opus | sans | La fiche sans classe : compétences, familles, fond, jets | V4-433 |
| [V5-22](backlog-v5/04-les-regles-sans-classes/22-les-paliers-de-techniques.md) | ☑ | Opus | sans | Les paliers : une compétence débloque des techniques | V4-434 |
| [V5-23](backlog-v5/04-les-regles-sans-classes/23-le-ruleset-de-l-auteur.md) | ☑ | Opus | sans | Saisir le ruleset des règles sans classes | V4-435 |
| [V5-24](backlog-v5/04-les-regles-sans-classes/24-le-banc-de-combats.md) | ☑ | Opus | sans | Le banc de combats : régler la classe d'armure et les points de vie | V4-436 |
| [V5-25](backlog-v5/04-les-regles-sans-classes/25-naitre-dons-tares-origine-foyer.md) | ☑ | Opus | sans | Naître : dons, tares, origine et foyer, dans le noyau | V4-437 |
| [V5-26](backlog-v5/04-les-regles-sans-classes/26-l-ecran-de-creation.md) | ☑ | Fable, puis Sonnet | sans | L'écran de création d'un personnage sans classe | V4-438 |
| [V5-27](backlog-v5/04-les-regles-sans-classes/27-la-fiche-a-l-ecran.md) | ☑ | Fable, puis Sonnet | sans | La fiche de personnage sans classe, à l'écran | V4-439 |
| [V5-28](backlog-v5/04-les-regles-sans-classes/28-les-ages-de-la-vie.md) | ☑ | Opus | sans | Les âges de la vie et le jet de vieillesse | V4-440 |
| [V5-29](backlog-v5/04-les-regles-sans-classes/29-s-entrainer.md) | ☑ | Opus | sans | S'entraîner : un geste long, un maître, un livre | V4-441 |
| [V5-30](backlog-v5/04-les-regles-sans-classes/30-les-points-de-magie.md) | ☑ | Opus | sans | Les points de magie : la Canalisation et sa réserve | V4-442 |
| [V5-31](backlog-v5/04-les-regles-sans-classes/31-composer-un-sort.md) | ☑ | Opus | sans | Composer un sort : intention, élément, réglages | V4-443 |
| [V5-32](backlog-v5/04-les-regles-sans-classes/32-decouvrir-nommer-affiner.md) | ☑ | Opus | sans | Les recettes : découvrir, nommer, affiner, enseigner | V4-444 |
| [V5-33](backlog-v5/04-les-regles-sans-classes/33-l-atelier-de-sorts-et-le-grimoire.md) | ☑ | Fable, puis Sonnet | sans | L'atelier de sorts et le grimoire, à l'écran | V4-445 |
| [V5-34](backlog-v5/04-les-regles-sans-classes/34-la-foi-la-ferveur-et-la-faveur.md) | ☑ | Opus | sans | La foi : Ferveur, Faveur gagnée par les actes, prières, faute | V4-446 |
| [V5-35](backlog-v5/04-les-regles-sans-classes/35-le-pacte-avec-une-puissance.md) | ☑ | Opus | sans | Le pacte avec une puissance, et sa dette | V4-447 |
| [V5-36](backlog-v5/04-les-regles-sans-classes/36-lieux-de-magie-et-rituels.md) | ☑ | Opus | sans | Les lieux de magie et le rituel à plusieurs | V4-448 |
| [V5-37](backlog-v5/04-les-regles-sans-classes/37-les-reglages-de-la-magie-et-de-la-naissance.md) | ☑ | Opus | sans | Les réglages des règles sans classes, au registre du début de partie | V4-449 |
| [V5-38](backlog-v5/04-les-regles-sans-classes/38-les-recettes-naissent-de-l-histoire.md) | ☑ | Opus | sans | Les recettes naissent de l'histoire du monde | V4-450 |
| [V5-39](backlog-v5/04-les-regles-sans-classes/39-les-sorts-du-ruleset-en-recettes.md) | ☑ | Opus | sans | Les sorts du ruleset deviennent des recettes | V4-451 |
| [V5-40](backlog-v5/04-les-regles-sans-classes/40-les-poignees-de-l-esprit-et-du-ciel.md) | ☑ | Opus | sans | Briques nouvelles : lire les pensées, effacer un souvenir, voir à travers, commander au ciel | V4-452 |
| [V5-41](backlog-v5/04-les-regles-sans-classes/41-les-poignees-du-temps-et-de-la-matiere.md) | ☑ | Opus | sans | Briques nouvelles : le temps, la transmutation, la catastrophe | V4-453 |
| [V5-42](backlog-v5/04-les-regles-sans-classes/42-le-sort-compose-a-la-table.md) | ☑ | Fable, puis Sonnet | sans | À la table : les heures accordées par le MJ et le sort composé | V4-454 |
| [V5-43](backlog-v5/04-les-regles-sans-classes/43-les-monstres-dans-les-regles.md) | ☑ | Opus | sans | Les monstres du SRD dans les règles sans classes | V4-455 |
| [V5-44](backlog-v5/04-les-regles-sans-classes/44-gabarits-et-traits-d-elite.md) | ☑ | Opus | sans | Fabriquer des créatures : gabarits, traits d'élite, assembleur | V4-456 |
| [V5-45](backlog-v5/04-les-regles-sans-classes/45-les-creatures-uniques.md) | ☑ | Opus | sans | Les créatures uniques : une grammaire de corps | V4-457 |
| [V5-46](backlog-v5/04-les-regles-sans-classes/46-les-creatures-vivent-dans-le-monde.md) | ☑ | Opus | sans | Les créatures apprennent, naissent quelque part et se découvrent | V4-458 |
| [V5-47](backlog-v5/04-les-regles-sans-classes/47-les-pnj-sans-classe.md) | ☑ | Opus | sans | Les PNJ dans les règles sans classes | V4-459 |
| [V5-48](backlog-v5/04-les-regles-sans-classes/48-les-langues-en-competences.md) | ☑ | Opus | sans | Les langues comme compétences | V4-460 |
| [V5-49](backlog-v5/04-les-regles-sans-classes/49-l-entretien-des-esquisses-de-fiches.md) | ☑ | Fable | sans | Montrer les fiches du ruleset à l'auteur, famille par famille | V4-461 |
| [V5-50](backlog-v5/04-les-regles-sans-classes/50-le-solo-joue-les-regles-sans-classes.md) | ☑ | Opus | sans | Une partie solo entière avec les règles sans classes | V4-462 |
| [V5-51](backlog-v5/04-les-regles-sans-classes/51-prerequis-en-competences-et-harmonisation.md) | ☑ | Opus | sans | Les prérequis d'un objet passent aux compétences | V4-413 |
| [V5-52](backlog-v5/04-les-regles-sans-classes/52-creer-un-personnage-sans-classe.md) | ☑ | Opus | sans | Créer un personnage quand les règles n'ont pas de classe | V4-424 |
| [V5-65](backlog-v5/04-les-regles-sans-classes/65-dans-la-rue-la-ville-repond.md) | ☑ | Opus | sans | Dans la rue, la ville répond aussi : scribe, logis, travail et prêt | — |
| [V5-80](backlog-v5/04-les-regles-sans-classes/80-une-foi-jugee-a-ses-rites.md) | ☑ | Opus | sans | Une foi jugée à ses rites : méfiance, persécution, réputation des fidèles | — |
| [V5-53](backlog-v5/05-les-images-du-monde/53-etudier-un-generateur-d-images-leger.md) | ☑ | Fable | sans | Étudier un générateur d'images léger : ce que ça demande, ce que ça rend, trois propositions | V4-365 |
| [V5-54](backlog-v5/05-les-images-du-monde/54-mesurer-les-images-sur-la-surface.md) | ☐ | Sonnet | **avec** | Mesurer sur la Surface : combien de temps pour une image, et avec quelle mémoire | V4-366 |
| [V5-55](backlog-v5/05-les-images-du-monde/55-concevoir-le-fournisseur-d-images.md) | ☐ | Fable | sans | Concevoir les images du monde : le moteur d'exécution, la charte d'image, où vivent les fichiers | V4-367 |
| [V5-56](backlog-v5/05-les-images-du-monde/56-le-moteur-ecrit-la-consigne-d-image.md) | ☑ | Opus | sans | Le moteur écrit la consigne d'image : d'une page à une phrase, sans IA (lignes directrices : Fable, V5-55) | V4-368 |
| [V5-57](backlog-v5/05-les-images-du-monde/57-le-fournisseur-d-images.md) | ☐ | Opus | **avec** | Le fournisseur d'images : une consigne entre, un fichier sort, un appel à la fois (lignes directrices : Fable, V5-55) | V4-369 |
| [V5-58](backlog-v5/05-les-images-du-monde/58-l-app-installee-lance-le-moteur-d-images.md) | ☐ | Opus | **avec** | L'app installée télécharge et lance le moteur d'images | V4-370 |
| [V5-59](backlog-v5/05-les-images-du-monde/59-illustrer-une-page-a-la-demande.md) | ☐ | Sonnet | **avec** | « Illustrer » une page : quatre essais, on en garde un (proposition A) | V4-371 |
| [V5-60](backlog-v5/05-les-images-du-monde/60-les-images-viennent-seules-en-solo.md) | ☐ | Opus | **avec** | En solo, les lieux et les gens découverts s'illustrent seuls (proposition B) | V4-372 |
| [V5-61](backlog-v5/05-les-images-du-monde/61-une-bibliotheque-d-images-toute-faite.md) | ☐ | Sonnet | sans | Une bibliothèque d'images toute faite, pour jouer illustré sans IA (proposition C) | V4-373 |
| [V5-82](backlog-v5/05-les-images-du-monde/82-des-visages-qui-se-transmettent.md) | ☑ | Opus | sans | Des visages qui se transmettent : nez, mâchoire, bouche, marque de famille | — |
| [V5-83](backlog-v5/05-les-images-du-monde/83-la-ressemblance-dans-tous-les-sens.md) | ☑ | Opus | sans | La ressemblance vaut dans tous les sens : fratrie, parent rencontré après son enfant | — |
| [V5-84](backlog-v5/05-les-images-du-monde/84-le-portrait-part-de-celui-de-la-famille.md) | ☐ | Opus | **avec** | Le portrait d'un proche part de celui de sa famille | — |
| [V5-62](backlog-v5/06-la-table-et-le-wiki/62-cacher-les-monstres-et-les-devoiler-par-partie.md) | ☑ | Sonnet | sans | Les monstres sont cachés à la table et se dévoilent par partie | — |
