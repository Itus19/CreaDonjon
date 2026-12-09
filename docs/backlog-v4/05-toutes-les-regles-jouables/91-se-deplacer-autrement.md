# ☐ V4-91 — Se déplacer autrement : sauter, grimper, nager, ramper, voler, le terrain difficile · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** Le moteur compte les mètres d'un déplacement, mais toutes les façons de bouger coûtent pareil et aucune n'a sa règle. Une fois le ticket fait, sauter, grimper, nager, ramper, voler et traverser un terrain difficile suivent le SRD, sur le plan comme dans les zones abstraites.

**Ce ticket ne refait pas** : le budget de déplacement du tour (V4-64), Foncer (V4-66), les plans d'espace et leurs chemins (ADR 0132, `planPaths.ts`), l'allure de voyage entre deux lieux (ADR 0139, déjà jouée), la chute et ses dégâts (V4-92).

**À faire.**
- D'abord vérifier l'état réel de chaque règle (le relevé vient d'une recherche dans le code, pas d'un essai) et corriger sa ligne.
- Noyau pur, tests d'abord (`src/core/rules`). Les dés viennent du serveur ; le moteur choisit la compétence et le DD (règle 8, ADR 0104). Les faits du tour disent le résultat en mots, l'IA raconte (ADR 0148).
- Les chiffres du SRD vont dans `data/srd/`, pas dans le code.
- Le coût : grimper, nager et ramper coûtent un mètre de plus par mètre, sauf vitesse d'escalade ou de nage ; le terrain difficile aussi ; les coûts se cumulent.
- Sauter : longueur et hauteur d'après la Force, avec ou sans élan ; le saut prend sur le déplacement.
- Voler : vitesse de vol, vol stationnaire ; une créature jetée à terre ou immobilisée en vol tombe (la chute est dans V4-92).
- Se relever coûte la moitié de la vitesse : **fait par V4-68** (solo, personnage et PNJ ; ramper aussi) ; traverser l'espace d'une créature (alliée, ennemie, selon la taille) ; ne pas finir dans un espace occupé.
- Sur un plan, le mobilier et le sol disent où le terrain est difficile ; sans plan, le moteur le déduit du lieu (marais, éboulis, neige).
- Le DD d'une escalade ou d'une nage difficile reste celui de `fineDc.ts`.

**Sous-tâches Haiku** : libellés ; lancer les vérifications.

**Critères d'acceptation**
- [ ] Avec 9 m de vitesse, un personnage grimpe 4,5 m ; avec une vitesse d'escalade, 9 m (tests).
- [ ] Le saut en longueur d'un personnage de Force 14 avec élan suit la règle ; sans élan, la moitié (tests).
- [ ] Ramper en terrain difficile coûte trois mètres par mètre (test).
- [ ] Sur un plan, un chemin qui traverse un terrain difficile coûte plus que le détour quand le détour est plus court en coût (test).
- [ ] Les lignes de ce ticket dans `docs/couverture-regles-generales.md` sont à jour.
- [ ] Aucun chiffre de règle n'est écrit en dur hors des données ; aucun texte hors SRD n'entre dans Git.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-64.

**Ce qui a été fait** (à remplir à la clôture).
