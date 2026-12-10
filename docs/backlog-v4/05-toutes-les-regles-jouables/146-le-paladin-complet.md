# ☐ V4-146 — Le paladin complet, niveaux 1 à 20, Serment de dévotion compris · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Septième classe rendue jouable de bout en bout, après le guerrier (V4-70), le roublard (V4-125), le magicien (V4-129), le barbare (V4-130), l'ensorceleur (V4-134) et l'occultiste (V4-136). Le relevé du 10 décembre donne 8 aptitudes jouables sur 22 (`docs/couverture-srd.md`, « Paladin »). Une fois le ticket fait, un paladin de la Dévotion se joue du niveau 1 au niveau 20, en solo comme à la table.

**Pourquoi le paladin maintenant.** Ordre de l'auteur (10 décembre) : roublard, paladin, barde, guerrier, druide ; le roublard et le guerrier sont faits. Les auras d'immunité attendaient V4-131, fait juste avant dans la même PR.

**À faire.**
- **Les règles qui manquent**, d'après le relevé : Incantation (1), Style de combat (2, avec l'option Guerrier béni : deux sorts mineurs de clerc), Châtiment du paladin (2 : Châtiment divin toujours préparé, lancé une fois par repos long sans emplacement), Fidèle destrier (5 : Appel de destrier, idem), Aura de courage (10, V4-131), Frappes radiantes (11 : +1d8 radiants à chaque attaque au corps à corps qui touche), Toucher réparateur (14 : l'Imposition des mains retire six états, 5 points chacun) ; pour la Dévotion : Aura de dévotion (7, V4-131), Châtiment de protection (15 : Abri partiel dans l'aura jusqu'au début du tour suivant, quand on lance Châtiment divin), Nimbe sacré (20 : Protection sacrée, dégâts radiants au début du tour des ennemis dans l'aura, lumière du soleil ; une fois par repos long ou un emplacement de niveau 5).
- **Les règles partielles** : Conduit divin (Perception divine), Arme sacrée, Aura de protection, Abjuration d'ennemis — fermer ce qui peut l'être, nommer le reste.
- **Le sort Châtiment divin** joué à la touche, en solo comme à la table (+1d8 contre un Fiélon ou un Mort-vivant).
- Toute interface neuve à la table passe par des esquisses et le choix de l'auteur avant d'être codée. En solo, la phrase choisit.

**Critères d'acceptation**
- [ ] Le relevé régénéré donne le paladin à 22 / 22, ou nomme chaque morceau sorti en ticket.
- [ ] Un paladin de la Dévotion de niveau 20 joue un combat solo complet : Châtiment divin (gratuit puis par emplacement), Frappes radiantes, Arme sacrée, Abjuration d'ennemis, Imposition des mains avec Toucher réparateur, Nimbe sacré ; ses alliés dans l'aura ne sont ni Charmés ni Effrayés.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-131 (même PR), V4-133.
