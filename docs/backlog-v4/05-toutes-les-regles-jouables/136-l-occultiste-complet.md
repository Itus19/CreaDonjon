# ☑ V4-136 — L'occultiste complet, niveaux 1 à 20, Protecteur Fiélon compris · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Cinquième classe rendue jouable de bout en bout, après le guerrier (V4-70), le roublard (V4-125), le magicien (V4-129) et le barbare (V4-130). Le relevé donne 5 aptitudes jouables sur 14 (`docs/couverture-srd.md`, « Occultiste »). Une fois le ticket fait, un occultiste du Fiélon se joue seul du niveau 1 au niveau 20, en solo comme à la table.

**Pourquoi l'occultiste maintenant.** C'est la classe qui a le moins d'aptitudes à rendre jouables (9), et aucune n'attend une PR ouverte : les emplacements de pacte existent (V3.1-113), le lancer gratuit d'un sort accordé aussi (V4-129), les réactions sur un jet (Chance du ténébreux) et la Faveur épique (V4-133). Le rôdeur attend la marque (V4-107, PR 315), le moine la Poussée (V4-113), l'ensorceleur et le clerc des briques plus lourdes (Métamagie, Conduit divin).

**À faire.**
- **Les règles qui manquent**, d'après le relevé : Magie de pacte (1 : sorts mineurs et préparés, emplacements de pacte rendus au repos court), Manifestations occultes (1, puis 3, 5, 6, 7, 9, 12, 15 et 18 : le choix et chacune des 28 options du SRD 5.2.1), Rouerie magique (2 : la moitié des emplacements de pacte, une fois par repos long), Communication avec le protecteur (9 : Contact avec un autre plan sans emplacement ni sauvegarde, une fois par repos long), Arcanum mystique (11, 13, 15, 17 : un sort de niveau 6 à 9 choisi, lancé une fois par repos long sans emplacement), Faveur épique (19, V4-133), Maître de l'occulte (20 : la Rouerie rend tout) ; pour le Fiélon : Chance du ténébreux (6 : +1d10 à un test ou une sauvegarde, après le jet), Traversée des enfers (14 : à la touche, sauvegarde de Charisme, 8d10 psychiques et Neutralisé ; une fois par repos long, ou en dépensant un emplacement de pacte).
- **Les Manifestations occultes 2024 n'existent pas dans les données importées** (le JSON du SRD 2024 n'a que leur annonce ; 14 options 2014 ont été gardées par V4-69). Il faut les saisir depuis le SRD 5.2.1 (texte CC-BY, `data/srd/`), avec leurs prérequis (niveau d'occultiste, autre manifestation, sort mineur à dégâts) et leur mécanique en briques.
- **Vérifier en jeu les règles déjà jouables** : Bénédiction du ténébreux, Résilience fiélone, sorts du Fiélon.
- Toute interface neuve à la table passe par des esquisses et le choix de l'auteur avant d'être codée. En solo, la phrase choisit.

**Critères d'acceptation**
- [x] Le relevé régénéré donne l'occultiste à 14 / 14, ou nomme chaque morceau sorti en ticket.
- [ ] Un occultiste du Fiélon de niveau 20 joue un combat solo complet : Décharge occulte avec Décharge déchirante et Décharge repoussante, Chance du ténébreux, Traversée des enfers, Rouerie magique, un Arcanum mystique. (à vérifier en jeu après l'import ; chaque morceau est couvert par les tests)
- [x] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-129, V4-133 (faits ou en PR).

## Ce qui a été fait

- **Les 28 Manifestations occultes du SRD 5.2.1 saisies** (`data/srd/invocations-2024.json`, texte CC-BY, traduction française posée par l'import) comme des **dons de la catégorie `eldritch-invocation`** : l'occultiste en choisit 1, 3, 5, 6, 7, 9, 12, 15 puis 18 par le choix `warlock-eldritch-invocations` (dix choix de don, niveaux 1 à 18). Les 21 fiches 2014 gardées par V4-69 sortent de l'import.
- **Deux prérequis neufs** (`featBlocks.ts`, `prerequisites.ts`) : un niveau de classe (« Occultiste de niveau 5 ou plus ») et un don déjà pris (« Pacte de la lame »), vérifiés au choix comme les autres (`featRefusals`).
- **Le sort mineur désigné** (Décharge déchirante, Lance occulte, Décharge répulsive) : un choix de sort `target_only` qui n'accorde rien ; le code lit le sort désigné (`occultiste.ts`). Décharge déchirante ajoute le Charisme aux dégâts (`castSpell`, solo et table) ; Décharge répulsive repousse de 3 m en solo (`pousser`, la taille vérifiée) et le dit à la table, qui déplace le pion (comme le Coup appuyé du barbare).
- **Sorts sans emplacement** (`granted-spells-2024.json`) : Armure d'ombres, Pas aérien, Vigueur fiélonne (le dé au maximum, en code), Mille visages, Maître des formes, Visions embrumées, Maître des ombres, Saut d'outre-monde, Royaumes lointains, Murmures de la tombe, Présent des profondeurs (une fois par repos long), Pacte de la chaîne, et Communication avec le protecteur (niveau 9). **Pacte du grimoire** : trois sorts mineurs et deux rituels de niveau 1 de n'importe quelle liste, rechoisis au repos court (filtre `ritual` neuf). **Enseignement des Premiers-Nés** : un don d'origine.
- **Modificateurs** : Esprit occulte (Avantage aux sauvegardes de Concentration, aussi pour les PNJ), Vision sorcière (vision véritable 9 m), Vision du diable (vision dans le noir 36 m, approchée), Présent des profondeurs (nage).
- **Arcanum mystique** : un sort de niveau 6, 7, 8 puis 9 aux niveaux 11, 13, 15 et 17, toujours préparé, lancé une fois par repos long sans emplacement.
- **Rouerie magique** : rend la moitié des emplacements de pacte (arrondie au supérieur), une fois par repos long ; **Maître de l'occulte** les rend tous (clé réservée `pact_slots` de `restore_resource`, `featureActivation.ts`).
- **Protecteur Fiélon** : Chance du ténébreux (+1d10 à un test ou une sauvegarde après le jet, Charisme fois par repos long), Traversée des enfers (sauvegarde de Charisme, 8d10 psychiques et Neutralisé jusqu'à la fin du tour suivant ; une fois par repos long, ou en dépensant un emplacement de pacte).
- **Relevé** : Magie de pacte et Maître de l'occulte jouées en code ; les manifestations qui attendent sont nommées et sorties en tickets : **V4-137** (Pacte de la lame, Lame assoiffée, Lame dévorante, Frappe occulte, Buveuse de vie : l'arme de pacte n'existe pas encore) et **V4-138** (l'attaque du familier du Pacte de la chaîne, Engagement du maître des chaînes, Présent des sauveurs, Perception transférée). Aucune interface neuve : tout passe par les boutons d'aptitude, les réactions au jet et le choix de dons existants.

## Limites

- Lance occulte : la portée n'est vérifiée nulle part (ni en solo, ni à la table) ; la manifestation se choisit mais ne change rien au jeu.
- Maître des ombres : la lumière de la scène n'est pas lue, l'invisibilité sans emplacement est permise partout (V4-110). Vision du diable : approchée par une vision dans le noir (V4-110).
- Traversée des enfers : la condition « si elle n'est pas un Fiélon » des dégâts n'est pas filtrée (brique `target_filter`).
- Remplacer une manifestation à chaque niveau passe par le choix rouvert à la main sur la fiche, comme les autres choix.
