# ☑ V5-71 — Le premier démarrage : les règles et l'écran d'attente · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [01-la-base-sur-le-poste](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une base neuve est vide. Une fois le ticket fait, la première ouverture importe le SRD et ses données (V5-3) derrière l'écran de démarrage, qui dit où il en est.

**À faire.**
- Les données de règles officielles dans le paquet, prêtes à importer ; les scripts d'import du dépôt ne sont pas livrés.
- Une étape de plus dans l'écran de démarrage, avec son avancement ; reprise propre si la personne ferme au milieu.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une base neuve porte autant de fiches officielles qu'un import fait à la main.
- [x] Fermer en plein import puis rouvrir finit l'import, sans doublon.

**Dépend de.** V5-70, V5-75.

**Ce qui a été fait** (1er janvier 2027).

- **Le fichier** : `npm run regles` monte une base neuve, y passe l'import du SRD, les scripts qui le suivent et les traductions, puis en tire un fichier de 19 206 lignes (23 Mo, compressé par l'installateur). La construction le refait à chaque version.
- **La pose** : en une transaction, environ trois secondes, à la première ouverture puis seulement quand les règles changent. ADR 0236.
- **Essayé** : 3 432 fiches et 11 746 blocs, comme un import fait à la main, et la base reçue redonne le fichier à l'octet près. Postgres tué en pleine pose : l'ouverture suivante finit, sans doublon. Une fiche retouchée garde son identifiant ; une fiche retirée s'en va.
- **L'écran de démarrage** dit la mise à niveau et la pose des règles. Il ne montre pas de pourcentage : l'étape est trop courte. Il ne se voit pas tant que la base est éteinte (V5-72).
