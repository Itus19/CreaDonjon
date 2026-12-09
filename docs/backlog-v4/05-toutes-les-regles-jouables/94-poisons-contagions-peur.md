# ☐ V4-94 — Poisons, contagions magiques, peur et tension mentale · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** Les quatorze poisons du SRD sont dans les données (`data/srd/srd-2024.json`, « Poisons ») et personne ne les lit ; les contagions magiques, la peur et la tension mentale de la « Boîte à outils » n'ont aucun code. Une fois le ticket fait, ces afflictions se jouent : une exposition, une sauvegarde, un effet qui dure, une façon d'en sortir.

**Ce ticket ne refait pas** : les plantes toxiques et leurs sosies (V4-77, qui **se sert** des gabarits de poison posés ici) ; l'état Empoisonné et l'état Effrayé (V4-56) ; les épidémies qui frappent une ville dans l'histoire du monde (déjà simulées) ; le moral des PNJ au combat (décision du 28 novembre) ; la psyché (V3.2-40) ; le marché noir (V4-88), où un poison pourra s'acheter.

**À faire.**
- D'abord vérifier l'état réel de chaque règle (le relevé vient d'une recherche dans le code, pas d'un essai) et corriger sa ligne.
- Noyau pur, tests d'abord (`src/core/rules`). Les dés viennent du serveur ; le moteur choisit la compétence et le DD (règle 8, ADR 0104). Les faits du tour disent le résultat en mots, l'IA raconte (ADR 0148).
- Les chiffres du SRD vont dans `data/srd/`, pas dans le code.
- **Poisons** : les quatre voies (contact, ingestion, inhalation, blessure) ; chaque poison du SRD en donnée, avec son DD, son effet et sa durée ; enduire une arme ou des munitions ; acheter (prix du SRD, selon la loi du lieu) ; récolter sur une créature morte ou neutralisée (test, risque de s'empoisonner).
- **Contagions magiques** : les trois exemples du SRD en donnée ; l'incubation, les sauvegardes répétées, la guérison par le repos ou la magie. Rien ne relie encore une épidémie de ville à un personnage : ce ticket pose seulement la règle sur une créature.
- **Peur et tension mentale** : les DD d'exemple, l'effet, les effets prolongés et leur fin. À la table, le MJ les déclenche ; en solo, seulement devant ce que le SRD cite, jamais sur une idée de l'IA.
- Ce que le personnage ne sait pas ne part pas au navigateur (règle 5) : un poison ingéré à son insu ne se voit qu'à son effet.

**Sous-tâches Haiku** : libellés ; lancer les vérifications.

**Critères d'acceptation**
- [ ] Chaque poison du SRD est lu depuis les données et s'applique par sa voie, avec son DD et sa durée (tests).
- [ ] Une arme enduite n'empoisonne qu'un coup qui touche, et la dose part (test).
- [ ] Récolter un poison demande le test de la règle ; l'échec de 5 ou plus empoisonne (test).
- [ ] Une contagion suit ses sauvegardes jour après jour et se termine comme la règle le dit (test).
- [ ] Un poison que le personnage ignore avoir bu n'apparaît pas dans ce que reçoit le navigateur (test).
- [ ] Les lignes de ce ticket dans `docs/couverture-regles-generales.md` sont à jour.
- [ ] Aucun chiffre de règle n'est écrit en dur hors des données ; aucun texte hors SRD n'entre dans Git.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** Rien. V4-56 pour les états, s'il est fait ; V4-77 attend ce ticket pour ses plantes toxiques.

**Ce qui a été fait** (à remplir à la clôture).
