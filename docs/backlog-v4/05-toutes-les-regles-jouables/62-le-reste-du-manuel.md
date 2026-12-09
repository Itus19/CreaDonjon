# ☐ V4-62 — Le reste du Manuel 2024 dans la variante de la table : 24 sous-classes, 12 historiques, l'aasimar · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** V4-53 met à la table ce qui presse : le script d'import, les dons, les sorts, les créatures, les objets magiques et les 13 sous-classes des joueuses. Ce ticket finit le Manuel avec le même script (découpage de la relecture du 9 décembre). Une fois le ticket fait, tout le contenu du Manuel des joueurs 2024 absent du SRD est dans la variante de la table, avec sa fiche et son choix à la création de personnage.

Comme V4-53, ce ticket ne rend pas ces règles jouables par le moteur.

**À faire.**
- **Lire d'abord** : V4-53 et ce qu'il a livré, le skill `saisir-regles`, `specs/ruleset-personnel.md` §3.
- **Structurer le reste du document de l'auteur** (`regles-personnelles/manuel-du-joueur-2024-notes.pdf`) dans `data/personnel/`, au format de V4-53 :
  - les 24 sous-classes restantes : aptitudes par niveau, sorts toujours préparés, tables propres (Bouffée de sorcellerie sauvage, compagnon primitif, etc.) ;
  - les 12 historiques hors SRD, avec leur don d'origine (Initié à la magie avec la bonne liste) ;
  - l'aasimar.
  La section des sous-classes du Clerc figure deux fois dans le document (p. 11-15 = p. 37-42) : n'en garder qu'une. Les fautes de lecture connues (« cil du mage », « heroisme », « hate », « I minute ») sont corrigées à la saisie.
- **Compléter ce qui manquait** à la clôture de V4-53 : les fiches signalées incomplètes par le script (dont l'objet Vague, quand l'auteur en fournit le texte).
- **Importer** avec le script de V4-53, sans le modifier sauf défaut constaté.
- **La création de personnage** : les historiques et leur don, l'aasimar parmi les espèces, les faveurs épiques au niveau 19, et chaque sous-classe au niveau prévu par sa classe.
- **Rien dans Git** : même vérification que V4-53.

**Sous-tâches Haiku** : compter les entrées importées par type et les comparer aux fichiers ; vérifier que `git status` ne montre aucun fichier de `data/personnel/`.

**Critères d'acceptation**
- [ ] Les 37 sous-classes, les 12 historiques et l'aasimar sont dans le ruleset personnel de la table. Le script le confirme par type.
- [ ] À la création d'un personnage dans le monde de la table, on peut choisir l'historique Marin et son don Bagarreur de tavernes, l'aasimar, et une sous-classe de chacune des douze classes.
- [ ] Chaque entrée a sa fiche dans le wiki, avec le badge de référence personnelle.
- [ ] Aucun contenu de règles hors SRD n'entre dans Git.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-53. V4-54 lit ce contenu pour la part personnelle de son échantillon.

**Ce qui a été fait** (à remplir à la clôture).
