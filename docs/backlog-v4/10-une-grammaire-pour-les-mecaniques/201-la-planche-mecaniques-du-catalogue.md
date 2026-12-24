# ☑ V4-201 — La planche « Mécaniques » du catalogue : les sept formes côte à côte · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** Le catalogue range les éléments un par un ; rien ne montre qu'une sauvegarde et une attaque d'opportunité sont la même forme. Une fois le ticket fait, une planche montre les sept formes de `specs/grammaire-des-mecaniques.md`, chacune avec deux mécaniques différentes, et nomme le composant à réutiliser.

**À faire.**
- Forme : les sept (planche de référence).
- Une planche `Mecaniques.dc.html` selon `docs/catalogue/README.md`, bâtie avec les composants existants, sans rien redessiner ; `npm run catalogue:sommaire`.
- Ajouter la planche au tableau de `docs/CHARTE-UI.md` §9.

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [x] La planche montre les sept formes, deux exemples chacune, avec le nom du composant.
- [x] Aucun composant de l'app n'est modifié.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-200.

**Ce qui a été fait** (23 décembre 2026). Planche `docs/catalogue/Mecaniques.dc.html` (11 · Mécaniques) : les sept formes, deux exemples chacune avec le composant nommé, reprises du balisage des planches existantes et des classes du code. Lien ajouté dans la navigation des autres planches, `canvas.json`, sommaire et `docs/CHARTE-UI.md` §9. Aucun composant de l'app modifié. Les exemples montrent le code actuel (« Laisser partir » et non « Passer ») : l'alignement vient avec V4-202 à V4-211.
