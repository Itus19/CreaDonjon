# Backlog V4 — 5. Toutes les règles jouables

Le pilier « durée » du cap (`docs/CAP.md` §3) : un jeu qui tient 100 à 300 heures demande que le moteur applique seul **toutes** les règles de D&D 2024, à tous les niveaux (ADR 0059, ADR 0100). Le relevé des fiches (`docs/couverture-srd.md`) en est loin : 7 % des aptitudes et dons, 22 % des sorts, aucun objet magique, 17 % des monstres, 13 % des états. Les règles générales (déplacements, dangers, pièges, fabrication…) sont suivies à part, dans `docs/couverture-regles-generales.md`.

Demande de l'auteur (8 décembre) : toutes les classes et sous-classes jouables à 100 %, les siennes comprises, et chaque phase d'un tour prise en compte (action, action bonus, réaction).

Demande du 9 décembre : d'abord mettre tout le Manuel des joueurs 2024 dans la variante de la table, avec ses fiches et la création de personnage, pour jouer avec les joueuses (V4-53, le plus urgent) ; puis ramener toutes les mécaniques à des briques communes (V4-54). Le même jour, l'auteur demande de commencer par les sorts : une fiche de sort standard et un outil pour en créer (V4-55), puis la même chose pour les dons et aptitudes, les classes et sous-classes, les espèces et historiques, les objets et les créatures (V4-56 à V4-60), avec un seul éditeur de fiche pour tous.

Relecture du 9 décembre (Fable, `docs/audit/2026-12-09-relecture-regles-jouables.md`) : les lignes directrices du vocabulaire unique et de l'éditeur sont dans `specs/editeur-de-fiche.md` ; V4-61 prend une fois la décision du vocabulaire, V4-62 finit le Manuel après V4-53.

## L'ordre

1. V4-53, tout de suite ; V4-30 en même temps.
2. V4-62, puis V4-54 (le catalogue de briques, sur un échantillon).
3. V4-61 (le vocabulaire unique dans le noyau).
4. V4-55 (sorts), puis V4-56 (dons, aptitudes, états).
5. V4-57, V4-58, V4-59, V4-60 : V4-59 peut se faire à côté de V4-57 ou V4-58.
6. V4-63 : l'éditeur de fiche unique, quand toutes les fiches sont restructurées.
7. V4-89 : la fabrication d'objets (demande de l'auteur du 9 décembre), après V4-59 dont elle lit les fiches d'objets, d'outils et le parchemin de sort. Elle n'ajoute ni fiche, ni brique, ni règle de prix. V4-90 à V4-97 : les règles générales du SRD qui n'avaient aucun ticket, d'après le relevé `docs/couverture-regles-generales.md` (9 décembre) ; chacun dit ce qu'il ne refait pas. Les numéros V4-71 à V4-88 sont pris par les thèmes « faune et flore » et « économie des denrées » (PR 265).

Inventaire V4-30 (9 décembre, `docs/audit/2026-12-09-inventaire-regles-jouables.md`) : en solo un tour n'est qu'un geste ; V4-64 (le tour en plusieurs gestes), puis V4-65 à V4-68 (réactions, actions communes) passent **avant** toute classe complète. V4-69 trie les fiches 2014 restées dans le ruleset. Ordre des classes proposé : guerrier, roublard, magicien, puis les autres ; l'auteur a choisi le guerrier en premier (V4-70).

Catalogue des briques V4-54 (9 décembre, `docs/briques-de-regles.md`) : 70 briques pour un échantillon de 213 règles, dont 22 manquent et 12 sont partielles. Les tickets de moteur V4-104 à V4-117 les construisent, classés par le nombre de règles qu'ils touchent ; V4-61 passe avant eux. Ordre validé par l'auteur le 9 décembre : V4-104 (attaque comme effet, multiattaque), V4-105 (états), V4-106 (avantage selon la situation), V4-107 (filtres, marque, frapper de nouveau), V4-108 (zones qui durent), puis V4-109 à V4-117. V4-118 (9 décembre, ADR 0059) donne une brique étroite et réglable à chaque morceau qu'aucune brique commune ne dit, pour que ces règles soient jouées et reprises par des règles maison.

Décisions de l'auteur du 9 décembre : ce chantier avance en parallèle du récit, une famille à la fois ; le texte entier des règles personnelles va en base ; le vocabulaire commun est celui des aptitudes, étendu ; les fiches d'abord, l'outil de création ensuite.

## Les règles qui tiennent

- **Le contenu de règles est de la donnée** : le SRD 5.2.1 en français est dans le dépôt (CC BY 4.0, `NOTICE.md`) ; ce qui vient des livres de l'auteur vit en base ou dans `data/personnel/`, jamais dans Git (skill `saisir-regles`).
- **La mécanique va dans les briques typées** ; le moteur ne connaît que les briques (`docs/etude-regles-jouables.md`). Une brique qui manque est un ticket de moteur, pas un cas particulier.
- **Jamais l'IA pour trancher une règle** (règle 8). Une règle ouverte se résout par un choix contraint ou une table.
- Ce chantier vit surtout dans `src/core` : tests d'abord, sans base ni Vercel.

## Tickets de ce thème

| Ticket | État | Claude | IA du jeu | Titre |
|---|---|---|---|---|
| [V4-30](30-inventorier-les-regles-jouables.md) | ☑ | Opus | sans | Inventorier les règles jouables et planifier le chantier, classe par classe |
| [V4-53](53-les-regles-du-manuel-a-la-table.md) | ☐ | Opus | sans | Les règles du Manuel 2024 dans la variante de la table : fiches du wiki et création de personnage |
| [V4-54](54-des-briques-communes-pour-toutes-les-mecaniques.md) | ☑ | Opus | sans | Relire toutes les mécaniques et les ramener à des briques communes |
| [V4-55](55-une-fiche-de-sort-standard-et-son-outil.md) | ☐ | Opus | sans | Une fiche de sort standard, en peu de blocs |
| [V4-56](56-des-fiches-de-dons-et-d-aptitudes-standard.md) | ☐ | Opus | sans | Des fiches de dons, d'aptitudes et d'états standard |
| [V4-57](57-des-fiches-de-classes-et-sous-classes-standard.md) | ☐ | Opus | sans | Des fiches de classes et de sous-classes standard |
| [V4-58](58-des-fiches-d-especes-et-d-historiques-standard.md) | ☐ | Opus | sans | Des fiches d'espèces et d'historiques standard |
| [V4-59](59-des-fiches-d-objets-standard.md) | ☐ | Opus | sans | Des fiches d'objets magiques et d'équipement standard (dont le parchemin de sort) |
| [V4-60](60-des-fiches-de-creatures-standard.md) | ☐ | Opus | sans | Des fiches de créatures standard |
| [V4-61](61-un-seul-vocabulaire-d-effets.md) | ☐ | Opus | sans | Un seul vocabulaire d'effets dans le noyau : l'ADR, les schémas, la lecture des anciennes fiches (lignes directrices : Fable) |
| [V4-62](62-le-reste-du-manuel.md) | ☐ | Opus | sans | Le reste du Manuel 2024 dans la variante de la table : 24 sous-classes, 12 historiques, l'aasimar |
| [V4-63](63-l-editeur-de-fiche-unique.md) | ☐ | Opus | sans | L'éditeur de fiche unique : créer et modifier ses règles, toutes familles (lignes directrices : Fable) |
| [V4-64](64-le-tour-solo-en-plusieurs-gestes.md) | ☐ | Opus | sans | Le tour du personnage en solo, en plusieurs gestes : action, action bonus, déplacement, Attaque supplémentaire |
| [V4-65](65-attaques-d-opportunite-et-reactions-des-pnj.md) | ☐ | Opus | sans | Les attaques d'opportunité et les réactions des PNJ et des monstres |
| [V4-66](66-esquiver-se-desengager-foncer-aider.md) | ☐ | Opus | sans | Esquiver, Se désengager, Foncer et Aider, jouées par le moteur |
| [V4-67](67-se-tenir-pret.md) | ☐ | Opus | sans | Se tenir prêt |
| [V4-68](68-la-lutte-et-la-bousculade.md) | ☐ | Opus | sans | La lutte et la bousculade, et l'état Empoigné |
| [V4-69](69-trier-les-aptitudes-venues-de-2014.md) | ☐ | Opus | sans | Trier les fiches d'aptitude venues de la base 2014 |
| [V4-70](70-le-guerrier-complet.md) | ☐ | Opus | sans | Le guerrier complet, niveaux 1 à 20, Champion compris |
| [V4-89](89-fabriquer-des-objets.md) | ☐ | Opus | sans | Fabriquer des objets : objets ordinaires, potions de guérison, parchemins de sort, objets magiques (lignes directrices : Fable) |
| [V4-90](90-les-actions-qui-restent.md) | ☐ | Opus | sans | Les actions qui restent : se cacher en combat, influencer, étudier, utiliser un objet ou un outil |
| [V4-91](91-se-deplacer-autrement.md) | ☐ | Opus | sans | Se déplacer autrement : sauter, grimper, nager, ramper, voler, le terrain difficile |
| [V4-92](92-les-dangers-du-milieu.md) | ☐ | Opus | sans | Les dangers du milieu : chute, feu, suffocation, froid, chaleur, eau, altitude, glace, vent |
| [V4-93](93-l-emploi-des-armes-et-des-armures.md) | ☐ | Opus | sans | L'emploi des armes et des armures, et les combats particuliers |
| [V4-94](94-poisons-contagions-peur.md) | ☐ | Opus | sans | Poisons, contagions magiques, peur et tension mentale |
| [V4-95](95-maledictions-et-identifier-un-objet.md) | ☐ | Opus | sans | Malédictions, objets maudits, et identifier un objet magique |
| [V4-96](96-les-pieges.md) | ☐ | Opus | sans | Les pièges : les remarquer, les désamorcer, les subir |
| [V4-97](97-train-de-vie-gages-et-sorts-payants.md) | ☐ | Opus | sans | Train de vie, personnes à gages et sorts payants |
| [V4-104](104-l-attaque-comme-effet-et-la-multiattaque.md) | ☐ | Opus | sans | L'attaque comme effet, la multiattaque et les usages des créatures |
| [V4-105](105-les-etats-en-briques.md) | ☐ | Opus | sans | Les états en briques : restrictions d'actions, jets subis, lien à la source |
| [V4-106](106-l-avantage-selon-la-situation.md) | ☐ | Opus | sans | L'avantage selon la situation, la sauvegarde contre une source |
| [V4-107](107-filtrer-marquer-frapper-de-nouveau.md) | ☐ | Opus | sans | Filtrer les cibles, marquer une cible, frapper de nouveau |
| [V4-108](108-les-zones-qui-durent.md) | ☐ | Opus | sans | Les zones qui durent et les effets de chaque tour |
| [V4-109](109-reagir-a-un-evenement.md) | ☐ | Opus | sans | Réagir à un événement, tomber à 0 PV, recharger à l'Initiative |
| [V4-110](110-les-capacites-de-monde.md) | ☐ | Opus | sans | Les capacités de monde |
| [V4-111](111-les-charges-d-objet.md) | ☐ | Opus | sans | Les charges d'objet |
| [V4-112](112-reveler-relever-dissiper.md) | ☐ | Opus | sans | Révéler, relever un mort, dissiper |
| [V4-113](113-pousser-attirer-teleporter.md) | ☐ | Opus | sans | Pousser, attirer, téléporter |
| [V4-114](114-imposer-une-conduite.md) | ☐ | Opus | sans | Imposer une conduite, tirer sur une table |
| [V4-115](115-legendaires-et-regeneration.md) | ☐ | Opus | sans | Créatures légendaires et régénération |
| [V4-116](116-le-monde-repond-aux-sorts.md) | ☐ | Opus | sans | Le monde répond aux sorts : objets, illusions, voyage lointain |
| [V4-117](117-les-convocations-en-formules.md) | ☐ | Opus | sans | Les créatures convoquées dont le profil suit le niveau |
| [V4-118](118-les-cas-uniques-en-briques.md) | ☐ | Opus | sans | Les cas uniques en briques étroites |
