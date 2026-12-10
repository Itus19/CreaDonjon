# ☑ V4-57 — Des fiches de classes et de sous-classes standard · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable) ; écran : Sonnet, après esquisses

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, une classe et une sous-classe se lisent toujours de la même façon : table de niveaux, aptitudes, incantation, sorts toujours préparés. La création d'une sous-classe, puis d'une classe, vient avec l'éditeur de V4-63. Le corpus compte 12 classes et 12 sous-classes au SRD, plus 37 sous-classes personnelles.

**Symétrie PNJ et PJ** (`docs/CAP.md` §2 ter) : ces fiches de classe servent aussi aux PNJ à classe complète (un mage, un paladin), qui n'en ont pas encore de vraie aujourd'hui.

**Décision de l'auteur du 9 décembre** : on restructure d'abord les fiches de toutes les familles (V4-55 à V4-60), et l'outil de création vient ensuite, en une fois, quand toutes les formes sont connues ([V4-63](63-l-editeur-de-fiche-unique.md)). Ce ticket ne livre donc aucun éditeur.

**Ce qui existe, relevé le 9 décembre.**
- La classe porte `class_progression`, `class_basics`, `subclass_slot`, `spellcasting_progression` et `class_equipment`.
- La sous-classe porte `subclass_features` (des renvois vers des fiches `feature`) et `subclass_spellcasting`.
- Les sorts toujours préparés d'une sous-classe (domaine, serment, cercle) n'ont pas de bloc. Ils sont « non évalués » dans `docs/couverture-srd.md`.
- Les tables propres à une sous-classe (manœuvres, dés psioniques, Bouffée de sorcellerie sauvage) n'ont que `custom_table`.
- Les sous-classes sont jouables à 0 %. Le formulaire de création est `CreateHomebrewSubclassForm`, et il n'y a pas d'outil pour créer une classe.

**À faire.**

**Méthode commune**, celle de [V4-55](55-une-fiche-de-sort-standard-et-son-outil.md). L'auteur l'a demandée le 9 décembre, pour harmoniser les fiches du wiki et pouvoir créer ses propres règles :
- lire d'abord `specs/editeur-de-fiche.md` : §2, §3, §4 et la ligne de la famille au §5 ;
- découper toutes les fiches de la famille, du SRD comme du contenu personnel, avec les briques communes de V4-54, et compléter le catalogue `docs/briques-de-regles.md` ; le découpage personnel reste dans `data/personnel/decoupage-briques.md` ;
- fixer la fiche minimale : `REQUIRED_BLOCKS` et `specs/regles-blocs.md` §5, avec le nombre de fiches qu'elle couvre entièrement. Un ADR seulement pour un bloc ou une primitive nouvelle ;
- remettre tout le corpus dans cette forme : l'import SRD, le script de V4-53, tout ce qui lit l'ancienne forme (création de personnage, fiche, moteur), et les variantes, surcharges et sauvegardes (`specs/editeur-de-fiche.md` §3) ;
- afficher toutes les fiches de la famille de la même façon, avec les six mises en page existantes ;
- l'outil de création attend V4-63. D'ici là, l'ancien formulaire de la famille, s'il existe, écrit la nouvelle forme ; on ne lui ajoute rien. Faire des esquisses d'abord pour tout écran nouveau (l'affichage de la fiche).

En plus pour cette famille :
- une brique « liste de sorts toujours préparés, par niveau », partagée avec les dons qui donnent des sorts ;
- une forme commune pour une colonne propre à la classe, qui alimente une ressource (dés de supériorité, points de sorcellerie) ;
- la création d'une sous-classe ou d'une classe entière passe à V4-63 (décision de l'auteur du 9 décembre).

**Critères d'acceptation**
- [x] La fiche minimale est fixée (`REQUIRED_BLOCKS`, `specs/regles-blocs.md` §5), avec le nombre de fiches qu'elle couvre entièrement.
- [x] La part des fiches jouables de la famille est donnée avant et après (`docs/couverture-srd.md` régénéré) : elle ne baisse pas.
- [x] La PR passe la grille de `specs/editeur-de-fiche.md` §6.
- [x] Aucun champ de bloc ne sert à une seule fiche. Une exception, s'il en reste une, est listée avec sa raison.
- [x] Toutes les fiches de la famille, SRD et personnelles, sont relues sous la nouvelle forme ; la création de personnage et le moteur les lisent toujours.
- [x] L'ancien formulaire de la famille, s'il existe, écrit la nouvelle forme. Ce que l'éditeur de V4-63 devra savoir saisir pour cette famille est listé dans « Ce qui a été fait ».
- [x] Aucun texte hors SRD n'entre dans Git.
- [x] `npm run typecheck && npm run lint && npm run test` passent.
- [x] Une sous-classe du contenu personnel se choisit à la création de personnage, et ses aptitudes apparaissent au bon niveau.

**Dépend de.** V4-56, puisque les aptitudes sont des fiches `feature`, et V4-55.

**Ce qui a été fait** (10 décembre 2026, ADR 0155).
- **Modèle.** `subclass_features` passe en v2 : des renvois `{ feature, level }` vers des fiches `feature`, comme la classe, plus une colonne propre facultative (`columns`, `rows` ; `value`, ou `die` dont la valeur est le nombre de faces), fondue dans la progression de la classe (`mergeProgressions`) et lue par une ressource en `column.<clé>`. Bloc nouveau `granted_spells` (sorts toujours préparés, par niveau de classe), partagé avec les dons. « La colonne alimente une ressource » est déduit, pas stocké. Relecture v1 → v2 dans `blockVersions.ts` ; traductions v1 de `subclass_features` ignorées.
- **Corpus.** Import SRD : les aptitudes de sous-classe sont les fiches `feature` de l'import, citées d'après les `Levels` du SRD ; la progression de classe ne reprend plus les niveaux de sous-classe. `subclasses-2024.json` disparaît : sa mécanique va dans `modifiers-2024.json` et `choices-2024.json`, les sorts de domaine, de serment et de lignage dans `granted-spells-2024.json` (40 sorts). Import personnel (V4-53) : une fiche par aptitude (`<sous-classe>-<nom>`). Contenu déjà en base : `scripts/convertir-sous-classes-v4-57.ts` (à blanc le 10 décembre : 36 sous-classes, 176 fiches à créer, 8 fiches maison déjà là et reprises, aucun refus).
- **Lecteurs.** Fiche calculée (`resolvedRuleset`), création de personnage (choix de sous-classe : noms et textes lus sur les fiches citées), renvois, rapport de couverture. La clé des choix d'une aptitude de sous-classe ne change pas : les personnages gardent leurs réponses. La route « rendre jouable » et `AptitudesJouables` (V3.1-202) disparaissent : chaque aptitude a déjà sa fiche.
- **Ancien formulaire.** `CreateHomebrewSubclassForm` écrit la sous-classe et une fiche par aptitude (texte, sorts toujours préparés) ; en édition, il relit ces fiches.
- **Affichage (esquisse A, choisie par l'auteur le 10 décembre).** Classe : puces d'identité (dé de vie, sauvegardes, caractéristiques à privilégier, multiclassage, type de lanceur), maîtrises, table soignée (◆ sur une colonne qui remplit une ressource, déduit des blocs `resources`), puis une carte par aptitude. Sous-classe : puce de la classe, sorts toujours préparés en tableau soigné, une ligne par niveau de classe (colonnes propres comprises), puis une carte par aptitude. Écart à l'esquisse : pas de badge « jouable / partielle » sur chaque carte (il demanderait le calcul de couverture à chaque lecture).
- **Fiche minimale.** `class` : `class_progression`, `class_basics`, `subclass_slot` ; `subclass` : `subclass_features`. Elle couvre les 12 classes et les 12 sous-classes du SRD 2024 et les 36 sous-classes personnelles.
- **Aucun champ pour une seule fiche.** Aucune exception.
- **Couverture** (`docs/couverture-srd.md`, régénéré le 10 décembre après le réimport). Classes : 12/12 jouables, avant comme après. Sous-classes : avant 1 jouable, 7 partielles, 4 non évaluées ; après 1 jouable, 10 partielles, 1 non évaluée (les sorts de domaine, de serment et de lignage sont désormais lus). Aptitudes et dons : 89 → 110 jouables (le Roublard complet, V4-125, fusionné le même jour, compte aussi). Réimport : 277 fiches, 0 échec ; conversion des sous-classes personnelles : 176 fiches créées, 8 reprises.
- **Ce que l'éditeur de V4-63 devra saisir.** Sous-classe : nom, classe parente, texte, aptitudes (nom, niveau, texte, sorts toujours préparés avec leur niveau, puis les briques jouables de la fiche `feature`), colonne propre (clé, libellé, valeur ou dé, une valeur par niveau). Classe : `class_basics` (dé de vie, caractéristique principale, sauvegardes, maîtrises, prérequis de multiclasse), `class_progression` (colonnes, aptitudes par niveau), `subclass_slot`, `spellcasting_progression`, `class_equipment`.
