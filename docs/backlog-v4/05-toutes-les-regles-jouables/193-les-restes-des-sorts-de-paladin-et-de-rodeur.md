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
