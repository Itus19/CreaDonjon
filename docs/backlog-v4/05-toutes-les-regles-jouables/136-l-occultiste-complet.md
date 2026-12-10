# ☐ V4-136 — L'occultiste complet, niveaux 1 à 20, Protecteur Fiélon compris · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Cinquième classe rendue jouable de bout en bout, après le guerrier (V4-70), le roublard (V4-125), le magicien (V4-129) et le barbare (V4-130). Le relevé donne 5 aptitudes jouables sur 14 (`docs/couverture-srd.md`, « Occultiste »). Une fois le ticket fait, un occultiste du Fiélon se joue seul du niveau 1 au niveau 20, en solo comme à la table.

**Pourquoi l'occultiste maintenant.** C'est la classe qui a le moins d'aptitudes à rendre jouables (9), et aucune n'attend une PR ouverte : les emplacements de pacte existent (V3.1-113), le lancer gratuit d'un sort accordé aussi (V4-129), les réactions sur un jet (Chance du ténébreux) et la Faveur épique (V4-133). Le rôdeur attend la marque (V4-107, PR 315), le moine la Poussée (V4-113), l'ensorceleur et le clerc des briques plus lourdes (Métamagie, Conduit divin).

**À faire.**
- **Les règles qui manquent**, d'après le relevé : Magie de pacte (1 : sorts mineurs et préparés, emplacements de pacte rendus au repos court), Manifestations occultes (1, puis 3, 5, 6, 7, 9, 12, 15 et 18 : le choix et chacune des 28 options du SRD 5.2.1), Rouerie magique (2 : la moitié des emplacements de pacte, une fois par repos long), Communication avec le protecteur (9 : Contact avec un autre plan sans emplacement ni sauvegarde, une fois par repos long), Arcanum mystique (11, 13, 15, 17 : un sort de niveau 6 à 9 choisi, lancé une fois par repos long sans emplacement), Faveur épique (19, V4-133), Maître de l'occulte (20 : la Rouerie rend tout) ; pour le Fiélon : Chance du ténébreux (6 : +1d10 à un test ou une sauvegarde, après le jet), Traversée des enfers (14 : à la touche, sauvegarde de Charisme, 8d10 psychiques et Neutralisé ; une fois par repos long, ou en dépensant un emplacement de pacte).
- **Les Manifestations occultes 2024 n'existent pas dans les données importées** (le JSON du SRD 2024 n'a que leur annonce ; 14 options 2014 ont été gardées par V4-69). Il faut les saisir depuis le SRD 5.2.1 (texte CC-BY, `data/srd/`), avec leurs prérequis (niveau d'occultiste, autre manifestation, sort mineur à dégâts) et leur mécanique en briques.
- **Vérifier en jeu les règles déjà jouables** : Bénédiction du ténébreux, Résilience fiélone, sorts du Fiélon.
- Toute interface neuve à la table passe par des esquisses et le choix de l'auteur avant d'être codée. En solo, la phrase choisit.

**Critères d'acceptation**
- [ ] Le relevé régénéré donne l'occultiste à 14 / 14, ou nomme chaque morceau sorti en ticket.
- [ ] Un occultiste du Fiélon de niveau 20 joue un combat solo complet : Décharge occulte avec Décharge déchirante et Décharge repoussante, Chance du ténébreux, Traversée des enfers, Rouerie magique, un Arcanum mystique.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-129, V4-133 (faits ou en PR).
