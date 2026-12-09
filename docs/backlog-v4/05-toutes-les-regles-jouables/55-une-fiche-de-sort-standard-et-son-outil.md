# ☑ V4-55 — Une fiche de sort standard, en peu de blocs · `L` · sans modèle IA · Modèle conseillé : Opus (données, noyau ; lignes directrices : Fable) ; écran : Sonnet, après esquisses

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Avec V4-53, la variante de la table aura 391 sorts : les 339 du SRD et les 52 du Manuel. L'auteur demande (9 décembre, fil « Compléter les règles personnelles 2024 ») de profiter de ce corpus presque complet pour standardiser la fiche de sort du wiki : un minimum de blocs qui couvre un maximum de sorts. Le but est d'en tirer un outil de création de sorts. Une fois le ticket fait :
- tous les sorts suivent la même fiche ;
- leur mécanique s'écrit avec les briques communes de V4-54, pas avec un champ par sort ;
- la fiche est prête pour l'outil de création, qui vient après les autres familles (V4-63).

**Décision de l'auteur du 9 décembre** : on restructure d'abord les fiches de toutes les familles (V4-55 à V4-60), et l'outil de création vient ensuite, en une fois, quand toutes les formes sont connues ([V4-63](63-l-editeur-de-fiche-unique.md)). Ce ticket ne livre donc aucun éditeur.

**Ce qui existe, relevé le 9 décembre.** La fiche standard est prévue depuis la spec (`specs/regles-blocs.md` §5 : `spell_casting`, `effects`, `scaling`, `description`, `custom_table`). Elle existe dans le code, mais elle a dérivé.
- `spell_casting` (`src/core/schemas/rule-blocks/blocks.ts`) garde le temps d'incantation, la portée et la durée en **texte libre**. Les primitives `Range`, `Duration` et `Area` de la spec (§3) n'y sont pas employées. Le moteur relit donc la zone dans un `custom_table` (`area_of_effect`, V3.2-97).
- La **classe et le niveau** d'un sort vivent dans un `custom_table` (`field`/`value`). C'est ce que lit `SpellSelectionStep.tsx` à la création de personnage (voir l'en-tête de `src/core/rules/homebrewSpell.ts`).
- `effects` grandit **d'un champ par sort rendu jouable**. Exemples : `grant: temp_hp` pour Simulacre de vie, `leap` pour Orbe chromatique, `detect` pour Détection de la magie, `damage_type_choice`, `repeat_save`. C'est exactement l'écueil d'« un élément par mécanique » que l'auteur veut éviter.
- La mécanique d'un sort a **deux vocabulaires**. Le bloc `effects` vient de l'import, complété à la main par `data/srd/spell-effects-2024.json`. Les aptitudes, elles, passent par le bloc `activation` et les effets des déclencheurs (ADR 0060 et 0073). Un même effet, par exemple des PV temporaires, s'écrit donc de deux façons.
- 4 sorts du SRD sur 5 n'ont aucun bloc `effects`, et 22 % des sorts sont jouables (`docs/couverture-srd.md`).
- L'outil de création existe déjà : `components/rules/CreateHomebrewSpellForm.tsx` (V2-N2), route `app/api/rulesets/[rulesetId]/spells/route.ts`. Il ne sait écrire qu'un dégât, une sauvegarde ou une attaque.

**À faire.**
- **Lire d'abord** : `specs/editeur-de-fiche.md` (§2, §3, §4 et la ligne des sorts au §5), l'ADR de V4-61, `specs/regles-blocs.md` §2 à §6, ADR 0059, 0060 et 0073, et l'en-tête de `homebrewSpell.ts`.
- **Découper les 391 sorts en briques**, avec la méthode et le catalogue de V4-54, que ce découpage complète (`docs/briques-de-regles.md`). Le découpage personnel reste hors de Git, dans `data/personnel/decoupage-briques.md`. Familles attendues :
  - dégâts, avec une sauvegarde ou un jet d'attaque ;
  - soins et PV temporaires ;
  - état infligé, avec une sauvegarde répétée ;
  - modificateur qui dure ;
  - zone ;
  - déplacement forcé et téléportation ;
  - créature convoquée selon le niveau du sort ;
  - détection et information ;
  - effet seulement décrit, que le moteur paie et que le récit raconte.
- **Fixer la fiche minimale** : `REQUIRED_BLOCKS` et `specs/regles-blocs.md` §5. Le vocabulaire des effets est déjà tranché par l'ADR de V4-61 ; un ADR de plus n'est demandé que pour un bloc ou une primitive nouvelle. Le point de départ proposé :
  - `spell_casting`, typé avec les primitives de la spec : coût d'action (action, action bonus, réaction avec son déclencheur, minutes), `Range`, `Area`, `Duration` avec concentration, composantes, rituel, classes et niveau ;
  - `effects`, une liste de briques du vocabulaire commun ;
  - `scaling` ;
  - `description` ;
  - `custom_table` reste l'échappatoire.

  Les trois questions d'origine (fusionner `effects` et `activation`, relire une ancienne fiche, le sort des champs propres à un sort) sont tranchées par V4-61. Ce ticket les applique aux sorts.
- **Passer tout le corpus à la nouvelle forme** :
  - l'import SRD et `spell-effects-2024.json` pour les sorts du SRD ;
  - le script de V4-53 pour les sorts personnels ;
  - la création de personnage lit les classes et le niveau dans `spell_casting`, plus dans le `custom_table` ;
  - les variantes, les surcharges et les sauvegardes : les quatre endroits de `specs/editeur-de-fiche.md` §3 ;
  - `castSpell` passe par le même exécuteur que les activations : un effet n'a qu'un code qui l'applique.
- **La fiche du wiki** : toutes les fiches de sort s'affichent de la même façon, avec les six mises en page existantes (spec §4) et sans septième. Un sort sans brique jouable affiche son bloc `coverage`.
- **L'outil de création de sorts** attend V4-63. D'ici là, `CreateHomebrewSpellForm` écrit la nouvelle forme (classes et niveau dans `spell_casting`), sans rien gagner d'autre.

**Sous-tâches Haiku** : compter les sorts par brique ; lister les champs de `effects` employés par un seul sort ; vérifier qu'aucun texte hors SRD n'entre dans Git.

**Critères d'acceptation**
- [x] La fiche de sort minimale est fixée (`REQUIRED_BLOCKS`, `specs/regles-blocs.md` §5), avec le nombre de sorts qu'elle couvre entièrement, sur 391.
- [ ] La part des sorts jouables est donnée avant et après (`docs/couverture-srd.md` régénéré) : elle ne baisse pas.
- [x] `CreateHomebrewSpellForm` écrit la nouvelle forme ; l'éditeur de briques existant marche comme avant.
- [x] La PR passe la grille de `specs/editeur-de-fiche.md` §6.
- [x] Aucun champ de bloc ne sert à un seul sort. Une exception, s'il en reste une, est listée avec sa raison.
- [x] Tous les sorts de la variante de la table, SRD et personnels, sont relus sous la nouvelle forme, et la création de personnage les propose toujours.
- [x] Les fiches de sort du wiki se ressemblent toutes. L'auteur a vu trois exemples à l'écran : un sort de dégâts, une convocation, un sort seulement décrit.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-53, pour que les 52 sorts personnels soient dans la variante ; V4-54, pour le catalogue ; V4-61, pour le vocabulaire unique dans le noyau. Ouvre la série V4-55 à V4-60 : même méthode, une famille de fiches par ticket. L'éditeur vient après la série : V4-63.

**Ce qui a été fait** (9 décembre, fil « Standardiser la fiche de sort »).
- **Esquisses** : l'auteur a choisi la présentation A et, pour la montée en puissance, le « tableau soigné » (lignes alternées, palier de base en or, colonnes Ajout et Moyenne), à reprendre sur toutes les fiches où il a du sens : il vit dans `ProgressionTable`, partagé par les sorts et la progression de classe.
- **Fiche minimale** (`specs/regles-blocs.md` §5) : `description`, `spell_casting` v2 (`spellBlocks.ts` : temps, portée, zone, durée, matériau typés, en mètres, avec les classes), `effects` v2 (la charge d'effets d'ADR 0152), `scaling`. `REQUIRED_BLOCKS` inchangé (`spell_casting`, et `effects` quand le texte décrit une mécanique), son commentaire de spec corrigé.
- **Relecture** : `blockVersions.ts` passe les blocs voisins aux montées de version ; `spellForm.ts` relit la v1 (textes anglais et français) ; une donnée déjà en v2 passe telle quelle (l'import SRD ne pose pas `schema_version`).
- **Lecteurs** : solo, table, PNJ, création de personnage (`spellMeta` : classes et niveau dans `spell_casting`, plus dans `custom_table`), formulaire maison, version maison, fiche du wiki (`LectureEffetsDeSort`).
- **Briques** : attaque de sort sur l'effet `attack` de V4-104 (bonus `spell_attack_bonus`), effet `reveal` (C16, forme minimale), filtre de cible B3 (`targets.filter`). Exception unique à « un champ par sort » : `leap` (H14, Orbe chromatique).
- **Corpus** : l'import SRD écrit la v2 ; `scripts/convertir-fiches-de-sort-v2.ts` (à blanc le 9 décembre : 52 sorts personnels, 4 surcharges, aucun refus) réécrit le reste après accord de l'auteur.
- **Détaché** : le lancer par `runEffectList` (un seul code par effet, dés de zone lancés une fois, `areaTargetsInScene`) devient [V4-120](120-le-sort-joue-par-l-executeur-unique.md).
- **Couverture** : avant, 88 sorts jouables sur 339 (`docs/couverture-srd.md` du 9 décembre) ; après l'import et la conversion du 9 décembre, 89 sur 341 (`docs/couverture-srd.md` régénéré) : la part ne baisse pas. Import SRD sans aucun échec ; conversion : 52 sorts personnels et 4 surcharges écrits, une relance n'en trouve plus.
- **Trois exemples à l'écran** (Banc d'essai) : Boule de feu, Convocation de dragon, Réparation.
