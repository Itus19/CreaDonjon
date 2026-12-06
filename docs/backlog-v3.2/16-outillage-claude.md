# Backlog V3.2 — 16. L'outillage de Claude : dépenser moins de jetons

Demande de l'auteur (5 décembre) : analyser la structure du projet pour le rendre moins gourmand en jetons Claude (déléguer les tâches, organisation des fichiers `.md`, etc.).

Ces tickets ne touchent pas l'application : ils touchent `CLAUDE.md`, `docs/`, `.claude/` et `package.json`. Aucune règle absolue ne change ; seule la façon de les lire change.

L'analyse et ses chiffres : [`docs/audit/2026-12-05-consommation-tokens.md`](../audit/2026-12-05-consommation-tokens.md).

---

### ☑ V3.2-148 — Analyser ce que coûte une session, et proposer les changements · `S` · sans modèle IA · Modèle conseillé : Opus

- Mesurer ce qui est chargé à chaque session (`CLAUDE.md`, mémoire du projet, skills) et ce que `CLAUDE.md` fait lire selon le ticket.
- Relever l'histoire mêlée aux documents de règles, l'absence d'index des ADR, le coût des sorties de test.
- Faire le bilan de la délégation d'après `docs/DELEGATIONS.md` et le marquage des tickets.
- Classer les leviers par gain, effort et risque ; en faire des tickets.

**Critères d'acceptation**
- [x] L'audit chiffre les principales sources de jetons, fichier par fichier.
- [x] Chaque levier dit son gain estimé, son effort et son risque.
- [x] Les leviers retenus sont des tickets ☐ de ce fichier, avec leurs critères.

---

### ☑ V3.2-149 — Lire une section, pas un document · `S` · sans modèle IA · Modèle conseillé : Sonnet

Le levier le plus rentable, sans risque : les mêmes règles, lues par morceaux.

- `package.json` : `npm run ticket -- V3.2-147` affiche le seul ticket demandé (du titre `### … V3.2-147 —` au titre suivant), quel que soit le backlog (V3, V3.1, V3.2). Script Node sans dépendance dans `scripts/`.
- `package.json` : `npm run test:unit` = `vitest run --project unit`, avec un reporter court qui ne détaille que les échecs.
- `CLAUDE.md`, « Méthode de travail » : « vérifie qu'il ne contredit rien dans `docs/SCHEMA.md` » devient « lis dans `docs/SCHEMA.md` les sections des tables que le ticket touche (sommaire au §0) ». La table des documents dit, pour `SECURITE.md`, « la liste de contrôle du §2 », pour le backlog, « le ticket seul (`npm run ticket`) ».
- `CLAUDE.md`, « Avant de dire qu'une tâche est terminée » : en itérant, `npm run test:unit` ou le fichier touché ; la suite complète une fois avant de pousser (inchangé).

**Critères d'acceptation**
- [x] `npm run ticket -- V3.2-140` n'affiche que V3.2-140 ; un numéro inconnu le dit et sort en erreur.
- [x] `npm run test:unit` ne lance aucun fichier `*.integration.test.ts`.
- [x] `CLAUDE.md` ne demande plus de lire un document entier quand une section suffit.

**Fait le 5 décembre** (PR #138) : `scripts/ticket.mjs` (V3, V3.1 et V3.2), `npm run test:unit` (5 255 tests, 90 s, aucun fichier d'intégration), `CLAUDE.md` renvoie aux sections de `SCHEMA.md`, au §2 de `SECURITE.md` et au ticket seul. Les planches du catalogue restent lues en entier jusqu'à V3.2-153.

---

### ☑ V3.2-150 — Déléguer à nouveau, avec des briefs à jour · `S` · sans modèle IA · Modèle conseillé : Opus

La délégation est en place mais n'est presque plus utilisée depuis le 26 novembre, et ses fiches pointent vers les anciens backlogs.

- `.claude/agents/dev-sonnet.md` et le skill `deleguer` : le ticket se trouve par `npm run ticket` (V3.2 d'abord) ; les tests se lancent par `npm run test:unit` ou le fichier touché, jamais `npm run test` (journal, V3.1-25).
- `.claude/agents/aide-haiku.md` : rendre un résumé de test de dix lignes au plus, pour que les journaux restent hors du contexte d'Opus.
- Reclasser les tickets ☐ du V3.2 marqués « Opus » qui ne touchent ni conception, ni RLS, ni migration, ni noyau, ni IA (écran d'après une planche décidée, branchement d'une route existante) : ils passent « Sonnet ». La liste est soumise à l'auteur avant d'être appliquée.
- `CLAUDE.md`, « Répartition par modèle » : rappeler que l'autorisation durable vaut aussi dans les fils de projet.

**Critères d'acceptation**
- [x] Plus aucune fiche d'agent ni le skill ne citent les backlogs V3 et V3.1 comme point d'entrée.
- [x] Les tickets à reclasser sont listés dans ce ticket.
- [ ] Le prochain ticket « Sonnet » est délégué et noté dans `docs/DELEGATIONS.md`.

**Dépend de.** V3.2-149 (`npm run ticket`, `npm run test:unit`).

**Fait le 5 décembre** (PR #138, accord de l'auteur : « fais les corrections »). Fiches `dev-sonnet` et `aide-haiku`, skill `deleguer` (ticket par `npm run ticket`, `test:unit` jamais `test`, planche lue par section, résumé de dix lignes, découpe d'un ticket « Opus »). Le reclassement a montré que le chiffre de 83 % tenait surtout aux tickets déjà faits : des 12 tickets ouverts, la plupart touchent vraiment le noyau, l'IA ou un filtre serveur. Proposés : V3.2-68 en Sonnet et V3.2-142 découpé (filtre serveur Opus, dessin Sonnet) ; les deux ont été codés par d'autres fils pendant ce ticket, le reclassement est donc sans objet. Le gain viendra donc surtout de la **découpe** des tickets Opus (écran à Sonnet, vérifications à Haiku), écrite dans le skill. Reste le troisième critère, au prochain ticket délégué.

---

### ☑ V3.2-151 — Séparer la règle de l'histoire, et indexer · `S` · sans modèle IA · Modèle conseillé : Sonnet

- Déplacer vers `docs/historique/` : le registre des failles de `SECURITE.md` (§3), les mesures « avant » et le recâblage de `CABLAGE.md` (§3 et §7), l'état des correctifs et la raison d'être de `CHARTE-UI.md` (§7 et §8). Chaque section déplacée laisse une ligne de renvoi ; les liens qui y pointaient sont corrigés.
- `docs/adr/README.md` : une ligne par ADR (numéro, titre, statut, ce qu'il remplace). `CLAUDE.md` renvoie à cet index plutôt qu'au dossier.
- `docs/BACKLOG_V3.2.md` : la table des tickets **ouverts** en tête ; les tickets ☑ dans une table « Terminés » en fin de fichier.

**Sous-tâches Haiku** : l'index des ADR (recopie des titres et statuts), la vérification des liens.

**Critères d'acceptation**
- [x] `SECURITE.md`, `CABLAGE.md` et `CHARTE-UI.md` perdent ensemble au moins 45 Ko sans perdre une règle (112 → 66 Ko).
- [x] Aucun lien Markdown cassé dans `docs/` (vérifié par une recherche des cibles).
- [x] L'index des ADR liste les 121 ADR et dit comment l'allonger.

**Fait le 5 décembre** (PR #138). `docs/historique/` reçoit le registre des failles (les 8 lignes encore ouvertes restent dans `SECURITE.md` §3), les mesures et le recâblage d'octobre, les correctifs de septembre de la charte (§7d et §7g, encore ouverts, y restent). `docs/adr/README.md` généré depuis les en-têtes des ADR. `BACKLOG_V3.2.md` : 17 tickets ouverts en tête, 135 terminés en fin de fichier ; les parties 14 et 16 ajoutées à « Où trouver un ticket ». Fait par Opus en direct : un script de quelques lignes coûtait moins qu'une délégation.

---

### ☑ V3.2-152 — `CLAUDE.md` sous 200 lignes, consignes chargées à la demande · `M` · sans modèle IA · Modèle conseillé : Opus

Claude Code charge un fichier de `.claude/rules/` qui déclare `paths:` seulement quand la session touche un fichier correspondant.

- Garder dans `CLAUDE.md` : langue, projet, les 24 règles absolues, le cap du solo, méthode, quand s'arrêter, ce qu'il ne faut pas faire, vocabulaire.
- La table des documents de référence devient des règles à chemins : `supabase/migrations/**` (SCHEMA, SECURITE §2), `src/core/**` (tests d'abord, `etude-regles-jouables`), `src/components/**` et `src/app/**` (CHARTE-UI, catalogue, CABLAGE), `src/server/ai/**` (ADR 0104, prompts), `src/app/api/**` et `src/server/**` (SECURITE §2, QUOTAS). `CLAUDE.md` garde une table réduite pour ce qui n'a pas de chemin (PDD, backlog).
- « Saisir des règles » devient un skill `saisir-regles`, chargé quand l'auteur demande une saisie.
- ADR qui note la décision et ce qui reste toujours chargé.

**Critères d'acceptation**
- [x] `CLAUDE.md` fait moins de 200 lignes et garde les 24 règles absolues, mot pour mot.
- [ ] Une session qui ouvre un fichier de `supabase/migrations/` voit la consigne SCHEMA et SECURITE §2 ; une session qui n'ouvre que du wiki ne la voit pas.
- [x] Aucune consigne ne disparaît : chaque ligne retirée de `CLAUDE.md` est retrouvée dans une règle, un skill ou un document.

**Dépend de.** V3.2-149, 151.

**Fait le 5 décembre** (PR #138, ADR 0134). `CLAUDE.md` : 198 lignes (221 avant), 15 Ko (18 avant), règles absolues inchangées. Cinq règles à chemins dans `.claude/rules/` : `base-et-migrations` (dont le SQL complet à montrer à l'auteur), `noyau`, `interface`, `routes-et-serveur`, `ia`. Skill `saisir-regles`. Chaque ligne retirée de la table des documents se retrouve dans une règle, la ligne `specs/*.md` ou l'index des ADR. Le deuxième critère suit la documentation de Claude Code ; il reste à le constater dans une vraie session (ouvrir une migration et voir la consigne arriver).

---

### ☐ V3.2-153 — Des planches du catalogue qu'on lit par section · `M` · sans modèle IA · Modèle conseillé : Sonnet

Une mise à jour de planche coûte 43 000 à 147 000 jetons même à Haiku, parce que la planche est un seul fichier HTML de 100 à 345 Ko (`OutilsMJ.dc.html`).

- Étudier d'abord comment l'aperçu du catalogue assemble les planches (`docs/catalogue/README.md`, `canvas.json`) ; proposer à l'auteur le découpage (un fichier par section, ou un sommaire avec ancres et une consigne d'édition par section) avant de déplacer quoi que ce soit.
- Le skill `deleguer` dit comment briefer une planche : le fichier de la section, jamais la planche entière.

**Critères d'acceptation**
- [ ] Aucune planche ne dépasse 60 Ko, ou chaque section se trouve par une recherche et se modifie sans lire le fichier entier.
- [ ] L'aperçu du catalogue s'affiche comme avant.

**Dépend de.** Choix de l'auteur sur le découpage.
