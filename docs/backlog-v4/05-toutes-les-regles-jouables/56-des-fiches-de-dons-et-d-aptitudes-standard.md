# ☐ V4-56 — Des fiches de dons, d'aptitudes et d'états standard · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable) ; écran : Sonnet, après esquisses

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, chaque don, aptitude de classe, trait d'espèce, style de combat, faveur épique et état suit la même fiche. Elle est bâtie sur les briques communes. C'est la famille la plus nombreuse : 17 dons, 232 aptitudes, 67 traits et 15 états au SRD, plus 58 dons personnels.

**Décision de l'auteur du 9 décembre** : on restructure d'abord les fiches de toutes les familles (V4-55 à V4-60), et l'outil de création vient ensuite, en une fois, quand toutes les formes sont connues ([V4-63](63-l-editeur-de-fiche-unique.md)). Ce ticket ne livre donc aucun éditeur.

**Ce qui existe, relevé le 9 décembre.**
- Tout passe par le type d'entrée `feature`. Un don ne se distingue d'une aptitude que par son texte : il n'a aucune catégorie typée (origine, général, style, faveur épique).
- `prerequisites` n'est qu'une liste de textes. Le moteur ne peut pas vérifier « Force 13 » ou « niveau 4 ».
- La mécanique se répartit sur plusieurs blocs : `modifiers`, `triggers`, `resources`, `activation`, `choices` et `coverage`. C'est déjà le vocabulaire le plus proche des briques communes.
- Les états ont leur propre bloc, `condition_effects`.
- L'augmentation de caractéristique d'un don (+1, maximum 20 ou 30) n'a pas de forme commune.
- 7 % des aptitudes sont jouables (`docs/couverture-srd.md`). Le formulaire de création est `CreateHomebrewFeatureForm`.

**À faire.**

**Méthode commune**, celle de [V4-55](55-une-fiche-de-sort-standard-et-son-outil.md). L'auteur l'a demandée le 9 décembre, pour harmoniser les fiches du wiki et pouvoir créer ses propres règles :
- lire d'abord `specs/editeur-de-fiche.md` : §2, §3, §4 et la ligne de la famille au §5 ;
- découper toutes les fiches de la famille, du SRD comme du contenu personnel, avec les briques communes de V4-54, et compléter le catalogue `docs/briques-de-regles.md` ; le découpage personnel reste dans `data/personnel/decoupage-briques.md` ;
- fixer la fiche minimale : `REQUIRED_BLOCKS` et `specs/regles-blocs.md` §5, avec le nombre de fiches qu'elle couvre entièrement. Un ADR seulement pour un bloc ou une primitive nouvelle ;
- remettre tout le corpus dans cette forme : l'import SRD, le script de V4-53, tout ce qui lit l'ancienne forme (création de personnage, fiche, moteur), et les variantes, surcharges et sauvegardes (`specs/editeur-de-fiche.md` §3) ;
- afficher toutes les fiches de la famille de la même façon, avec les six mises en page existantes ;
- l'outil de création attend V4-63. D'ici là, l'ancien formulaire de la famille, s'il existe, écrit la nouvelle forme ; on ne lui ajoute rien. Faire des esquisses d'abord pour tout écran nouveau (l'affichage de la fiche).

En plus pour cette famille :
- une catégorie de don typée ;
- des prérequis lisibles par le moteur ;
- l'augmentation de caractéristique comme brique ;
- un don répétable.

Trancher si `condition_effects` rejoint les briques communes.

**Critères d'acceptation**
- [ ] La fiche minimale est fixée (`REQUIRED_BLOCKS`, `specs/regles-blocs.md` §5), avec le nombre de fiches qu'elle couvre entièrement.
- [ ] La part des fiches jouables de la famille est donnée avant et après (`docs/couverture-srd.md` régénéré) : elle ne baisse pas.
- [ ] La PR passe la grille de `specs/editeur-de-fiche.md` §6.
- [ ] Aucun champ de bloc ne sert à une seule fiche. Une exception, s'il en reste une, est listée avec sa raison.
- [ ] Toutes les fiches de la famille, SRD et personnelles, sont relues sous la nouvelle forme ; la création de personnage et le moteur les lisent toujours.
- [ ] L'ancien formulaire de la famille, s'il existe, écrit la nouvelle forme. Ce que l'éditeur de V4-63 devra savoir saisir pour cette famille est listé dans « Ce qui a été fait ».
- [ ] Aucun texte hors SRD n'entre dans Git.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.
- [ ] La création de personnage refuse un don dont le prérequis n'est pas rempli, et le dit.

**Dépend de.** V4-55, qui pose la méthode, V4-54 pour les briques et V4-61 pour le vocabulaire. C'est la famille la plus nombreuse et celle dont dépendent V4-57, V4-58 et V4-60 : elle passe juste après les sorts.

**Ce qui a été fait** (à remplir à la clôture).
