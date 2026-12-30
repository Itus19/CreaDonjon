# ☑ V4-262 — Le banc de partie entière : cent jours joués par un script, sans IA · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Personne ne sait ce que coûte un tour en entier, ni ce que la simulation montre vraiment à la personne qui joue (`docs/audit/2026-12-30-moteur-de-simulation.md` §4.3, §5.1). Une fois le ticket fait, une commande joue cent jours de jeu au cran « sans récit » (V4-225) et rend un relevé qu'on rejoue après chaque changement du moteur.

**À faire.**
- Un script `npm run apercu:partie`, contre la base **locale** (`supabase start`) ou les comptes de test, jamais en boucle contre la base en ligne (`docs/QUOTAS.md` §3). Il dit ce qu'il consomme.
- Un joueur automatique à graine fixe, sans IA : une journée type par archétype de jeu (habiter une ville : se lever, parler à trois présents, acheter, travailler, dormir ; voyager : prendre la route vers une ville voisine ; se battre une fois par semaine). Il passe par les mêmes services qu'un vrai tour (`turnLoop`), sans les contourner.
- Le relevé, par tour puis en somme : nombre de lectures et d'écritures en base, octets écrits, temps du moteur, taille de la scène ; et par jour de jeu : croissance de `entity_revisions`, de `session_events`, du bloc `generated_world`.
- Le relevé de ce qui s'est **montré** : chaque fait donné au récit ou à l'écran, rangé par la couche ou le module qui l'a produit (régime, événement de l'heure, de la semaine, rumeur, tamis du présent, nouvelle, intrigue, condition d'un PNJ, mœurs, loi, prix…). C'est l'entrée de V4-263.
- **Une page que l'auteur peut lire** (demande du 30 décembre) : les bancs d'aujourd'hui (`apercu:coherence`, `apercu:budget`) sortent du texte dans un terminal. Les trois commandes écrivent en plus un fichier HTML seul, hors du dépôt (`node_modules/.cache/` ou un chemin donné), sans serveur ni dépendance nouvelle. On y voit : les courbes du monde sur l'histoire (population, richesse, guerres, famines, bandes), chaque mesure du banc de cohérence avec sa fourchette et les écarts marqués, le temps par couche, puis pour la partie jouée le journal des jours et les faits montrés par couche. Les couleurs et les formes suivent `docs/CHARTE-UI.md` ; ce n'est pas un écran de l'app. Deux relevés se comparent côte à côte (avant et après un réglage).
- Le compte des requêtes se fait par un client Supabase enveloppé dans le script, pas dans le code de l'app.
- Règles : 8 (les dés restent au serveur), 12 (aucun appel d'IA).

**Sous-tâches Haiku** : mettre le relevé en tableau dans `docs/historique/`.

**Critères d'acceptation**
- [x] Cent jours joués de bout en bout, deux fois : même graine, même relevé des faits montrés.
- [x] Le tableau « un tour ordinaire, un tour d'arrivée en ville, un changement de saison, un passage d'année » : requêtes, octets, millisecondes.
- [x] La liste des couches du pas annuel dont aucun fait n'a été montré en cent jours.
- [x] La page HTML s'ouvre d'un double-clic, montre les écarts du banc de cohérence et compare deux relevés.
- [x] `docs/QUOTAS.md` cite la somme mesurée d'un tour.

**Dépend de.** V4-260 (sinon le banc mesure un défaut connu).

**Ce qui a été fait** (30 décembre 2026)

- **`npm run apercu:partie`** (`scripts/apercu-partie.mjs`, `scripts/partie/`) joue les vraies routes de l'app, empaquetées par esbuild avec un faux `next` et un client Supabase enveloppé : l'app n'a pas une ligne pour le banc. Il refuse toute base qui n'est pas locale, et range derrière lui (un seul compte, ses mondes effacés avant chaque passage).
- **Même graine, même partie** : hasard et identifiants semés, réponses remises dans l'ordre des demandes, lectures sans ordre triées par identifiant. Le premier passage mesure, le second suit d'où vient chaque phrase ; ils doivent montrer les mêmes faits, sinon le banc dit où ils divergent et sort en erreur.
- **La page HTML** est écrite par les trois bancs (`apercu:partie`, `apercu:coherence`, `apercu:budget`) : les courbes du monde, chaque mesure et sa fourchette, le temps par couche, le coût des tours, les faits par couche, le journal des jours. `--avec ancien.json` met deux relevés côte à côte.
- **Le relevé des cent jours** : `docs/historique/2026-12-30-banc-de-partie.md`. En bref : un tour ordinaire fait 126 requêtes et lit 890 Ko, le moteur y prend 43 ms ; les règles relues font le tiers du total ; **quinze couches sur vingt-quatre n'ont rien montré**.
- **Un défaut de l'app corrigé en route** : depuis la rue d'une ville, on ne pouvait pas prendre la route (`preparerLaRoute`, avec son test).
- **Durée** : environ 11 s par jour joué et par passage, soit 40 min pour cent jours deux fois ; dix jours suffisent pour comparer un réglage.
