# ☐ V4-55 — Une fiche de sort standard, en peu de blocs, et un outil pour créer ses sorts · `L` · sans modèle IA · Modèle conseillé : Opus (données, noyau ; lignes directrices : Fable) ; écran : Sonnet, après esquisses

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Avec V4-53, la variante de la table aura 391 sorts : les 339 du SRD et les 52 du Manuel. L'auteur demande (9 décembre, fil « Compléter les règles personnelles 2024 ») de profiter de ce corpus presque complet pour standardiser la fiche de sort du wiki : un minimum de blocs qui couvre un maximum de sorts. Le but est d'en tirer un outil de création de sorts. Une fois le ticket fait :
- tous les sorts suivent la même fiche ;
- leur mécanique s'écrit avec les briques communes de V4-54, pas avec un champ par sort ;
- un formulaire, bâti sur ces mêmes briques, crée ou modifie un sort dans la variante d'un monde.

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
- **L'outil de création de sorts.** Il y a aujourd'hui un formulaire par type dans `components/rules/` : `CreateHomebrewSpellForm`, `…FeatureForm`, `…SubclassForm`, `…BackgroundForm`, `…WeaponForm`, plus `PlayableBricksEditor`. On n'en ajoute pas un sixième.

  Ce ticket pose **un éditeur de fiche unique**, piloté par les schémas des blocs (`specs/editeur-de-fiche.md` §4 : une coquille, un registre d'éditeurs de bloc, un champ par primitive). Il commence par sortir les pièces de `PlayableBricksEditor` dans la coquille, sans changer leur comportement. Il sert d'abord aux sorts, puis V4-56 à V4-60 y branchent leurs blocs. Pour un sort, le formulaire :
  - remplit `spell_casting` ;
  - ajoute des briques d'effet depuis une liste, avec leurs champs ;
  - montre la fiche telle qu'elle sera ;
  - enregistre dans la variante active du monde, jamais dans l'officielle (règle 18) ;
  - modifie un sort existant en surcharge, comme l'éditeur de briques (V3.1-132) ;
  - garde le bouton « Proposer depuis le texte » de V3.2-270, qui remplit les briques depuis la description.

  **Esquisses d'abord**, et le choix de l'auteur avant tout code d'écran.

**Sous-tâches Haiku** : compter les sorts par brique ; lister les champs de `effects` employés par un seul sort ; vérifier qu'aucun texte hors SRD n'entre dans Git.

**Critères d'acceptation**
- [ ] La fiche de sort minimale est fixée (`REQUIRED_BLOCKS`, `specs/regles-blocs.md` §5), avec le nombre de sorts qu'elle couvre entièrement, sur 391.
- [ ] La part des sorts jouables est donnée avant et après (`docs/couverture-srd.md` régénéré) : elle ne baisse pas.
- [ ] `CreateHomebrewSpellForm` et sa route sont supprimés ; l'éditeur de briques existant marche comme avant dans la coquille.
- [ ] La PR passe la grille de `specs/editeur-de-fiche.md` §6.
- [ ] Aucun champ de bloc ne sert à un seul sort. Une exception, s'il en reste une, est listée avec sa raison.
- [ ] Tous les sorts de la variante de la table, SRD et personnels, sont relus sous la nouvelle forme, et la création de personnage les propose toujours.
- [ ] Les fiches de sort du wiki se ressemblent toutes. L'auteur a vu trois exemples à l'écran : un sort de dégâts, une convocation, un sort seulement décrit.
- [ ] L'outil crée un sort jouable avec au moins deux briques différentes, sans écrire de JSON.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-53, pour que les 52 sorts personnels soient dans la variante ; V4-54, pour le catalogue ; V4-61, pour le vocabulaire unique dans le noyau. Ouvre la série V4-55 à V4-60 : même méthode, même éditeur, une famille de fiches par ticket.

**Deux PR conseillées** : les données et le noyau d'abord (Opus), puis l'écran (Sonnet), après le choix des esquisses.

**Ce qui a été fait** (à remplir à la clôture).
