# Lignes directrices — Un seul vocabulaire d'effets, un seul éditeur de fiche

**Version :** 0.1 — 9 décembre 2026
**Statut :** rédigé par Fable (fil « Relire les tickets des règles jouables »), retenu par l'auteur le 9 décembre : le vocabulaire commun est le A, étendu ; on restructure d'abord toutes les fiches (V4-55 à V4-60), et l'éditeur vient ensuite, en une fois (V4-63). Les points marqués **à trancher** attendent l'ADR de V4-61.
**Sert à :** V4-54, V4-61, V4-55 à V4-60, V4-63. Complète `specs/regles-blocs.md`, ne le remplace pas.

Comment lire ce document : un ticket lit le §2 (le vocabulaire), le §3 (relire les anciennes fiches), le §4 (l'éditeur) et **sa ligne** du §5. Le §6 est la grille de relecture d'une PR.

---

## 0. Le but, en trois phrases

Une fiche de règle dit deux choses : **ce qu'elle est** (sa carte d'identité : un sort de niveau 3, une arme martiale, une créature de taille M) et **ce qu'elle fait en jeu** (elle coûte une action, vise une créature, inflige des dégâts, dure une minute). Aujourd'hui, « ce qu'elle fait » s'écrit de quatre façons selon la famille de la fiche, et se saisit dans six formulaires. La cible : une seule façon de l'écrire, que le moteur exécute par un seul chemin, et un seul éditeur qui la saisit.

## 1. Ce qui existe, relevé le 9 décembre

### 1.1 Quatre vocabulaires pour dire « ce que la règle fait »

| | Où | Ce qu'il sait dire | Qui l'emploie |
|---|---|---|---|
| **A** | `zEffect` (`src/core/rules/triggers.ts`), porté par les blocs `triggers` et `activation` ; avec `resources`, `modifiers`, les effets qui durent et les opérations sur un jet (`src/core/schemas/rule-blocks/playable.ts`) | sauvegarde, dégâts, soins, PV temporaires, état posé ou retiré, modificateur, déplacement, budget d'action, ressource dépensée ou rendue, sort lancé, transformation, invocation, jet, indication au récit ; coût, cibles, zone, durée, concentration, réaction | aptitudes, dons, traits |
| **B** | `zEffectData`, bloc `effects` (`src/core/schemas/rule-blocks/blocks.ts`) | dégâts, sauvegarde ou attaque, filtre de cible, puis un champ par sort rendu jouable : `grant: temp_hp`, `leap`, `detect`, `damage_type_choice`, `described`, `repeat_save` | sorts |
| **C** | `zActionEntry`, blocs `actions`, `traits`, `legendary_actions` | un nom, de la prose, un bonus d'attaque, des dés de dégâts | monstres |
| **D** | `damage` et `save` de `item_properties`, bloc `charges` (recharge en texte) | un dégât, une sauvegarde à DD en texte, un nombre de charges | objets |

À côté : `condition_effects` (les états) n'est que de la prose.

Le vocabulaire **A** sait déjà dire presque tout ce que B, C et D disent, et davantage : `temp_hp` existe en A, et B l'a ajouté une seconde fois pour Simulacre de vie. A est aussi le seul que le moteur exécute pour un personnage comme pour une créature (ADR 0073), le seul qui a un éditeur (`PlayableBricksEditor`, V3.1-132) et le seul que la conversion assistée sait remplir (V3.2-270).

### 1.2 Six outils de saisie

`CreateHomebrewSpellForm`, `…FeatureForm`, `…SubclassForm`, `…BackgroundForm`, `…WeaponForm` (2 644 lignes à eux cinq), et `PlayableBricksEditor` (980 lignes) avec ses pièces dans `components/rules/briques/`. Chaque formulaire a sa route et son constructeur dans `src/core/rules/homebrew*.ts`. Aucun ne crée une espèce, un objet magique, une classe ou une créature.

### 1.3 Trois écritures pour une même grandeur

- La portée : texte libre dans `spell_casting`, `{ value, unit: "m" }` dans `activation`, primitive `Range` dans la spec (§3), jamais employée.
- La durée : texte libre dans `spell_casting`, une forme dans les effets qui durent, la primitive `Duration` ailleurs.
- La zone : un `custom_table` relu par le moteur pour les sorts (`area_of_effect`), une forme typée dans `activation`.

---

## 2. Un seul vocabulaire d'effets

### 2.1 Le principe

**Le vocabulaire commun est le A.** On ne crée pas un cinquième vocabulaire qui remplacerait les quatre : on étend celui que le moteur exécute déjà, et les trois autres s'y ramènent.

Une règle qui se joue répond toujours aux mêmes quatre questions, avec les mêmes formes :

| Question | Forme | Existe |
|---|---|---|
| **Ce que ça coûte** : action, action bonus, réaction (avec son déclencheur), minutes ; ressource, charge, emplacement | `cost` d'une activation, bloc `resources` | oui |
| **Qui est visé** : soi, une créature, plusieurs, une zone, avec un filtre | `targets` d'une activation | oui |
| **Ce que ça fait** : la liste d'effets | `zEffect` | oui, à compléter |
| **Combien de temps** : durée, concentration, ce qui y met fin, sauvegarde répétée | effet qui dure (`durable_effects`) | oui |

Les blocs propres à une famille (`spell_casting`, `item_properties`, `weapon`, `stat_block`, `species_traits`, `background`…) ne portent que la **carte d'identité**. Ils ne portent plus aucun effet.

### 2.2 Comment chaque famille s'y ramène

| Aujourd'hui | Devient |
|---|---|
| Sort : `effects.formula`, `save`, `attack`, `damage_type` | effets `deal_damage`, `saving_throw` (avec `on_fail` / `on_success`), jet d'attaque |
| Sort : `grant: temp_hp` | effet `temp_hp` |
| Sort : `repeat_save` | `repeat_save` de l'effet qui dure |
| Sort : `described` | effet `narrate_hint` (une seule brique « effet seulement décrit ») |
| Sort : `leap`, `detect`, `damage_type_choice` | une brique commune si trois règles du corpus en ont besoin ; sinon effet décrit et ligne dans `coverage` |
| Sort : zone dans un `custom_table` | `Area` typée dans `spell_casting` |
| Objet : `item_properties.damage` et `save` | une activation de l'objet |
| Objet : `charges` | une ressource (`resources`) : maximum, recharge `dawn`, quantité rendue en formule |
| Objet qui lance un sort | effet `cast_spell`, payé par une charge ou un usage |
| Monstre : `actions` | des activations : coût (action, action bonus, réaction, action légendaire), recharge 5-6 ou « par jour » comme ressource |
| Monstre : `traits` | `modifiers`, `triggers` ou effet qui dure, selon le trait |
| État : `condition_effects` | un effet qui dure, nommé, sans durée propre : modificateurs et restrictions |

### 2.3 Le cas du sort — tranché par l'ADR 0152 (V4-61) : option 1, acceptée par l'auteur le 9 décembre

Un sort a déjà son coût et sa portée dans `spell_casting`. Les réécrire dans une activation ferait deux sources. Deux options :

- **Option 1 (recommandée).** Le sort garde un bloc nommé `effects`, en `schema_version` 2, dont le contenu est exactement `targets`, `effects` (des `zEffect`), `durable_effects` et `variants` : les mêmes types Zod que l'activation, sans le coût. Le moteur tire le coût de `spell_casting` et passe ensuite par le même exécuteur. Le nom du bloc, `REQUIRED_BLOCKS` et la mise en page `formula_list` ne bougent pas.
- **Option 2.** Le sort porte un bloc `activation` comme une aptitude, et son coût y est recopié à l'import. Plus uniforme, mais deux endroits disent le temps d'incantation.

Dans les deux cas, `castSpell` et l'exécution d'une activation finissent par appeler la même fonction du noyau. C'est le vrai critère : **un effet donné n'a qu'un seul code qui l'applique.**

### 2.4 Les règles du vocabulaire

1. **Une brique commune sert au moins trois règles du corpus** (règle des trois). En dessous, le morceau devient une **brique étroite** (groupe H de `docs/briques-de-regles.md` §7), réglable, que le moteur joue et qu'une règle maison peut reprendre ; il se fond dans une brique commune au troisième cas concret. Une règle ne reste jamais un simple texte décrit faute de brique : la règle des trois décide *quand* on généralise, pas *si* une mécanique est prise en charge (ADR 0059 ; correction du 9 décembre 2026, V4-118). Le compte se fait sur tout le corpus, pas par famille : c'est pourquoi le catalogue de V4-54 est commun.
2. **Aucun champ ne sert à une seule fiche sans être une brique.** Un champ ajouté « pour rendre tel sort jouable » est le signal qu'il manque une brique : on l'écrit comme une brique étroite réglable, au catalogue, pas comme une exception propre à la fiche.
3. **Le nombre de types d'effet reste petit.** Il y en a une vingtaine. Au-delà de trente, on modélise mal : même garde-fou que les dix primitives de `specs/regles-blocs.md` §3. Un type d'effet nouveau se décide dans le catalogue (`docs/briques-de-regles.md`), avec les règles qu'il débloque.
4. **Les grandeurs passent par les primitives** de `specs/regles-blocs.md` §3 : `Quantity` (toujours avec son unité), `Range`, `Area`, `Duration`, `Formula`, `Reference`. Une seule forme de portée, de zone et de durée dans tout le code. Plus de texte libre relu par le moteur.
5. **Toute valeur calculée est une formule** du parser fermé (`src/core/formula`, règle 7) : un DD, un nombre de dés, un maximum de ressource, les PV d'un esprit convoqué selon le niveau de l'emplacement.
6. **La zone d'une fiche est géométrique** (un cône de 4,50 m). Le moteur la traduit pour la scène : en positions quand l'espace a un plan (ADR 0132), en zones abstraites sinon. Une seule fonction de traduction, dans le noyau.
7. **Le moteur ne lit jamais de prose.** Ce qu'il ne sait pas jouer est dit par `coverage`, calculé et jamais stocké (ADR 0100). À la table, la MJ arbitre ; en solo, le moteur paie le coût et donne le texte au récit.
8. **Jamais l'IA pour trancher une règle** (règle 8). Un choix ouvert est un choix contraint (`choices`, `variants`) ou une table.

---

## 3. Relire les anciennes fiches

Changer la forme d'un bloc touche quatre endroits. Chaque ticket de famille les traite tous, dans la même PR que le changement de lecture.

| Où vit l'ancienne forme | Comment elle passe à la nouvelle |
|---|---|
| Le ruleset officiel (SRD) | Par l'import : `ingest-srd` produit la nouvelle forme. C'est le chemin normal d'une mise à jour du SRD ; personne n'édite l'officiel (règle 18) |
| Les variantes et le ruleset personnel : entrées maison et surcharges (`ruleset_overrides`, dont les `patch_block` écrits contre l'ancienne forme) | Un script à lancer une fois, en simulation par défaut et `--write` pour écrire, qui réécrit ces lignes et **liste celles qu'il ne sait pas convertir**. Il dit ce qu'il consomme (`docs/QUOTAS.md`) |
| Les sauvegardes de partie en fichier (ADR 0140 : des lignes exactes) et, plus tard, la base du poste (V5) | La lecture tolérante ci-dessous |
| Les personnages | Rien : ils citent les fiches par leur clé, et une clé ne change jamais. Exception, V4-58 : le lignage choisi devient l'espèce ; `zCharacterBlockData` relit l'ancienne forme (`convertirLignage`) et un script réécrit la base |

**La lecture tolérante.** Chaque bloc a un `schema_version` (`specs/regles-blocs.md` §2). Pour chaque bloc qui change, le noyau porte une fonction pure `v1 → v2`, testée sur des fiches du SRD. Tout ce qui lit un bloc passe par elle ; tout ce qui écrit écrit la dernière version. Pas de migration SQL : `data` est du `jsonb` et la colonne `schema_version` existe déjà.

**Jamais deux lecteurs.** On ne laisse pas la création de personnage lire les classes d'un sort à deux endroits « le temps de la transition ». Le lecteur et l'écrivain changent ensemble.

**Les clés ne bougent pas.** Ni la clé d'une fiche, ni la clé d'une ressource, ni l'`id` d'une activation : des personnages, des surcharges et des sauvegardes les citent.

---

## 4. L'éditeur de fiche unique

### 4.1 Sa forme : une coquille et trois registres

**État (V4-63, 20 décembre 2026, ADR 0181)** : la coquille, la route et le registre existent (`components/rules/editeur/`, `src/core/rules/editeurDeFiche.ts`, `/api/worlds/[slug]/rules/sheet`) ; le sort est branché, les autres familles suivent une à une.

L'éditeur est **une coquille** qui ne connaît aucune famille, et **un registre d'éditeurs de bloc**. Il rejoint les deux registres qui existent déjà et partage leurs clés :

| Registre | Clé | Existe |
|---|---|---|
| Validation : le schéma Zod du bloc | `block_type` | oui (`rule-blocks/blocks.ts`) |
| Affichage : le rendu du bloc | `block_type`, par mise en page | oui (`RuleBlockRenderer`, six mises en page) |
| Saisie : l'éditeur du bloc | `block_type` | **à créer** |

La coquille fait cinq choses, les mêmes pour toutes les familles :
1. l'identité de la fiche : nom, type, variante où elle s'enregistre ;
2. la liste des blocs de ce type de fiche : les requis (`REQUIRED_BLOCKS`) déjà ouverts, les autres derrière « Ajouter un bloc » ;
3. l'aperçu : **le vrai rendu** (`RuleEntryView`) appliqué au brouillon, pas un second affichage ;
4. l'état jouable du brouillon (jouable, partielle, décrite), calculé en direct ;
5. l'enregistrement.

Brancher une famille, c'est écrire les éditeurs de ses blocs d'identité. Rien d'autre.

### 4.2 « Piloté par les schémas » : ce que ça veut dire, et ce que ça ne veut pas dire

Les schémas donnent : la liste des blocs, lesquels sont requis, la validation, et l'endroit de chaque erreur.

Les schémas ne fabriquent **pas** l'écran. Un formulaire engendré automatiquement depuis Zod donne des champs dans l'ordre du code, avec des noms techniques : inutilisable pour une formule ou une liste d'effets.

Entre les deux : **un champ de saisie par primitive**, pas par fiche. Un éditeur de bloc n'est qu'un arrangement de ces champs.

| Primitive | Champ | Existe |
|---|---|---|
| `Formula` | `ChampFormule` | oui |
| `Modifier` | `EditeurModificateurs` | oui |
| liste d'effets | `ListeEffets`, `BriqueEffet`, `BriqueReaction` | oui |
| condition d'équipement | `ConditionEquipement` | oui |
| `Reference` (un sort, une règle) | `ChoixSort` | en partie |
| `Quantity`, `Range`, `Area`, `Duration`, `Choice`, `Localized`, liste fermée | — | à créer, une fois |

### 4.3 Les lignes directrices

1. **On extrait, on ne réécrit pas.** La partie « ce que la règle fait » de l'éditeur est celle de `PlayableBricksEditor` : ses pièces (`components/rules/briques/`) et son modèle de brouillon (`lib/ui/briquesRegle.ts`). V4-63 commence par les sortir dans la coquille **sans changer leur comportement**, puis branche les familles dans l'ordre du §5.
2. **Créer et modifier, c'est le même écran.** Créer écrit une entrée dans la variante active. Modifier une fiche héritée écrit une surcharge par bloc (`replace_block`, `add_block`, `remove_block`), comme aujourd'hui. Le refus d'écrire dans un ruleset officiel est vérifié par le serveur, pas seulement par l'écran (règle 18).
3. **Une seule route d'enregistrement**, validée par Zod selon le type de fiche (règle 4), et un seul constructeur pur dans le noyau à la place des `homebrew*.ts`. Les requêtes restent dans `src/server/repos` (règle 20).
4. **Un formulaire ancien disparaît quand sa famille est branchée.** Pendant V4-55 à V4-60, les anciens formulaires restent et écrivent la nouvelle forme, sans rien gagner. V4-63 les supprime un à un, avec leurs routes : à la fin, il ne reste que l'éditeur.
5. **Les citations restent.** Chaque brique peut citer le passage du texte dont elle vient (V3.1-132). C'est ce qui permet de relire une fiche contre sa règle.
6. **« Proposer depuis le texte » reste un outil d'écriture** (V3.2-270). Le modèle remplit le brouillon, Zod le valide, la personne relit et enregistre (règles 9, 12, 13). Il n'intervient jamais pendant une partie : c'est compatible avec le cap (« l'IA ne produit aucune donnée » vaut pour le tour de jeu). L'éditeur marche entièrement sans modèle.
7. **Le contenu personnel reste hors de Git.** L'éditeur écrit dans n'importe quelle variante, y compris `personal_reference`. Les tests, les planches du catalogue et les exemples de documentation n'emploient que des fiches du SRD ou des fiches inventées.
8. **Esquisses d'abord** pour tout écran nouveau, et le choix de l'auteur avant de coder. Le catalogue suit (`docs/CHARTE-UI.md` §9) ; libellés dans `messages/`, tournures épicènes, pas d'émoji.
9. **Sobriété** (`docs/QUOTAS.md`) : l'éditeur charge une fiche, puis les listes de renvois seulement quand on ouvre un sélecteur. Aucun sondage, aucun abonnement.
10. **Les couches** : schémas, constructeur, fonctions `v1 → v2` et calcul de l'état jouable dans `src/core`, tests d'abord ; aucun composant ne touche la base (règle 21).

### 4.4 Ce que l'éditeur ne fait pas

- Pas de septième mise en page, pas de mise en page réglable par la personne (`specs/regles-blocs.md` §4 et §12).
- Pas de bibliothèque de blocs partagée.
- Pas de saisie de JSON, même en repli : `custom_table` est l'échappatoire.
- La création d'une classe entière vient en dernier dans V4-63, après les sous-classes.

---

## 5. La fiche de chaque famille

« Fixer la fiche minimale » d'une famille, c'est : mettre à jour `REQUIRED_BLOCKS` (`entry-types.ts`) et le catalogue de `specs/regles-blocs.md` §5. Un ADR n'est demandé que si la famille réclame un bloc nouveau ou une primitive nouvelle (`specs/regles-blocs.md` §3). L'ADR du vocabulaire (V4-61) vaut pour toutes.

| Ticket | Fiches | Blocs d'identité | Ce qu'elle fait | Ce que la famille ajoute au commun |
|---|---|---|---|---|
| V4-55 | sorts | `spell_casting` typé (coût, `Range`, `Area`, `Duration`, composantes, rituel, classes, niveau) | `effects` v2 (§2.3), `scaling` | les primitives `Range`, `Area`, `Duration` employées partout |
| V4-56 | dons, aptitudes, traits, états | catégorie de don, `prerequisites` lisibles | `modifiers`, `triggers`, `resources`, `activation`, `choices` | prérequis en conditions ; hausse de caractéristique ; l'état comme effet qui dure |
| V4-57 | classes, sous-classes | `class_basics`, `class_progression`, `subclass_slot`, `subclass_features` | renvois vers des fiches `feature` | liste de sorts toujours préparés par niveau ; colonne qui alimente une ressource |
| V4-58 | espèces, historiques | `species_traits`, `background` | renvois vers des fiches `feature`, `choices` | taille et sens lus par le moteur |
| V4-59 | objets, armes, armures, montures | `item_properties`, `weapon`, `armor` | `activation`, `resources` (charges), `modifiers` | harmonisation lisible ; sort lancé par un objet ; objet consommé |
| V4-60 | créatures | `stat_block` (vitesses typées) | `activation` pour les actions, `modifiers` et `triggers` pour les traits | valeurs du profil en formule ; recharge 5-6 |

L'ordre est celui des dépendances : les sorts posent la méthode ; les dons et aptitudes posent les prérequis et les états, dont tout le reste se sert ; les classes, espèces, objets et créatures renvoient vers des sorts et des aptitudes.

---

## 6. Grille de relecture d'une PR

- [ ] Aucun effet ne s'écrit ailleurs que dans le vocabulaire commun (§2.1). Aucun champ ne sert à une seule fiche.
- [ ] Un effet donné n'a qu'un code qui l'applique dans le noyau.
- [ ] Portée, zone, durée : les primitives, jamais du texte relu par le moteur.
- [ ] Les quatre endroits du §3 sont traités ; le script de conversion liste ce qu'il n'a pas su convertir.
- [ ] Les clés des fiches, des ressources et des activations n'ont pas changé.
- [ ] V4-55 à V4-60 : l'ancien formulaire écrit la nouvelle forme. V4-63 : la famille est branchée dans la coquille, son ancien formulaire et sa route sont supprimés.
- [ ] `REQUIRED_BLOCKS` et `specs/regles-blocs.md` §5 sont à jour.
- [ ] Le relevé `docs/couverture-srd.md` est régénéré ; la PR donne la couverture avant et après.
- [ ] Aucun texte hors SRD dans le diff, les tests, les planches ni les exemples.
- [ ] Esquisses vues et choisies par l'auteur avant le code d'écran.

## 7. Ce qui reste à trancher

| Question | Recommandation | Où |
|---|---|---|
| Le vocabulaire commun est-il le A, étendu ? | Oui : retenu par l'auteur le 9 décembre | ADR de V4-61, qui l'écrit |
| Le sort : bloc `effects` v2 ou bloc `activation` ? | `effects` v2 (§2.3, option 1) | ADR 0152 (V4-61) |
| Les états rejoignent-ils les effets qui durent ? | Oui | V4-56 |
| Créer une classe entière dans l'éditeur ? | En dernier | V4-63 |
| La fiche PNJ allégée rejoint-elle `stat_block` ? | Une seule forme de créature, la fiche allégée en est une vue | V4-60 |
