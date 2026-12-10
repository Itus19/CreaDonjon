# ☑ V4-59 — Des fiches d'objets magiques et d'équipement standard · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable) ; écran : Sonnet, après esquisses

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, un objet magique, une arme, une armure, un objet d'aventure et une monture suivent la même fiche. Ce qu'un objet fait s'écrit avec les briques communes. Le corpus compte 262 objets magiques et 206 pièces d'équipement au SRD, plus 109 objets magiques personnels du Guide du Maître 2024 (V4-53, `objets-magiques-mdm-2024.json` ; un dixième de plus, Vague, attend son texte).

**Décision de l'auteur du 9 décembre** : on restructure d'abord les fiches de toutes les familles (V4-55 à V4-60), et l'outil de création vient ensuite, en une fois, quand toutes les formes sont connues ([V4-63](63-l-editeur-de-fiche-unique.md)). Ce ticket ne livre donc aucun éditeur.

**Ce qui existe, relevé le 9 décembre.**
- `item_properties` porte le poids, le coût, la rareté et l'harmonisation, mais aussi ses propres `damage` et `save` : un quatrième vocabulaire d'effet, à côté de celui des sorts, des aptitudes et des monstres.
- Le bloc `charges` existe, mais sa recharge (`regain`) est du texte.
- Aucune brique ne dit « l'objet lance tel sort ». Or 65 objets magiques sur 262 lancent un sort, et 49 ont des charges.
- Le **parchemin de sort** est dans les données (`spell-scroll`, une fiche au SRD 2024, onze au SRD 2014), mais ce n'est que du texte. Sa règle : lancer le sort écrit sans le connaître ni le préparer, s'il est sur la liste de sa classe, sans composante matérielle. Le parchemin part en poussière. Pour un sort de niveau trop haut, il faut un test (DD 10 + niveau). Le DD et l'attaque dépendent du niveau du sort.
- 0 % des objets magiques sont jouables. Le seul formulaire de création est `CreateHomebrewWeaponForm`.

**Ce que disent les objets personnels**, relevé le 9 décembre sur les 101 premiers saisis (à refaire sur les 109 pendant le découpage), pour orienter les briques. Les familles reviennent souvent :
- une utilisation limitée « une fois par aube » ou par repos : 31 objets ;
- un lien : 31 objets, dont 11 réservés à une classe ;
- une sauvegarde à DD fixe : 18 ;
- des charges, souvent avec la règle « dernière charge : 1d20, sur 1 l'objet est détruit » : 15 ;
- un état infligé : 14 ;
- des dégâts en plus : 14 ;
- un bonus de +N : 12 ;
- un sort lancé : 10 ;
- une créature invoquée : 7 ;
- une table aléatoire : 6 ;
- un focaliseur : 5 ;
- un objet intelligent : 4.

Beaucoup d'objets courants n'ont aucun effet chiffré (« ne se salit jamais ») : ils restent seulement décrits.

**À faire.**

**Méthode commune**, celle de [V4-55](55-une-fiche-de-sort-standard-et-son-outil.md). L'auteur l'a demandée le 9 décembre, pour harmoniser les fiches du wiki et pouvoir créer ses propres règles :
- lire d'abord `specs/editeur-de-fiche.md` : §2, §3, §4 et la ligne de la famille au §5 ;
- découper toutes les fiches de la famille, du SRD comme du contenu personnel, avec les briques communes de V4-54, et compléter le catalogue `docs/briques-de-regles.md` ; le découpage personnel reste dans `data/personnel/decoupage-briques.md` ;
- fixer la fiche minimale : `REQUIRED_BLOCKS` et `specs/regles-blocs.md` §5, avec le nombre de fiches qu'elle couvre entièrement. Un ADR seulement pour un bloc ou une primitive nouvelle ;
- remettre tout le corpus dans cette forme : l'import SRD, le script de V4-53, tout ce qui lit l'ancienne forme (création de personnage, fiche, moteur), et les variantes, surcharges et sauvegardes (`specs/editeur-de-fiche.md` §3) ;
- afficher toutes les fiches de la famille de la même façon, avec les six mises en page existantes ;
- l'outil de création attend V4-63. D'ici là, l'ancien formulaire de la famille, s'il existe, écrit la nouvelle forme ; on ne lui ajoute rien. Faire des esquisses d'abord pour tout écran nouveau (l'affichage de la fiche).

En plus pour cette famille :
- une brique « lance un sort », avec sa source (charges, usage unique, une fois par aube), sa caractéristique ou un DD et une attaque fixes, et les conditions (sur la liste de la classe ou non) ;
- les charges avec une recharge en formule ;
- l'harmonisation et sa restriction lisibles par le moteur ;
- les effets d'arme et d'armure magiques (+1, dégâts en plus, résistance) avec les briques communes ;
- un parchemin par sort, sans 391 fiches : une seule fiche « Parchemin de sort », qui reçoit le sort au moment où on l'obtient. On rejoint ici l'Utilisation d'objets magiques du Voleur (`thief-use-magic-device`).

**Critères d'acceptation**
- [x] La fiche minimale est fixée (`REQUIRED_BLOCKS`, `specs/regles-blocs.md` §5), avec le nombre de fiches qu'elle couvre entièrement.
- [x] La part des fiches jouables de la famille est donnée avant et après (`docs/couverture-srd.md` régénéré) : elle ne baisse pas.
- [x] La PR passe la grille de `specs/editeur-de-fiche.md` §6.
- [x] Aucun champ de bloc ne sert à une seule fiche. Une exception, s'il en reste une, est listée avec sa raison.
- [x] Toutes les fiches de la famille, SRD et personnelles, sont relues sous la nouvelle forme ; la création de personnage et le moteur les lisent toujours.
- [x] L'ancien formulaire de la famille, s'il existe, écrit la nouvelle forme. Ce que l'éditeur de V4-63 devra savoir saisir pour cette famille est listé dans « Ce qui a été fait ».
- [x] Aucun texte hors SRD n'entre dans Git.
- [x] `npm run typecheck && npm run lint && npm run test` passent.
- [x] Un personnage lance un sort depuis un parchemin de sort, en solo et à la table : le parchemin est consommé, le DD et l'attaque sont ceux du tableau, et le test de niveau trop haut est lancé par le serveur.

**Dépend de.** V4-55, dont la brique « lance un sort » réutilise la fiche de sort. Dépend aussi de V4-54 et de V4-61. Peut se faire en même temps que V4-57 ou V4-58 : elle ne touche pas les mêmes blocs. V4-51 (les artefacts de l'histoire deviennent jouables) attend ce ticket.

**Ce qui a été fait** (10 décembre 2026, ADR 0157 ; esquisse A de la fiche, esquisse B du sac et de la table, choix de l'auteur).
- **Fiche minimale** inchangée : `item_properties` pour `item`, `magic_item`, `mount` ; elle couvre les 303 objets magiques du SRD 2024, les 206 pièces d'équipement et les 108 objets personnels comme identité. Ce que l'objet fait vient en blocs facultatifs communs : `resources`, `activation`, `modifiers` (`specs/regles-blocs.md` §5, « La fiche d'objet »).
- **Noyau** : `src/core/rules/objetQuiLance.ts` (les sorts d'une activation, niveau, charges, DD et attaque fixes, refus, coût lisible, harmonisation permise, restriction lue en anglais et en français) ; `cast_spell` gagne `level`, `dc`, `attack_bonus`, `on_class_list`, `too_high_check` ; `item_properties` gagne `attunement_by` et `receives` ; la ligne d'inventaire gagne `magic` et `spell` ; condition `when.this_item`. Briques C9 (complétée), E20, E21.
- **Données SRD** : `data/srd/objets-2024.json`, 23 objets en briques (Parchemin de sort et son tableau DD 13 à 19 en formule, 4 bâtons, 8 baguettes, Anneau et Cape de protection, Arme et Armure +1 à +3, Baguette du mage de guerre) ; l'import pose `requires_attunement` dès que l'objet demande une harmonisation (seuls 19 objets l'avaient en base) et `attunement_by` quand la restriction se lit.
- **Moteur** : `src/server/services/objetsQuiLancent.ts` ; en solo, le livre de sorts propose « Boule de feu (Baguette de boules de feu) », le coût en charges à la place de l'emplacement ; à la table, l'action `spell` accepte `itemSpell`. Le paiement (charges, avec le dé de la dernière charge, ou objet consommé) passe après l'attente d'un Contresort ; le test de niveau trop haut est lancé par le serveur. Les modificateurs de l'objet comptent quand il est actif, côté serveur et côté écran (CA affichée).
- **Écrans** : la fiche du wiki (puces d'identité, « Ce qu'il lance » en tableau soigné avec le tableau par niveau) ; dans le sac, la puce « Choisir le sort / l'arme / l'armure » ; à la table, le groupe « Objets » et son menu « Lancer… ».
- **Fiches personnelles** : `scripts/convertir-objets-v4-59.ts` (à blanc par défaut) donne `attunement_by` à 10 objets de « DnD 2024 » ; 3 restrictions restent du texte (créature bonne, nain, arme qui accepte). Leurs charges et sorts lancés restent du texte jusqu'à l'éditeur.
- **Couverture** (`docs/couverture-srd.md`) : objets magiques 1 jouable sur 303 avant ; après l'import `--only=Magic-Items`, 24 attendus.
- **Exceptions** à « aucun champ pour une seule fiche » : `spell` de la ligne d'inventaire, `on_class_list` et `too_high_check` ne servent qu'au Parchemin de sort (le ticket l'exige ; l'Utilisation d'objets magiques du Voleur s'y branchera).
- **L'éditeur de V4-63 devra saisir** : `item_properties.receives`, `attunement_by` (classes ou lanceur) ; le bloc `resources` d'un objet (charges, `recharge_amount`, `last_charge`) ; une activation « lance un sort » (sort ou sort inscrit, coût en charges avec quantité, usage unique, une fois par aube, `level`, `dc`, `attack_bonus`, `on_class_list`, `too_high_check`) ; les modificateurs d'objet avec `when.this_item`.
- **Reste** : lancer ou poser une pièce d'équipement (sept objets, `damage` et `save` encore dans `item_properties`) → [V4-132](132-lancer-ou-poser-un-objet.md). Le sac du solo n'a pas encore la puce « Choisir le sort » : un parchemin ajouté au sac solo n'a pas encore de quoi recevoir son sort.
