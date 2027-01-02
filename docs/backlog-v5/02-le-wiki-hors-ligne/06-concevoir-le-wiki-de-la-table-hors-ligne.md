# ☑ V5-6 — Concevoir le wiki de la table hors ligne : spécification et tickets · `M` · sans modèle IA · Modèle conseillé : Fable (documentation seule)

Thème : [02-le-wiki-hors-ligne](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md) · Ancien numéro : V3.2-252, puis V4-14

**Objectif.** L'auteur prépare rarement sans Internet, mais veut en avoir l'option (7 décembre) : modifier le wiki de la table hors ligne, puis, au retour, comparer avec la version en ligne que les joueurs ont continué de modifier, et arbitrer. L'ADR 0141 en pose le principe. Ce ticket en écrit le détail, à faire quand les étapes précédentes (V5-4, V5-5) sont en place.

**À faire.**
- `specs/wiki-hors-ligne.md` : ce qui s'emporte, où se retient la version emportée de chaque bloc, l'algorithme de comparaison (les cinq cas de l'ADR 0141), les numéros de page et de révision mécanique à renuméroter au retour, les relations, les images, les suppressions, ce qui reste en ligne seulement.
- Lire avant d'écrire : les sections de `docs/SCHEMA.md` sur `entities`, `blocks` (version, `save_entity_blocks`, ADR 0065), `entity_revisions`, `relations`.
- Dire s'il faut une migration (la table de la version emportée), avec son SQL complet à soumettre à l'auteur.
- Les tickets du chantier, au format habituel, le noyau de comparaison d'abord (`src/core`, tests d'abord), l'écran d'arbitrage avec esquisses avant tout code.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] La spécification couvre les cinq cas et les points délicats listés par l'ADR 0141.
- [x] Les tickets sont écrits, avec leur modèle conseillé, et l'auteur a dit oui à la migration s'il en faut une.

**Dépend de.** V5-5, V5-4.

**Ce qui a été fait.** 2 janvier 2027, documentation seule.

- `specs/wiki-hors-ligne.md` : ce qui s'emporte (une liste qui dit le sort de chaque table), les unités de comparaison, le tableau complet des cas (les cinq de l'ADR 0141 et leurs compléments), le retour en cinq pas, l'arbitrage, la sécurité, les tests exigés, cinq questions pour l'auteur avec leur réponse par défaut.
- `docs/adr/0243-le-wiki-hors-ligne-un-registre-et-cinq-pas.md` : le repère vit dans un fichier de la machine, comme le registre des règles (ADR 0239).
- **Pas de migration** : ni table, ni colonne (spec §9). Le critère « l'auteur a dit oui à la migration » est donc sans objet. Un ticket qui découvrirait le contraire s'arrête et demande.
- Les points délicats de l'ADR 0141 : numéros de page (§5.2, la table numérote), révisions mécaniques (§4.6), relations (§4.4), images (§4.5), visibilité (W7, §4.2), suppressions (§5.1, §5.3).
- Écart avec l'ADR 0141, point 6 : les journaux de séance, combats et jets ne sont pas emportés au premier lot (ADR 0243) ; le Livre de sessions et les fiches des personnages se lisent.
- Tickets écrits : V5-86 à V5-96, chacun avec son modèle conseillé ; l'écran d'arbitrage (V5-92) commence par des esquisses.

