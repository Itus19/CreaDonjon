# ☐ V4-57 — Des fiches de classes et de sous-classes standard · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable) ; écran : Sonnet, après esquisses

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
- [ ] La fiche minimale est fixée (`REQUIRED_BLOCKS`, `specs/regles-blocs.md` §5), avec le nombre de fiches qu'elle couvre entièrement.
- [ ] La part des fiches jouables de la famille est donnée avant et après (`docs/couverture-srd.md` régénéré) : elle ne baisse pas.
- [ ] La PR passe la grille de `specs/editeur-de-fiche.md` §6.
- [ ] Aucun champ de bloc ne sert à une seule fiche. Une exception, s'il en reste une, est listée avec sa raison.
- [ ] Toutes les fiches de la famille, SRD et personnelles, sont relues sous la nouvelle forme ; la création de personnage et le moteur les lisent toujours.
- [ ] L'ancien formulaire de la famille, s'il existe, écrit la nouvelle forme. Ce que l'éditeur de V4-63 devra savoir saisir pour cette famille est listé dans « Ce qui a été fait ».
- [ ] Aucun texte hors SRD n'entre dans Git.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.
- [ ] Une sous-classe du contenu personnel se choisit à la création de personnage, et ses aptitudes apparaissent au bon niveau.

**Dépend de.** V4-56, puisque les aptitudes sont des fiches `feature`, et V4-55.

**Ce qui a été fait** (à remplir à la clôture).
