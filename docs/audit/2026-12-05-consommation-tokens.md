# Audit — ce que coûte une session Claude sur CreaDonjon (5 décembre 2026)

Ticket : [V3.2-148](../backlog-v3.2/16-outillage-claude/148-analyser-ce-que-coute-une-session.md). Question de l'auteur : rendre le projet moins gourmand en jetons Claude (délégation, organisation des fichiers `.md`, etc.).

**Unité.** Les jetons sont estimés à partir de la taille des fichiers, à raison d'environ **3,5 caractères par jeton** pour du français. C'est un ordre de grandeur, suffisant pour comparer.

---

## 1. Le constat en une phrase

Une session ne coûte pas cher parce que `CLAUDE.md` est long, mais parce que **`CLAUDE.md` envoie lire des documents entiers** : un ticket ordinaire (un écran et une route) fait charger **100 000 à 160 000 jetons de documentation** avant la première ligne de code, et ce contexte est ensuite relu à chaque tour. La délégation, prévue pour alléger la session principale, n'est presque plus utilisée depuis le 26 novembre.

---

## 2. Ce qui est lu, et combien

### Ce qui est chargé à chaque session, quoi qu'on fasse

| Source | Taille | Jetons |
|---|---|---|
| `CLAUDE.md` (221 lignes) | 18 Ko | ~5 000 |
| Mémoire du projet, index `MEMORY.md` (lu par chaque fil du projet) | 8 Ko | ~2 200 |
| Descriptions des skills et des agents | 1 Ko | ~300 |

Dans `CLAUDE.md`, la plus grosse part est la **table des documents de référence** (4,6 Ko, 26 lignes), puis les règles absolues (4 Ko). « Saisir des règles » (1 Ko) ne sert que quand l'auteur saisit des règles, et « Répartition par modèle » (1,2 Ko) répète le skill `deleguer`. La documentation de Claude Code conseille de rester **sous 200 lignes** ([mémoire](https://code.claude.com/docs/en/memory)).

### Ce que `CLAUDE.md` fait lire selon le ticket

| Document | Taille | Jetons | Quand `CLAUDE.md` le demande |
|---|---|---|---|
| `docs/SCHEMA.md` | 120 Ko | **~34 000** | « Avant toute migration ou requête » et, dans la méthode, **avant chaque ticket** (« vérifie qu'il ne contredit rien dans `docs/SCHEMA.md` ») |
| Planche du catalogue (`docs/catalogue/*.dc.html`) | 117 à 345 Ko | **33 000 à 98 000** | Avant de créer ou modifier un élément d'interface (`OutilsMJ.dc.html` : 345 Ko) |
| `docs/SECURITE.md` | 48 Ko | ~13 800 | Toute route, action, migration, variable, dépendance. Seul le §2 (la liste de contrôle, ~2 Ko) sert à coder |
| Fichier de partie du backlog V3.2 | 5 à 43 Ko | jusqu'à ~12 000 | « Ne lis que le fichier du ticket en cours » : le fichier entier, avec tous ses tickets déjà faits (`09-ecran-de-jeu.md` : 21 ☑ pour 6 ☐) |
| `docs/CHARTE-UI.md` | 33 Ko | ~9 400 | Tout code d'interface |
| `docs/CABLAGE.md` | 31 Ko | ~9 000 | Tout écran, hook, route lue par un écran |
| `docs/BACKLOG_V3.2.md` (index) | 30 Ko | ~8 400 | Au début de chaque tâche. 147 lignes de table, dont ~120 tickets déjà ☑ |
| `docs/QUOTAS.md` | 20 Ko | ~5 600 | Tout chargement, route, test contre la base |
| `docs/ARCHITECTURE.md` | 16 Ko | ~4 500 | Si le code est inconnu |

Un ticket « écran + route » coche presque toutes les lignes : **~100 000 jetons** sans planche, **~130 000 à 200 000** avec. Sur un modèle Opus, c'est l'essentiel de la dépense, et la session la relit (en cache, moins cher mais compté) à chaque tour suivant.

### De l'histoire mêlée aux règles

Plusieurs documents de règles portent leur propre historique, relu à chaque fois sans servir au code du jour :

| Section | Taille | Nature |
|---|---|---|
| `SECURITE.md` §3, registre des failles | 32 Ko (~9 000 jetons) | Historique daté des failles corrigées |
| `CABLAGE.md` §3, mesures « avant » du 11 octobre, et §7, recâblage | 15 Ko (~4 300) | Mesures et chantier terminés |
| `CHARTE-UI.md` §7 et §8, état des correctifs et raison d'être | 8 Ko (~2 300) | Correctifs faits en septembre |

Soit ~55 Ko (~15 000 jetons) d'archives dans des fichiers que `CLAUDE.md` fait lire en entier.

### Les 121 ADR n'ont pas d'index

`CLAUDE.md` dit de lire `docs/adr/` avant de « corriger » ce qui semble étrange. Il y a 121 ADR (700 Ko) et aucun sommaire : la session ouvre des ADR au hasard des noms de fichiers ou fait des recherches successives.

### Les sorties de commande

`npm run test` lance la suite complète, unitaire **et** intégration contre la vraie base : 25 minutes et plus dans le nuage (mémoire du projet), et une sortie qui entre entière dans le contexte. Le journal des délégations relève déjà un sous-agent qui a lancé toute l'intégration malgré la consigne (V3.1-25). Il n'existe pas de script `test:unit` : il faut se souvenir de `npx vitest run --project unit`.

---

## 3. La délégation

### Ce qui est en place

Deux sous-agents (`dev-sonnet`, `aide-haiku`), un skill `deleguer` bien conçu (tri, brief, relecture, journal) et une autorisation durable dans `CLAUDE.md`. Le journal `docs/DELEGATIONS.md` compte une centaine de délégations entre le 13 octobre et le 24 novembre.

### Ce qui ne marche plus

1. **On ne délègue presque plus.** Une seule ligne au journal depuis le 24 novembre (G-3, le 26), alors que ~50 commits sont arrivés depuis le 20 novembre. Le travail se fait désormais dans des fils de projet, où la session Opus fait tout elle-même.
2. **83 % des tickets V3.2 sont marqués « Opus »** (96 contre 19 « Sonnet »). Le tri est donc fait d'avance vers le modèle le plus cher, souvent pour des tickets d'interface ou de branchement que la V3.1 confiait à Sonnet sans souci (journal : la plupart « relu » ou « corrigé » localement).
3. **Le brief de `dev-sonnet` pointe vers les anciens backlogs.** `.claude/agents/dev-sonnet.md` lui dit de chercher le ticket dans `BACKLOG_V3.1.md` ou `BACKLOG_V3.md` ; le skill `deleguer` donne un modèle de brief en V3.1 et V3. Un ticket V3.2 délégué tel quel fait chercher le sous-agent.
4. **Les sous-agents lancent `npm run test`**, que leur fiche exige, donc la suite d'intégration contre la vraie base.
5. **Les planches coûtent cher même à Haiku** : 43 000 à 147 000 jetons par mise à jour de planche, parce que la planche est un seul fichier HTML de 100 à 345 Ko à lire en entier.

### Ce qui marche

Quand la délégation est utilisée, elle tient sa promesse : Sonnet s'arrête à bon droit sur les vraies questions, et Opus corrige localement. Les comptes rendus courts évitent de recopier du code dans le contexte d'Opus.

---

## 4. Les leviers, du plus rentable au moins rentable

| # | Levier | Économie estimée | Effort | Risque |
|---|---|---|---|---|
| 1 | Lire **une section**, pas un document : `SCHEMA.md` par tables touchées, `SECURITE.md` §2 seul, le ticket seul (petit script `npm run ticket -- V3.2-147`) | 30 000 à 60 000 jetons par ticket | Petit | Nul : mêmes règles, lues autrement |
| 2 | Déléguer à nouveau dans les fils : vérifications et tests à `aide-haiku` (les journaux de test restent hors du contexte d'Opus), tickets d'interface à `dev-sonnet`, et **reclasser** les tickets ☐ marqués Opus sans raison | 50 à 70 % du coût d'un ticket délégué (prix Sonnet et Haiku) | Petit | Faible : la relecture d'Opus reste |
| 3 | Sortir l'histoire des documents de règles (registre des failles, mesures d'octobre, correctifs de septembre) vers `docs/historique/` | ~15 000 jetons par ticket qui les lit | Petit | Nul |
| 4 | Index des tickets **ouverts** en tête de `BACKLOG_V3.2.md`, tickets ☑ dans une table à part ; index d'une ligne par ADR (`docs/adr/README.md`) | ~6 000 par session, et des recherches d'ADR en moins | Petit | Nul |
| 5 | Alléger `CLAUDE.md` sous 200 lignes : la table des documents devient des **règles à chemins** (`.claude/rules/*.md` avec `paths:`, chargées seulement quand la session touche `supabase/migrations/**`, `src/core/**`, `src/components/**`…) ; « Saisir des règles » devient un skill | ~2 500 par session, et les consignes arrivent au moment où elles servent | Moyen | Moyen : une règle à chemin n'est plus vue hors de son dossier ; les 24 règles absolues restent dans `CLAUDE.md` |
| 6 | Découper les planches du catalogue (une section par fichier, ou un sommaire avec ancres) | 30 000 à 90 000 par planche touchée | Moyen | Faible, mais touche l'outil de prévisualisation du catalogue |
| 7 | Un fil par ticket ou par chantier, plutôt qu'un fil qui enchaîne les tâches ; élaguer l'index de la mémoire du projet en pointeurs d'une ligne | Variable : un fil long relit tout son passé à chaque tour | Nul (habitude) | Nul |

Le levier 1 et le levier 2 font à eux deux l'essentiel du gain : ce sont les gros documents lus en entier et le modèle utilisé pour tout.

---

## 5. Ce qu'il ne faut pas faire

- **Raccourcir les règles absolues** ou les déplacer hors de `CLAUDE.md` : elles protègent la sécurité et l'architecture, et leur coût (~1 200 jetons) est faible.
- **Fusionner les documents** pour en avoir moins : un gros fichier coûte plus qu'un petit fichier ciblé.
- **Déléguer la conception, la RLS, les migrations ou les prompts** : le skill `deleguer` a raison de les garder à Opus.
- Ajouter un outil tiers d'optimisation : les leviers ci-dessus ne demandent aucune dépendance.

---

## 6. Suite proposée

Les leviers deviennent des tickets du backlog V3.2, dans `docs/backlog-v3.2/16-outillage-claude/` : V3.2-149 (lire une section, sans regret), 150 (déléguer à nouveau), 151 (séparer règle et histoire, index), 152 (`CLAUDE.md` et règles à chemins), 153 (planches découpées). L'auteur choisit lesquels appliquer.

Sources : [mémoire de Claude Code](https://code.claude.com/docs/en/memory), [fenêtre de contexte](https://code.claude.com/docs/en/context-window), [skills](https://code.claude.com/docs/en/skills), [sous-agents](https://code.claude.com/docs/en/sub-agents).
