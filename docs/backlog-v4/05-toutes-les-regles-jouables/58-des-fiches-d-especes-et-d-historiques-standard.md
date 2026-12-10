# ☑ V4-58 — Des fiches d'espèces et d'historiques standard · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable) ; écran : Sonnet, après esquisses

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, une espèce et un historique suivent chacun une fiche fixe. Le corpus compte 9 espèces et 4 historiques au SRD, plus l'aasimar et 12 historiques personnels.

**Décision de l'auteur du 9 décembre** : on restructure d'abord les fiches de toutes les familles (V4-55 à V4-60), et l'outil de création vient ensuite, en une fois, quand toutes les formes sont connues ([V4-63](63-l-editeur-de-fiche-unique.md)). Ce ticket ne livre donc aucun éditeur.

**Ce qui existe, relevé le 9 décembre.**
- `species_traits` donne le type, les tailles, la vitesse et la longévité, puis renvoie à des traits (fiches `feature`, voir V4-56).
- Les lignages (`Subspecies`) et les choix d'espèce passent par `choices`.
- `background` est déjà typé : trois caractéristiques, un don, des compétences, un outil et l'équipement.
- 3 % des espèces sont jouables. Les formulaires de création sont `CreateHomebrewBackgroundForm`, et aucun n'existe pour une espèce.

**À faire.**

**Méthode commune**, celle de [V4-55](55-une-fiche-de-sort-standard-et-son-outil.md). L'auteur l'a demandée le 9 décembre, pour harmoniser les fiches du wiki et pouvoir créer ses propres règles :
- lire d'abord `specs/editeur-de-fiche.md` : §2, §3, §4 et la ligne de la famille au §5 ;
- découper toutes les fiches de la famille, du SRD comme du contenu personnel, avec les briques communes de V4-54, et compléter le catalogue `docs/briques-de-regles.md` ; le découpage personnel reste dans `data/personnel/decoupage-briques.md` ;
- fixer la fiche minimale : `REQUIRED_BLOCKS` et `specs/regles-blocs.md` §5, avec le nombre de fiches qu'elle couvre entièrement. Un ADR seulement pour un bloc ou une primitive nouvelle ;
- remettre tout le corpus dans cette forme : l'import SRD, le script de V4-53, tout ce qui lit l'ancienne forme (création de personnage, fiche, moteur), et les variantes, surcharges et sauvegardes (`specs/editeur-de-fiche.md` §3) ;
- afficher toutes les fiches de la famille de la même façon, avec les six mises en page existantes ;
- l'outil de création attend V4-63. D'ici là, l'ancien formulaire de la famille, s'il existe, écrit la nouvelle forme ; on ne lui ajoute rien. Faire des esquisses d'abord pour tout écran nouveau (l'affichage de la fiche).

En plus pour cette famille :
- les lignages et les sous-espèces sous une seule forme ;
- les sorts d'espèce par niveau, avec la brique de V4-57 ;
- la taille et la vision dans le noir comme valeurs lues par le moteur.

**Critères d'acceptation**
- [x] La fiche minimale est fixée (`REQUIRED_BLOCKS`, `specs/regles-blocs.md` §5), avec le nombre de fiches qu'elle couvre entièrement.
- [x] La part des fiches jouables de la famille est donnée avant et après (`docs/couverture-srd.md` régénéré) : elle ne baisse pas.
- [x] La PR passe la grille de `specs/editeur-de-fiche.md` §6.
- [x] Aucun champ de bloc ne sert à une seule fiche. Une exception, s'il en reste une, est listée avec sa raison.
- [x] Toutes les fiches de la famille, SRD et personnelles, sont relues sous la nouvelle forme ; la création de personnage et le moteur les lisent toujours.
- [x] L'ancien formulaire de la famille, s'il existe, écrit la nouvelle forme. Ce que l'éditeur de V4-63 devra savoir saisir pour cette famille est listé dans « Ce qui a été fait ».
- [x] Aucun texte hors SRD n'entre dans Git.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-56 (traits) et V4-55. Se lie à V4-34 (les enfants de deux espèces), qui lit les traits d'espèce : garder les clés des traits.

**Ce qui a été fait** (10 décembre 2026, ADR 0156).
- Choix de l'auteur : l'esquisse A pour l'affichage (`/mnt/project-files/fiche-d-espece/esquisses.html`), et une fiche par lignage sous son espèce.
- **Lignages** : `species_traits.lineage_of` ; le lignage choisi est l'espèce du personnage, qui reçoit les traits, la taille et la vitesse de l'espèce puis les siens (`resolvedRuleset`). Les options de lignage quittent `choices-2024.json` ; les sorts passent sur la fiche de lignage (`granted-spells-2024.json`, brique de V4-57), avec la caractéristique d'incantation choisie sur elle (`ChoiceSource.grantedSpells`) ; la vitesse de l'Elfe sylvestre passe dans `modifiers-2024.json`. Un personnage de l'ancienne forme se relit (`convertirLignage`, dans `zCharacterBlockData`) ; `scripts/convertir-lignages-v4-58.ts` réécrit la base (2 personnages à blanc).
- **Taille et vision dans le noir** : cible `size` (rang de `TAILLES`, module `tailles.ts`), posée par l'espèce ou par un choix `<espèce>.size` (`corpsDEspece.ts`), lue par la lutte, la poussée et la traînée ; `sense.darkvision` en `min` sur `darkvision-60` et `darkvision-120`. La vitesse de l'espèce est enfin lue (Goliath 35 pieds).
- **Historiques** : le bloc `background` est la seule forme lue ; `custom_table` ne sert plus qu'aux historiques sans ce bloc (SRD 2014). `CreateHomebrewBackgroundForm` écrivait déjà ce bloc seul : rien à changer.
- **Écran** (esquisse A) : puces d'identité, vision dans le noir déduite des traits, lignages en tableau soigné (une colonne par niveau de sort, « En plus »), cartes de traits ; pour l'historique, puces, équipement A et B, carte du don d'origine avec sa liste imposée ; le bloc « Choix » vide est masqué.
- **Fiche minimale** : inchangée (`species` → `species_traits`, `background` → `background`), elle couvre les 33 fiches d'espèce et de lignage du SRD et l'espèce personnelle, les 4 historiques du SRD et les 12 personnels. Aucun champ ne sert à une seule fiche.
- **Couverture** : avant, Espèces 1 jouable, 16 partielles, 16 non évaluées sur 33 (3 %). Le relevé compte désormais comme joués le trait qui annonce les lignages et celui qui nomme un sort accordé. Le chiffre d'après se régénère après l'import.
- **Après la fusion** : `npx tsx scripts/ingest-srd.ts --only=Species,Subspecies,Traits`, puis `npx tsx scripts/convertir-lignages-v4-58.ts --write`, puis `docs/couverture-srd.md`.

**Ce que l'éditeur de V4-63 devra saisir pour cette famille.**
- Espèce : type de créature, tailles (libellé, fourchette, taille lue), vitesse, longévité, traits (renvois vers des fiches `feature`, créées au besoin).
- Lignage : l'espèce (`lineage_of`), ses traits, ses sorts par niveau (`granted_spells` : sort, niveau, toujours préparé, lancer gratuit), sa caractéristique d'incantation (un choix `ability` avec `spellcasting`), ses modificateurs (vitesse, sens).
- Trait : ses modificateurs (dont `sense.darkvision` en `min`), choix, activation et ressources, comme toute fiche `feature`.
- Historique : trois caractéristiques, le don, les réponses imposées au don (`choices.presets`), les compétences, l'outil, l'équipement A et B.
