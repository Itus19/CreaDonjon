# Le début de partie

Spécification du chemin qui paramètre une partie, solo ou table. Décision : ADR 0219 (acceptée le 31 décembre 2026). Audit : `docs/audit/2026-12-31-debut-de-partie.md`. Tickets : `docs/backlog-v4/18-le-debut-de-partie/`. Esquisses : `/mnt/project-files/debut-de-partie/esquisses.html` (forme A retenue, §7).

Ce document dit **quoi** régler, **dans quel ordre**, et **où c'est gardé**. Il ne décrit aucune mécanique de jeu : les sept formes de `specs/grammaire-des-mecaniques.md` ne s'appliquent pas, un réglage n'est pas une mécanique.

## 1. Le principe

Un jeu de règles dit ce qu'il apporte ; le monde simule le reste. Chaque sujet où les deux se croisent est un **domaine**. Chaque domaine a une **source** :

| Source | Sens |
|---|---|
| `regles` | On lit les fiches du ruleset **de la partie**. Jamais une table du code, jamais la base officielle d'office. |
| `monde` | La simulation le fait naître et le fait changer. |
| `sans` | Le sujet ne se joue pas (permis pour quelques domaines seulement). |

Le ruleset choisi a un **profil**, qui pose la source par défaut de chaque domaine. La personne peut changer une source ; l'écran marque alors la ligne « maison ». Un seul verrou : `regles` est refusé quand le ruleset ne contient pas ce qu'il faudrait lire.

## 2. Les domaines (liste fermée)

| Clé | Ce qu'il couvre | Sources permises | Fixé à la création | Ce que `regles` lit | Ce que `monde` fait |
|---|---|---|---|---|---|
| `progression` | Comment un personnage grandit | `regles` seul | oui | les classes du ruleset, ou ses compétences par la pratique s'il n'a pas de classe | — |
| `especes` | Les espèces offertes aux peuples et aux personnages | `regles` seul | oui | les fiches d'espèce du ruleset (lignages exclus pour les peuples) | — |
| `longevite` | Combien vit chaque espèce | `regles`, `monde` | oui | la longévité de la fiche | la valeur réglée par espèce à la création, gardée sur le peuple (`cultures.species`) |
| `langues` | Qui comprend qui | `sans`, `regles`, `monde` | non | les langues du ruleset (V4-420) | les langues nées de l'histoire (ADR 0216) |
| `objets` | D'où viennent les objets trouvés et vendus | `regles`, `monde` | non | les fiches d'objets du ruleset | le butin assemblé (ADR 0218, V4-404) |
| `prix` | Ce que coûtent services et denrées | `regles`, `monde` | non | les tables de prix du ruleset | les prix selon la ville (V4-85, V4-349) |
| `magie` | Comment on lance un sort, et qui le peut | `regles`, `monde` | oui | sorts et emplacements du ruleset | magie composée, présence de la magie (tickets des règles sans classes) |
| `fois` | Ce que les dieux et les cultes changent en jeu | `sans`, `monde` | non | — | la doctrine des fois (V4-384), des dieux qui répondent ou non |

Correspondance avec les réglages existants, que les tickets gardent tels quels :

- `langues` : `sans` = `langues: simple`, `regles` = `rules`, `monde` = `peoples`.
- `prix` : `regles` = `services: simple`, `monde` = `services: alive`. Le prix des denrées selon l'abondance (V4-85) a son réglage à lui, `denrees` : `rules` (le prix du livre partout ; les lois d'un État et du MJ y valent toujours) ou `scarcity`, qui est aussi le défaut des parties déjà créées. Il précise le domaine, dont la source reste dite par `services`.
- `objets` : le réglage `butin` de V4-404 (`manuel` = `regles`, `assemble` = `monde`).
- `fois`, `magie` côté `monde`, `longevite` côté `monde` : pas encore de réglage ; chacun arrive avec son ticket et s'inscrit au registre.

Tout le reste de la simulation (régimes, alliances, familles, travail, impôt, savoirs, coutumes, parole, ombre des lois, figures, guilde, intrigues, météo, nature) ne dépend d'aucun jeu de règles : c'est le **socle commun**, réglé à l'étape 4.

## 3. Les profils

Le profil se déduit, sans colonne nouvelle : `srd` si le ruleset est une base officielle ; `sans_classes` s'il ne contient aucune fiche de classe ; `dnd_personnel` sinon.

| Domaine | `srd` | `dnd_personnel` | `sans_classes` (« Règles CreaDonjon ») |
|---|---|---|---|
| `progression` | `regles` (classes) | `regles` (classes) | `regles` (pratique) |
| `especes` | `regles` | `regles` | `regles` |
| `longevite` | `regles` | `regles` | `monde` |
| `langues` | `regles` | `regles` | `monde` |
| `objets` | `regles` | `regles` | `monde` |
| `prix` | `regles` | `regles` | `monde` |
| `magie` | `regles` | `regles` | `monde` |
| `fois` | `sans` | `sans` | `monde` |

Tant qu'un domaine n'a pas son moteur côté `monde` (magie composée, fois, butin assemblé), l'écran montre le choix grisé avec « à venir », et le défaut retombe sur la source disponible.

Une partie créée avant V4-416 n'a pas de sources gardées : elle se lit avec celles qui redonnent son comportement (`langues` d'après son réglage, tout le reste `regles`, `fois: sans`).

## 4. Où c'est gardé

- Les sources : `campaigns.table_settings.sources`, un objet `{ domaine: source }`. La colonne est du JSON : aucune migration. L'objet entier est absent du schéma d'écriture, comme la graine. Il ne garde que les écarts à la lecture d'une partie d'avant (§3) ; `langues` et `prix` n'y sont jamais, parce que leur propre réglage, changeable en jeu, dit déjà leur source. `sourcesDeLaPartie` (`src/core/rules/profil.ts`) lit le tout. Une copie de monde garde les sources de sa partie d'origine.
- Chaque réglage garde son stockage d'aujourd'hui (réglages de table, carte du monde, calendrier). Le registre (V4-417) dit lequel.
- Une longévité réglée est gardée sur le peuple du monde ; la fiche de l'espèce n'est jamais touchée (règle 18), et rien de dérivé n'est gardé (règle 16). Bornes et cran « sans âge » : `specs/histoire-du-monde.md` §22.6.

## 5. Les étapes

« Lancer » est offert à chaque étape : tout a un défaut. Revenir en arrière ne perd rien.

| Étape | Réglages | Fixé à la création | Solo | Table |
|---|---|---|---|---|
| **1. La façon de jouer** | solo, table, à distance, les deux (`mode`, `play_style`) ; le nom de la partie | le mode | oui | oui |
| **2. Les règles** | le ruleset ; le tableau des domaines et de leur source | le ruleset, `progression`, `especes`, `longevite`, `magie` | oui | oui |
| **3. Le monde** | le départ (neuf, importé, copié, vierge) ; la graine ; la carte (étendue, forme des terres, nombre d'États) ; d'où vient le présent | tout | oui | oui (défaut : vierge) |
| **4. Son histoire** | l'âge du monde ; les peuples, leur espèce et leur longévité ; le socle commun (pouvoir et lois, alliances, familles, travail, impôt et armée, savoirs, coutumes, parole, ombre des lois, figures, guilde et rangs) ; les réglages des domaines confiés au monde | l'âge, les peuples | oui | oui, sauf monde vierge |
| **5. La partie** | calendrier et date de départ ; mort définitive, faim et soif, train de vie, imprévus sur la route, composantes coûteuses ; intrigues et destinée ; noms de la nature ; le récit (cran, ton, issue des jets), la plume, les contenus matures | le calendrier | oui | réduit : calendrier, ce que les joueuses modifient, inspiration, niveau « Joueurs », finir son tour, plan à distance |
| **Résumé** | deux colonnes, « fixé à la création » et « se change en jeu » ; les écarts « maison » rappelés | — | oui | oui |

Règles d'affichage :

- Un domaine confié aux règles **ne montre pas** ses réglages de simulation à l'étape 4 ; la ligne dit « suit les règles » et renvoie à l'étape 2.
- Changer de ruleset remet les sources du profil. Si la personne en avait changé une, l'écran demande confirmation et dit lesquelles.
- Un monde copié garde ses règles, son calendrier et son histoire : les étapes 2 et 4 se montrent en lecture seule, et le disent.
- Un monde vierge n'a ni carte ni histoire : l'étape 4 se réduit au socle commun, qui vaudra quand le monde aura des villes.
- Ce qui vaut « dès l'année suivante » (réglages de l'histoire) ou « dès la semaine suivante » (intrigues) le dit sous la commande, comme aujourd'hui.

## 6. Le lancement

Une seule écriture (V4-421) : le monde, sa campagne, son calendrier, ses réglages de table (sources comprises) et ses réglages du monde partent ensemble. Si une partie de l'écriture échoue après la création du monde, l'écran le dit et propose de la refaire avant d'entrer. Coût : rien de plus qu'aujourd'hui, les mêmes lignes en moins d'appels (`docs/QUOTAS.md`).

Après le lancement, rien ne change : choix du personnage, questionnaire, puis l'ouverture en solo.

## 7. L'écran

Deux formes ont été esquissées. **A, retenue** : les étapes à la suite, une frise en haut, un volet de résumé à droite qui se remplit à mesure. **B** : un écran à onglets, tout visible d'un clic. A l'emporte parce que l'ordre des dépendances y est porté par l'écran lui-même ; B laisse régler l'histoire avant les règles, ce qui est le défaut d'aujourd'hui. Sous 900 px de large, le résumé passe sous l'étape (ADR 0192).

Éléments du catalogue réutilisés : `Section`, `Choix`, `Dropdown`, `FriseDuCalcul`, `PeuplesDeLaCarte`, `MondeNeuf`, `SectionTemps`. Élément nouveau : la frise des étapes et la ligne de domaine (une source parmi deux ou trois, une marque « maison »), à ajouter au catalogue par V6-22.

Retouches demandées par l'auteur le 31 décembre, portées dans l'esquisse et à suivre par V6-22 :

- **Aucun cercle à cocher natif.** Un choix parmi plusieurs est une carte cliquable (bord et losange d'accent pour celle qui est prise), en grille qui passe à la ligne.
- **L'étape 4 explique.** Chaque réglage du socle montre ses options côte à côte, chacune avec sa phrase, et sous elles une ligne « En jeu : » qui donne un exemple concret du cran choisi. Les réglages sont rangés en trois groupes (le pouvoir, la société, les échanges et les idées). En tête : « Tout simple », « Tout vivant », et une jauge qui dit combien sont vivants et ce que cela coûte au calcul de l'histoire.
- **Le mot est « étape »**, jamais « marche ».
- **Toutes les espèces du jeu de règles sont listées** à l'étape 4, chacune avec sa présence dans ce monde (absente, rare, au hasard, courante, dominante) et sa longévité. On ne donne pas une espèce à chaque peuple : les peuples naissent de la carte et de l'histoire, qui leur tire une espèce d'après ces parts, à graine fixe. Le choix peuple par peuple ne reste, replié, que pour une carte importée qui a déjà ses peuples.
- **Le curseur de l'âge du monde** est aux couleurs de l'app (piste fine, losange d'accent), avec quatre repères nommés.
- **Les réglages de carte** (étendue, forme des terres, nombre d'États) restent à l'étape 3, sans chiffres : leur liste et leurs échelles appartiennent au moteur de carte (backlog V5, thème 3) et seront revues avec lui.
- **Rien ne dépasse** : une rangée de choix passe à la ligne dans sa colonne (la guilde a cinq options).

Le volet « Réglages » en cours de partie lit le même registre : il montre ce qui se change en jeu, et en lecture seule ce qui est fixé.

## 8. Ce que la spec ne tranche pas

- La présence de la magie, les dieux, le budget de dons et de défauts : tickets des règles sans classes ; ils s'inscrivent au registre.
- Le nom définitif des règles de l'auteur ; la spec dit « Règles CreaDonjon ».
