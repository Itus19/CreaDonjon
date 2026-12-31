# Audit — Le paramétrage d'un début de partie (31 décembre 2026)

Demande de l'auteur : « un petit audit de comment l'application paramètre aujourd'hui les débuts de partie », parce que la simulation, les règles du SRD, ses règles de D&D 2024, ses futures règles à lui, le solo et la table se croisent ; et « un chemin logique, avec des écrans, pour un paramétrage qui soit cohérent et efficace ». Lecture seule du code de `master` (c06892d6). Rien n'a été cliqué dans l'app : le solo est réservé au superadmin.

Décision proposée : ADR 0219. Tickets : thème 18 du backlog V4 (V4-414 à 421 (422 et 423 devenus V6-22 et V6-23, 424 devenu V5-52)).

## 1. Ce qui se passe aujourd'hui

### 1.1 Le solo

| Étape | Écran | Ce qu'on y règle | Où c'est gardé |
|---|---|---|---|
| 1 | `/nouvelle-partie`, un seul écran long (`NouvellePartie.tsx`) | Le monde (nom, quatre départs : monde neuf tiré de la graine, monde vierge, copie d'un de mes mondes, carte Azgaar importée), la graine, les règles (**seulement pour un monde vierge**), trois réglages de carte, l'espèce de chaque peuple (**seulement pour une carte importée**), le calendrier et la date, l'âge du monde, d'où vient le présent, quatorze réglages de l'histoire, puis les contenus matures, le récit, la plume, la mort, la faim, le train de vie, les routes, les composantes, les intrigues, la destinée | Trois endroits : la carte du monde (`AbstractWorld`), le calendrier du monde, `campaigns.table_settings` |
| 2 | `/m/…/joueur` puis `nouveau-personnage` | Un personnage tiré au sort (un par classe) ou l'assistant : nom, espèce, classe, historique, description | La fiche |
| 3 | `questionnaire/…` | La psyché, facultatif | La fiche |
| 4 | `/joueur/ouverture` | Le lieu, l'heure, une des dix accroches | La scène |

Une quarantaine de commandes tiennent sur l'écran 1, dans l'ordre où les tickets sont arrivés, pas dans l'ordre où les choix dépendent les uns des autres.

### 1.2 La table à MJ humain

Une ligne sur l'accueil (`CreateWorldForm.tsx`) : un nom, un ruleset, une façon de jouer. Tout le reste se règle après coup, dans « Règles actives » et « Gestion de campagne ». Aucune carte générée, aucune histoire, aucun réglage du monde à la création. Cette même ligne sait aussi créer un solo : le solo a donc deux portes, dont une qui saute tout l'écran 1.

## 2. Ce qui cloche

**C1 — Les règles ne se choisissent que pour un monde vierge.** Un monde tiré de la graine ou une carte importée reçoit d'office la base officielle SRD 5.2 (`src/core/worldgen/toWorldExport.ts` l. 138). Le départ le plus riche, celui que le cap vise, ne peut donc pas commencer avec les règles de D&D 2024 de l'auteur, ni demain avec les siennes. Une copie de monde garde les règles de sa source.

**C2 — Les règles sont choisies après ce qui en dépend.** L'espèce des peuples, leur longévité, les langues, la place de la magie nourrissent l'histoire du monde. Or le menu des règles est en bas de la section « Le monde », après la source et la graine.

**C3 — Les espèces des peuples viennent toujours de la base officielle.** `especesDeLaBase` (`src/server/services/longevites.ts`) lit le SRD 5.2, quel que soit le jeu de règles de la partie : l'aasimar du Manuel n'est pas proposé. La longévité est lue dans le texte de la fiche (« Environ 750 ans ») et ne se règle nulle part ; le choix n'existe pas pour un monde neuf, où chaque peuple prend l'espèce que son nom suggère.

**C4 — Les langues « comme dans les règles » sont celles du code, pas celles de la partie.** Le cran `rules` lit `data/srd/langues-2024.json` (`src/core/rules/languesDesRegles.ts`). Une partie aux règles personnelles reçoit les dix-neuf langues du SRD. Et le défaut est `simple` (tout le monde se comprend) quel que soit le jeu de règles.

**C5 — Rien ne relie un réglage de la simulation au jeu de règles.** Les quatorze réglages du monde (`reglagesDuMonde.ts`) et les réglages de partie (`tableSettings.ts`) ont chacun un défaut unique. Aucun ne sait s'il prolonge les règles, s'il les remplace ou s'il les contredit. Exemples : le prix des services au cran « vivant » remplace la table de prix des règles ; les prix des denrées suivent l'abondance (V4-85) et non la liste d'équipement ; la guilde, la fatigue mentale, la cueillette sont maison ; le butin assemblé (ADR 0218) remplacera les objets magiques des règles.

**C6 — Trois écritures au lancement, et un échec ne se voit pas.** Pour une carte : l'import, puis le calendrier, puis les réglages de table, par trois routes. Si la deuxième ou la troisième échoue, l'écran écrit dans la console et entre dans la partie (`NouvellePartie.tsx`, `lancer`). Une partie peut donc commencer sans date du jour ou sans ses réglages, sans que personne le sache.

**C7 — On ne voit pas ce qui est fixé pour toujours.** La graine, la carte, l'âge du monde, l'espèce des peuples et la source du présent ne changent plus ; un réglage de l'histoire vaut à partir de l'année suivante ; un réglage de partie change à tout moment. L'écran les montre de la même façon.

**C8 — Les réglages à venir n'ont pas de place.** Quatre fils de décembre ont chacun promis « un réglage de début de partie » : le butin (manuel ou assemblé), la présence de la magie (personne, une étincelle rare, 2 %, 20 %), les dieux (répondent, lointains, muets), la longévité par espèce (jusqu'aux elfes « sans âge »), le budget de dons et de défauts. Ajoutés un par un, ils allongeront le même écran.

**C9 — Les règles sans classes ne peuvent pas démarrer.** L'assistant de création compte une classe manquante comme une étape à finir (note de V3.2-202, à revérifier dans le ticket), les personnages tirés au sort sont « un par classe », et la montée de niveau suppose une classe.

**C10 — La table et le solo n'ont rien en commun au départ**, alors que le monde, l'histoire et les règles sont les mêmes briques. Une table ne peut pas naître d'une carte générée avec son histoire.

## 3. Le principe proposé

**Un jeu de règles dit ce qu'il apporte ; le monde simule le reste.**

Chaque sujet où les règles et la simulation se croisent devient un **domaine**, et chaque domaine a une **source** : « les règles » (on lit les fiches du ruleset de la partie) ou « le monde » (la simulation le fait naître). Le jeu de règles choisi pose la source par défaut de chaque domaine. Changer une source à la main reste permis, et l'écran le marque « maison » : c'est l'outil de l'auteur, pas un produit à verrouiller. Un seul verrou : ce que le ruleset ne contient pas ne peut pas être demandé aux règles (pas de classes dans un jeu sans classes).

### 3.1 Trois profils

| Domaine | SRD 5.2 (libre) | D&D 2024 de l'auteur | Règles CreaDonjon |
|---|---|---|---|
| Progression | classes et niveaux | classes et niveaux, sous-classes du Manuel | compétences par la pratique, pas de classe |
| Espèces offertes | celles du SRD | SRD + les siennes (aasimar…) | celles du ruleset, en lots de dons |
| Longévité | celle des fiches | celle des fiches | réglable par espèce au départ, jusqu'à « sans âge » |
| Langues | cran `rules`, langues du ruleset | cran `rules`, langues du ruleset | cran `peoples`, nées du monde ; une compétence par langue |
| Objets et butin | fiches des règles, rien d'assemblé | fiches des règles ; assemblé au choix | butin assemblé |
| Prix | table des règles | table des règles ; denrées vivantes au choix | tout vient du monde |
| Magie | sorts des règles, emplacements | sorts des règles | magie composée, présence de la magie réglable, deux puits |
| Dieux et fois | panthéon libre, sans effet de règle | idem | doctrine du monde (V4-384), dieux qui répondent ou non |
| Société, histoire, intrigues, météo, nature | le monde | le monde | le monde |

La dernière ligne ne dépend d'aucun jeu de règles : c'est le socle commun, et le gros des quatorze réglages du monde y reste tel quel.

Le profil se **déduit** de ce que le ruleset contient et de ce que la base sait déjà (`is_official_base`, `content_origin`, `base_system` qui connaît `custom`) : aucune migration pour commencer.

### 3.2 Le nom

« Règles CreaDonjon 2026 » date le nom dès l'an prochain. Proposition : **« Règles CreaDonjon »**, la version se lit dans le ruleset. À l'auteur de trancher.

## 4. Le chemin proposé

Cinq étapes, dans l'ordre des dépendances. Chaque étape a des défauts qui permettent de passer ; « Lancer » est offert dès la première.

```
1. La façon de jouer ─▶ 2. Les règles ─▶ 3. Le monde ─▶ 4. Son histoire ─▶ 5. La partie ─▶ Résumé ─▶ Lancer
   solo, table,           SRD, D&D 2024,    neuf, importé,   âge, peuples       mort, faim,     ce qui est
   à distance             CreaDonjon        copié, vierge    et espèces,        récit, plume,   fixé / ce qui
                          + sources par     carte, graine    langues, fois,     contenus        se change
                          domaine                            magie, société     matures         en jeu
                                                                                                    │
                                              personnage ◀──────────────────────────────────────────┘
                                              (questionnaire, puis ouverture en solo)
```

1. **La façon de jouer.** Solo, table, à distance. Elle retire des étapes ce qui ne la concerne pas (la plume, la destinée et la mort définitive ne valent qu'en solo).
2. **Les règles.** Le jeu de règles, puis le tableau des domaines avec leur source, déjà rempli par le profil. C'est ici que se voit « avec le SRD, les langues et le butin suivent les règles ».
3. **Le monde.** Les quatre départs d'aujourd'hui, la graine, la carte. Rien n'y change, sinon que les règles sont déjà connues.
4. **Son histoire.** L'âge du monde, les peuples et leur espèce (pris dans le ruleset de la partie, longévité réglable), puis ce que l'histoire simule, rangé par domaine. Les domaines confiés aux règles n'y montrent pas leurs réglages.
5. **La partie.** Ce qui se change en jeu : difficulté, survie, récit, contenus matures, calendrier et date de départ.
6. **Le résumé.** Deux colonnes : « fixé à la création » et « se change en jeu ». Un seul bouton, une seule écriture ; un échec se dit et rien n'est créé à moitié.

La table prend le même chemin, plus court : les étapes 3 et 4 peuvent se réduire à « monde vierge », comme aujourd'hui.

## 5. Ce qu'il faut construire

| Ordre | Ticket | Quoi |
|---|---|---|
| 1 | V4-415 (Fable) | La spec `specs/debut-de-partie.md` et les esquisses des cinq étapes |
| 2 | V4-416 (Opus) | Le profil d'un jeu de règles et les domaines, dans le noyau |
| 3 | V4-417 (Opus) | Un registre des réglages : où chacun vit, fixé ou non, son domaine, son défaut par profil |
| 4 | V4-418 (Opus) | Choisir ses règles pour tout départ, carte générée et importée comprises |
| 5 | V4-419 (Opus) | Les espèces des peuples lues dans le ruleset de la partie, longévité réglable |
| 6 | V4-420 (Opus) | Les langues des règles lues dans le ruleset de la partie, cran par défaut selon le profil |
| 7 | V4-421 (Opus) | Une seule écriture au lancement |
| 8 | V6-22 (Sonnet) | L'écran en étapes |
| 9 | V6-23 (Sonnet) | La table prend le même chemin ; une seule porte pour le solo |
| 10 | V5-52 (Opus) | Créer un personnage sans classe (attend les tickets des règles sans classes) |

V4-418, 419, 420 et 421 corrigent des défauts réels d'aujourd'hui et ne dépendent pas de l'écran : ils peuvent partir dès le oui de l'auteur sur l'ADR 0219. Les réglages promis ailleurs (butin, présence de la magie, dieux, budget de dons) se branchent ensuite sur le registre de V4-417, chacun par son propre ticket.

## 6. Ce que l'auteur doit trancher

1. Le principe (une source par domaine, posée par le jeu de règles, modifiable à la main) : ADR 0219.
2. Le tableau du §3.1, colonne par colonne.
3. Le nom de ses règles.
4. La table suit-elle le même chemin que le solo (recommandé), ou garde-t-elle sa ligne sur l'accueil ?
