# ☑ V4-51 — Les artefacts deviennent des objets jouables, puissants ou seulement convoités · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'histoire fait déjà naître des épées, des reliques et des couronnes (`src/core/worldgen/history/artefacts.ts`, V3.2-199), mais ce sont des pages sans chiffres, et jamais plus de douze par genre. L'auteur veut (8 décembre) qu'un artefact s'équipe et serve, avec des propriétés plus ou moins rares selon son origine et son but : la couronne d'un roi-mage porte une magie à la mesure de ce roi. Et qu'à l'inverse certaines histoires déforment la réalité : un objet peut n'avoir de valeur que pour celles et ceux qui veulent le posséder.

**À faire.**
- **Fable d'abord** : une section de `specs/histoire-du-monde.md` qui fixe comment l'origine donne la puissance, et la table qui relie un genre d'origine à des propriétés du ruleset.
- **Deux valeurs séparées par artefact** :
  - **Ce qu'il est** : sa puissance réelle, tirée à graine fixe d'après qui l'a fait ou porté (rang et renom de la figure, pratique de la magie : V4-42), pourquoi il a été fait (vaincre, protéger, régner, guérir, sceller), son âge et ce qu'il a traversé. Beaucoup n'ont aucune magie.
  - **Ce qu'on en dit** : sa renommée, tirée des légendes (`legendes.ts`) et des versions de chaque peuple (V4-45). Une légende grossie peut faire d'une épée ordinaire un trésor sacré, et un objet puissant peut dormir oublié.
- **Les propriétés viennent des règles** : le moteur les choisit parmi les objets magiques et les propriétés du ruleset (rareté, bonus, sorts, charges, malédiction, harmonisation), jamais l'IA. Ce ticket n'invente aucun chiffre de règle ; il attend que V4-59 ait rendu les objets magiques jouables.
- **Qui le veut** : chaque artefact a ses prétendant·es (une maison héritière, un clergé, un État, une personne qui collectionne), d'après sa renommée et non sa puissance. Le posséder change des attitudes, ouvre des intrigues (`src/core/intrigues/gabarits.ts`) et attire des convoitises ; pour une lignée, la couronne sans magie vaut un trône (V4-44).
- **En partie** : le personnage ne connaît d'abord que ce qu'on en dit. La vraie nature se découvre par l'usage, l'identification ou l'étude, selon les règles. L'objet s'équipe comme tout équipement, et sa page wiki garde son histoire.
- **Le nombre** : la limite de douze par genre était une prudence sur le poids du résumé du monde. Elle est remplacée par un nombre qui suit la durée et la taille de l'histoire, et d'autres genres s'ajoutent d'après ce que l'histoire produit (bâton, armure, livre, instrument, sceau), dans le budget de poids de la spec.
- Tout vit dans `src/core`, à graine fixe, tests d'abord.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] L'artefact d'une figure qui pratiquait la magie est en moyenne plus puissant que celui d'un chef de guerre ordinaire, sur cent mondes (test).
- [x] Il existe des artefacts renommés sans aucune propriété, et des artefacts puissants peu connus (test).
- [x] Chaque propriété d'un artefact existe dans le ruleset de la partie (test).
- [x] Le personnage ne voit les propriétés qu'après les avoir découvertes ; avant, la page dit ce qu'on raconte.
- [x] Une histoire de 2000 ans donne plus d'artefacts qu'une histoire de 300 ans, sans dépasser le poids prévu du résumé (test).

**Dépend de.** V4-59 (objets magiques jouables) ; V4-42 pour la magie dans l'histoire ; V4-45 pour les versions ; se lie à V4-43 et V4-44.

**Ce qui a été fait** (28 décembre 2026).
- **Spec** : `specs/histoire-du-monde.md` §21, écrite par Opus et non par Fable.
- **Les genres et le nombre** (`history/artefacts.ts`) : armure, bâton, livre, instrument et sceau s'ajoutent. Sur Anteau, 24 artefacts en 300 ans et 126 en 2 000 ans (≈ 11 ko, pour 16 ko prévus).
- **Deux valeurs séparées** (`history/natureDesArtefacts.ts`) : la puissance d'un côté, la renommée de l'autre. Les propriétés sont des fiches d'objets magiques du ruleset de la partie, choisies par leur rareté.
- **En partie** : un artefact pris dans un lieu d'aventure entre dans le sac sous son nom, non identifié même s'il est ordinaire ; sa page dit ce qu'on raconte, puis sa nature une fois découverte (repos court, Identification, usage).
- **La convoitise** (`intrigues/convoitise.ts`) : le porter au vu de tous là où quelqu'un le réclame devient un tort, et les suites de V4-236 visent le personnage.
- **Provisoire** : qui pratiquait la magie se tire d'après le rôle de la figure, en un seul endroit que V4-42 remplacera.
- **Un artefact resté dans une ville vivante** a sa page, mais on ne le prend pas : seuls ceux des lieux d'aventure se trouvent.
