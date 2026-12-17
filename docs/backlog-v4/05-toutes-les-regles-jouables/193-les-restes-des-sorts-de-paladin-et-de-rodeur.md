# ☐ V4-193 — Les restes des sorts de paladin et de rôdeur · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** V4-192 a rendu jouables les listes du paladin et du rôdeur des niveaux 1 à 3, avec des parties jouées à la main. Ce ticket les reprend dans le moteur.

**À faire.**
- Un PNJ à fiche allégée lit les modificateurs des effets qui durent qu'il porte (Bénédiction, Bouclier de la foi sur un allié PNJ), en solo et à la table.
- Une zone donne des jets subis à qui s'y trouve (Cercle magique : Désavantage des attaques des types retenus) et une barrière d'entrée par type.
- Une immunité d'état limitée à une source d'un type (Protection contre le mal et le bien, Cercle magique), au lieu de l'Avantage.
- Se libérer d'un effet qui dure par une action et un test (Frappe piégeuse : Force (Athlétisme) contre le DD), comme `escape` des zones (V4-108).
- Avantage à la sauvegarde selon la taille de la cible (Frappe piégeuse : taille G ou plus).
- Dégâts par distance parcourue dans une zone (Croissance d'épines : 2d4 par 1,50 m) ; la zone d'un objet déplacé frappe qui elle approche (Invocation d'animaux).
- Une interface nouvelle passe d'abord par des esquisses montrées à l'auteur.

**Critères d'acceptation**
- [ ] Chaque point ci-dessus a son test du noyau, puis son branchement en solo et à la table.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-192, V4-108, V4-175.

**Ce qui a été fait** (même PR que V4-192, « Compléter d'abord » du 17 décembre).
- Un PNJ sans fiche de personnage lit ses effets qui durent (`effetsDuPnj.ts`) : Bénédiction (1d4 à ses attaques et sauvegardes), Bouclier de la foi, Peau d'écorce (CA) ; en solo (tour des PNJ) et à la table (attaque de monstre, CA du monstre visé, `targetSaveBonus`).
- Immunité d'état selon le type de la source (`condition_immunity_vs`, lue par `profilDEtats` avec `typeDeLaSource`) : Protection contre le mal et le bien, Cercle magique ; un Charmé ou un Effrayé posé par un Fiélon n'a aucun effet.
- Une zone donne des jets subis et cette immunité à qui s'y tient (`briquesDesZones`) : Cercle magique, en solo et à la table.
- Se libérer d'un effet qui dure (`escape`, DD figé à la pose) : Frappe piégeuse, par le bouton « Se libérer » existant à la table et par le tour des PNJ en solo ; Avantage à la sauvegarde d'une grande cible (`advantage_if_size_at_least`).
- Dégâts par distance parcourue dans une zone (`per_metres`, `coupsAuParcours`) : Croissance d'épines à la table ; la meute d'Invocation d'animaux se déplace (9 m par tour) et frappe qui elle approche.
- Tests : `effetsDuPnj.test.ts`, `restesDesSortsV4193.test.ts`, `etats.test.ts`.

**Limites.**
- La barrière du Cercle magique (une créature des types retenus ne peut y entrer) et sa version inversée se jouent à la main.
- En solo, le personnage pris dans une Frappe piégeuse lancée par un PNJ ne s'en libère pas encore par sa phrase ; les zones ne frappent pas un PNJ qui s'y déplace pendant son tour solo (limite de V4-108).
- À la table, une joueuse qui attaque ne lit pas son immunité selon la source (les effets du PJ ne sont lus que pour le MJ, comme les liens d'état).
- Protection contre le poison à la table attend la fin d'effet à la table (V4-175, PR 394).

