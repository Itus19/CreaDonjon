# ☐ V5-6 — Concevoir le wiki de la table hors ligne : spécification et tickets · `M` · sans modèle IA · Modèle conseillé : Fable (documentation seule)

Thème : [02-le-wiki-hors-ligne](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md) · Ancien numéro : V3.2-252, puis V4-14

**Objectif.** L'auteur prépare rarement sans Internet, mais veut en avoir l'option (7 décembre) : modifier le wiki de la table hors ligne, puis, au retour, comparer avec la version en ligne que les joueurs ont continué de modifier, et arbitrer. L'ADR 0141 en pose le principe. Ce ticket en écrit le détail, à faire quand les étapes précédentes (V5-4, V5-5) sont en place.

**À faire.**
- `specs/wiki-hors-ligne.md` : ce qui s'emporte, où se retient la version emportée de chaque bloc, l'algorithme de comparaison (les cinq cas de l'ADR 0141), les numéros de page et de révision mécanique à renuméroter au retour, les relations, les images, les suppressions, ce qui reste en ligne seulement.
- Lire avant d'écrire : les sections de `docs/SCHEMA.md` sur `entities`, `blocks` (version, `save_entity_blocks`, ADR 0065), `entity_revisions`, `relations`.
- Dire s'il faut une migration (la table de la version emportée), avec son SQL complet à soumettre à l'auteur.
- Les tickets du chantier, au format habituel, le noyau de comparaison d'abord (`src/core`, tests d'abord), l'écran d'arbitrage avec esquisses avant tout code.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] La spécification couvre les cinq cas et les points délicats listés par l'ADR 0141.
- [ ] Les tickets sont écrits, avec leur modèle conseillé, et l'auteur a dit oui à la migration s'il en faut une.

**Dépend de.** V5-5, V5-4.

**Ce qui a été fait** (à remplir à la clôture).
