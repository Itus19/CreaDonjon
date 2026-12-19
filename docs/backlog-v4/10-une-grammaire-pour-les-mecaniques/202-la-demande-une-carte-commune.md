# ☐ V4-202 — La demande : une seule carte pour toute question posée par le jeu · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** Sauvegarde, réaction, attaque d'opportunité, action prête, chute, échange de Vigilant : treize composants à la table et cinq en solo, trois endroits, cinq façons de dire non. Une fois le ticket fait, un composant `CarteDeDemande` et un type commun de demande existent, avec l'anatomie du §2.1 de la grammaire ; rien n'est encore branché dessus.

**À faire.**
- Forme : la demande (§2.1).
- **Maquette d'abord** (table, téléphone, solo, plusieurs demandes empilées), validée par l'auteur.
- Un type de vue commun (genre, personne, phrase, jet et DD, « changerait l'issue », réponses, vrai dé) dans `lib/`, alimenté par les vues déjà lues : aucune route nouvelle, aucune lecture de plus (`docs/CABLAGE.md` C1, `docs/QUOTAS.md`).
- Le composant ne charge rien ; la coque reste `FenetreDeDemande` (modale, feuille) et la carte du fil en solo.
- Les libellés du §4 dans `messages/`.
- Règles 5 et 8 : la vue reste filtrée côté serveur, le serveur lance les dés.

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [ ] Les cinq genres de demande d'aujourd'hui s'expriment dans le type commun (tests de conversion).
- [ ] La carte rend les quatre étages dans l'ordre, avec « Passer » ou « Plus tard » à droite (test de rendu).
- [ ] La planche « Mécaniques » montre la carte.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-200, V4-201.

**Ce qui a été fait** (à remplir à la clôture).
