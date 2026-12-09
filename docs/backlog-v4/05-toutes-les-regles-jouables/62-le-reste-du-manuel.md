# ☑ V4-62 — Le reste du Manuel 2024 dans la variante de la table : 24 sous-classes, 12 historiques, l'aasimar · `L` · sans modèle IA · Modèle conseillé : Opus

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

**Ce qui a été fait** (9 décembre 2026, fil « Ajouter le reste du Manuel 2024 à la table »).
- **Le compte** : le Manuel compte 48 sous-classes, dont 12 au SRD ; il en restait 22 après les 14 de V4-53 (et non 24 : le total est 36, pas 37). Chaque classe a maintenant ses quatre sous-classes dans « DnD 2024 ».
- **Le noyau** (`src/core/rules/personalRulesImport.ts`, tests d'abord, données inventées) lit trois familles de plus : `Backgrounds` (forme SRD de `source_raw` : `ability_scores`, `feat` avec sa note, `proficiencies` en `skill-*` et `tool-*`, un outil au choix en `proficiency_choices` ; bloc `background` avec l'équipement A ou B ; bloc `choices` pour une liste imposée, comme l'Acolyte du SRD), `Species` (bloc `species_traits` qui référence ses traits, `speed` en pieds) et `Traits` (une aptitude par trait d'espèce, sans `type` de don, rattachée par `species`). `referencedRuleKeys` remplace `referencedSpellKeys` : le script signale aussi un don, un objet ou un trait introuvable dans la chaîne.
- **Les données** (dossier du projet `regles-personnelles/`, jamais dans Git) : `historiques-mdj-2024.json` (12), `especes-mdj-2024.json` (l'aasimar et ses 4 traits ; Vision dans le noir renvoie à `darkvision-60` du SRD), `sous-classes-mdj-2024.json` complété (36). Le Guide impose la liste du Druide à Initié à la magie ; Doué et Vigilant sont les dons du SRD (`skilled`, `alert`).
- **Corrigé à la saisie**, en plus des fautes connues : la table Bouffée de Sorcellerie sauvage du document colle aux lignes 21-24 et 65-68 le texte de la ligne suivante (retiré) ; la table du Chevalier occulte donne 3 emplacements du 1er niveau au niveau 7, le Manuel en donne 4 comme l'Arnaqueur arcanique (corrigé dans la table et dans `spellcasting`). L'Arnaqueur arcanique reçoit l'incantation du Chevalier occulte avec un sort mineur de plus (main du mage).
- **Import en ligne** : 282 fiches dans « DnD 2024 » (36 sous-classes, 12 historiques, 1 espèce, 62 aptitudes dont 4 traits, et le reste de V4-53 inchangé). La clé `noble` prend le suffixe `noble-background` (le monstre Noble existe). Quatre fiches maison saisies à la main en septembre (historiques Artiste, Charlatan, Guide ; sous-classe Arnaqueur arcanique) sont remplacées par `--remplacer=`, selon le choix de l'auteur pour V4-53 ; leurs 14 lignes de surcharge sont sauvegardées dans `regles-personnelles/sauvegardes/` du dossier du projet.
- **Vérifié** contre la base en ligne par `assembleResolvedRuleset` : Marin donne Acrobaties, Perception, les instruments de navigateur, le don Bagarreur de tavernes et les caractéristiques For, Dex, Sag ; l'aasimar donne sa vitesse ; le Guide impose la liste du Druide ; 4 sous-classes par classe.
- **Pas encore** : Vague reste sans texte (à fournir par l'auteur) ; les traits de l'aasimar sont du texte, pas des briques (V4-58) ; le moteur ne joue pas ces sous-classes (V4-54 et la suite).
