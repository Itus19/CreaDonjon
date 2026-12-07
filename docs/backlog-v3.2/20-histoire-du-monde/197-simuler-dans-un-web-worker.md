# ☑ V3.2-197 — La simulation tourne dans un Web Worker, avec une barre d'avancement · `S` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** À 2 000 ans, le vrai moteur peut prendre quelques secondes : l'écran d'import ou de nouvelle partie ne doit pas geler.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Un Web Worker qui appelle le noyau, avec messages d'avancement par siècle.
- Une barre d'avancement à l'écran d'import et de nouvelle partie. **Esquisses d'abord**, choix de l'auteur avant de coder.

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12, et §9. **Esquisses d'abord** pour la barre d'avancement ; ne rien coder à l'écran avant le choix de l'auteur.

- **Le noyau ne sait pas qu'il est dans un worker** : il expose déjà `onYear`. Le fichier du worker (`src/app/...` ou `src/workers/`, hors de `src/core`, règle 19) appelle `runSimulation` et envoie un message par siècle : `{ type: "avancement", siecle, sur, compteParFamille }`, puis `{ type: "fini", chronique, resume, instantane }`, ou `{ type: "erreur", message }`.
- **Entrées et sorties validées** : le monde abstrait envoyé au worker et le résultat reçu passent par leurs schémas Zod (règle 4 pour l'action serveur qui écrit ensuite).
- **Annuler** : fermer l'écran ou relancer avec un autre âge du monde termine le worker (`terminate`) ; aucun résultat à moitié écrit, puisque l'écriture ne vient qu'après « fini ».
- **Sans worker** (tests, vieux navigateur) : le même code tourne dans le fil principal, par tranches d'un siècle rendues à l'écran entre deux tranches.
- **L'écriture** reste une seule action serveur, après le calcul (ADR 0109, G3) ; dire son poids dans `docs/QUOTAS.md`.
- **Accessibilité** : la barre est un `progressbar` avec sa valeur ; le texte dit le siècle en cours ; pas d'animation si la personne a demandé moins de mouvement.

*Tests.* Le protocole de messages (fonction pure qui transforme les appels `onYear` en messages) ; le repli sans worker rend le même résultat que le worker.

**Sous-tâches Haiku** : Planche du catalogue de la barre d'avancement.

**Critères d'acceptation**
- [ ] L'écran reste réactif pendant une simulation de 2 000 ans (à l'écran).
- [ ] L'avancement s'affiche siècle par siècle (à l'écran).

**Dépend de.** V3.2-186, V3.2-184.

**Ce qui a été fait** (à remplir à la clôture).

*Fait le 7 décembre.* Le noyau rend la simulation siècle par siècle (`runSimulationParSiecles`, `simulateHistoryParSiecles`, `azgaarFileToWorldExportParSiecles`, générateurs ; les fonctions d'avant les mènent au bout avec `aLaFin`, même résultat). `history/calculEnFond.ts` : le protocole (`messageDAvancement` : siècle, sur combien, comptes par famille ; `zMessageDuCalcul`, `zDemandeDeCalcul`) et `menerLeCalcul`, appelé par le worker (`lib/histoire/histoire.worker.ts`) et par le repli sans worker (une pause d'un tour de boucle entre deux siècles). `lib/histoire/calculerLHistoire.ts` lance l'un ou l'autre, `annuler` termine le worker ; `useCalculDeLHistoire` annule en quittant l'écran ; changer l'âge du monde annule aussi. La barre : esquisse C choisie par l'auteur, la frise qui se dessine (`components/shared/FriseDuCalcul.tsx`, catalogue « Écrans » `#frise-du-calcul`), à l'écran « Nouvelle partie » et, compacte, à l'import. Tests : `calculEnFond.test.ts` (5), `calculerLHistoire.test.ts` (3), `friseDuCalcul.test.ts` (3). Turbopack compile bien le worker (`turbopack-worker-*.js` au build). Les deux critères « à l'écran » attendent la vérification de l'auteur (fin de `docs/BACKLOG_V4.md`). Écart : la lecture d'une carte à l'écran « Nouvelle partie » (le résumé, avant de choisir l'âge) simule encore l'âge minimal dans la page.
