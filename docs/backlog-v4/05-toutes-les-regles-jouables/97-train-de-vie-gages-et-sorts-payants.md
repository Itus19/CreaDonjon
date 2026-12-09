# ☐ V4-97 — Train de vie, personnes à gages et sorts payants · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** Trois règles de l'équipement n'ont aucun code : le train de vie (ce que coûte chaque jour selon le niveau de vie choisi), les personnes à gages (2 po par jour pour une personne qualifiée, 2 pa sinon) et les sorts payants (le prix d'un sort lancé par un PNJ, selon son niveau et la taille du lieu). Une fois le ticket fait, on peut les payer en jeu, et le moteur tient les comptes.

**Ce ticket ne refait pas** : le commerce (ADR 0110, `trade.ts`), la carte et les tarifs d'un lieu (`priceList.ts`, V4-80), les prix selon le lieu (V4-83 à V4-88), la monnaie et la dette (V4-48), les compagnons (ADR 0130), l'aide à la fabrication (V4-89), la vie des PNJ et leurs métiers (`specs/vie-du-monde.md`).

**À faire.**
- D'abord vérifier l'état réel de chaque règle (le relevé vient d'une recherche dans le code, pas d'un essai) et corriger sa ligne.
- Noyau pur, tests d'abord (`src/core/rules`). Les dés viennent du serveur ; le moteur choisit la compétence et le DD (règle 8, ADR 0104). Les faits du tour disent le résultat en mots, l'IA raconte (ADR 0148).
- Les chiffres du SRD vont dans `data/srd/`, pas dans le code.
- **Train de vie** : un réglage du personnage (misérable à aristocratique), payé à la semaine au prix par jour de la table, hors logement déjà payé à part. Le SRD ne lui donne aucune conséquence chiffrée : le moteur le donne seulement à raconter et à l'accueil des PNJ. Facultatif en solo, comme la faim et la soif, et modifiable en cours de partie.
- **Personnes à gages** : engager un PNJ présent dont le métier convient, au tarif du SRD ; il fait une tâche de son métier (porter, garder, guider, aider à fabriquer). Son refus ou son départ suivent ce que le moteur sait de lui.
- **Sorts payants** : un PNJ lanceur présent lance un sort de sa fiche contre le prix de la table ; le niveau de sort offert dépend de la taille du lieu (village, bourg, ville). Le sort se résout par le chemin commun.
- Esquisses d'abord si un écran change.

**Sous-tâches Haiku** : libellés ; lancer les vérifications.

**Critères d'acceptation**
- [ ] Dix jours en ville avec un train de vie modeste coûtent dix fois le prix par jour de la table (test).
- [ ] Une personne à gages qualifiée coûte 2 po par jour et compte comme aide maîtrisant son outil dans V4-89, si ce ticket est fait (test).
- [ ] Un sort de niveau 3 n'est pas offert dans un village ; dans une ville, il coûte le prix de la table plus ses composantes (tests).
- [ ] Les lignes de ce ticket dans `docs/couverture-regles-generales.md` sont à jour.
- [ ] Aucun chiffre de règle n'est écrit en dur hors des données ; aucun texte hors SRD n'entre dans Git.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** Rien. V4-85 pourra faire varier ces prix selon le lieu.

**Ce qui a été fait** (à remplir à la clôture).
